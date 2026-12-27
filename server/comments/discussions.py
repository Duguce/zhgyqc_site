"""Read Giscus threads and write as the signed-in GitHub user."""

from collections import OrderedDict
from http.client import HTTPException
import json
from threading import Lock
from time import monotonic
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from .auth import site_config


class DiscussionError(Exception):
    """A public error code. Never forward upstream GraphQL messages or tokens."""

    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


def _graphql(token, query, *, as_user=False, **variables):
    request = Request("https://api.github.com/graphql",
                      data=json.dumps({"query": query, "variables": variables}).encode(),
                      headers={"Content-Type": "application/json", "User-Agent": "Qinglan-Comments"})
    request.add_unredirected_header("Authorization", f"Bearer {token}")
    try:
        with urlopen(request, timeout=5) as response:
            result = json.load(response)
    except HTTPError as error:
        if error.code == 401 and as_user:
            raise DiscussionError(401, "unauthorized") from None
        if error.code == 429 or (error.headers or {}).get("X-RateLimit-Remaining") == "0":
            raise DiscussionError(429, "limit") from None
        raise DiscussionError(502, "unavailable") from None
    except (OSError, HTTPException, ValueError):
        raise DiscussionError(502, "unavailable") from None

    if not isinstance(result, dict):
        raise DiscussionError(502, "unavailable")
    errors = result.get("errors") or []
    if errors or not result.get("data"):
        for error in errors:
            if not isinstance(error, dict):
                continue
            if error.get("type") == "RATE_LIMITED":
                raise DiscussionError(429, "limit")
            if error.get("type") == "FORBIDDEN" and as_user:
                raise DiscussionError(403, "forbidden")
        raise DiscussionError(502, "unavailable")
    return result["data"]


_TOPICS = """
query Topics($repo: ID!, $category: ID!, $cursor: String, $signedIn: Boolean!) {
  viewer @include(if: $signedIn) { login avatar: avatarUrl(size: 80) }
  node(id: $repo) {
    ... on Repository {
      isPrivate
      discussions(first: 100, after: $cursor, categoryId: $category,
                  orderBy: {field: CREATED_AT, direction: ASC}) {
        pageInfo { hasNextPage endCursor }
        nodes { id title url locked viewerCanReact }
      }
    }
  }
}
"""


def _topic(path, token, signed_in):
    # Giscus maps pathname to the title, excluding the initial slash. Search is
    # fuzzy and eventually consistent, so compare exact titles in this category.
    config = site_config()["params"]["giscus"]
    cursor = None
    for _ in range(5):
        data = _graphql(token, _TOPICS, as_user=signed_in, signedIn=signed_in,
                        repo=config["repoId"], category=config["categoryId"], cursor=cursor)
        repo = data["node"]
        if not repo or repo["isPrivate"]:
            raise DiscussionError(502, "unavailable")
        viewer = data.get("viewer") if signed_in else None
        if signed_in and not viewer:
            raise DiscussionError(401, "unauthorized")
        topics = repo["discussions"]
        for topic in topics["nodes"]:
            if topic["title"] == path:
                return viewer, topic
        if not topics["pageInfo"]["hasNextPage"]:
            return viewer, None
        cursor = topics["pageInfo"]["endCursor"]
    # An incomplete listing is not evidence that a new topic is needed.
    raise DiscussionError(502, "unavailable")


_POST = """
fragment Reactions on Reactable {
  reactionGroups { content viewerHasReacted reactors(first: 1) { totalCount } }
}
fragment Post on DiscussionComment {
  id body url createdAt updatedAt lastEditedAt isMinimized deletedAt
  author { login avatar: avatarUrl(size: 80) }
  viewerCanUpdate viewerDidAuthor
  ...Reactions
}
"""
_COMMENTS = _POST + """
query Comments($id: ID!, $cursor: String) {
  node(id: $id) {
    ... on Discussion {
      ...Reactions
      comments(first: 25, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          ...Post
          replies(first: 8) {
            pageInfo { hasNextPage endCursor }
            nodes { ...Post }
          }
        }
      }
    }
  }
}
"""
_REPLIES = _POST + """
query Replies($id: ID!, $cursor: String) {
  node(id: $id) {
    ... on DiscussionComment {
      replies(first: 50, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes { ...Post }
      }
    }
  }
}
"""


def _reactions(node, signed_in):
    return [
        {"content": group["content"], "count": group["reactors"]["totalCount"],
         "viewerHasReacted": signed_in and group["viewerHasReacted"]}
        for group in node["reactionGroups"] or [] if group["reactors"]["totalCount"]
    ]


def _post(node, signed_in):
    author = node["author"] or {"login": "ghost", "avatar": ""}
    return {
        **{key: node[key] for key in ("id", "body", "url", "createdAt", "updatedAt", "lastEditedAt")},
        "login": author["login"], "avatar": author["avatar"],
        "canEdit": signed_in and node["viewerDidAuthor"] and node["viewerCanUpdate"],
        "reactions": _reactions(node, signed_in),
        "replies": [],
    }


def _thread(topic, token, signed_in):
    # Bound work for deeply active threads. The frontend links to the full
    # discussion on GitHub whenever a page or response limit was reached.
    pages_left, bytes_left = 5, 2_000_000
    truncated = False
    discussion = {key: topic[key] for key in ("id", "url", "locked")}

    def collect(node_id, query, field, page=None):
        nonlocal pages_left, bytes_left, truncated
        result, cursor = [], None
        while True:
            if page is None:
                if not pages_left:
                    truncated = True
                    return result
                pages_left -= 1
                node = _graphql(token, query, as_user=signed_in, id=node_id, cursor=cursor)["node"]
                if not node:
                    raise DiscussionError(404, "not-found")
                if field == "comments":
                    discussion["reactions"] = _reactions(node, signed_in)
                page = node[field]
            for item in page["nodes"]:
                if item["isMinimized"] or item["deletedAt"]:
                    continue
                post = _post(item, signed_in)
                bytes_left -= len(json.dumps(post))
                if bytes_left < 0:
                    truncated = True
                    return result
                if field == "comments":
                    post["replies"] = collect(item["id"], _REPLIES, "replies", item["replies"])
                result.append(post)
            if not page["pageInfo"]["hasNextPage"]:
                return result
            cursor, page = page["pageInfo"]["endCursor"], None

    comments = collect(topic["id"], _COMMENTS, "comments")
    return discussion, comments, truncated


_public = OrderedDict()
_cache_lock = Lock()
_create_lock = Lock()


def read(path, installation_token, user_token=None):
    """Cache only the anonymous projection. User permissions are never shared."""
    if not user_token:
        with _cache_lock:
            cached = _public.get(path)
            if cached and cached[0] > monotonic():
                return cached[1]

    token = user_token or installation_token
    viewer, topic = _topic(path, token, bool(user_token))
    discussion, comments, truncated = _thread(topic, token, bool(user_token)) if topic else (None, [], False)
    result = {"viewer": viewer, "comments": comments, "truncated": truncated,
              "discussion": discussion}
    if not user_token:
        with _cache_lock:
            _public[path] = (monotonic() + 30, result)
            if len(_public) > 16:
                _public.popitem(last=False)
    return result


_TARGET = """
query Target($id: ID!) {
  node(id: $id) {
    ... on DiscussionComment {
      discussion { id }
      replyTo { id }
      deletedAt isMinimized viewerDidAuthor viewerCanUpdate viewerCanReact
    }
  }
}
"""
_REACTIONS = ("THUMBS_UP", "THUMBS_DOWN", "LAUGH", "HOORAY", "CONFUSED", "HEART", "ROCKET", "EYES")


def _mutate(token, operation, field, **values):
    # Only fixed operation and field names are interpolated. All user input is
    # sent as typed GraphQL variables.
    input_type = operation[:1].upper() + operation[1:] + "Input!"
    query = f"mutation ($input: {input_type}) {{ {operation}(input: $input) {{ {field} {{ id }} }} }}"
    result = _graphql(token, query, as_user=operation != "createDiscussion", input=values)
    if not result.get(operation) or not result[operation].get(field):
        raise DiscussionError(502, "unavailable")
    return result[operation][field]


def _create_if_missing(path, installation_token):
    # Recheck as the installation to avoid duplicates when visibility differs
    # between users or two readers start the same thread concurrently.
    with _create_lock:
        _, topic = _topic(path, installation_token, False)
        if topic:
            return topic
        site = site_config()
        config = site["params"]["giscus"]
        created = _mutate(installation_token, "createDiscussion", "discussion",
                          repositoryId=config["repoId"], categoryId=config["categoryId"],
                          title=path, body=site["baseURL"].rstrip("/") + "/" + path)
        # Other serverless instances don't share this lock. Prefer the first
        # exact match if another worker has also created a thread.
        _, first = _topic(path, installation_token, False)
        return first or {"id": created["id"], "locked": False}


def write(path, payload, installation_token, user_token):
    """Create a thread only for a valid top-level comment. Never post as the app."""
    if not user_token:
        raise DiscussionError(401, "unauthorized")
    action, body, target = payload.get("action"), payload.get("body"), payload.get("id")
    if action not in ("comment", "reply", "edit", "react"):
        raise DiscussionError(400, "invalid")
    if action != "comment" and (not isinstance(target, str) or not 1 <= len(target) <= 200):
        raise DiscussionError(400, "invalid")
    if action == "react":
        if payload.get("reaction") not in _REACTIONS or not isinstance(payload.get("active"), bool):
            raise DiscussionError(400, "invalid")
    elif not isinstance(body, str) or not body.strip() or len(body) > 10000:
        raise DiscussionError(400, "invalid")

    _, topic = _topic(path, user_token, True)
    if not topic and action == "comment":
        topic = _create_if_missing(path, installation_token)
    if not topic:
        raise DiscussionError(404, "not-found")
    if topic["locked"]:
        raise DiscussionError(403, "locked")
    if action == "react" and target == topic["id"]:
        node = topic
    elif action != "comment":
        node = _graphql(user_token, _TARGET, as_user=True, id=target)["node"]
        if (not node or (node.get("discussion") or {}).get("id") != topic["id"]
                or node["isMinimized"] or node["deletedAt"]):
            raise DiscussionError(404, "not-found")
    if action == "edit":
        if not node["viewerDidAuthor"] or not node["viewerCanUpdate"]:
            raise DiscussionError(403, "forbidden")
        _mutate(user_token, "updateDiscussionComment", "comment", commentId=target, body=body)
    elif action == "react":
        if not node["viewerCanReact"]:
            raise DiscussionError(403, "forbidden")
        operation = "addReaction" if payload["active"] else "removeReaction"
        _mutate(user_token, operation, "subject", subjectId=target, content=payload["reaction"])
    else:
        values = {"discussionId": topic["id"], "body": body}
        if action == "reply":
            values["replyToId"] = node["replyTo"]["id"] if node["replyTo"] else target
        _mutate(user_token, "addDiscussionComment", "comment", **values)
    with _cache_lock:
        _public.pop(path, None)
