"""Build the static talk site from an exported Slides deck.

Usage: python3 tools/build.py <deck-export-dir> <out-dir>

<deck-export-dir> holds project/deck.json, project/deck.css, project/slides/*.html
and blob/<id>.<ext> for every /_blob/<id> the slides reference.
"""
import html
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
HERE = Path(__file__).resolve().parent.parent

deck = json.loads((SRC / "project/deck.json").read_text())
css = (SRC / "project/deck.css").read_text()
blobs = {p.stem: p for p in (SRC / "blob").iterdir()}

if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "assets").mkdir(parents=True)


def asset(blob_id: str) -> str:
    """Copy one asset into the site, making large opaque PNGs WebP, and return its path."""
    src = blobs[blob_id]
    if src.suffix == ".png" and src.stat().st_size > 1_000_000:
        im = Image.open(src)
        if im.mode == "RGB":
            dst = OUT / "assets" / f"{blob_id}.webp"
            if not dst.exists():
                im.save(dst, "WEBP", quality=90, method=6)
            return f"assets/{dst.name}"
    dst = OUT / "assets" / src.name
    if not dst.exists():
        shutil.copyfile(src, dst)
    return f"assets/{dst.name}"


def rewrite(markup: str) -> str:
    return re.sub(r"/_blob/([0-9a-f]{32})", lambda m: asset(m.group(1)), markup)


slides = []
for sid in deck["order"]:
    raw = (SRC / f"project/slides/{sid}.html").read_text().strip()
    if re.match(r"<section[^>]*\shidden[\s>]", raw):
        continue  # the share card: only for link previews
    notes = ""
    m = re.search(r"<aside>(.*?)</aside>", raw, re.S)
    if m:
        notes = m.group(1).strip()
        raw = raw[: m.start()] + raw[m.end():]
    slides.append({"id": sid, "html": rewrite(raw), "notes": notes})

sections = {v["start"]: v["description"] for v in deck.get("sections", {}).values()}
fonts_href = next(iter(deck.get("faces", {}).values()), {}).get("href", "")
title = deck.get("title", "Slides")
description = (
    "Agents write code faster than anyone can read it: a talk by Vinicius Dallacqua "
    "on why the pull request no longer fits and what code review becomes."
)

slide_markup = "\n".join(
    s["html"].replace("<section ", f'<section data-index="{i}" ', 1) for i, s in enumerate(slides)
)
notes_json = json.dumps(
    [{"id": s["id"], "notes": s["notes"], "section": sections.get(s["id"], "")} for s in slides],
    ensure_ascii=False,
).replace("</", "<\\/")

page = (HERE / "src/index.html").read_text()
page = (
    page.replace("{{TITLE}}", html.escape(title))
    .replace("{{DESCRIPTION}}", html.escape(description))
    .replace("{{FONTS}}", html.escape(fonts_href))
    .replace("{{SLIDES}}", slide_markup)
    .replace("{{NOTES}}", notes_json)
)
(OUT / "index.html").write_text(page)
(OUT / "deck.css").write_text(css)
for name in ("player.css", "player.js"):
    shutil.copyfile(HERE / "src" / name, OUT / name)
(OUT / ".nojekyll").write_text("")
shutil.copyfile(HERE / "src/icon.svg", OUT / "icon.svg")
if (HERE / "src/og.png").exists():
    shutil.copyfile(HERE / "src/og.png", OUT / "og.png")
print(f"{len(slides)} slides, {len(list((OUT / 'assets').iterdir()))} assets -> {OUT}")
