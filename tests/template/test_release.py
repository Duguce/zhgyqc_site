import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from scripts.template.release_notes import release_notes


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "themes/qinglan").mkdir(parents=True)
        (self.root / "themes/qinglan/VERSION").write_text("1.0.0\n")
        (self.root / "dist").mkdir()
        archive = self.root / "dist/qinglan.zip"
        with ZipFile(archive, "w") as bundle:
            bundle.writestr("themes/qinglan/VERSION", "1.0.0\n")
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        archive.with_suffix(".zip.sha256").write_text(f"{digest}  qinglan.zip\n")
        (self.root / "CHANGELOG.md").write_text("## Unreleased\nFuture\n## 1.0.0\nFirst\n## 0.9.0\nOld\n")

    def test_only_requested_notes(self):
        self.assertEqual(release_notes(self.root, "v1.0.0"), "First")

    def test_wrong_tag_or_archive(self):
        with self.assertRaisesRegex(ValueError, "Expected v1.0.0"):
            release_notes(self.root, "v2.0.0")
        (self.root / "themes/qinglan/VERSION").write_text("2.0.0")
        with self.assertRaisesRegex(ValueError, "version mismatch"):
            release_notes(self.root, "v2.0.0")

    def test_modified_bytes(self):
        (self.root / "dist/qinglan.zip").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            release_notes(self.root)

    def test_ambiguous_or_missing_notes(self):
        for text in ("## Unreleased\n", "## 1.0.0\n", "## 1.0.0\none\n## 1.0.0\ntwo"):
            (self.root / "CHANGELOG.md").write_text(text)
            with self.assertRaisesRegex(ValueError, "one non-empty"):
                release_notes(self.root)
