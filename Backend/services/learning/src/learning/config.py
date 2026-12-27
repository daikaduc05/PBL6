from functools import lru_cache

from pbl6_common.config import BaseServiceSettings


class LearningSettings(BaseServiceSettings):
    """Learning service reads the shared env vars, plus where Content lives:
    quizzes ask Content whether their lesson is published and VIP-only."""

    content_service_url: str = "http://localhost:8002"

    # Study coach (VIP chat). Off while no key is set; the rest of the service
    # does not depend on it.
    account_service_url: str = "http://localhost:8001"
    openai_api_key: str = ""
    openai_model: str = "gpt-6-luna"
    assistant_daily_limit: int = 50


@lru_cache
def get_settings() -> LearningSettings:
    """Lazy, cached singleton — importing this module must never require env
    vars to be set (e.g. `from learning.config import LearningSettings` for a
    type hint in a unit test). Only actually reading settings does."""
    return LearningSettings()  # type: ignore[call-arg]
