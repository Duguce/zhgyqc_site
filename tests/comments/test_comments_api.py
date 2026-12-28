"""Exercise HTTP request parsing, authorization and redirects without live credentials."""

from http.client import HTTPResponse
from io import BytesIO, StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.parse import urlencode

from api import comments
from server.comments import auth, discussions, limits

try:
    import yaml
except ImportError:
    yaml = None

HOST = "example.org"
PATH = "blogs/one/"
SITE = "https://" + HOST


class ApplicationTests(unittest.TestCase):
    def setUp(self):
        limits._windows.clear()
        self.app = Mock(host=HOST, origin=SITE)
        self.app.installation_token.return_value = "installation"
        self.app.unseal.return_value = {}
        for mock in (patch.object(auth, "settings", return_value=self.app),
                     patch.object(comments, "article_paths", return_value={PATH})):
            mock.start()
            self.addCleanup(mock.stop)

    def request(self, *, params=None, payload=None, headers=None, raw=None):
        post = payload is not None or raw is not None
        body = raw if raw is not None else (json.dumps(payload).encode() if post else b"")
        url = "/api/comments" + ("?" + urlencode(params) if params else "")
        fields = {"Host": HOST}
        if post:
            fields.update({"Origin": SITE, "Content-Type": "application/json",
                           "Content-Length": str(len(body)), "X-Qinglan-Comments": "1"})
        fields.update(headers or {})
        query = f"{'POST' if post else 'GET'} {url} HTTP/1.1\r\n"
        query += "".join(f"{key}: {value}\r\n" for key, value in fields.items() if value is not None)
        socket, output = Mock(), BytesIO()
        socket.makefile.return_value = BytesIO(query.encode() + b"\r\n" + body)
        socket.sendall.side_effect = output.write
        comments.handler(socket, ("127.0.0.1", 1), Mock())
        socket.makefile.return_value = BytesIO(output.getvalue())
        response = HTTPResponse(socket)
        response.begin()
        self.assertEqual(response.getheader("Cache-Control"), "private, no-store")
        self.assertEqual(response.getheader("Referrer-Policy"), "no-referrer")
        return response

    def test_disabled_or_noncanonical_domain(self):
        response = self.request(params={"path": PATH}, headers={"Host": "preview.example.org"})
        self.assertEqual(response.status, 503)
        self.assertEqual(json.load(response), {"error": "disabled"})
        auth.settings.return_value = None
        self.assertEqual(self.request(params={"path": PATH}).status, 503)
        self.app.installation_token.assert_not_called()

    def test_login_and_return(self):
        self.app.start.return_value = ("https://github.com/login/oauth/authorize", "encrypted")
        response = self.request(params={"path": PATH, "action": "login"})
        self.assertEqual(response.status, 303)
        self.assertEqual(response.getheader("Location"), self.app.start.return_value[0])
        for flag in ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", "Max-Age=600"]:
            self.assertIn(flag, response.getheader("Set-Cookie"))

        self.app.unseal.return_value = {"path": PATH, "verifier": "random", "state": "expected"}
        self.app.exchange.return_value = ("session", 42)
        params = {"state": "expected", "code": "code"}
        response = self.request(params=params, headers={"Sec-Fetch-Site": "cross-site"})
        self.assertEqual(response.status, 303)
        self.app.exchange.assert_called_once_with("code", "random")
        self.assertEqual(response.getheader("Location"), "/" + PATH + "#giscus-comments")
        self.assertIn("Max-Age=0", response.getheader("Set-Cookie"))
        self.assertIn("Max-Age=42", response.getheader("Set-Cookie"))

    def test_no_open_redirect_and_invalid_state_never_exchanged(self):
        for path in ["//malicious.test", "blogs/../secret/", "blogs/unknown/", "https://example.org"]:
            self.assertEqual(self.request(params={"path": path, "action": "login"}).status, 404)
        response = self.request(params={"path": PATH, "action": "login"}, headers={"Sec-Fetch-Site": "cross-site"})
        self.assertEqual(response.status, 403)
        self.app.start.assert_not_called()
        self.app.unseal.return_value = {"path": PATH, "state": "expected"}
        self.assertEqual(self.request(params={"state": "wrong", "code": "code"}).status, 400)
        response = self.request(params={"state": "expected", "error": "cancelled", "path": "//bad"})
        self.assertEqual(response.getheader("Location"), "/" + PATH + "?comments=auth-error#giscus-comments")
        self.app.exchange.assert_not_called()

    def test_revoked_token_reads_anonymously(self):
        self.app.unseal.return_value = {"token": "expired"}
        with patch.object(discussions, "read", side_effect=[
                discussions.DiscussionError(401, "unauthorized"), {"viewer": None}]) as read:
            response = self.request(params={"path": PATH})
        self.assertEqual(response.status, 200)
        self.assertEqual(json.load(response), {"viewer": None})
        self.assertIn("Max-Age=0", response.getheader("Set-Cookie"))
        read.assert_called_with(PATH, "installation")

    def test_invalid_local_session_is_cleared_on_read_and_write(self):
        cookies = {"Cookie": auth.SESSION + "=expired"}
        with patch.object(discussions, "read", return_value={"viewer": None}):
            response = self.request(params={"path": PATH}, headers=cookies)
        self.assertEqual(response.status, 200)
        self.assertIn(auth.SESSION + "=; Max-Age=0", response.getheader("Set-Cookie"))
        response = self.request(payload={"path": PATH, "action": "comment", "body": "content"}, headers=cookies)
        self.assertEqual(response.status, 401)
        self.assertIn(auth.SESSION + "=; Max-Age=0", response.getheader("Set-Cookie"))

    def test_reject_unsafe_writes_and_bad_requests(self):
        payload = {"action": "comment", "path": PATH, "body": "draft"}
        for headers, status in [({"Origin": "https://evil.example.org"}, 403), ({"Origin": None}, 403),
                                ({"X-Qinglan-Comments": None}, 403), ({"Content-Type": "text/plain"}, 415),
                                ({"Content-Length": "10000000"}, 413)]:
            self.assertEqual(self.request(payload=payload, headers=headers).status, status)
        self.assertEqual(self.request(raw=b"invalid").status, 400)
        self.assertEqual(self.request(payload=payload).status, 401)
        self.assertEqual(self.request(payload={**payload, "path": "blogs/fake/"}).status, 404)
        self.app.installation_token.assert_not_called()

    def test_session_identity_and_logout(self):
        self.app.unseal.return_value = {"token": "reader"}
        data = {"path": PATH, "action": "comment", "body": "draft"}
        with patch.object(discussions, "write", return_value={"comment": {"id": "new"}}) as write:
            response = self.request(payload=data)
        write.assert_called_once_with(PATH, data, "installation", "reader")
        self.assertEqual(json.load(response), {"ok": True, "comment": {"id": "new"}})
        response = self.request(payload={"action": "logout"})
        self.assertIn(auth.SESSION + "=; Max-Age=0", response.getheader("Set-Cookie"))


    def test_untrusted_forwarded_header_does_not_bypass_login_limit(self):
        self.app.start.return_value = ("https://github.com/login/oauth/authorize", "encrypted")
        with patch.dict(comments.os.environ, {"VERCEL": "0"}):
            for i in range(11):
                result = self.request(params={"path": PATH, "action": "login"},
                                      headers={"X-Vercel-Forwarded-For": f"10.0.0.{i}"})
            self.assertEqual(result.status, 429)
            self.assertEqual(result.getheader("Retry-After"), "60")
        with patch.dict(comments.os.environ, {"VERCEL": "1"}):
            result = self.request(params={"path": PATH, "action": "login"},
                                  headers={"X-Vercel-Forwarded-For": "10.0.0.1"})
            self.assertEqual(result.status, 303)

    def test_page_args_are_forwarded_only_from_allowlist(self):
        with patch.object(discussions, "read", return_value={"comments": []}) as read:
            self.assertEqual(self.request(params={"path": PATH, "user_token": "fake"}).status, 400)
            read.assert_not_called()
            result = self.request(params={"path": PATH, "cursor": "abc", "sort": "newest"})
            self.assertEqual(result.status, 200)
            read.assert_called_once_with(PATH, "installation", None, cursor="abc", sort="newest")

    def test_audit_uses_only_allowed_action_status_and_fresh_opaque_response_id(self):
        self.app.unseal.return_value = {"token": "session-secret"}
        payload = {"path": PATH, "id": "private", "body": "comment text", "login": "owner"}
        ids = set()
        for action, status in [("lock", 200), ("unlock", 200), ("delete", 409),
                               ("restore", 403), ("hide", 502)]:
            error = discussions.DiscussionError(status, "forbidden") if status != 200 else None
            with patch.object(discussions, "write", return_value={}, side_effect=error), \
                    patch("sys.stdout", new_callable=StringIO) as output:
                result = self.request(payload={**payload, "action": action},
                                      headers={"X-Comment-Request-ID": "untrusted-id", "Cookie": "secret=abc"})
            request_id = result.getheader("X-Comment-Request-ID")
            self.assertRegex(request_id, r"^[0-9a-f]{24}$")
            self.assertNotIn(request_id, ids)
            ids.add(request_id)
            self.assertEqual(json.loads(output.getvalue()), {"action": action, "result": status, "request": request_id})
        with patch.object(discussions, "write", return_value={}), patch("sys.stdout", new_callable=StringIO) as output:
            for action in ("comment", "edit", "lock\ninjection"):
                result = self.request(payload={**payload, "action": action})
                self.assertIsNone(result.getheader("X-Comment-Request-ID"))
            self.assertEqual(output.getvalue(), "")

    def test_conflict_and_transient_errors_are_safe_and_distinct(self):
        self.app.unseal.return_value = {"token": "session-secret"}
        payload = {"path": PATH, "action": "edit", "id": "old", "baseVersion": "stale", "body": "text"}
        with patch.object(discussions, "write", side_effect=discussions.DiscussionError(409, "conflict")):
            result = self.request(payload=payload)
            self.assertEqual(result.status, 409)
            self.assertEqual(json.load(result), {"error": "conflict"})
        for exc, status, code in [(TimeoutError("token"), 504, "timeout"),
                                  (ConnectionError("secret"), 503, "temporary")]:
            self.app.installation_token.side_effect = exc
            with patch.object(discussions, "write") as write:
                result = self.request(payload=payload)
                write.assert_not_called()
            self.assertEqual(result.status, status)
            self.assertEqual(json.load(result), {"error": code})


@unittest.skipUnless(yaml, "Install requirements.txt for article metadata tests")
class ArticleTests(unittest.TestCase):
    def test_only_published_filenames(self):
        comments.article_paths.cache_clear()
        self.addCleanup(comments.article_paths.cache_clear)
        with TemporaryDirectory() as directory, patch.object(auth, "ROOT", Path(directory)):
            for name, extra in [("blogs/One.md", ""), ("blogs/_index.md", ""), ("blogs/hidden.md", "draft: true"),
                                ("blogs/soon.md", "publishDate: 2999-01-01"), ("blogs/past.md", "expiryDate: 2012-01-01"),
                                ("moments/Trip/index.md", "draft: false")]:
                file = Path(directory) / "content" / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text(f"---\ndate: 2010-01-01\n{extra}\n---\nbody", encoding="utf-8")
            self.assertEqual(comments.article_paths(), {PATH, "moments/trip/"})
