"""Reads a learner's display name from Account Service over HTTP."""

from __future__ import annotations

import logging
import uuid

import httpx

logger = logging.getLogger(__name__)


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
