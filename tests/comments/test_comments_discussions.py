import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from server.comments import discussions as api


SITE = {"baseURL": "https://example.org/",
        "params": {"giscus": {"repoId": "repo", "categoryId": "general"}}}
PATH = "blogs/2026-06-28-my-reading-list-2024-2025/"
TOPIC = {"title": PATH, "id": "thread", "locked": False, "viewerCanReact": True,
         "url": "https://github.com/example/blog/discussions/7"}
VIEWER = {"login": "reader", "avatar": "https://avatars.githubusercontent.com/u/1"}
HEART = {"content": "HEART", "reactors": {"totalCount": 2}, "viewerHasReacted": True}
TARGET = {"discussion": {"id": "thread"}, "isMinimized": False, "deletedAt": None,
          "viewerDidAuthor": True, "viewerCanUpdate": True, "viewerCanReact": True, "replyTo": None}


def page(*nodes, cursor=None):
    return {"nodes": nodes, "pageInfo": {"hasNextPage": bool(cursor), "endCursor": cursor}}


def topics(*items, cursor=None):
    return {"viewer": VIEWER, "node": {"isPrivate": False, "discussions": page(*items, cursor=cursor)}}


def post(identifier, **fields):
    return {**TARGET, "id": identifier, "body": "comment", "url": TOPIC["url"] + "#" + identifier,
            "createdAt": "2026-11-01", "updatedAt": "2026-11-02", "lastEditedAt": None,
            "reactionGroups": [HEART], "author": VIEWER, "replies": page(), **fields}


def comments(*items, cursor=None):
    return {"node": {"reactionGroups": [HEART], "comments": page(*items, cursor=cursor)}}


class DiscussionTests(unittest.TestCase):
    def setUp(self):
        api._public.clear()
        self.addCleanup(api._public.clear)
        config = patch.object(api, "site_config", return_value=SITE)
        config.start()
        self.addCleanup(config.stop)
        network = patch.object(api, "urlopen")
        self.network = network.start()
        self.addCleanup(network.stop)

    def respond(self, *results):
        self.network.side_effect = [io.BytesIO(json.dumps({"data": value}).encode()) for value in results]

    def request(self, index=-1, token="user"):
        req = self.network.call_args_list[index].args[0]
        self.assertEqual(req.full_url, "https://api.github.com/graphql")
        self.assertEqual(req.get_header("Authorization"), "Bearer " + token)
        return json.loads(req.data)

    def test_exact_path_and_pagination(self):
        self.respond(topics(dict(TOPIC, title=PATH + "extra"), cursor="t"), topics(TOPIC),
                     comments(post("a", replies=page(post("b"), cursor="r")), cursor="c"),
                     {"node": {"replies": page(post("c"))}},
                     comments(post("d", author=None), post("e", isMinimized=True), post("f", deletedAt="2026")))
        result = api.read(PATH, "app")
        self.assertFalse(result["truncated"])
        self.assertIsNone(result["viewer"])
        self.assertEqual(result["discussion"]["id"], "thread")
        self.assertEqual(result["discussion"]["reactions"], [
            {"content": "HEART", "count": 2, "viewerHasReacted": False}])
        self.assertEqual([item["id"] for item in result["comments"]], ["a", "d"])
        self.assertEqual(result["comments"][1]["login"], "ghost")
        first = result["comments"][0]
        self.assertFalse(first["canEdit"])
        self.assertFalse(first["reactions"][0]["viewerHasReacted"])
        self.assertEqual([r["id"] for r in first["replies"]], ["b", "c"])
        self.assertEqual([self.request(i, "app")["variables"]["cursor"] for i in range(5)],
                         [None, "t", None, "r", "c"])
        self.assertEqual(self.request(0, "app")["variables"]["category"], "general")

    def test_incomplete_listing_never_creates_and_long_thread_is_marked(self):
        self.respond(*([topics(cursor="more")] * 5))
        with self.assertRaisesRegex(api.DiscussionError, "unavailable"):
            api.write(PATH, {"action": "comment", "body": "text"}, "app", "user")
        self.respond(topics(TOPIC), *[comments(post(str(i)), cursor="more") for i in range(5)])
        result = api.read(PATH, "app")
        self.assertTrue(result["truncated"])
        self.assertEqual(len(result["comments"]), 5)

    def test_cache_never_shares_viewer_and_expires(self):
        self.respond(topics(), topics(TOPIC), comments(post("a")), topics(TOPIC), comments())
        with patch.object(api, "monotonic", return_value=10) as clock:
            anonymous = api.read(PATH, "app")
            self.assertIsNone(anonymous["discussion"])
            signed = api.read(PATH, "app", "user")
            self.assertEqual(signed["viewer"], VIEWER)
            self.assertTrue(signed["comments"][0]["canEdit"])
            self.assertTrue(signed["comments"][0]["reactions"][0]["viewerHasReacted"])
            self.assertEqual(api.read(PATH, "app"), anonymous)
            clock.return_value = 41
            self.assertIsNotNone(api.read(PATH, "app")["discussion"])
        self.assertEqual(self.network.call_count, 5)

    def test_first_comment_separates_topic_and_user_identity_and_invalidates_cache(self):
        self.respond(topics(), topics(), topics(), {"createDiscussion": {"discussion": {"id": "new"}}}, topics(),
                     {"addDiscussionComment": {"comment": {"id": "newcomment"}}}, topics(TOPIC), comments())
        self.assertIsNone(api.read(PATH, "app")["discussion"])
        body = '中文 "quotes" } mutation {'
        api.write(PATH, {"action": "comment", "body": body}, "app", "user")
        self.assertEqual(self.request(3, "app")["variables"]["input"], {
            "repositoryId": "repo", "categoryId": "general", "title": PATH, "body": "https://example.org/" + PATH})
        self.assertEqual(self.request()["variables"]["input"], {"discussionId": "new", "body": body})
        self.assertNotIn(body, self.request()["query"])
        self.assertIsNotNone(api.read(PATH, "app")["discussion"])

    def test_concurrent_creation_prefers_the_first_visible_match(self):
        other = dict(TOPIC, id="later")
        self.respond(topics(), topics(), {"createDiscussion": {"discussion": other}},
                     topics(TOPIC, other), {"addDiscussionComment": {"comment": {"id": "new"}}})
        api.write(PATH, {"action": "comment", "body": "hi"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"]["discussionId"], TOPIC["id"])

    def test_validate_before_making_requests(self):
        for payload in ({"action": "comment", "body": " "}, {"action": "comment", "body": "x" * 10001},
                        {"action": "reply", "body": "abc"}, {"action": "delete", "id": "a"},
                        {"action": "react", "id": "a", "reaction": "HEART", "active": "false"},
                        {"action": "react", "id": "a", "reaction": "invented", "active": True}):
            with self.assertRaisesRegex(api.DiscussionError, "invalid"):
                api.write(PATH, payload, "app", "user")
        with self.assertRaisesRegex(api.DiscussionError, "unauthorized"):
            api.write(PATH, {"action": "comment", "body": "hi"}, "app", None)
        self.network.assert_not_called()

    def test_reject_private_locked_foreign_and_unauthorized_edits(self):
        edit = {"action": "edit", "id": "a", "body": "updated"}
        self.respond({"node": {"isPrivate": True}}, topics(dict(TOPIC, locked=True)),
                     topics(TOPIC), {"node": dict(TARGET, discussion={"id": "elsewhere"})},
                     topics(TOPIC), {"node": dict(TARGET, viewerDidAuthor=False)},
                     topics(TOPIC), {"node": dict(TARGET, viewerCanUpdate=False)})
        for code in ("unavailable", "locked", "not-found", "forbidden", "forbidden"):
            with self.assertRaisesRegex(api.DiscussionError, code):
                api.write(PATH, edit, "app", "user")

    def test_reply_to_reply_and_edit(self):
        self.respond(topics(TOPIC), {"node": dict(TARGET, replyTo={"id": "root"})},
                     {"addDiscussionComment": {"comment": {"id": "new"}}},
                     topics(TOPIC), {"node": TARGET}, {"updateDiscussionComment": {"comment": {"id": "a"}}})
        api.write(PATH, {"action": "reply", "id": "a", "body": "@reader hi"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"]["replyToId"], "root")
        api.write(PATH, {"action": "edit", "id": "a", "body": "text"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"], {"commentId": "a", "body": "text"})

    def test_reactions_on_topics_and_comments(self):
        self.respond(topics(TOPIC), {"addReaction": {"subject": {"id": "thread"}}},
                     topics(TOPIC), {"node": TARGET}, {"removeReaction": {"subject": {"id": "a"}}})
        for target, active in (("thread", True), ("a", False)):
            api.write(PATH, {"action": "react", "id": target, "reaction": "HEART", "active": active}, "app", "user")
            self.assertEqual(self.request()["variables"]["input"], {"subjectId": target, "content": "HEART"})
            self.assertIn("addReaction" if active else "removeReaction", self.request()["query"])

    def test_failed_queries_are_never_mistaken_for_empty_discussions(self):
        self.network.side_effect = [
            io.BytesIO(b'{"data": {}, "errors": [{"type":"RATE_LIMITED","message":"secret"}]}'),
            HTTPError("https://api.github.com", 401, "secret", {}, None),
            HTTPError("https://api.github.com", 401, "secret", {}, None), TimeoutError("secret")]
        for token, code in ((None, "limit"), ("user", "unauthorized"), (None, "unavailable"), (None, "unavailable")):
            with self.assertRaisesRegex(api.DiscussionError, "^" + code + "$"):
                api.read(PATH, "app", token)
