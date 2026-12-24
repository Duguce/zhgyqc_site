from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts.site.audit_space import candidates
from scripts.site.publication import LIMIT, review, stage


class PublicationChecks(unittest.TestCase):
    def test_local_material_never_publishes(self):
        for name in (".audit/trial.png", ".local-assets/doors.png", ".cache/tools/hugo",
                     "public/index.html", "scripts/xiaoman/artifacts/prototype.js"):
            for staged in (True, False):
                self.assertIsNotNone(review(name, 10, staged), name)

    def test_intentional_new_art_requires_selection(self):
        for name, size in (("content/photos/original.jpg", LIMIT + 1),
                           ("assets/models/lantern.glb", 1000), ("screenshot.png", 1000),
                           ("images/codex-clipboard-example.png", 1000)):
            self.assertIsNotNone(review(name, size, False))
            self.assertIsNone(review(name, size, True))
        self.assertIsNone(review("assets/xiaoman/nest/rangefinder/capture/sensor.js", 3000, False))

    def test_only_reviewed_paths_can_be_published(self):
        with patch("scripts.site.publication.subprocess.run") as run, \
                patch("scripts.site.publication.paths", return_value={"unreviewed.txt"}):
            with self.assertRaisesRegex(SystemExit, "additional paths"):
                stage({"content/[draft] article.md"})
            self.assertIn("--literal-pathspecs", run.call_args.args[0])
            self.assertEqual(run.call_args.kwargs["input"], b"content/[draft] article.md\0")

    def test_preview_skips_tools_archives_and_symlinks(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for sub in ("browsers", "tools", ".local-assets", "screens"):
                path = root / "old" / sub
                path.mkdir(parents=True)
                (path / "day.png").write_bytes(b"test")
            (root / "old" / "alias").symlink_to(root / "old" / "tools", target_is_directory=True)
            self.assertEqual(list(candidates(root, 0)), [(root / "old", 4)])
            self.assertEqual(list(candidates(root, 1)), [])
            self.assertEqual((root / "old/screens/day.png").read_bytes(), b"test")
