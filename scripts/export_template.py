"""Package Qinglan from known starter files, without reading the live site's content."""

import argparse
import os
from pathlib import Path
import subprocess
import sys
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


def verify(archive, hugo, site):
    with ZipFile(archive) as bundle:
        bundle.extractall(site)
    env = {k: v for k, v in os.environ.items() if not k.startswith("HUGO_")}
    if Path(hugo).is_file():
        hugo = str(Path(hugo).resolve())

    def build(url):
        subprocess.run([hugo, "--minify", "--panicOnWarning", "--printPathWarnings",
                        "--cleanDestinationDir", "--baseURL", url], cwd=site, env=env, check=True)
        subprocess.run([sys.executable, str(ROOT / "scripts/check-site.py"), "public",
                        "--base-url", url, "--starter"], cwd=site, check=True)

    build("https://example.org/project/")
    public = site / "public"
    for page in public.rglob("*.html"):
        html = page.read_text(encoding="utf-8")
        if any(tag in html for tag in ("site-weather", "data-analytics-site", "giscus.app")):
            raise ValueError(f"Optional integration active by default in {page.name}")
    if (public / "photos/index.html").read_text().count("photo-wall__tile") != 2:
        raise ValueError("The sample gallery must contain two prints")

    # Exercise a fresh author's site without sample records or posts.
    for path in ("data", "content/moments/the-ridge", "content/blogs/sketches.md", "content/_index.md"):
        (site / path).rename(site.parent / Path(path).name)
    env["HUGO_PARAMS_WEATHER_ENABLED"] = "true"
    build("https://example.org/")
    home = (public / "index.html").read_text()
    if "ridge-tower" not in home or "pub-item" in home or "timeline-item" in home:
        raise ValueError("Unexpected weather or records on the empty home page")
    if "No photos yet" not in (public / "photos/index.html").read_text():
        raise ValueError("Gallery is missing its empty state")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--hugo", default="hugo")
    args = parser.parse_args()
    OUTPUT.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUTPUT.parent) as temp:
        archive = Path(temp) / OUTPUT.name
        package(archive)
        if args.verify:
            verify(archive, args.hugo, Path(temp) / "site")
        archive.replace(OUTPUT)
    print(f"Exported {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
