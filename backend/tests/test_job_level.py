"""Job seniority from the title and the years of experience the description asks for."""
import pytest

from backend.analyzer.job_level import classify, required_years, title_level


@pytest.mark.parametrize("title, level", [
    ("Software Engineer Intern", "intern"),
    ("Year at Palantir - Forward Deployed Software Engineer, Internship", "intern"),
    ("Software Engineer, New Grad", "entry"),
    ("NVIDIA 2027 New College Graduate: Deep Learning", "entry"),
    ("Junior Backend Developer", "entry"),
    ("Software Engineer I, Payments", "entry"),
    ("Site Reliability Engineer 1", "entry"),
    ("Associate Software Engineer", "entry"),
    ("Software Engineer II", "mid"),
    ("Software Engineering MTS", "mid"),
    ("Member of Technical Staff", "mid"),
    ("Senior Software Engineer - Data Platform", "senior"),
    ("Sr. DevOps Engineer", "senior"),
    ("Software Engineering SMTS", "senior"),
    ("Senior Member of Technical Staff", "senior"),
    ("Staff Software Engineer", "lead"),
    ("Principal Platform Engineer", "lead"),
    ("Lead Forward Deployed Engineer", "lead"),
    ("Distinguished Member of Technical Staff", "lead"),
    ("Senior Staff Engineer", "lead"),
    ("Senior Manager, Site Reliability", "lead"),
    ("Engineering Manager, Platform", "lead"),
])
def test_title_levels(title, level):
    assert title_level(title) == level


def test_a_title_naming_several_levels_takes_the_lowest():
    assert title_level("Backend Software Development Engineer - Mid/Senior/Lead/Principal") == "mid"
    assert title_level("Senior / Principal Angular Frontend Engineer") == "senior"


def test_plain_titles_state_no_level():
    for title in ("Software Engineer", "Forward Deployed Engineer", "AI Engineer", "DevOps Engineer"):
        assert title_level(title) is None, title


@pytest.mark.parametrize("text, years", [
    ("You have 5+ years of software engineering experience.", 5),
    ("3-5 years of relevant experience building software systems", 3),
    ("Minimum of two (2) years of professional experience", 2),
    ("Six or more years of relevant experience in cloud engineering", 6),
    ("5+ years in DevOps, build and release, or infrastructure engineering", 5),
    ("4+ years of non-internship professional software development", 4),
    ("Experience: 3+ years", 3),
    ("a total of 1.5+ years of experience as a software engineer", 1),
    ("Minimum years of experience: 3", 3),
    ("<li>2+ years hands-on experience with Kubernetes</li>", 2),
])
def test_required_years(text, years):
    assert required_years(text) == years


@pytest.mark.parametrize("text", [
    "For over 55 years ASM has been ahead of what's next.",
    "Founded 10 years ago, we serve customers worldwide.",
    "Our history spans over 200 years.",
    "Over the past 3 years we grew to 500 people.",
    "",
])
def test_company_history_is_not_a_requirement(text):
    assert required_years(text) is None


def test_the_first_requirement_wins_over_preferred_ones():
    jd = "Basic qualifications: 2+ years of software experience. Preferred: 6+ years of experience with Go."
    assert required_years(jd) == 2


def test_years_raise_a_plain_title():
    assert classify("Software Engineer", "5+ years of backend experience") == ("senior", 5)
    assert classify("Forward Deployed Engineer", "2+ years of engineering experience") == ("mid", 2)
    assert classify("AI Engineer", "0-1 years of experience") == ("entry", 0)


def test_the_higher_signal_wins():
    assert classify("Software Engineer II", "5+ years of experience")[0] == "senior"
    assert classify("Senior Software Engineer", "2+ years of experience")[0] == "senior"
    assert classify("Software Engineer", "10+ years of industry experience")[0] == "lead"


def test_an_intern_title_stays_intern():
    assert classify("Machine Learning Engineer, Intern", "3+ years of coursework experience")[0] == "intern"


def test_no_signal_is_unknown():
    assert classify("Software Engineer", "Build great things with us.") == ("unknown", None)
    assert classify("Software Engineer", None) == ("unknown", None)
