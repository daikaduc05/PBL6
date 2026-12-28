#!/usr/bin/env python3
"""Draft original multiple-choice questions about one collected article.

    OPENAI_API_KEY=... python3 Backend/db/exam_pipeline/write_questions.py \\
        articles/voa-123.json --track ielts draft.txt

The draft holds U lines, which have no answer key: solve_exams.py answers them
independently, so the model that wrote a question never vouches for its answer.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

URL = "https://api.openai.com/v1/responses"
STYLE = {
    "toeic": "in the style of TOEIC Part 7: main purpose, detail, inference, vocabulary in context",
    "ielts": "in the style of IELTS Academic Reading multiple choice: main idea, detail, "
    "the writer's purpose, paraphrase, inference",
}
INSTRUCTIONS = (
    "Write {count} original English reading questions about the passage, {style}. "
    "Each has four distinct choices and exactly one that the passage supports; the wrong "
    "ones are plausible but contradicted by or absent from the passage. Do not copy "
    "questions from any published test. Do not use the | character."
)
SCHEMA = {
    "type": "object",
    "properties": {
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "prompt": {"type": "string"},
                    "choices": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["prompt", "choices"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["questions"],
    "additionalProperties": False,
}


def clean(text: str) -> str:
    return " ".join(text.replace("|", "/").split())


def draft(article: dict, questions: list[dict], track: str, level: str) -> list[str]:
    """Lines in the format of ingest_exams.py, with the source credited in the passage."""
    code = f"{track}-{article['url'].rsplit('/', 1)[1].removesuffix('.html')}"
    name = "Luyện đọc " + track.upper()
    minutes = max(5, len(questions) * 2)
    # " / " and " // " are line breaks in the format, so they cannot stay in the text.
    text = [clean(p).replace(" // ", ", ").replace(" / ", ", ") for p in article["paragraphs"]]
    source = f"Source: VOA Learning English (learningenglish.voanews.com), {article['url']}"
    lines = [
        f"@exam|{code}|{track}|{name} · {clean(article['title'])}|{level}|{minutes}",
        "P|" + " // ".join([clean(article["title"]), *text, source]),
    ]
    for question in questions:
        choices = [clean(c) for c in question["choices"]]
        if len(choices) != 4 or len(set(choices)) != 4 or not all(choices):
            continue
        lines.append("|".join(["U", clean(question["prompt"]), *choices]))
    return lines


def ask(article: dict, track: str, count: int, model: str, key: str) -> list[dict]:
    body = {
        "model": model,
        "instructions": INSTRUCTIONS.format(count=count, style=STYLE[track]),
        "input": "\n\n".join([article["title"], *article["paragraphs"]]),
        "store": False,
        "text": {
            "format": {"type": "json_schema", "name": "exam", "strict": True, "schema": SCHEMA}
        },
    }
    request = urllib.request.Request(
        URL,
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        data = json.load(response)
    text = "".join(
        part["text"]
        for item in data["output"]
        if item["type"] == "message"
        for part in item["content"]
        if part["type"] == "output_text"
    )
    return json.loads(text)["questions"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("article", type=Path)
    ap.add_argument("draft", type=Path)
    ap.add_argument("--track", choices=STYLE, required=True)
    ap.add_argument("--level", choices=["EASY", "MEDIUM", "HARD"], default="MEDIUM")
    ap.add_argument("--count", type=int, default=8)
    ap.add_argument("--model", default=os.environ.get("OPENAI_MODEL", "gpt-6-luna"))
    args = ap.parse_args()
    key = os.environ.get("OPENAI_API_KEY") or sys.exit("OPENAI_API_KEY is not set")
    article = json.loads(args.article.read_text())
    try:
        questions = ask(article, args.track, args.count, args.model, key)
    except urllib.error.HTTPError as exc:
        sys.exit(f"OpenAI: HTTP {exc.code} {exc.read().decode(errors='replace')[:300]}")
    lines = draft(article, questions, args.track, args.level)
    args.draft.write_text("\n".join(lines) + "\n")
    print(f"{len(lines) - 2} questions written to {args.draft}; next: solve_exams.py")


if __name__ == "__main__":
    main()
