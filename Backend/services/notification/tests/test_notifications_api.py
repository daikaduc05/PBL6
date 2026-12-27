"""Functions 8.3 (view), 8.4 (delete) and 8.5 (toggle)."""

import uuid
from datetime import time

import pytest
from notification.models.message import MessageType
from notification.repositories.message_repository import MessageRepository
from notification.repositories.setting_repository import SettingRepository
from notification.services.notification_service import NotificationService
from sqlalchemy import text

OWNER = uuid.uuid4()
STRANGER = uuid.uuid4()


def headers(user_id: uuid.UUID = OWNER, tier: str = "normal") -> dict[str, str]:
    """Identity headers as the gateway forwards them."""
    return {"X-User-Id": str(user_id), "X-User-Roles": "CUSTOMER", "X-User-Tier": tier}


def make_service(session) -> NotificationService:
    return NotificationService(
        messages=MessageRepository(session), settings=SettingRepository(session)
    )


@pytest.fixture
async def seeded(session):
    """Three notifications for OWNER (one read, one a payment) and one for STRANGER."""
    svc = make_service(session)
    rows = [
        await svc.create(
            user_id=OWNER,
            title="Thông báo 1",
            content="Nội dung 1",
            type=MessageType.STUDY_REMINDER,
        ),
        await svc.create(
            user_id=OWNER,
            title="Thông báo 2",
            content="Nội dung 2",
            type=MessageType.STUDY_REMINDER,
        ),
        await svc.create(
            user_id=OWNER,
            title="Thanh toán thành công",
            content="Nội dung 3",
            type=MessageType.PAYMENT_SUCCEEDED,
        ),
    ]
    other = await svc.create(
        user_id=STRANGER, title="Của người khác", content="x", type=MessageType.STUDY_REMINDER
    )
    await svc.mark_read(user_id=OWNER, message_id=rows[0].id)
    await session.commit()
    return {"owner": rows, "stranger": other}


# --------------------------------------------------------------------------
# 8.3 — view
# --------------------------------------------------------------------------


async def test_lists_only_the_callers_own_notifications(api_client, seeded):
    response = await api_client.get("/api/v1/notifications", headers=headers())

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert "Của người khác" not in {item["title"] for item in body["items"]}


async def test_reports_unread_count_for_the_badge(api_client, seeded):
    body = (await api_client.get("/api/v1/notifications", headers=headers())).json()

    # Three notifications, one of which the fixture marked read.
    assert body["unread_count"] == 2


async def test_unread_only_filters_and_narrows_total(api_client, seeded):
    body = (
        await api_client.get("/api/v1/notifications?unread_only=true", headers=headers())
    ).json()

    assert body["total"] == 2
    assert all(item["is_read"] is False for item in body["items"])


async def test_type_filter_narrows_to_one_kind(api_client, seeded):
    body = (
        await api_client.get("/api/v1/notifications?type=PAYMENT_SUCCEEDED", headers=headers())
    ).json()

    assert body["total"] == 1
    assert [item["type"] for item in body["items"]] == ["PAYMENT_SUCCEEDED"]
    # The badge ignores the filter: browsing payments must not zero the bell.
    assert body["unread_count"] == 2


async def test_unknown_type_is_rejected_not_an_empty_list(api_client, seeded):
    """A typo'd type must 422 at the door — an empty 200 would read as
    "no notifications" and hide the client's bug."""
    response = await api_client.get("/api/v1/notifications?type=PAYMENT", headers=headers())

    assert response.status_code == 422


async def test_paginates_without_repeating_a_row(api_client, seeded):
    first = (await api_client.get("/api/v1/notifications?page=1&size=2", headers=headers())).json()
    second = (await api_client.get("/api/v1/notifications?page=2&size=2", headers=headers())).json()

    assert len(first["items"]) == 2
    assert len(second["items"]) == 1
    # The fixture inserts all three rows in one transaction, so created_at can
    # be identical — the id tie-breaker is what keeps the pages disjoint.
    assert {i["id"] for i in first["items"]}.isdisjoint({i["id"] for i in second["items"]})
    assert first["total"] == 3


async def test_rejects_an_oversized_page(api_client, seeded):
    response = await api_client.get("/api/v1/notifications?size=500", headers=headers())

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_requires_the_gateway_identity_header(api_client, seeded):
    response = await api_client.get("/api/v1/notifications")

    assert response.status_code == 401


async def test_marks_one_notification_read(api_client, seeded):
    target = seeded["owner"][1].id

    response = await api_client.patch(f"/api/v1/notifications/{target}/read", headers=headers())

    assert response.status_code == 204
    body = (await api_client.get("/api/v1/notifications", headers=headers())).json()
    assert body["unread_count"] == 1


async def test_marking_read_twice_is_idempotent(api_client, seeded):
    url = f"/api/v1/notifications/{seeded['owner'][1].id}/read"

    assert (await api_client.patch(url, headers=headers())).status_code == 204
    assert (await api_client.patch(url, headers=headers())).status_code == 204


async def test_cannot_mark_another_users_notification_read(api_client, seeded):
    response = await api_client.patch(
        f"/api/v1/notifications/{seeded['stranger'].id}/read", headers=headers()
    )

    assert response.status_code == 404


async def test_marks_everything_read(api_client, seeded):
    response = await api_client.patch("/api/v1/notifications/read-all", headers=headers())

    assert response.status_code == 200
    assert response.json()["updated"] == 2  # only the two unread ones
    body = (await api_client.get("/api/v1/notifications", headers=headers())).json()
    assert body["unread_count"] == 0


# --------------------------------------------------------------------------
# 8.4 — delete
# --------------------------------------------------------------------------


async def test_deletes_own_notification(api_client, seeded):
    target = seeded["owner"][0].id

    response = await api_client.delete(f"/api/v1/notifications/{target}", headers=headers())

    assert response.status_code == 204
    body = (await api_client.get("/api/v1/notifications", headers=headers())).json()
    assert body["total"] == 2
    assert target not in {uuid.UUID(i["id"]) for i in body["items"]}


async def test_cannot_delete_another_users_notification(api_client, seeded, session):
    stranger_id = seeded["stranger"].id

    response = await api_client.delete(f"/api/v1/notifications/{stranger_id}", headers=headers())

    assert response.status_code == 404
    # The row must still be there — a 404 that silently deleted would be worse
    # than a 403.
    items, _, _ = await make_service(session).list_for_user(
        user_id=STRANGER, page=1, size=10, unread_only=False
    )
    assert stranger_id in {m.id for m in items}


async def test_deleting_an_unknown_id_returns_404(api_client, seeded):
    response = await api_client.delete(f"/api/v1/notifications/{uuid.uuid4()}", headers=headers())

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


# --------------------------------------------------------------------------
# 8.5 — toggle
# --------------------------------------------------------------------------


async def test_reads_defaults_without_creating_a_row(api_client, session):
    response = await api_client.get("/api/v1/notifications/settings", headers=headers())

    assert response.status_code == 200
    assert response.json()["enable_daily_reminder"] is True
    # Reading preferences must not write: the account service would otherwise
    # have to seed a row for every registration.
    assert await make_service(session).get_settings(OWNER) is None


async def test_turns_the_daily_reminder_off_and_back_on(api_client):
    off = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": False},
        headers=headers(),
    )
    assert off.status_code == 200
    assert off.json()["enable_daily_reminder"] is False

    read_back = await api_client.get("/api/v1/notifications/settings", headers=headers())
    assert read_back.json()["enable_daily_reminder"] is False

    on = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True},
        headers=headers(),
    )
    assert on.json()["enable_daily_reminder"] is True


async def test_writing_settings_twice_does_not_break_on_the_primary_key(api_client):
    payload = {"enable_daily_reminder": False}

    first = await api_client.put("/api/v1/notifications/settings", json=payload, headers=headers())
    second = await api_client.put("/api/v1/notifications/settings", json=payload, headers=headers())

    assert first.status_code == 200
    assert second.status_code == 200


async def test_settings_are_per_user(api_client):
    await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": False},
        headers=headers(OWNER),
    )

    stranger_view = await api_client.get(
        "/api/v1/notifications/settings", headers=headers(STRANGER)
    )

    assert stranger_view.json()["enable_daily_reminder"] is True


async def test_defaults_to_the_evening_hour(api_client):
    body = (await api_client.get("/api/v1/notifications/settings", headers=headers())).json()

    assert (body["reminder_hour"], body["reminder_minute"]) == (20, 0)


async def test_learner_can_choose_their_own_reminder_time(api_client):
    """An early riser picks 6:45, a night owl picks 22:30."""
    saved = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True, "reminder_hour": 6, "reminder_minute": 45},
        headers=headers(),
    )
    assert saved.status_code == 200
    assert (saved.json()["reminder_hour"], saved.json()["reminder_minute"]) == (6, 45)

    read_back = await api_client.get("/api/v1/notifications/settings", headers=headers())
    assert (read_back.json()["reminder_hour"], read_back.json()["reminder_minute"]) == (6, 45)


async def test_an_hour_without_a_minute_means_on_the_hour(api_client):
    """Mobile builds from before minutes existed send only the hour."""
    response = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True, "reminder_hour": 7},
        headers=headers(),
    )

    assert (response.json()["reminder_hour"], response.json()["reminder_minute"]) == (7, 0)


@pytest.mark.parametrize("minute", [-1, 60])
async def test_rejects_a_minute_outside_the_hour(api_client, minute):
    response = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True, "reminder_hour": 7, "reminder_minute": minute},
        headers=headers(),
    )

    assert response.status_code == 422


async def test_finds_users_by_time_range_across_an_hour_boundary(session):
    svc = make_service(session)
    chosen = {
        t: uuid.uuid4() for t in [time(6, 54), time(6, 55), time(7, 0), time(7, 5), time(7, 6)]
    }
    for t, user_id in chosen.items():
        await svc.update_settings(
            user_id=user_id,
            enable_daily_reminder=True,
            reminder_hour=t.hour,
            reminder_minute=t.minute,
        )
    switched_off = uuid.uuid4()
    await svc.update_settings(
        user_id=switched_off, enable_daily_reminder=False, reminder_hour=7, reminder_minute=0
    )

    found = await SettingRepository(session).user_ids_wanting_time(
        start=time(6, 55), end=time(7, 5)
    )

    assert found == {chosen[time(6, 55)], chosen[time(7, 0)], chosen[time(7, 5)]}


@pytest.mark.parametrize("hour", [-1, 24, 99])
async def test_rejects_an_hour_outside_the_day(api_client, hour):
    response = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True, "reminder_hour": hour},
        headers=headers(),
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("hour", [0, 23])
async def test_accepts_both_edges_of_the_day(api_client, hour):
    response = await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": True, "reminder_hour": hour},
        headers=headers(),
    )

    assert response.status_code == 200
    assert response.json()["reminder_hour"] == hour


async def test_device_token_survives_a_settings_write(api_client, session):
    """The web client must not be able to wipe the mobile push token."""
    await make_service(session).update_settings(
        user_id=OWNER, enable_daily_reminder=True, reminder_hour=20, reminder_minute=0
    )
    await session.execute(
        text(
            "update notification.settings set device_token = 'ExpoToken[abc]' where user_id = :uid"
        ),
        {"uid": OWNER},
    )
    await session.commit()

    await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": False},
        headers=headers(),
    )

    response = await api_client.get("/api/v1/notifications/settings", headers=headers())
    assert response.json()["device_token"] == "ExpoToken[abc]"


# --------------------------------------------------------------------------
# 8.2 — phone push: device token
# --------------------------------------------------------------------------

TOKEN = "ExponentPushToken[abc123]"


async def stored_token(session, user_id: uuid.UUID) -> str | None:
    row = await session.execute(
        text("SELECT device_token FROM notification.settings WHERE user_id = :u"),
        {"u": user_id},
    )
    return row.scalar_one_or_none()


async def test_registering_a_phone_stores_its_token(api_client, session):
    response = await api_client.put(
        "/api/v1/notifications/device-token", json={"token": TOKEN}, headers=headers()
    )

    assert response.status_code == 204
    assert await stored_token(session, OWNER) == TOKEN
    # A first-time row keeps the default reminder preferences.
    settings = (await api_client.get("/api/v1/notifications/settings", headers=headers())).json()
    assert settings["enable_daily_reminder"] is True
    assert (settings["reminder_hour"], settings["reminder_minute"]) == (20, 0)


async def test_a_phone_follows_whoever_signed_in_last(api_client, session):
    await api_client.put(
        "/api/v1/notifications/device-token", json={"token": TOKEN}, headers=headers(STRANGER)
    )
    await api_client.put(
        "/api/v1/notifications/device-token", json={"token": TOKEN}, headers=headers()
    )

    assert await stored_token(session, OWNER) == TOKEN
    assert await stored_token(session, STRANGER) is None


async def test_rejects_a_token_that_is_not_an_expo_token(api_client):
    response = await api_client.put(
        "/api/v1/notifications/device-token", json={"token": "not-a-token"}, headers=headers()
    )

    assert response.status_code in (400, 422)


async def test_signing_out_clears_the_token(api_client, session):
    await api_client.put(
        "/api/v1/notifications/device-token", json={"token": TOKEN}, headers=headers()
    )
    response = await api_client.delete("/api/v1/notifications/device-token", headers=headers())

    assert response.status_code == 204
    assert await stored_token(session, OWNER) is None


async def test_saving_settings_keeps_the_token(api_client, session):
    await api_client.put(
        "/api/v1/notifications/device-token", json={"token": TOKEN}, headers=headers()
    )
    await api_client.put(
        "/api/v1/notifications/settings",
        json={"enable_daily_reminder": False, "reminder_hour": 7, "reminder_minute": 30},
        headers=headers(),
    )

    assert await stored_token(session, OWNER) == TOKEN
