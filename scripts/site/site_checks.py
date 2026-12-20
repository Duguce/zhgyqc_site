"""Shared checks for rendered Qinglan sites, independent of the repository."""
from html.parser import HTMLParser
import re
from urllib.parse import unquote, urljoin, urlsplit


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.elements = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))

    def attrs(self, tag):
        return [attrs for name, attrs in self.elements if name == tag]

    @property
    def is_redirect(self):
        return any(a.get("http-equiv", "").lower() == "refresh" for a in self.attrs("meta"))


def check_structure(doc, relative, errors, frameless):
    """Check templates and same-page links before any browser scripts run."""
    for tag in ("html", "main", "h1"):
        if len(doc.attrs(tag)) != 1:
            errors.add(f"{relative}: expected one <{tag}>")
    # Inline SVGs may contain additional accessible titles.
    if not doc.attrs("title"):
        errors.add(f"{relative}: missing page title")
    if relative != "photos/index.html" and relative not in frameless:
        for tag in ("nav", "footer"):
            if not any(tag in a.get("class", "").split() for a in doc.attrs(tag)):
                errors.add(f"{relative}: missing site {tag}")

    ids = set()
    for _, attrs in doc.elements:
        identifier = attrs.get("id")
        if identifier:
            if identifier in ids:
                errors.add(f"{relative}: duplicate ID {identifier}")
            ids.add(identifier)
    for link in doc.attrs("a"):
        href = link.get("href") or ""
        if href.startswith("#") and len(href) > 1 and unquote(href[1:]) not in ids:
            errors.add(f"{relative}: missing anchor {href}")
    for use in doc.attrs("use"):
        href = use.get("href") or ""
        if href.startswith("#ridge-") and href[1:] not in ids:
            errors.add(f"{relative}: missing landscape shape {href}")

    weather = next((m for m in doc.attrs("meta") if m.get("name") == "site-weather"), {})
    scope = weather.get("data-scope")
    if (scope in ("home", "list", "error")) != ("weather-landscape" in ids):
        errors.add(f"{relative}: landscape does not match weather scope")
    if scope in ("article", "ambient") and "ridge-bank" in ids:
        errors.add(f"{relative}: unexpected decorative clouds")
    if scope == "ambient" and "data-motion" in weather:
        errors.add(f"{relative}: ambient page loads precipitation code")


def local_checker(root, base_url, errors):
    base = urlsplit(base_url)
    base_path = unquote(base.path)

    def check_url(value, origin, label):
        if not value or value.startswith(("#", "data:", "mailto:", "tel:", "javascript:")):
            return
        resolved = urlsplit(urljoin(origin, value))
        if resolved.scheme not in ("http", "https") or resolved.netloc != base.netloc:
            return
        path = unquote(resolved.path or "/")
        if not path.startswith(base_path):
            errors.add("{}: URL escapes the deployment path: {}".format(label, value))
            return
        target = (root / path[len(base_path):]).resolve()
        if not target.is_relative_to(root):
            errors.add(f"{label}: URL escapes the output directory: {value}")
            return
        if target.is_dir():
            target /= "index.html"
        if not target.is_file():
            errors.add("{}: missing local target: {}".format(label, value))

    return check_url


def inspect_site(root, base_url, errors, frameless=()):
    documents = {}
    check_url = local_checker(root, base_url, errors)
    for path in sorted(root.rglob("*.html")):
        relative = path.relative_to(root).as_posix()
        doc = Document(path)
        if doc.is_redirect or re.fullmatch(r"google[0-9a-f]+\.html", relative):
            continue
        check_structure(doc, relative, errors, frameless)
        documents[relative] = doc
        origin = urljoin(base_url, relative)
        for tag, attrs in doc.elements:
            if tag in ("img", "script", "video", "source", "iframe"):
                check_url(attrs.get("src"), origin, relative)
            if tag == "video":
                check_url(attrs.get("poster"), origin, relative)
            if tag == "img":
                check_url(attrs.get("data-full-src"), origin, relative)
                if attrs.get("srcset") and not attrs["srcset"].startswith("data:"):
                    for candidate in attrs["srcset"].split(","):
                        if candidate.strip():
                            check_url(candidate.split()[0], origin, relative)
            if tag in ("a", "link"):
                check_url(attrs.get("href"), origin, relative)
            if tag == "meta" and attrs.get("name") == "site-weather":
                check_url(attrs.get("data-motion"), origin, relative)
                if "data-preview" in attrs:
                    errors.add(f"{relative}: weather simulation enabled in a published build")

    # Check asset references in emitted stylesheets as well as HTML.
    for path in root.rglob("*.css"):
        relative = path.relative_to(root).as_posix()
        origin = urljoin(base_url, relative)
        for match in re.finditer(r'''url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)''', path.read_text()):
            value = next((part for part in match.groups() if part is not None), "")
            check_url(value, origin, relative)

    return documents
