"""Answers learned from the user, and questions handed to Claude.

The extension leaves a question blank when no Persona field covers it ("How did you
hear about this job?", "Preferred Name", "Have you worked here before?"). Two things
fill those:

- learned answers: when the user answers such a question themselves, the extension
  saves it into the Persona's Q&A bank (``upsert_answer``), and the config serves the
  short ones back (``saved_answers``) so the same question is filled on the next form;
- Claude: whatever is still blank is sent, with its options, to the autofill model,
  which answers from the profile (``build_choose_prompt`` / ``parse_choices``).
"""
import json
import re

from backend.analyzer.model_json import first_json_object
from backend.analyzer.prompt_fence import fence, fence_notice

MAX_QUESTION_CHARS = 300
MAX_ANSWER_CHARS = 300          # a saved answer longer than this is an essay, not a field value
MAX_CHOSEN_ANSWER_CHARS = 200
MAX_CHOOSE_QUESTIONS = 40
MAX_OPTIONS = 80                # a country/state list is the rules' job, not Claude's

_NON_WORD = re.compile(r"[^a-z0-9]+")


def normalize_question(text) -> str:
    """Lower-case words only: "How did you hear about this job? *" -> "how did you hear about this job"."""
    return _NON_WORD.sub(" ", str(text or "").lower()).strip()


def _pair(entry) -> tuple:
    """(question, answer) of one bank entry, canonical {question, answer} or legacy {"<q>": "<a>"}."""
    if not isinstance(entry, dict):
        return "", ""
    if "question" in entry or "answer" in entry:
        return str(entry.get("question") or ""), str(entry.get("answer") or "")
    for k, v in entry.items():
        return str(k or ""), str(v or "")
    return "", ""


def upsert_answer(bank, question: str, answer: str) -> list:
    """A new bank with `answer` saved for `question`, replacing an entry for the same
    question (compared as normalized words). Raises ValueError on a blank or oversized value."""
    question = (question or "").strip()
    answer = (answer or "").strip()
    if not question or not answer:
        raise ValueError("question and answer are required")
    if len(question) > MAX_QUESTION_CHARS or len(answer) > MAX_ANSWER_CHARS:
        raise ValueError("question or answer too long")
    key = normalize_question(question)
    entry = {"question": question, "answer": answer, "source": "learned"}
    kept = [e for e in (bank or []) if normalize_question(_pair(e)[0]) != key]
    return [dict(e) for e in kept] + [entry]


def saved_answers(bank) -> list:
    """The bank's short answers as [{question, answer}], for the extension to fill with."""
    out = []
    for e in bank or []:
        q, a = _pair(e)
        q, a = q.strip(), a.strip()
        if q and a and len(a) <= MAX_ANSWER_CHARS:
            out.append({"question": q, "answer": a})
    return out


def clean_questions(raw) -> list:
    """Validated [{id, question, options|None}] from the extension's request, capped."""
    out = []
    for q in raw if isinstance(raw, list) else []:
        if len(out) >= MAX_CHOOSE_QUESTIONS:
            break
        if not isinstance(q, dict):
            continue
        qid = str(q.get("id") or "").strip()[:40]
        text = str(q.get("question") or "").strip()[:MAX_QUESTION_CHARS]
        if not qid or not text:
            continue
        opts = q.get("options")
        if isinstance(opts, list):
            opts = [str(o).strip()[:200] for o in opts if str(o or "").strip()]
            if len(opts) > MAX_OPTIONS:
                continue
            opts = opts or None
        else:
            opts = None
        out.append({"id": qid, "question": text, "options": opts})
    return out


_INSTRUCTIONS = """You are filling in a job application for the candidate below, at {company} for the role {position}.
Answer each question in the fenced list from the candidate's profile and saved answers only.

Rules:
- A question with "options": answer with exactly one of its options, copied verbatim.
- A question without options: a short answer (a few words), as the candidate would type it.
- Use null when the profile and saved answers don't tell you the truthful answer. A wrong
  answer on an application is worse than a blank one. You may still infer the obvious:
  a company that isn't in the work history is one the candidate hasn't worked for.
- Never invent facts, dates, numbers, names or credentials.

CANDIDATE PROFILE:
{profile}

SAVED ANSWERS (questions the candidate answered before):
{qa}

Reply with only this JSON: {{"answers": {{"<id>": "<answer>" or null}}}}"""


def build_choose_prompt(profile_txt: str, qa_txt: str, company: str, position: str, questions: list) -> str:
    """The prompt for Claude; the questions come off a web page, so they are fenced as data."""
    head = _INSTRUCTIONS.format(company=company or "(unknown company)", position=position or "(unknown role)",
                                profile=profile_txt or "(empty)", qa=qa_txt or "(empty)")
    listed = json.dumps(questions, ensure_ascii=False, indent=1)
    return head + "\n\n" + fence(listed, "APPLICATION QUESTIONS", note=False) + "\n\n" + fence_notice("APPLICATION QUESTIONS")


def parse_choices(raw: str, questions: list) -> dict:
    """{id: answer} from Claude's reply, keeping only answers that fit their question: an
    option field's answer must be one of its options (returned with the option's own
    spelling); a free answer must be short. Anything else is dropped."""
    body = first_json_object(raw or "")
    try:
        data = json.loads(body) if body else {}
    except ValueError:
        return {}
    answers = data.get("answers") if isinstance(data, dict) else None
    if not isinstance(answers, dict):
        return {}
    by_id = {q["id"]: q for q in questions}
    out = {}
    for qid, ans in answers.items():
        q = by_id.get(qid)
        if q is None or not isinstance(ans, str) or not ans.strip():
            continue
        ans = ans.strip()
        if q["options"]:
            match = next((o for o in q["options"] if o.strip().lower() == ans.lower()), None)
            if match is not None:
                out[qid] = match
        elif len(ans) <= MAX_CHOSEN_ANSWER_CHARS:
            out[qid] = ans
    return out
