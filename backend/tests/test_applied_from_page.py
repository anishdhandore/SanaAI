"""POST /api/jobs/applied-from-page: the extension saw an application go through on a
company's site, and the job SanaAI already has for that posting is marked applied."""
import pytest

from backend.api.page_match import posting_urls


def _seed(db, *, url, status="new", title="Software Engineer", company="Acme", ext="j1"):
    from backend.models.db import Job, Setting
    if not db.query(Setting).filter(Setting.key == "dashboard_api_key").first():
        db.add(Setting(key="dashboard_api_key", value=""))
    job = Job(external_id=ext, content_hash=f"h-{ext}", company=company, title=title,
              url=url, status=status, source="playwright_url")
    db.add(job)
    db.commit()
    return job


def _post(client, **body):
    return client.post("/api/jobs/applied-from-page", json=body)


@pytest.mark.parametrize("url, cut", [
    ("https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000001/apply",
     "https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000001"),
    ("https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin-TX/Software-Engineer_R123/apply/applyManually",
     "https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin-TX/Software-Engineer_R123"),
    ("https://jobs.ashbyhq.com/acme/0b1c2d3e-0000-4000-8000-000000000001/application",
     "https://jobs.ashbyhq.com/acme/0b1c2d3e-0000-4000-8000-000000000001"),
])
def test_posting_urls_cut_back_to_the_posting(url, cut):
    assert posting_urls(url) == [url, cut]


def test_a_plain_link_is_tried_as_is():
    assert posting_urls("https://boards.greenhouse.io/acme/jobs/123") == ["https://boards.greenhouse.io/acme/jobs/123"]


def test_exact_link_marks_the_job_applied_and_opens_an_application(api_client, test_db):
    from backend.models.db import Application, Job
    job = _seed(test_db, url="https://acme.com/careers/42")
    r = _post(api_client, urls=["https://acme.com/careers/42"])
    assert r.status_code == 200
    assert r.json() == {"matched": True, "id": str(job.id), "company": "Acme",
                        "title": "Software Engineer", "already": False, "status": "applied"}
    test_db.expire_all()
    assert test_db.get(Job, job.id).status == "applied"
    app = test_db.query(Application).filter(Application.job_id == job.id).one()
    assert app.status_transitions[0]["source"] == "extension"


def test_lever_apply_page_finds_the_posting(api_client, test_db):
    job = _seed(test_db, url="https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000001")
    r = _post(api_client, urls=["https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000001/apply"])
    assert r.json()["matched"] is True and r.json()["id"] == str(job.id)


def test_greenhouse_embed_finds_the_board_posting(api_client, test_db):
    job = _seed(test_db, url="https://job-boards.greenhouse.io/acme/jobs/4455667788")
    r = _post(api_client, urls=["https://careers.acme.com/open-roles",
                                "https://boards.greenhouse.io/embed/job_app?for=acme&token=4455667788"])
    assert r.json()["matched"] is True and r.json()["id"] == str(job.id)


def test_workday_apply_flow_finds_the_requisition(api_client, test_db):
    job = _seed(test_db, url="https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Remote/Software-Engineer_R123")
    r = _post(api_client, urls=["https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin-TX/Software-Engineer_R123/apply/applyManually"])
    assert r.json()["matched"] is True and r.json()["id"] == str(job.id)


def test_company_and_title_are_the_last_resort(api_client, test_db):
    from backend.scraper._shared.dedup import make_content_hash
    job = _seed(test_db, url="https://acme.com/careers/42")
    job.content_hash = make_content_hash("Acme", "Software Engineer")
    test_db.commit()
    r = _post(api_client, urls=["https://elsewhere.example/apply/9"], company="Acme", title="Software Engineer")
    assert r.json()["id"] == str(job.id)


def test_an_unknown_page_changes_nothing(api_client, test_db):
    from backend.models.db import Application, Job
    _seed(test_db, url="https://acme.com/careers/42")
    r = _post(api_client, urls=["https://other.example/jobs/1"])
    assert r.json() == {"matched": False}
    assert test_db.query(Job).count() == 1
    assert test_db.query(Application).count() == 0


def test_an_already_applied_job_is_left_alone(api_client, test_db):
    from backend.models.db import Application
    job = _seed(test_db, url="https://acme.com/careers/42", status="new")
    test_db.add(Application(job_id=job.id, status="interview"))
    test_db.commit()
    r = _post(api_client, urls=["https://acme.com/careers/42"])
    assert r.json()["already"] is True
    assert test_db.query(Application).count() == 1


def test_an_ignored_job_is_marked_too(api_client, test_db):
    job = _seed(test_db, url="https://acme.com/careers/42", status="ignored")
    r = _post(api_client, urls=["https://acme.com/careers/42"])
    assert r.json()["status"] == "applied" and r.json()["id"] == str(job.id)


@pytest.mark.parametrize("body", [{}, {"urls": []}, {"urls": "https://a.com"}, {"urls": ["javascript:alert(1)"]}])
def test_bad_input_is_refused(api_client, test_db, body):
    _seed(test_db, url="https://acme.com/careers/42")
    assert api_client.post("/api/jobs/applied-from-page", json=body).status_code == 400
