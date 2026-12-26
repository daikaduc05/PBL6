"""Gateway settings.

The gateway is stateless (backend.md §2) — it owns no database, so it does
not subclass `BaseServiceSettings`, whose `database_url` is required.
"""

from __future__ import annotations

from functools import lru_cache

from pbl6_common.deps import DEFAULT_INTERNAL_SECRET
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

NON_PROD_ENVS = ("local", "test", "testing", "ci", "dev", "development")


class GatewaySettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "local"
    log_level: str = "INFO"

    # Must match account's JWT_SECRET/JWT_ALGORITHM — account issues the
    # tokens, the gateway is the one place that verifies them (T09).
    jwt_secret: str
    jwt_algorithm: str = "HS256"

    # Sent to every service as X-Internal-Secret. Only the gateway (and
    # services calling each other) know it, so a request that skipped the
    # gateway cannot carry a forged X-User-Roles.
    internal_api_secret: str = DEFAULT_INTERNAL_SECRET

    # Service origins — no /api/v1 suffix; the gateway forwards the path as is.
    account_service_url: str = "http://localhost:8001"
    content_service_url: str = "http://localhost:8002"
    learning_service_url: str = "http://localhost:8003"
    payment_service_url: str = "http://localhost:8004"
    notification_service_url: str = "http://localhost:8005"

    upstream_timeout_seconds: float = 8.0

    # T10: 100 requests per minute per client IP, counted in Redis.
    redis_url: str = "redis://localhost:6379/0"
    rate_limit_enabled: bool = True
    rate_limit_per_minute: int = 100

    # Where account keeps the users it locked or deleted (LockedUserDenylist):
    # their unexpired access tokens are refused here. Defaults to redis_url;
    # in production the rate limiter uses its own Redis db, so set this to
    # account's REDIS_URL.
    locked_users_redis_url: str | None = None

    # Peers whose X-Forwarded-For is believed when resolving the client IP
    # for rate limiting: the Next.js BFF and cloudflared inside the Docker
    # network. A request from anywhere else is limited by its socket address.
    trusted_proxies: str = "127.0.0.1/32,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"

    @field_validator("env")
    @classmethod
    def _lower_env(cls, value: str) -> str:
        return value.lower()

    @property
    def is_production(self) -> bool:
        return self.env not in NON_PROD_ENVS

    def service_urls(self) -> dict[str, str]:
        return {
            "account": self.account_service_url.rstrip("/"),
            "content": self.content_service_url.rstrip("/"),
            "learning": self.learning_service_url.rstrip("/"),
            "payment": self.payment_service_url.rstrip("/"),
            "notification": self.notification_service_url.rstrip("/"),
        }

    def check_production_secrets(self) -> None:
        """Refuse to start in production with placeholder secrets."""
        if not self.is_production:
            return
        if not self.internal_api_secret or self.internal_api_secret == DEFAULT_INTERNAL_SECRET:
            raise RuntimeError("INTERNAL_API_SECRET must be set to a real secret in production")
        if len(self.jwt_secret) < 32 or self.jwt_secret.startswith("change-me"):
            raise RuntimeError(
                "JWT_SECRET must be a real secret of at least 32 chars in production"
            )


@lru_cache
def get_settings() -> GatewaySettings:
    return GatewaySettings()  # type: ignore[call-arg]
