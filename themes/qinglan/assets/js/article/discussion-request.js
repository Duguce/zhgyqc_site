export const endpoint = '/api/comments';

export async function request(path, query = {}, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), payload ? 22000 : 9000);
  try {
    const response = await fetch(payload ? endpoint : endpoint + '?' + new URLSearchParams({ path, ...query }), {
      signal: controller.signal, cache: 'no-store', mode: 'same-origin', redirect: 'error',
      ...payload && {
        // Even when the article sends no referrer, WebKit needs an origin
        // for the server's CSRF check. Do not include the article URL.
        method: 'POST', referrerPolicy: 'strict-origin',
        headers: { 'Content-Type': 'application/json', 'X-Qinglan-Comments': '1' },
        body: JSON.stringify({ path, ...payload })
      }
    });
    if (response.status === 429) throw new Error('limit');
    const data = await response.json();
    if (payload && response.status >= 500) throw new Error('uncertain');
    if (!response.ok) throw new Error(data?.error || 'unavailable');
    const posts = query.parent ? data.replies : data.comments;
    if (payload ? data.ok !== true : !Array.isArray(posts)) throw new Error(payload ? 'uncertain' : 'unavailable');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// When a response is lost the mutation may have succeeded. Reconcile once
// against the signed-in view. Never resend or infer deletion from a 404.
export async function writeOnce(path, payload, viewer, rows, checking) {
  const since = Date.now() - 2000;
  try {
    return await request(path, {}, payload);
  } catch (error) {
    if (!viewer || !(error instanceof TypeError || error instanceof SyntaxError ||
        error.name === 'AbortError' || ['uncertain', 'timeout', 'temporary'].includes(error.message))) throw error;
  }

  const { id, action, body } = payload;
  const parent = action === 'reply' && (rows.get(id)?.parent?.id || id);
  const query = parent ? { parent, sort: 'newest' } : rows.has(id) ? { focus: id } : { sort: 'newest' };
  checking();
  const fresh = await request(path, query).catch(() => null);
  const unknown = new Error('uncertain');
  if (!fresh) throw unknown;
  if (action === 'logout' && fresh.viewer === null) return { snapshot: fresh };
  if (fresh.viewer?.login !== viewer.login) throw new Error('session-changed');
  const topic = fresh.discussion;
  const matchesBody = item => item.body === body || item.body === body.trim();
  if (action === 'comment' || parent) {
    const matches = (parent ? fresh.replies : fresh.comments).filter(item =>
      !rows.has(item.id) && item.login === viewer.login && matchesBody(item) &&
      !item.hidden && Date.parse(item.createdAt) >= since && (!parent || item.parentId === parent));
    if (matches.length === 1) return { comment: matches[0], topic };
  } else if (topic?.id === id && ((action === 'lock' && topic.locked) || (action === 'unlock' && !topic.locked))) {
    return { snapshot: fresh };
  } else {
    const item = topic?.id === id ? topic :
      fresh.comments.flatMap(post => [post, ...post.replies]).find(post => post.id === id);
    if (item && action === 'react') {
      const on = item.reactions.some(r => r.content === payload.reaction && r.viewerHasReacted);
      if (on === payload.active) return { reactions: item.reactions };
    }
    if (item && ((action === 'edit' && item.login === viewer.login && matchesBody(item)) ||
        (action === 'hide' && item.hidden) || (action === 'restore' && item.hidden === false))) {
      return { comment: item };
    }
  }
  throw unknown;
}
