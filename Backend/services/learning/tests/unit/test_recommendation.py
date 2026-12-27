"""Which lessons are suggested next, and in what order."""

import uuid
from dataclasses import dataclass

from learning.services.recommendation import CatalogLesson, recommend

EXAM = uuid.uuid4()


@dataclass
class Done:
    lesson_id: uuid.UUID
    highest_score: float
    completed_at: None = None


def topic(name: str, *levels: str, parent=None, access="public") -> list[CatalogLesson]:
    category_id = uuid.uuid4()
    return [
        CatalogLesson(uuid.uuid4(), f"{name} {i}", level, access, category_id, name, parent)
        for i, level in enumerate(levels, 1)
    ]


def titles(recs):
    return [(r.lesson.title, r.reason) for r in recs]


def test_new_learner_starts_with_an_easy_lesson_of_each_topic():
    catalog = topic("Grammar", "easy", "easy") + topic("Hard", "hard") + topic("Words", "easy")
    assert titles(recommend(catalog, [], [], is_vip=False)) == [
        ("Grammar 1", "start"),
        ("Words 1", "start"),
    ]


def test_low_score_is_reviewed_before_anything_new_in_that_topic():
    grammar = topic("Grammar", "easy", "easy")
    recs = recommend(grammar, [Done(grammar[0].id, 45)], [], is_vip=False)
    assert titles(recs) == [("Grammar 1", "review")]
    assert "45 điểm" in recs[0].message


def test_middling_score_stays_on_the_level_and_offers_a_retry():
    grammar = topic("Grammar", "easy", "medium", "easy")
    recs = recommend(grammar, [Done(grammar[0].id, 65)], [], is_vip=False)
    assert titles(recs) == [("Grammar 3", "continue"), ("Grammar 1", "retry")]


def test_passing_moves_up_a_level():
    grammar = topic("Grammar", "easy", "easy", "medium")
    recs = recommend(grammar, [Done(grammar[0].id, 80)], [], is_vip=False)
    assert titles(recs) == [("Grammar 3", "level_up")]


def test_a_course_is_followed_in_order_then_the_next_course_starts():
    first = topic("TOEIC 450", "easy", "easy", parent=EXAM)
    second = topic("TOEIC 700", "medium", "medium", parent=EXAM)
    catalog = first + second
    halfway = recommend(catalog, [Done(first[0].id, 95)], [], is_vip=False)
    assert titles(halfway)[0] == ("TOEIC 450 2", "continue")
    finished = recommend(catalog, [Done(first[1].id, 95), Done(first[0].id, 95)], [], is_vip=False)
    assert titles(finished)[0] == ("TOEIC 700 1", "level_up")


def test_saved_but_unstudied_lessons_are_suggested():
    words = topic("Words", "hard", "hard")
    recs = recommend(words, [Done(words[0].id, 90)], [words[0].id, words[1].id], is_vip=False)
    assert ("Words 2", "continue") in titles(recs)
    recs = recommend(words, [], [words[1].id], is_vip=False)
    assert titles(recs) == [("Words 2", "favorite")]


def test_vip_lessons_are_only_suggested_to_vip():
    vip = topic("Reading", "easy", access="vip")
    assert recommend(vip, [], [vip[0].id], is_vip=False) == []
    assert len(recommend(vip, [], [vip[0].id], is_vip=True)) == 1


def test_attempts_on_lessons_no_longer_published_are_ignored():
    grammar = topic("Grammar", "easy")
    recs = recommend(grammar, [Done(uuid.uuid4(), 10)], [], is_vip=False)
    assert titles(recs) == [("Grammar 1", "start")]


def test_never_more_than_the_limit_or_the_same_lesson_twice():
    catalog = [x for i in range(9) for x in topic(f"T{i}", "easy", "easy")]
    done = [Done(x.id, s) for x, s in zip(catalog, [10, 60, 90, 20, 70, 85], strict=False)]
    recs = recommend(catalog, done, [x.id for x in catalog], is_vip=False)
    ids = [r.lesson.id for r in recs]
    assert len(ids) == len(set(ids)) == 5
