from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.site.check_feeds import check_feeds
from scripts.site.site_checks import Document, local_checker


BASE = "https://example.org/project/"
DATE = "Mon, 01 Jan 2024 00:00:00 +0000"


class Feeds(TestCase):
    def write_feed(self, name, links, date=DATE, canonical=None):
        path = self.root / name / "index.xml"
        path.parent.mkdir(parents=True, exist_ok=True)
        items = "".join(f"<item><link>{BASE}{url}</link><guid>{BASE}{url}</guid>"
                        f"<pubDate>{date}</pubDate></item>" for url in links)
        path.write_text(f'<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
                        f'<atom:link href="{BASE}{canonical or name}index.xml" rel="self"/>'
                        f'<lastBuildDate>{DATE}</lastBuildDate>{items}</channel></rss>')

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.documents = {}
        for section, alias in (("blogs/", "cn/"), ("moments/", "en/")):
            path = self.root / section / "a/index.html"
            path.parent.mkdir(parents=True)
            path.write_text('<article class="scholar-article"></article>')
            self.documents[section + "a/index.html"] = Document(path)
            self.write_feed(section, [section + "a/"])
            self.write_feed(alias, [section + "a/"], canonical=section)
        self.write_feed("", ["blogs/a/", "moments/a/"])
        for folder in ("features/", "tags/", "categories/"):
            self.write_feed(folder, [])

    def errors(self):
        errors = set()
        check_feeds(self.root, BASE, self.documents, local_checker(self.root, BASE, errors), errors)
        return "\n".join(errors)

    def test_subpath_and_aliases(self):
        self.assertEqual(self.errors(), "")
        self.write_feed("cn/", [], canonical="blogs/")
        self.assertIn("legacy RSS differs", self.errors())

    def test_undated_tool_and_duplicate_guids(self):
        self.write_feed("", ["blogs/a/", "blogs/a/", "moments/a/", "features/city/"])
        self.write_feed("features/", ["features/city/"], "Mon, 01 Jan 0001 00:00:00 +0000")
        errors = self.errors()
        for text in ("invalid RSS date", "duplicate RSS", "combined Blog and Moments"):
            self.assertIn(text, errors)

    def test_stale_taxonomy_and_malformed_xml(self):
        self.write_feed("tags/", ["tags/test/"], "Sun, 01 Jan 2023 00:00:00 +0000")
        self.write_feed("tags/test/", ["blogs/a/"])
        (self.root / "tags/test/index.html").touch()
        self.assertIn("expected latest entry", self.errors())
        (self.root / "tags/test/index.xml").write_text("<rss>")
        self.assertIn("malformed RSS", self.errors())

    def test_listing_cannot_silently_lose_its_tool(self):
        path = self.root / "features/index.html"
        path.write_text('<a href="/project/features/city/">City</a>')
        self.documents["features/index.html"] = Document(path)
        self.assertIn("missing entry", self.errors())
