from __future__ import annotations

from uuid import UUID

from learning.models.comment import Comment
from learning.repositories.account_reader import AccountReader
from learning.repositories.comment_repository import CommentRepository
from learning.repositories.content_reader import ContentReader
from learning.schemas.comment import CommentCreate, CommentResponse
from pbl6_common.deps import UserContext
from pbl6_common.errors import AppError, ForbiddenError, NotFoundError, ValidationError


class CommentService:
    def __init__(self, repo: CommentRepository, account: AccountReader, content: ContentReader):
        self.repo = repo
        self.account = account
        self.content = content

    async def get_lesson_comments(self, lesson_id: UUID) -> list[CommentResponse]:
        raw_comments = await self.repo.list_by_lesson(lesson_id)
        names = await self.account.display_names({c.user_id for c in raw_comments})

        comment_map: dict[UUID, CommentResponse] = {}
        for c in raw_comments:
            comment_map[c.id] = CommentResponse(
                id=c.id,
                lesson_id=c.lesson_id,
                user_id=c.user_id,
                author_name=names.get(c.user_id),
                parent_id=c.parent_id,
                content=c.content,
                created_at=c.created_at,
                replies=[],
            )

        tree: list[CommentResponse] = []
        for c in raw_comments:
            node = comment_map[c.id]
            if c.parent_id is not None and c.parent_id in comment_map:
                comment_map[c.parent_id].replies.append(node)
            else:
                tree.append(node)

        return tree

    async def add_comment(
        self, lesson_id: UUID, user: UserContext, data: CommentCreate
    ) -> CommentResponse:
        content = data.content.strip()
        if not content:
            raise ValidationError("Nội dung bình luận không được để trống")

        await self._ensure_can_comment(lesson_id, user)

        if data.parent_id:
            parent = await self.repo.get_by_id(data.parent_id)
            if not parent:
                raise NotFoundError("Bình luận cha không tồn tại")
            if parent.lesson_id != lesson_id:
                raise AppError("Bình luận cha không thuộc bài học này")

        comment = Comment(
            lesson_id=lesson_id,
            user_id=UUID(user.user_id),
            parent_id=data.parent_id,
            content=content,
        )
        saved = await self.repo.create(comment)
        names = await self.account.display_names({saved.user_id})
        return CommentResponse(
            id=saved.id,
            lesson_id=saved.lesson_id,
            user_id=saved.user_id,
            author_name=names.get(saved.user_id),
            parent_id=saved.parent_id,
            content=saved.content,
            created_at=saved.created_at,
            replies=[],
        )

    async def _ensure_can_comment(self, lesson_id: UUID, user: UserContext) -> None:
        """Only on a lesson the user can read. Staff are not limited."""
        if set(user.roles) & {"ADMIN", "EDITOR"}:
            return
        lesson = await self.content.lesson(lesson_id)
        if lesson is None or not lesson.is_published:
            raise NotFoundError("Không tìm thấy bài học.")
        if lesson.is_vip and user.tier != "vip":
            raise ForbiddenError("Bài học này dành cho tài khoản VIP.")

    async def delete_comment(self, comment_id: UUID, user_id: UUID, roles: list[str]) -> None:
        comment = await self.repo.get_by_id(comment_id)
        if not comment:
            raise NotFoundError("Bình luận không tồn tại")

        is_owner = str(comment.user_id) == str(user_id)
        normalized_roles = [r.lower() for r in roles]
        is_admin = "admin" in normalized_roles or "editor" in normalized_roles

        if not (is_owner or is_admin):
            raise ForbiddenError("Không có quyền xóa bình luận này")

        await self.repo.delete(comment)
