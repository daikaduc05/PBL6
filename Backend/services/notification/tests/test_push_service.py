"""Phone push: what is sent to Expo, and what happens when it fails."""

import json
import uuid

import httpx
from notification.models.message import MessageType
from notification.services.push_service import (
    Notice,
    PushService,
    RecordingWriter,
    is_expo_token,
)

ALICE = uuid.uuid4()
BOB = uuid.uuid4()
NOBODY = uuid.uuid4()


class FakeSettings:
    def __init__(self, tokens: dict[uuid.UUID, str]):
        self.tokens = tokens
        self.cleared: set[str] = set()

    async def tokens_for(self, user_ids):
        return {u: t for u, t in self.tokens.items() if u in user_ids}

    async def clear_tokens(self, tokens):
        self.cleared |= tokens


def notice(user_id: uuid.UUID, title: str = "Đã đến giờ học hôm nay") -> Notice:
    return Notice(
        user_id=user_id,
        title=title,
        content="Nội dung",
        type=MessageType.STUDY_REMINDER,
        message_id=uuid.uuid4(),
    )


def service(handler) -> tuple[PushService, list]:
    sent: list = []

    def record(request: httpx.Request) -> httpx.Response:
        sent.append(json.loads(request.content))
        return handler(request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(record))
    return PushService(http_client=client), sent


def ok(request: httpx.Request) -> httpx.Response:
    batch = json.loads(request.content)
    return httpx.Response(200, json={"data": [{"status": "ok", "id": "t"} for _ in batch]})


async def test_pushes_only_to_users_with_a_phone():
    push, sent = service(ok)
    settings = FakeSettings({ALICE: "ExponentPushToken[a]"})

    accepted = await push.deliver(settings, [notice(ALICE), notice(NOBODY)])

    assert accepted == 1
    [batch] = sent
    assert [m["to"] for m in batch] == ["ExponentPushToken[a]"]
    message = batch[0]
    assert message["title"] == "Đã đến giờ học hôm nay"
    assert message["body"] == "Nội dung"
    assert message["channelId"] == "default"
    assert message["data"]["type"] == "STUDY_REMINDER"


async def test_sends_nothing_when_nobody_has_a_phone():
    push, sent = service(ok)

    assert await push.deliver(FakeSettings({}), [notice(ALICE)]) == 0
    assert sent == []


async def test_splits_large_runs_into_batches_of_100():
    push, sent = service(ok)
    users = [uuid.uuid4() for _ in range(250)]
    settings = FakeSettings({u: f"ExponentPushToken[{i}]" for i, u in enumerate(users)})

    accepted = await push.deliver(settings, [notice(u) for u in users])

    assert accepted == 250
    assert [len(b) for b in sent] == [100, 100, 50]


async def test_forgets_tokens_of_uninstalled_apps():
    def reply(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "data": [
                    {"status": "ok", "id": "t"},
                    {
                        "status": "error",
                        "message": "not registered",
                        "details": {"error": "DeviceNotRegistered"},
                    },
                ]
            },
        )

    push, _ = service(reply)
    settings = FakeSettings({ALICE: "ExponentPushToken[a]", BOB: "ExponentPushToken[b]"})

    accepted = await push.deliver(settings, [notice(ALICE), notice(BOB)])

    assert accepted == 1
    assert settings.cleared == {"ExponentPushToken[b]"}


async def test_a_dead_push_service_never_raises():
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("unreachable")

    push, _ = service(down)

    assert await push.deliver(FakeSettings({ALICE: "ExponentPushToken[a]"}), [notice(ALICE)]) == 0


async def test_disabled_push_sends_nothing():
    push = PushService(enabled=False)

    assert await push.deliver(FakeSettings({ALICE: "ExponentPushToken[a]"}), [notice(ALICE)]) == 0


async def test_recording_writer_remembers_what_it_wrote():
    class Inner:
        async def create(self, **kwargs):
            return type("Row", (), {"id": uuid.uuid4()})()

        async def user_ids_with_type_since(self, **kwargs):
            return {ALICE}

    writer = RecordingWriter(Inner())
    await writer.create(user_id=ALICE, title="t", content="c", type=MessageType.VIP_EXPIRED)

    assert [(n.user_id, n.type) for n in writer.notices] == [(ALICE, MessageType.VIP_EXPIRED)]
    assert writer.notices[0].message_id is not None
    # Everything else still reaches the real writer.
    assert await writer.user_ids_with_type_since(type=MessageType.STUDY_REMINDER, since=None) == {
        ALICE
    }


def test_recognises_expo_tokens():
    assert is_expo_token("ExponentPushToken[abc]")
    assert is_expo_token("ExpoPushToken[abc]")
    assert not is_expo_token("abc")
    assert not is_expo_token("ExponentPushToken[abc")
