"""Reads lesson status and access tier from Content Service over HTTP.

`GET {content_service_url}/internal/content/lessons/{id}`, authenticated with
the internal secret. Learning keeps no copy of Content's data (database per
service), so a quiz asks Content about its lesson when it is opened or scored.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

import httpx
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

    async def lesson(self, lesson_id: uuid.UUID) -> LessonInfo | None:
        """The lesson's status and access, or None when Content has no such lesson."""
        url = f"{self._base_url}/internal/content/lessons/{lesson_id}"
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
        data = resp.json()
        return LessonInfo(
            id=uuid.UUID(str(data["id"])), status=data["status"], access=data["access"]
        )
