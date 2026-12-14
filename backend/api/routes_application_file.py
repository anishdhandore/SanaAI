"""The résumé file attached to job applications: kept byte for byte as uploaded, so the
employer gets the user's own layout. The extension fetches it when it fills a form."""
import os
import re
from typing import Optional

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response

from backend.models.db import ApplicationFile, SessionLocal, utcnow
from backend.api.routes_resumes import PDF_MAX_BYTES

router = APIRouter(prefix="/application-file", tags=["application-file"])

# Extension → (mime type, the bytes such a file starts with).
_KINDS = {
    ".pdf": ("application/pdf", (b"%PDF",)),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", (b"PK\x03\x04",)),
    ".doc": ("application/msword", (b"\xd0\xcf\x11\xe0",)),
}
_NAME_MAX = 150


def clean_filename(name: str) -> str:
    """The file's own name without any folder part or control characters, at most _NAME_MAX long; 400 when nothing usable is left."""
    base = os.path.basename((name or "").replace("\\", "/"))
    base = re.sub(r"[\x00-\x1f\x7f]", "", base).strip()
    if not base or base.startswith("."):
        raise HTTPException(status_code=400, detail="The file needs a name")
    stem, ext = os.path.splitext(base)
    return stem[: _NAME_MAX - len(ext)] + ext


def file_kind(filename: str, data: bytes) -> str:
    """The mime type for a PDF or Word file whose bytes match its extension; 400 otherwise."""
    ext = os.path.splitext(filename)[1].lower()
    kind = _KINDS.get(ext)
    if not kind:
        raise HTTPException(status_code=400, detail="Choose a PDF or Word file (.pdf, .doc or .docx)")
    mime, magics = kind
    if not any(data.startswith(m) for m in magics):
        raise HTTPException(status_code=400, detail=f"That file isn't a real {ext[1:].upper()} file")
    return mime


def file_meta(row: Optional[ApplicationFile]) -> Optional[dict]:
    """What the page and the extension show about the file, without its bytes."""
    if not row:
        return None
    return {"filename": row.filename, "mime": row.mime, "size": row.size,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None}


def current_file_meta(db) -> Optional[dict]:
    return file_meta(db.query(ApplicationFile).first())


@router.get("")
def get_application_file():
    """The stored file's name, type, size and date, or {"file": null}."""
    db = SessionLocal()
    try:
        return {"file": current_file_meta(db)}
    finally:
        db.close()


@router.post("")
async def upload_application_file(file: UploadFile = File(...)):
    """Store the uploaded PDF or Word file as the one attached to applications, replacing any earlier one."""
    filename = clean_filename(file.filename)
    data = await file.read(PDF_MAX_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="That file is empty")
    if len(data) > PDF_MAX_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    mime = file_kind(filename, data)
    db = SessionLocal()
    try:
        row = db.query(ApplicationFile).first()
        if row is None:
            row = ApplicationFile(filename=filename, mime=mime, size=len(data), data=data)
            db.add(row)
        else:
            row.filename, row.mime, row.size, row.data = filename, mime, len(data), data
            row.updated_at = utcnow()
        db.commit()
        db.refresh(row)
        return {"file": file_meta(row)}
    finally:
        db.close()


@router.delete("")
def delete_application_file():
    """Stop attaching a file to applications."""
    db = SessionLocal()
    try:
        row = db.query(ApplicationFile).first()
        if row is not None:
            db.delete(row)
            db.commit()
        return {"file": None}
    finally:
        db.close()


@router.get("/download")
def download_application_file():
    """The stored file's bytes, exactly as uploaded. 404 when there is none."""
    db = SessionLocal()
    try:
        row = db.query(ApplicationFile).first()
        if row is None:
            raise HTTPException(status_code=404, detail="No application file")
        ascii_name = row.filename.encode("ascii", "ignore").decode() or "resume"
        ascii_name = ascii_name.replace('"', "")
        return Response(content=row.data, media_type=row.mime, headers={
            "Content-Disposition": f'attachment; filename="{ascii_name}"',
            "Cache-Control": "no-store",
        })
    finally:
        db.close()
