"""Exercise the extracted starter in the exporter's disposable workspace."""

import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]


def verify(site, hugo):
    env = {k: v for k, v in os.environ.items() if not k.startswith("HUGO_")}
    if Path(hugo).is_file():
        hugo = str(Path(hugo).resolve())
    public = site / "public"

    # Exercise only files shipped in the archive. None of the profiles requires
    # a particular set of sections, a live weather service or repository data.
    def diagnose(project, failure=None):
        result = subprocess.run([sys.executable, "scripts/doctor.py", "--hugo", hugo],
                                cwd=project, env=env, capture_output=True, text=True)
        output = result.stdout + result.stderr
        if failure:
            if not result.returncode or failure not in output:
                raise ValueError(f"Expected error for {failure}.\n{output}")
        elif result.returncode:
            raise ValueError(output)

    for profile in ("academic", "blogs", "photos"):
        project = site.parent / "profiles" / profile / "project"
        shutil.copytree(site, project)
        for section in ("blogs", "moments", "photos"):
            if section != profile:
                (project / "content" / section).rename(project.parent / section)
        if profile != "academic":
            (project / "data").rename(project.parent / "data")
            (project / "content/_index.md").rename(project.parent / "profile.md")
        config = project / "config.toml"
        text = config.read_text().replace("https://example.org/", "https://example.org/project/")
        if profile == "photos":
            text += '\n[[menu.main]]\nidentifier = "photos"\nname = "Photos"\nurl = "/photos/"\n'
        config.write_text(text)
        diagnose(project)
        if profile == "academic":
            config.write_text(text.replace('order = ["education",', 'order = ["unknown",'))
            diagnose(project, "params.home.order")
            config.write_text(text.replace('order = ["education",', 'order = ["publications",'))
            diagnose(project, "duplicate")
        if profile == "blogs":
            (project / "content/blogs/broken.md").write_text("---\ntitle: Example\n---\n[Broken](missing.pdf)\n")
            diagnose(project, "missing.pdf")
    print("Verified academic, writing and photography sites with the packaged doctor.")

    def render(url, **params):
        overrides = {"HUGO_PARAMS_" + k.upper(): str(v).lower() for k, v in params.items()}
        subprocess.run([hugo, "--quiet", "--minify", "--panicOnWarning", "--printPathWarnings",
                        "--cleanDestinationDir", "--baseURL", url],
                       cwd=site, env={**env, **overrides}, check=True)

    def build(url="https://example.org/project/", **params):
        render(url, **params)
        subprocess.run([sys.executable, "-m", "scripts.site.check_site", str(public.resolve()),
                        "--base-url", url, "--starter"], cwd=ROOT, check=True)

    def expect(section, text, count):
        html = (public / section / "index.html").read_text(encoding="utf-8")
        if html.count(text) != count:
            raise ValueError(f"{section}/index.html: expected {count} occurrences of {text!r}")

    build()
    for page in public.rglob("*.html"):
        html = page.read_text(encoding="utf-8")
        if any(tag in html for tag in ("site-weather", "data-analytics-site", "giscus.app")):
            raise ValueError(f"Optional integration active by default in {page.name}")
    expect("photos", "photo-wall__tile", 3)
    expect("", "class=hero-photo", 1)
    expect("", "class=pub-thumb", 1)
    expect("", "fact-list", 2)
    expect("moments", "collection-photos", 1)

    config = site / "config.toml"
    default = config.read_text()
    config.write_text(default.replace('["education", "publications", "awards", "services"]',
                                      '["services", "publications"]'))
    render("https://example.org/project/")
    html = (public / "index.html").read_text()
    headings = ["Academic Services", "Selected Publications", "Education", "Honors and Awards"]
    positions = [html.index(heading) for heading in headings]
    if positions != sorted(positions) or html.count("section-title") != 4:
        raise ValueError("Incorrect order or duplicate home sections")
    config.write_text(default)

    # Hide records while the data still exists. Check links in the menu,
    # profile, papers, and Moments on a non-root deployment.
    build(features_education=False, features_publications=False, features_awards=False,
          features_services=False, features_moments=False, features_blog=False,
          features_photowall=False, weather_enabled=True, appearance_landscape=False)
    for marker in ("section-title", "pub-item", "timeline-item", "fact-list", "weather-landscape",
                   "/project/moments/", "/project/blogs/", "/project/photos/"):
        expect("", marker, 0)
    expect("", "data-scope=plain", 1)
    expect("moments", "collection-photos", 0)
    expect("photos", "photo-wall__tile", 1)

    # Cross the four-entry pagination boundary and exercise cover fallbacks.
    papers = site / "data/publications.yaml"
    # A text-only profile and publication list need no placeholders.
    profile = site / "content/_index.md"
    profile.write_text(profile.read_text().replace("  portrait: images/alex.png\n", ""))
    text_only = papers.read_text().split("  image:")[0]
    papers.write_text(text_only * 5)
    (site / "content/photos/dusk").rename(site.parent / "dusk")
    bundle = site / "content/moments/the-ridge"
    for i in range(3):
        (site / f"content/blogs/post-{i}.md").write_text(f"---\ntitle: Post {i}\ndate: 2025-01-01\n---\n")
    (bundle / "index.md").write_text("---\ntitle: Dawn\ndate: 2025-01-01\ncover: images/dawn.png\n---\n")
    build(weather_enabled=True, weather_city="London", weather_country="GB")
    expect("", "pub-item--text", 5)
    expect("", "hero--text", 1)
    expect("", "fact-list", 2)
    expect("", "weather-landscape", 1)
    expect("", "ridge-tower", 0)
    expect("photos", "photo-wall__tile", 1)
    expect("blogs", "class=entry-card", 4)
    expect("blogs/page/2", "class=entry-card", 1)

    # No gallery-specific Markdown is needed for loose photos. The same bytes
    # referenced from a Moment, cover and folder should only be counted once.
    album = site / "content/photos/2024/valley"
    album.mkdir(parents=True)
    shutil.copy(bundle / "images/dawn.png", album / "copy.png")
    shutil.copy(site / "assets/images/alex.png", album / "01.png")
    shutil.copy(site / "assets/images/route.png", album / "screenshot.png")
    (bundle / "index.md").write_text(
        "---\ntitle: A walk\ndate: 2025-01-01\ncover: images/dawn.png\n"
        "gallery: {featured: true, location: Valley, taken: 2024-12-31}\n---\n"
        ' {{< photo src="images/dawn.png" alt="Morning" >}}\n\n![Night](images/night.png)\n')
    render("https://example.org/project/")
    expect("photos", "photo-wall__tile", 3)
    expect("photos", "data-series=", 1)
    expect("photos", "Taken 31 December 2024", 2)
    expect("photos", "photo-2024-valley-01", 1)
    if (public / "photos/2024/valley/01.png").exists():
        raise ValueError("Loose original published without conversion")
    (bundle / "index.md").write_text(
        "---\ntitle: Private\ndate: 2025-01-01\nwall_photos: []\n---\n![Night](images/night.png)\n")
    render("https://example.org/project/")
    expect("photos", "photo-wall__tile", 2)
    expect("photos", "moment-the-ridge", 0)
    # Two shoots can share a filename. Select by source path in the legacy
    # front matter format and verify that the second one opens first.
    second = album.parent / "hill"
    second.mkdir()
    shutil.copy(site / "assets/images/route.png", second / "01.png")
    section = site / "content/photos/_index.md"
    original = section.read_text()
    section.write_text(original.replace("outputs:", "series:\n  - title: Hill\n"
                                       "    prints: [photos/2024/hill/01.png]\noutputs:"))
    render("https://example.org/project/")
    expect("photos", "photo-wall__tile", 3)
    expect("photos", "data-series=", 1)
    html = (public / "photos/index.html").read_text()
    if "photo-2024-hill-01" not in html.split("</section>")[0]:
        raise ValueError("Selected the wrong 01.png")
    section.write_text(section.read_text().replace("photos/2024/hill/01.png", "'01'"))
    result = subprocess.run([hugo], cwd=site, env=env, capture_output=True, text=True)
    if not result.returncode or "ambiguous print" not in result.stdout + result.stderr:
        raise ValueError("Ambiguous short name accepted for two 01.png files")
    section.write_text(original)
    album.parent.rename(site.parent / "album")

    for option, invalid in (("weather_refreshminutes", "90"), ("weather_country", "XYZ"),
                            ("appearance_accent", "purple"), ("analytics_enabled", "true"),
                            ("giscus_enabled", "true")):
        result = subprocess.run([hugo], cwd=site, capture_output=True, text=True,
                                env={**env, "HUGO_PARAMS_WEATHER_ENABLED": "true",
                                     "HUGO_PARAMS_" + option.upper(): invalid})
        if not result.returncode or option.replace("_", ".").removesuffix(".enabled") not in (result.stderr + result.stdout).lower():
            raise ValueError(f"Missing diagnostic for {option}")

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
