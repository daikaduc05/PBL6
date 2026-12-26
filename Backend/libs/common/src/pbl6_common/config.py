"""Shared base settings. Every service subclasses this with its own fields.

All configuration comes from environment variables (backend.md SS10) — nothing
is read from a file at runtime; `.env` is a developer convenience only.
"""

from urllib.parse import urlsplit

from pydantic_settings import BaseSettings, SettingsConfigDict


def public_base_url(url: str, *, env: str, name: str) -> str:
    """Normalise a base URL that ends up in emails and links sent to users.

    In production it must be the public address of the web app: a localhost
    URL there sends every user a link that only opens on their own machine.
    """
    url = url.strip().rstrip("/")
    if env == "production":
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError(f"{name} must be an absolute http(s) URL, got {url!r}")
        if parts.hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
            raise ValueError(f"{name} points at {parts.hostname} in production; set PUBLIC_APP_URL")
    return url


class BaseServiceSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "local"
    log_level: str = "INFO"

    database_url: str
    redis_url: str = "redis://localhost:6379/0"
    rabbitmq_url: str = "amqp://guest:guest@localhost:5672/"

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7

    # Shared secret between BFF Gateway and internal microservices to prevent
    # header spoofing (X-User-Roles: ADMIN) if a service port is reached directly.
    internal_api_secret: str = "pbl6-internal-gateway-secret"
    enforce_internal_secret: bool = False
