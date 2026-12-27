"""Per-minute trigger for the study reminder (function 8.1).

Runs every minute because each learner chooses their own time. A pass only
touches the people whose time has just come; most find nobody and stop after
one indexed query.
"""

from __future__ import annotations

import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from notification.config import NotificationSettings
from notification.repositories.external_reader import ExternalReader
from notification.repositories.message_repository import MessageRepository
from notification.repositories.setting_repository import SettingRepository
from notification.services.email_service import EmailService
from notification.services.push_service import PushService, RecordingWriter
from notification.services.reminder_service import ReminderService

logger = logging.getLogger(__name__)

REMINDER_JOB_ID = "study_reminder"


async def run_reminder_pass(
    *,
    session_factory: async_sessionmaker[AsyncSession],
    email_service: EmailService,
    settings: NotificationSettings,
    push_service: PushService | None = None,
    now_local: datetime | None = None,
) -> None:
    """One pass. Never raises — a failure must not kill the scheduler."""
    tz = ZoneInfo(settings.reminder_timezone)
    now = now_local or datetime.now(tz)

    try:
        async with session_factory() as session:
            written = RecordingWriter(MessageRepository(session))
            service = ReminderService(
                messages=written,
                settings=SettingRepository(session),
                external=ExternalReader(session),
                email=email_service,
                # Runs before any email leaves, so an interrupted mailing
                # cannot produce duplicates on the next pass.
                commit=session.commit,
                email_batch_size=settings.email_batch_size,
                email_batch_pause_seconds=settings.email_batch_pause_seconds,
            )
            await service.run(now=now)
            if push_service is not None and written.notices:
                await push_service.deliver(SettingRepository(session), written.notices)
                await session.commit()
    except Exception:
        # APScheduler swallows exceptions quietly; logging here is the only way
        # anyone finds out the job has been failing.
        logger.exception("study reminder pass failed at %s", now)


def create_scheduler(
    *,
    session_factory: async_sessionmaker[AsyncSession],
    email_service: EmailService,
    settings: NotificationSettings,
    push_service: PushService | None = None,
) -> AsyncIOScheduler:
    # APScheduler logs two INFO lines per run, which is noise once a minute.
    logging.getLogger("apscheduler.executors").setLevel(logging.WARNING)
    scheduler = AsyncIOScheduler(timezone=ZoneInfo(settings.reminder_timezone))
    scheduler.add_job(
        run_reminder_pass,
        CronTrigger(minute="*", timezone=ZoneInfo(settings.reminder_timezone)),
        id=REMINDER_JOB_ID,
        kwargs={
            "session_factory": session_factory,
            "email_service": email_service,
            "settings": settings,
            "push_service": push_service,
        },
        # A pass that overruns must not be joined by the next one — two
        # concurrent passes would both see "not reminded yet" and double-send.
        max_instances=1,
        # If the process was asleep, run once rather than firing every missed
        # minute in a burst; the pass itself catches up on recent times.
        coalesce=True,
        misfire_grace_time=60,
    )
    return scheduler
