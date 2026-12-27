"""Audit rendered article and publication links, independently of the site build."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException
from ipaddress import ip_address, ip_network
from pathlib import Path
import re
import socket
import ssl
from urllib.parse import quote, urldefrag, urljoin, urlsplit

from .site_checks import local_checker


FAKE_IP = ip_network("198.18.0.0/15")


class SyntheticAddress(ValueError):
    """A local DNS proxy returned a synthetic address."""


class Content(HTMLParser):
    """Follow only article bodies and paper entries, excluding navigation and scripts."""
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "div" and (self.depth or {"scholar-body__content", "pub-item"}.intersection(
                (attrs.get("class") or "").split())):
            self.depth += 1
        if not self.depth:
            return
        if tag == "a" and attrs.get("href"):
            self.links.append((attrs["href"], False))
        if tag in ("img", "source"):
            for key in ("src", "data-full-src"):
                if attrs.get(key):
                    self.links.append((attrs[key], True))
            candidates = attrs.get("srcset") or ""
            if not candidates.startswith("data:"):
                for item in candidates.split(","):
                    if item.strip():
                        self.links.append((item.split()[0], True))

    def handle_endtag(self, tag):
        if self.depth and tag == "div":
            self.depth -= 1


def request(url, method, allow_fake_ip=False):
    """Check DNS answers on every hop, including redirects."""
    host = url.hostname
    port = {"https": 443, "http": 80}.get(url.scheme)
    if not port or not host or "." not in host or url.username is not None or url.port not in (None, port):
        raise ValueError
    host = host.encode("idna").decode("ascii")
    addresses = [ip_address(a[4][0]) for a in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)]
    if not addresses:
        raise ValueError
    for ip in addresses:
        if ip in FAKE_IP:
            # A local DNS proxy can synthesize this range for named HTTPS sites.
            if not allow_fake_ip or url.scheme != "https" or not re.search(r"\.[a-z][a-z0-9-]+$", host):
                raise SyntheticAddress
        elif not ip.is_global or ip.is_multicast:
            raise ValueError
    # Connect to the checked IP. Keep the original name for Host and TLS validation.
    conn = HTTPConnection(str(min(addresses, key=lambda ip: ip.version)), port, timeout=6)
    try:
        conn.connect()
        if url.scheme == "https":
            conn.sock = ssl.create_default_context().wrap_socket(conn.sock, server_hostname=host)
        target = (url.path or "/") + ("?" + url.query if url.query else "")
        path = quote(target, safe="/%?=&:;,+~!$'()*@")
        conn.request(method, path, headers={"Host": host, "User-Agent": "Qinglan-LinkCheck/1.0"})
        with conn.getresponse() as response:
            # Never download the response body, including for original pictures and PDFs.
            return response.status, response.getheader("Location"), response.getheader("Content-Type", "")
    finally:
        conn.close()


def probe(target, allow_fake_ip=False):
    url, image = target
    try:
        for _ in range(4):
            parts = urlsplit(url)
            status, location, mime = request(parts, "HEAD", allow_fake_ip)
            if status in (403, 404, 405, 410, 501):
                status, location, mime = request(parts, "GET", allow_fake_ip)
            if status in (301, 302, 303, 307, 308) and location:
                url = urljoin(url, location)
                continue
            if 200 <= status < 300:
                if image and not mime.lower().startswith("image/"):
                    return "WARN", "unexpected image type"
                return "OK", ""
            return ("BROKEN" if status in (404, 410) else "WARN"), f"HTTP {status}"
    except SyntheticAddress:
        return "WARN", "skipped synthetic DNS address (198.18.0.0/15)"
    except ValueError:
        return "WARN", "skipped unsafe or malformed URL"
    except (HTTPException, OSError):
        return "WARN", "network or TLS error"
    return "WARN", "too many redirects"


def audit(root, base_url, offline=False, allow_fake_ip=False):
    base_url = base_url.rstrip("/") + "/"
    site = urlsplit(base_url)
    errors = set()
    check = local_checker(root, base_url, errors)
    external = defaultdict(set)
    local_count = 0
    pages = [root / "index.html"]
    for folder in ("blogs", "moments"):
        pages.extend(sorted((root / folder).rglob("index.html")))
    for path in pages:
        content = Content()
        content.feed(path.read_text(encoding="utf-8"))
        relative = path.relative_to(root).as_posix()
        origin = urljoin(base_url, relative)
        for index, (value, image) in enumerate(content.links, 1):
            label = f"{relative} #{index}"
            try:
                url = urldefrag(urljoin(origin, value)).url
                parts = urlsplit(url)
                if parts.scheme not in ("http", "https"):
                    continue
                if parts.netloc == site.netloc:
                    check(parts._replace(query="").geturl(), origin, label)
                    local_count += 1
                else:
                    external[(url, image)].add(label)
            except ValueError:
                errors.add(f"{label}: malformed URL")

    for error in sorted(errors):
        print("BROKEN", error)
    failures, warnings = len(errors), 0
    if not offline:
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = pool.map(partial(probe, allow_fake_ip=allow_fake_ip), external)
            for (url, image), (state, reason) in zip(external, results):
                if state != "OK":
                    # Source and ordinal identify the link without logging tokens or query strings.
                    print(state, reason, urlsplit(url).hostname, ", ".join(sorted(external[(url, image)])))
                    failures += state == "BROKEN"
                    warnings += state == "WARN"
    action = "skipped" if offline else "checked"
    print(f"{local_count} local references, {len(external)} external targets {action}, "
          f"{failures} broken, {warnings} inconclusive.")
    return int(bool(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--base-url", help="Use the same override supplied to Hugo.")
    parser.add_argument("--offline", action="store_true", help="Only check local files.")
    parser.add_argument("--allow-fake-ip", action="store_true",
                        help="Allow DNS proxy addresses in 198.18.0.0/15 for HTTPS hostnames only.")
    args = parser.parse_args()
    if not (args.directory / "index.html").is_file():
        parser.error("Expected a rendered Hugo site with index.html.")
    config = Path(__file__).resolve().parents[2] / "config.toml"
    base_url = args.base_url or re.search(r'^baseURL\s*=\s*"([^"]+)"', config.read_text(), re.M).group(1)
    return audit(args.directory.resolve(), base_url, args.offline, args.allow_fake_ip)


if __name__ == "__main__":
    raise SystemExit(main())
