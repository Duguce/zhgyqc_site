"""GitHub App credentials and short-lived, browser-bound OAuth sessions."""

from base64 import urlsafe_b64encode
from datetime import datetime
from functools import lru_cache
from hashlib import sha256
import json
import os
from pathlib import Path
import secrets
from threading import Lock
from time import time
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
LOGIN_TTL = 600
SESSION_TTL = 8 * 3600
LOGIN = "__Host-ql-login"
SESSION = "__Host-ql-session"


@lru_cache(maxsize=1)
def site_config():
    try:
        import tomllib
    except ImportError:
        import tomli as tomllib
    with (ROOT / "config.toml").open("rb") as source:
        return tomllib.load(source)


@lru_cache(maxsize=1)
def settings():
    """Leave Giscus in charge when the GitHub App isn't installed."""
    names = ("CLIENT_ID", "CLIENT_SECRET", "INSTALLATION_ID", "PRIVATE_KEY", "SESSION_KEY")
    values = [os.environ.get("COMMENTS_" + key, "").strip() for key in names]
    if not all(values):
        return None
    site = site_config()
    config = site["params"]["giscus"]
    if not config.get("native") or not config.get("enabled", True) or config.get("mapping") != "pathname":
        return None
    return GitHubApp(site["baseURL"].rstrip("/"), config["repo"], *values)


def _post(url, data, bearer=None):
    request = Request(url, data=data, headers={
        "Accept": "application/json",
        "Content-Type": "application/json" if bearer else "application/x-www-form-urlencoded",
        "User-Agent": "Qinglan-Comments",
    })
    if bearer:
        request.add_unredirected_header("Authorization", "Bearer " + bearer)
    with urlopen(request, timeout=5) as response:
        result = json.load(response)
    if not isinstance(result, dict) or result.get("error"):
        raise ValueError("GitHub authorization failed")
    return result


class GitHubApp:
    def __init__(self, origin, repo, client_id, secret, installation_id, private_key, session_key):
        from cryptography.fernet import Fernet

        self.origin = origin
        self.host = urlsplit(origin).netloc
        if not self.host or origin != "https://" + self.host or not installation_id.isdecimal():
            raise ValueError("Invalid GitHub App configuration")
        self.callback = origin + "/api/comments"
        self.repo = repo.split("/")[-1]
        self.client_id = client_id
        self.secret = secret
        self.installation_id = installation_id
        self.private_key = private_key.replace("\\n", "\n")
        self.cipher = Fernet(session_key.encode())
        self.lock = Lock()
        self._expires = 0

    def _seal(self, name, ttl, **data):
        payload = {"purpose": name, "expires": int(time()) + ttl, **data}
        return self.cipher.encrypt(json.dumps(payload).encode()).decode()

    def unseal(self, name, cookies):
        from cryptography.fernet import InvalidToken

        if name not in cookies:
            return {}
        ttl = LOGIN_TTL if name == LOGIN else SESSION_TTL
        try:
            raw = self.cipher.decrypt(cookies[name].value.encode(), ttl=ttl)
        except InvalidToken:
            return {}
        payload = json.loads(raw)
        if payload["purpose"] != name or payload["expires"] <= time():
            return {}
        return payload

    def start(self, path):
        state = secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(32)
        challenge = urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")
        params = urlencode({
            "client_id": self.client_id, "redirect_uri": self.callback, "state": state,
            "code_challenge": challenge, "code_challenge_method": "S256",
        })
        ticket = self._seal(LOGIN, LOGIN_TTL, path=path, state=state, verifier=verifier)
        return "https://github.com/login/oauth/authorize?" + params, ticket

    def exchange(self, code, verifier):
        params = urlencode({
            "client_id": self.client_id, "client_secret": self.secret, "code": code,
            "redirect_uri": self.callback, "code_verifier": verifier,
        })
        result = _post("https://github.com/login/oauth/access_token", params.encode())
        ttl = min(SESSION_TTL, int(result.get("expires_in", SESSION_TTL)))
        if ttl <= 0 or not result.get("access_token") or result.get("token_type", "").lower() != "bearer":
            raise ValueError("Invalid OAuth response")
        # Keep only a short-lived user token, never the long-lived refresh token.
        return self._seal(SESSION, ttl, token=result["access_token"]), ttl

    def installation_token(self):
        """One limited installation token per warm worker. Never used to impersonate a reader."""
        import jwt

        with self.lock:
            now = int(time())
            if now >= self._expires:
                claims = {"iat": now - 60, "exp": now + 540, "iss": self.client_id}
                try:
                    signature = jwt.encode(claims, self.private_key, algorithm="RS256")
                except jwt.PyJWTError as exc:
                    raise ValueError("Invalid GitHub App key") from exc
                url = f"https://api.github.com/app/installations/{self.installation_id}/access_tokens"
                scope = {"repositories": [self.repo], "permissions": {"discussions": "write"}}
                result = _post(url, json.dumps(scope).encode(), signature)
                expiry = datetime.fromisoformat(result["expires_at"].replace("Z", "+00:00"))
                self._token = result["token"]
                self._expires = expiry.timestamp() - 60
            return self._token
