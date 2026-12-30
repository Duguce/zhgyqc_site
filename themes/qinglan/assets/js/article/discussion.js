import { draftsFor, editor, insertArticleQuote } from './discussion-editor.js';
import { bodyFor, commentOptions, management, reactions } from './discussion-controls.js';
import { avatar, button, el, github, link, timeLabel } from './discussion-ui.js';
import { endpoint, request, writeOnce } from './discussion-request.js';

// Focused threads and recently submitted replies may overlap a later page.
// Keep the original object for unchanged entries to preserve live editors.
function merge(posts, next, sort = 'oldest') {
  const known = new Set(posts.map(post => post.id));
  for (const post of next) {
    if (known.has(post.id)) continue;
    posts.push(post);
    known.add(post.id);
  }
  const direction = sort === 'newest' ? -1 : 1;
  posts.sort((a, b) => direction * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
}

// Move existing elements only if their position changed. Replacing the list
// loses the reader's cursor, expanded math, and loaded images in other rows.
function reconcile(container, nodes, start = 0) {
  let at = start;
  for (const node of nodes) {
    const here = container.children[at++];
    if (node !== here) container.insertBefore(node, here || null);
  }
  while (container.children.length > at) container.lastElementChild.remove();
}

export function mount(panel, data) {
  const { path } = panel.dataset;
  const owner = panel.querySelector('.giscus').dataset.repo.split('/')[0].toLowerCase();
  const zh = panel.closest('article').dataset.language === 'zh';
  const t = (cn, en) => zh ? cn : en;
  const time = timeLabel(t);
  const drafts = draftsFor(path);
  const feed = el('div', 'qc-feed');
  const notice = el('div', 'qc-notice');
  const root = el('div', 'qc', feed, notice);
  const list = el('div', 'qc-list');
  const top = el('div', 'qc-top');
  const live = el('div', 'qc-live');
  live.setAttribute('role', 'status');
  root.append(live);
  notice.setAttribute('role', 'status');
  notice.tabIndex = -1;
  let rows = new Map(), sort = 'oldest', busy = false, mainEditor, restoreDraft;
  const context = {
    t, zh, drafts, root, inform, login, send, react,
    get signedIn() { return !!data.viewer; },
    get locked() { return !!data.discussion?.locked; }
  };

  // Keep feedback next to the operation. A reaction on the first comment
  // should never yank a reader to the footer of a long thread.
  function inform(message, retry = false, anchor) {
    if (anchor?.isConnected) anchor.append(notice);
    else root.append(notice);
    notice.replaceChildren(message);
    if (retry) notice.append(button(t('刷新评论', 'Refresh'), () => load(() => reload()), 'qc-refresh'));
  }

  function login(key = drafts.get('active')) {
    if (!drafts.put('active', key)) {
      inform(t('无法暂存草稿，请复制内容后再登录。', 'Copy your draft before signing in. Storage is unavailable.'));
      return;
    }
    location.assign(endpoint + '?' + new URLSearchParams({ action: 'login', path }));
  }

  function start() {
    if (busy) return false;
    busy = true;
    feed.inert = true;
    feed.setAttribute('aria-busy', 'true');
    notice.replaceChildren();
    root.append(notice);
    return true;
  }

  function finish(target) {
    busy = false;
    feed.inert = false;
    feed.removeAttribute('aria-busy');
    if (target?.isConnected && document.activeElement === document.body) target.focus({ preventScroll: true });
    if (restoreDraft) {
      const id = restoreDraft;
      restoreDraft = null;
      reveal(false, id);
    }
  }

  function fail(error, saved = false, anchor) {
    if (saved) {
      // A confirmed write followed by a failed read must not leave a second
      // submission button or replay the write through another renderer.
      feed.replaceChildren();
      inform(t('操作已完成，暂时无法刷新评论。', 'Saved. Comments could not be refreshed.'), true);
    } else if (error.message === 'session-changed') {
      feed.replaceChildren();
      inform(t('登录账号已变化，提交结果未知。请刷新后核对账号和草稿。',
        'Your account changed. Refresh to check your identity and draft before posting again.'), true);
    } else if (error.message === 'unauthorized') {
      data.viewer = null;
      // Only the moderator sees hidden rows. Do not show those placeholders
      // after the user's permissions have expired.
      data.comments = data.comments.filter(item => !item.hidden);
      for (const item of data.comments) item.replies = item.replies.filter(reply => !reply.hidden);
      draw(true);
      inform(drafts.stored ? t('请重新登录，草稿已保留。', 'Sign in again. Your draft is saved.') :
        t('请复制草稿，再重新登录。', 'Copy your draft before signing in again.'));
    } else {
      const messages = {
        conflict: t('原评论已更改，请刷新评论，对照草稿后再保存。', 'The comment changed. Refresh to compare your draft before saving.'),
        uncertain: t('仍无法确认操作结果，请先刷新评论，避免重复提交。', 'Could not confirm the change. Refresh before submitting again.'),
        temporary: t('讨论服务暂时不可用，请稍后刷新。', 'Discussion temporarily unavailable. Refresh later.'),
        timeout: t('加载超时，请检查网络后刷新。', 'Loading timed out. Check your connection and refresh.'),
        forbidden: t('当前账号无权执行此操作。', 'This account cannot perform that action.'),
        locked: t('讨论已锁定。', 'This discussion is locked.'),
        limit: t('请求过于频繁，请稍后重试。', 'Too many requests. Try again later.'),
        duplicate: t('近期已提交相同内容，请刷新查看。', 'You recently posted this. Refresh to check.'),
        'has-replies': t('已有回复，无法删除这条评论。', 'Comments with replies cannot be deleted here.'),
        invalid: t('请检查内容或刷新讨论。', 'Check your text or refresh this thread.'),
        'not-found': t('这条评论已不可用。', 'This comment is no longer available.')
      };
      const reason = error.name === 'AbortError' ? 'timeout' : error.message;
      inform(messages[reason] || t('无法确认最新状态，请先刷新评论。', 'Check for updates before trying again.'), true, anchor);
    }
  }

  async function reload(order = sort) {
    data = await request(path, { sort: order });
    sort = order;
    draw(true);
    // A refresh can put the edited item beyond the first page. Only fetch
    // the missing thread once the refreshing request has released the feed.
    const active = /^(?:reply|edit):(.+)$/.exec(drafts.get('active'))?.[1];
    if (active && !context.locked && !rows.has(active)) restoreDraft = active;
  }

  async function load(task) {
    if (!start()) return;
    try {
      await task();
    } catch (error) {
      fail(error);
    } finally {
      finish();
    }
  }

  async function page(query) {
    const result = await request(path, query);
    // Never mix a fresh anonymous page with previously authorized controls.
    if ('viewer' in result && result.viewer?.login !== data.viewer?.login) {
      await reload();
      return null;
    }
    return result;
  }

  function loadMore(parent) {
    const cursor = parent ? parent.replyCursor : data.nextCursor;
    const label = parent ? t('查看更多回复', 'More replies') : t('查看更多评论', 'More comments');
    return button(label, () => load(async () => {
      const result = await page(parent ? { parent: parent.id, cursor } : { sort, cursor });
      if (!result) return;
      if (parent) {
        merge(parent.replies, result.replies);
        parent.replyCount = result.totalCount;
        parent.replyCursor = result.nextCursor;
      } else {
        merge(data.comments, result.comments, sort);
        data.totalCount = result.totalCount;
        data.nextCursor = result.nextCursor;
      }
      data.truncated ||= result.truncated;
      draw();
    }), parent ? 'qc-load qc-load-replies' : 'qc-load');
  }

  function replacePost(post, record) {
    const posts = record.parent?.replies || data.comments;
    const item = record.item;
    // Editing a parent must not collapse already loaded replies.
    posts[posts.indexOf(item)] = { ...item, ...post, replies: item.replies,
      replyCursor: item.replyCursor, replyCount: item.replyCount };
  }

  function deletePost({ item, parent }) {
    const posts = parent?.replies || data.comments;
    posts.splice(posts.indexOf(item), 1);
    if (parent && parent.replyCount) parent.replyCount--;
    if (!parent && data.totalCount) data.totalCount--;
    for (const key of ['reply:' + item.id, 'edit:' + item.id]) {
      drafts.put(key, null);
      if (drafts.get('active') === key) drafts.put('active', null);
    }
  }

  async function applyWrite({ action, id }, result) {
    const record = rows.get(id);
    const post = result.comment;
    if (result.snapshot) {
      data = result.snapshot;
      sort = 'newest';
      return draw(true);
    }
    data.discussion ||= result.topic;
    if (action === 'comment' && post && data.discussion) {
      merge(data.comments, [post], sort);
      if (Number.isInteger(data.totalCount)) data.totalCount++;
      mainEditor = null;
    } else if (action === 'reply' && post && record) {
      const parent = record.parent || record.item;
      merge(parent.replies, [post]);
      if (Number.isInteger(parent.replyCount)) parent.replyCount++;
    } else if (action === 'delete' && record) {
      deletePost(record);
    } else if (['edit', 'hide', 'restore'].includes(action) && record && post?.id === id) {
      replacePost(post, record);
    } else {
      // First post, permission change, logout, or an older API without a
      // mutation payload. Read authoritative server state exactly once.
      return reload();
    }
    draw();
  }

  async function write(payload, anchor) {
    const waiting = setTimeout(() => inform(t('正在保存…', 'Saving…'), false, anchor), 1400);
    try {
      const result = await writeOnce(path, payload, data.viewer, rows, () => {
        clearTimeout(waiting);
        inform(t('正在核对提交结果…', 'Checking whether the change was saved…'), false, anchor);
      });
      notice.replaceChildren();
      return result;
    } finally {
      clearTimeout(waiting);
    }
  }

  async function send(payload, key) {
    if (!start()) return;
    const record = rows.get(payload.id);
    const anchor = record?.article.querySelector('.qc-content') || (key && mainEditor);
    let saved = false, focus;
    try {
      const result = await write(payload, anchor);
      saved = true;
      if (key) drafts.put(key, null);
      if ((key && key === drafts.get('active')) || payload.action === 'logout') drafts.put('active', null);
      if (key && payload.id) rows.get(payload.id)?.article.querySelector('.qc-content form')?.remove();
      await applyWrite(payload, result);
      const posted = rows.get(result.comment?.id)?.article;
      focus = posted || rows.get(record?.parent?.id)?.article || panel.querySelector('summary');
      if (key) inform(t('已保存。', 'Saved.'), false, posted?.querySelector('.qc-content'));
      if (posted && ['reply', 'comment'].includes(payload.action)) {
        posted.classList.add('qc-arrived');
        posted.addEventListener('animationend', () => posted.classList.remove('qc-arrived'), { once: true });
      }
    } catch (error) {
      fail(error, saved, anchor);
      focus = notice;
    } finally {
      finish(focus);
    }
  }

  // Reactions have an immediate visual response. Only their own bar changes
  // on success or rollback. Never retry a write whose result is uncertain.
  async function react(item, key, active, bar) {
    if (!start()) return;
    const original = item.reactions;
    function patch(entries) {
      item.reactions = entries;
      const next = reactions(context, item);
      bar.replaceWith(next);
      bar = next;
    }
    const picker = bar.parentElement.nextElementSibling;
    if (picker?.classList.contains('qc-picker')) picker.remove();
    const updated = original.filter(r => r.content !== key);
    const count = (original.find(r => r.content === key)?.count || 0) + (active ? 1 : -1);
    if (count > 0) updated.push({ content: key, count, viewerHasReacted: active });
    patch(updated);
    try {
      const result = await write({ action: 'react', id: item.id, reaction: key, active }, bar.closest('.qc-content') || top);
      if (Array.isArray(result.reactions)) patch(result.reactions);
      live.textContent = active ? t('表情已添加。', 'Reaction added.') : t('表情已取消。', 'Reaction removed.');
    } catch (error) {
      patch(original);
      fail(error, false, bar.closest('.qc-content'));
    } finally {
      const focus = bar.querySelector('[data-reaction="' + key + '"]') || bar.querySelector('button');
      finish(focus);
    }
  }

  function contentFor(item, article, reply) {
    const meta = el('div', 'qc-meta', el('strong', '', item.login));
    if (item.login.toLowerCase() === owner) meta.append(el('span', 'qc-owner', t('作者', 'Author')));
    const stamp = el('a', '', time(item.createdAt));
    stamp.href = '#' + article.id;
    meta.append(stamp);
    if (item.lastEditedAt) meta.append(el('span', '', t('已编辑', 'Edited')));
    const content = el('div', 'qc-content', meta, bodyFor(item, context));
    function open(action, quote = false) {
      feed.querySelector('.qc-content form')?.remove();
      drafts.put('active', action + ':' + item.id);
      const form = editor(context, action, { ...item, isReply: reply }, quote);
      content.append(form);
      form.querySelector('textarea').focus();
    }
    meta.append(commentOptions(context, item, open, article));
    if (!context.locked) content.querySelector('.qc-text')?.addEventListener('qinglan:quote', event => {
      if (!busy && typeof event.detail === 'string' && event.detail.trim()) open('reply', event.detail);
    });
    if (!item.hidden) {
      const tools = el('div', 'qc-tools', reactions(context, item));
      if (!context.locked) {
        tools.append(button(t('回复', 'Reply'), () => open('reply')));
        const active = drafts.get('active');
        if (active === 'reply:' + item.id || (active === 'edit:' + item.id && data.viewer && item.canEdit)) {
          content.append(tools, editor(context, active.split(':')[0], { ...item, isReply: reply }));
          return content;
        }
      }
      content.append(tools);
    }
    return content;
  }

  function renderList() {
    const previous = rows;
    rows = new Map();
    function render(item, parent) {
      const old = previous.get(item.id);
      const article = old?.article || el('article', parent ? 'qc-reply' : 'qc-comment');
      if (!old) {
        article.id = 'comment-' + item.id;
        article.tabIndex = -1;
        article.append(avatar(item));
      }
      if (old?.item !== item) {
        const content = contentFor(item, article, !!parent);
        if (old) article.children[1].replaceWith(content);
        else article.append(content);
      }
      rows.set(item.id, { item, parent, article });
      if (!parent && !item.hidden) {
        const replies = item.replies.map(child => render(child, item));
        if (item.replyCursor) replies.push(loadMore(item));
        reconcile(article, replies, 2);
      } else if (item.hidden) reconcile(article, [], 2);
      return article;
    }
    const comments = data.comments.map(item => render(item, null));
    if (!comments.length && !context.locked && !data.truncated && !data.nextCursor) {
      comments.push(el('p', 'qc-empty', t('还没有评论。', 'No comments yet.')));
    }
    reconcile(list, comments);
  }

  function header() {
    const discussion = data.discussion;
    top.replaceChildren();
    if (!discussion) return;
    // GitHub's raw totals include moderated posts. Use visible rows as soon
    // as pagination completes so the empty state and heading agree.
    const count = data.nextCursor ? data.totalCount ?? data.comments.length : data.comments.length;
    const replies = data.comments.reduce((n, c) => n + (c.hidden ? 0 :
      c.replyCursor ? c.replyCount ?? c.replies.length : c.replies.length), 0);
    let stats = t(count + ' 条评论', count + (count === 1 ? ' comment' : ' comments'));
    if (replies && !data.nextCursor) stats += t(' · ' + replies + ' 条回复', ' · ' + replies + (replies === 1 ? ' reply' : ' replies'));
    if (data.truncated) stats = t('部分讨论', 'Partial discussion');
    top.append(link(discussion.url, stats, 'qc-count'), reactions(context, discussion));
    if (count > 1) {
      const select = el('select');
      select.setAttribute('aria-label', t('评论排序', 'Sort comments'));
      select.add(new Option(t('最早优先', 'Oldest first'), 'oldest'));
      select.add(new Option(t('最新优先', 'Newest first'), 'newest'));
      select.value = sort;
      select.onchange = () => {
        const order = select.value;
        if (data.nextCursor || data.truncated) {
          select.value = sort;
          load(() => reload(order));
        } else if (sort !== order) {
          sort = order;
          data.comments.reverse();
          renderList();
        }
      };
      top.append(select);
    }
    if (data.viewer && discussion.canLock) top.append(management(context, discussion));
  }

  function draw(reset = false) {
    if (reset) {
      rows.clear();
      mainEditor = null;
    }
    header();
    renderList();
    const sections = [top, list];
    if (data.nextCursor) sections.push(loadMore());
    if (data.truncated && data.discussion) {
      sections.push(link(data.discussion.url, t('在 GitHub 查看完整讨论', 'Full discussion on GitHub'), 'external-resource'));
    }
    if (context.locked) sections.push(el('div', 'qc-locked', t('讨论已锁定', 'Discussion locked')));
    else {
      mainEditor ||= editor(context, 'comment');
      sections.push(mainEditor);
    }
    if (data.viewer) {
      sections.push(el('div', 'qc-session', github(), data.viewer.login,
        button(t('退出', 'Sign out'), () => send({ action: 'logout' }))));
    }
    reconcile(feed, sections);
  }

  // A permalink or an OAuth return may point to a reply outside the first
  // page. Resolve that one thread rather than scanning all intermediate pages.
  function reveal(initial = false, restoreId) {
    const hash = location.hash;
    const id = /^#comment-([A-Za-z0-9_+/=:-]{1,200})$/.exec(hash)?.[1];
    const draft = initial && drafts.get('active');
    const target = restoreId || id || (draft && /^(?:reply|edit):(.+)$/.exec(draft)?.[1]);
    if (!target) return;
    function focus() {
      if (hash !== location.hash) return;
      const row = rows.get(target)?.article;
      if (!row || rows.get(target)?.item.hidden) {
        return inform(t('这条评论已隐藏或不可用。', 'This comment is hidden or no longer available.'), false, top);
      }
      const field = (!id || restoreId) && row.querySelector('textarea');
      const anchor = field || row;
      root.querySelector('.qc-target')?.classList.remove('qc-target');
      if (!field) {
        row.classList.add('qc-target');
        setTimeout(() => row.classList.remove('qc-target'), 3500);
      }
      anchor.scrollIntoView({ block: field ? 'center' : 'start', behavior: 'instant' });
    }
    if (rows.has(target)) return focus();
    load(async () => {
      let result;
      try {
        result = await page({ focus: target });
      } catch (error) {
        if (error.message !== 'not-found') throw error;
        if (hash === location.hash) focus();
        return;
      }
      if (!result || location.hash !== hash) return;
      for (const item of result.comments) {
        const parent = rows.get(item.id)?.item;
        if (parent) merge(parent.replies, item.replies);
        else merge(data.comments, [item], sort);
      }
      renderList();
      focus();
    });
  }

  draw();
  panel.append(root);
  document.addEventListener('pointerdown', event => {
    const trigger = root.querySelector('.qc-trigger[aria-expanded="true"]');
    if (trigger && !trigger.parentElement.contains(event.target)) trigger.click();
    const more = root.querySelector('.qc-more[aria-expanded="true"]');
    if (more && !more.contains(event.target) && !root.querySelector('.qc-picker')?.contains(event.target)) more.click();
  });
  window.addEventListener('hashchange', () => reveal());
  reveal(true);
  const url = new URL(location.href);
  if (url.searchParams.get('comments') === 'auth-error') {
    url.searchParams.delete('comments');
    history.replaceState(history.state, '', url);
    inform(drafts.stored ? t('GitHub 登录未完成，草稿已保留。', 'Sign-in was cancelled. Your draft is saved.') :
      t('GitHub 登录未完成。', 'Sign-in was cancelled.'));
  }
  return markdown => !context.locked && insertArticleQuote(mainEditor, markdown);
}
