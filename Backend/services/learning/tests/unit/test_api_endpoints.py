from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient
from learning.main import app
from learning.models.quiz import Option, Question, Quiz


@pytest.mark.asyncio
async def test_api_t41_get_quiz_anonymous_rejected(fake_repos):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get(f"/api/v1/quizzes/{uuid.uuid4()}")
        assert resp.status_code == 401


@pytest.mark.asyncio
async def test_api_t41_and_t42_full_quiz_flow(fake_repos):
    quiz_repo, _ = fake_repos
    lesson_id = uuid.uuid4()
    user_id = uuid.uuid4()

    # Pre-populate a quiz
    quiz = Quiz(
        id=uuid.uuid4(),
        lesson_id=lesson_id,
        title="Grammar Level 1",
        created_at=datetime.now(UTC),
    )
    q1 = Question(id=uuid.uuid4(), quiz_id=quiz.id, content="Choose the verb", type="SINGLE_CHOICE")
    opt_run = Option(id=uuid.uuid4(), question_id=q1.id, content="run", is_correct=True)
    opt_table = Option(id=uuid.uuid4(), question_id=q1.id, content="table", is_correct=False)
    q1.options = [opt_run, opt_table]
    quiz.questions = [q1]

    quiz_repo._by_id[quiz.id] = quiz
    quiz_repo._by_lesson[lesson_id] = quiz

    headers = {
        "X-User-Id": str(user_id),
        "X-User-Roles": "student",
        "X-User-Tier": "normal",
    }

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. T41: GET /api/v1/quizzes/{id}
        resp = await client.get(f"/api/v1/quizzes/{quiz.id}", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["title"] == "Grammar Level 1"
        assert len(data["questions"]) == 1
        # Confirm no 'is_correct' field in options
        for opt in data["questions"][0]["options"]:
            assert "is_correct" not in opt

        # 2. T41: GET /api/v1/quizzes/lesson/{lesson_id}
        resp_by_lesson = await client.get(f"/api/v1/quizzes/lesson/{lesson_id}", headers=headers)
        assert resp_by_lesson.status_code == 200
        assert resp_by_lesson.json()["id"] == str(quiz.id)

        # 3. T42: POST /api/v1/quizzes/{id}/submit
        submit_payload = {
            "answers": [
                {
                    "question_id": str(q1.id),
                    "selected_option_ids": [str(opt_run.id)],
                }
            ],
            "duration_seconds": 12,
        }
        submit_resp = await client.post(
            f"/api/v1/quizzes/{quiz.id}/submit",
            json=submit_payload,
            headers=headers,
        )
        assert submit_resp.status_code == 200
        res_data = submit_resp.json()
        assert res_data["score"] == 100.0
        assert res_data["passed"] is True
        assert res_data["correct_answers_count"] == 1

        # 4. GET /api/v1/me/attempts
        attempts_resp = await client.get("/api/v1/me/attempts", headers=headers)
        assert attempts_resp.status_code == 200
        attempts = attempts_resp.json()
        assert len(attempts) == 1
        assert attempts[0]["lesson_id"] == str(lesson_id)
        assert attempts[0]["highest_score"] == 100.0


@pytest.mark.asyncio
async def test_api_t43_last_activity(fake_repos):
    _, history_repo = fake_repos
    user_id = uuid.uuid4()
    lesson_id = uuid.uuid4()

    await history_repo.upsert(user_id, lesson_id, 95.0)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Internal endpoint with user_id
        resp_user = await client.get(f"/internal/learning/last-activity?user_id={user_id}")
        assert resp_user.status_code == 200
        user_data = resp_user.json()
        assert user_data["user_id"] == str(user_id)
        assert user_data["has_studied_today"] is True
        assert user_data["highest_score"] == 95.0

        # Internal endpoint without user_id (batch for cron)
        resp_batch = await client.get("/internal/learning/last-activity")
        assert resp_batch.status_code == 200
        batch_data = resp_batch.json()
        assert batch_data["total"] == 1
        assert batch_data["items"][0]["user_id"] == str(user_id)

        # Health checks
        health_resp = await client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["service"] == "learning"
