"""Reads lessons from Content Service over HTTP.

`GET {content_service_url}/internal/content/...`, authenticated with the
internal secret. Learning keeps no copy of Content's data (database per
service), so a quiz asks Content about its lesson when it is opened or scored.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

import httpx
from learning.services.assistant_service import LessonText
from learning.services.recommendation import CatalogLesson
from pbl6_common.errors import AppError


class ContentUnavailableError(AppError):
    """Content could not be asked. The quiz is refused rather than served
    unchecked, since it may belong to a VIP lesson."""

    status_code = 503
    code = "CONTENT_UNAVAILABLE"


@dataclass(frozen=True)
class LessonInfo:
    id: uuid.UUID
    status: str
    access: str

    @property
    def is_published(self) -> bool:
        return self.status == "published"

    @property
    def is_vip(self) -> bool:
        return self.access == "vip"


class ContentReader:
    def __init__(
        self,
        base_url: str,
        internal_secret: str,
        *,
        http_client: httpx.AsyncClient | None = None,
        timeout: float = 5.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._secret = internal_secret
        self._client = http_client
        self._timeout = timeout

    async def _get(self, path: str) -> httpx.Response | None:
        """The 200 response, or None on 404."""
        url = f"{self._base_url}/internal/content{path}"
        headers = {"X-Internal-Secret": self._secret}
        try:
            if self._client is not None:
                resp = await self._client.get(url, headers=headers, timeout=self._timeout)
            else:
                async with httpx.AsyncClient(timeout=self._timeout) as client:
                    resp = await client.get(url, headers=headers)
        except httpx.HTTPError as exc:
            raise ContentUnavailableError("Không kiểm tra được bài học, vui lòng thử lại.") from exc
        if resp.status_code == 404:
            return None
        if resp.status_code != 200:
            raise ContentUnavailableError("Không kiểm tra được bài học, vui lòng thử lại.")
        return resp

    async def lesson(self, lesson_id: uuid.UUID) -> LessonInfo | None:
        """The lesson's status and access, or None when Content has no such lesson."""
        resp = await self._get(f"/lessons/{lesson_id}")
        if resp is None:
            return None
        data = resp.json()
        return LessonInfo(
            id=uuid.UUID(str(data["id"])), status=data["status"], access=data["access"]
        )

    async def catalog(self) -> list[CatalogLesson]:
        """Every published lesson, in study order."""
        resp = await self._get("/catalog")
        if resp is None:
            raise ContentUnavailableError("Không tải được danh sách bài học.")
        return [
            CatalogLesson(
                id=uuid.UUID(x["id"]),
                title=x["title"],
                level=x["level"],
                access=x["access"],
                category_id=uuid.UUID(x["category_id"]),
                category_name=x["category_name"],
                parent_category_id=(
                    uuid.UUID(x["parent_category_id"]) if x["parent_category_id"] else None
                ),
            )
            for x in resp.json()
        ]

    async def lesson_text(self, lesson_id: uuid.UUID) -> LessonText | None:
        """Title and text of a published lesson, whatever its access tier:
        the caller must have checked that the learner may read it."""
        resp = await self._get(f"/lessons/{lesson_id}/text")
        if resp is None:
            return None
        data = resp.json()
        return LessonText(title=data["title"], body=data["body"] or "")
