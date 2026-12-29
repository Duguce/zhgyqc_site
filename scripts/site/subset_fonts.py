"""Refresh the local Noto SC variable fonts from the rendered website."""

import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
THEME = ROOT / "themes/qinglan"
FONTS = THEME / "assets/fonts"
# Match the revisions of the original Google Fonts CSS. Keep the entire
# weight axis, kerning, shaping features and hinting when removing glyphs.
SOURCES = {
    "NotoSansSC": "a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da",
    "NotoSerifSC": "050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9",
}
# Latin and its punctuation are served separately, just as in Google Fonts.
SC = re.compile(r"[\u2190\u2192\u2194-\u21ff\u2b50\u3000-\u9fff\uf900-\ufaff\uff01-\uffef]")


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = False
        self.chars = set()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip = True
        if tag == "img":
            self.handle_data(dict(attrs).get("alt") or "")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = False

    def handle_data(self, data):
        if not self.skip:
            self.chars.update(SC.findall(data))


def characters(site):
    common = set()
    for file in [*ROOT.glob("layouts/**/*.html"), *THEME.glob("layouts/**/*.html"),
                 THEME / "assets/js/article/scholar-article.js"]:
        if file.name not in ("city-spots.html", "search.html", "seasons.html"):  # Standalone tools use system fonts.
            common.update(SC.findall(file.read_text(encoding="utf-8")))
    listing, article = set(), set()
    for file in site.rglob("*.html"):
        html = file.read_text(encoding="utf-8")
        if "/css/site.min." not in html and "/css/site-home.min." not in html:
            continue
        text = Text()
        text.feed(html)
        relative = file.relative_to(site)
        if relative.as_posix() == "blogs/index.html":
            listing.update(text.chars)
        elif relative.parts[0] in ("blogs", "categories", "tags"):
            article.update(text.chars)
        else:
            common.update(text.chars)
    # The external-link arrow on Stats should not pull down a CJK text face.
    arrows = {chr(c) for c in range(0x2190, 0x2200)} & (common | listing | article)
    return {
        "arrows": arrows,
        "common": common - arrows,
        "listing": listing - common - arrows,
        "articles": article - listing - common - arrows,
    }


def share_font(source, characters):
    """Hugo's image renderer needs a static TrueType face, never served as a web font."""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont

    # Include common characters for future posts even before refreshing the web subsets.
    common = bytes(b for row in range(0xb0, 0xd8) for col in range(0xa1, 0xff)
                   for b in (row, col)).decode("gb2312", errors="ignore")
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.hinting = False
    options.layout_features = []
    selection = subset.Subsetter(options)
    selection.populate(text=common + characters + "·–—‘’“”…", unicodes=range(32, 127))
    selection.subset(font)
    instantiateVariableFont(font, {"wght": 550}, inplace=True)
    output = ROOT / "assets/share"
    font.save(output / "NotoSerifSC.ttf")
    # Advance widths let templates break mixed English/Chinese lines before rendering.
    widths = {chr(cp): font["hmtx"][glyph][0] for cp, glyph in font.getBestCmap().items()}
    metrics = {"full": "".join(c for c, w in widths.items() if w == 1000),
               "widths": {c: w for c, w in widths.items() if w != 1000}}
    (output / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False) + "\n", encoding="utf-8")


def main():
    # Normal site builds and verification only need the standard library.
    from fontTools import subset
    from fontTools.ttLib import TTFont

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Directory with original NotoSansSC.ttf and NotoSerifSC.ttf")
    parser.add_argument("site", type=Path, nargs="?", default=ROOT / "public")
    args = parser.parse_args()
    groups = characters(args.site)
    if not groups["listing"] or not groups["articles"]:
        raise SystemExit("Run make build first and pass the production output directory.")
    for name, digest in SOURCES.items():
        source = args.sources / (name + ".ttf")
        if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"Unexpected font version: {source}")
        for group, chars in groups.items():
            font = TTFont(source, recalcTimestamp=False)
            options = subset.Options()
            options.layout_features = ["*"]
            selection = subset.Subsetter(options)
            selection.populate(text="".join(sorted(chars)))
            selection.subset(font)
            font.flavor = "woff2"
            target = FONTS / f"{name}-{group}.woff2"
            font.save(target)
            print(target.name, len(font.getBestCmap()), "characters")
    for group in ("common", "listing"):
        ranges = ",".join(f"U+{ord(c):X}" for c in sorted(groups[group]))
        (FONTS / f"{group}.txt").write_text(ranges + "\n", encoding="utf-8")
    # Include characters intentionally handled by the system font (e.g. emoji).
    (FONTS / "characters.txt").write_text("".join(sorted(set.union(*groups.values()))) + "\n", encoding="utf-8")
    share_font(args.sources / "NotoSerifSC.ttf", (FONTS / "characters.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
