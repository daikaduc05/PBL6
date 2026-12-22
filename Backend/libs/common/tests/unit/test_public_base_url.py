import pytest
from pbl6_common.config import public_base_url


def test_strips_trailing_slash():
    assert (
        public_base_url("https://app.example.com/", env="production", name="X")
        == "https://app.example.com"
    )


def test_localhost_allowed_outside_production():
    assert (
        public_base_url("http://localhost:3000", env="local", name="X") == "http://localhost:3000"
    )


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://0.0.0.0:3000",
        "app.example.com",
        "",
    ],
)
def test_production_refuses_local_or_relative_urls(url):
    with pytest.raises(ValueError):
        public_base_url(url, env="production", name="FRONTEND_BASE_URL")


def test_production_accepts_public_url():
    url = "https://rich-tunnel-words.trycloudflare.com"
    assert public_base_url(url, env="production", name="X") == url
