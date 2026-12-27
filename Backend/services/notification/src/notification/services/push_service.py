"""Phone push for every in-app notification (function 8.2, mobile channel).

The mobile app registers an Expo push token (``notification.settings.device_token``);
Expo forwards each message to FCM on Android and APNs on iOS, so this service
speaks one HTTP API instead of two vendor SDKs.

Same delivery rule as email: push only **after** the notification row is
committed, and never let a push failure undo or retry it. The in-app row is the
record; a push that does not arrive is a missed nudge, not lost data.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from typing import Any

import httpx

from notification.models.message import MessageType
from notification.repositories.setting_repository import SettingRepository

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
# Expo accepts at most 100 messages per request.
EXPO_BATCH_SIZE = 100
SEND_TIMEOUT_SECONDS = 10.0

# The Android notification channel the app creates on start-up.
ANDROID_CHANNEL_ID = "default"


def is_expo_token(token: str) -> bool:
    return (
        token.startswith(("ExponentPushToken[", "ExpoPushToken["))
        and token.endswith("]")
        and len(token) <= 200
    )


@dataclass(frozen=True)
class Notice:
    """One notification that was just written, waiting for its push."""

    user_id: uuid.UUID
    title: str
    content: str
    type: MessageType
    message_id: uuid.UUID | None = None


class RecordingWriter:
    """Wraps a message writer and remembers what it wrote.

    Lets the reminder job and the event consumer stay unaware of push: the
    wiring hands them this wrapper, commits as before, then pushes ``notices``.
    Every other method is passed through to the real writer.
    """

    def __init__(self, inner: Any) -> None:
        self._inner = inner
        self.notices: list[Notice] = []

    async def create(
        self, *, user_id: uuid.UUID, title: str, content: str, type: MessageType
    ) -> Any:
        message = await self._inner.create(user_id=user_id, title=title, content=content, type=type)
        message_id = getattr(message, "id", None)
        self.notices.append(
            Notice(
                user_id=user_id,
                title=title,
                content=content,
                type=type,
                message_id=message_id if isinstance(message_id, uuid.UUID) else None,
            )
        )
        return message

    def __getattr__(self, name: str) -> Any:
        return getattr(self._inner, name)


class PushService:
    """Stateless; one instance per process, like EmailService."""

    def __init__(
        self,
        *,
        enabled: bool = True,
        url: str = EXPO_PUSH_URL,
        access_token: str = "",
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._enabled = enabled
        self._url = url
        self._access_token = access_token
        self._client = http_client

    async def deliver(self, settings: SettingRepository, notices: list[Notice]) -> int:
        """Push these notices to whoever has a phone registered. Never raises.

        Returns how many pushes Expo accepted. Tokens Expo reports as
        unregistered (app uninstalled, notifications revoked) are cleared, and
        the caller commits that change.
        """
        if not self._enabled or not notices:
            return 0
        try:
            tokens = await settings.tokens_for({n.user_id for n in notices})
            messages = [self._message(tokens[n.user_id], n) for n in notices if n.user_id in tokens]
            if not messages:
                return 0
            accepted, dead = await self._send(messages)
            if dead:
                await settings.clear_tokens(dead)
            return accepted
        except Exception:
            logger.exception("push: delivery failed for %d notices", len(notices))
            return 0

    @staticmethod
    def _message(token: str, notice: Notice) -> dict[str, Any]:
        data: dict[str, Any] = {"type": str(notice.type)}
        if notice.message_id is not None:
            data["id"] = str(notice.message_id)
        return {
            "to": token,
            "title": notice.title,
            "body": notice.content,
            "sound": "default",
            "priority": "high",
            "channelId": ANDROID_CHANNEL_ID,
            "data": data,
        }

    async def _send(self, messages: list[dict[str, Any]]) -> tuple[int, set[str]]:
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if self._access_token:
            headers["Authorization"] = f"Bearer {self._access_token}"

        accepted = 0
        dead: set[str] = set()
        client = self._client or httpx.AsyncClient(timeout=SEND_TIMEOUT_SECONDS)
        try:
            for start in range(0, len(messages), EXPO_BATCH_SIZE):
                batch = messages[start : start + EXPO_BATCH_SIZE]
                try:
                    response = await client.post(self._url, json=batch, headers=headers)
                    response.raise_for_status()
                    tickets = response.json().get("data") or []
                except (httpx.HTTPError, ValueError) as exc:
                    logger.warning("push: batch of %d failed: %s", len(batch), exc)
                    continue
                for message, ticket in zip(batch, tickets, strict=False):
                    if ticket.get("status") == "ok":
                        accepted += 1
                        continue
                    error = (ticket.get("details") or {}).get("error")
                    if error == "DeviceNotRegistered":
                        dead.add(message["to"])
                    logger.warning("push: rejected (%s): %s", error, ticket.get("message"))
        finally:
            if self._client is None:
                await client.aclose()
        return accepted, dead
