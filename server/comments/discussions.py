"""Read Giscus discussions. Readers always act with their own GitHub permissions."""

from collections import OrderedDict
from concurrent.futures import Future
from functools import lru_cache
from hashlib import sha256
from http.client import HTTPException
import json
from pathlib import Path
import re
from secrets import compare_digest
from threading import Lock
from time import monotonic
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from . import limits, queries
from .auth import site_config
from .limits import DiscussionError


def upstream_error(error, *, as_user=False, mutation=False):
    """Only expose stable codes. A lost write response requires reconciliation."""
    if isinstance(error, HTTPError):
        headers = error.headers or {}
        if error.code == 429 or headers.get("X-RateLimit-Remaining") == "0" or (
                error.code == 403 and headers.get("Retry-After")):
            return DiscussionError(429, "limit")
        if error.code == 401 and as_user:
            return DiscussionError(401, "unauthorized")
        if error.code == 403 and as_user:
            return DiscussionError(403, "forbidden")
        if error.code < 500 and error.code != 408:
            return DiscussionError(502, "unavailable")
    if mutation:
        return DiscussionError(502, "uncertain")
    if (isinstance(getattr(error, "reason", error), TimeoutError) or
            isinstance(error, HTTPError) and error.code in (408, 504)):
        return DiscussionError(504, "timeout")
    return DiscussionError(503, "temporary")


def _graphql(token, query, *, as_user=False, **variables):
    request = Request("https://api.github.com/graphql",
                      data=json.dumps({"query": query, "variables": variables}).encode(),
                      headers={"Content-Type": "application/json", "User-Agent": "Qinglan-Comments"})
    request.add_unredirected_header("Authorization", f"Bearer {token}")
    # Never retry mutations, including when the response gets lost.
    mutation = query.lstrip().startswith("mutation ")
    failure = "uncertain" if mutation else "unavailable"
    for attempt in range(2):
        try:
            with urlopen(request, timeout=5) as response:
                result = json.load(response)
            break
        except (OSError, HTTPException) as error:
            public = upstream_error(error, as_user=as_user, mutation=mutation)
            if attempt or mutation or public.status == 429 or getattr(error, "code", None) not in (502, 503, 504):
                raise public from None
        except ValueError:
            raise DiscussionError(502, failure) from None

    if not isinstance(result, dict):
        raise DiscussionError(502, failure)
    errors = result.get("errors") or []
    data = result.get("data")
    if errors or not isinstance(data, dict) or not data:
        # Errors from nested selections can accompany a successful mutation.
        if mutation and isinstance(data, dict) and any(data.values()):
            raise DiscussionError(502, "uncertain")
        if not isinstance(errors, list):
            raise DiscussionError(502, failure)
        for error in errors:
            if not isinstance(error, dict):
                continue
            if error.get("type") == "RATE_LIMITED":
                raise DiscussionError(429, "limit")
            if error.get("type") == "FORBIDDEN" and as_user:
                raise DiscussionError(403, "forbidden")
            if error.get("type") == "NOT_FOUND" and error.get("path") == ["node"]:
                raise DiscussionError(404, "not-found")
            if not mutation and error.get("type") in ("INTERNAL", "SERVICE_UNAVAILABLE"):
                raise DiscussionError(503, "temporary")
        raise DiscussionError(502, failure)
    return data


def _config():
    return site_config()["params"]["giscus"]


@lru_cache(maxsize=1)
def _index():
    """Only speed up a lookup. A live query must validate every hint."""
    try:
        value = json.loads(Path(__file__).with_name("index.json").read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def _viewer(data, signed_in):
    if not signed_in:
        return None
    viewer = data.get("viewer")
    if not viewer or not viewer.get("login"):
        raise DiscussionError(401, "unauthorized")
    return viewer


def _owner(viewer):
    return bool(viewer and viewer["login"].casefold() == _config()["repo"].split("/")[0].casefold())


def topic_pages(token, signed_in=False, *, timeout=7):
    """Walk exact category results. Incomplete scans can never create topics."""
    config = _config()
    cursor, seen = None, set()
    deadline = monotonic() + timeout
    while True:
        data = _graphql(token, queries.TOPICS, as_user=signed_in, signedIn=signed_in,
                        repo=config["repoId"], category=config["categoryId"], cursor=cursor)
        repo = data["node"]
        if not repo or repo["isPrivate"]:
            raise DiscussionError(502, "unavailable")
        topics = repo["discussions"]
        yield _viewer(data, signed_in), topics["nodes"]
        if not topics["pageInfo"]["hasNextPage"]:
            return
        cursor = topics["pageInfo"]["endCursor"]
        if not cursor or cursor in seen or monotonic() > deadline:
            raise DiscussionError(502, "unavailable")
        seen.add(cursor)


def _matches(node, path):
    return bool(node and node.get("title") == path and
                node["repository"]["id"] == _config()["repoId"] and not node["repository"]["isPrivate"]
                and node["category"]["id"] == _config()["categoryId"])


def _topic(path, token, signed_in, *, page=None, scan=False):
    """A valid index hit loads data and permissions in one GraphQL request."""
    def fetch(identifier):
        query, args = (queries.TOPIC, {}) if page is None else page
        data = _graphql(token, query, as_user=signed_in, signedIn=signed_in, id=identifier, **args)
        return _viewer(data, signed_in), data["node"]

    hint = None if scan else _index().get(path)
    identifier = hint.get("id") if isinstance(hint, dict) else None
    if isinstance(identifier, str) and identifier:
        try:
            viewer, node = fetch(identifier)
            if _matches(node, path):
                return viewer, node
        except DiscussionError as error:
            if error.status != 404:
                raise

    # Full title equality matches the existing pathname convention, even
    # immediately after creation when GitHub's fuzzy search is not up to date.
    for viewer, topics in topic_pages(token, signed_in):
        for topic in topics:
            if topic["title"] != path:
                continue
            if page is not None:
                viewer, topic = fetch(topic["id"])
                if not _matches(topic, path):
                    raise DiscussionError(404, "not-found")
            return viewer, topic
    return viewer, None


def _reactions(node, signed_in):
    return [
        {"content": group["content"], "count": group["reactors"]["totalCount"],
         "viewerHasReacted": signed_in and group["viewerHasReacted"]}
        for group in node["reactionGroups"] or [] if group["reactors"]["totalCount"]
    ]


def _cursor(page, newest=False):
    info = page["pageInfo"]
    if newest:
        return info["startCursor"] if info["hasPreviousPage"] else None
    return info["endCursor"] if info["hasNextPage"] else None


def _visible(node, admin):
    # Only the moderator receives a placeholder to undo a hide. The original
    # body and reactions stay off the wire even for that moderator.
    return not node["deletedAt"] and (not node["isMinimized"] or
                                     (admin and node["viewerCanUnminimize"]))


def _version(node):
    # Reactions can change updatedAt without changing the author's text.
    revision = [node["id"], node["lastEditedAt"], node["body"]]
    return sha256(json.dumps(revision, separators=(",", ":")).encode()).hexdigest()


def _post(node, viewer, admin):
    author = node["author"] or {"login": "ghost", "avatar": ""}
    hidden = node["isMinimized"]
    signed_in = bool(viewer)
    post = {
        **{key: node[key] for key in ("id", "url", "createdAt", "updatedAt", "lastEditedAt")},
        "body": "" if hidden else node["body"], "hidden": hidden,
        "login": author["login"], "avatar": author["avatar"],
        "canEdit": signed_in and not hidden and node["viewerDidAuthor"] and node["viewerCanUpdate"],
        "canDelete": signed_in and (admin or node["viewerDidAuthor"]) and node["viewerCanDelete"],
        "canHide": admin and node["viewerCanUnminimize" if hidden else "viewerCanMinimize"],
        "reactions": [] if hidden else _reactions(node, signed_in),
        "parentId": (node.get("replyTo") or {}).get("id"),
        "replies": [],
    }
    if post["canEdit"]:
        post["version"] = _version(node)
    if "replies" in node:
        page = node["replies"]
        post["replyCount"] = page["totalCount"]
        post["replyCursor"] = _cursor(page)
        post["replies"] = [_post(r, viewer, admin) for r in page["nodes"] if _visible(r, admin)]
    return post


def _discussion(topic, viewer, admin):
    return {
        **{key: topic[key] for key in ("id", "url", "locked")},
        "canLock": admin and topic["viewerCanUpdate"],
        "reactions": _reactions(topic, bool(viewer)),
    }


def _target(token, query, identifier, topic, *, signed_in, **kwargs):
    node = _graphql(token, query, as_user=signed_in, id=identifier, **kwargs)["node"]
    if (not node or (node.get("discussion") or {}).get("id") != topic["id"] or node["deletedAt"]):
        raise DiscussionError(404, "not-found")
    return node


def _load(path, token, signed_in, newest, cursor, parent, focus):
    if parent or focus:
        viewer, topic = _topic(path, token, signed_in)
        if not topic:
            raise DiscussionError(404, "not-found")
        admin = _owner(viewer)
        if parent:
            root = _target(token, queries.replies(newest), parent, topic, signed_in=signed_in, cursor=cursor)
            if root["replyTo"] or not _visible(root, admin):
                raise DiscussionError(404, "not-found")
            replies = root["replies"]
            nodes = reversed(replies["nodes"]) if newest else replies["nodes"]
            return {"viewer": viewer, "totalCount": replies["totalCount"], "nextCursor": _cursor(replies, newest),
                    "replies": [_post(r, viewer, admin) for r in nodes if _visible(r, admin)]}

        target = _target(token, queries.FOCUS, focus, topic, signed_in=signed_in)
        root = target.get("root") or target
        if not _visible(root, admin) or not _visible(target, admin):
            raise DiscussionError(404, "not-found")
        post = _post(root, viewer, admin)
        if root is not target and not any(r["id"] == target["id"] for r in post["replies"]):
            post["replies"].append(_post(target, viewer, admin))
        return {"viewer": viewer, "comments": [post]}

    page = (queries.comments(newest), {"cursor": cursor})
    viewer, topic = _topic(path, token, signed_in, page=page)
    result = {"viewer": viewer, "discussion": None, "comments": [], "totalCount": 0,
              "nextCursor": None, "truncated": False}
    if not topic:
        return result
    admin = _owner(viewer)
    comments = topic["comments"]
    result.update(discussion=_discussion(topic, viewer, admin), totalCount=comments["totalCount"],
                  nextCursor=_cursor(comments, newest))
    remaining = 2_000_000
    for item in (reversed(comments["nodes"]) if newest else comments["nodes"]):
        if not _visible(item, admin):
            continue
        post = _post(item, viewer, admin)
        remaining -= len(json.dumps(post))
        if remaining < 0:
            result.update(truncated=True, nextCursor=None)
            break
        result["comments"].append(post)
    return result


_public = OrderedDict()
_loading = {}
_cache_lock = Lock()
_create_lock = Lock()
_edit_locks = [Lock() for _ in range(32)]


def _invalidate(path):
    with _cache_lock:
        for newest in (False, True):
            _public.pop((path, newest), None)
            # A pre-write request cannot repopulate the cache after a mutation.
            _loading.pop((path, newest), None)


def _valid_id(value):
    return isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_+/=:-]{1,200}", value)


def read(path, installation_token, user_token=None, *, sort="oldest", cursor=None, parent=None, focus=None):
    """Only anonymous first pages are cached or shared among concurrent requests."""
    if (sort not in ("oldest", "newest") or (cursor is not None and
            not re.fullmatch(r"[a-zA-Z0-9_+/=:-]{1,512}", cursor)) or
            any(value is not None and not _valid_id(value) for value in (parent, focus)) or
            (focus and (parent or cursor))):
        raise DiscussionError(400, "invalid")
    newest = sort == "newest"
    if user_token or cursor or parent or focus:
        return _load(path, user_token or installation_token, bool(user_token), newest, cursor, parent, focus)

    key = (path, newest)
    with _cache_lock:
        cached = _public.get(key)
        if cached and cached[0] > monotonic():
            return cached[1]
        pending = _loading.get(key)
        if not pending:
            request = _loading[key] = Future()
    if pending:
        return pending.result()
    try:
        result = _load(path, installation_token, False, newest, None, None, None)
        with _cache_lock:
            if _loading.get(key) is request:
                _public[key] = (monotonic() + 30, result)
                if len(_public) > 16:
                    _public.popitem(last=False)
        request.set_result(result)
        return result
    except Exception as exc:
        request.set_exception(exc)
        raise
    finally:
        with _cache_lock:
            if _loading.get(key) is request:
                del _loading[key]


_REACTIONS = ("THUMBS_UP", "THUMBS_DOWN", "LAUGH", "HOORAY", "CONFUSED", "HEART", "ROCKET", "EYES")
_REASONS = ("OFF_TOPIC", "SPAM", "OUTDATED", "RESOLVED", "LOW_QUALITY", "DUPLICATE", "ABUSE")


def _mutate(token, operation, selection, **values):
    # Only fixed operation and selection strings are interpolated.
    input_type = operation[:1].upper() + operation[1:] + "Input!"
    query = f"mutation ($input: {input_type}) {{ {operation}(input: $input) {{ {selection} }} }}"
    result = _graphql(token, query, as_user=operation != "createDiscussion", input=values)
    if not isinstance(result.get(operation), dict) or not result[operation]:
        raise DiscussionError(502, "uncertain")
    return result[operation]


def _create_if_missing(path, installation_token):
    with _create_lock:
        _, topic = _topic(path, installation_token, False, scan=True)
        if topic:
            return topic
        site = site_config()
        config = _config()
        created = _mutate(installation_token, "createDiscussion", "discussion { id }",
                          repositoryId=config["repoId"], categoryId=config["categoryId"],
                          title=path, body=site["baseURL"].rstrip("/") + "/" + path)["discussion"]
        # Other instances don't share this lock. Prefer the first exact match.
        _, first = _topic(path, installation_token, False, scan=True)
        return first or {"id": created["id"], "locked": False}


def _check_payload(payload):
    action, body, target = payload.get("action"), payload.get("body"), payload.get("id")
    if action not in ("comment", "reply", "edit", "react", "delete", "hide", "restore", "lock", "unlock"):
        raise DiscussionError(400, "invalid")
    if action != "comment" and not _valid_id(target):
        raise DiscussionError(400, "invalid")
    if action == "react":
        if payload.get("reaction") not in _REACTIONS or not isinstance(payload.get("active"), bool):
            raise DiscussionError(400, "invalid")
    elif action in ("comment", "reply", "edit"):
        if (not isinstance(body, str) or not body.strip() or len(body) > 10000 or
                re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]", body)):
            raise DiscussionError(400, "invalid")
    elif action == "hide" and payload.get("classifier", "OFF_TOPIC") not in _REASONS:
        raise DiscussionError(400, "invalid")
    return action, body, target


def _require(allowed):
    if not allowed:
        raise DiscussionError(403, "forbidden")


def _comment_target(token, target, topic, action):
    node = _target(token, queries.TARGET, target, topic, signed_in=True, editing=action == "edit")
    parent = node["replyTo"] or {}
    if ((node["isMinimized"] and action != "restore") or parent.get("isMinimized") or
            parent.get("deletedAt")):
        raise DiscussionError(404, "not-found")
    return node


def _write(path, payload, installation_token, token):
    action, body, target = _check_payload(payload)
    viewer, topic = _topic(path, token, True)
    admin = _owner(viewer)
    login = viewer["login"].casefold()
    bucket = {"reply": "comment", "comment": "comment", "edit": "edit", "react": "react"}
    limits.check(bucket.get(action, "moderate"), login)
    if not topic and action == "comment":
        topic = _create_if_missing(path, installation_token)
    if not topic:
        raise DiscussionError(404, "not-found")

    if action in ("lock", "unlock"):
        _require(target == topic["id"] and admin and topic["viewerCanUpdate"])
        locked = action == "lock"
        if locked != topic["locked"]:
            record = "lockedRecord" if locked else "unlockedRecord"
            result = _mutate(token, action + "Lockable", record + " { locked }", lockableId=target)
            if not isinstance(result.get(record), dict) or result[record].get("locked") is not locked:
                raise DiscussionError(502, "uncertain")
        return {}
    if topic["locked"]:
        raise DiscussionError(403, "locked")

    selection = "comment { " + queries.POST + " }"
    if action == "edit":
        # GitHub has no conditional update field. Serialize the live check and
        # update for concurrent edits in this worker, with bounded lock storage.
        with _edit_locks[hash(target) % len(_edit_locks)]:
            node = _comment_target(token, target, topic, action)
            _require(node["viewerDidAuthor"] and node["viewerCanUpdate"])
            base = payload.get("baseVersion")
            if not isinstance(base, str) or not base.isascii() or not compare_digest(base, _version(node)):
                raise DiscussionError(409, "conflict")
            result = _mutate(token, "updateDiscussionComment", selection, commentId=target, body=body)
            return _changed_post(result.get("comment"), viewer, admin)

    node = topic
    if action != "comment" and not (action == "react" and target == topic["id"]):
        node = _comment_target(token, target, topic, action)

    if action == "delete":
        _require((admin or node["viewerDidAuthor"]) and node["viewerCanDelete"])
        if node["replies"]["totalCount"]:
            raise DiscussionError(409, "has-replies")
        # The deleted comment itself can be null in the response.
        _mutate(token, "deleteDiscussionComment", "clientMutationId", id=target)
        return {}
    if action == "react":
        _require(node["viewerCanReact"])
        operation = "addReaction" if payload["active"] else "removeReaction"
        result = _mutate(token, operation, "subject { " + queries.REACTIONS + " }",
                         subjectId=target, content=payload["reaction"])
        try:
            return {"reactions": _reactions(result["subject"], True)}
        except (KeyError, TypeError):
            raise DiscussionError(502, "uncertain") from None

    # Return just the changed comment so the client can patch its current page.
    if action in ("hide", "restore"):
        hiding = action == "hide"
        _require(admin and node["isMinimized"] != hiding and
                 node["viewerCanMinimize" if hiding else "viewerCanUnminimize"])
        args = {"subjectId": target}
        if hiding:
            args["classifier"] = payload.get("classifier", "OFF_TOPIC")
        field = "minimizedComment" if hiding else "unminimizedComment"
        op = "minimizeComment" if hiding else "unminimizeComment"
        result = _mutate(token, op, field + " { ... on DiscussionComment { " + queries.POST + " } }", **args)
        changed = result.get(field)
        if not isinstance(changed, dict) or changed.get("isMinimized") is not hiding:
            raise DiscussionError(502, "uncertain")
    else:
        values = {"discussionId": topic["id"], "body": body}
        if action == "reply":
            values["replyToId"] = (node["replyTo"] or {}).get("id", target)
        limits.reserve_post(login, path, values.get("replyToId"), body)
        changed = _mutate(token, "addDiscussionComment", selection, **values).get("comment")
    return _changed_post(changed, viewer, admin)


def _changed_post(changed, viewer, admin):
    try:
        return {"comment": _post(changed, viewer, admin)}
    except (KeyError, TypeError):
        raise DiscussionError(502, "uncertain") from None


def write(path, payload, installation_token, user_token):
    """Only the installation can create missing threads. Never post as the app."""
    if not user_token:
        raise DiscussionError(401, "unauthorized")
    try:
        result = _write(path, payload, installation_token, user_token)
    except DiscussionError as error:
        if error.status >= 500:
            _invalidate(path)
        raise
    _invalidate(path)
    return result
