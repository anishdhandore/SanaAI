"""Jobs → Industry and Job title filters (GET /api/jobs and /api/jobs/facets).

Industry comes from the tracked company's `industry`; jobs from untracked or
unlabelled companies fall under "none". Job title groups match words in the title,
with short words ("ai", "api") matching only as whole words.
"""


def _seed(db):
    from backend.models.db import Company, Job, Setting
    db.add(Setting(key="dashboard_api_key", value=""))
    db.add(Company(name="Nvidia", industry="Semiconductors", aliases=["NVIDIA Corp"]))
    db.add(Company(name="Stripe", industry="Fintech"))
    db.add(Company(name="Plain Co"))  # tracked, no industry
    rows = [
        ("j1", "Nvidia", "Senior AI/ML Engineer"),
        ("j2", "NVIDIA Corp", "ASIC Verification Engineer"),
        ("j3", "Stripe", "Backend Engineer, API Platform"),
        ("j4", "Stripe", "Capital Markets Analyst"),
        ("j5", "Plain Co", "Software Engineer"),
        ("j6", "Untracked LLC", "Account Executive"),
    ]
    for ext, company, title in rows:
        db.add(Job(external_id=ext, content_hash=f"h{ext}", company=company, title=title,
                   url=f"https://x.com/{ext}", status="new", source="playwright_url"))
    db.commit()


def _titles(client, query):
    data = client.get(f"/api/jobs?{query}").json()
    return sorted(j["title"] for j in data["jobs"])


def _by_name(rows):
    return {r["name"]: r["count"] for r in rows}


def test_industry_filter_matches_company_names_and_aliases(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "industry=Semiconductors") == [
        "ASIC Verification Engineer", "Senior AI/ML Engineer"]


def test_industry_none_picks_unlabelled_and_untracked(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "industry=none") == ["Account Executive", "Software Engineer"]


def test_industry_facets_count_each_industry(api_client, test_db):
    _seed(test_db)
    data = api_client.get("/api/jobs/facets").json()
    assert _by_name(data["industries"]) == {"Semiconductors": 2, "Fintech": 2, "none": 2}


def test_role_ai_ml_matches_whole_words_only(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "role=ai_ml") == ["Senior AI/ML Engineer"]


def test_role_backend_does_not_match_capital(api_client, test_db):
    """'api' is a short word: it must not match inside 'Capital'."""
    _seed(test_db)
    assert _titles(api_client, "role=backend") == ["Backend Engineer, API Platform"]


def test_roles_combine_with_or(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "role=software,embedded") == [
        "ASIC Verification Engineer", "Software Engineer"]


def test_role_facets_count_with_role_filter_lifted(api_client, test_db):
    _seed(test_db)
    roles = {r["name"]: r["count"] for r in api_client.get("/api/jobs/facets?role=ai_ml").json()["roles"]}
    assert roles["ai_ml"] == 1
    assert roles["backend"] == 1
    assert roles["software"] == 1


def test_industry_and_role_combine(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "industry=Fintech&role=backend") == ["Backend Engineer, API Platform"]
