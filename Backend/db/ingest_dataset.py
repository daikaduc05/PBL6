#!/usr/bin/env python3
# ruff: noqa: E501 - long lines are SQL statements and Vietnamese lesson text
"""Load Dataset_EnglishSelfStudy.xlsx into the running content and learning DBs.

Usage (from the repo root, with the prod compose stack up):

    python3 Backend/db/ingest_dataset.py Dataset_EnglishSelfStudy.xlsx            # dry run: print counts + SQL to ./ingest_*.sql
    python3 Backend/db/ingest_dataset.py Dataset_EnglishSelfStudy.xlsx --apply    # write to the DBs

Roadmaps from roadmaps.txt are included by default. Use --xlsx-only for the original dataset.
Sheets and their meaning are described on the workbook's Huong_dan sheet.
Lessons coded E001.. are lessons already in the system (sheet Bai_da_co); they
are matched by exact title and only receive new media and quizzes.

Safe to re-run: every row gets a UUID derived from its dataset code (uuid5),
and inserts use ON CONFLICT DO NOTHING, so a second run adds nothing.
Writes go straight to the databases, bypassing the services, so no
`lesson.published` event is emitted (no "new lesson" notification per row).
Each database is written in one transaction; content goes first because
quizzes point at lesson ids.

Standard library only: .xlsx is read as zipped XML.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import uuid
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
# Fixed namespace so the same dataset code always maps to the same UUID.
DATASET_NS = uuid.UUID("6f1d3c2a-2b7e-4d1a-9a54-5e7c0d8b9f10")

PSQL = 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -q -v ON_ERROR_STOP=1'


def uid(*parts: str) -> str:
    return str(uuid.uuid5(DATASET_NS, "/".join(parts)))


def read_xlsx(path: Path) -> dict[str, list[list[str | None]]]:
    z = zipfile.ZipFile(path)
    shared: list[str] = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter(f"{{{NS['m']}}}t")))
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {
        r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    }
    sheets: dict[str, list[list[str | None]]] = {}
    for s in wb.find("m:sheets", NS):  # type: ignore[union-attr]
        target = str(rels[s.get(f"{{{NS['r']}}}id")]).lstrip("/")
        target = target if target.startswith("xl/") else "xl/" + target
        rows = []
        for row in ET.fromstring(z.read(target)).iter(f"{{{NS['m']}}}row"):
            cells: dict[int, str | None] = {}
            for c in row.findall("m:c", NS):
                col = 0
                for ch in re.match(r"[A-Z]+", c.get("r", "A")).group():  # type: ignore[union-attr]
                    col = col * 26 + ord(ch) - 64
                v = c.find("m:v", NS)
                if c.get("t") == "s":
                    val = shared[int(v.text)] if v is not None and v.text else None
                elif c.get("t") == "inlineStr":
                    val = "".join(x.text or "" for x in c.iter(f"{{{NS['m']}}}t"))
                else:
                    val = v.text if v is not None else None
                cells[col - 1] = val
            if cells:
                rows.append([cells.get(i) for i in range(max(cells) + 1)])
        sheets[str(s.get("name"))] = rows
    return sheets


def records(sheets: dict, name: str, width: int) -> list[list[str]]:
    """Data rows of a sheet (header dropped), padded, blank-key rows skipped."""
    out = []
    for r in sheets[name][1:]:
        if r and r[0] and str(r[0]).strip():
            r = [(str(c).strip() if c is not None else "") for c in r] + [""] * width
            out.append(r[:width])
    return out


def q(v: str | None) -> str:
    return "NULL" if v is None or v == "" else "'" + str(v).replace("'", "''") + "'"


def docker_psql(container: str, sql: str | None = None, args: str = "") -> str:
    res = subprocess.run(
        ["docker", "exec", "-i", container, "sh", "-c", f"{PSQL} {args}"],
        input=sql,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        sys.exit(f"{container}: {res.stderr.strip()}")
    return res.stdout


def practice_units():
    directory = Path(__file__).parent
    vocab = dict(
        line.split("|") for line in (directory / "foundation_vocab.txt").read_text().splitlines()
    )
    tracks = {}
    for line in (directory / "roadmaps.txt").read_text().splitlines():
        if line.startswith("@"):
            slug, name, level = line[1:].split("|")
            tracks[slug] = (name, level)
        elif line and not line.startswith("#"):
            number, source, topic, sample, distractors, note, task, q1, a1, q2, a2 = line.split("|")
            (word,) = re.findall(r"\[([^]]+)\]", sample)
            passage = sample.replace(f"[{word}]", word)
            gap = sample.replace(f"[{word}]", "___")
            yield (
                slug,
                name,
                level,
                number,
                source,
                topic,
                passage,
                note,
                task,
                vocab.pop(f"{slug}-{number}"),
                [(q1, a1), (q2, a2), (gap, word + "/" + distractors)],
            )
    if vocab:
        raise ValueError(f"Unused vocabulary: {list(vocab)}")
    for line in (directory / "practice.txt").read_text().splitlines():
        if line.startswith("@"):
            slug = line[1:]
            name, level = tracks[slug]
        elif line:
            number, source, topic, passage, terms, q1, a1, q2, a2, note, task = line.split("|")
            yield (
                slug,
                name,
                level,
                number,
                "L" + source,
                topic,
                passage,
                note,
                task,
                terms,
                [(q1, a1), (q2, a2)],
            )


def add_roadmaps(cats, lessons, quizzes, questions, options):
    sources = {row[0]: row[2] for row in lessons}
    cats.append(["toeic", "TOEIC", "", "5"])
    order = defaultdict(int)
    models = {}
    for line in Path(__file__).with_name("models.txt").read_text().splitlines():
        ref, example, feedback = line.split("|")
        models[ref] = f"\n\n## Trích đoạn tham khảo sau khi luyện\n\n> {example}\n\n{feedback}"
    seen = set()
    for (
        slug,
        name,
        level,
        number,
        source,
        topic,
        passage,
        note,
        task,
        terms,
        items,
    ) in practice_units():
        if slug not in seen:
            seen.add(slug)
            parent = slug.split("-")[0]
            order[parent] += 1
            cats.append([slug, name, parent, str(10 + order[parent])])
        code = f"{slug}-{number}"
        if any(row[0] == code for row in lessons):
            raise ValueError(f"Duplicate lesson code {code}")
        title = f"{name} · Bài {number} · {topic}"
        pairs = [entry.split("=") for entry in terms.split(";")]
        words, meanings = zip(*pairs, strict=True)
        if len(set(words)) != 3 or len(set(meanings)) != 3:
            raise ValueError(code)
        glossary = "\n".join(f"- **{w}** — {m}" for w, m in pairs)
        for i, (prompt, answers) in enumerate(items[:2]):
            items[i] = (f"{passage}\n\n{prompt}", answers)
        if len(items) == 2:
            target = words[int(number) % 3]
            gap = passage.replace(target, "___", 1)
            items.append((gap, "/".join([target] + [w for w in words if w != target])))
        for w, m in pairs:
            if w not in passage:
                raise ValueError(f"{code}: missing {w}")
            items.append(
                (
                    f"{passage}\n\nTrong đoạn trên, “{w}” có nghĩa gì?",
                    "/".join([m] + [other for other in meanings if other != m]),
                )
            )
        listening = topic.startswith(("Listening", "Part 2", "Part 3", "Part 4"))
        method = (
            "Nhờ bạn đọc hoặc dùng giọng đọc tự động. Che lời thoại, nghe lần đầu để lấy ý chính, lần hai để ghi chi tiết."
            if listening
            else "Đọc một lượt, che đoạn mẫu và tóm tắt ý chính bằng một câu tiếng Anh."
        )
        body = f"""## Khởi động · 5 phút

Ôn bài **{sources[source]}**. Ghi lại hai từ hoặc cấu trúc có thể dùng cho chủ đề hôm nay.

## Phân tích mẫu · 10 phút

{method}

> {passage}

## Cụm từ trong ngữ cảnh

{glossary}

Che nghĩa tiếng Việt và giải thích từng cụm bằng lời của bạn. Dùng hai cụm để viết một ví dụ mới.

## Đọc lời giải sau khi tự trả lời

- {items[0][0].splitlines()[-1]} → **{items[0][1].split("/")[0]}**
- {items[1][0].splitlines()[-1]} → **{items[1][1].split("/")[0]}**

{note}

## Thực hành · 10–40 phút

{task}{models.pop(code, "")}

## Tự kiểm tra · 5 phút

Làm sáu câu quiz khi đã đóng bài mẫu. Với mỗi câu sai, ghi lại dấu hiệu giúp chọn đáp án và làm lại vào ngày mai."""
        lessons.append([code, slug, title, body, level, "PUBLIC", "PUBLISHED"])
        quizzes.append([code, code, f"Ôn tập · {title}"])
        for i, (prompt, answers) in enumerate(items):
            key = f"{code}-{i}"
            choices = answers.split("/")
            if len(set(choices)) != 3 or "" in choices:
                raise ValueError(f"{key}: expected three distinct answers")
            questions.append([key, code, prompt, "SINGLE_CHOICE"])
            shift = uuid.UUID(uid("shuffle", key)).int % 3
            for choice in choices[shift:] + choices[:shift]:
                options.append([key, choice, str(choice == choices[0]).upper()])
    if models:
        raise ValueError(f"Unknown lessons for models: {list(models)}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("xlsx", type=Path)
    ap.add_argument("--apply", action="store_true", help="write to the databases")
    ap.add_argument("--content-db", default="pbl6-content-db")
    ap.add_argument("--learning-db", default="pbl6-learning-db")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--xlsx-only", action="store_true", help="skip supplemental roadmaps")
    mode.add_argument(
        "--roadmaps-only", action="store_true", help="load just the roadmaps and parent categories"
    )
    args = ap.parse_args()

    sh = read_xlsx(args.xlsx)
    cats = records(sh, "categories", 4)
    lessons = records(sh, "lessons", 7)
    media = records(sh, "media_assets", 3)
    quizzes = records(sh, "quizzes", 3)
    questions = records(sh, "questions", 4)
    options = records(sh, "options", 3)
    existing = {r[0]: r[1] for r in records(sh, "Bai_da_co", 2)}  # E001 -> title

    if not args.xlsx_only:
        base_count = len(lessons)
        if args.roadmaps_only:
            cats = [row for row in cats if row[0] == "ielts"]
            media, quizzes, questions, options, existing = [], [], [], [], {}
        add_roadmaps(cats, lessons, quizzes, questions, options)
        if args.roadmaps_only:
            lessons = lessons[base_count:]

    errors: list[str] = []

    # Existing lessons are matched by title against the live content DB.
    live = (
        ""
        if not existing
        else docker_psql(args.content_db, "select title, id from content.lessons;", "-t -A -F '\t'")
    )
    live_ids = dict(line.split("\t", 1) for line in live.splitlines() if "\t" in line)
    lesson_ids: dict[str, str] = {}
    for code, title in existing.items():
        if title in live_ids:
            lesson_ids[code] = live_ids[title]
            lesson_ids[title] = live_ids[title]  # quizzes may reference by title
    for r in lessons:
        lesson_ids[r[0]] = uid("lesson", r[0])

    def lesson_ref(ref: str, where: str) -> str | None:
        if ref not in lesson_ids:
            errors.append(f"{where}: unknown lesson '{ref}'")
            return None
        return lesson_ids[ref]

    slugs = {c[0] for c in cats}
    for r in lessons:
        if r[1] not in slugs:
            errors.append(f"lesson {r[0]}: unknown category '{r[1]}'")
        if len(r[2]) > 255:
            errors.append(f"lesson {r[0]}: title over 255 chars")
        if r[4] not in ("EASY", "MEDIUM", "HARD") or r[5] not in ("PUBLIC", "VIP"):
            errors.append(f"lesson {r[0]}: bad level/access {r[4]}/{r[5]}")
        if r[6] not in ("PUBLISHED", "PENDING", "DRAFT", "REJECTED"):
            errors.append(f"lesson {r[0]}: bad status {r[6]}")

    # ---- content DB --------------------------------------------------------
    c_sql = ["begin;"]
    for slug, name, parent, order in cats:
        parent_sql = (
            f"(select id from content.categories where slug = {q(parent)})" if parent else "NULL"
        )
        c_sql.append(
            "insert into content.categories (id, parent_id, name, slug, sort_order) "
            f"values ({q(uid('category', slug))}, {parent_sql}, {q(name)}, {q(slug)}, {int(order or 0)}) "
            "on conflict (slug) do nothing;"
        )
    for code, slug, title, body, level, access, status in lessons:
        c_sql.append(
            "insert into content.lessons (id, category_id, title, body, level, access, status, created_at, updated_at) "
            f"values ({q(lesson_ids[code])}, (select id from content.categories where slug = {q(slug)}), "
            f"{q(title)}, {q(body)}, {q(level)}, {q(access)}, {q(status)}, now(), now()) "
            "on conflict (id) do nothing;"
        )
    for code, kind, url in media:
        lid = lesson_ref(code, f"media {code}")
        if kind not in ("AUDIO", "IMAGE"):
            errors.append(f"media {code}: bad kind {kind}")
        if not lid:
            continue
        # External file: s3_key records where it came from, cdn_url is played as-is.
        key = f"external/{code}/{url.rsplit('/', 1)[-1][:120]}"
        c_sql.append(
            "insert into content.media_assets (id, lesson_id, kind, s3_key, cdn_url, bytes) "
            f"values ({q(uid('media', code, url))}, {q(lid)}, {q(kind)}, {q(key)}, {q(url)}, 0) "
            "on conflict (id) do nothing;"
        )
    c_sql.append("commit;")

    # ---- learning DB -------------------------------------------------------
    opts_by_q: dict[str, list[list[str]]] = defaultdict(list)
    for o in options:
        opts_by_q[o[0]].append(o)
    quiz_codes = {z[0] for z in quizzes}

    l_sql = ["begin;"]
    for code, lref, title in quizzes:
        lid = lesson_ref(lref, f"quiz {code}")
        if lid:
            l_sql.append(
                "insert into learning.quizzes (id, lesson_id, title) "
                f"values ({q(uid('quiz', code))}, {q(lid)}, {q(title)}) on conflict (id) do nothing;"
            )
    for qcode, zcode, content, qtype in questions:
        ops = opts_by_q.get(qcode, [])
        right = sum(o[2] == "TRUE" for o in ops)
        if zcode not in quiz_codes:
            errors.append(f"question {qcode}: unknown quiz {zcode}")
        if (
            len(ops) < 2
            or (qtype == "SINGLE_CHOICE" and right != 1)
            or (qtype == "MULTI_CHOICE" and right < 2)
        ):
            errors.append(f"question {qcode}: {qtype} with {len(ops)} options, {right} correct")
        if qtype not in ("SINGLE_CHOICE", "MULTI_CHOICE"):
            errors.append(f"question {qcode}: bad type {qtype}")
        l_sql.append(
            "insert into learning.questions (id, quiz_id, content, type) "
            f"values ({q(uid('question', qcode))}, {q(uid('quiz', zcode))}, {q(content)}, {q(qtype)}) "
            "on conflict (id) do nothing;"
        )
        for i, (_, text, correct) in enumerate(ops):
            if correct not in ("TRUE", "FALSE"):
                errors.append(f"option {qcode}#{i + 1}: is_correct must be TRUE/FALSE")
            l_sql.append(
                "insert into learning.options (id, question_id, content, is_correct) "
                f"values ({q(uid('option', qcode, str(i)))}, {q(uid('question', qcode))}, {q(text)}, "
                f"{'true' if correct == 'TRUE' else 'false'}) on conflict (id) do nothing;"
            )
    for k in opts_by_q:
        if k not in {x[0] for x in questions}:
            errors.append(f"options for unknown question {k}")
    l_sql.append("commit;")

    print(
        f"dataset: {len(cats)} categories, {len(lessons)} lessons, {len(media)} media, "
        f"{len(quizzes)} quizzes, {len(questions)} questions, {len(options)} options"
    )
    if errors:
        print("\n".join(f"ERROR {e}" for e in errors))
        sys.exit(1)

    if not args.apply:
        Path("ingest_content.sql").write_text("\n".join(c_sql) + "\n")
        Path("ingest_learning.sql").write_text("\n".join(l_sql) + "\n")
        print(
            "dry run OK; SQL written to ingest_content.sql / ingest_learning.sql (add --apply to load)"
        )
        return

    docker_psql(args.content_db, "\n".join(c_sql))
    docker_psql(args.learning_db, "\n".join(l_sql))
    print("applied.")


if __name__ == "__main__":
    main()
