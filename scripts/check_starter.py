"""Exercise the extracted starter in the exporter's disposable workspace."""

import os
from pathlib import Path
import subprocess
import sys

CHECK_SITE = Path(__file__).with_name("check-site.py").resolve()


def verify(site, hugo):
    env = {k: v for k, v in os.environ.items() if not k.startswith("HUGO_")}
    if Path(hugo).is_file():
        hugo = str(Path(hugo).resolve())
    public = site / "public"

    def render(url, **params):
        overrides = {"HUGO_PARAMS_" + k.upper(): str(v).lower() for k, v in params.items()}
        subprocess.run([hugo, "--quiet", "--minify", "--panicOnWarning", "--printPathWarnings",
                        "--cleanDestinationDir", "--baseURL", url],
                       cwd=site, env={**env, **overrides}, check=True)

    def build(url="https://example.org/project/", **params):
        render(url, **params)
        subprocess.run([sys.executable, str(CHECK_SITE), "public", "--base-url", url, "--starter"],
                       cwd=site, check=True)

    def expect(section, text, count):
        html = (public / section / "index.html").read_text(encoding="utf-8")
        if html.count(text) != count:
            raise ValueError(f"{section}/index.html: expected {count} occurrences of {text!r}")

    build()
    for page in public.rglob("*.html"):
        html = page.read_text(encoding="utf-8")
        if any(tag in html for tag in ("site-weather", "data-analytics-site", "giscus.app")):
            raise ValueError(f"Optional integration active by default in {page.name}")
    expect("photos", "photo-wall__tile", 2)
    expect("", "pub-item--text", 1)
    expect("moments", "collection-photos", 1)

    # Hide records while the data still exists. Check links in the menu,
    # profile, papers, and Moments on a non-root deployment.
    with (site / "data/home.yaml").open("a") as f:
        f.write("\nawards: [{text: Award example, year: 2025}]\nservices: [{text: Service example}]\n")
    build(features_education=False, features_publications=False, features_awards=False,
          features_services=False, features_moments=False, features_blog=False,
          features_photowall=False, weather_enabled=True, appearance_landscape=False)
    for marker in ("section-title", "pub-item", "timeline-item", "fact-list", "weather-landscape",
                   "/project/moments/", "/project/blogs/", "/project/photos/"):
        expect("", marker, 0)
    expect("", "data-scope=plain", 1)
    expect("moments", "collection-photos", 0)
    expect("photos", "No photos yet", 1)

    # Cross the four-entry pagination boundary and exercise cover fallbacks.
    papers = site / "data/publications.yaml"
    papers.write_text(papers.read_text() * 5)
    bundle = site / "content/moments/the-ridge"
    for i in range(4):
        (site / f"content/blogs/post-{i}.md").write_text(f"---\ntitle: Post {i}\ndate: 2025-01-01\n---\n")
    (bundle / "index.md").write_text("---\ntitle: Dawn\ndate: 2025-01-01\ncover: images/dawn.png\n---\n")
    build(weather_enabled=True, weather_city="London", weather_country="GB")
    expect("", "pub-item--text", 5)
    expect("", "fact-list", 2)
    expect("", "weather-landscape", 1)
    expect("", "ridge-tower", 0)
    expect("photos", "photo-wall__tile", 1)
    expect("blogs", "class=entry-card", 4)
    expect("blogs/page/2", "class=entry-card", 1)

    # The user can remove all sample data, including the home front matter.
    for path in [site / "data", bundle, site / "content/_index.md",
                 *[p for p in (site / "content/blogs").glob("*.md") if p.name != "_index.md"]]:
        path.rename(site.parent / path.name)
    build("https://example.org/", weather_enabled=True)
    expect("", "section-title", 0)
    expect("", 'id="ridge-tower"', 1)
    expect("photos", "No photos yet", 1)
    expect("blogs", "class=entry-card", 0)

    # Deleting the entire section should also remove its menu destination.
    sections = ("blogs", "moments", "photos")
    for section in sections:
        (site / "content" / section).rename(site.parent / section)
    render("https://example.org/project/")
    for section in sections:
        expect("", f"/project/{section}/", 0)
