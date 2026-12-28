"""Small per-worker guardrails. Edge limits still protect across workers."""

from collections import OrderedDict, deque
from hashlib import sha256
from threading import Lock
from time import monotonic


class DiscussionError(Exception):
    """A public error code. Never forward upstream GraphQL messages or tokens."""

    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


# Entries never contain tokens, comment bodies, usernames or IP addresses.
_windows = OrderedDict()
_seen = OrderedDict()
_lock = Lock()
_per_minute = {"read": 60, "login": 10, "comment": 5, "edit": 10, "react": 30, "moderate": 10}


def check(bucket, identity):
    key = (bucket, sha256(identity.encode()).digest())
    with _lock:
        now = monotonic()
        hits = _windows.setdefault(key, deque())
        while hits and hits[0] <= now - 60:
            hits.popleft()
        if len(hits) >= _per_minute[bucket]:
            raise DiscussionError(429, "limit")
        hits.append(now)
        _windows.move_to_end(key)
        if len(_windows) > 4096:
            _windows.popitem(last=False)


def reserve_post(login, path, parent, body):
    """Reserve before writing, including while the upstream outcome is uncertain."""
    key = sha256("\0".join((login, path, parent or "", body.strip())).encode()).digest()
    with _lock:
        now = monotonic()
        if _seen.get(key, 0) > now:
            raise DiscussionError(409, "duplicate")
        _seen[key] = now + 60
        _seen.move_to_end(key)
        if len(_seen) > 1024:
            _seen.popitem(last=False)
