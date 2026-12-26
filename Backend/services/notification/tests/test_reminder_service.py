"""T14 — who gets reminded at what time (function 8.1)."""

import uuid
from datetime import datetime, time
from zoneinfo import ZoneInfo

import pytest
from notification.models.message import MessageType
from notification.repositories.external_reader import ActiveUser
from notification.services.reminder_service import ReminderService, local_day_start

VN = ZoneInfo("Asia/Ho_Chi_Minh")

EARLY_BIRD = ActiveUser(id=uuid.uuid4(), email="som@pbl6.test", full_name="Sớm")
NIGHT_OWL = ActiveUser(id=uuid.uuid4(), email="khuya@pbl6.test", full_name="Khuya")
NEVER_CONFIGURED = ActiveUser(id=uuid.uuid4(), email="macdinh@pbl6.test", full_name="Mặc định")


class FakeSettingRepo:
    def __init__(self, *, by_time: dict[time, set[uuid.UUID]], configured: set[uuid.UUID]):
        self._by_time = by_time
        self._configured = configured

    async def user_ids_wanting_time(self, *, start: time, end: time) -> set[uuid.UUID]:
        return {uid for at, ids in self._by_time.items() if start <= at <= end for uid in ids}

    async def user_ids_with_a_row(self) -> set[uuid.UUID]:
        return self._configured


class FakeMessageRepo:
    def __init__(self, already_reminded: set[uuid.UUID] | None = None):
        self.already_reminded = already_reminded or set()
        self.created: list[tuple[uuid.UUID, str]] = []

    async def user_ids_with_type_since(self, *, type, since) -> set[uuid.UUID]:
        return self.already_reminded

    async def create(self, *, user_id, title, content, type):
        self.created.append((user_id, type))
        return None


class FakeExternalReader:
    def __init__(self, users: list[ActiveUser], studied: set[uuid.UUID] | None = None):
        self._users = users
        self._studied = studied or set()

    async def active_users(self) -> list[ActiveUser]:
        return self._users

    async def user_ids_studied_since(self, since) -> set[uuid.UUID]:
        return self._studied


class FakeEmail:
    def __init__(self) -> None:
        self.sent: list[str] = []

    async def send(self, *, to, template, context) -> bool:
        self.sent.append(to)
        return True


def build(
    *,
    users: list[ActiveUser],
    by_time: dict[time, set[uuid.UUID]],
    configured: set[uuid.UUID],
    studied: set[uuid.UUID] | None = None,
    already_reminded: set[uuid.UUID] | None = None,
) -> tuple[ReminderService, FakeMessageRepo, FakeEmail]:
    messages = FakeMessageRepo(already_reminded)
    email = FakeEmail()

    async def no_sleep(_seconds: float) -> None:
        return None

    service = ReminderService(
        messages=messages,
        settings=FakeSettingRepo(by_time=by_time, configured=configured),
        external=FakeExternalReader(users, studied),
        email=email,
        commit=no_commit,
        sleep=no_sleep,
    )
    return service, messages, email


async def no_commit() -> None:
    return None


def at(hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 10, 15, hour, minute, tzinfo=VN)


# --------------------------------------------------------------------------
# Picking recipients by hour
# --------------------------------------------------------------------------


async def test_reminds_only_people_who_chose_this_hour():
    service, messages, email = build(
        users=[EARLY_BIRD, NIGHT_OWL],
        by_time={time(7): {EARLY_BIRD.id}, time(22): {NIGHT_OWL.id}},
        configured={EARLY_BIRD.id, NIGHT_OWL.id},
    )

    await service.run(now=at(7))

    assert [u for u, _ in messages.created] == [EARLY_BIRD.id]
    assert email.sent == [EARLY_BIRD.email]


async def test_the_night_owl_is_reminded_at_their_own_hour():
    service, messages, _ = build(
        users=[EARLY_BIRD, NIGHT_OWL],
        by_time={time(7): {EARLY_BIRD.id}, time(22): {NIGHT_OWL.id}},
        configured={EARLY_BIRD.id, NIGHT_OWL.id},
    )

    await service.run(now=at(22))

    assert [u for u, _ in messages.created] == [NIGHT_OWL.id]


async def test_nobody_is_reminded_at_an_hour_no_one_chose():
    service, messages, email = build(
        users=[EARLY_BIRD, NIGHT_OWL],
        by_time={time(7): {EARLY_BIRD.id}, time(22): {NIGHT_OWL.id}},
        configured={EARLY_BIRD.id, NIGHT_OWL.id},
    )

    run = await service.run(now=at(13))

    assert messages.created == []
    assert email.sent == []
    assert run.candidates == 0


async def test_reminds_at_the_chosen_minute_not_before():
    service, messages, _ = build(
        users=[EARLY_BIRD], by_time={time(6, 45): {EARLY_BIRD.id}}, configured={EARLY_BIRD.id}
    )

    await service.run(now=at(6, 44))
    assert messages.created == []

    await service.run(now=at(6, 45))
    assert [u for u, _ in messages.created] == [EARLY_BIRD.id]


@pytest.mark.parametrize(("minute", "reminded"), [(50, True), (55, True), (56, False)])
async def test_catches_up_on_minutes_missed_recently(minute, reminded):
    """A restart or a long mailing can skip the exact minute someone chose."""
    service, messages, _ = build(
        users=[EARLY_BIRD], by_time={time(6, 45): {EARLY_BIRD.id}}, configured={EARLY_BIRD.id}
    )

    await service.run(now=at(6, minute))

    assert bool(messages.created) is reminded


async def test_does_not_reach_back_into_yesterday():
    """Yesterday's 23:58 reminder is not in today's dedupe, so it would repeat."""
    service, messages, _ = build(
        users=[NIGHT_OWL], by_time={time(23, 58): {NIGHT_OWL.id}}, configured={NIGHT_OWL.id}
    )

    await service.run(now=at(0, 3))

    assert messages.created == []


async def test_notifications_are_committed_before_any_email_leaves():
    """Otherwise a crash mid-mailing rolls them back and everyone is mailed again."""
    order: list[str] = []

    class RecordingEmail(FakeEmail):
        async def send(self, *, to, template, context) -> bool:
            order.append("email")
            return True

    async def commit() -> None:
        order.append("commit")

    service = ReminderService(
        messages=FakeMessageRepo(),
        settings=FakeSettingRepo(by_time={time(7): {EARLY_BIRD.id}}, configured=set()),
        external=FakeExternalReader([EARLY_BIRD]),
        email=RecordingEmail(),
        commit=commit,
    )

    await service.run(now=at(7))

    assert order == ["commit", "email"]


# --------------------------------------------------------------------------
# People who never opened the settings screen
# --------------------------------------------------------------------------


async def test_user_without_settings_is_reminded_at_the_default_hour():
    """Most learners never touch settings, so they have no row at all."""
    service, messages, _ = build(
        users=[NEVER_CONFIGURED],
        by_time={},
        configured=set(),
    )

    await service.run(now=at(20))  # DEFAULT_REMINDER_HOUR

    assert [u for u, _ in messages.created] == [NEVER_CONFIGURED.id]


async def test_user_without_settings_is_not_reminded_at_other_hours():
    service, messages, _ = build(users=[NEVER_CONFIGURED], by_time={}, configured=set())

    await service.run(now=at(7))

    assert messages.created == []


async def test_moving_away_from_the_default_hour_stops_the_default_reminder():
    """Someone who picked 07:00 must not also be reminded at 20:00."""
    service, messages, _ = build(
        users=[EARLY_BIRD],
        by_time={time(7): {EARLY_BIRD.id}},
        configured={EARLY_BIRD.id},
    )

    await service.run(now=at(20))

    assert messages.created == []


async def test_switching_the_reminder_off_silences_every_hour():
    # Has a row (so no default fallback) but appears under no hour.
    service, messages, _ = build(
        users=[EARLY_BIRD],
        by_time={},
        configured={EARLY_BIRD.id},
    )

    for hour in (7, 20, 22):
        await service.run(now=at(hour))

    assert messages.created == []


# --------------------------------------------------------------------------
# Skipping people who do not need a nudge
# --------------------------------------------------------------------------


async def test_skips_someone_who_already_studied_today():
    service, messages, email = build(
        users=[EARLY_BIRD],
        by_time={time(7): {EARLY_BIRD.id}},
        configured={EARLY_BIRD.id},
        studied={EARLY_BIRD.id},
    )

    run = await service.run(now=at(7))

    assert messages.created == []
    assert email.sent == []
    assert run.skipped_already_studied == 1


async def test_skips_someone_already_reminded_today():
    """Guards a re-run, or a restart right as the hour ticks over."""
    service, messages, _ = build(
        users=[EARLY_BIRD],
        by_time={time(7): {EARLY_BIRD.id}},
        configured={EARLY_BIRD.id},
        already_reminded={EARLY_BIRD.id},
    )

    run = await service.run(now=at(7))

    assert messages.created == []
    assert run.skipped_already_reminded == 1


async def test_the_notification_carries_the_type_the_dedupe_looks_for():
    """If these drift apart, the same person is reminded every hour.

    Used to assert on the title string — which was itself the hazard: dedupe
    keyed on display copy breaks the moment anyone rewords it. The type label
    is not display copy, so it cannot drift for cosmetic reasons.
    """
    service, messages, _ = build(
        users=[EARLY_BIRD], by_time={time(7): {EARLY_BIRD.id}}, configured={EARLY_BIRD.id}
    )

    await service.run(now=at(7))

    assert messages.created[0][1] == MessageType.STUDY_REMINDER


# --------------------------------------------------------------------------
# Timezone and batching
# --------------------------------------------------------------------------


@pytest.mark.parametrize("hour", [0, 7, 20, 23])
async def test_day_start_is_local_midnight_whatever_the_hour(hour):
    now = datetime(2026, 10, 15, hour, 30, tzinfo=VN)

    start = local_day_start(now)

    assert (start.hour, start.minute, start.second) == (0, 0, 0)
    assert start.tzinfo is VN  # a UTC midnight would be 07:00 local
    assert start.date() == now.date()


async def test_pauses_between_email_batches():
    """Gmail blocks a sender that fires hundreds of messages back to back."""
    many = [
        ActiveUser(id=uuid.uuid4(), email=f"u{i}@pbl6.test", full_name=f"U{i}") for i in range(5)
    ]
    slept: list[float] = []

    async def record_sleep(seconds: float) -> None:
        slept.append(seconds)

    messages = FakeMessageRepo()
    service = ReminderService(
        messages=messages,
        settings=FakeSettingRepo(by_time={time(7): {u.id for u in many}}, configured=set()),
        external=FakeExternalReader(many),
        email=FakeEmail(),
        commit=no_commit,
        email_batch_size=2,
        email_batch_pause_seconds=0.5,
        sleep=record_sleep,
    )

    run = await service.run(now=at(7))

    assert run.notified == 5
    # Pauses after #2 and #4, but not after the last one.
    assert slept == [0.5, 0.5]
