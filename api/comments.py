"""Same-origin GitHub Discussions endpoint for the article footer."""

from datetime import datetime, timezone
from functools import lru_cache
from http.client import HTTPException
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler
from ipaddress import ip_address
import json
import os
import re
from secrets import compare_digest, token_hex
from urllib.parse import parse_qs, urlsplit

from server.comments import auth, discussions, limits


def _timestamp(value):
    point = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return point if point.tzinfo else point.replace(tzinfo=timezone.utc)


@lru_cache(maxsize=1)
def article_paths():
    """Allow only published articles following this site's :filename permalinks."""
    import yaml

    paths = set()
    content = auth.ROOT / "content"
    now = datetime.now(timezone.utc)
    for pattern in ("blogs/*.md", "moments/*/index.md"):
        for source in content.glob(pattern):
            name = source.parent.name if source.stem == "index" else source.stem
            if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", name.lower()):
                continue
            parts = source.read_text(encoding="utf-8").split("---\n", 2)
            if len(parts) != 3 or parts[0]:
                continue
            try:
                meta = yaml.safe_load(parts[1])
                if not isinstance(meta, dict) or meta.get("draft") or meta.get("url"):
                    continue
                if _timestamp(meta.get("publishDate") or meta.get("date")) > now:
                    continue
                if meta.get("expiryDate") and _timestamp(meta["expiryDate"]) <= now:
                    continue
            except (yaml.YAMLError, ValueError):
                continue
            paths.add(f"{pattern.split('/')[0]}/{name.lower()}/")
    return paths


def _cookie(name, value="", ttl=0):
    return f"{name}={value}; Max-Age={ttl}; Path=/; HttpOnly; Secure; SameSite=Lax"


class handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # The request line, including on malformed requests, may contain
        # single-use credentials. Do not log URLs, headers or user input.
        pass

    def client_ip(self):
        address = self.client_address[0]
        if os.environ.get("VERCEL") == "1":
            # Only trust the platform's client IP header behind its proxy.
            value = self.headers.get("X-Vercel-Forwarded-For", address)
            try:
                return str(ip_address(value.split(",")[0].strip()))
            except ValueError:
                pass
        return address

    def installation_token(self):
        try:
            return self.app.installation_token()
        except (OSError, HTTPException) as error:
            raise discussions.upstream_error(error) from None

    def reply(self, status, data=None, *, redirect=None, cookies=()):
        body = json.dumps(data).encode() if data is not None else b""
        self.send_response(status)
        if self.moderation:
            # Only correlate with this response. No identifiers, IPs, paths,
            # arbitrary payloads, cookies or upstream exception messages.
            request_id = token_hex(12)
            self.send_header("X-Comment-Request-ID", request_id)
            try:
                print(json.dumps({"action": self.moderation, "result": status, "request": request_id}),
                      flush=True)
            except OSError:
                pass
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        if status == 429:
            self.send_header("Retry-After", "60")
        self.send_header("Content-Length", str(len(body)))
        if redirect:
            self.send_header("Location", redirect)
        for cookie in cookies:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        self.moderation = None
        try:
            self.app = auth.settings()
            if not self.app or self.headers.get("Host", "").lower() != self.app.host:
                return self.reply(503, {"error": "disabled"})
            self.cookies = SimpleCookie(self.headers.get("Cookie", ""))
            if self.command == "POST":
                return self.write_comment()
            try:
                query = parse_qs(urlsplit(self.path).query, keep_blank_values=True, max_num_fields=8)
            except ValueError:
                return self.reply(400, {"error": "invalid"})
            if any(len(values) != 1 for values in query.values()):
                return self.reply(400, {"error": "invalid"})
            params = {name: values[0] for name, values in query.items()}
            if "code" in params or "error" in params or "state" in params:
                return self.callback(params)
            if self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site"):
                return self.reply(403, {"error": "forbidden"})
            path = params.get("path")
            if path not in article_paths():
                return self.reply(404, {"error": "not-found"})
            if params.get("action") == "login":
                limits.check("login", self.client_ip())
                redirect, ticket = self.app.start(path)
                return self.reply(303, redirect=redirect, cookies=[_cookie(auth.LOGIN, ticket, auth.LOGIN_TTL)])
            if params.keys() - {"path", "sort", "cursor", "parent", "focus"}:
                return self.reply(400, {"error": "invalid"})
            params.pop("path")
            limits.check("read", self.client_ip())
            token = self.app.unseal(auth.SESSION, self.cookies).get("token")
            installation = self.installation_token()
            try:
                result = discussions.read(path, installation, token, **params)
            except discussions.DiscussionError as exc:
                if exc.status != 401 or not token:
                    raise
                # A revoked user token still allows an anonymous view.
                result = discussions.read(path, installation, **params)
                return self.reply(200, result, cookies=[_cookie(auth.SESSION)])
            # A tampered or expired local session should not keep travelling
            # with every page request after we successfully load as a guest.
            expired = auth.SESSION in self.cookies and not token
            return self.reply(200, result, cookies=[_cookie(auth.SESSION)] if expired else ())
        except discussions.DiscussionError as exc:
            cookies = [_cookie(auth.SESSION)] if exc.status == 401 else []
            return self.reply(exc.status, {"error": exc.code}, cookies=cookies)
        except (CookieError, RecursionError):
            return self.reply(400, {"error": "invalid"})
        except (OSError, HTTPException, ValueError, KeyError, TypeError, ImportError):
            return self.reply(503, {"error": "unavailable"})

    do_GET = do_POST = dispatch

    def callback(self, params):
        ticket = self.app.unseal(auth.LOGIN, self.cookies)
        state = params.get("state", "")
        path = ticket.get("path")
        if (not state or not state.isascii() or path not in article_paths()
                or not compare_digest(state, ticket["state"])):
            return self.reply(400, {"error": "invalid-state"})
        cookies = [_cookie(auth.LOGIN)]
        location = "/" + path
        try:
            if not params.get("code") or "error" in params:
                raise ValueError("Login cancelled")
            session, ttl = self.app.exchange(params["code"], ticket["verifier"])
            cookies.append(_cookie(auth.SESSION, session, ttl))
        except (OSError, HTTPException, ValueError, KeyError, TypeError):
            location += "?comments=auth-error"
        return self.reply(303, redirect=location + "#giscus-comments", cookies=cookies)

    def write_comment(self):
        if (self.headers.get("Origin") != self.app.origin
                or self.headers.get("X-Qinglan-Comments") != "1"
                or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"):
            return self.reply(403, {"error": "forbidden"})
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, {"error": "invalid"})
        try:
            size = int(self.headers.get("Content-Length", ""))
            if not 0 < size <= 65536 or self.headers.get("Transfer-Encoding"):
                return self.reply(413, {"error": "invalid"})
            payload = json.loads(self.rfile.read(size).decode())
        except ValueError:
            return self.reply(400, {"error": "invalid"})
        if not isinstance(payload, dict):
            return self.reply(400, {"error": "invalid"})
        if payload.get("action") == "logout":
            return self.reply(200, {"ok": True}, cookies=[_cookie(auth.SESSION), _cookie(auth.LOGIN)])
        if payload.get("action") in ("delete", "hide", "restore", "lock", "unlock"):
            self.moderation = payload["action"]
        path = payload.get("path")
        if not isinstance(path, str) or path not in article_paths():
            return self.reply(404, {"error": "not-found"})
        token = self.app.unseal(auth.SESSION, self.cookies).get("token")
        if not token:
            return self.reply(401, {"error": "unauthorized"}, cookies=[_cookie(auth.SESSION)])
        result = discussions.write(path, payload, self.installation_token(), token)
        return self.reply(200, {"ok": True, **result})
