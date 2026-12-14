"""The install-wide title include rule (title_include_global): it applies to every company
without its own title_include_expr, and a company's own rule still wins."""
from backend.scraper._shared.filters import _apply_company_filters, effective_include_expr

# The rule set on this install for DevOps / AI / Forward Deployed / software roles.
TECH_RULE = (
    '(Software OR Backend OR "Back End" OR Frontend OR "Front End" OR "Full Stack" OR Fullstack'
    ' OR Platform OR Infrastructure OR Cloud OR DevOps OR "Dev Ops" OR SRE OR "Site Reliability"'
    ' OR AI OR ML OR "Machine Learning" OR "Artificial Intelligence" OR LLM OR GenAI OR "Deep Learning"'
    ' OR "Applied Scientist" OR "Research Engineer" OR "Forward Deployed" OR FDE'
    ' OR "Solutions Engineer" OR "Member of Technical Staff" OR MTS OR SWE OR Developer'
    ' OR "Data Engineer" OR "Data Scientist" OR "Systems Engineer" OR Kubernetes OR Automation)'
)


class _Company:
    def __init__(self, include_expr=None, exclude=None):
        self.title_include_expr = include_expr
        self.title_exclude_keywords = exclude or []


def _titles(jobs):
    return [j["title"] for j in jobs]


def _jobs(*titles):
    return [{"title": t} for t in titles]


def test_company_without_a_rule_uses_the_global_one():
    assert effective_include_expr(_Company(), "DevOps OR AI") == "DevOps OR AI"


def test_company_rule_wins_over_the_global_one():
    assert effective_include_expr(_Company("Quant"), "DevOps OR AI") == "Quant"


def test_blank_company_rule_falls_back_to_the_global_one():
    assert effective_include_expr(_Company("   "), "DevOps") == "DevOps"


def test_no_rule_anywhere_keeps_every_title():
    kept, rejected = _apply_company_filters(_jobs("Account Executive", "Chef"), _Company(), [], "")
    assert _titles(kept) == ["Account Executive", "Chef"] and rejected == []


def test_global_rule_keeps_devops_ai_and_forward_deployed_roles():
    wanted = (
        "Forward Deployed Engineer",
        "Forward Deployed Software Engineer, AI",
        "DevOps Engineer II",
        "Site Reliability Engineer",
        "AI Engineer",
        "Machine Learning Engineer",
        "Member of Technical Staff",
        "Software Engineer, Backend",
        "Cloud Infrastructure Engineer",
        "Applied AI Engineer",
        "Senior SRE",
    )
    kept, rejected = _apply_company_filters(_jobs(*wanted), _Company(), [], TECH_RULE)
    assert _titles(kept) == list(wanted), _titles(rejected)


def test_global_rule_drops_non_engineering_roles():
    unwanted = ("Account Executive", "Recruiting Coordinator", "Office Manager", "Paralegal",
                "Retail Store Associate", "Maintenance Technician")
    kept, _ = _apply_company_filters(_jobs(*unwanted), _Company(), [], TECH_RULE)
    assert kept == []


def test_short_keywords_match_whole_words_only():
    """"AI" must not hit "Maintenance" or "Paid"; "ML" must not hit "HTML"."""
    kept, _ = _apply_company_filters(
        _jobs("Maintenance Lead", "Paid Media Specialist", "HTML Email Specialist"), _Company(), [], "AI OR ML")
    assert kept == []


def test_global_exclude_still_applies_with_the_global_include():
    kept, _ = _apply_company_filters(
        _jobs("DevOps Engineer", "DevOps Engineering Manager"), _Company(), ["manager"], TECH_RULE)
    assert _titles(kept) == ["DevOps Engineer"]


def test_company_rule_replaces_the_global_rule_entirely():
    kept, _ = _apply_company_filters(
        _jobs("Quant Developer", "DevOps Engineer"), _Company("Quant"), [], TECH_RULE)
    assert _titles(kept) == ["Quant Developer"]
