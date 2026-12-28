import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from server.comments import discussions as api, limits


SITE = {"baseURL": "https://example.org/",
        "params": {"giscus": {"repoId": "repo", "repo": "example/blog", "categoryId": "general"}}}
PATH = "blogs/2026-06-28-my-reading-list-2024-2025/"
TOPIC = {"title": PATH, "id": "thread", "locked": False, "viewerCanReact": True,
         "url": "https://github.com/example/blog/discussions/7", "viewerCanUpdate": True,
         "repository": {"id": "repo", "isPrivate": False}, "category": {"id": "general"}}
VIEWER = {"login": "reader", "avatar": "https://avatars.githubusercontent.com/u/1"}
HEART = {"content": "HEART", "reactors": {"totalCount": 2}, "viewerHasReacted": True}
TARGET = {"discussion": {"id": "thread"}, "isMinimized": False, "deletedAt": None,
          "viewerDidAuthor": True, "viewerCanUpdate": True, "viewerCanReact": True, "replyTo": None,
          "viewerCanDelete": True, "viewerCanMinimize": True, "viewerCanUnminimize": True,
          "replies": {"totalCount": 0}}


def page(*nodes, cursor=None):
    return {"nodes": nodes, "totalCount": len(nodes),
            "pageInfo": {"hasNextPage": bool(cursor), "endCursor": cursor,
                         "hasPreviousPage": bool(cursor), "startCursor": cursor}}


def topics(*items, cursor=None):
    return {"viewer": VIEWER, "node": {"isPrivate": False, "discussions": page(*items, cursor=cursor)}}


def post(identifier, **fields):
    return {**TARGET, "id": identifier, "body": "comment", "url": TOPIC["url"] + "#" + identifier,
            "createdAt": "2026-11-01", "updatedAt": "2026-11-02", "lastEditedAt": None,
            "reactionGroups": [HEART], "author": VIEWER, "replies": page(), **fields}


def comments(*items, cursor=None):
    return {"viewer": VIEWER, "node": {**TOPIC, "reactionGroups": [HEART], "comments": page(*items, cursor=cursor)}}


class DiscussionTests(unittest.TestCase):
    def setUp(self):
        limits._windows.clear()
        limits._seen.clear()
        api._public.clear()
        index = patch.object(api, "_index", return_value={})
        self.index = index.start().return_value
        self.addCleanup(index.stop)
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
                     topics(TOPIC), {"node": {**TARGET, "replies": page(post("c"))}},
                     topics(TOPIC), comments(post("d", author=None), post("e", isMinimized=True), post("f", deletedAt="2026")))
        result = api.read(PATH, "app")
        self.assertFalse(result["truncated"])
        self.assertIsNone(result["viewer"])
        self.assertEqual(result["discussion"]["id"], "thread")
        self.assertEqual(result["discussion"]["reactions"], [
            {"content": "HEART", "count": 2, "viewerHasReacted": False}])
        self.assertEqual([item["id"] for item in result["comments"]], ["a"])
        self.assertEqual(result["nextCursor"], "c")
        self.assertEqual(self.network.call_count, 3)
        first = result["comments"][0]
        self.assertFalse(first["canEdit"])
        self.assertFalse(first["reactions"][0]["viewerHasReacted"])
        self.assertEqual(first["replyCursor"], "r")
        self.assertEqual([r["id"] for r in first["replies"]], ["b"])
        more = api.read(PATH, "app", parent="a", cursor="r")
        self.assertEqual([r["id"] for r in more["replies"]], ["c"])
        last = api.read(PATH, "app", cursor="c")
        self.assertEqual([item["id"] for item in last["comments"]], ["d"])
        self.assertEqual(last["comments"][0]["login"], "ghost")
        self.assertEqual([self.request(i, "app")["variables"]["cursor"] for i in range(7)],
                         [None, "t", None, None, "r", None, "c"])
        self.assertEqual(self.request(0, "app")["variables"]["category"], "general")
        query = self.request(2, "app")["query"]
        self.assertIn("comments(first: 20, after:", query)
        self.assertIn("replies(first: 3)", query)

    def test_incomplete_listing_never_creates_and_scans_beyond_five_pages(self):
        self.respond(topics(cursor="more"), topics(cursor="more"))
        with self.assertRaisesRegex(api.DiscussionError, "unavailable"):
            api.write(PATH, {"action": "comment", "body": "text"}, "app", "user")
        self.respond(*(topics(cursor=str(i)) for i in range(6)), topics(TOPIC), comments(post("a")))
        result = api.read(PATH, "app")
        self.assertEqual(result["comments"][0]["id"], "a")
        self.assertFalse(result["truncated"])

    def test_indexed_newest_page_takes_one_request(self):
        self.index[PATH] = {"id": "thread", "number": 7}
        self.respond(comments(post("a"), post("b"), cursor="reverse"))
        result = api.read(PATH, "app", sort="newest")
        self.assertEqual([c["id"] for c in result["comments"]], ["b", "a"])
        self.assertEqual(result["nextCursor"], "reverse")
        self.assertEqual(self.network.call_count, 1)
        self.assertIn("comments(last: 20, before:", self.request(0, "app")["query"])

    def test_stale_or_foreign_index_is_only_a_hint(self):
        self.index[PATH] = {"id": "outdated", "number": 7}
        for wrong in [None, dict(TOPIC, category={"id": "other"}), dict(TOPIC, title="old"),
                      dict(TOPIC, repository={"id": "repo", "isPrivate": True}),
                      dict(TOPIC, repository={"id": "another", "isPrivate": False})]:
            self.respond({"node": wrong, "viewer": VIEWER}, topics(TOPIC), comments(post("right")))
            result = api.read(PATH, "app", "user")
            self.assertEqual(result["comments"][0]["id"], "right")
        self.respond({"node": None, "viewer": VIEWER}, topics())
        self.assertIsNone(api.read(PATH, "app")["discussion"])

    def test_focus_includes_out_of_page_reply_and_parent(self):
        nested = post("target", replyTo={"id": "a"}, root=post("a", replies=page(post("b"), cursor="next")))
        self.respond(topics(TOPIC), {"node": nested})
        result = api.read(PATH, "app", focus="target")
        self.assertIsNone(result["viewer"])
        self.assertEqual([r["id"] for r in result["comments"][0]["replies"]], ["b", "target"])
        self.assertEqual(result["comments"][0]["replyCursor"], "next")

    def test_targeted_reads_never_cross_threads_or_reveal_hidden_content(self):
        for kwargs in ({"parent": "a"}, {"focus": "a"}):
            for target in (post("a", discussion={"id": "elsewhere"}), post("a", isMinimized=True),
                           post("a", deletedAt="2026"), None):
                self.respond(topics(TOPIC), {"node": target})
                with self.assertRaisesRegex(api.DiscussionError, "not-found"):
                    api.read(PATH, "app", **kwargs)
        self.respond(topics(TOPIC), {"node": post("b", root=post("a", isMinimized=True))})
        with self.assertRaisesRegex(api.DiscussionError, "not-found"):
            api.read(PATH, "app", "user", focus="b")

    def test_malformed_pagination_requests_do_not_contact_github(self):
        for query in ({"parent": ""}, {"cursor": "x"*513}, {"sort": "bad"}, {"focus": "x y"},
                      {"focus": "x", "cursor": "y"}, {"parent": "x", "focus": "x"}):
            with self.assertRaisesRegex(api.DiscussionError, "invalid"):
                api.read(PATH, "app", **query)
        self.network.assert_not_called()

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
                     {"addDiscussionComment": {"comment": post("newcomment")}}, topics(TOPIC), comments())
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
                     topics(TOPIC, other), {"addDiscussionComment": {"comment": post("new")}})
        api.write(PATH, {"action": "comment", "body": "hi"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"]["discussionId"], TOPIC["id"])

    def test_validate_before_making_requests(self):
        for payload in ({"action": "comment", "body": " "}, {"action": "comment", "body": "x" * 10001},
                        {"action": "reply", "body": "abc"}, {"action": "delete", "id": " "},
                        {"action": "hide", "id": "a", "classifier": "invented"},
                        {"action": "lock", "id": 1}, {"action": "comment", "body": "text\u0000"},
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
                     {"addDiscussionComment": {"comment": post("new")}},
                     topics(TOPIC), {"node": TARGET}, {"updateDiscussionComment": {"comment": post("a")}})
        api.write(PATH, {"action": "reply", "id": "a", "body": "@reader hi"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"]["replyToId"], "root")
        api.write(PATH, {"action": "edit", "id": "a", "body": "text"}, "app", "user")
        self.assertEqual(self.request()["variables"]["input"], {"commentId": "a", "body": "text"})

    def test_reactions_on_topics_and_comments(self):
        self.respond(topics(TOPIC), {"addReaction": {"subject": {"reactionGroups": [HEART]}}},
                     topics(TOPIC), {"node": TARGET}, {"removeReaction": {"subject": {"reactionGroups": []}}})
        for target, active in (("thread", True), ("a", False)):
            result = api.write(PATH, {"action": "react", "id": target, "reaction": "HEART", "active": active},
                               "app", "user")
            self.assertEqual(bool(result["reactions"]), active)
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

    def owner_topics(self, **fields):
        return {**topics(dict(TOPIC, **fields)), "viewer": dict(VIEWER, login="example")}

    def test_only_author_or_actual_owner_can_delete_with_permission_but_never_replies(self):
        delete = {"action": "delete", "id": "a"}
        for listing, node, error in (
            (topics(TOPIC), dict(TARGET, viewerDidAuthor=False), "forbidden"),
            (self.owner_topics(), dict(TARGET, viewerCanDelete=False), "forbidden"),
            (topics(TOPIC), dict(TARGET, replies={"totalCount": 1}), "has-replies"),
            (self.owner_topics(), dict(TARGET, replies={"totalCount": 2}), "has-replies"),
            (self.owner_topics(), dict(TARGET, discussion={"id": "other"}), "not-found")
        ):
            self.respond(listing, {"node": node})
            with self.assertRaisesRegex(api.DiscussionError, error):
                api.write(PATH, delete, "app", "user")
        for listing, author in [(topics(TOPIC), True), (self.owner_topics(), False)]:
            self.respond(listing, {"node": dict(TARGET, viewerDidAuthor=author)},
                         {"deleteDiscussionComment": {"clientMutationId": None}})
            self.assertEqual(api.write(PATH, delete, "app", "user"), {})
            self.assertIn("deleteDiscussionComment", self.request()["query"])
            self.assertEqual(self.request()["variables"]["input"], {"id": "a"})

    def test_hidden_comments_have_no_body_and_are_restorable_only_by_authorized_owner(self):
        hidden = post("a", isMinimized=True, body="DO NOT DISCLOSE")
        private = dict(comments(hidden), viewer={"login": "example"})
        self.respond(self.owner_topics(), private, topics(TOPIC), comments(hidden))
        owner = api.read(PATH, "app", "owner")
        self.assertNotIn("DO NOT DISCLOSE", json.dumps(owner))
        self.assertTrue(owner["comments"][0]["hidden"])
        self.assertTrue(owner["comments"][0]["canHide"])
        self.assertFalse(api.read(PATH, "app")["comments"])
        self.respond(self.owner_topics(), {"node": TARGET}, {"minimizeComment": {"minimizedComment": hidden}},
                     self.owner_topics(), {"node": hidden}, {"unminimizeComment": {"unminimizedComment": post("a")}})
        result = api.write(PATH, {"action": "hide", "id": "a", "classifier": "DUPLICATE"}, "app", "owner")
        self.assertEqual(result["comment"]["body"], "")
        self.assertEqual(self.request(token="owner")["variables"]["input"],
                         {"subjectId": "a", "classifier": "DUPLICATE"})
        result = api.write(PATH, {"action": "restore", "id": "a"}, "app", "owner")
        self.assertEqual(result["comment"]["body"], "comment")
        self.assertEqual(self.request(token="owner")["variables"]["input"], {"subjectId": "a"})

    def test_moderation_cannot_be_granted_by_client_payload_or_account_alone(self):
        for action, key in [("hide", "viewerCanMinimize"), ("restore", "viewerCanUnminimize")]:
            for listing, allowed in [(topics(TOPIC), True), (self.owner_topics(), False)]:
                self.respond(listing, {"node": {**TARGET, "isMinimized": action == "restore", key: allowed}})
                with self.assertRaisesRegex(api.DiscussionError, "forbidden"):
                    api.write(PATH, {"action": action, "id": "a", "canHide": True, "login": "example"}, "app", "user")
        for listing, target in [(topics(TOPIC), "thread"), (self.owner_topics(), "other"),
                                (self.owner_topics(viewerCanUpdate=False), "thread")]:
            self.respond(listing)
            with self.assertRaisesRegex(api.DiscussionError, "forbidden"):
                api.write(PATH, {"action": "lock", "id": target}, "app", "user")

    def test_lock_and_unlock_always_use_user_credentials(self):
        for locked in [True, False]:
            action = "lock" if locked else "unlock"
            op = action + "Lockable"
            self.respond(self.owner_topics(locked=not locked), {op: {action + "edRecord": {"locked": locked}}})
            self.assertEqual(api.write(PATH, {"action": action, "id": "thread"}, "app", "moderator"), {})
            self.assertIn(op, self.request(token="moderator")["query"])
            self.assertEqual(self.request(token="moderator")["variables"]["input"], {"lockableId": "thread"})

    def test_repeated_post_and_lost_response_dont_trigger_a_second_mutation(self):
        payload = {"action": "comment", "body": "duplicate"}
        self.network.side_effect = [io.BytesIO(json.dumps({"data": topics(TOPIC)}).encode()),
                                    HTTPError("https://api.github.com", 503, "busy", {}, None)]
        with self.assertRaisesRegex(api.DiscussionError, "unavailable"):
            api.write(PATH, payload, "app", "user")
        self.assertEqual(self.network.call_count, 2)
        self.respond(topics(TOPIC))
        with self.assertRaisesRegex(api.DiscussionError, "duplicate"):
            api.write(PATH, payload, "app", "user")
        self.assertEqual(self.network.call_count, 3)

    def test_limits_by_individual_and_action_expire(self):
        with patch.object(limits, "monotonic", return_value=100) as clock:
            for bucket, amount in {"read": 60, "comment": 5, "edit": 10, "react": 30,
                                   "moderate": 10, "login": 10}.items():
                for _ in range(amount):
                    limits.check(bucket, "alex")
                with self.assertRaisesRegex(api.DiscussionError, "limit"):
                    limits.check(bucket, "alex")
                limits.check(bucket, "other")
            limits.reserve_post("alex", PATH, None, "same message")
            limits.reserve_post("alex", PATH, "another", "same message")
            with self.assertRaisesRegex(api.DiscussionError, "duplicate"):
                limits.reserve_post("alex", PATH, None, " same message ")
            clock.return_value += 60
            limits.check("comment", "alex")
            limits.reserve_post("alex", PATH, None, "same message")

    def test_first_page_concurrent_reads_share_one_result_and_writes_detach_old_flight(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        started, release = Event(), Event()

        def hold(*args):
            started.set()
            release.wait(timeout=2)
            return {"old": True}

        with patch.object(api, "_load", side_effect=hold) as loader, ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(api.read, PATH, "app")
            self.assertTrue(started.wait(timeout=2))
            pending = api._loading[(PATH, False)]
            joined = Event()
            original = pending.result

            def result():
                joined.set()
                return original()

            with patch.object(pending, "result", side_effect=result):
                second = pool.submit(api.read, PATH, "app")
                self.assertTrue(joined.wait(timeout=2))
                api._invalidate(PATH)
                release.set()
                self.assertEqual(first.result(), second.result())
            loader.assert_called_once()
        self.assertFalse(api._public)
        self.assertFalse(api._loading)

    def test_temporary_read_errors_retry_only_once(self):
        self.network.side_effect = [HTTPError("https://api.github.com", 503, "busy", {}, None),
                                    io.BytesIO(json.dumps({"data": topics()}).encode())]
        self.assertIsNone(api.read(PATH, "app")["discussion"])
        self.assertEqual(self.network.call_count, 2)
