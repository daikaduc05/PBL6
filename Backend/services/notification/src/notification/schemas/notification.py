"""Request and response shapes for functions 8.3, 8.4 and 8.5."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from notification.models.message import MessageType
from notification.models.setting import DEFAULT_REMINDER_HOUR, DEFAULT_REMINDER_MINUTE


class MessageResponse(BaseModel):
    """One in-app notification as the client sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    content: str
    # The stable label clients key icons and filters on. The title is display
    # copy and may be reworded; this never changes meaning.
    type: MessageType
    is_read: bool
    created_at: datetime


class MessagePage(BaseModel):
    """Function 8.3. Extends the shared pagination envelope with unread_count.

    ``pbl6_common.pagination.Paginated`` carries items/total/page/size; the web
    badge also needs the unread figure while the user is reading, so this page
    adds that one field rather than making every service carry it.
    """

    items: list[MessageResponse]
    total: int = Field(description="Rows matching the current filter")
    page: int
    size: int
    unread_count: int = Field(description="Unread total, ignoring the filter")


class BulkUpdateResponse(BaseModel):
    updated: int


class SettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    enable_daily_reminder: bool
    reminder_hour: int = Field(description="Local hour (0-23, Asia/Ho_Chi_Minh)")
    reminder_minute: int = Field(description="Minute of that hour (0-59)")
    device_token: str | None = None


class DeviceTokenRequest(BaseModel):
    """The Expo push token of the phone the learner is signed in on."""

    token: str = Field(min_length=1, max_length=200, examples=["ExponentPushToken[xxxxxxxx]"])


class UpdateSettingsRequest(BaseModel):
    """Function 8.5 — reminder preferences.

    ``device_token`` is intentionally not accepted: it is written by the mobile
    app, and letting the web client send the whole settings object would wipe
    the push token every time someone changed their reminder time.
    """

    enable_daily_reminder: bool
    # An early riser picks 6:45, a night owl picks 22:30.
    reminder_hour: int = Field(
        default=DEFAULT_REMINDER_HOUR,
        ge=0,
        le=23,
        description="Local hour to be reminded at (0-23, Asia/Ho_Chi_Minh)",
    )
    # Optional so a mobile build that only knows about hours still means HH:00.
    reminder_minute: int = Field(
        default=DEFAULT_REMINDER_MINUTE,
        ge=0,
        le=59,
        description="Minute of that hour (0-59)",
    )
