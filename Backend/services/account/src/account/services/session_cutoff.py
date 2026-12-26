"""Ends a locked or deleted user's API access at once, not when the access
token they already hold runs out.

Login and refresh already refuse a user who is not ACTIVE, so only the
access tokens issued before the lock remain. The gateway rejects those while
the user is in the LockedUserDenylist; an entry lives as long as an access
token does.
"""

from __future__ import annotations

import logging
import uuid

from pbl6_common.security import LockedUserDenylistProtocol

logger = logging.getLogger(__name__)


class SessionCutoff:
    def __init__(self, denylist: LockedUserDenylistProtocol, *, ttl_seconds: int) -> None:
        self._denylist = denylist
        self._ttl = ttl_seconds

    async def cut(self, user_id: uuid.UUID) -> None:
        # The status change is already saved and is what login/refresh check;
        # if Redis is down the old token simply lives out its few minutes.
        try:
            await self._denylist.add(str(user_id), ttl_seconds=self._ttl)
        except Exception:
            logger.exception("could not end sessions of user %s", user_id)

    async def restore(self, user_id: uuid.UUID) -> None:
        try:
            await self._denylist.remove(str(user_id))
        except Exception:
            logger.exception("could not clear session cutoff of user %s", user_id)
