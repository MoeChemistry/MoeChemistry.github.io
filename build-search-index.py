#!/usr/bin/env python3
"""Regenerate search-index.json from the site's pages.

Run this after adding, renaming or removing a page, or after editing any
"Things to Know" list:

    python3 build-search-index.py

It reads every .html file in this folder and writes search-index.json, which
the search box on the home page loads the first time someone types in it.
Nothing else needs changing.
"""
import html
import json
import pathlib
import re

HERE = pathlib.Path(__file__).parent

# Pages that are machinery rather than something a student would search for.
SKIP = {"404.html"}

# Friendly section names for pages whose titles don't say enough on their own.
SECTION = {
    "chemblock": "Get help",
    "peer-iodic-prep": "Get help",
    "tutor": "Get help",
    "moetube": "Videos",
    "math": "Math Skills",
    "lab": "Labs",
    "drill": "Drills",
    "review": "Test Reviews",
    "things-to-know": "Things to Know",
    "study-zone": "Study Zone",
    "crossword": "Puzzles",
    "sudoku": "Puzzles",
    "winner-board": "Puzzles",
    "molar-mass": "Tools",
    "my-progress": "Tools",
    "real-world-chemistry": "Real-World Chemistry",
    "index": "Home",
}


def strip_tags(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def section_for(stem: str) -> str:
    for prefix, name in SECTION.items():
        if stem == prefix or stem.startswith(prefix + "-"):
            return name
    return "Chemistry Help"


def chapter_for(stem: str) -> str:
    m = re.search(r"ch(\d+)(?:-(\d+))?", stem)
    if not m:
        return ""
    return "Chapter " + (f"{m.group(1)}–{m.group(2)}" if m.group(2) else m.group(1))


def main() -> None:
    entries = []
    for path in sorted(HERE.glob("*.html")):
        if path.name in SKIP or path.stat().st_size < 2048:
            continue
        src = path.read_text(encoding="utf-8")
        stem = path.stem

        title = re.search(r"<title>(.*?)</title>", src, re.S)
        title = strip_tags(title.group(1)).replace(" · MoeChemistry", "") if title else stem
        section = section_for(stem)
        chapter = chapter_for(stem)

        # The page itself.
        entries.append({"t": title, "p": path.name, "s": section, "c": chapter})

        # Every "Things to Know" statement becomes its own searchable topic,
        # because that wording is what a stuck student actually types.
        for raw in re.findall(r'<span class="tx">([\s\S]*?)</span>', src):
            text = strip_tags(raw)
            if len(text) > 12:
                entries.append({"t": text, "p": path.name, "s": section, "c": chapter})

    # Drop exact duplicates, keeping first occurrence.
    seen, unique = set(), []
    for e in entries:
        key = (e["t"], e["p"])
        if key not in seen:
            seen.add(key)
            unique.append(e)

    out = HERE / "search-index.json"
    out.write_text(json.dumps(unique, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out.name}: {len(unique)} entries, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
