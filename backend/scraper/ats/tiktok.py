"""TikTok careers: lifeattiktok.com's own search API.

lifeattiktok.com/search renders from one JSON endpoint, so a page scrape finds no job links:

    POST https://api.lifeattiktok.com/api/v1/public/supplier/search/job/posts
    {"keyword": "", "limit": 200, "offset": 0, "location_code_list": ["CT_114"]}

It wants a `website-path: tiktok` header. `location_code_list` takes TikTok's city codes
(CT_*); a country code (CN_6, the United States) matches nothing (Dec 2026). Each job carries
its id, title, description, requirements and city with its region and country.

A saved search URL may name cities and words: lifeattiktok.com/search?location=CT_114&keyword=AI
(`location` repeats or is comma-separated). With none, every TikTok job is read (about 3,500,
18 pages) and the company's location filters decide what is kept.
"""
import asyncio
import logging
from urllib.parse import parse_qs, urlparse

import httpx

from backend.scraper._shared.filters import _validate_job
from backend.scraper._shared.urls import host_matches

logger = logging.getLogger("jobnavigator.scraper.ats.tiktok")

API = "https://api.lifeattiktok.com/api/v1/public/supplier/search/job/posts"
SITE = "https://lifeattiktok.com"
PAGE = 200
MAX_PAGES = 25
PAUSE = 1.0
_HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                          "Chrome/131.0.0.0 Safari/537.36",
            "Accept": "application/json", "Accept-Language": "en", "Content-Type": "application/json",
            "Referer": SITE + "/", "website-path": "tiktok"}


def is_tiktok(url: str) -> bool:
    """A TikTok job search: lifeattiktok.com/search[?…], not one posting (/search/<id>)."""
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    return host_matches(url, "lifeattiktok.com") and (parsed.path or "/").rstrip("/") == "/search"


def search_body(url: str) -> dict:
    """The API filters a saved search URL asks for."""
    q = parse_qs(urlparse(url).query)
    codes = [c.strip() for v in q.get("location") or [] for c in v.split(",") if c.strip()]
    keyword = (q.get("keyword") or [""])[0].strip()
    body = {"keyword": keyword}
    if codes:
        body["location_code_list"] = codes
    return body


def _places(item: dict) -> list:
    """"City, Region, Country" from the nested city_info chain, outermost last."""
    parts, node = [], item.get("city_info")
    while isinstance(node, dict):
        name = node.get("en_name") or node.get("i18n_name") or node.get("name")
        if name and name not in parts:
            parts.append(name)
        node = node.get("parent")
    return [", ".join(parts)] if parts else []


def _description(item: dict) -> str | None:
    text = "\n\n".join(p.strip() for p in (item.get("description"), item.get("requirement")) if p and p.strip())
    return text[:30_000] if len(text) >= 50 else None


def to_job(item: dict) -> dict:
    places = _places(item)
    return {"title": (item.get("title") or "").strip(), "url": f"{SITE}/search/{item.get('id')}",
            "location": places[0] if places else None, "locations": places,
            "description": _description(item)}


async def _post(body: dict, fetch):
    if fetch is not None:
        return await fetch(body)
    # API is a fixed host, never taken from the saved URL, so no SSRF check is needed.
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(API, json=body, headers=_HEADERS)
    if resp.status_code != 200:
        return resp.status_code, None
    try:
        return 200, resp.json()
    except ValueError:
        return resp.status_code, None


def _page_of(data) -> tuple[list, int] | None:
    """(postings, total) from an answer, or None when it is not a successful one."""
    if not isinstance(data, dict) or data.get("code") not in (0, None):
        return None
    inner = data.get("data")
    if not isinstance(inner, dict):
        return None
    return inner.get("job_post_list") or [], int(inner.get("count") or 0)


async def scrape(url: str, debug: bool = False, fetch=None, pause: float = PAUSE) -> list[dict] | tuple:
    """Every job of one saved TikTok search, PAGE at a time. A refused first page raises (the
    scrape log names the status); a refused later page keeps what was read."""
    body = search_body(url)
    jobs, rejected, seen = [], [], set()
    total, offset, page = None, 0, 0
    while page < MAX_PAGES and (total is None or offset < total):
        if page and pause:
            await asyncio.sleep(pause)
        status, data = await _post({**body, "limit": PAGE, "offset": offset}, fetch)
        parsed = _page_of(data) if status == 200 else None
        if parsed is None:
            if page == 0:
                raise RuntimeError(f"TikTok jobs API answered {status}")
            logger.warning(f"TikTok jobs API answered {status} at offset {offset}; keeping {len(jobs)} jobs")
            break
        items, count = parsed
        if total is None:
            total = count
        if not items:
            break
        for item in items:
            if item.get("id") in seen:
                continue
            seen.add(item.get("id"))
            job = to_job(item)
            reason = _validate_job(job["title"], job["url"])
            if reason is None:
                jobs.append(job)
            elif debug:
                rejected.append({"title": job["title"], "url": job["url"], "selector": "tiktok_api", "reason": reason})
        offset += len(items)
        page += 1
    if total and offset < total:
        logger.warning(f"TikTok: read {offset} of {total} postings (page cap {MAX_PAGES})")
    logger.info(f"TikTok: {len(jobs)} jobs of {total or 0}")
    return (jobs, rejected) if debug else jobs
