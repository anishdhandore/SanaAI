"""Work history for the extension's autofill, read from the Persona's résumé.

Application forms (Workday's "My Experience" page) ask for each past job as
separate fields: title, company, location, start/end month and year, "I currently
work here", and a description. The résumé stores each job as one entry with a
free-text date range ("Nov 2025 - Present"), so this module splits it into those
fields. Nothing is invented: a part the résumé doesn't give is left as None and
the extension leaves that field empty.
"""
from __future__ import annotations

import re

MAX_ENTRIES = 10

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12,
}
_CURRENT_WORDS = ("present", "current", "now", "today", "ongoing")
# "(Full-time)", "(Part-time)", "(Contract)" etc. describe the arrangement, not the title.
_EMPLOYMENT_TYPE = re.compile(
    r"\s*[\(\[]\s*(full[\s-]?time|part[\s-]?time|contract(or)?|intern(ship)?|temporary|"
    r"freelance|remote|hybrid|on[\s-]?site)\s*[\)\]]\s*$",
    re.IGNORECASE,
)
_RANGE_SPLIT = re.compile(r"\s+(?:-|–|—|to)\s+|\s*[–—]\s*")


def _parse_point(text: str) -> tuple[int | None, int | None, bool]:
    """One end of a date range -> (month, year, is_current)."""
    t = (text or "").strip().lower()
    if not t:
        return None, None, False
    if any(w in t for w in _CURRENT_WORDS):
        return None, None, True
    year_match = re.search(r"\b(19|20)\d{2}\b", t)
    year = int(year_match.group(0)) if year_match else None
    month = None
    word = re.search(r"\b([a-z]{3,9})\b", t)
    if word and word.group(1)[:4].rstrip(".") in _MONTHS:
        month = _MONTHS[word.group(1)[:4]]
    elif word and word.group(1)[:3] in _MONTHS:
        month = _MONTHS[word.group(1)[:3]]
    else:
        numeric = re.match(r"^(\d{1,2})\s*[/.-]\s*(?:19|20)\d{2}$", t)
        if numeric and 1 <= int(numeric.group(1)) <= 12:
            month = int(numeric.group(1))
    return month, year, False


def parse_date_range(text: str) -> dict:
    """'Nov 2025 - Present' -> start/end month and year, and whether it's current."""
    parts = [p for p in _RANGE_SPLIT.split((text or "").strip()) if p and p.strip()]
    start = _parse_point(parts[0]) if parts else (None, None, False)
    end = _parse_point(parts[1]) if len(parts) > 1 else (None, None, False)
    return {
        "start_month": start[0], "start_year": start[1],
        "end_month": end[0], "end_year": end[1],
        "current": end[2] or start[2],
    }


def _clean(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def _description(entry: dict) -> str:
    text = _clean(entry.get("description"))
    bullets = entry.get("bullets")
    if isinstance(bullets, str):
        bullets = [bullets]
    lines = [f"• {_clean(b)}" for b in (bullets or []) if _clean(b)]
    return "\n".join([text] + lines if text else lines)


def work_history(resume_content) -> list[dict]:
    """The résumé's jobs, newest first as written, split into form fields."""
    rc = resume_content if isinstance(resume_content, dict) else {}
    experience = rc.get("experience")
    if not isinstance(experience, list):
        return []
    jobs = []
    for entry in experience[:MAX_ENTRIES]:
        if not isinstance(entry, dict):
            continue
        title = _EMPLOYMENT_TYPE.sub("", _clean(entry.get("title")))
        company = _clean(entry.get("company"))
        if not title and not company:
            continue
        jobs.append({
            "title": title,
            "company": company,
            "location": _clean(entry.get("location")),
            **parse_date_range(_clean(entry.get("date"))),
            "description": _description(entry),
        })
    return jobs


# --- degree -----------------------------------------------------------------
# Forms list degrees as "M.S.", "Master of Science" or "Master's Degree"; the
# Persona says "Master's" and the résumé "M.S., Computer Science". These are the
# spellings of each, so the extension can match whichever the form uses.
_DEGREES = {
    "ms": ("master", ["m.s.", "ms", "m.sc.", "msc", "master of science"]),
    "ma": ("master", ["m.a.", "ma", "master of arts"]),
    "mba": ("master", ["mba", "master of business administration"]),
    "meng": ("master", ["m.eng.", "meng", "master of engineering"]),
    "bs": ("bachelor", ["b.s.", "bs", "b.sc.", "bsc", "bachelor of science"]),
    "ba": ("bachelor", ["b.a.", "ba", "bachelor of arts"]),
    "beng": ("bachelor", ["b.eng.", "beng", "bachelor of engineering"]),
    "phd": ("doctorate", ["ph.d.", "phd", "doctor of philosophy"]),
}
_LEVELS = {
    "master": ["master's degree", "masters degree", "master's", "masters", "master"],
    "bachelor": ["bachelor's degree", "bachelors degree", "bachelor's", "bachelors", "bachelor"],
    "doctorate": ["doctorate", "doctoral degree", "doctor"],
    "associate": ["associate's degree", "associate degree", "associate's", "associate"],
}


def _specific_degree(text: str) -> str | None:
    """'M.S., Computer Science' -> 'ms'; 'Master of Science' -> 'ms'."""
    t = (text or "").lower()
    head = re.split(r"[,(]| in ", t)[0].strip()
    compact = re.sub(r"[^a-z]", "", head)
    for code, (_, aliases) in _DEGREES.items():
        if compact == code or any(head == a or head.startswith(a + " ") for a in aliases if len(a) > 4):
            return code
    return None


def _level(text: str) -> str | None:
    t = (text or "").lower()
    code = _specific_degree(t)
    if code:
        return _DEGREES[code][0]
    for level in _LEVELS:
        if level in t or (level == "doctorate" and "phd" in t.replace(".", "")):
            return level
    return None


def degree_aliases(degree: str, resume_content) -> list[str]:
    """Spellings of the Persona's degree: its specific form (from the answer, or
    the résumé's latest degree at the same level) first, then the level's words."""
    level = _level(degree)
    if not level:
        return []
    code = _specific_degree(degree)
    if not code:
        rc = resume_content if isinstance(resume_content, dict) else {}
        for entry in rc.get("education") or []:
            if isinstance(entry, dict):
                c = _specific_degree(_clean(entry.get("degree")))
                if c and _DEGREES[c][0] == level:
                    code = c
                    break
    aliases = list(_DEGREES[code][1]) if code else []
    return aliases + [a for a in _LEVELS[level] if a not in aliases]


# --- education entries --------------------------------------------------------
# A résumé line "M.S., Computer Science, Dec 2025" or "Bachelor of Science in
# Electrical Engineering" holds the degree, the field and often the graduation
# date. Workday's Education list wants each in its own box, one entry per degree.
_YEAR = re.compile(r"\b(19|20)\d{2}\b")


def _split_degree(text: str) -> tuple[str, str, str]:
    """(degree, field of study, date text) from one résumé degree line."""
    text = _clean(text)
    parts = [p.strip() for p in text.split(",") if p.strip()]
    date = ""
    if parts and _YEAR.search(parts[-1]):
        date = parts.pop()
    if not parts:
        return "", "", date
    head, rest = parts[0], parts[1:]
    m = re.match(r"(.+?)\s+in\s+(.+)", head, flags=re.IGNORECASE)
    if m:
        return m.group(1).strip(), m.group(2).strip(), date
    return head, (rest[0] if rest else ""), date


def education_history(resume_content) -> list[dict]:
    """The résumé's degrees as written, split into form fields, with the degree's
    spellings so a Degree dropdown ("M.S." / "Master's Degree") can be matched."""
    rc = resume_content if isinstance(resume_content, dict) else {}
    education = rc.get("education")
    if not isinstance(education, list):
        return []
    out = []
    for entry in education[:MAX_ENTRIES]:
        if not isinstance(entry, dict):
            continue
        school = _clean(entry.get("school")) or _clean(entry.get("institution"))
        degree, field, date = _split_degree(entry.get("degree"))
        if not school and not degree:
            continue
        field = _clean(entry.get("field_of_study")) or _clean(entry.get("field")) or field
        date = _clean(entry.get("date")) or _clean(entry.get("graduation")) or date
        dates = parse_date_range(date)
        if dates["end_year"] is None and dates["start_year"] is not None:
            # a single date is the graduation, not a start
            dates = {**dates, "end_month": dates["start_month"], "end_year": dates["start_year"],
                     "start_month": None, "start_year": None}
        out.append({
            "school": school,
            "degree": degree,
            "degree_aliases": degree_aliases(degree, None) if degree else [],
            "field_of_study": field,
            "start_year": dates["start_year"],
            "end_month": dates["end_month"],
            "end_year": dates["end_year"],
            "gpa": _clean(str(entry.get("gpa") or "")),
        })
    return out
