"""Package Qinglan from known starter files, without reading the live site's content."""

import argparse
from hashlib import sha256
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]
THEME = Path("themes/qinglan")
OUTPUT = ROOT / "dist/qinglan.zip"
STARTER_FILES = (
    ".github/workflows/pages.yml", ".gitignore", "Makefile", "README.md", "config.toml", "vercel.json",
    "assets/images/alex.png", "assets/images/route.png", "content/blogs/landmarks.md",
    "content/photos/dusk/index.md", "content/photos/dusk/dusk.png",
    "content/_index.md", "content/blogs/_index.md", "content/blogs/sketches.md",
    "content/moments/_index.md", "content/moments/the-ridge/index.md",
    "content/moments/the-ridge/images/dawn.png", "content/moments/the-ridge/images/night.png",
    "content/photos/_index.md", "data/home.yaml", "data/publications.yaml",
)
THEME_TYPES = {
    "assets/css": {".css"}, "assets/fonts": {".woff2", ".txt"},
    "assets/js": {".js", ".mjs"}, "data": {".yaml"}, "layouts": {".html", ".xml"},
    "assets/mathjax": {".js", ".woff", ".txt"},
    "static/fonts": {".txt"}, "static/media": {".svg"},
}


def sources():
    files = {Path(name): ROOT / "starter" / name for name in STARTER_FILES}
    files[Path("LICENSE")] = ROOT / THEME / "LICENSE"
    # Keep the standalone project's paths independent of our maintenance tools.
    for name in ("doctor.py", "site_checks.py"):
        files[Path("scripts") / name] = ROOT / "scripts/site" / name
    for name in (".hugo-version", "api/weather.py", "archetypes/default.md",
                 "archetypes/moments/index.md", "archetypes/moments/images/.gitkeep",
                 "archetypes/photo/index.md"):
        files[Path(name)] = ROOT / name
    for name in ("theme.toml", "VERSION", "README.md", "LICENSE", "THIRD_PARTY_NOTICES.md",
                 "images/seasons.svg", "images/desktop.png", "images/mobile.png"):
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
            if name not in (Path("LICENSE"), THEME / "LICENSE", THEME / "theme.toml") and b"qingchen yu" in data.lower():
                raise ValueError(f"Personal name outside the theme credits in {name}")
            # Stable timestamps and permissions across workstations and CI.
            entry = ZipInfo(name.as_posix())
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=ZIP_DEFLATED)


def personalize(site, name="", base_url="", city="", country=""):
    """Only edit the temporary copy. JSON strings work in both TOML and YAML."""
    def replace(path, key, value):
        path = site / path
        text = path.read_text(encoding="utf-8")
        line = re.compile(rf"^([ ]*{re.escape(key)} )[^\n]*$", re.MULTILINE)
        quoted = json.dumps(value, ensure_ascii=False)
        text, count = line.subn(lambda m: m[1] + quoted, text)
        if count != 1:
            raise ValueError(f"Expected one {key} setting in {path.name}")
        path.write_text(text, encoding="utf-8")

    for key, value in (("NAME", name), ("CITY", city), ("COUNTRY", country), ("BASE_URL", base_url)):
        if value and (not value.strip() or not value.isprintable()):
            raise ValueError(f"{key} must be a non-empty single line")
    if name:
        replace("config.toml", "title =", name.strip())
        replace("content/_index.md", "title:", name.strip())
        replace("data/publications.yaml", "name:", name.strip())
    if base_url:
        url = urlsplit(base_url)
        if (url.scheme not in ("https", "http") or not url.hostname or url.username is not None
                or any(c.isspace() or c in "?#\\" for c in base_url) or url.port == 0):
            raise ValueError("BASE_URL must be a full HTTP(S) URL without credentials, query or fragment")
        replace("config.toml", "baseURL =", base_url.rstrip("/") + "/")
    if country and not re.fullmatch("[A-Za-z]{2}", country):
        raise ValueError("COUNTRY must be a two-letter code such as GB")
    if country and not city:
        raise ValueError("Set CITY together with COUNTRY")
    if city:
        replace("config.toml", "city =", city.strip())
        # Do not constrain a new city to the example's country.
        if country or city.strip().lower() not in ("beijing", "北京", "北京市"):
            replace("config.toml", "country =", country.upper())


def initialize(archive, destination, **settings):
    """Publish a fully unpacked starter without merging into an existing project."""
    destination = destination.expanduser().absolute()
    if destination.is_symlink() or (destination.exists() and
            (not destination.is_dir() or any(destination.iterdir()))):
        raise FileExistsError(f"Choose a new or empty directory: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as stage:
        with ZipFile(archive) as bundle:
            bundle.extractall(stage)
        personalize(Path(stage), **settings)
        # On Windows rename cannot replace an empty directory.
        if os.name == "nt" and destination.is_dir():
            destination.rmdir()
        Path(stage).rename(destination)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--init", type=Path, metavar="DIRECTORY")
    parser.add_argument("--hugo", default="hugo")
    for option in ("name", "base-url", "city", "country"):
        parser.add_argument("--" + option, default="")
    args = parser.parse_args()
    settings = {k: getattr(args, k) for k in ("name", "base_url", "city", "country")}
    if not args.init and any(settings.values()):
        parser.error("Personal settings require --init DIRECTORY")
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
                initialize(archive, args.init, **settings)
            except (OSError, ValueError) as exc:
                parser.error(str(exc))
            print(f"Created {args.init}. Run hugo server from that directory.")
            return
        digest = sha256(archive.read_bytes()).hexdigest()
        archive.replace(OUTPUT)
        OUTPUT.with_suffix(".zip.sha256").write_bytes(f"{digest}  {OUTPUT.name}\n".encode("ascii"))
    print(f"Exported {OUTPUT.relative_to(ROOT)} and SHA-256 checksum")


if __name__ == "__main__":
    main()
