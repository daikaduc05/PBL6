#!/usr/bin/env python3
# ruff: noqa: E501 - long lines are SQL statements and Vietnamese lesson text
"""Load the original practice exams in Backend/db/exams into the running DBs.

    python3 Backend/db/ingest_exams.py            # validate only
    python3 Backend/db/ingest_exams.py --apply    # write to the DBs

Every exam is written for this project; do not paste questions from other
sites or published tests here. Format, one item per line:

    @exam|code|toeic or ielts|title|EASY/MEDIUM/HARD|minutes
    P|passage for the questions below ( / = new line,  // = new paragraph)
    Q|prompt|right answer|wrong|wrong|wrong|note
    T|statement|TRUE, FALSE or NOT GIVEN|note
    # Part heading (clears the passage)

Safe to re-run: ids derive from the exam code and existing rows are kept.
"""

import argparse
import uuid
from pathlib import Path

from ingest_dataset import docker_psql, q, uid

TFNG = ["TRUE", "FALSE", "NOT GIVEN"]
CATEGORIES = {
    "toeic": ("de-thi-toeic", "Đề thi thử TOEIC"),
    "ielts": ("de-thi-ielts", "Đề thi thử IELTS"),
}


def load(path: Path) -> dict:
    exam, passage = {}, ""
    for n, line in enumerate(path.read_text().splitlines(), 1):
        kind, *f = line.split("|")
        where = f"{path.name}:{n}"
        if kind == "@exam":
            code, track, title, level, minutes = f
            if track not in CATEGORIES or level not in ("EASY", "MEDIUM", "HARD"):
                raise ValueError(where)
            exam = dict(
                code=code, track=track, title=title, level=level, minutes=int(minutes), items=[]
            )
        elif line.startswith("#"):
            passage = ""
        elif kind == "P":
            (text,) = f
            passage = text.replace(" // ", "\n").replace(" / ", "\n")
        elif kind == "T":
            prompt, right, note = f
            if right not in TFNG:
                raise ValueError(where)
            add(exam, passage, f"True, False or Not Given? {prompt}", right, list(TFNG), note)
        elif kind == "Q":
            prompt, right, *wrong, note = f
            choices = [right, *wrong]
            if len(choices) != 4 or len(set(choices)) != 4 or not all(choices) or not note:
                raise ValueError(where)
            shift = uuid.UUID(uid("shuffle", exam["code"], str(len(exam["items"])))).int % 4
            add(exam, passage, prompt, right, choices[shift:] + choices[:shift], note)
        elif line:
            raise ValueError(where)
    return exam


def add(exam, passage, prompt, right, choices, note):
    content = f"{passage}\n\n{prompt}" if passage else prompt
    exam["items"].append(dict(content=content, right=right, choices=choices, note=note))


def body(exam) -> str:
    notes = "\n".join(f"{i}. {x['note']}" for i, x in enumerate(exam["items"], 1))
    return f"""## Cách làm bài

- Số câu: **{len(exam["items"])}**
- Thời gian gợi ý: **{exam["minutes"]} phút**

Bấm vào quiz để bắt đầu. Làm liền một mạch, không tra từ điển, rồi mới xem gợi ý bên dưới.

Đây là đề do English Self-Study tự biên soạn theo dạng câu hỏi của kỳ thi. Điểm số không quy đổi sang điểm thi thật.

## Gợi ý lời giải · đọc sau khi nộp bài

{notes}"""


def build(exams) -> tuple[str, str]:
    c, learn = ["begin;"], ["begin;"]
    for track in dict.fromkeys(e["track"] for e in exams):
        slug, name = CATEGORIES[track]
        c.append(
            "insert into content.categories (id, parent_id, name, slug, sort_order) "
            f"values ({q(uid('category', slug))}, (select id from content.categories where slug = {q(track)}), "
            f"{q(name)}, {q(slug)}, 20) on conflict (slug) do nothing;"
        )
    for e in exams:
        code = e["code"]
        c.append(
            "insert into content.lessons (id, category_id, title, body, level, access, status, created_at, updated_at) "
            f"values ({q(uid('lesson', code))}, (select id from content.categories where slug = {q(CATEGORIES[e['track']][0])}), "
            f"{q(e['title'])}, {q(body(e))}, {q(e['level'])}, 'PUBLIC', 'PUBLISHED', now(), now()) on conflict (id) do nothing;"
        )
        learn.append(
            "insert into learning.quizzes (id, lesson_id, title) "
            f"values ({q(uid('quiz', code))}, {q(uid('lesson', code))}, {q(e['title'])}) on conflict (id) do nothing;"
        )
        for i, x in enumerate(e["items"]):
            qid = uid("question", code, str(i))
            learn.append(
                "insert into learning.questions (id, quiz_id, content, type) "
                f"values ({q(qid)}, {q(uid('quiz', code))}, {q(x['content'])}, 'SINGLE_CHOICE') on conflict (id) do nothing;"
            )
            for j, choice in enumerate(x["choices"]):
                learn.append(
                    "insert into learning.options (id, question_id, content, is_correct) "
                    f"values ({q(uid('option', code, str(i), str(j)))}, {q(qid)}, {q(choice)}, "
                    f"{str(choice == x['right']).lower()}) on conflict (id) do nothing;"
                )
    return "\n".join([*c, "commit;"]), "\n".join([*learn, "commit;"])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="write to the databases")
    args = ap.parse_args()
    exams = [load(p) for p in sorted(Path(__file__).with_name("exams").glob("*.txt"))]
    if len({e["code"] for e in exams}) != len(exams):
        raise ValueError("duplicate exam code")
    for e in exams:
        print(f"{e['code']}: {len(e['items'])} questions")
    content_sql, learning_sql = build(exams)
    if args.apply:
        docker_psql("pbl6-content-db", content_sql)
        docker_psql("pbl6-learning-db", learning_sql)
        print("applied.")
    else:
        print("valid; add --apply to load")


if __name__ == "__main__":
    main()
