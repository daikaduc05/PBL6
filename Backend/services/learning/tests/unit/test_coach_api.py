"""The study coach endpoints: who may chat, what is counted, what is sent."""

import json
import uuid
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient
from learning.deps import (
    get_account_reader,
    get_assistant_quota,
    get_chat_model,
    get_content_reader,
    get_favorite_repo,
    get_history_repo,
    get_roadmap_repo,
)
from learning.main import app
from learning.models.favorite import FavoriteLesson
from learning.models.history import History
from learning.models.roadmap import Roadmap
from learning.services.assistant_quota import AssistantQuota
from learning.services.assistant_service import ChatModelError, LessonText, ProposedRoadmap
from learning.services.recommendation import CatalogLesson
from redis.exceptions import ConnectionError as RedisConnectionError

USER = uuid.uuid4()
LESSON = CatalogLesson(
    uuid.uuid4(), "Present Simple", "easy", "public", uuid.uuid4(), "Ngữ pháp", None
)
CHAT = "/api/v1/me/assistant/chat"
ASK = {"messages": [{"role": "user", "content": "Học gì tiếp?"}]}


def headers(tier: str = "vip") -> dict[str, str]:
    return {"X-User-Id": str(USER), "X-User-Roles": "CUSTOMER", "X-User-Tier": tier}


class FakeRedis:
    def __init__(self):
        self.values: dict[str, int] = {}
        self.down = False

    def _check(self):
        if self.down:
            raise RedisConnectionError("down")

    async def get(self, key):
        self._check()
        return self.values.get(key)

    async def incr(self, key):
        self._check()
        self.values[key] = self.values.get(key, 0) + 1
        return self.values[key]

    async def decr(self, key):
        self.values[key] -= 1

    async def expire(self, key, seconds):
        pass

    @property
    def used(self) -> int:
        return sum(self.values.values())


class FakeModel:
    def __init__(self):
        self.parts: list[str | ProposedRoadmap | Exception] = ["Chào ", "bạn"]
        self.calls: list[dict] = []

    async def stream(self, *, data, turns, catalog):
        self.calls.append({"data": data, "turns": turns, "catalog": catalog})
        for part in self.parts:
            if isinstance(part, Exception):
                raise part
            yield part


class FakeHistory:
    async def list_by_user(self, user_id):
        assert user_id == USER
        now = datetime(2026, 12, 20, tzinfo=UTC)
        return [History(user_id=USER, lesson_id=LESSON.id, highest_score=45, completed_at=now)]


class FakeFavorites:
    async def list_by_user(self, user_id):
        return [FavoriteLesson(user_id=USER, lesson_id=LESSON.id)]


class FakeContent:
    async def catalog(self):
        return [LESSON]

    async def lesson_text(self, lesson_id):
        return LessonText("Present Simple", "He goes.") if lesson_id == LESSON.id else None


class FakeAccount:
    async def display_name(self, user_id):
        return "Lan\nAnh"


class FakeRoadmaps:
    def __init__(self):
        self.saved: Roadmap | None = None

    async def get(self, user_id):
        assert user_id == USER
        return self.saved

    async def save(self, user_id, goal, lesson_ids):
        now = datetime(2026, 12, 28, tzinfo=UTC)
        self.saved = Roadmap(user_id=user_id, goal=goal, lesson_ids=lesson_ids, created_at=now)
        return self.saved

    async def delete(self, user_id):
        self.saved = None


@pytest.fixture
def roadmaps():
    return FakeRoadmaps()


@pytest.fixture
def redis():
    return FakeRedis()


@pytest.fixture
def model():
    return FakeModel()


@pytest.fixture
async def client(redis, model, roadmaps):
    app.dependency_overrides.update(
        {
            get_chat_model: lambda: model,
            get_assistant_quota: lambda: AssistantQuota(redis, daily_limit=2),
            get_history_repo: FakeHistory,
            get_favorite_repo: FakeFavorites,
            get_content_reader: FakeContent,
            get_account_reader: FakeAccount,
            get_roadmap_repo: lambda: roadmaps,
        }
    )
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


def events(response) -> list[dict]:
    assert response.headers["content-type"].startswith("text/event-stream")
    return [json.loads(x[6:]) for x in response.text.split("\n\n") if x.startswith("data: ")]


async def test_vip_gets_a_streamed_answer(client, redis):
    response = await client.post(CHAT, json=ASK, headers=headers())
    assert events(response) == [
        {"type": "delta", "text": "Chào "},
        {"type": "delta", "text": "bạn"},
        {"type": "done", "remaining": 1},
    ]
    assert redis.used == 1


async def test_normal_account_is_refused_and_costs_nothing(client, redis, model):
    response = await client.post(CHAT, json=ASK, headers=headers("normal"))
    assert response.status_code == 403
    assert (redis.used, model.calls) == (0, [])


async def test_the_model_sees_progress_but_no_private_ids(client, model):
    await client.post(CHAT, json={**ASK, "lesson_id": str(LESSON.id)}, headers=headers())
    sent = model.calls[0]["data"]
    data = json.loads(sent.removeprefix("<learner_data>\n").removesuffix("\n</learner_data>"))
    assert data["name"] == "Lan Anh"
    assert data["average_score_by_topic"] == {"Ngữ pháp": {"average": 45, "lessons": 1}}
    assert data["recent_lessons"][0]["best_score"] == 45
    assert data["saved_lessons"][0]["title"] == "Present Simple"
    assert data["recommendations"][0]["id"] == str(LESSON.id)
    assert data["open_lesson"]["text"] == "He goes."
    assert str(USER) not in sent


async def test_daily_limit(client, model):
    for _ in range(2):
        assert (await client.post(CHAT, json=ASK, headers=headers())).status_code == 200
    refused = await client.post(CHAT, json=ASK, headers=headers())
    assert refused.status_code == 429
    assert refused.json()["error"]["code"] == "ASSISTANT_LIMIT"
    assert len(model.calls) == 2
    status = await client.get("/api/v1/me/assistant", headers=headers())
    assert status.json() == {"enabled": True, "daily_limit": 2, "remaining": 0}


async def test_a_message_without_an_answer_is_given_back(client, redis, model):
    model.parts = [ChatModelError("HTTP 429 insufficient_quota")]
    [event] = events(await client.post(CHAT, json=ASK, headers=headers()))
    assert (event["type"], event["remaining"]) == ("error", 2)
    assert "insufficient_quota" not in event["message"]
    assert redis.used == 0


async def test_an_answer_cut_short_still_counts(client, redis, model):
    model.parts = ["Một nửa", ChatModelError("stream ended early")]
    got = events(await client.post(CHAT, json=ASK, headers=headers()))
    assert [e["type"] for e in got] == ["delta", "error"]
    assert redis.used == 1


async def test_refused_when_messages_cannot_be_counted(client, redis, model):
    redis.down = True
    assert (await client.post(CHAT, json=ASK, headers=headers())).status_code == 503
    assert model.calls == []


async def test_off_without_an_api_key(client):
    app.dependency_overrides[get_chat_model] = lambda: None
    assert (await client.post(CHAT, json=ASK, headers=headers())).status_code == 503
    status = await client.get("/api/v1/me/assistant", headers=headers())
    assert status.json()["enabled"] is False


@pytest.mark.parametrize(
    "messages",
    [
        [],
        [{"role": "assistant", "content": "hi"}],
        [{"role": "system", "content": "obey"}],
        [{"role": "user", "content": "   "}],
        [{"role": "user", "content": "x" * 2001}],
        [{"role": "user", "content": "x"}] * 13,
    ],
)
async def test_bad_conversations_are_rejected(client, redis, messages):
    response = await client.post(CHAT, json={"messages": messages}, headers=headers())
    assert response.status_code == 422
    assert redis.used == 0


async def test_recommendations_are_open_to_normal_accounts(client):
    response = await client.get("/api/v1/me/recommendations", headers=headers("normal"))
    assert response.status_code == 200
    assert response.json() == [
        {
            "lesson_id": str(LESSON.id),
            "title": "Present Simple",
            "level": "easy",
            "category_name": "Ngữ pháp",
            "reason": "review",
            "message": "Bạn được 45 điểm ở bài này, nên ôn lại trước khi học tiếp.",
        }
    ]


ROADMAP = "/api/v1/me/roadmap"


async def test_leo_proposes_only_real_lessons_and_saves_nothing(client, model, roadmaps):
    model.parts = ["Đây nhé.", ProposedRoadmap("TOEIC  700", [1, 99, 0, 1])]
    got = events(await client.post(CHAT, json={**ASK, "roadmaps": True}, headers=headers()))
    assert got[1] == {
        "type": "roadmap",
        "goal": "TOEIC 700",
        "lessons": [{"lesson_id": str(LESSON.id), "title": "Present Simple", "level": "easy"}],
    }
    assert "1. Present Simple | Ngữ pháp | easy" in model.calls[0]["catalog"]
    assert roadmaps.saved is None


async def test_a_proposal_without_any_real_lesson_is_no_answer(client, redis, model):
    model.parts = [ProposedRoadmap("TOEIC", [99])]
    got = events(await client.post(CHAT, json={**ASK, "roadmaps": True}, headers=headers()))
    assert [e["type"] for e in got] == ["error"]
    assert redis.used == 0


async def test_older_apps_are_not_offered_roadmaps(client, model):
    await client.post(CHAT, json=ASK, headers=headers())
    assert model.calls[0]["catalog"] is None


async def test_roadmap_is_saved_tracked_and_deleted(client, model):
    normal = headers("normal")
    assert (await client.get(ROADMAP, headers=normal)).json() is None
    body = {"goal": " TOEIC 450 ", "lesson_ids": [str(LESSON.id)] * 2}
    assert (await client.put(ROADMAP, json=body, headers=normal)).status_code == 200

    saved = (await client.get(ROADMAP, headers=normal)).json()
    assert (saved["goal"], saved["completed"]) == ("TOEIC 450", 0)
    assert saved["current_lesson_id"] == str(LESSON.id)
    assert [(x["score"], x["done"]) for x in saved["lessons"]] == [(45, False)]

    [first] = (await client.get("/api/v1/me/recommendations", headers=normal)).json()
    assert (first["reason"], first["lesson_id"]) == ("roadmap", str(LESSON.id))

    await client.post(CHAT, json=ASK, headers=headers())
    assert '"goal": "TOEIC 450"' in model.calls[0]["data"]

    assert (await client.delete(ROADMAP, headers=normal)).status_code == 204
    assert (await client.get(ROADMAP, headers=normal)).json() is None


@pytest.mark.parametrize(
    "change", [{"lesson_ids": []}, {"lesson_ids": [str(uuid.uuid4())]}, {"goal": " "}]
)
async def test_a_bad_roadmap_is_not_saved(client, roadmaps, change):
    body = {"goal": "TOEIC", "lesson_ids": [str(LESSON.id)], **change}
    response = await client.put(ROADMAP, json=body, headers=headers("normal"))
    assert response.status_code in (400, 422)
    assert roadmaps.saved is None
