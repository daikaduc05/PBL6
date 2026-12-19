"""T11: admin statistics, fanned out to the services and merged here.

Each section is fetched concurrently and independently: one service being
down leaves its section zeroed and listed in `unavailable`, instead of
failing the whole dashboard. Response shape is a superset of what the
Next.js dashboard already renders (lessons / categories / students).
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import structlog

from gateway.auth import GatewayUser

logger = structlog.get_logger(__name__)

PAGE_SIZE = 100
# Hard stop so a misbehaving upstream can't keep the gateway paging forever.
MAX_PAGES = 50

Fetch = Callable[[str, str, dict[str, Any]], Awaitable[Any]]


def make_fetch(client: httpx.AsyncClient, urls: dict[str, str], headers: dict[str, str]) -> Fetch:
    async def fetch(service: str, path: str, params: dict[str, Any]) -> Any:
        res = await client.get(f"{urls[service]}/api/v1{path}", params=params, headers=headers)
        res.raise_for_status()
        return res.json()

    return fetch


async def _all_pages(fetch: Fetch, service: str, path: str) -> tuple[list[dict], int | None]:
    """Every item of a paginated list endpoint, plus its reported total."""
    items: list[dict] = []
    total: int | None = None
    for page in range(1, MAX_PAGES + 1):
        data = await fetch(service, path, {"page": page, "size": PAGE_SIZE})
        batch = data.get("items", [])
        items.extend(batch)
        if total is None and isinstance(data.get("total"), int):
            total = data["total"]
        if len(batch) < PAGE_SIZE:
            break
    return items, total


async def _lessons(fetch: Fetch) -> dict[str, int]:
    items, _ = await _all_pages(fetch, "content", "/lessons")
    counts = {"published": 0, "pending": 0, "draft": 0, "rejected": 0}
    for lesson in items:
        status = str(lesson.get("status", "")).lower()
        if status in counts:
            counts[status] += 1
    vip = sum(1 for lesson in items if str(lesson.get("access", "")).lower() == "vip")
    return {"total": len(items), **counts, "vip": vip}


def _count_tree(nodes: list[dict]) -> int:
    return sum(1 + _count_tree(n.get("children") or []) for n in nodes)


async def _categories(fetch: Fetch) -> dict[str, int]:
    data = await fetch("content", "/categories", {})
    return {"total": _count_tree(data if isinstance(data, list) else [])}


async def _students(fetch: Fetch) -> dict[str, int]:
    items, total = await _all_pages(fetch, "account", "/admin/users")
    return {
        "total": total if total is not None else len(items),
        "vip": sum(1 for s in items if s.get("is_vip")),
        "locked": sum(1 for s in items if s.get("status") == "LOCKED"),
    }


async def _editors(fetch: Fetch) -> dict[str, int]:
    data = await fetch("account", "/admin/editors", {"page": 1, "size": 1})
    return {"total": int(data.get("total", 0))}


async def _section(name: str, coro: Awaitable[dict[str, int]], unavailable: list[str]) -> Any:
    try:
        return await coro
    except Exception as exc:
        logger.warning("admin stats: section unavailable", section=name, error=str(exc))
        unavailable.append(name)
        return None


async def collect_stats(fetch: Fetch, user: GatewayUser) -> dict[str, Any]:
    is_admin = "ADMIN" in {r.upper() for r in user.roles}
    unavailable: list[str] = []

    sections: dict[str, Awaitable[dict[str, int]]] = {
        "lessons": _lessons(fetch),
        "categories": _categories(fetch),
    }
    # Student and editor management is admin-only in account; an editor's
    # dashboard shows zeros there, as it did before the gateway existed.
    if is_admin:
        sections["students"] = _students(fetch)
        sections["editors"] = _editors(fetch)

    names = list(sections)
    results = await asyncio.gather(*(_section(n, sections[n], unavailable) for n in names))
    merged = dict(zip(names, results, strict=True))

    zero = {
        "lessons": {
            "total": 0,
            "published": 0,
            "pending": 0,
            "draft": 0,
            "rejected": 0,
            "vip": 0,
        },
        "categories": {"total": 0},
        "students": {"total": 0, "vip": 0, "locked": 0},
        "editors": {"total": 0},
    }
    out: dict[str, Any] = {key: merged.get(key) or default for key, default in zero.items()}
    out["unavailable"] = sorted(unavailable)
    return out
