import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

from scripts.export_template import initialize, package


class StarterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.root = Path(cls.tmp.name)
        cls.archive = cls.root / "qinglan.zip"
        package(cls.archive)

    def test_reproducible_export(self):
        second = self.root / "second.zip"
        package(second)
        self.assertEqual(self.archive.read_bytes(), second.read_bytes())

    def test_install_in_new_and_empty_folders_only(self):
        for name in ("new site", "empty"):
            destination = self.root / name
            if name == "empty":
                destination.mkdir()
            initialize(self.archive, destination)
            self.assertTrue((destination / "themes/qinglan/theme.toml").is_file())
            self.assertTrue((destination / ".github/workflows/pages.yml").is_file())
            config = destination / "config.toml"
            config.write_text("customized")
            with self.assertRaises(FileExistsError):
                initialize(self.archive, destination)
            self.assertEqual(config.read_text(), "customized")

    def test_private_files_and_production_workflows_are_excluded(self):
        with ZipFile(self.archive) as bundle:
            names = set(bundle.namelist())
            self.assertEqual({n for n in names if n.startswith(".github/")},
                             {".github/workflows/pages.yml"})
            self.assertEqual({n for n in names if n.startswith("data/")},
                             {"data/home.yaml", "data/publications.yaml"})
            self.assertFalse(any(n.startswith((".git/", ".env", "static/", "assets/", "public/",
                                              "layouts/", "content/features/", "content/stats")) for n in names))
            self.assertEqual(bundle.read("LICENSE"), bundle.read("themes/qinglan/LICENSE"))
            self.assertIn("themes/qinglan/THIRD_PARTY_NOTICES.md", names)
            self.assertIn("themes/qinglan/static/fonts/README.txt", names)
            self.assertNotIn(b"Qingchen Yu", bundle.read("content/_index.md"))
            self.assertNotIn(b"repoId", bundle.read("config.toml"))
