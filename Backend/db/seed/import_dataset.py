"""Import the English Self-Study dataset into the content and learning databases.

The dataset (dataset_english_self_study.json, converted from the team's
Dataset_EnglishSelfStudy.xlsx template) links its sheets with short codes:
categories by slug, lessons L101..., quizzes Q101..., questions Q101-01...
Lessons that already exist in the system are referred to as E001..E033 and
are looked up by their exact title (sheet ``existing_lessons``).

Database per service means two connections:

    CONTENT_DATABASE_URL   categories, lessons, media_assets  (content-db)
    LEARNING_DATABASE_URL  quizzes, questions, options        (learning-db)

Every row gets a UUID derived from its code (uuid5), so running the import
again updates the same rows instead of duplicating them. Categories are
matched by slug, then by name, so existing ones keep their id.

Rows are written straight to the tables: no ``lesson.published`` outbox
event is emitted, so users are not notified about the seeded lessons.

Usage:

    python import_dataset.py --check                # validate only, no database
    python import_dataset.py                        # validate, then import
    python import_dataset.py --xlsx Dataset.xlsx    # read the Excel file instead
                                                    # (needs openpyxl)
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import uuid
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
DEFAULT_DATASET = HERE / "dataset_english_self_study.json"

# Fixed namespace: the same code always maps to the same UUID.
NAMESPACE = uuid.UUID("6f1d3a52-7c1e-4d0b-9a57-2b8f0c4e9d11")

SHEETS = ("categories", "lessons", "media_assets", "quizzes", "questions", "options")
LEVELS = {"EASY", "MEDIUM", "HARD"}
ACCESS = {"PUBLIC", "VIP"}
STATUSES = {"PUBLISHED", "PENDING", "DRAFT", "REJECTED"}
MEDIA_KINDS = {"AUDIO", "IMAGE"}
QUESTION_TYPES = {"SINGLE_CHOICE", "MULTI_CHOICE"}
MAX_TITLE = 255


def uid(kind: str, code: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, f"{kind}:{code}")


def text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def as_bool(value: Any) -> bool | None:
    if isinstance(value, bool):
        return value
    return {"TRUE": True, "FALSE": False}.get(text(value).upper())


# --------------------------------------------------------------------------- load


def load_xlsx(path: Path) -> dict[str, list[dict[str, Any]]]:
    import openpyxl  # only needed for the Excel input

    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    data: dict[str, list[dict[str, Any]]] = {}
    for sheet, key in [(s, s) for s in SHEETS] + [("Bai_da_co", "existing_lessons")]:
        rows = [
            r for r in wb[sheet].iter_rows(values_only=True) if any(c not in (None, "") for c in r)
        ]
        header = [text(c) for c in rows[0]]
        data[key] = [dict(zip(header, r, strict=False)) for r in rows[1:]]
    return data


def load(path: Path) -> dict[str, list[dict[str, Any]]]:
    if path.suffix.lower() == ".xlsx":
        return load_xlsx(path)
    return json.loads(path.read_text(encoding="utf-8"))


# ------------------------------------------------------------------------ validate


class Plan:
    """The validated dataset, normalised and ready to write."""

    def __init__(self) -> None:
        self.categories: list[dict[str, Any]] = []
        self.lessons: list[dict[str, Any]] = []
        self.existing_titles: dict[str, str] = {}  # E-code -> title
        self.media: list[dict[str, Any]] = []
        self.quizzes: list[dict[str, Any]] = []
        self.questions: list[dict[str, Any]] = []
        self.options: dict[str, list[dict[str, Any]]] = defaultdict(list)


def validate(data: dict[str, list[dict[str, Any]]]) -> tuple[Plan, list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    plan = Plan()

    def dupes(rows: list[dict[str, Any]], key: str, sheet: str) -> None:
        for code, n in Counter(text(r.get(key)) for r in rows).items():
            if n > 1:
                errors.append(f"{sheet}: {key} '{code}' xuất hiện {n} lần")

    # categories
    cats = data.get("categories", [])
    dupes(cats, "category_slug", "categories")
    slugs = {text(c.get("category_slug")) for c in cats}
    for c in cats:
        slug, parent = text(c.get("category_slug")), text(c.get("parent_slug"))
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
            errors.append(f"categories: slug '{slug}' phải là chữ thường không dấu nối bằng -")
        if not text(c.get("name")):
            errors.append(f"categories: '{slug}' thiếu name")
        if parent and parent not in slugs:
            errors.append(f"categories: '{slug}' có parent_slug '{parent}' không tồn tại")
        try:
            order = int(text(c.get("sort_order")) or 0)
        except ValueError:
            errors.append(f"categories: '{slug}' sort_order không phải số nguyên")
            order = 0
        plan.categories.append(
            {
                "slug": slug,
                "name": text(c.get("name")),
                "parent": parent or None,
                "sort_order": order,
            }
        )
    # roots first so a parent's id is known before its children
    plan.categories.sort(key=lambda c: c["parent"] is not None)

    # existing lessons (E-codes)
    for e in data.get("existing_lessons", []):
        plan.existing_titles[text(e.get("lesson_code"))] = text(e.get("title"))
    existing_by_title = {t: code for code, t in plan.existing_titles.items()}

    # lessons
    lessons = data.get("lessons", [])
    dupes(lessons, "lesson_code", "lessons")
    lesson_codes = set()
    for row in lessons:
        code = text(row.get("lesson_code"))
        lesson_codes.add(code)
        title, body = text(row.get("title")), text(row.get("body"))
        level = text(row.get("level")).upper()
        access = text(row.get("access")).upper()
        status = text(row.get("status")).upper()
        cat = text(row.get("category_slug"))
        if code in plan.existing_titles:
            errors.append(f"lessons: mã '{code}' trùng mã bài đã có")
        if cat not in slugs:
            errors.append(f"lessons: {code} có category_slug '{cat}' không tồn tại")
        if not title or len(title) > MAX_TITLE:
            errors.append(f"lessons: {code} title trống hoặc dài hơn {MAX_TITLE} ký tự")
        if title in existing_by_title:
            errors.append(f"lessons: {code} trùng tiêu đề bài đã có {existing_by_title[title]}")
        if not body:
            errors.append(f"lessons: {code} thiếu body")
        if level not in LEVELS:
            errors.append(f"lessons: {code} level '{level}' không hợp lệ")
        if access not in ACCESS:
            errors.append(f"lessons: {code} access '{access}' không hợp lệ")
        if status not in STATUSES:
            errors.append(f"lessons: {code} status '{status}' không hợp lệ")
        if "**" in body or re.search(r"(?m)^# ", body):
            warnings.append(
                f"lessons: {code} body có **in đậm** hoặc tiêu đề '# ' mà web không hiển thị"
            )
        plan.lessons.append(
            {
                "code": code,
                "id": uid("lesson", code),
                "category": cat,
                "title": title,
                "body": body,
                "level": level,
                "access": access,
                "status": status,
            }
        )
    for title, n in Counter(lesson["title"] for lesson in plan.lessons).items():
        if n > 1:
            errors.append(f"lessons: tiêu đề '{title}' xuất hiện {n} lần")

    def lesson_ref(ref: str, sheet: str, owner: str) -> str | None:
        """Resolve a lesson reference to 'L...' or 'E...'."""
        if ref in lesson_codes or ref in plan.existing_titles:
            return ref
        if ref in existing_by_title:  # whole title of an existing lesson
            return existing_by_title[ref]
        errors.append(f"{sheet}: {owner} trỏ tới bài '{ref}' không tồn tại")
        return None

    # media
    for i, row in enumerate(data.get("media_assets", []), start=2):
        ref = lesson_ref(text(row.get("lesson_code")), "media_assets", f"dòng {i}")
        kind = text(row.get("kind")).upper()
        url = text(row.get("file_name"))
        if kind not in MEDIA_KINDS:
            errors.append(f"media_assets: dòng {i} kind '{kind}' không hợp lệ")
        if not re.match(r"https?://", url):
            errors.append(
                f"media_assets: dòng {i} cần URL đầy đủ, nhận '{url}' (file phải upload qua web)"
            )
        # The site is served over https: an http:// audio would be mixed content.
        if url.startswith("http://"):
            url = "https://" + url[len("http://") :]
            url = url.replace("/proto/http/", "/proto/https/")
        if ref:
            plan.media.append(
                {"lesson": ref, "kind": kind, "url": url, "id": uid("media", f"{ref}:{url}")}
            )
    for (lesson, url), n in Counter((m["lesson"], m["url"]) for m in plan.media).items():
        if n > 1:
            errors.append(f"media_assets: bài {lesson} có URL lặp lại {n} lần: {url}")

    # quizzes
    quizzes = data.get("quizzes", [])
    dupes(quizzes, "quiz_code", "quizzes")
    quiz_codes = set()
    for row in quizzes:
        code = text(row.get("quiz_code"))
        quiz_codes.add(code)
        ref = lesson_ref(text(row.get("lesson_code")), "quizzes", code)
        title = text(row.get("title"))
        if not title or len(title) > MAX_TITLE:
            errors.append(f"quizzes: {code} title trống hoặc dài hơn {MAX_TITLE} ký tự")
        if ref:
            plan.quizzes.append(
                {"code": code, "id": uid("quiz", code), "lesson": ref, "title": title}
            )

    # questions
    questions = data.get("questions", [])
    dupes(questions, "question_code", "questions")
    per_quiz: Counter[str] = Counter()
    for row in questions:
        code, quiz = text(row.get("question_code")), text(row.get("quiz_code"))
        qtype = text(row.get("type")).upper()
        if quiz not in quiz_codes:
            errors.append(f"questions: {code} trỏ tới quiz '{quiz}' không tồn tại")
        if qtype not in QUESTION_TYPES:
            errors.append(f"questions: {code} type '{qtype}' không hợp lệ")
        if not text(row.get("content")):
            errors.append(f"questions: {code} thiếu content")
        per_quiz[quiz] += 1
        plan.questions.append(
            {
                "code": code,
                "id": uid("question", code),
                "quiz": uid("quiz", quiz),
                "content": text(row.get("content")),
                "type": qtype,
            }
        )
    for q in plan.quizzes:
        if per_quiz[q["code"]] == 0:
            errors.append(f"quizzes: {q['code']} chưa có câu hỏi")
        elif not 5 <= per_quiz[q["code"]] <= 10:
            warnings.append(f"quizzes: {q['code']} có {per_quiz[q['code']]} câu (nên 5–10)")

    # options
    question_codes = {q["code"] for q in plan.questions}
    for row in data.get("options", []):
        qcode = text(row.get("question_code"))
        correct = as_bool(row.get("is_correct"))
        if qcode not in question_codes:
            errors.append(f"options: trỏ tới câu hỏi '{qcode}' không tồn tại")
            continue
        if correct is None:
            errors.append(
                f"options: {qcode} is_correct '{row.get('is_correct')}' phải là TRUE/FALSE"
            )
            continue
        if not text(row.get("content")):
            errors.append(f"options: {qcode} có đáp án trống")
        plan.options[qcode].append({"content": text(row.get("content")), "is_correct": correct})
    for q in plan.questions:
        opts = plan.options.get(q["code"], [])
        right = sum(o["is_correct"] for o in opts)
        for n, opt in enumerate(opts):
            opt["id"] = uid("option", f"{q['code']}:{n}")
        if len(opts) < 2:
            errors.append(f"questions: {q['code']} cần ít nhất 2 đáp án, có {len(opts)}")
        if q["type"] == "SINGLE_CHOICE" and right != 1:
            errors.append(
                f"questions: {q['code']} SINGLE_CHOICE phải có đúng 1 đáp án đúng, có {right}"
            )
        if q["type"] == "MULTI_CHOICE" and right < 2:
            errors.append(
                f"questions: {q['code']} MULTI_CHOICE phải có từ 2 đáp án đúng, có {right}"
            )
        if len({o["content"] for o in opts}) < len(opts):
            warnings.append(f"questions: {q['code']} có đáp án trùng nội dung")

    return plan, errors, warnings


# -------------------------------------------------------------------------- import


def pg_dsn(name: str) -> str:
    url = os.environ.get(name)
    if not url:
        sys.exit(f"Thiếu biến môi trường {name}")
    return url.replace("postgresql+asyncpg://", "postgresql://", 1)


async def import_content(conn: Any, plan: Plan) -> dict[str, uuid.UUID]:
    """Write categories, lessons and media; return lesson code -> id."""
    cat_ids: dict[str, uuid.UUID] = {}
    for c in plan.categories:
        parent_id = cat_ids[c["parent"]] if c["parent"] else None
        found = await conn.fetchval("select id from content.categories where slug = $1", c["slug"])
        if found is None:
            found = await conn.fetchval(
                "select id from content.categories where lower(name) = lower($1)"
                " order by slug limit 1",
                c["name"],
            )
        if found is None:
            found = await conn.fetchval(
                "insert into content.categories (id, parent_id, name, slug, sort_order)"
                " values ($1, $2, $3, $4, $5) returning id",
                uid("category", c["slug"]),
                parent_id,
                c["name"],
                c["slug"],
                c["sort_order"],
            )
        else:
            await conn.execute(
                "update content.categories set parent_id = $2, sort_order = $3 where id = $1",
                found,
                parent_id,
                c["sort_order"],
            )
        cat_ids[c["slug"]] = found

    lesson_ids: dict[str, uuid.UUID] = {}
    for code, title in plan.existing_titles.items():
        rows = await conn.fetch("select id from content.lessons where title = $1", title)
        if len(rows) == 1:
            lesson_ids[code] = rows[0]["id"]
        elif rows:
            raise RuntimeError(
                f"Có {len(rows)} bài cùng tiêu đề '{title}' ({code}), không biết chọn bài nào"
            )
    needed = {m["lesson"] for m in plan.media} | {q["lesson"] for q in plan.quizzes}
    missing = sorted(code for code in needed if code.startswith("E") and code not in lesson_ids)
    if missing:
        raise RuntimeError(
            "Không tìm thấy các bài đã có sau trong content DB (so khớp theo tiêu đề): "
            + ", ".join(f"{c} '{plan.existing_titles.get(c, '?')}'" for c in missing)
        )

    for lesson in plan.lessons:
        other = await conn.fetchval(
            "select id from content.lessons where title = $1 and id <> $2",
            lesson["title"],
            lesson["id"],
        )
        if other is not None:
            raise RuntimeError(
                f"Bài {lesson['code']} '{lesson['title']}' đã có trong DB với id khác ({other})"
            )
        await conn.execute(
            "insert into content.lessons (id, category_id, title, body, level, access, status,"
            " created_at, updated_at)"
            " values ($1, $2, $3, $4, $5::content.lesson_level_enum,"
            " $6::content.lesson_access_enum,"
            " $7::content.lesson_status_enum, now(), now())"
            " on conflict (id) do update set category_id = excluded.category_id,"
            " title = excluded.title,"
            " body = excluded.body, level = excluded.level, access = excluded.access,"
            " status = excluded.status, updated_at = now()",
            lesson["id"],
            cat_ids[lesson["category"]],
            lesson["title"],
            lesson["body"],
            lesson["level"],
            lesson["access"],
            lesson["status"],
        )
        lesson_ids[lesson["code"]] = lesson["id"]

    for m in plan.media:
        # s3_key marks the file as external, so deleting the asset in the admin
        # UI never asks Cloudinary to destroy something it does not hold.
        await conn.execute(
            "insert into content.media_assets (id, lesson_id, kind, s3_key, cdn_url, bytes)"
            " values ($1, $2, $3::content.media_kind_enum, $4, $5, 0)"
            " on conflict (id) do update set kind = excluded.kind, cdn_url = excluded.cdn_url",
            m["id"],
            lesson_ids[m["lesson"]],
            m["kind"],
            f"external/{m['url']}",
            m["url"],
        )
    return lesson_ids


async def import_learning(conn: Any, plan: Plan, lesson_ids: dict[str, uuid.UUID]) -> None:
    for q in plan.quizzes:
        await conn.execute(
            "insert into learning.quizzes (id, lesson_id, title, created_at)"
            " values ($1, $2, $3, now())"
            " on conflict (id) do update set lesson_id = excluded.lesson_id,"
            " title = excluded.title",
            q["id"],
            lesson_ids[q["lesson"]],
            q["title"],
        )
    for question in plan.questions:
        await conn.execute(
            "insert into learning.questions (id, quiz_id, content, type) values ($1, $2, $3, $4)"
            " on conflict (id) do update set quiz_id = excluded.quiz_id,"
            " content = excluded.content,"
            " type = excluded.type",
            question["id"],
            question["quiz"],
            question["content"],
            question["type"],
        )
        opts = plan.options[question["code"]]
        # Options removed from the sheet since the last import disappear too.
        await conn.execute(
            "delete from learning.options where question_id = $1 and not (id = any($2::uuid[]))",
            question["id"],
            [o["id"] for o in opts],
        )
        for o in opts:
            await conn.execute(
                "insert into learning.options (id, question_id, content, is_correct)"
                " values ($1, $2, $3, $4)"
                " on conflict (id) do update set content = excluded.content,"
                " is_correct = excluded.is_correct",
                o["id"],
                question["id"],
                o["content"],
                o["is_correct"],
            )


async def run_import(plan: Plan) -> None:
    import asyncpg

    content = await asyncpg.connect(pg_dsn("CONTENT_DATABASE_URL"))
    learning = await asyncpg.connect(pg_dsn("LEARNING_DATABASE_URL"))
    try:
        # Content commits first: learning rows only point at lesson ids. A failure
        # in the second step leaves content imported; running again is safe.
        async with content.transaction():
            lesson_ids = await import_content(content, plan)
        async with learning.transaction():
            await import_learning(learning, plan, lesson_ids)
    finally:
        await content.close()
        await learning.close()


# ---------------------------------------------------------------------------- main


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("dataset", nargs="?", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--xlsx", type=Path, help="đọc trực tiếp file Excel thay cho JSON")
    parser.add_argument(
        "--check", action="store_true", help="chỉ kiểm tra dữ liệu, không ghi database"
    )
    args = parser.parse_args()

    plan, errors, warnings = validate(load(args.xlsx or args.dataset))
    for w in warnings:
        print("CẢNH BÁO", w)
    for e in errors:
        print("LỖI", e)
    print(
        f"{len(plan.categories)} danh mục, {len(plan.lessons)} bài mới, {len(plan.media)} media, "
        f"{len(plan.quizzes)} quiz, {len(plan.questions)} câu hỏi, "
        f"{sum(len(v) for v in plan.options.values())} đáp án; "
        f"{len(errors)} lỗi, {len(warnings)} cảnh báo"
    )
    if errors:
        sys.exit(1)
    if args.check:
        return
    asyncio.run(run_import(plan))
    print("Đã import xong.")


if __name__ == "__main__":
    main()
