import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from fetch_voa import parse, refusal
from ingest_exams import load
from load_articles import insert
from write_questions import draft

STORY = "The old bridge was opened again on Monday. " * 40


def page(credit: str, story: str = STORY) -> str:
    return f"""<h1> A bridge </h1><div class="wsw">
    <div class="wsw__embed"><div><p>Photo (AP)</p></div></div>
    <p>And now, Words and Their Stories, from VOA Learning English.</p>
    <p>{story}</p><p>And that’s Words and Their Stories.</p>
    <p>Until next time, I’m Ann Lee.</p><p><em>{credit}</em></p>
    <p>_______</p><p><strong>bridge</strong> n. a word</p></div><p>Share</p>"""


def test_keeps_only_the_story():
    title, story, credit = parse(page("Ann Lee wrote this story for VOA Learning English."))
    assert title == "A bridge"
    assert story == [STORY.strip()]
    assert refusal(title, story, credit) is None
    assert refusal(*parse(page("Andrew Smith wrote this story."))) is None


def test_refuses_what_the_rule_does_not_allow():
    voa = "Ann Lee wrote this story for VOA Learning English."
    cases = {
        "Bo Ray reported this story for the Associated Press. Ann Lee adapted it for "
        "Learning English.": "mentions Associated Press",
        "Ann Lee adapted this story, written for Learning English.": "adapted from another text",
        "Ann Lee wrote this story for City Magazine.": "written for someone else",
        "": "no line saying who wrote it",
    }
    for credit, reason in cases.items():
        assert refusal(*parse(page(credit))) == reason
    assert refusal(*parse(page(voa, STORY + "He told AFP so."))) == "mentions AFP"
    assert refusal(*parse(page(voa, "Too short."))) == "2 words"


def test_draft_loads_once_it_is_solved(tmp_path):
    article = {
        "title": "A | B",
        "url": "https://x/a/b/12.html",
        "paragraphs": ["One / two.", "End."],
    }
    questions = [
        {"prompt": "Why?", "choices": ["a", "b", "c", "d"]},
        {"prompt": "Bad", "choices": ["a", "a", "c", "d"]},
    ]
    lines = draft(article, questions, "ielts", "EASY")
    assert lines[2:] == ["U|Why?|a|b|c|d"]
    path = tmp_path / "exam.txt"
    path.write_text("\n".join([*lines[:2], "Q|Why?|a|b|c|d|note"]))
    exam = load(path)
    assert exam["code"] == "ielts-12"
    assert "One, two.\nEnd.\nSource: VOA" in exam["items"][0]["content"]


def test_article_is_saved_as_a_credited_draft():
    article = {
        "title": "Bird's nest",
        "url": "https://x/a/12.html",
        "paragraphs": ["It's one.", "Two."],
        "credit": "Ann Lee wrote this story.",
        "fetched_at": "2026-12-28",
        "terms": "https://x/terms",
    }
    sql = insert(article, "ielts", "EASY")
    assert "'DRAFT'" in sql and "'PUBLISHED'" not in sql
    assert "'Bird''s nest'" in sql and "It''s one.\n\nTwo." in sql
    assert "https://x/a/12.html" in sql and "Ann Lee wrote this story." in sql
    assert "on conflict (id) do nothing" in sql
