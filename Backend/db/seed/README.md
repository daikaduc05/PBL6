# Dataset English Self-Study

`dataset_english_self_study.json` is the team's `Dataset_EnglishSelfStudy.xlsx`
(filled-in import template) converted to JSON: 9 categories, 32 new lessons,
63 media links, 54 quizzes, 324 questions, 1296 options. Quizzes and media for
lessons that were already in the system use codes E001–E033; the import finds
those lessons by their exact title (`existing_lessons`).

`import_dataset.py` writes it into the two databases that own the data:

| Data | Database |
|---|---|
| categories, lessons, media_assets | content-db |
| quizzes, questions, options | learning-db |

Every row gets a UUID derived from its code, so running the import again
updates the same rows instead of adding duplicates. Lessons are inserted
directly, without a `lesson.published` event, so no one is notified. Media
point at the public-domain VOA/BBC audio URLs given in the sheet (`bytes` = 0,
`s3_key` = `external/<url>`, so deleting one never touches Cloudinary).

## Check the data (no database)

```sh
python Backend/db/seed/import_dataset.py --check
python Backend/db/seed/import_dataset.py --check --xlsx path/to/Dataset.xlsx   # needs openpyxl
```

## Import locally

With `docker compose up -d` running in `Backend/` (ports from `db/README.md`):

```sh
cd Backend/services/content
CONTENT_DATABASE_URL=postgresql://pbl6_content:pbl6_content_dev@localhost:5434/content \
LEARNING_DATABASE_URL=postgresql://pbl6_learning:pbl6_learning_dev@localhost:5435/learning \
uv run python ../../db/seed/import_dataset.py
```

## Import in production

The databases have no host port there, so run the script in a one-off
container of the content image (it has asyncpg), on the compose network:

```sh
set -a; . ./.env; set +a
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -v ./Backend/db/seed:/seed \
  -e CONTENT_DATABASE_URL="postgresql://pbl6_content:${CONTENT_DB_PASSWORD}@content-db:5432/content" \
  -e LEARNING_DATABASE_URL="postgresql://pbl6_learning:${LEARNING_DB_PASSWORD}@learning-db:5432/learning" \
  content-service uv run python /seed/import_dataset.py
```

The script validates everything and checks that every E-lesson exists before
writing; if a title is missing or ambiguous it stops without changing content.
