"""Where the learner is on their roadmap: the saved lesson order plus scores."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from learning.services.recommendation import PASS_SCORE, Attempt, CatalogLesson, Recommendation

MAX_LESSONS = 60


class SavedRoadmap(Protocol):
    goal: Any
    lesson_ids: Any
    created_at: Any


@dataclass(frozen=True)
class Step:
    lesson: CatalogLesson
    score: float | None

    @property
    def done(self) -> bool:
        return self.score is not None and self.score >= PASS_SCORE


@dataclass(frozen=True)
class RoadmapProgress:
    goal: str
    created_at: datetime
    steps: list[Step]

    @property
    def completed(self) -> int:
        return sum(s.done for s in self.steps)

    @property
    def current(self) -> Step | None:
        return next((s for s in self.steps if not s.done), None)


def track(
    roadmap: SavedRoadmap, catalog: list[CatalogLesson], attempts: Iterable[Attempt]
) -> RoadmapProgress:
    """A lesson that is no longer published is left out."""
    by_id = {x.id: x for x in catalog}
    scores = {a.lesson_id: float(a.highest_score) for a in attempts}
    return RoadmapProgress(
        goal=roadmap.goal,
        created_at=roadmap.created_at,
        steps=[Step(by_id[i], scores.get(i)) for i in roadmap.lesson_ids if i in by_id],
    )


def with_next_step(
    picks: list[Recommendation], progress: RoadmapProgress | None, *, is_vip: bool
) -> list[Recommendation]:
    """The recommendations, led by the roadmap's next lesson."""
    step = progress.current if progress else None
    if progress is None or step is None or (step.lesson.access == "vip" and not is_vip):
        return picks
    number = progress.steps.index(step) + 1
    message = f"Bài {number}/{len(progress.steps)} trong lộ trình “{progress.goal}” của bạn."
    first = Recommendation(step.lesson, "roadmap", message)
    rest = [p for p in picks if p.lesson.id != step.lesson.id]
    return [first, *rest][: max(len(picks), 1)]
