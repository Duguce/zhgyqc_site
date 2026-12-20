import json
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

from scripts.template.export_template import initialize, package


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

    def test_custom_site(self):
        name = '李 "Mei" Chen'
        destination = self.root / "custom"
        initialize(self.archive, destination, name=name, base_url="https://example.com/lab",
                   city="New York", country="us")
        config = (destination / "config.toml").read_text()
        self.assertIn('baseURL = "https://example.com/lab/"', config)
        self.assertIn('city = "New York"', config)
        self.assertIn('country = "US"', config)
        self.assertIn('enabled = false', config)
        for path in ("config.toml", "content/_index.md", "data/publications.yaml"):
            text = (destination / path).read_text()
            self.assertIn(json.dumps(name, ensure_ascii=False), text)
            self.assertNotIn("Alex Chen", text)

    def test_city_only_drops_default_country(self):
        destination = self.root / "london"
        initialize(self.archive, destination, city="London")
        self.assertIn('country = ""', (destination / "config.toml").read_text())

    def test_bad_settings_leave_no_partial_project(self):
        destination = self.root / "invalid"
        for options in (dict(base_url="javascript:void(0)"), dict(base_url="https://host/?id=1"),
                        dict(name="A\nB"), dict(city=" "), dict(country="DE"),
                        dict(city="London", country="GBR")):
            with self.subTest(options=options), self.assertRaises(ValueError):
                initialize(self.archive, destination, **options)
            self.assertFalse(destination.exists())

    def test_private_files_and_production_workflows_are_excluded(self):
        with ZipFile(self.archive) as bundle:
            names = set(bundle.namelist())
            self.assertEqual({n for n in names if n.startswith(".github/")},
                             {".github/workflows/pages.yml"})
            self.assertEqual({n for n in names if n.startswith("data/")},
                             {"data/home.yaml", "data/publications.yaml"})
            self.assertFalse(any(n.startswith((".git/", ".env", "static/", "public/",
                                              "layouts/", "content/features/", "content/stats")) for n in names))
            self.assertEqual({n for n in names if n.startswith("assets/")},
                             {"assets/images/alex.png", "assets/images/route.png"})
            self.assertEqual(bundle.read("LICENSE"), bundle.read("themes/qinglan/LICENSE"))
            self.assertIn("themes/qinglan/THIRD_PARTY_NOTICES.md", names)
            self.assertIn("themes/qinglan/static/fonts/README.txt", names)
            for font in ("fontawesome", "sourceserif4", "jetbrainsmono", "notosanssc", "notoserifsc"):
                self.assertIn(f"themes/qinglan/static/fonts/{font}-OFL.txt", names)
            self.assertTrue({"Makefile", "themes/qinglan/VERSION"}.issubset(names))
            self.assertEqual({n for n in names if n.startswith("scripts/")},
                             {"scripts/doctor.py", "scripts/site_checks.py"})
            self.assertFalse(any(n.startswith((".audit/", "tests/", "node_modules/")) for n in names))
            for asset in ("seasons.svg", "desktop.png", "mobile.png"):
                self.assertIn("themes/qinglan/images/" + asset, names)
            for path in names:
                if path not in {"LICENSE", "themes/qinglan/LICENSE", "themes/qinglan/theme.toml"}:
                    self.assertFalse(b"qingchen yu" in bundle.read(path).lower(), path)
            self.assertNotIn(b"repoId", bundle.read("config.toml"))
