# Database — one PostgreSQL per service

Each business service owns its own Postgres server (database per service):

| Service | Container | Database / schema | Owner user | Local port |
|---|---|---|---|---|
| account | `account-db` | `account` | `pbl6_account` | 5433 |
| content | `content-db` | `content` | `pbl6_content` | 5434 |
| learning | `learning-db` | `learning` | `pbl6_learning` | 5435 |
| payment | `payment-db` | `payment` | `pbl6_payment` | 5436 |
| notification | `notification-db` | `notification` | `pbl6_notification` | 5437 |

- `init/00_create_schema.sh` runs once on an empty volume: it creates the
  schema named after the service and `pgcrypto`. Models and Alembic stay
  schema-qualified, so no application code depends on which server it is.
- Local: `docker compose up -d` in `Backend/` starts all five (loopback
  ports above); each `services/<name>/.env.example` points at its own one.
- Production: `docker-compose.prod.yml` sets each service's `DATABASE_URL`
  from `<SERVICE>_DB_PASSWORD` in the root `.env` (use letters and digits
  only, e.g. `openssl rand -hex 24`, because it goes into a URL).
- Moving existing data off Supabase: `migrate_from_supabase.sh` dumps each
  schema (tables, data, triggers, `alembic_version`) into its own database.

The rest of this file documents the earlier single-Supabase layout, whose SQL
files are kept as the baseline history.

# Earlier layout — Supabase (PostgreSQL)

DDL for all five bounded contexts of PBL6, targeting a single Supabase project.

## Layout

| File | Schema | Owner | Tables |
|---|---|---|---|
| `00_schemas.sql` | — | Đức | creates the 5 schemas + `pgcrypto`; **run first** |
| `01_account.sql` | `account` | Long | `users` |
| `02_content.sql` | `content` | Hà | `categories`, `lessons` |
| `03_learning.sql` | `learning` | Hà | `quizzes`, `questions`, `options`, `histories`, `favorite_lessons`, `comments` |
| `04_payment.sql` | `payment` | Long | `transactions` |
| `05_notification.sql` | `notification` | Đạt | `messages`, `settings` |
| `schema.sql` | all | — | the six files above concatenated, for a one-shot run |

All files are idempotent (`create ... if not exists`), so re-running is safe.

## These files are the baseline, not the ongoing source of truth

They record what was created directly on Supabase before Alembic was wired up.
**New schema changes go through each service's own Alembic migrations**, not
through a new numbered file here — see `services/<name>/alembic/versions/`.

Each service's baseline revision mirrors its file above, so an environment that
already ran this SQL uses `alembic stamp <baseline>` and only later revisions
are applied with `alembic upgrade head`. A fresh database (CI, a test
container) can skip these files entirely and run `upgrade head` from empty.

Example — `notification` owns a third table, `processed_events`, which exists
only as revision `0002` because it was added after Alembic arrived.

## One Supabase project, five schemas

`backend.md` §1 specifies a **database per service**. Supabase gives one database
(`postgres`) per project, so each service gets its **own schema** instead. The
bounded-context rules still hold:

- **No cross-schema JOINs.** A service queries only its own schema.
- **No foreign keys across schemas.** `user_id` / `lesson_id` columns in
  `learning`, `payment`, `notification` are plain `uuid` — logical references to
  `account.users.id` / `content.lessons.id`, kept in sync via RabbitMQ events.
- Hard FKs exist only *within* a schema (`lessons.category_id`,
  `questions.quiz_id`, `options.question_id`, `comments.parent_id`).

Each service's `.env` gets a `DATABASE_URL` pointing at the same host with its own
`search_path`, e.g. `...supabase.co:5432/postgres?options=-csearch_path%3Daccount`.

## How to apply

### Option A — Supabase SQL Editor (simplest)

Open the project → **SQL Editor** → paste the contents of `schema.sql` → **Run**.

### Option B — psql / any Postgres client

```bash
# session connection string from Supabase → Project Settings → Database
psql "postgresql://postgres:[PASSWORD]@db.naypwavhrtzylupgfcyd.supabase.co:5432/postgres?sslmode=require" \
  -v ON_ERROR_STOP=1 -f schema.sql
```

If your network is IPv4-only, use the pooler host from the dashboard
(`aws-0-<region>.pooler.supabase.com:5432`, user `postgres.<project-ref>`).

### Option C — Supabase CLI migrations

Copy the files into `supabase/migrations/` with timestamp prefixes
(`20260910120000_schemas.sql`, …) and run `supabase db push`.

## Divergences from `backend.md` §5 (intentional — follows the ER diagram)

| `backend.md` | This schema |
|---|---|
| `roles` + `user_roles` (M2M RBAC) | single `users.role` text column (`CUSTOMER`/`EDITOR`/`ADMIN`) |
| `refresh_tokens` table | not included — store server-side (Redis denylist) or add later |
| `users.tier` (`normal`/`vip`) | `users.is_vip` boolean + `vip_expired_at` |
| `categories.parent_id`, `slug`, `sort_order` | flat `categories (name, description)` |
| `lessons.body` + `media_assets` + `search_vector` | single `lessons.content_url_or_text` |
| `lessons.access`/`status` (`draft/pending/published`) | `is_free` boolean + `status` (`DRAFT`/`PUBLISHED`) |
| `questions.options jsonb` + `correct_option` | normalised `questions` + `options` rows with `is_correct`, plus `questions.type` |
| `lesson_attempts` (row per attempt) | `histories` — one aggregate row per `(user_id, lesson_id)` with `highest_score` |
| `payment.plans` + `payment.outbox` | dropped — `transactions` only |
| `notification.templates` | dropped |
| `notification_settings.email_enabled`, `reminder_hour` | `settings.enable_daily_reminder` + `device_token` |

## Notes

- **Not using Supabase Auth.** `account.users` is a normal table; the account
  service hashes passwords (bcrypt) and issues JWTs itself (`backend.md` §4).
- **Enums** are `text` + `CHECK`, not PG `enum` types — easier to evolve.
- **Timestamps** are `timestamptz`. The ER diagram only carries `created_at` /
  `deleted_at`; add `updated_at` + a trigger if you need it.
- **Soft delete**: `account.users` and `content.lessons` use `deleted_at`.
  App queries must filter `where deleted_at is null`.
- **RLS**: these schemas are not in Supabase's "Exposed schemas", so PostgREST
  does not serve them — the FastAPI gateway is the only entry point. If you ever
  expose a schema, enable RLS on every table in it first.
- **`histories_user_lesson_key`** (unique on `user_id, lesson_id`) encodes the
  "highest score" semantics. Drop it if you switch to storing every attempt.
