"""What to study next, and the study coach chat (VIP)."""

import asyncio
from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from learning.deps import (
    get_account_reader,
    get_assistant_quota,
    get_chat_model,
    get_content_reader,
    get_favorite_repo,
    get_history_repo,
    get_roadmap_repo,
)
from learning.repositories.account_reader import AccountReader
from learning.repositories.content_reader import ContentReader
from learning.repositories.favorite_repository import FavoriteRepository
from learning.repositories.history_repository import HistoryRepository
from learning.repositories.roadmap_repository import RoadmapRepository
from learning.schemas.coach import (
    AssistantStatusResponse,
    ChatRequest,
    RecommendationResponse,
)
from learning.services.assistant_quota import AssistantQuota, AssistantUnavailableError
from learning.services.assistant_service import (
    ChatModel,
    ChatTurn,
    answer_stream,
    learner_data,
)
from learning.services.recommendation import recommend
from learning.services.roadmap import track, with_next_step
from pbl6_common.deps import UserContext, get_current_user, require_vip

router = APIRouter(prefix="/me", tags=["coach"])


@router.get("/recommendations", response_model=list[RecommendationResponse])
async def get_recommendations(
    user: UserContext = Depends(get_current_user),
    history: HistoryRepository = Depends(get_history_repo),
    favorites: FavoriteRepository = Depends(get_favorite_repo),
    content: ContentReader = Depends(get_content_reader),
    roadmaps: RoadmapRepository = Depends(get_roadmap_repo),
) -> list[RecommendationResponse]:
    user_id = UUID(user.user_id)
    attempts = await history.list_by_user(user_id)
    saved = await favorites.list_by_user(user_id)
    roadmap = await roadmaps.get(user_id)
    catalog = await content.catalog()
    is_vip = user.tier == "vip"
    picks = with_next_step(
        recommend(catalog, attempts, [f.lesson_id for f in saved], is_vip=is_vip),
        track(roadmap, catalog, attempts) if roadmap else None,
        is_vip=is_vip,
    )
    return [
        RecommendationResponse(
            lesson_id=p.lesson.id,
            title=p.lesson.title,
            level=p.lesson.level,
            category_name=p.lesson.category_name,
            reason=p.reason,
            message=p.message,
        )
        for p in picks
    ]


@router.get("/assistant", response_model=AssistantStatusResponse)
async def get_assistant_status(
    user: UserContext = Depends(require_vip),
    model: ChatModel | None = Depends(get_chat_model),
    quota: AssistantQuota = Depends(get_assistant_quota),
) -> AssistantStatusResponse:
    return AssistantStatusResponse(
        enabled=model is not None,
        daily_limit=quota.daily_limit,
        remaining=await quota.remaining(UUID(user.user_id)),
    )


@router.post("/assistant/chat")
async def chat(
    req: ChatRequest,
    user: UserContext = Depends(require_vip),
    model: ChatModel | None = Depends(get_chat_model),
    quota: AssistantQuota = Depends(get_assistant_quota),
    history: HistoryRepository = Depends(get_history_repo),
    favorites: FavoriteRepository = Depends(get_favorite_repo),
    content: ContentReader = Depends(get_content_reader),
    account: AccountReader = Depends(get_account_reader),
    roadmaps: RoadmapRepository = Depends(get_roadmap_repo),
) -> StreamingResponse:
    if model is None:
        raise AssistantUnavailableError("Trợ lý học tập chưa được bật.")

    user_id = UUID(user.user_id)
    attempts = await history.list_by_user(user_id)
    favorite_ids = [f.lesson_id for f in await favorites.list_by_user(user_id)]
    roadmap = await roadmaps.get(user_id)

    async def open_lesson():
        return await content.lesson_text(req.lesson_id) if req.lesson_id else None

    name, catalog, lesson = await asyncio.gather(
        account.display_name(user_id), content.catalog(), open_lesson()
    )
    progress = track(roadmap, catalog, attempts) if roadmap else None
    data = learner_data(
        name=name,
        catalog=catalog,
        attempts=attempts,
        favorite_ids=favorite_ids,
        recommendations=with_next_step(
            recommend(catalog, attempts, favorite_ids, is_vip=True), progress, is_vip=True
        ),
        roadmap=progress,
        open_lesson=lesson,
    )

    # Counted last, so a request that fails above costs nothing.
    quota_key, remaining = await quota.take(user_id)
    return StreamingResponse(
        answer_stream(
            model=model,
            quota=quota,
            quota_key=quota_key,
            remaining=remaining,
            data=data,
            turns=[ChatTurn(m.role, m.content) for m in req.messages],
            catalog=catalog if req.roadmaps else None,
        ),
        media_type="text/event-stream",
        # no-transform: compression along the way would hold back the text.
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )
