"""Validate the tested starter and print notes for its exact version. No publishing."""
import argparse
from hashlib import sha256
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]


def release_notes(root, tag=None):
    version = (root / "themes/qinglan/VERSION").read_text().strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version) or (tag and tag != "v" + version):
        raise ValueError(f"Expected v{version} from themes/qinglan/VERSION, got {tag}")
    archive = root / "dist/qinglan.zip"
    digest = sha256(archive.read_bytes()).hexdigest()
    if archive.with_suffix(".zip.sha256").read_text().split() != [digest, archive.name]:
        raise ValueError("Starter checksum mismatch")
    with ZipFile(archive) as bundle:
        if bundle.read("themes/qinglan/VERSION").decode().strip() != version:
            raise ValueError("Starter version mismatch")
    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    sections = re.split(r"^## ", changelog, flags=re.M)[1:]
    notes = [section.partition("\n")[2].strip() for section in sections
             if section.splitlines()[0].strip() == version]
    if len(notes) != 1 or not notes[0]:
        raise ValueError(f"Expected one non-empty '## {version}' entry in CHANGELOG.md")
    return notes[0]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag")
    args = parser.parse_args()
    try:
        print(release_notes(ROOT, args.tag))
    except (OSError, ValueError) as error:
        parser.error(str(error))
