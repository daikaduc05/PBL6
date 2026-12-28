"""The learner's roadmap: a goal and the lessons to reach it, in order."""

from uuid import UUID

from fastapi import APIRouter, Depends, status
from learning.deps import get_content_reader, get_history_repo, get_roadmap_repo
from learning.repositories.content_reader import ContentReader
from learning.repositories.history_repository import HistoryRepository
from learning.repositories.roadmap_repository import RoadmapRepository
from learning.schemas.roadmap import RoadmapResponse, RoadmapSave, RoadmapStepResponse
from learning.services.roadmap import RoadmapProgress, track
from pbl6_common.deps import UserContext, get_current_user
from pbl6_common.errors import AppError

router = APIRouter(prefix="/me/roadmap", tags=["roadmap"])


def _response(progress: RoadmapProgress) -> RoadmapResponse:
    current = progress.current
    return RoadmapResponse(
        goal=progress.goal,
        created_at=progress.created_at,
        completed=progress.completed,
        current_lesson_id=current.lesson.id if current else None,
        lessons=[
            RoadmapStepResponse(
                lesson_id=s.lesson.id,
                title=s.lesson.title,
                level=s.lesson.level,
                access=s.lesson.access,
                category_name=s.lesson.category_name,
                score=s.score,
                done=s.done,
            )
            for s in progress.steps
        ],
    )


@router.get("", response_model=RoadmapResponse | None)
async def get_roadmap(
    user: UserContext = Depends(get_current_user),
    roadmaps: RoadmapRepository = Depends(get_roadmap_repo),
    history: HistoryRepository = Depends(get_history_repo),
    content: ContentReader = Depends(get_content_reader),
) -> RoadmapResponse | None:
    """`null` when the learner has not chosen one yet."""
    user_id = UUID(user.user_id)
    roadmap = await roadmaps.get(user_id)
    if roadmap is None:
        return None
    return _response(track(roadmap, await content.catalog(), await history.list_by_user(user_id)))


@router.put("", response_model=RoadmapResponse)
async def save_roadmap(
    req: RoadmapSave,
    user: UserContext = Depends(get_current_user),
    roadmaps: RoadmapRepository = Depends(get_roadmap_repo),
    history: HistoryRepository = Depends(get_history_repo),
    content: ContentReader = Depends(get_content_reader),
) -> RoadmapResponse:
    """Saves the roadmap the learner agreed to, replacing the previous one."""
    user_id = UUID(user.user_id)
    catalog = await content.catalog()
    if not set(req.lesson_ids) <= {x.id for x in catalog}:
        raise AppError("Lộ trình có bài học không tồn tại hoặc chưa xuất bản.")
    roadmap = await roadmaps.save(user_id, req.goal, req.lesson_ids)
    return _response(track(roadmap, catalog, await history.list_by_user(user_id)))


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_roadmap(
    user: UserContext = Depends(get_current_user),
    roadmaps: RoadmapRepository = Depends(get_roadmap_repo),
) -> None:
    """Forgets the roadmap. Scores are kept."""
    await roadmaps.delete(UUID(user.user_id))
