from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from scripts.site import check_content_links as links


class ContentLinks(TestCase):
    def setUp(self):
        site = TemporaryDirectory()
        self.addCleanup(site.cleanup)
        self.root = Path(site.name).resolve()
        (self.root / "index.html").write_text('<div class="pub-item"><a href="/sub/p.pdf">Poster</a></div>')
        (self.root / "p.pdf").write_bytes(b"pdf")
        self.article = self.root / "blogs/one/index.html"
        self.article.parent.mkdir(parents=True)

    def check(self, body, offline=False):
        self.article.write_text(f'<div class="scholar-body__content">{body}</div>')
        message = StringIO()
        with redirect_stdout(message):
            status = links.audit(self.root, "https://site.example/sub", offline)
        return status, message.getvalue()

    @patch.object(links, "probe")
    def test_local_scope_and_subpath(self, probe):
        (self.article.parent / "fig.png").touch()
        body = ('<div><img src="fig.png" srcset="fig.png 1x, fig.png 2x" data-full-src="fig.png"></div>'
                '<a href="https://external.example/"></a></div><div><a href="/missing-nav"></a>')
        self.assertEqual(self.check(body, offline=True)[0], 0)
        probe.assert_not_called()
        (self.root / "p.pdf").unlink()
        status, message = self.check('<img src="fig.png" data-full-src="missing.png">'
                                     '<a href="/sub/%2e%2e/outside"></a><a href="/outside"></a>')
        self.assertEqual(status, 1)
        self.assertIn("4 broken", message)
        self.assertIn("missing.png", message)
        self.assertIn("p.pdf", message)

    @patch.object(links, "request")
    def test_external_deduplication_and_redaction(self, request):
        request.return_value = (410, None, "")
        url = "https://external.example/file?token=secret"
        status, message = self.check(f'<a href="{url}"></a><a href="{url}#anchor"></a>')
        self.assertEqual(status, 1)
        self.assertNotIn("secret", message)
        self.assertIn("BROKEN HTTP 410 external.example", message)
        self.assertEqual([c.args[1] for c in request.call_args_list], ["HEAD", "GET"])

    @patch.object(links, "request")
    def test_inconclusive_and_rejected_head(self, request):
        body = '<img src="https://img.example/picture">'
        request.side_effect = [(404, None, ""), (200, None, "image/png")]
        self.assertIn("0 inconclusive", self.check(body)[1])
        for response in [(429, None, ""), (503, None, ""), (200, None, "text/html"), TimeoutError()]:
            request.side_effect = [response]
            status, message = self.check(body)
            self.assertEqual(status, 0)
            self.assertIn("1 inconclusive", message)

    @patch.object(links, "HTTPConnection")
    @patch.object(links.socket, "getaddrinfo")
    def test_disallow_private_destinations_and_nonstandard_ports(self, resolve, connection):
        resolve.return_value = [(None, None, None, None, ("127.0.0.1", 80))]
        for url in ("https://host.example:8000", "http://user:secret@example.com", "http://local.example"):
            self.assertEqual(links.probe((url, False))[0], "WARN")
            self.assertEqual(links.probe((url, False), allow_fake_ip=True)[0], "WARN")
        connection.assert_not_called()

    @patch.object(links.ssl, "create_default_context")
    @patch.object(links, "HTTPConnection")
    @patch.object(links.socket, "getaddrinfo")
    def test_synthetic_dns_requires_https_hostname_and_opt_in(self, resolve, connection, context):
        resolve.return_value = [(None, None, None, None, ("198.18.1.193", 443))]
        target = ("https://paper.example/图%20A?id=a&ref=b#fragment", False)
        self.assertIn("synthetic DNS", links.probe(target)[1])
        for url in ("http://paper.example/", "https://198.18.1.193/"):
            self.assertIn("synthetic DNS", links.probe((url, False), allow_fake_ip=True)[1])
        connection.assert_not_called()
        conn = connection.return_value
        conn.getresponse.return_value.__enter__.return_value.status = 200
        self.assertEqual(links.probe(target, allow_fake_ip=True)[0], "OK")
        connection.assert_called_once_with("198.18.1.193", 443, timeout=6)
        self.assertEqual(context.return_value.wrap_socket.call_args.kwargs["server_hostname"], "paper.example")
        self.assertEqual(conn.request.call_args.kwargs["headers"]["Host"], "paper.example")
        self.assertEqual(conn.request.call_args.args, ("HEAD", "/%E5%9B%BE%20A?id=a&ref=b"))

    @patch.object(links, "request")
    def test_redirects_are_bounded(self, request):
        request.return_value = (302, "/loop", "")
        self.assertEqual(links.probe(("https://host.example", False))[0], "WARN")
        self.assertEqual(request.call_count, 4)
