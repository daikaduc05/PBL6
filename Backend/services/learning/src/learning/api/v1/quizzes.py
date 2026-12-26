from uuid import UUID

from fastapi import APIRouter, Depends, status
from learning.deps import get_content_reader, get_quiz_service
from learning.repositories.content_reader import ContentReader
from learning.schemas.quiz import (
    QuizAdminResponse,
    QuizCreate,
    QuizStudentResponse,
)
from learning.schemas.submission import (
    QuizSubmitRequest,
    QuizSubmitResponse,
)
from learning.services.quiz_service import QuizService
from pbl6_common.deps import UserContext, get_current_user, require_role
from pbl6_common.errors import ForbiddenError, NotFoundError

router = APIRouter(prefix="/quizzes", tags=["quizzes"])

_STAFF_ROLES = {"ADMIN", "EDITOR"}


async def _ensure_can_take(lesson_id: UUID, user: UserContext, content: ContentReader) -> None:
    """A learner may open or submit a quiz only when its lesson is published,
    and a VIP lesson's quiz only with a VIP account. Staff are not limited."""
    if set(user.roles) & _STAFF_ROLES:
        return
    lesson = await content.lesson(lesson_id)
    if lesson is None or not lesson.is_published:
        raise NotFoundError("Không tìm thấy bài kiểm tra.")
    if lesson.is_vip and user.tier != "vip":
        raise ForbiddenError("Bài kiểm tra này dành cho tài khoản VIP.")


@router.get("/lesson/{lesson_id}", response_model=QuizStudentResponse)
async def get_quiz_by_lesson(
    lesson_id: UUID,
    user: UserContext = Depends(get_current_user),
    service: QuizService = Depends(get_quiz_service),
    content: ContentReader = Depends(get_content_reader),
) -> QuizStudentResponse:
    """Retrieve quiz by lesson_id for students with correct answers stripped (T41)."""
    quiz = await service.get_quiz_by_lesson_id(lesson_id)
    await _ensure_can_take(quiz.lesson_id, user, content)
    return quiz


@router.get("/{id}", response_model=QuizStudentResponse)
async def get_quiz(
    id: UUID,
    user: UserContext = Depends(get_current_user),
    service: QuizService = Depends(get_quiz_service),
    content: ContentReader = Depends(get_content_reader),
) -> QuizStudentResponse:
    """Retrieve quiz by quiz_id or lesson_id with correct answers stripped (T41)."""
    quiz = await service.get_quiz_for_student(id)
    await _ensure_can_take(quiz.lesson_id, user, content)
    return quiz


@router.post("/{id}/submit", response_model=QuizSubmitResponse)
async def submit_quiz(
    id: UUID,
    req: QuizSubmitRequest,
    user: UserContext = Depends(get_current_user),
    service: QuizService = Depends(get_quiz_service),
    content: ContentReader = Depends(get_content_reader),
) -> QuizSubmitResponse:
    """Submit quiz answers, compute score, save attempt history, and return result (T42)."""
    quiz = await service.get_quiz_for_student(id)
    await _ensure_can_take(quiz.lesson_id, user, content)
    return await service.submit_quiz(
        user_id=UUID(user.user_id),
        quiz_id=id,
        req=req,
    )


@router.post("", response_model=QuizAdminResponse, status_code=status.HTTP_201_CREATED)
async def create_quiz(
    data: QuizCreate,
    _user: UserContext = Depends(require_role("ADMIN", "EDITOR")),
    service: QuizService = Depends(get_quiz_service),
) -> QuizAdminResponse:
    """Create a new quiz with questions and options (Editor / Admin only)."""
    return await service.create_quiz(data)
