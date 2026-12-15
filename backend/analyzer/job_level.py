"""Job seniority: intern / entry / mid / senior / lead, worked out from the title and the
years of experience the description asks for. Drives the Jobs → Level filter.

Two signals, combined so a job is never placed below what either one says:

1. The title. "New Grad", "Junior", "Engineer I" read as entry; "II", "MTS" as mid;
   "Senior", "Sr.", "III", "SMTS" as senior; "Staff", "Principal", "Lead", "Manager",
   "Director" as lead. A title naming several levels ("Mid/Senior/Lead") takes the
   lowest, since the posting is open to it.
2. The description. The first "N+ years ... experience" it states (the basic
   qualifications come before the preferred ones), mapped 0-1 → entry, 2-4 → mid,
   5-7 → senior, 8+ → lead.

An intern title is always intern. With neither signal the job is "unknown".
"""
import html as _html
import re

INTERN, ENTRY, MID, SENIOR, LEAD, UNKNOWN = "intern", "entry", "mid", "senior", "lead", "unknown"
LEVELS = (INTERN, ENTRY, MID, SENIOR, LEAD)
LEVEL_LABELS = {
    INTERN: "Internship",
    ENTRY: "Entry level · 0–1 yrs",
    MID: "Mid level · 2–4 yrs",
    SENIOR: "Senior · 5–7 yrs",
    LEAD: "Staff / Lead · 8+ yrs",
    UNKNOWN: "Not stated",
}
_RANK = {lvl: i for i, lvl in enumerate(LEVELS)}

# Years above this are company history ("over 20 years of experience serving..."), not a requirement.
MAX_YEARS = 15

_INTERN_RE = re.compile(r"\b(intern|internship|co-?op|apprentice(ship)?)\b")
_TITLE_LEVELS = (
    (ENTRY, re.compile(
        r"\b(new grad(uate)?s?|graduate|entry[ -]level|early[ -]career|junior|jr|university|campus"
        r"|associate (software|engineer|developer|data|ml|ai|cloud|devops)|engineer i|developer i"
        r"|engineer 1|developer 1|swe i|swe 1|level i|l3|e3|ic1|ic2)\b")),
    (MID, re.compile(
        r"\b(engineer ii|developer ii|engineer 2|developer 2|swe ii|swe 2|level ii|mts|member of technical staff"
        r"|mid|intermediate"
        r"|l4|e4|ic3)\b")),
    (SENIOR, re.compile(
        r"\b(senior|sr|smts|engineer iii|developer iii|engineer 3|developer 3|engineer iv|level iii"
        r"|l5|e5|ic4)\b")),
    (LEAD, re.compile(
        r"\b(staff|principal|distinguished|lead|lmts|pmts|manager|director|head of|vp|vice president"
        r"|fellow|l6|l7|e6|e7|ic5|ic6)\b")),
)

# "Senior Staff", "Senior Manager", "Sr Director": senior is the lower word, but the role is above it.
_SENIOR_LEAD_RE = re.compile(r"\b(senior|sr) (staff|principal|manager|director|lead|architect)\b")

# Member of Technical Staff ladders: plain MTS is mid; senior is SMTS; lead and up is LMTS/PMTS/DMTS/CMTS.
_MTS_LEAD_RE = re.compile(r"\b((distinguished|principal|lead|consulting) member of technical staff|dmts|cmts)\b")
_MTS_SENIOR_RE = re.compile(r"\bsenior member of technical staff\b")

_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
          "eight": 8, "nine": 9, "ten": 10, "twelve": 12, "fifteen": 15}
# A number, never the tail of another ("1.5" is 1, not 5); its decimal part is dropped.
_NUM = r"(?<![\d.])(\d{1,2}|" + "|".join(_WORDS) + r")(?:\.\d)?"
# "5+ years", "3-5 years", "3 to 5 yrs", "minimum of two (2) years", "six or more years"
_YEARS_RE = re.compile(
    _NUM + r"(?:\s*\(\d{1,2}\))?\s*\+?\s*(?:or more\s+|(?:-|–|to)\s*" + _NUM + r"\s*\+?\s*)?(?:years?|yrs?)\b")
# The years count only when they read as a requirement: "experience" right after them
# ("5+ years of backend experience") or just before ("Experience: 5+ years"), or the years
# lead straight into the work ("5+ years in DevOps", "3+ years building APIs"). Company
# history ("for over 55 years ASM has...", "founded 10 years ago") matches none of these.
_EXPERIENCE_AFTER = re.compile(r"^[^.;\n]{0,70}?\bexperience\b")
_WORK_AFTER = re.compile(
    r"^['’]?\s*(of\s+)?(professional|industry|relevant|hands[- ]on|proven|practical|production|"
    r"in|working|building|developing|designing|writing|supporting|leading|shipping|fluency|"
    r"software|engineering|programming|coding|full[- ]time|post[- ]grad|non[- ]internship)\b")
_EXPERIENCE_BEFORE = re.compile(r"\bexperience\b[^.;\n]{0,25}$")
_HISTORY_BEFORE = re.compile(r"\b(for (over|more than|nearly|almost)|over the (past|last)|in the (past|last))\s*$")
# Workday-style field: "Minimum years of experience: 3"
_MIN_FIELD_RE = re.compile(r"minimum (?:years|yrs) of experience\s*:?\s*(\d{1,2})")
_TAGS = re.compile(r"<[^>]+>")


def _norm_title(title: str) -> str:
    t = (title or "").lower()
    t = re.sub(r"[/\-,()|:&_.]", " ", t)
    return " ".join(t.split())


def title_level(title: str) -> str | None:
    """The level a title states, the lowest when it names several, or None."""
    t = _norm_title(title)
    if not t:
        return None
    if _INTERN_RE.search(t):
        return INTERN
    # on the raw title: "Senior Staff" is above senior, "Senior / Staff" is a range that starts at senior
    raw = " ".join((title or "").lower().split())
    if _SENIOR_LEAD_RE.search(raw) or _MTS_LEAD_RE.search(t):
        return LEAD
    if _MTS_SENIOR_RE.search(t):
        return SENIOR
    for level, pattern in _TITLE_LEVELS:
        if pattern.search(t):
            return level
    return None


def _to_int(token: str) -> int:
    return int(token) if token.isdigit() else _WORDS[token]


def required_years(description: str) -> int | None:
    """The first minimum years of experience a description asks for, or None."""
    if not description:
        return None
    text = _html.unescape(_TAGS.sub(" ", description)).lower()
    field = _MIN_FIELD_RE.search(text)
    if field and int(field.group(1)) <= MAX_YEARS:
        return int(field.group(1))
    for m in _YEARS_RE.finditer(text):
        years = _to_int(m.group(1))
        if years > MAX_YEARS:
            continue
        after = text[m.end():m.end() + 80]
        before = text[max(0, m.start() - 30):m.start()]
        if _HISTORY_BEFORE.search(before):
            continue
        if _EXPERIENCE_AFTER.search(after) or _WORK_AFTER.search(after.lstrip()) or _EXPERIENCE_BEFORE.search(before):
            return years
    return None


def years_level(years: int | None) -> str | None:
    if years is None:
        return None
    if years <= 1:
        return ENTRY
    if years <= 4:
        return MID
    if years <= 7:
        return SENIOR
    return LEAD


def classify(title: str, description: str | None) -> tuple[str, int | None]:
    """(level, required years) for one job; level is "unknown" when nothing says."""
    by_title = title_level(title)
    years = required_years(description or "")
    if by_title == INTERN:
        return INTERN, years
    by_years = years_level(years)
    found = [lvl for lvl in (by_title, by_years) if lvl]
    if not found:
        return UNKNOWN, years
    return max(found, key=_RANK.__getitem__), years
