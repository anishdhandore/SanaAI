"""Skills for an application's Skills box: the résumé's skills as standard names, picked by
Claude for the role, with the résumé's own list as the fallback."""
from backend.autofill_skills import parse_skills, resume_skills
from backend.models.db import Persona, Setting

SKILLS = {
    "Languages": "C++17/20 (STL), Python3, Java, TypeScript/JavaScript (ES6+), SQL",
    "Backend": "Node.js (Express/Fastify), REST/gRPC",
    "Cloud & DevOps": "AWS (EC2, S3, RDS, Lambda), Docker, CI/CD",
}


def test_resume_skills_splits_and_cleans_the_skills_section():
    assert resume_skills({"skills": SKILLS}) == [
        "C++17/20", "Python3", "Java", "TypeScript", "JavaScript", "SQL",
        "Node.js", "REST", "gRPC", "AWS", "Docker", "CI/CD",
    ]


def test_resume_skills_reads_lists_and_drops_duplicates():
    assert resume_skills({"skills": ["Python, Go", {"items": "python; Rust"}]}) == ["Python", "Go", "Rust"]
    assert resume_skills({}) == [] and resume_skills({"skills": None}) == []


def test_parse_skills_keeps_short_unique_names():
    raw = 'Here: {"skills": ["Python", "python", "  React  ", 5, "' + "x" * 60 + '", "Docker"]}'
    assert parse_skills(raw) == ["Python", "React", "Docker"]
    assert parse_skills("no json") == [] and parse_skills('{"skills": "Python"}') == []
    assert len(parse_skills('{"skills": [' + ",".join(f'"S{i}"' for i in range(30)) + "]}")) == 20


def _seed(test_db, skills=SKILLS):
    from backend.seed import seed_settings
    test_db.add(Setting(key="dashboard_api_key", value=""))
    test_db.commit()
    seed_settings(test_db)
    test_db.add(Persona(id=1, contact={"first_name": "Sam"}, work_auth={}, preferences={},
                        resume_content={"skills": skills}, qa_bank=[]))
    test_db.commit()


def test_endpoint_returns_claudes_pick_for_the_role(api_client, test_db, monkeypatch):
    _seed(test_db)
    seen = {}

    async def fake(prompt, system, max_tokens=0):
        seen["prompt"] = prompt
        return {"text": '{"skills": ["Python", "Amazon Web Services", "Docker"]}'}
    monkeypatch.setattr("backend.api.routes_autofill.call_autofill_llm", fake, raising=True)
    r = api_client.post("/api/autofill/skills", json={"company": "Acme", "position": "Backend Engineer"})
    assert r.status_code == 200
    assert r.json() == {"skills": ["Python", "Amazon Web Services", "Docker"], "by": "claude"}
    assert "Backend Engineer" in seen["prompt"] and "Node.js" in seen["prompt"]


def test_endpoint_falls_back_to_the_resume_list_when_claude_fails(api_client, test_db, monkeypatch):
    _seed(test_db)

    async def fail(*a, **k):
        raise RuntimeError("no subscription")
    monkeypatch.setattr("backend.api.routes_autofill.call_autofill_llm", fail, raising=True)
    data = api_client.post("/api/autofill/skills", json={}).json()
    assert data["by"] == "resume" and data["skills"][:3] == ["C++17/20", "Python3", "Java"]


def test_endpoint_with_no_resume_skills_skips_claude(api_client, test_db, monkeypatch):
    _seed(test_db, skills={})

    async def boom(*a, **k):
        raise AssertionError("Claude should not be called")
    monkeypatch.setattr("backend.api.routes_autofill.call_autofill_llm", boom, raising=True)
    assert api_client.post("/api/autofill/skills", json={}).json() == {"skills": [], "by": "resume"}


def test_endpoint_without_claude_uses_the_resume_list(api_client, test_db, monkeypatch):
    _seed(test_db)

    async def boom(*a, **k):
        raise AssertionError("Claude should not be called")
    monkeypatch.setattr("backend.api.routes_autofill.call_autofill_llm", boom, raising=True)
    data = api_client.post("/api/autofill/skills", json={"no_claude": True}).json()
    assert data["by"] == "resume" and "Docker" in data["skills"]
