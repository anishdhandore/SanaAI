"""The résumé file attached to applications: stored byte for byte, one per account,
served back unchanged, and named in the extension's autofill config."""
from backend.models.db import Setting

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
DOCX = b"PK\x03\x04" + b"\x00" * 40


def _seed(test_db):
    test_db.add(Setting(key="dashboard_api_key", value=""))
    test_db.commit()
    from backend.seed import seed_settings, seed_persona
    seed_settings(test_db)
    seed_persona(test_db)


def _upload(client, name, data, mime="application/pdf"):
    return client.post("/api/application-file", files={"file": (name, data, mime)})


def test_no_file_to_start(api_client, test_db):
    _seed(test_db)
    assert api_client.get("/api/application-file").json() == {"file": None}
    assert api_client.get("/api/application-file/download").status_code == 404
    assert api_client.get("/api/autofill/config").json()["resume_file"] is None


def test_upload_keeps_the_exact_bytes(api_client, test_db):
    _seed(test_db)
    r = _upload(api_client, "SamRiveraResume.pdf", PDF)
    assert r.status_code == 200
    meta = r.json()["file"]
    assert meta["filename"] == "SamRiveraResume.pdf"
    assert meta["size"] == len(PDF) and meta["mime"] == "application/pdf"

    got = api_client.get("/api/application-file/download")
    assert got.status_code == 200
    assert got.content == PDF
    assert got.headers["content-type"] == "application/pdf"
    assert 'filename="SamRiveraResume.pdf"' in got.headers["content-disposition"]

    cfg = api_client.get("/api/autofill/config").json()
    assert cfg["resume_file"]["filename"] == "SamRiveraResume.pdf"
    assert "data" not in cfg["resume_file"]


def test_a_new_upload_replaces_the_old_one(api_client, test_db):
    _seed(test_db)
    _upload(api_client, "old.pdf", PDF)
    r = _upload(api_client, "Sam Rivera.docx", DOCX,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    assert r.status_code == 200
    assert api_client.get("/api/application-file").json()["file"]["filename"] == "Sam Rivera.docx"
    assert api_client.get("/api/application-file/download").content == DOCX
    from backend.models.db import ApplicationFile
    assert test_db.query(ApplicationFile).count() == 1


def test_delete_stops_attaching(api_client, test_db):
    _seed(test_db)
    _upload(api_client, "r.pdf", PDF)
    assert api_client.delete("/api/application-file").json() == {"file": None}
    assert api_client.get("/api/application-file").json() == {"file": None}
    assert api_client.get("/api/autofill/config").json()["resume_file"] is None


def test_rejects_other_types_and_fakes(api_client, test_db):
    _seed(test_db)
    assert _upload(api_client, "photo.png", b"\x89PNG....", "image/png").status_code == 400
    assert _upload(api_client, "fake.pdf", b"not a pdf at all", "application/pdf").status_code == 400
    assert _upload(api_client, "empty.pdf", b"", "application/pdf").status_code == 400
    assert api_client.get("/api/application-file").json() == {"file": None}


def test_rejects_files_over_the_limit(api_client, test_db):
    _seed(test_db)
    from backend.api.routes_resumes import PDF_MAX_BYTES
    big = PDF + b"0" * PDF_MAX_BYTES
    assert _upload(api_client, "big.pdf", big).status_code == 400


def test_filename_loses_folders_and_control_characters():
    from backend.api.routes_application_file import clean_filename
    assert clean_filename("../../etc/Resume.pdf") == "Resume.pdf"
    assert clean_filename("C:\\Users\\sam\\My\x07Resume.pdf") == "MyResume.pdf"
    assert clean_filename("a" * 300 + ".pdf").endswith(".pdf")
    assert len(clean_filename("a" * 300 + ".pdf")) == 150
