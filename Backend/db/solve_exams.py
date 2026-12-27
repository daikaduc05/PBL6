#!/usr/bin/env python3
"""Let an AI model answer exam questions that have no answer key.

    OPENAI_API_KEY=... python3 Backend/db/solve_exams.py draft.txt solved.txt

For exams the project wrote itself or has permission to use. The draft has the
format described in ingest_exams.py, plus one more kind of line:

    U|prompt|choice|choice|choice|choice

Every U line is answered several times independently. When all runs agree it
becomes a Q line (answer first, with a Vietnamese note). Otherwise it stays a U
line, which ingest_exams.py refuses, until a person decides. An answer the
model agrees on can still be wrong: read the notes before loading the exam.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

URL = "https://api.openai.com/v1/responses"
INSTRUCTIONS = (
    "Answer this English exam question using only the passage, if there is one. "
    "Return the index of the single best choice (starting at 0) and one or two "
    "sentences in Vietnamese explaining why it is right."
)


def ask(prompt: str, passage: str, choices: list[str], model: str, key: str) -> tuple[int, str]:
    """(index of the chosen answer, explanation)"""
    body = {
        "model": model,
        "instructions": INSTRUCTIONS,
        "input": json.dumps(
            {"passage": passage, "question": prompt, "choices": choices}, ensure_ascii=False
        ),
        "store": False,
        "text": {
            "format": {
                "type": "json_schema",
                "name": "answer",
                "strict": True,
                "schema": {
                    "type": "object",
                    "properties": {
                        "note": {"type": "string"},
                        "index": {"type": "integer", "enum": list(range(len(choices)))},
                    },
                    "required": ["note", "index"],
                    "additionalProperties": False,
                },
            }
        },
    }
    request = urllib.request.Request(
        URL,
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        data = json.load(response)
    text = "".join(
        part["text"]
        for item in data["output"]
        if item["type"] == "message"
        for part in item["content"]
        if part["type"] == "output_text"
    )
    answer = json.loads(text)
    return answer["index"], answer["note"]


def solve(lines: list[str], answer, runs: int) -> tuple[list[str], list[int]]:
    """The lines with U turned into Q where every run agreed, and the numbers
    of the lines that still need a person. `answer(prompt, passage, choices)`."""
    out, unsure, passage = [], [], ""
    for n, line in enumerate(lines, 1):
        kind, *fields = line.split("|")
        if line.startswith("#"):
            passage = ""
        elif kind == "P":
            passage = fields[0].replace(" // ", "\n").replace(" / ", "\n")
        elif kind == "U":
            prompt, *choices = fields
            if len(choices) != 4 or len(set(choices)) != 4 or not all(choices):
                raise ValueError(f"line {n}: expected four distinct choices")
            # A different order each run, so a habit of picking one position
            # does not look like agreement.
            picks, note = set(), ""
            for run in range(runs):
                shift = run % 4
                order = choices[shift:] + choices[:shift]
                index, note = answer(prompt, passage, order)
                picks.add(order[index])
            if len(picks) == 1:
                (right,) = picks
                wrong = [c for c in choices if c != right]
                note = " ".join(note.replace("|", "/").split())
                line = "|".join(["Q", prompt, right, *wrong, note])
            else:
                unsure.append(n)
        out.append(line)
    return out, unsure


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("draft", type=Path)
    ap.add_argument("solved", type=Path)
    ap.add_argument("--runs", type=int, default=3, choices=range(2, 6))
    ap.add_argument("--model", default=os.environ.get("OPENAI_MODEL", "gpt-6-luna"))
    args = ap.parse_args()
    key = os.environ.get("OPENAI_API_KEY") or sys.exit("OPENAI_API_KEY is not set")
    try:
        lines, unsure = solve(
            args.draft.read_text().splitlines(),
            lambda prompt, passage, choices: ask(prompt, passage, choices, args.model, key),
            args.runs,
        )
    except urllib.error.HTTPError as exc:
        sys.exit(f"OpenAI: HTTP {exc.code} {exc.read().decode(errors='replace')[:300]}")
    args.solved.write_text("\n".join(lines) + "\n")
    for n in unsure:
        print(f"line {n}: the runs disagree, needs a person")
    print(f"written to {args.solved}")


if __name__ == "__main__":
    main()
