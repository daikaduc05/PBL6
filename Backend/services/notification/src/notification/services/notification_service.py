"""Business rules for in-app notifications and user preferences.

Layering (backend.md §3): the API layer calls this, this calls repositories.
HTTP concerns stop here — the API never touches a repository and this module
never builds a response model.

Transactions: ``pbl6_common.db.make_get_db`` commits once per successful
request, so nothing here commits. That matters for T16: the consumer needs to
write a message and its processed_events row inside one transaction, which
would be impossible if this layer committed on its own.
"""

from __future__ import annotations

import uuid

from pbl6_common.errors import NotFoundError, ValidationError

from notification.models.message import Message, MessageType
from notification.models.setting import NotificationSetting
from notification.repositories.message_repository import MessageRepository
from notification.repositories.setting_repository import SettingRepository
from notification.services.push_service import is_expo_token

# Returned when no preferences row exists. Reading must not create one.
# (The reminder title lives in reminder_service, which owns that feature.)
DEFAULT_ENABLE_DAILY_REMINDER = True


class NotificationService:
    def __init__(self, *, messages: MessageRepository, settings: SettingRepository):
        self._messages = messages
        self._settings = settings

    # --- function 8.2: creating notifications -----------------------------

    async def create(
        self, *, user_id: uuid.UUID, title: str, content: str, type: MessageType
    ) -> Message:
        """The single entry point for all three producers — API, the hourly
        reminder job and the RabbitMQ consumer — so a later change (audit
        trail, push fan-out) lands in exactly one place.

        ``type`` is required, not defaulted: the label is what every dedupe
        and filter keys on, and a forgotten default would quietly mislabel
        rows instead of failing here."""
        return await self._messages.create(user_id=user_id, title=title, content=content, type=type)

    # --- function 8.3: viewing --------------------------------------------

    async def list_for_user(
        self,
        *,
        user_id: uuid.UUID,
        page: int,
        size: int,
        unread_only: bool,
        type: MessageType | None = None,
    ) -> tuple[list[Message], int, int]:
        """Return (items, total, unread_count).

        ``total`` counts rows matching the current filter — it is what drives
        the pager. ``unread_count`` ignores the filter on purpose: the bell
        badge must not drop to zero just because the user is browsing their
        payment history.
        """
        total, unread_count = await self._messages.count(
            user_id=user_id, unread_only=unread_only, type=type
        )
        items = await self._messages.list_for_user(
            user_id=user_id, page=page, size=size, unread_only=unread_only, type=type
        )
        return list(items), total, unread_count

    async def mark_read(self, *, user_id: uuid.UUID, message_id: uuid.UUID) -> None:
        if not await self._messages.mark_read(user_id=user_id, message_id=message_id):
            raise NotFoundError("notification does not exist")

    async def mark_all_read(self, user_id: uuid.UUID) -> int:
        return await self._messages.mark_all_read(user_id)

    # --- function 8.4: deleting -------------------------------------------

    async def delete(self, *, user_id: uuid.UUID, message_id: uuid.UUID) -> None:
        """Raises NotFoundError — not ForbiddenError — for someone else's row.

        A 403 would confirm the id exists and belongs to another user, which is
        more than a caller should be able to learn.
        """
        if not await self._messages.delete(user_id=user_id, message_id=message_id):
            raise NotFoundError("notification does not exist")

    # --- function 8.5: preferences ----------------------------------------

    async def get_settings(self, user_id: uuid.UUID) -> NotificationSetting | None:
        """None means the user never set anything; the API answers defaults."""
        return await self._settings.get(user_id)

    async def update_settings(
        self,
        *,
        user_id: uuid.UUID,
        enable_daily_reminder: bool,
        reminder_hour: int,
        reminder_minute: int,
    ) -> NotificationSetting:
        """Set whether, and at what time, the daily reminder arrives.

        Scope of the switch: it silences the **daily study reminder** on both
        channels. Transactional notifications — payment succeeded, VIP expired,
        account locked — are always delivered, because a user who never learns
        their account was locked or their card was charged is worse off than
        one who receives a message they did not want.
        """
        return await self._settings.upsert(
            user_id=user_id,
            enable_daily_reminder=enable_daily_reminder,
            reminder_hour=reminder_hour,
            reminder_minute=reminder_minute,
        )

    # --- phone push: the mobile app's device token --------------------------

    async def register_device(self, *, user_id: uuid.UUID, token: str) -> None:
        """Send this user's notifications to this phone from now on."""
        if not is_expo_token(token):
            raise ValidationError("token is not an Expo push token")
        await self._settings.set_device_token(user_id=user_id, token=token)

    async def unregister_device(self, user_id: uuid.UUID) -> None:
        """Signed out on the phone. Idempotent."""
        await self._settings.clear_device_token(user_id)
