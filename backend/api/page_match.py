"""Which stored job an application page belongs to.

The extension reports the links of the page you just applied on: the page itself, its
canonical link, and, inside an embedded form, the embed's own link. Each is tried as typed,
then cut back to the posting it applies to (`/apply`, `/application`, Workday's
`/apply/applyManually`), by exact URL, by its dedup id, and by the posting key that reads one
posting out of many link spellings (`scraper/_shared/postings.py`). Company + title, when the
page names both, is the last resort. Nothing found is None: a page SanaAI never saw is not a
job to create here.
"""
from collections.abc import Iterable
from urllib.parse import urlparse, urlunparse

from sqlalchemy.orm import Session

from backend.models.db import Job
from backend.scraper._shared.dedup import make_content_hash, make_external_id
from backend.scraper._shared.postings import posting_key

# Path segments that start the application form under a posting's own link.
_APPLY_SEGMENTS = {"apply", "application", "applymanually", "autofillwithresume", "usemylastapplication"}
MAX_PAGE_URLS = 6
MAX_URL_LENGTH = 2048


def posting_urls(url: str) -> list:
    """The link as typed, then the same link cut back to before its apply step."""
    out = [url]
    try:
        parsed = urlparse(url)
    except ValueError:
        return out
    segs = parsed.path.split("/")
    for i, seg in enumerate(segs):
        if seg.lower() in _APPLY_SEGMENTS and i > 1:
            cut = urlunparse(parsed._replace(path="/".join(segs[:i]), fragment=""))
            if cut not in out:
                out.append(cut)
            break
    return out


def _original(db: Session, job: Job | None) -> Job | None:
    if job is not None and job.duplicate_of:
        return db.query(Job).filter(Job.id == job.duplicate_of).first() or job
    return job


def _by_link(db: Session, url: str) -> Job | None:
    job = db.query(Job).filter((Job.url == url) | (Job.external_id == make_external_id("", "", url))).first()
    if job is not None:
        return job
    key = posting_key(url)
    if not key:
        return None
    # Prefer a job still in view over a copy the filters set aside.
    rows = db.query(Job).filter(Job.posting_key == key).order_by(Job.discovered_at.asc()).all()
    return next((r for r in rows if r.status != "ignored"), rows[0] if rows else None)


def find_job_for_page(db: Session, urls: Iterable[str], company: str = "", title: str = "") -> Job | None:
    """The stored job the application page at one of `urls` is for, or None."""
    for url in urls:
        for candidate in posting_urls(url):
            job = _by_link(db, candidate)
            if job is not None:
                return _original(db, job)
    if company.strip() and title.strip():
        job = db.query(Job).filter(Job.content_hash == make_content_hash(company, title)).first()
        return _original(db, job)
    return None
