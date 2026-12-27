"""Database queries only — never raises an HTTP exception (backend.md §3
layering rule: api -> services -> repositories -> models)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from account.models.user import User


class UserRepository:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(func.lower(User.email) == email.lower())
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_id(self, user_id: uuid.UUID) -> User | None:
        return await self._session.get(User, user_id)

    async def create(
        self, *, email: str, password_hash: str, full_name: str, role: str = "CUSTOMER"
    ) -> User:
        user = User(email=email, password_hash=password_hash, full_name=full_name, role=role)
        self._session.add(user)
        await self._session.flush()
        return user

    async def save(self, user: User) -> None:
        """Persists in-place mutations on an already-loaded User (the caller
        mutates attributes on the instance from get_by_id/get_by_email)."""
        await self._session.flush()

    async def list_by_role(
        self,
        *,
        role: str,
        page: int,
        size: int,
        status: str | None = None,
        q: str | None = None,
    ) -> tuple[list[User], int]:
        """Excludes soft-deleted rows. Shared by the student (T23) and editor
        (T24) admin screens — each only ever passes its own role, so neither
        can see or touch the other's accounts.

        T25: `status` filters exactly; `q` matches full_name or email,
        case-insensitive, substring (ILIKE)."""
        conditions = [User.role == role, User.deleted_at.is_(None)]
        if status is not None:
            conditions.append(User.status == status)
        if q:
            pattern = f"%{q.lower()}%"
            conditions.append(
                or_(func.lower(User.full_name).like(pattern), func.lower(User.email).like(pattern))
            )

        base = select(User).where(*conditions)

        total = await self._session.scalar(select(func.count()).select_from(base.subquery()))

        # id breaks ties between users created in the same instant (seeds, imports).
        stmt = (
            base.order_by(User.created_at.desc(), User.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all()), total or 0

    async def list_expired_vip(self, *, now: datetime, limit: int = 500) -> list[User]:
        """T27's 00:00 sweep target: VIP users whose time has already run
        out. Batched via `limit` so one sweep tick can't try to load an
        unbounded number of rows if VIP numbers ever get large."""
        stmt = (
            select(User)
            .where(
                User.is_vip.is_(True),
                User.vip_expired_at.is_not(None),
                User.vip_expired_at < now,
                User.deleted_at.is_(None),
            )
            .limit(limit)
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def display_names(self, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, str]:
        """Names of the non-deleted users among `user_ids`."""
        stmt = select(User.id, User.full_name).where(
            User.id.in_(user_ids), User.deleted_at.is_(None)
        )
        return {row.id: row.full_name for row in await self._session.execute(stmt)}

    async def list_active_users(self) -> list[User]:
        """Returns all active, non-deleted users for internal cross-service queries."""
        stmt = select(User).where(User.status == "ACTIVE", User.deleted_at.is_(None))
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
