"""Jobs → Level filter: each job's seniority is set when it is written, and
GET /api/jobs?level= and /api/jobs/facets read it."""


def _seed(db):
    from backend.models.db import Job, Setting
    db.add(Setting(key="dashboard_api_key", value=""))
    rows = [
        ("j1", "Software Engineer, New Grad", None),
        ("j2", "Software Engineer", "You have 3+ years of backend experience."),
        ("j3", "Senior Software Engineer", None),
        ("j4", "Staff DevOps Engineer", None),
        ("j5", "Forward Deployed Engineer", "Help customers ship."),
        ("j6", "Machine Learning Intern", None),
    ]
    for ext, title, desc in rows:
        db.add(Job(external_id=ext, content_hash=f"h{ext}", company="Acme", title=title, description=desc,
                   url=f"https://x.com/{ext}", status="new", source="playwright_url"))
    db.commit()


def _titles(client, query):
    return sorted(j["title"] for j in client.get(f"/api/jobs?{query}").json()["jobs"])


def test_seniority_is_set_when_a_job_is_saved(test_db):
    from backend.models.db import Job
    _seed(test_db)
    got = {j.title: (j.seniority, j.min_years_exp) for j in test_db.query(Job).all()}
    assert got["Software Engineer, New Grad"] == ("entry", None)
    assert got["Software Engineer"] == ("mid", 3)
    assert got["Staff DevOps Engineer"] == ("lead", None)
    assert got["Forward Deployed Engineer"] == ("unknown", None)


def test_seniority_follows_a_new_description(test_db):
    from backend.models.db import Job
    _seed(test_db)
    job = test_db.query(Job).filter(Job.title == "Forward Deployed Engineer").one()
    job.description = "Requirements: 6+ years of software engineering experience."
    test_db.commit()
    test_db.refresh(job)
    assert (job.seniority, job.min_years_exp) == ("senior", 6)


def test_level_filter_picks_levels(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "level=entry,mid") == ["Software Engineer", "Software Engineer, New Grad"]


def test_level_unknown_includes_unclassified_rows(api_client, test_db):
    from backend.models.db import Job
    _seed(test_db)
    test_db.query(Job).filter(Job.title == "Senior Software Engineer").update({Job.seniority: None})
    test_db.commit()
    assert _titles(api_client, "level=unknown") == ["Forward Deployed Engineer", "Senior Software Engineer"]


def test_level_facets_count_every_level_in_ladder_order(api_client, test_db):
    _seed(test_db)
    levels = api_client.get("/api/jobs/facets?level=entry").json()["levels"]
    assert [r["name"] for r in levels] == ["intern", "entry", "mid", "senior", "lead", "unknown"]
    assert {r["name"]: r["count"] for r in levels} == {
        "intern": 1, "entry": 1, "mid": 1, "senior": 1, "lead": 1, "unknown": 1}
    assert all(r["label"] for r in levels)


def test_level_combines_with_role(api_client, test_db):
    _seed(test_db)
    assert _titles(api_client, "level=lead&role=cloud_devops") == ["Staff DevOps Engineer"]


def test_backfill_classifies_rows_that_have_no_level(test_db):
    """Rows from before the column (or written by a bulk statement) get their level at startup."""
    from backend.models.db import Job, backfill_job_seniority
    _seed(test_db)
    test_db.query(Job).update({Job.seniority: None, Job.min_years_exp: None})
    test_db.commit()
    assert backfill_job_seniority(batch=2) == 6
    test_db.expire_all()
    got = {j.title: (j.seniority, j.min_years_exp) for j in test_db.query(Job).all()}
    assert got["Software Engineer"] == ("mid", 3)
    assert got["Machine Learning Intern"] == ("intern", None)
    assert backfill_job_seniority() == 0
