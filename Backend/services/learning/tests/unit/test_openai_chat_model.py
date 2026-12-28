"""What is sent to OpenAI and how its stream is read, without the network."""

import json
import uuid

import httpx2  # the HTTP library the OpenAI SDK uses
import openai
import pytest
from learning.services.assistant_service import (
    ChatModelError,
    ChatTurn,
    OpenAIChatModel,
    ProposedRoadmap,
)

DELTA = {
    "type": "response.output_text.delta",
    "delta": "Chào",
    "item_id": "m",
    "output_index": 0,
    "content_index": 0,
    "logprobs": [],
}
RESPONSE = {"id": str(uuid.uuid4()), "object": "response", "output": []}


class Provider:
    """A local HTTP server's worth of OpenAI: one canned reply per test."""

    def __init__(self, status: int, body: str, content_type: str) -> None:
        self.reply = (status, body, content_type)
        self.request: dict = {}

    async def __call__(self, scope, receive, send) -> None:
        body = b""
        while True:
            message = await receive()
            body += message.get("body", b"")
            if not message.get("more_body"):
                break
        self.request = json.loads(body)
        status, text, content_type = self.reply
        await send(
            {
                "type": "http.response.start",
                "status": status,
                "headers": [(b"content-type", content_type.encode())],
            }
        )
        await send({"type": "http.response.body", "body": text.encode()})


def stream_of(*events: dict) -> Provider:
    text = "".join(
        f"event: {e['type']}\ndata: {json.dumps({'sequence_number': i, **e})}\n\n"
        for i, e in enumerate(events)
    )
    return Provider(200, text, "text/event-stream")


async def answer(provider: Provider, catalog: str | None = None) -> list:
    http = openai.DefaultAsyncHttpxClient(transport=httpx2.ASGITransport(app=provider))
    client = openai.AsyncOpenAI(api_key="test", max_retries=0, http_client=http)
    model = OpenAIChatModel(client, "some-model")
    return [
        x async for x in model.stream(data="DATA", turns=[ChatTurn("user", "Hi")], catalog=catalog)
    ]


async def test_streams_text_and_asks_openai_not_to_store_it():
    provider = stream_of(DELTA, {"type": "response.completed", "response": RESPONSE})
    assert await answer(provider) == ["Chào"]
    sent = provider.request
    assert (sent["model"], sent["store"], sent["stream"]) == ("some-model", False, True)
    assert [(m["role"], m["content"]) for m in sent["input"]] == [
        ("developer", "DATA"),
        ("user", "Hi"),
    ]


@pytest.mark.parametrize(
    "last",
    [
        None,
        {"type": "response.failed", "response": {**RESPONSE, "error": None}},
        {
            "type": "response.incomplete",
            "response": {**RESPONSE, "incomplete_details": {"reason": "max_output_tokens"}},
        },
    ],
)
async def test_an_unfinished_stream_is_an_error(last):
    with pytest.raises(ChatModelError):
        await answer(stream_of(*[e for e in (DELTA, last) if e]))


async def test_http_errors_keep_only_the_code():
    body = json.dumps({"error": {"message": "secret detail", "code": "insufficient_quota"}})
    with pytest.raises(ChatModelError, match="^HTTP 429 insufficient_quota$"):
        await answer(Provider(429, body, "application/json"))


def proposal(arguments: str) -> dict:
    item = {
        "type": "function_call",
        "id": "f",
        "call_id": "c",
        "name": "propose_roadmap",
        "arguments": arguments,
        "status": "completed",
    }
    return {"type": "response.output_item.done", "output_index": 1, "item": item}


async def test_a_roadmap_can_be_proposed_only_with_a_catalog():
    done = {"type": "response.completed", "response": RESPONSE}
    provider = stream_of(DELTA, proposal('{"goal": "TOEIC 700", "lessons": [3, 1]}'), done)
    assert await answer(provider, "CATALOG") == ["Chào", ProposedRoadmap("TOEIC 700", [3, 1])]
    assert [m["content"] for m in provider.request["input"]] == ["CATALOG", "DATA", "Hi"]
    assert [t["name"] for t in provider.request["tools"]] == ["propose_roadmap"]

    provider = stream_of(DELTA, done)
    await answer(provider)
    assert not provider.request["tools"]


async def test_an_unreadable_roadmap_is_an_error():
    with pytest.raises(ChatModelError):
        await answer(stream_of(proposal('{"goal": "TOEIC')), "CATALOG")
