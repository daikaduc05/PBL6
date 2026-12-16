FROM python:3.12-slim

RUN pip install --no-cache-dir uv

WORKDIR /app

COPY pyproject.toml uv.lock* /app/
COPY libs/common /app/libs/common
COPY services/gateway /app/services/gateway

WORKDIR /app/services/gateway
RUN uv sync --frozen --no-dev || uv sync --no-dev

EXPOSE 8000
# --no-server-header: don't advertise the server software (T10 hardening).
# --proxy-headers is deliberately NOT set: the gateway resolves the client IP
# itself, trusting X-Forwarded-For only from TRUSTED_PROXIES (gateway.client_ip).
CMD ["uv", "run", "uvicorn", "gateway.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-server-header"]
