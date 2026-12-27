"""Check the personal site's RSS feeds without contacting any subscribers."""
from email.utils import format_datetime, parsedate_to_datetime
from urllib.parse import unquote, urljoin
import xml.etree.ElementTree as ET


ALIASES = {"cn/index.xml": "blogs/index.xml", "en/index.xml": "moments/index.xml"}


def feed_date(value, label, errors):
    try:
        date = parsedate_to_datetime(value or "")
        # Reject malformed or zero years even if a mail parser infers a century.
        if date.tzinfo and date.year > 1 and format_datetime(date) == value:
            return date
    except (ValueError, TypeError, OverflowError):
        pass
    errors.add(f"{label}: invalid RSS date {value!r}")


def check_feeds(root, base_url, documents, check_url, errors):
    feeds = {}
    for path in root.rglob("index.xml"):
        name = path.relative_to(root).as_posix()
        try:
            channel = ET.parse(path).find("channel")
        except ET.ParseError as exc:
            errors.add(f"{name}: malformed RSS: {exc}")
            continue
        if channel is None:
            errors.add(f"{name}: missing RSS channel")
            continue
        canonical = ALIASES.get(name, name)
        self_link = channel.find("{http://www.w3.org/2005/Atom}link[@rel='self']")
        if self_link is None or unquote(self_link.get("href", "")) != unquote(base_url) + canonical:
            errors.add(f"{name}: incorrect RSS self link")
        items = {}
        previous = None
        if channel.find("item") is not None or channel.find("lastBuildDate") is not None:
            previous = feed_date(channel.findtext("lastBuildDate"), name, errors)
        for item in channel.findall("item"):
            link = item.findtext("link") or ""
            if not link.startswith(base_url) or link != item.findtext("guid") or link in items:
                errors.add(f"{name}: invalid or duplicate RSS link/GUID {link!r}")
            check_url(link, base_url, name)
            published = feed_date(item.findtext("pubDate"), f"{name} {link}", errors)
            if published and previous and published > previous:
                errors.add(f"{name}: RSS entries out of order at {link}")
            previous = published
            items[link] = published
        feeds[name] = items

    required = {"index.xml", "features/index.xml", "tags/index.xml", "categories/index.xml",
                *ALIASES, *ALIASES.values()}
    for name in required - feeds.keys():
        errors.add(f"Missing subscription feed: {name}")
    for old, current in ALIASES.items():
        if feeds.get(old) != feeds.get(current):
            errors.add(f"{old}: legacy RSS differs from {current}")
    articles = {}
    for name in ALIASES.values():
        folder = name.removesuffix("index.xml")
        expected = {unquote(base_url) + path.removesuffix("index.html")
                    for path, doc in documents.items() if path.startswith(folder)
                    and any("scholar-article" in a.get("class", "").split() for a in doc.attrs("article"))}
        section = feeds.get(name, {})
        if {unquote(url) for url in section} != expected:
            errors.add(f"{name}: RSS does not match published articles")
        articles.update(section)
    if feeds.get("index.xml") != articles:
        errors.add("index.xml: expected only the combined Blog and Moments entries with their original dates")
    # Catch whole entries vanishing when someone removes a tool's date or
    # breaks the term template. Parsing the remaining XML alone cannot do that.
    for folder in ("features/", "tags/", "categories/"):
        listing = documents.get(folder + "index.html")
        if not listing:
            continue
        prefix = base_url + folder
        for anchor in listing.attrs("a"):
            url = urljoin(prefix, anchor.get("href") or "")
            if url.startswith(prefix) and url != prefix and url.endswith("/") and url not in feeds.get(folder + "index.xml", {}):
                errors.add(f"{folder}index.xml: missing entry for {url}")
    for name in ("tags/index.xml", "categories/index.xml"):
        for url, date in feeds.get(name, {}).items():
            child = unquote(url.removeprefix(base_url)) + "index.xml"
            entries = feeds.get(child, {})
            if not entries or date != next(iter(entries.values())):
                errors.add(f"{name}: expected latest entry from {child}")
    return len(feeds)
