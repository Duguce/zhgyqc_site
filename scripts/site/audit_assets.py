"""Check source assets without building models or requiring a GPU."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
IMAGES = {".jpg", ".jpeg", ".webp", ".png", ".avif", ".gif"}
PHOTO_LIMIT = 8 * 1024 * 1024


def generated(root, errors):
    manifest = json.loads((root / "scripts/xiaoman/assets.json").read_text())
    outputs = set()
    for group in manifest["generators"]:
        for name in [group["entry"], *group["sources"], *group["consumers"]]:
            if not (root / name).exists():
                errors.append(f"Missing asset dependency: {name}")
        for name in group["outputs"]:
            if name in outputs:
                errors.append(f"Multiple generators for {name}")
            outputs.add(name)
            file = root / name
            if not file.is_file() or not file.stat().st_size:
                errors.append(f"Missing or empty {name}. Run {manifest['build']}.")
    if "room" in manifest:
        check_room(root, manifest["room"], outputs, errors)
    return outputs


def check_room(root, room, outputs, errors):
    keys, targets = set(), set()
    requires = {"controls": {"lab", "capture"}, "inspect": {"controls"}}
    for item in room:
        key, source, kind = item["key"], item["source"], item["kind"]
        target = item.get("target", source)
        if key in keys or target in targets:
            errors.append(f"Duplicate room key or target: {key} -> {target}")
        if requires.get(key, set()) - keys:
            errors.append(f"Module before its dependencies: {key}")
        if not (root / "assets" / source).is_file():
            errors.append(f"Missing room source: {source}")
        if kind in {"model", "bundle"} or item.get("relief"):
            if "assets/" + source not in outputs:
                errors.append(f"Undeclared generated asset: {source}")
        if kind not in {"model", "color", "linear", "module", "bundle"} or (
                item["phase"] not in {"scene", "entry", "interaction"} or
                (item["phase"] == "scene") != (kind in {"model", "color", "linear"})):
            errors.append(f"Invalid loader type or phase: {key}")
        if item.get("relief") and (kind != "linear" or item.get("process")):
            errors.append(f"Relief must preserve linear bytes: {key}")
        keys.add(key)
        targets.add(target)



def inspect_media(root, outputs):
    # Most images differ in size. Only hash possible duplicates, in chunks.
    by_size = defaultdict(list)
    notes = []
    for base in ("content", "assets", "static", "themes/qinglan/assets"):
        for file in sorted((root / base).rglob("*")):
            if file.suffix.lower() not in IMAGES or not file.is_file():
                continue
            name = file.relative_to(root).as_posix()
            size = file.stat().st_size
            if name.startswith(("content/photos/", "content/moments/")) and size > PHOTO_LIMIT:
                notes.append(f"Large photo ({size / 2**20:.1f} MiB): {name}")
            by_size[size].append(name)
    for candidates in by_size.values():
        if len(candidates) < 2:
            continue
        first = {}
        for name in candidates:
            digest = sha256()
            with (root / name).open("rb") as source:
                for chunk in iter(lambda: source.read(1024 * 1024), b""):
                    digest.update(chunk)
            original = first.setdefault(digest.digest(), name)
            if original != name:
                notes.append(f"Identical images: {original} and {name}")

    # Hugo expands some texture paths from quoted atlas keys. Flag candidates
    # for review only. A dynamic reference is not proof that a file is unused.
    templates = "\n".join(p.read_text() for p in (root / "layouts/partials/xiaoman").glob("*.html"))
    manifest = root / "scripts/xiaoman/assets.json"
    if manifest.is_file():
        templates += "\n".join(row["source"] for row in json.loads(manifest.read_text()).get("room", []))
    for base in ("assets/models/xiaoman", "assets/xiaoman"):
        for file in sorted((root / base).rglob("*")):
            suffix = file.suffix.lower()
            if not file.is_file() or suffix not in IMAGES | {".glb", ".gltf", ".svg", ".js"}:
                continue
            name = file.relative_to(root).as_posix()
            model = base == "assets/models/xiaoman" or suffix in {".glb", ".gltf"}
            if model and name not in outputs:
                notes.append(f"Undeclared model asset: {name}")
            if (model or suffix != ".js") and file.name not in templates and f'"{file.stem}"' not in templates:
                notes.append(f"No static Hugo reference found: {name}")
    return notes


def main():
    errors = []
    outputs = generated(ROOT, errors)
    notes = inspect_media(ROOT, outputs)
    for note in notes:
        print("Review:", note)
    for error in errors:
        print(error, file=sys.stderr)
    print(f"Checked {len(outputs)} generated assets. {len(notes)} advisory findings.")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
