"""ats/tiktok.py: TikTok's careers search through lifeattiktok.com's own API."""
import pytest

from backend.scraper.ats import tiktok

US = {"code": "CN_6", "en_name": "United States of America", "parent": None}


def _item(i, title="Site Reliability Engineer, Infrastructure", city="San Jose"):
    return {"id": str(7_700_000_000_000_000_000 + i), "title": title,
            "description": "Keep TikTok's infrastructure reliable. " * 3,
            "requirement": "5+ years of DevOps experience.",
            "city_info": {"code": "CT_1", "en_name": city,
                          "parent": {"code": "ST_1", "en_name": "California", "parent": US}}}


class FakeApi:
    def __init__(self, items, page=2, status=200, fail_from=None):
        self.items, self.page, self.status, self.fail_from, self.asked = items, page, status, fail_from, []

    async def __call__(self, body):
        self.asked.append(body)
        offset = body["offset"]
        if self.status != 200 or (self.fail_from is not None and offset >= self.fail_from):
            return 503, None
        chunk = self.items[offset:offset + self.page]
        return 200, {"code": 0, "message": "ok", "data": {"job_post_list": chunk, "count": len(self.items)}}


def test_is_tiktok():
    assert tiktok.is_tiktok("https://lifeattiktok.com/search")
    assert tiktok.is_tiktok("https://lifeattiktok.com/search/?location=CT_114")
    assert not tiktok.is_tiktok("https://lifeattiktok.com/search/7719100340684343557"), "one posting"
    assert not tiktok.is_tiktok("https://lifeattiktok.com/earlycareers")
    assert not tiktok.is_tiktok("https://evil-lifeattiktok.com/search")


def test_search_body_reads_places_and_keyword():
    body = tiktok.search_body("https://lifeattiktok.com/search?location=CT_1,CT_114&location=CT_2&keyword=%20AI%20")
    assert body == {"keyword": "AI", "location_code_list": ["CT_1", "CT_114", "CT_2"]}
    assert tiktok.search_body("https://lifeattiktok.com/search") == {"keyword": ""}


def test_to_job_builds_link_place_and_description():
    job = tiktok.to_job(_item(1))
    assert job["url"] == "https://lifeattiktok.com/search/7700000000000000001"
    assert job["location"] == "San Jose, California, United States of America"
    assert job["locations"] == [job["location"]]
    assert "DevOps" in job["description"] and "infrastructure" in job["description"]


def test_to_job_without_place_or_text():
    job = tiktok.to_job({"id": "1", "title": " Engineer ", "description": "", "city_info": None})
    assert job["title"] == "Engineer"
    assert job["location"] is None and job["locations"] == []
    assert job["description"] is None


@pytest.mark.asyncio
async def test_scrape_pages_through_every_posting_once():
    items = [_item(i, title=f"Software Engineer {i}") for i in range(5)] + [_item(0, title="Software Engineer 0")]
    api = FakeApi(items, page=2)
    jobs = await tiktok.scrape("https://lifeattiktok.com/search?location=CT_114", fetch=api, pause=0)
    assert [j["title"] for j in jobs] == [f"Software Engineer {i}" for i in range(5)], "the repeat is dropped"
    assert [b["offset"] for b in api.asked] == [0, 2, 4]
    assert all(b["location_code_list"] == ["CT_114"] for b in api.asked)


@pytest.mark.asyncio
async def test_a_refused_first_page_raises():
    with pytest.raises(RuntimeError, match="503"):
        await tiktok.scrape("https://lifeattiktok.com/search", fetch=FakeApi([_item(1)], status=503), pause=0)


@pytest.mark.asyncio
async def test_a_refused_later_page_keeps_what_was_read():
    items = [_item(i, title=f"Data Engineer {i}") for i in range(4)]
    jobs = await tiktok.scrape("https://lifeattiktok.com/search", fetch=FakeApi(items, page=2, fail_from=2), pause=0)
    assert len(jobs) == 2


@pytest.mark.asyncio
async def test_page_cap_stops_reading(monkeypatch):
    monkeypatch.setattr(tiktok, "MAX_PAGES", 2)
    items = [_item(i, title=f"ML Engineer {i}") for i in range(10)]
    api = FakeApi(items, page=2)
    jobs = await tiktok.scrape("https://lifeattiktok.com/search", fetch=api, pause=0)
    assert len(jobs) == 4 and len(api.asked) == 2


def test_company_pages_and_scrape_type_route_tiktok():
    from backend.api.routes_companies import detect_scrape_type
    from backend.scraper.sources.company_pages import _needs_browser
    assert detect_scrape_type("https://lifeattiktok.com/search") == "TikTok API"
    assert not _needs_browser(["https://lifeattiktok.com/search"])
