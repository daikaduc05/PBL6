#!/usr/bin/env python3
"""Save the articles collected by fetch_voa.py as DRAFT lessons.

    python3 Backend/db/exam_pipeline/load_articles.py            # list only
    python3 Backend/db/exam_pipeline/load_articles.py --apply    # write to the DB

Learners do not see a draft; an editor reviews and publishes it in
/admin/lessons. Safe to re-run: the id derives from the article's URL and a
lesson that already exists, edited or not, is left alone.
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from ingest_dataset import docker_psql, q, uid

CONTAINER = "pbl6-content-db"
# "Words and Their Stories" explains idioms; the other sections are reading texts.
CATEGORIES = {"words": "tu-vung"}
READING = "ielts-reading-2026"


def body(article: dict) -> str:
    story = "\n\n".join(article["paragraphs"])
    return (
        f"{story}\n\n---\n\n"
        f"Nguồn: [VOA Learning English]({article['url']}) (learningenglish.voanews.com). "
        f"{article['credit']} Lấy ngày {article['fetched_at']}. "
        f"[Điều kiện sử dụng]({article['terms']})."
    )


def insert(article: dict, category: str, level: str) -> str:
    """Prints the title of the lesson if it was new."""
    return (
        "insert into content.lessons "
        "(id, category_id, title, body, level, access, status, created_at, updated_at) "
        f"select {q(uid('voa', article['url']))}, id, {q(article['title'])}, {q(body(article))}, "
        f"{q(level)}, 'PUBLIC', 'DRAFT', now(), now() "
        f"from content.categories where slug = {q(category)} "
        "on conflict (id) do nothing returning 'saved: ' || title;"
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="write to the database")
    ap.add_argument("--category", help="slug for every article; default: by section")
    ap.add_argument("--level", choices=["EASY", "MEDIUM", "HARD"], default="MEDIUM")
    ap.add_argument("--articles", type=Path, default=Path(__file__).with_name("articles"))
    args = ap.parse_args()
    articles = [json.loads(p.read_text()) for p in sorted(args.articles.glob("*.json"))]
    for article in articles:
        print(f"{article['title']} ({article['url']})")
    if not args.apply:
        print(f"{len(articles)} articles; add --apply to save them as drafts")
        return
    placed = [(a, args.category or CATEGORIES.get(a["section"], READING)) for a in articles]
    slugs = docker_psql(CONTAINER, "select '=' || slug || '=' from content.categories;")
    for slug in {slug for _, slug in placed}:
        if f"={slug}=" not in slugs:
            sys.exit(f"no category {slug}")
    statements = [insert(a, slug, args.level) for a, slug in placed]
    out = docker_psql(CONTAINER, "\n".join(["begin;", *statements, "commit;"]))
    print("\n".join(line.strip() for line in out.splitlines() if "saved: " in line))
    print("done")


if __name__ == "__main__":
    main()
