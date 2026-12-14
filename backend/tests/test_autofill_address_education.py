"""Autofill for street address, ZIP/postal code and education (school, degree, field of study,
graduation date, GPA): schema keys, label patterns, the résumé-education fallback, the upgrade
of an existing install's stored patterns, and keeping these hand-typed keys on a résumé import."""
import json

import pytest

from backend.autofill_schema import ANSWER_SCHEMA, project_answers
from backend.models.db import Persona, Resume, Setting

ADDRESS_KEYS = ("address_line1", "address_line2", "postal_code")
EDUCATION_KEYS = ("school", "degree", "field_of_study", "graduation_date", "gpa")
NEW_KEYS = ADDRESS_KEYS + EDUCATION_KEYS


def _seed(test_db):
    test_db.add(Setting(key="dashboard_api_key", value=""))
    test_db.commit()
    from backend.seed import seed_settings, seed_persona
    seed_settings(test_db)
    seed_persona(test_db)


# ── schema ──────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("key", NEW_KEYS)
def test_new_keys_are_text_fields_on_contact(key):
    assert ANSWER_SCHEMA[key] == {"node": "contact", "kind": "text"}


def test_project_answers_includes_address_and_education():
    persona = {"contact": {
        "address_line1": "12 Main St", "address_line2": "Apt 4", "postal_code": "02139",
        "school": "MIT", "degree": "B.S.", "field_of_study": "Computer Science",
        "graduation_date": "May 2025", "gpa": "3.8",
    }}
    out = project_answers(persona)
    for key in NEW_KEYS:
        assert out[key] == persona["contact"][key]


def test_blank_address_line2_is_omitted():
    out = project_answers({"contact": {"address_line1": "12 Main St", "address_line2": "  "}})
    assert out["address_line1"] == "12 Main St"
    assert "address_line2" not in out


# ── education falls back to the résumé's most recent entry ──────────────────

def test_school_and_degree_fall_back_to_first_resume_education():
    persona = {"contact": {}, "resume_content": {"education": [
        {"school": "Boston University", "degree": "M.S. Data Science", "location": "Boston, MA"},
        {"school": "UMass", "degree": "B.S. Math"},
    ]}}
    out = project_answers(persona)
    assert out["school"] == "Boston University"
    assert out["degree"] == "M.S. Data Science"


def test_typed_education_wins_over_resume_fallback():
    persona = {"contact": {"school": "MIT"},
               "resume_content": {"education": [{"school": "Boston University", "degree": "M.S."}]}}
    out = project_answers(persona)
    assert out["school"] == "MIT"
    assert out["degree"] == "M.S."


@pytest.mark.parametrize("content", [
    None, {}, {"education": []}, {"education": "BU"}, {"education": ["BU"]},
    {"education": [{"school": "  ", "degree": None}]},
])
def test_malformed_or_empty_resume_education_adds_nothing(content):
    out = project_answers({"contact": {}, "resume_content": content})
    assert "school" not in out and "degree" not in out


# ── /api/autofill/config ─────────────────────────────────────────────────────

def test_config_serves_new_answers_and_resume_fallback(api_client, test_db):
    _seed(test_db)
    p = test_db.query(Persona).filter(Persona.id == 1).first()
    p.contact = {"address_line1": "12 Main St", "postal_code": "02139"}
    p.resume_content = {"education": [{"school": "Boston University", "degree": "B.S."}]}
    test_db.commit()

    data = api_client.get("/api/autofill/config").json()
    assert data["answers"]["address_line1"] == "12 Main St"
    assert data["answers"]["postal_code"] == "02139"
    assert data["answers"]["school"] == "Boston University"
    assert data["answers"]["degree"] == "B.S."
    for key in NEW_KEYS:
        assert key in data["field_patterns"], key
        assert key in data["schema"], key


# ── label patterns ──────────────────────────────────────────────────────────

def _defaults():
    from backend.seed import DEFAULT_SETTINGS
    return json.loads(DEFAULT_SETTINGS["autofill_field_patterns"][0])


def test_default_patterns_cover_common_labels():
    pats = _defaults()
    assert "address line 1" in pats["address_line1"]
    assert "address line 2" in pats["address_line2"]
    assert "zip code" in pats["postal_code"] and "postal code" in pats["postal_code"]
    assert "university" in pats["school"]
    assert "field of study" in pats["field_of_study"]
    assert "gpa" in pats["gpa"]
    assert "graduation date" in pats["graduation_date"]


def test_email_patterns_outrank_address_patterns():
    """'Email Address' must match email, never an address key."""
    assert "email address" in _defaults()["email"]


def test_upgrade_adds_new_keys_and_email_synonym_keeping_user_edits(test_db):
    from backend.seed import migrate_autofill_dicts
    stored = {"email": ["email", "my custom email label"], "phone": ["cell only"]}
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps(stored)))
    test_db.commit()

    migrate_autofill_dicts(test_db)

    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    got = json.loads(row.value)
    for key in NEW_KEYS:
        assert key in got, key
    assert got["email"][:2] == ["email", "my custom email label"]   # user's own kept, in order
    assert "email address" in got["email"]
    assert got["phone"] == ["cell only"]                            # untouched


def test_upgrade_is_idempotent(test_db):
    from backend.seed import migrate_autofill_dicts
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps({"email": ["email"]})))
    test_db.commit()
    migrate_autofill_dicts(test_db)
    migrate_autofill_dicts(test_db)
    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    assert json.loads(row.value)["email"].count("email address") == 1


# ── résumé import keeps hand-typed address and education ─────────────────────

def test_import_keeps_typed_address_and_education(api_client, test_db):
    _seed(test_db)
    p = test_db.query(Persona).filter(Persona.id == 1).first()
    p.contact = {"first_name": "Old", "address_line1": "12 Main St", "postal_code": "02139",
                 "gpa": "3.8", "school": "MIT"}
    test_db.commit()
    r = Resume(name="Base", is_base=True, template="garamond_alt", page_format="letter",
               json_data={"header": {"name": "Jordan Blake", "contact_items": []}})
    test_db.add(r)
    test_db.commit()
    test_db.refresh(r)

    resp = api_client.post("/api/persona/import", json={"resume_id": str(r.id)})
    assert resp.status_code == 200, resp.text
    contact = resp.json()["persona"]["contact"]
    assert contact["first_name"] == "Jordan"                       # still replaced
    assert contact["address_line1"] == "12 Main St"
    assert contact["postal_code"] == "02139"
    assert contact["gpa"] == "3.8"
    assert contact["school"] == "MIT"


# ── fixes found filling a real Workday form (Snap) ───────────────────────────

def test_bare_address_pattern_removed_so_workday_city_id_stays_city():
    """Workday's City input carries id 'address--city'; a bare 'address' pattern outranked 'city'."""
    assert "address" not in _defaults()["address_line1"]


def test_phone_extension_has_its_own_key_and_no_default_answer():
    pats = _defaults()
    assert "phone extension" in pats["phone_extension"]
    out = project_answers({"contact": {"phone": "+1 555 0100"}})
    assert "phone_extension" not in out
    assert ANSWER_SCHEMA["phone_extension"] == {"node": "contact", "kind": "text"}


def test_phone_device_type_defaults_to_mobile_when_phone_known():
    assert project_answers({"contact": {"phone": "+1 555 0100"}})["phone_device_type"] == "mobile"
    assert "phone_device_type" not in project_answers({"contact": {}})
    assert project_answers({"contact": {"phone": "5550100", "phone_device_type": "landline"}})[
        "phone_device_type"] == "landline"


def test_us_state_codes_have_full_name_synonyms():
    from backend.seed import DEFAULT_SETTINGS
    syn = json.loads(DEFAULT_SETTINGS["autofill_option_synonyms"][0])
    assert "california" in syn["state"]["CA"]
    assert "kansas" in syn["state"]["KS"]
    assert len([k for k in syn["state"] if len(k) == 2]) >= 51       # 50 states + DC
    assert "mobile" in syn["phone_device_type"]["mobile"]


def test_upgrade_removes_the_briefly_seeded_bare_address_synonym(test_db):
    from backend.seed import migrate_autofill_dicts
    stored = {"address_line1": ["address", "address line 1", "my own label"]}
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps(stored)))
    test_db.commit()
    migrate_autofill_dicts(test_db)
    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    assert json.loads(row.value)["address_line1"] == ["address line 1", "my own label"]


def test_upgrade_adds_greenhouse_sponsorship_wording_keeping_user_edits(test_db):
    """Greenhouse asks "require <Company> to sponsor an immigration case": an install
    seeded before this phrase existed gets it appended, its own phrases kept."""
    from backend.seed import migrate_autofill_dicts
    stored = {"requires_sponsorship_now": ["require sponsorship", "my own phrase"]}
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps(stored)))
    test_db.commit()

    migrate_autofill_dicts(test_db)
    migrate_autofill_dicts(test_db)

    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    got = json.loads(row.value)["requires_sponsorship_now"]
    assert got[:2] == ["require sponsorship", "my own phrase"]
    assert got.count("sponsor an immigration case") == 1


def test_upgrade_adds_preferred_name_to_first_name(test_db):
    from backend.seed import migrate_autofill_dicts
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps({"first_name": ["first name"]})))
    test_db.commit()
    migrate_autofill_dicts(test_db)
    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    assert json.loads(row.value)["first_name"] == ["first name", "preferred name"]


def test_upgrade_adds_ashby_sponsorship_and_relocation_wording(test_db):
    from backend.seed import migrate_autofill_dicts
    test_db.add(Setting(key="autofill_field_patterns", value=json.dumps({
        "requires_sponsorship_now": ["require sponsorship"], "willing_to_relocate": ["relocate"]})))
    test_db.commit()
    migrate_autofill_dicts(test_db)
    row = test_db.query(Setting).filter(Setting.key == "autofill_field_patterns").first()
    got = json.loads(row.value)
    assert "company sponsorship" in got["requires_sponsorship_now"]
    assert got["requires_sponsorship_now"][0] == "require sponsorship"
    assert got["willing_to_relocate"] == ["relocate", "open to relocation", "open to relocating"]
