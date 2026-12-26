# Dev server CI/CD

Every push to `develop` runs `.github/workflows/deploy-dev.yml`:

1. **CI** on GitHub-hosted runners: the full Backend CI and Frontend CI
   (the same workflows pull requests run).
2. **Deploy**, only when both pass, on the self-hosted runner on the dev
   server (label `pbl6-dev`): `deploy/deploy-dev.sh` builds the images, starts
   the databases, runs every service's `alembic upgrade head`, starts the rest
   of `docker-compose.prod.yml` and waits until `/api/categories` answers 200.

The public URL is printed at the end of the deploy job (and in its summary).
It is a Cloudflare quick tunnel (`pbl6-cloudflared`): it stays the same across
deploys but changes whenever that container restarts, e.g. after a reboot.

Links in emails (password reset, reminders) use `PUBLIC_APP_URL`. When the
server's `.env` does not set it, each deploy takes it from the running tunnel,
so re-run the deploy after the tunnel restarts. Set it in `.env` once there is
a fixed domain.

A deploy can also be started by hand: Actions → *Deploy (develop)* → *Run
workflow*, or `./deploy/deploy-dev.sh` from a checkout on the server.

## Configuration on the server

Secrets are not in the repository. The script copies them into the checkout
from `~/.config/pbl6-deploy/` (override with `PBL6_DEPLOY_CONFIG`):

| File | Becomes | Holds |
|---|---|---|
| `.env` | `./.env` | `*_DB_PASSWORD`, `RABBITMQ_PASS`, `INTERNAL_API_SECRET`, `JWT_SECRET` |
| `services/<name>.env` | `Backend/services/<name>/.env` | each service's own settings (SePay, email, ...) |

To change a secret, edit the file there and re-run the workflow. Keep the
directory `chmod 700`.

## The runner

Installed in `~/actions-runner-pbl6` as the systemd service
`actions.runner.daikaduc05-PBL6.pbl6-dev-<host>`, running as the server's
user (it needs Docker access).

```bash
sudo systemctl status 'actions.runner.daikaduc05-PBL6.*'   # is it up?
cd ~/actions-runner-pbl6 && sudo ./svc.sh stop|start         # stop/start it
```

The repository is public, so only the `deploy` job of this repository's own
`develop` branch targets the runner, and workflows from fork pull requests
need a maintainer's approval before they run (repository setting: *Require
approval for all external contributors*). Do not add `runs-on: self-hosted`
to any workflow that pull requests trigger.
