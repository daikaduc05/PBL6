#!/usr/bin/env bash
# Deploys the checked-out commit to the dev server with docker-compose.prod.yml.
# Run by .github/workflows/deploy-dev.yml on the self-hosted runner after CI
# passes on develop; it can also be run by hand from a checkout.
#
# Secrets are not in the repo. They live in $PBL6_DEPLOY_CONFIG on the server
# (see deploy/README.md) and are copied into the checkout before compose runs:
#   $PBL6_DEPLOY_CONFIG/.env                    -> ./.env
#   $PBL6_DEPLOY_CONFIG/services/<name>.env     -> ./Backend/services/<name>/.env
#
# Steps: build images, start databases and brokers, run every service's
# Alembic migrations, start the rest, then wait until the site answers.
set -euo pipefail

CONFIG_DIR="${PBL6_DEPLOY_CONFIG:-$HOME/.config/pbl6-deploy}"
# Fixed project name: the containers and the pbl6_*_data volumes keep their
# names whichever directory the checkout is in.
export COMPOSE_PROJECT_NAME=pbl6
COMPOSE=(docker compose -f docker-compose.prod.yml)
SMOKE_URL="${SMOKE_URL:-http://127.0.0.1:3000/api/categories}"
SMOKE_TIMEOUT="${SMOKE_TIMEOUT:-300}"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Collapsible log groups on GitHub Actions, plain headings elsewhere.
step() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::group::$*"; else echo ">> $*"; fi; }
endstep() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::endgroup::"; fi; }

step "Copy configuration from $CONFIG_DIR"
if [ ! -f "$CONFIG_DIR/.env" ]; then
  echo "::error::Missing $CONFIG_DIR/.env (see deploy/README.md)"
  exit 1
fi
install -m 600 "$CONFIG_DIR/.env" .env
for svc_dir in Backend/services/*/; do
  svc=$(basename "$svc_dir")
  # Only services whose compose entry reads an env_file need one.
  grep -q "./Backend/services/$svc/.env" docker-compose.prod.yml || continue
  if [ ! -f "$CONFIG_DIR/services/$svc.env" ]; then
    echo "::error::Missing $CONFIG_DIR/services/$svc.env (see deploy/README.md)"
    exit 1
  fi
  install -m 600 "$CONFIG_DIR/services/$svc.env" "$svc_dir.env"
done
# PUBLIC_APP_URL (links in emails) is the tunnel's address unless .env sets it.
# The real value is only known once the tunnel runs; until then compose just
# needs something to validate against.
url_from_tunnel=false
if ! grep -qE '^PUBLIC_APP_URL=.+' .env; then
  url_from_tunnel=true
  export PUBLIC_APP_URL=https://pending.invalid
fi
"${COMPOSE[@]}" config -q
endstep

step "Build images"
"${COMPOSE[@]}" build
endstep

step "Start databases, Redis and RabbitMQ"
infra=$("${COMPOSE[@]}" config --services | grep -E -- '-db$|^redis$|^rabbitmq$' | tr '\n' ' ')
# shellcheck disable=SC2086
"${COMPOSE[@]}" up -d --wait --wait-timeout 180 $infra
endstep

tunnel_url() {
  docker logs pbl6-cloudflared 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true
}

if [ "$url_from_tunnel" = true ]; then
  step "Find the public URL"
  # No-op when the tunnel is already up, so its URL is kept.
  "${COMPOSE[@]}" up -d --no-deps cloudflared
  url=""
  for _ in $(seq 30); do
    url=$(tunnel_url)
    [ -n "$url" ] && break
    sleep 2
  done
  if [ -z "$url" ]; then
    echo "::error::The Cloudflare tunnel gave no public URL (see: docker logs pbl6-cloudflared)"
    exit 1
  fi
  export PUBLIC_APP_URL="$url"
  echo "PUBLIC_APP_URL=$PUBLIC_APP_URL"
  endstep
fi

step "Run database migrations"
for svc_dir in Backend/services/*/; do
  svc=$(basename "$svc_dir")
  [ -f "$svc_dir/alembic.ini" ] || continue
  echo "-- $svc"
  "${COMPOSE[@]}" run --rm --no-deps -T "$svc-service" uv run alembic upgrade head
done
endstep

step "Start all services"
"${COMPOSE[@]}" up -d --remove-orphans
endstep

step "Smoke test: $SMOKE_URL"
deadline=$((SECONDS + SMOKE_TIMEOUT))
until code=$(curl -s -o /dev/null -w '%{http_code}' "$SMOKE_URL") && [ "$code" = "200" ]; do
  if [ $SECONDS -ge $deadline ]; then
    echo "::error::$SMOKE_URL did not answer 200 within ${SMOKE_TIMEOUT}s (last: ${code:-none})"
    "${COMPOSE[@]}" ps
    "${COMPOSE[@]}" logs --tail 40
    exit 1
  fi
  sleep 5
done
echo "OK ($code)"
not_running=$("${COMPOSE[@]}" ps -a --format '{{.Name}} {{.State}}' | grep -v ' running$' || true)
if [ -n "$not_running" ]; then
  echo "::error::Some containers are not running:"
  echo "$not_running"
  exit 1
fi
"${COMPOSE[@]}" ps --format 'table {{.Name}}\t{{.Status}}'
endstep

step "Clean up old images of this project"
docker image prune -f --filter "label=com.docker.compose.project=pbl6" >/dev/null
endstep

url=$(tunnel_url)
echo "Deployed $(git rev-parse --short HEAD). Public URL: ${url:-unknown (check: docker logs pbl6-cloudflared)}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  echo "Deployed \`$(git rev-parse --short HEAD)\` to dev. Public URL: ${url:-unknown}" >> "$GITHUB_STEP_SUMMARY"
fi
