"""The skills to add to an application's Skills box (Workday's "Type to Add Skills"):
the résumé's skills as short, standard names a skills search finds, most relevant to
the role first. Claude does the cleanup; a plain split of the résumé is the fallback."""
import json
import re

from backend.analyzer.model_json import first_json_object

MAX_SKILLS = 20
MAX_SKILL_CHARS = 40

# "C++17/20 (STL)" → "C++17/20": the bracket is a detail, not a skill name.
_PARENS = re.compile(r"\s*\([^)]*\)")
# A slash between two real words is two skills ("TypeScript/JavaScript"); between
# short tokens it is one name ("CI/CD", "C++17/20").
_WORD = re.compile(r"^[A-Za-z][A-Za-z.+#-]{2,}$")


def _split_top_level(text: str) -> list:
    """Split on commas and semicolons that are not inside brackets."""
    parts, depth, cur = [], 0, []
    for ch in text:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if ch in ",;" and depth == 0:
            parts.append("".join(cur))
            cur = []
        else:
            cur.append(ch)
    parts.append("".join(cur))
    return parts


def _skill_strings(skills) -> list:
    """Every skill line in the résumé's skills node, whether a dict of categories, a list or a string."""
    if isinstance(skills, str):
        return [skills]
    if isinstance(skills, dict):
        out = []
        for v in skills.values():
            out.extend(_skill_strings(v))
        return out
    if isinstance(skills, list):
        out = []
        for v in skills:
            out.extend(_skill_strings(v) if not isinstance(v, dict) else _skill_strings(v.get("items") or v.get("skills") or v.get("name") or ""))
        return out
    return []


def resume_skills(resume_content: dict) -> list:
    """The résumé's skills as separate names, in résumé order, without duplicates."""
    out, seen = [], set()
    for line in _skill_strings((resume_content or {}).get("skills")):
        for part in _split_top_level(line):
            name = _PARENS.sub("", part).strip(" .")
            pieces = name.split("/")
            if len(pieces) > 1 and all(_WORD.match(p.strip()) for p in pieces):
                names = [p.strip() for p in pieces]
            else:
                names = [name]
            for n in names:
                key = n.lower()
                if n and len(n) <= MAX_SKILL_CHARS and key not in seen:
                    seen.add(key)
                    out.append(n)
    return out


_INSTRUCTIONS = """You are adding skills to a job application's Skills box, which searches a standard skills list.

Role: {position}
Company: {company}

The candidate's résumé skills section:
{skills}

Return up to {max_skills} skills, most relevant to the role first, as the short standard names a skills search would find (for example "Python", "React", "Amazon Web Services", "PostgreSQL", "Docker"). Use only skills the résumé lists; drop versions, brackets and sub-details, and split combined entries. No soft skills.

Reply with JSON only: {{"skills": ["...", "..."]}}"""


def build_skills_prompt(resume_content: dict, company: str, position: str, max_skills: int = MAX_SKILLS) -> str:
    skills = json.dumps((resume_content or {}).get("skills") or {}, ensure_ascii=False, indent=1)
    return _INSTRUCTIONS.format(position=position or "(unknown role)", company=company or "(unknown company)",
                                skills=skills, max_skills=max_skills)


def parse_skills(raw: str, max_skills: int = MAX_SKILLS) -> list:
    """The skill names from Claude's reply: short strings, no duplicates, at most max_skills."""
    body = first_json_object(raw or "")
    try:
        data = json.loads(body) if body else {}
    except ValueError:
        return []
    items = data.get("skills") if isinstance(data, dict) else None
    if not isinstance(items, list):
        return []
    out, seen = [], set()
    for s in items:
        if not isinstance(s, str):
            continue
        s = " ".join(s.split())
        if s and len(s) <= MAX_SKILL_CHARS and s.lower() not in seen:
            seen.add(s.lower())
            out.append(s)
    return out[:max_skills]
