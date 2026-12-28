"""Fixed GitHub GraphQL selections shared by indexing, reads and mutations."""

_VIEWER = "viewer @include(if: $signedIn) { login avatar: avatarUrl(size: 80) }"
_TOPIC = "id title url locked viewerCanReact viewerCanUpdate"
TOPICS = """
query Topics($repo: ID!, $category: ID!, $cursor: String, $signedIn: Boolean!) {
  """ + _VIEWER + """
  node(id: $repo) {
    ... on Repository {
      isPrivate
      discussions(first: 100, after: $cursor, categoryId: $category,
                  orderBy: {field: CREATED_AT, direction: ASC}) {
        pageInfo { hasNextPage endCursor }
        nodes { """ + _TOPIC + """ }
      }
    }
  }
}
"""
_METADATA = _TOPIC + " category { id } repository { id isPrivate }"
TOPIC = """
query Topic($id: ID!, $signedIn: Boolean!) {
  """ + _VIEWER + """
  node(id: $id) { ... on Discussion { """ + _METADATA + """ } }
}
"""

REACTIONS = "reactionGroups { content viewerHasReacted reactors(first: 1) { totalCount } }"
POST = """
  id body url createdAt updatedAt lastEditedAt isMinimized deletedAt
  author { login avatar: avatarUrl(size: 80) }
  viewerCanUpdate viewerDidAuthor viewerCanDelete viewerCanMinimize viewerCanUnminimize
  replyTo { id }
""" + REACTIONS
_PAGE = "totalCount pageInfo { hasNextPage endCursor hasPreviousPage startCursor }"
_ROOT = """
  ...Post
  replies(first: 3) {
    """ + _PAGE + """
    nodes { ...Post }
  }
"""
_FRAGMENT = "fragment Post on DiscussionComment { " + POST + " }"


def _page_args(newest):
    # Reverse the connection traversal as well as the order inside each page.
    return "last: 20, before: $cursor" if newest else "first: 20, after: $cursor"


def comments(newest):
    return _FRAGMENT + """
query Comments($id: ID!, $cursor: String, $signedIn: Boolean!) {
  """ + _VIEWER + """
  node(id: $id) {
    ... on Discussion {
      """ + _METADATA + " " + REACTIONS + """
      comments(""" + _page_args(newest) + """) {
        """ + _PAGE + """
        nodes { """ + _ROOT + """ }
      }
    }
  }
}
"""


def replies(newest):
    return _FRAGMENT + """
query Replies($id: ID!, $cursor: String) {
  node(id: $id) {
    ... on DiscussionComment {
      discussion { id }
      replyTo { id }
      deletedAt isMinimized viewerCanUnminimize
      replies(""" + _page_args(newest) + """) {
        """ + _PAGE + """
        nodes { ...Post }
      }
    }
  }
}
"""


FOCUS = _FRAGMENT + """
query Focus($id: ID!) {
  node(id: $id) {
    ... on DiscussionComment {
      discussion { id }
      """ + _ROOT + """
      root: replyTo { """ + _ROOT + """ }
    }
  }
}
"""
TARGET = """
query Target($id: ID!, $editing: Boolean!) {
  node(id: $id) {
    ... on DiscussionComment {
      discussion { id }
      id body @include(if: $editing) lastEditedAt @include(if: $editing)
      replyTo { id isMinimized deletedAt }
      deletedAt isMinimized viewerDidAuthor viewerCanUpdate viewerCanReact
      viewerCanDelete viewerCanMinimize viewerCanUnminimize
      replies(first: 1) { totalCount }
    }
  }
}
"""
