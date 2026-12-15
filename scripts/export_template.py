"""Package Qinglan from known starter files, without reading the live site's content."""

import argparse
from hashlib import sha256
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
THEME = Path("themes/qinglan")
OUTPUT = ROOT / "dist/qinglan.zip"
STARTER_FILES = (
    ".github/workflows/pages.yml", ".gitignore", "README.md", "config.toml", "vercel.json",
    "content/_index.md", "content/blogs/_index.md", "content/blogs/sketches.md",
    "content/moments/_index.md", "content/moments/the-ridge/index.md",
    "content/moments/the-ridge/images/dawn.png", "content/moments/the-ridge/images/night.png",
    "content/photos/_index.md", "data/home.yaml", "data/publications.yaml",
)
THEME_TYPES = {
    "assets/css": {".css"}, "assets/fonts": {".woff2", ".txt"},
    "assets/js": {".js", ".mjs"}, "data": {".yaml"}, "layouts": {".html", ".xml"},
    "static/fonts": {".txt"}, "static/media": {".svg"},
}


def sources():
    files = {Path(name): ROOT / "starter" / name for name in STARTER_FILES}
    files[Path("LICENSE")] = ROOT / THEME / "LICENSE"
    for name in (".hugo-version", "api/weather.py", "archetypes/default.md",
                 "archetypes/moments/index.md", "archetypes/moments/images/.gitkeep",
                 "archetypes/photo/index.md"):
        files[Path(name)] = ROOT / name
    for name in ("theme.toml", "README.md", "LICENSE", "THIRD_PARTY_NOTICES.md"):
        files[THEME / name] = ROOT / THEME / name
    for directory, suffixes in THEME_TYPES.items():
        for path in (ROOT / THEME / directory).rglob("*"):
            relative = path.relative_to(ROOT)
            if any(part.startswith(".") for part in relative.parts) or ".local." in path.name:
                continue
            if path.suffix in suffixes and path.is_file():
                files[relative] = path
    return files


def package(archive):
    with ZipFile(archive, "w") as output:
        for name, source in sorted(sources().items()):
            if source.resolve() != source:
                raise ValueError(f"Refusing to package a symbolic link: {source}")
            data = source.read_bytes()
            if any(marker in data.lower() for marker in (b"zhgyqc", b"duguce", b"yqc_cv")):
                raise ValueError(f"Personal site reference in {name}")
            # Stable timestamps and permissions across workstations and CI.
            entry = ZipInfo(name.as_posix())
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=ZIP_DEFLATED)


def initialize(archive, destination):
    """Publish a fully unpacked starter without merging into an existing project."""
    destination = destination.expanduser().absolute()
    if destination.is_symlink() or (destination.exists() and
            (not destination.is_dir() or any(destination.iterdir()))):
        raise FileExistsError(f"Choose a new or empty directory: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as stage:
        with ZipFile(archive) as bundle:
            bundle.extractall(stage)
        # On Windows rename cannot replace an empty directory.
        if os.name == "nt" and destination.is_dir():
            destination.rmdir()
        Path(stage).rename(destination)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--init", type=Path, metavar="DIRECTORY")
    parser.add_argument("--hugo", default="hugo")
    args = parser.parse_args()
    OUTPUT.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUTPUT.parent) as temp:
        archive = Path(temp) / OUTPUT.name
        package(archive)
        if args.verify:
            from check_starter import verify
            site = Path(temp) / "site"
            initialize(archive, site)
            verify(site, args.hugo)
        if args.init:
            try:
                initialize(archive, args.init)
            except OSError as exc:
                parser.error(str(exc))
            print(f"Created {args.init}. Run hugo server from that directory.")
            return
        digest = sha256(archive.read_bytes()).hexdigest()
        archive.replace(OUTPUT)
        OUTPUT.with_suffix(".zip.sha256").write_bytes(f"{digest}  {OUTPUT.name}\n".encode("ascii"))
    print(f"Exported {OUTPUT.relative_to(ROOT)} and SHA-256 checksum")


if __name__ == "__main__":
    main()
