#!/usr/bin/env python3
"""Check a rendered site using only the Python standard library."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET

from scripts.stats.snapshot import MAX_BYTES, SnapshotError, validate_snapshot
from .check_feeds import check_feeds
from .site_checks import inspect_site, local_checker
from .subset_fonts import FONTS, characters

PROJECT = Path(__file__).resolve().parents[2]


def check_share(doc, relative, base_url, check_url, errors):
    """Check links as a crawler sees them, without downloading or rendering anything."""
    metadata = {}
    for tag in doc.attrs("meta"):
        key = tag.get("property") or tag.get("name") or ""
        if key.startswith(("og:", "twitter:")) or key == "description":
            if key in metadata:
                errors.add(f"{relative}: duplicate {key}")
            metadata[key] = tag.get("content", "")
    image = metadata.get("og:image", "")
    if not image.startswith(base_url + "share/") or not image.endswith(".jpg"):
        errors.add(f"{relative}: missing or non-local share cover")
    else:
        check_url(image, base_url, relative)
    if unquote(metadata.get("og:url", "")) != unquote(base_url) + relative[:-len("index.html")]:
        errors.add(f"{relative}: wrong share URL")
    for field in ("title", "description", "image", "image:alt"):
        value = metadata.get("og:" + field)
        if not value or value != metadata.get("twitter:" + field):
            errors.add(f"{relative}: missing or inconsistent share {field}")
    if metadata.get("twitter:card") != "summary_large_image" or (
            metadata.get("og:image:width"), metadata.get("og:image:height")) != ("1200", "630"):
        errors.add(f"{relative}: incorrect share card format")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--starter", action="store_true", help="Check the standalone Qinglan example site.")
    parser.add_argument("--base-url", help="Use the same override supplied to Hugo.")
    parser.add_argument("--require-stats-data", action="store_true", help="Require the public Pages statistics snapshot.")
    args = parser.parse_args()
    root = args.directory.resolve()
    config = PROJECT / "config.toml"
    configured_url = re.search(r'^baseURL\s*=\s*"([^"]+)"', config.read_text(), re.M)
    base_url = (args.base_url or configured_url.group(1)).rstrip("/") + "/"
    base = urlsplit(base_url)
    errors = set()
    check_url = local_checker(root, base_url, errors)
    tools = ("features/city-spots/index.html", "features/search/index.html", "features/seasons/index.html")
    documents = inspect_site(root, base_url, errors, frameless=(*tools, "nest/index.html", "nest/cascade/index.html"))

    for relative, doc in documents.items():
        if not args.starter and relative.endswith("index.html") and (
                relative in ("index.html", "nest/index.html", "stats/index.html", "photos/index.html")
                or relative.startswith(("blogs/", "moments/", "features/"))):
            check_share(doc, relative, base_url, check_url, errors)
        if relative in ("index.html", *tools) or relative.startswith(("blogs/", "moments/")):
            expected_language = "zh-CN" if relative.startswith(("blogs/", "features/")) else "en"
            if not doc.attrs("html") or doc.attrs("html")[0].get("lang") != expected_language:
                errors.add("{}: incorrect document language".format(relative))
            pagination = [
                (tag, attrs) for tag, attrs in doc.elements
                if "scholar-pagination__button" in attrs.get("class", "").split()
            ]
            if pagination:
                current = [a for _, a in pagination if a.get("aria-current") == "page"]
                if len(current) != 1:
                    errors.add("{}: pagination needs one current page".format(relative))
                if any(tag == "a" and a.get("href") == "#" for tag, a in pagination):
                    errors.add("{}: disabled pagination must not link to #".format(relative))

    required_pages = [
        "index.html", "404.html", "blogs/index.html", "moments/index.html",
        "photos/index.html", "tags/index.html", "categories/index.html",
    ]
    if not args.starter:
        required_pages.extend(["stats/index.html", "features/index.html", *tools])
        feed_count = check_feeds(root, base_url, documents, check_url, errors)
    for required in required_pages:
        if required not in documents:
            errors.add("Missing critical page: " + required)
    stats_path = root / "stats/data.json"
    if stats_path.is_file():
        try:
            if stats_path.stat().st_size > MAX_BYTES:
                raise SnapshotError("Public snapshot is too large")
            validate_snapshot(json.loads(stats_path.read_text()))
        except (SnapshotError, ValueError, KeyError, TypeError) as exc:
            errors.add("Invalid public statistics snapshot: " + str(exc))
    elif args.require_stats_data:
        errors.add("Missing stats/data.json")
    if not (root / "robots.txt").is_file():
        errors.add("Missing robots.txt")
    sitemap = root / "sitemap.xml"
    if not sitemap.is_file():
        errors.add("Missing sitemap.xml")
    else:
        tree = ET.parse(sitemap)
        locations = [element.text for element in tree.findall(".//{*}loc")]
        if len(locations) != len(set(locations)):
            errors.add("sitemap.xml contains duplicate URLs")
        for location in locations:
            if urlsplit(location).netloc != base.netloc:
                errors.add("sitemap.xml uses a different host: " + location)
            check_url(location, base_url, "sitemap.xml")

    # Historical raw media must remain available after source files move.
    manifest = {"shared": {}, "static": {}, "bundles": []}
    if not args.starter:
        manifest = json.loads((PROJECT / "data/legacy_media.json").read_text())
    legacy_sources = {
        name: PROJECT / "assets" / src for name, src in manifest["shared"].items()
    }
    legacy_sources.update({
        name: PROJECT / "static" / src for name, src in manifest["static"].items()
    })
    for bundle in manifest["bundles"]:
        images = PROJECT / "content" / bundle.lstrip("/") / "images"
        if not images.is_dir():
            errors.add("Missing legacy media bundle: " + bundle)
        for source in images.glob("*"):
            if source.is_file():
                if source.name in legacy_sources:
                    errors.add("Conflicting legacy media filename: " + source.name)
                legacy_sources[source.name] = source
    for name, source in legacy_sources.items():
        target = root / "assets" / name
        if not source.is_file() or not target.is_file():
            errors.add("Missing legacy media source or output: /assets/" + name)
        elif hashlib.sha256(source.read_bytes()).digest() != hashlib.sha256(target.read_bytes()).digest():
            errors.add("Legacy media bytes changed: /assets/" + name)

    if errors:
        print("Site verification failed:", file=sys.stderr)
        for error in sorted(errors):
            print("  - " + error, file=sys.stderr)
        return 1
    known = set((FONTS / "characters.txt").read_text(encoding="utf-8"))
    additional = set.union(*characters(root).values()) - known
    if additional:
        print("New characters may use system fallback fonts. Refresh with scripts/site/subset_fonts.py:",
              "".join(sorted(additional)), file=sys.stderr)
    if not args.starter:
        print(f"Verified {feed_count} RSS feeds including legacy subscriptions.")
    print("Verified {} HTML pages and {} legacy media URLs: links, resources, sitemap, structure, anchors, language and pagination.".format(len(documents), len(legacy_sources)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
