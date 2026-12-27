"""No GitHub traffic. Exercise the real OAuth exchange format and signed cookies."""

from base64 import urlsafe_b64encode
from datetime import datetime, timezone
from hashlib import sha256
from http.cookies import SimpleCookie
from io import BytesIO
import json
import os
from time import time
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from server.comments import auth

try:
    import jwt
    from cryptography.fernet import Fernet
    from cryptography.hazmat.primitives.asymmetric import rsa
except ImportError:
    jwt = None

PATH = "blogs/one/"


class ConfigTests(unittest.TestCase):
    def test_missing_credentials_disable_native_comments(self):
        auth.settings.cache_clear()
        self.addCleanup(auth.settings.cache_clear)
        with patch.dict(os.environ, {}, clear=True):
            self.assertIsNone(auth.settings())


@unittest.skipUnless(jwt, "Install requirements.txt for OAuth tests")
class AuthTests(unittest.TestCase):
    def setUp(self):
        self.app = auth.GitHubApp("https://example.org", "example/articles", "client", "secret",
                                  "123", "private", Fernet.generate_key().decode())

    def test_pkce_cookie_and_exchange(self):
        url, cookie = self.app.start(PATH)
        self.assertTrue(url.startswith("https://github.com/login/oauth/authorize?"))
        query = parse_qs(urlsplit(url).query)
        self.assertEqual(query["redirect_uri"], ["https://example.org/api/comments"])
        ticket = self.app.unseal(auth.LOGIN, SimpleCookie(f"{auth.LOGIN}={cookie}"))
        expected = urlsafe_b64encode(sha256(ticket["verifier"].encode()).digest()).decode().rstrip("=")
        self.assertEqual(query["code_challenge"], [expected])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["state"], [ticket["state"]])
        self.assertNotIn("secret", query)
        self.assertNotIn(ticket["verifier"], url)

        tokens = {"access_token": "temporary-access", "expires_in": 75, "token_type": "bearer",
                  "refresh_token": "never-keep"}
        with patch.object(auth, "urlopen", return_value=BytesIO(json.dumps(tokens).encode())) as fetch:
            session, ttl = self.app.exchange("user-code", ticket["verifier"])
        request = fetch.call_args.args[0]
        self.assertEqual(request.full_url, "https://github.com/login/oauth/access_token")
        form = parse_qs(request.data.decode())
        self.assertEqual(form["code_verifier"], [ticket["verifier"]])
        self.assertEqual(form["client_secret"], ["secret"])
        self.assertEqual(form["code"], ["user-code"])
        self.assertEqual(ttl, 75)
        self.assertNotIn("temporary-access", session)
        cookies = SimpleCookie(f"{auth.SESSION}={session}")
        claims = self.app.unseal(auth.SESSION, cookies)
        self.assertEqual(claims["token"], "temporary-access")
        self.assertNotIn("never-keep", str(claims))
        with patch.object(auth, "time", return_value=time() + 80):
            self.assertFalse(self.app.unseal(auth.SESSION, cookies))

    def test_swapped_expired_and_tampered_tickets(self):
        _, ticket = self.app.start(PATH)
        self.assertFalse(self.app.unseal(auth.SESSION, SimpleCookie(f"{auth.SESSION}={ticket}")))
        self.assertFalse(self.app.unseal(auth.LOGIN, SimpleCookie(f"{auth.LOGIN}={ticket[:-8]}")))
        cookies = SimpleCookie(f"{auth.LOGIN}={ticket}")
        with patch.object(auth, "time", return_value=time() + 601):
            self.assertFalse(self.app.unseal(auth.LOGIN, cookies))

    def test_scoped_installation_token_and_cache(self):
        self.app.private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        expires = datetime.fromtimestamp(time() + 3600, timezone.utc).isoformat()
        response = {"token": "installation", "expires_at": expires}
        with patch.object(auth, "urlopen", return_value=BytesIO(json.dumps(response).encode())) as fetch:
            self.assertEqual(self.app.installation_token(), "installation")
            self.assertEqual(self.app.installation_token(), "installation")
            fetch.assert_called_once()
        request = fetch.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.github.com/app/installations/123/access_tokens")
        self.assertEqual(json.loads(request.data), {
            "repositories": ["articles"], "permissions": {"discussions": "write"},
        })
        signature = request.get_header("Authorization").split()[1]
        claims = jwt.decode(signature, self.app.private_key.public_key(), algorithms=["RS256"])
        self.assertEqual(claims["iss"], "client")
        self.assertLessEqual(claims["exp"] - claims["iat"], 600)
