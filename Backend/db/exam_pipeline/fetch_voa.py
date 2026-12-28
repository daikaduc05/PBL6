#!/usr/bin/env python3
"""Collect reading passages that SOURCES.md allows from VOA Learning English.

    python3 Backend/db/exam_pipeline/fetch_voa.py --limit 10

Writes one JSON file per accepted article to articles/, with its URL, licence
and fetch date, and prints why each other article was refused. Text only.
"""

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path

SITE = "https://learningenglish.voanews.com"
AGENT = "exam-source-fetcher/0.1"
LICENCE = "Public domain, credit learningenglish.voanews.com"
TERMS = f"{SITE}/p/6861.html"
SECTIONS = {
    "as-it-is": "/z/3521",
    "words": "/z/987",
    "education": "/z/7468",
    "arts": "/z/986",
    "science": "/z/1579",
    "health": "/z/955",
}
DELAY = 2.0
WORDS = (200, 900)

# Any mention refuses the article: a quote from an agency report is enough to
# make the origin of the text unclear.
OUTSIDE = re.compile(
    r"\b(AP|AFP|Reuters|Associated Press|Agence France|French (News|Press) Agency|Bloomberg|"
    r"CNN|BBC|New York Times|Washington Post|Wall Street Journal|The Conversation|"
    r"Kaiser Health News|KFF Health News)\b"
)
# "Andrew Smith wrote this story." or "... wrote this story for VOA Learning English."
CREDIT = re.compile(
    r"\b(wrote|reported|written|adapted)\b.*\b(story|report|lesson|article|it|this)\b"
)
FOR = re.compile(r"\bfor (?!(the )?(VOA|Voice of America|Learning English)\b)")
# What the presenter says around the story, which makes no sense in a lesson.
HOST = re.compile(
    r"^(And )?I.m [A-Z][\w. ]+\.$|^(And now|Now),? .*Words and Their Stories|"
    r"^And (that.s|now).*Words and Their Stories|^Until next time|^Don.t forget to tune in"
)


class Article(HTMLParser):
    """Paragraphs of the story in div.wsw, without media embeds or the word list."""

    def __init__(self) -> None:
        super().__init__()
        self.title, self.paragraphs = "", []
        self._div, self._body, self._embed = 0, None, None
        self._text, self._in, self._done = [], None, False

    def handle_starttag(self, tag, attrs):
        classes = (dict(attrs).get("class") or "").split()
        if tag == "div":
            self._div += 1
            if "wsw" in classes and self._body is None:
                self._body = self._div
            elif "wsw__embed" in classes and self._embed is None:
                self._embed = self._div
        elif tag == "h1" or (tag == "p" and self._body and not self._embed):
            self._in, self._text = tag, []
        elif tag == "br":
            self._text.append(" ")

    def handle_endtag(self, tag):
        if tag == "div":
            if self._div == self._embed:
                self._embed = None
            if self._div == self._body:
                self._body, self._done = -1, True
            self._div -= 1
        elif tag == self._in:
            text = " ".join("".join(self._text).split())
            if tag == "h1":
                self.title = self.title or text
            elif text.startswith("___"):
                self._done = True
            elif text and not self._done:
                self.paragraphs.append(text)
            self._in = None

    def handle_data(self, data):
        if self._in:
            self._text.append(data)


def parse(page: str) -> tuple[str, list[str], str]:
    """(title, story paragraphs, credit line)"""
    article = Article()
    article.feed(page)
    paragraphs = article.paragraphs
    # The credit is at the end; earlier matches are ordinary sentences.
    tail = range(max(0, len(paragraphs) - 4), len(paragraphs))
    at = next((i for i in tail if CREDIT.search(paragraphs[i]) and len(paragraphs[i]) < 200), None)
    credit = paragraphs[at] if at is not None else ""
    story = paragraphs[:at] if credit else paragraphs
    return article.title, [p for p in story if not HOST.search(p)], credit


def refusal(title: str, story: list[str], credit: str) -> str | None:
    """Why SOURCES.md does not allow this article, or None."""
    text = "\n".join([title, *story, credit])
    if found := OUTSIDE.search(text):
        return f"mentions {found[0]}"
    if not credit:
        return "no line saying who wrote it"
    if re.search(r"\badapted\b", credit, re.I):
        return "adapted from another text"
    if FOR.search(credit):
        return "written for someone else"
    words = sum(len(p.split()) for p in story)
    if not WORDS[0] <= words <= WORDS[1]:
        return f"{words} words"
    return None


def get(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", errors="replace")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--section", choices=SECTIONS, action="append", help="default: all")
    ap.add_argument("--limit", type=int, default=10, help="stop after this many accepted")
    ap.add_argument("--out", type=Path, default=Path(__file__).with_name("articles"))
    args = ap.parse_args()

    robots = urllib.robotparser.RobotFileParser()
    robots.parse(get(f"{SITE}/robots.txt").splitlines())

    def polite(path: str) -> str:
        if not robots.can_fetch(AGENT, SITE + path):
            raise PermissionError(f"robots.txt disallows {path}")
        time.sleep(DELAY)
        return get(SITE + path)

    args.out.mkdir(exist_ok=True)
    accepted, seen = 0, set()
    for section in args.section or SECTIONS:
        listing = polite(SECTIONS[section])
        for path in dict.fromkeys(re.findall(r'href="(/a/[^"?#]+\.html)"', listing)):
            if accepted >= args.limit:
                break
            target = args.out / f"voa-{path.rsplit('/', 1)[1].removesuffix('.html')}.json"
            if path in seen or target.exists():
                continue
            seen.add(path)
            try:
                title, story, credit = parse(polite(path))
            except (urllib.error.URLError, TimeoutError, PermissionError) as exc:
                print(f"skip  {path}: {exc}", file=sys.stderr)
                continue
            if reason := refusal(title, story, credit):
                print(f"no    {title or path}: {reason}", flush=True)
                continue
            record = {
                "title": title,
                "url": SITE + path,
                "section": section,
                "licence": LICENCE,
                "terms": TERMS,
                "credit": credit,
                "fetched_at": datetime.now(UTC).date().isoformat(),
                "paragraphs": story,
            }
            target.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n")
            accepted += 1
            print(f"OK    {title} -> {target.name}", flush=True)
    print(f"{accepted} accepted")


if __name__ == "__main__":
    main()
