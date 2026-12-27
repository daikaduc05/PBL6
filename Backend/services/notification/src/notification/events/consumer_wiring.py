"""Wires the generic consumer (pbl6_common.events) to this service's handler.

Runs as a background asyncio task started from main.py's lifespan — same
arrangement as account's consumer and this service's own reminder scheduler.
Each message gets a fresh session and one transaction; the email, if any, goes
out only after that transaction commits.
"""

from __future__ import annotations

import logging

from pbl6_common.events import EventEnvelope
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from notification.events.handler import EventHandlerService
from notification.repositories.external_reader import ExternalReader
from notification.repositories.message_repository import MessageRepository
from notification.repositories.processed_event_repository import ProcessedEventRepository
from notification.repositories.setting_repository import SettingRepository
from notification.services.email_service import EmailService
from notification.services.push_service import PushService, RecordingWriter

logger = logging.getLogger(__name__)

QUEUE_NAME = "notification.events"
ROUTING_KEYS = [
    "payment.succeeded",
    "vip.expired",
    "account.locked",
    "account.unlocked",
    "lesson.published",
]


def make_event_handler(
    session_factory: async_sessionmaker[AsyncSession],
    email_service: EmailService,
    push_service: PushService | None = None,
    *,
    display_timezone: str = "Asia/Ho_Chi_Minh",
):
    async def handle(envelope: EventEnvelope) -> None:
        async with session_factory() as session:
            written = RecordingWriter(MessageRepository(session))
            service = EventHandlerService(
                messages=written,
                ledger=ProcessedEventRepository(session),
                users=ExternalReader(session),
                display_timezone=display_timezone,
            )
            email_plan = await service.apply(envelope)
            await session.commit()

            # After commit for the same reason as the email below. Never
            # raises; the commit only saves tokens Expo said are dead.
            if push_service is not None and written.notices:
                await push_service.deliver(SettingRepository(session), written.notices)
                await session.commit()

        # After commit, deliberately: a crash right here loses an email (the
        # user still has the in-app row — recoverable), while sending before
        # commit could announce a notification that then rolls back. Same
        # ordering argument as the reminder job. EmailService never raises, so
        # a dead SMTP server cannot nack an event that was already applied.
        if email_plan is not None:
            await email_service.send(
                to=email_plan.to,
                template=email_plan.template,
                context=email_plan.context,
            )

    return handle
