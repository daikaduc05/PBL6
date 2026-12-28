"""Which lessons should this learner do next, and why.

Plain rules, no AI: free, predictable and always available. The study coach
is given this same list, so what it suggests are lessons that exist.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any, Literal, Protocol
from uuid import UUID

REVIEW_BELOW = 50  # the lesson did not stick: do it again first
PASS_SCORE = 80  # same bar the course pages use for "done"

_LEVELS = ["easy", "medium", "hard"]
_MAX_REVIEWS = 2
_MAX_TOPICS = 3
_MAX_FAVORITES = 2

Reason = Literal["roadmap", "review", "continue", "level_up", "favorite", "retry", "start"]


@dataclass(frozen=True)
class CatalogLesson:
    """A published lesson. The catalog lists them in study order."""

    id: UUID
    title: str
    level: str
    access: str
    category_id: UUID
    category_name: str
    parent_category_id: UUID | None


class Attempt(Protocol):
    lesson_id: Any
    highest_score: Any
    completed_at: Any


@dataclass(frozen=True)
class Recommendation:
    lesson: CatalogLesson
    reason: Reason
    message: str


def _next_in_topic(
    studied: CatalogLesson, score: float, unseen: list[CatalogLesson]
) -> CatalogLesson | None:
    """The next new lesson after `studied`: a harder one once it was passed,
    otherwise the same level. Falls back to the rest of the topic (a course
    has a single level, so that is simply its next lesson), then to a sibling
    topic that is not easier (the next course)."""
    rank = _LEVELS.index(studied.level)
    wanted = min(rank + 1, len(_LEVELS) - 1) if score >= PASS_SCORE else rank
    same = [x for x in unseen if x.category_id == studied.category_id]
    siblings = [
        x
        for x in unseen
        if studied.parent_category_id is not None
        and x.parent_category_id == studied.parent_category_id
        and x.category_id != studied.category_id
    ]
    not_easier = [x for x in same if _LEVELS.index(x.level) >= rank]
    for group in (
        [x for x in same if x.level == _LEVELS[wanted]],
        not_easier,
        [x for x in siblings if x.level == _LEVELS[wanted]],
    ):
        if group:
            return group[0]
    return None


def recommend(
    catalog: list[CatalogLesson],
    attempts: Iterable[Attempt],
    favorite_ids: Iterable[UUID],
    *,
    is_vip: bool,
    limit: int = 5,
) -> list[Recommendation]:
    """`attempts` and `favorite_ids` are newest first."""
    # A locked lesson is not a useful next step for a normal account.
    open_lessons = [x for x in catalog if is_vip or x.access != "vip"]
    by_id = {x.id: x for x in open_lessons}
    done = [(by_id[a.lesson_id], a.highest_score) for a in attempts if a.lesson_id in by_id]
    seen = {lesson.id for lesson, _ in done}
    unseen = [x for x in open_lessons if x.id not in seen]
    picks: dict[UUID, Recommendation] = {}

    def add(lesson: CatalogLesson, reason: Reason, message: str) -> None:
        picks.setdefault(lesson.id, Recommendation(lesson, reason, message))

    for lesson, score in [d for d in done if d[1] < REVIEW_BELOW][:_MAX_REVIEWS]:
        add(
            lesson, "review", f"Bạn được {score:.0f} điểm ở bài này, nên ôn lại trước khi học tiếp."
        )

    latest_per_topic: dict[UUID, tuple[CatalogLesson, float]] = {}
    for lesson, score in done:
        latest_per_topic.setdefault(lesson.category_id, (lesson, score))
    for lesson, score in list(latest_per_topic.values())[:_MAX_TOPICS]:
        if score < REVIEW_BELOW:
            continue
        following = _next_in_topic(lesson, score, unseen)
        if following is None:
            continue
        if _LEVELS.index(following.level) > _LEVELS.index(lesson.level):
            add(
                following,
                "level_up",
                f"Bạn đạt {score:.0f} điểm ở “{lesson.title}”, thử sức với bài khó hơn.",
            )
        else:
            add(
                following,
                "continue",
                f"Học tiếp {following.category_name} sau “{lesson.title}” ({score:.0f} điểm).",
            )

    unseen_ids = {x.id for x in unseen}
    for lesson_id in [i for i in favorite_ids if i in unseen_ids][:_MAX_FAVORITES]:
        add(by_id[lesson_id], "favorite", "Bạn đã lưu bài này nhưng chưa học.")

    for lesson, score in sorted(done, key=lambda d: d[1]):
        if REVIEW_BELOW <= score < PASS_SCORE:
            add(
                lesson,
                "retry",
                f"Bạn được {score:.0f} điểm, làm lại để đạt mốc {PASS_SCORE}.",
            )

    started = {lesson.category_id for lesson, _ in done}
    for lesson in unseen:
        if lesson.level == "easy" and lesson.category_id not in started:
            started.add(lesson.category_id)
            add(lesson, "start", f"Bài dễ để bắt đầu chủ đề {lesson.category_name}.")

    return list(picks.values())[:limit]
