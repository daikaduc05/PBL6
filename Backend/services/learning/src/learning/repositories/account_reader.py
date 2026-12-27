"""Reads display names from Account Service over HTTP."""

from __future__ import annotations

import logging
import uuid

import httpx

logger = logging.getLogger(__name__)

_NAMES_PER_CALL = 1000  # Account accepts at most this many


class AccountReader:
    def __init__(
        self,
        base_url: str,
        internal_secret: str,
        *,
        http_client: httpx.AsyncClient | None = None,
        timeout: float = 3.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._secret = internal_secret
        self._client = http_client
        self._timeout = timeout

    async def display_name(self, user_id: uuid.UUID) -> str | None:
        """None when it cannot be read: the coach works without a name."""
        url = f"{self._base_url}/internal/account/users/{user_id}"
        headers = {"X-Internal-Secret": self._secret}
        try:
            if self._client is not None:
                resp = await self._client.get(url, headers=headers, timeout=self._timeout)
            else:
                async with httpx.AsyncClient(timeout=self._timeout) as client:
                    resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            # Only the name leaves this function; the reply also has the email.
            return str(resp.json()["full_name"])
        except (httpx.HTTPError, KeyError, ValueError):
            logger.warning("study coach: could not read the learner's name")
            return None

    async def display_names(self, user_ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
        """Names by user id. Empty when they cannot be read: comments are
        still worth showing without them."""
        if not user_ids:
            return {}
        url = f"{self._base_url}/internal/account/display-names"
        headers = {"X-Internal-Secret": self._secret}
        ids = [str(i) for i in user_ids]
        names: dict[uuid.UUID, str] = {}
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as own:
                client = self._client or own
                for start in range(0, len(ids), _NAMES_PER_CALL):
                    body = {"ids": ids[start : start + _NAMES_PER_CALL]}
                    resp = await client.post(url, json=body, headers=headers, timeout=self._timeout)
                    resp.raise_for_status()
                    names |= {uuid.UUID(k): str(v) for k, v in resp.json().items()}
        except (httpx.HTTPError, AttributeError, ValueError):
            logger.warning("comments: could not read the authors' names")
        return names
