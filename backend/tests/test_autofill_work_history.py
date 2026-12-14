"""Work history sent to the extension: résumé jobs split into form fields."""
import pytest

from backend.autofill_work_history import MAX_ENTRIES, parse_date_range, work_history


@pytest.mark.parametrize("text, expected", [
    ("Nov 2025 - Present", (11, 2025, None, None, True)),
    ("Mar 2023 - May 2024", (3, 2023, 5, 2024, False)),
    ("September 2019 – June 2021", (9, 2019, 6, 2021, False)),
    ("Sept 2019 — Current", (9, 2019, None, None, True)),
    ("06/2022 - 08/2023", (6, 2022, 8, 2023, False)),
    ("2018 - 2020", (None, 2018, None, 2020, False)),
    ("Jan 2020 to Dec 2021", (1, 2020, 12, 2021, False)),
    ("", (None, None, None, None, False)),
    ("sometime", (None, None, None, None, False)),
])
def test_parse_date_range(text, expected):
    r = parse_date_range(text)
    assert (r["start_month"], r["start_year"], r["end_month"], r["end_year"], r["current"]) == expected


def test_work_history_splits_each_job():
    rc = {"experience": [
        {"company": "Northwind Labs", "title": "Wireless Engineer (Full-time)", "location": "Springfield, IL",
         "date": "Feb 2025 - Present", "description": "", "bullets": ["Ran conformance testing", "Wrote scripts"]},
        {"company": "Contoso", "title": "Software Engineer", "location": "Remote",
         "date": "Mar 2023 - May 2024", "bullets": []},
    ]}
    jobs = work_history(rc)
    assert jobs[0] == {
        "title": "Wireless Engineer", "company": "Northwind Labs", "location": "Springfield, IL",
        "start_month": 2, "start_year": 2025, "end_month": None, "end_year": None, "current": True,
        "description": "• Ran conformance testing\n• Wrote scripts",
    }
    assert jobs[1]["title"] == "Software Engineer"
    assert (jobs[1]["end_month"], jobs[1]["end_year"], jobs[1]["current"]) == (5, 2024, False)
    assert jobs[1]["description"] == ""


def test_title_keeps_meaningful_parentheses():
    jobs = work_history({"experience": [{"company": "X", "title": "Engineer (Embedded Linux)", "date": ""}]})
    assert jobs[0]["title"] == "Engineer (Embedded Linux)"


def test_description_text_comes_before_bullets():
    jobs = work_history({"experience": [{"company": "X", "title": "T", "description": "Led a team.",
                                         "bullets": "Shipped v2"}]})
    assert jobs[0]["description"] == "Led a team.\n• Shipped v2"


@pytest.mark.parametrize("rc", [None, {}, {"experience": None}, {"experience": "text"}, [], "x"])
def test_missing_or_malformed_resume_gives_no_jobs(rc):
    assert work_history(rc) == []


def test_skips_malformed_and_empty_entries_and_caps_count():
    rc = {"experience": ["bad", {}, {"title": "", "company": ""}]
          + [{"company": f"C{i}", "title": "T"} for i in range(MAX_ENTRIES + 5)]}
    jobs = work_history(rc)
    assert [j["company"] for j in jobs] == [f"C{i}" for i in range(MAX_ENTRIES - 3)]


def test_config_endpoint_serves_work_history(monkeypatch):
    from types import SimpleNamespace
    from backend.api import routes_autofill

    persona = SimpleNamespace(contact={}, work_auth={}, demographics={}, compensation={}, preferences={},
                              resume_content={"experience": [{"company": "Acme", "title": "Dev",
                                                              "date": "Jan 2020 - Feb 2021"}]})
    monkeypatch.setattr(routes_autofill, "get_persona", lambda db, create=False: persona)
    monkeypatch.setattr(routes_autofill, "SessionLocal", lambda: SimpleNamespace(close=lambda: None))
    monkeypatch.setattr(routes_autofill, "_json_setting", lambda db, key, default: default)
    monkeypatch.setattr(routes_autofill, "current_file_meta", lambda db: None)
    out = routes_autofill.autofill_config()
    assert out["work_history"][0]["company"] == "Acme"
    assert out["work_history"][0]["end_year"] == 2021


@pytest.mark.parametrize("raw, expected", [
    ("linkedin.com/in/jane-doe", "https://www.linkedin.com/in/jane-doe"),
    ("www.linkedin.com/in/x", "https://www.linkedin.com/in/x"),
    ("github.com/janedoe", "https://github.com/janedoe"),
    ("https://janedoe.dev/", "https://janedoe.dev/"),
    ("http://site.dev", "http://site.dev"),
    ("  ", ""),
])
def test_full_url(raw, expected):
    from backend.autofill_schema import full_url
    assert full_url(raw) == expected


def test_projected_profile_links_are_full_urls():
    from backend.autofill_schema import project_answers
    out = project_answers({"contact": {"linkedin": "linkedin.com/in/a", "github": "github.com/a"}})
    assert out["linkedin"] == "https://www.linkedin.com/in/a"
    assert out["github"] == "https://github.com/a"


from backend.autofill_work_history import degree_aliases  # noqa: E402

RESUME = {"education": [{"degree": "M.S., Computer Science, Dec 2025"}, {"degree": "B.S., Computer Science, Dec 2023"}]}


@pytest.mark.parametrize("degree, first", [
    ("Master's", "m.s."),            # generic answer: the résumé says which master's
    ("Bachelor's", "b.s."),
    ("Master of Arts", "m.a."),      # a specific answer wins over the résumé
    ("MBA", "mba"),
    ("PhD", "ph.d."),
])
def test_degree_aliases_start_with_the_specific_degree(degree, first):
    aliases = degree_aliases(degree, RESUME)
    assert aliases[0] == first


def test_degree_aliases_include_the_level_words():
    aliases = degree_aliases("Master's", RESUME)
    assert "master of science" in aliases and "master's degree" in aliases
    assert "m.a." not in aliases


@pytest.mark.parametrize("degree", ["", "High school", "Certificate"])
def test_unknown_degree_has_no_aliases(degree):
    assert degree_aliases(degree, RESUME) == []


def test_generic_degree_without_resume_uses_level_words_only():
    assert degree_aliases("Master's", None)[0] == "master's degree"


# --- education entries (Workday "My Experience" → Education) ------------------

from backend.autofill_work_history import education_history  # noqa: E402


def test_education_splits_degree_field_and_graduation():
    rc = {"education": [
        {"school": "State University", "location": "Springfield, IL", "degree": "M.S., Computer Science, Dec 2025"},
        {"school": "State University", "degree": "B.S., Computer Science, Dec 2023"},
    ]}
    got = education_history(rc)
    assert [e["school"] for e in got] == ["State University", "State University"]
    assert got[0]["degree"] == "M.S."
    assert got[0]["field_of_study"] == "Computer Science"
    assert (got[0]["end_month"], got[0]["end_year"]) == (12, 2025)
    assert got[0]["degree_aliases"][:2] == ["m.s.", "ms"]
    assert "master's degree" in got[0]["degree_aliases"]
    assert got[1]["degree"] == "B.S." and got[1]["end_year"] == 2023
    assert "bachelor of science" in got[1]["degree_aliases"]


def test_education_reads_in_form_and_separate_keys():
    got = education_history({"education": [
        {"school": "Tech U", "degree": "Bachelor of Science in Electrical Engineering",
         "date": "Aug 2016 - May 2020", "gpa": "3.8"},
    ]})[0]
    assert got["degree"] == "Bachelor of Science"
    assert got["field_of_study"] == "Electrical Engineering"
    assert (got["start_year"], got["end_month"], got["end_year"]) == (2016, 5, 2020)
    assert got["gpa"] == "3.8"


@pytest.mark.parametrize("rc", [None, {}, {"education": "x"}, {"education": [{"location": "Nowhere"}, "junk"]}])
def test_education_tolerates_missing_or_malformed(rc):
    assert education_history(rc) == []


def test_config_endpoint_serves_education_history(monkeypatch):
    from types import SimpleNamespace
    from backend.api import routes_autofill

    persona = SimpleNamespace(contact={}, work_auth={}, demographics={}, compensation={}, preferences={},
                              resume_content={"education": [{"school": "Tech U", "degree": "B.S., Physics, 2019"}]})
    monkeypatch.setattr(routes_autofill, "get_persona", lambda db, create=False: persona)
    monkeypatch.setattr(routes_autofill, "SessionLocal", lambda: SimpleNamespace(close=lambda: None))
    monkeypatch.setattr(routes_autofill, "_json_setting", lambda db, key, default: default)
    monkeypatch.setattr(routes_autofill, "current_file_meta", lambda db: None)
    out = routes_autofill.autofill_config()
    assert out["education_history"][0]["field_of_study"] == "Physics"
    assert out["education_history"][0]["end_year"] == 2019
