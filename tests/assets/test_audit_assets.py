import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts.site.audit_assets import generated, inspect_media, PHOTO_LIMIT


class AssetAuditTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def put(self, name, content=b"image"):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return path

    def test_manifest_requires_real_unique_outputs(self):
        entry = "scripts/xiaoman/build/companion.mjs"
        self.put(entry)
        self.put("assets/empty.js", b"")
        self.put("scripts/xiaoman/assets.json", json.dumps({
            "build": "make build-xiaoman",
            "generators": [{"entry": entry, "sources": ["scripts/xiaoman"],
                            "consumers": ["missing.html"],
                            "outputs": ["assets/empty.js", "missing.glb", "missing.glb"]}]
        }).encode())
        errors = []
        generated(self.root, errors)
        self.assertEqual(len(errors), 5)
        self.assertTrue(any("Multiple generators" in error for error in errors))

    def test_photo_diagnostics_only_compare_contents_and_ignore_workspaces(self):
        self.put("content/photos/a/01.jpg")
        self.put("content/photos/b/01.jpg", b"other")
        self.put("content/moments/post/copy.png")
        self.put(".audit/photo.jpg")
        with self.put("content/photos/large.JPG").open("wb") as photo:
            photo.truncate(PHOTO_LIMIT + 1)
        notes = inspect_media(self.root, set())
        self.assertEqual(len(notes), 2)
        self.assertIn("large.JPG", notes[0])
        self.assertIn("copy.png", notes[1])
        self.assertIn("a/01.jpg", notes[1])

    def test_atlas_key_and_full_path_are_both_references(self):
        self.put("layouts/partials/xiaoman/cascade.html", b'"gorge" "foo/roof.png"')
        for file in ("gorge.webp", "roof.png", "orphan.png"):
            self.put("assets/xiaoman/" + file, file.encode())
        notes = inspect_media(self.root, set())
        self.assertEqual(notes, ["No static Hugo reference found: assets/xiaoman/orphan.png"])

    def test_room_registry_rejects_lossy_normals_and_out_of_order_modules(self):
        from scripts.site.audit_assets import check_room
        self.put("assets/wood.webp")
        self.put("assets/inspect.js")
        entries = [
            dict(key="wood", source="wood.webp", kind="linear", phase="scene",
                 relief=True, process="webp q80"),
            dict(key="inspect", source="inspect.js", kind="module", phase="entry")
        ]
        errors = []
        check_room(self.root, entries + entries[:1], {"assets/wood.webp"}, errors)
        for problem in ("Relief", "Module before", "Duplicate"):
            self.assertTrue(any(problem in error for error in errors), errors)
