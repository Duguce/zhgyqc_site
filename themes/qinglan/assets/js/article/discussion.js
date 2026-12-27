import { renderMarkdown } from './comment-markdown.js';

const endpoint = '/api/comments';
const emojis = { THUMBS_UP: '👍', THUMBS_DOWN: '👎', LAUGH: '😄', HOORAY: '🎉',
  CONFUSED: '😕', HEART: '❤️', ROCKET: '🚀', EYES: '👀' };

function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

function button(label, onClick, cls) {
  const node = el('button', cls, label);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function link(url, label, cls) {
  const a = el('a', cls, label);
  if (url?.startsWith('https://github.com/')) {
    Object.assign(a, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  }
  return a;
}

function github() {
  const icon = el('i', 'fa fa-github');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function avatar({ login, avatar }) {
  const badge = el('span', 'qc-avatar', login.slice(0, 1).toUpperCase());
  badge.setAttribute('aria-hidden', 'true');
  if (avatar?.startsWith('https://avatars.githubusercontent.com/')) {
    const image = el('img');
    image.onerror = () => image.remove();
    Object.assign(image, { alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', src: avatar });
    badge.append(image);
  }
  return badge;
}

async function request(path, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), payload ? 22000 : 9000);
  try {
    const response = await fetch(payload ? endpoint : endpoint + '?' + new URLSearchParams({ path }), {
      signal: controller.signal, cache: 'no-store', mode: 'same-origin', redirect: 'error',
      ...payload && {
        // Even when the article sends no referrer, WebKit needs an origin
        // for the server's CSRF check. Do not include the article URL.
        method: 'POST', referrerPolicy: 'strict-origin',
        headers: { 'Content-Type': 'application/json', 'X-Qinglan-Comments': '1' },
        body: JSON.stringify({ path, ...payload })
      }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    if (payload ? data.ok !== true : !Array.isArray(data.comments)) throw new Error('unavailable');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// A tab owns its drafts across refresh and the GitHub round trip. Keep the
// in-memory copy usable in browsers where session storage is blocked.
function draftsFor(path) {
  const name = 'qinglan:comments:' + path;
  let entries = new Map();
  try { entries = new Map(JSON.parse(sessionStorage.getItem(name))); } catch {}
  return {
    get: key => entries.get(key),
    put(key, value) {
      if (value) entries.set(key, value);
      else entries.delete(key);
      try {
        if (entries.size) sessionStorage.setItem(name, JSON.stringify([...entries]));
        else sessionStorage.removeItem(name);
        return true;
      } catch { return !entries.size; }
    }
  };
}

export async function prepare(panel) {
  const data = await request(panel.dataset.path);
  return () => mount(panel, data);
}

function mount(panel, data) {
  const { path } = panel.dataset;
  const owner = panel.querySelector('.giscus').dataset.repo.split('/')[0].toLowerCase();
  const zh = panel.closest('article').dataset.language === 'zh';
  const t = (cn, en) => zh ? cn : en;
  const date = new Intl.DateTimeFormat(t('zh-CN', 'en'), { year: 'numeric', month: 'short', day: 'numeric' });
  const drafts = draftsFor(path);
  const root = el('div', 'qc');
  const feed = el('div', 'qc-feed');
  const notice = el('div', 'qc-notice');
  notice.setAttribute('role', 'status');
  notice.tabIndex = -1;
  root.append(feed, notice);
  let active = drafts.get('active'), newest = false, busy = false;

  function inform(message, retry = false) {
    notice.replaceChildren(message);
    if (retry) notice.append(button(t('刷新评论', 'Refresh'), () => update()));
    if (message) notice.focus({ preventScroll: false });
  }

  function login() {
    if (!drafts.put('active', active)) {
      inform(t('无法暂存草稿，请复制内容后再登录。', 'Copy your draft before signing in. Storage is unavailable.'));
      return;
    }
    location.assign(endpoint + '?' + new URLSearchParams({ action: 'login', path }));
  }

  // A successful write followed by a failed read must never prompt resubmission.
  async function update(payload, draftKey) {
    if (busy) return;
    busy = true;
    feed.inert = true;
    feed.setAttribute('aria-busy', 'true');
    notice.replaceChildren(t('正在更新…', 'Updating…'));
    let saved = false;
    try {
      if (payload) {
        await request(path, payload);
        saved = true;
        if (draftKey) drafts.put(draftKey, null);
        if (draftKey || payload.action === 'logout') {
          active = null;
          drafts.put('active', null);
        }
      }
      data = await request(path);
      draw();
      const message = draftKey ? t('已保存。', 'Saved.') : '';
      inform(message);
      if (payload?.action === 'react') {
        const bar = Array.from(feed.querySelectorAll('.qc-reactions')).find(node => node.dataset.id === payload.id);
        const target = bar?.querySelector('[data-reaction="' + payload.reaction + '"]') || bar?.querySelector('button');
        target?.focus({ preventScroll: true });
      }
    } catch (error) {
      if (saved) {
        feed.replaceChildren();
        inform(t('操作已完成，暂时无法刷新评论。', 'Saved. Comments could not be refreshed.'), true);
      } else if (error.message === 'unauthorized') {
        data.viewer = null;
        draw();
        inform(t('请重新登录，草稿已保留。', 'Sign in again. Your draft is saved.'));
      } else {
        const messages = {
          forbidden: t('当前账号无权执行此操作。', 'This account cannot perform that action.'),
          locked: t('讨论已锁定。', 'This discussion is locked.'),
          limit: t('请求过于频繁，请稍后重试。', 'Too many requests. Try again later.'),
          invalid: t('请检查内容或刷新讨论。', 'Check your text or refresh this thread.'),
          'not-found': t('这条评论已不可用。', 'This comment is no longer available.')
        };
        inform(messages[error.message] || t('无法确认最新状态，请先刷新评论。', 'Check for updates before trying again.'), true);
      }
    } finally {
      busy = false;
      feed.inert = false;
      feed.removeAttribute('aria-busy');
    }
  }

  function reactions(item) {
    const bar = el('div', 'qc-reactions');
    bar.dataset.id = item.id;
    const counts = new Map(item.reactions.map(entry => [entry.content, entry]));
    const locked = data.discussion?.locked;
    function reaction(key, picker = false) {
      const symbol = emojis[key];
      const entry = counts.get(key);
      const on = !!entry?.viewerHasReacted;
      const heart = key === 'HEART' && !picker;
      const label = heart ? t('喜欢', 'Like') : symbol;
      const control = button(heart ? (on ? '♥' : '♡') : symbol, () => {
        if (!data.viewer) return login();
        update({ action: 'react', id: item.id, reaction: key, active: !on });
      }, heart ? 'qc-heart' : '');
      control.dataset.reaction = key;
      control.setAttribute('aria-pressed', String(on));
      control.setAttribute('aria-label', label + (entry ? ' ' + entry.count : ''));
      control.title = label;
      control.disabled = locked;
      if (entry && !picker) control.append(el('span', '', entry.count));
      return control;
    }
    for (const key of Object.keys(emojis)) {
      if (counts.has(key) || (!locked && key === 'HEART')) bar.append(reaction(key));
    }
    if (data.viewer && !locked) {
      const more = button(el('i', 'fa fa-smile-o'), () => {
        const line = bar.parentElement;
        const old = line.nextElementSibling;
        if (old?.classList.contains('qc-picker')) {
          old.remove();
          more.setAttribute('aria-expanded', 'false');
          return;
        }
        const picker = el('div', 'qc-picker', ...Object.keys(emojis).map(key => reaction(key, true)));
        picker.onkeydown = event => {
          if (event.key === 'Escape') { more.click(); more.focus(); }
        };
        line.after(picker);
        more.setAttribute('aria-expanded', 'true');
        picker.firstChild.focus({ preventScroll: true });
      }, 'qc-more');
      more.setAttribute('aria-label', t('添加表情', 'Add reaction'));
      more.setAttribute('aria-expanded', 'false');
      bar.append(more);
    }
    return bar;
  }

  function editor(action, target) {
    const key = target ? action + ':' + target.id : 'comment';
    const main = !target;
    const form = el('form', 'qc-editor');
    const input = el('textarea');
    const editing = action === 'edit';
    const label = main ? t('写下你的想法…', 'Share a thought…') :
      editing ? t('编辑评论', 'Edit comment') : t('回复 ', 'Reply to ') + target.login;
    input.setAttribute('aria-label', label);
    const original = editing ? target.body : '';
    const mention = action === 'reply' && target.isReply ? '@' + target.login + ' ' : '';
    Object.assign(input, { placeholder: label, rows: 1, maxLength: 10000, required: true,
      value: drafts.get(key) ?? (original || mention) });
    const preview = el('div', 'qc-text qc-preview');
    preview.hidden = true;
    const expand = () => {
      form.classList.add('is-open');
      input.rows = 3;
    };
    if (!main || input.value) expand();
    input.addEventListener('focus', expand);
    form.addEventListener('focusout', () => {
      if (main) requestAnimationFrame(() => {
        if (!input.value && !form.contains(document.activeElement)) {
          form.classList.remove('is-open');
          input.rows = 1;
        }
      });
    });
    const toggle = button(t('预览', 'Preview'), () => {
      preview.hidden = !preview.hidden;
      input.hidden = !preview.hidden;
      preview.replaceChildren(renderMarkdown(input.value));
      toggle.textContent = input.hidden ? t('继续写', 'Write') : t('预览', 'Preview');
      if (!input.hidden) input.focus();
    }, 'qc-preview-toggle');
    const controls = el('div', 'qc-actions', toggle);
    if (!main) controls.append(button(t('取消', 'Cancel'), () => {
      drafts.put('active', null);
      drafts.put(key, null);
      active = null;
      form.remove();
    }));
    const send = button(editing ? t('保存', 'Save') : main ? t('发布评论', 'Post') : t('回复', 'Reply'), null, 'qc-submit');
    send.type = 'submit';
    const sync = () => {
      toggle.disabled = !input.value.trim();
      send.disabled = toggle.disabled || input.value === original || input.value.trim() === mention.trim();
    };
    sync();
    input.addEventListener('input', () => {
      sync();
      drafts.put(key, input.value);
      if (!main) drafts.put('active', key);
    });
    input.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !event.isComposing && !send.disabled) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    if (data.viewer) controls.append(send);
    else {
      const signIn = button(t('用 GitHub 登录', 'Sign in with GitHub'), login, 'qc-signin');
      signIn.prepend(github());
      controls.append(signIn);
    }
    form.append(input, preview, controls);
    form.onsubmit = event => {
      event.preventDefault();
      if (!data.viewer) return login();
      if (send.disabled) return;
      update({ action, id: target?.id, body: input.value }, key);
    };
    return form;
  }

  function comment(item, reply = false) {
    const author = el('strong', '', item.login);
    const meta = el('div', 'qc-meta', author);
    if (item.login.toLowerCase() === owner) meta.append(el('span', 'qc-owner', t('作者', 'Author')));
    const time = el('time', '', date.format(new Date(item.createdAt)));
    time.dateTime = item.createdAt;
    meta.append(link(item.url, time));
    if (item.lastEditedAt) meta.append(el('span', '', t('已编辑', 'Edited')));
    const content = el('div', 'qc-content', meta, el('div', 'qc-text', renderMarkdown(item.body)));
    const article = el('article', reply ? 'qc-reply' : 'qc-comment', avatar(item), content);
    const actions = el('div', 'qc-tools', reactions(item));
    function addAction(action, label) {
      const key = action + ':' + item.id;
      const target = reply ? { ...item, isReply: true } : item;
      const open = () => {
        feed.querySelector('.qc-content form')?.remove();
        active = key;
        const form = editor(action, target);
        content.append(form);
        return form;
      };
      actions.append(button(label, () => open().querySelector('textarea').focus()));
      if (active === key) content.append(editor(action, target));
    }
    content.append(actions);
    if (!data.discussion.locked) {
      addAction('reply', t('回复', 'Reply'));
      if (data.viewer && item.canEdit) addAction('edit', t('编辑', 'Edit'));
    }
    if (!reply) {
      for (const child of item.replies) article.append(comment(child, true));
    }
    return article;
  }

  function draw() {
    const { viewer, discussion, comments, truncated } = data;
    const count = comments.length;
    const replies = comments.reduce((n, c) => n + c.replies.length, 0);
    let stats = t(count + ' 条评论', count + (count === 1 ? ' comment' : ' comments'));
    if (replies) stats += t(' · ' + replies + ' 条回复', ' · ' + replies + (replies === 1 ? ' reply' : ' replies'));
    if (truncated) stats = t('部分讨论', 'Partial discussion');
    const top = el('div', 'qc-top');
    const list = el('div', 'qc-list');
    if (discussion) top.append(link(discussion.url, stats, 'qc-count'), reactions(discussion));
    const ordered = () => newest ? [...comments].reverse() : comments;
    const render = () => list.replaceChildren(...ordered().map(item => comment(item)));
    if (count > 1) {
      const select = el('select');
      select.setAttribute('aria-label', t('评论排序', 'Sort comments'));
      select.add(new Option(t('最早优先', 'Oldest first'), 'oldest'));
      select.add(new Option(t('最新优先', 'Newest first'), 'newest'));
      select.value = newest ? 'newest' : 'oldest';
      select.onchange = () => { newest = select.value === 'newest'; render(); };
      top.append(select);
    }
    render();
    feed.replaceChildren(top, list);
    if (truncated) feed.append(link(discussion.url, t('在 GitHub 查看完整讨论 ↗', 'Full discussion on GitHub ↗')));
    if (discussion?.locked) feed.append(el('div', 'qc-locked', t('讨论已锁定', 'Discussion locked')));
    else feed.append(editor('comment'));
    if (viewer) {
      feed.append(el('div', 'qc-session', github(), viewer.login,
        button(t('退出', 'Sign out'), () => update({ action: 'logout' }))));
    }
  }

  draw();
  panel.append(root);
  const url = new URL(location.href);
  if (url.searchParams.get('comments') === 'auth-error') {
    url.searchParams.delete('comments');
    history.replaceState(history.state, '', url);
    inform(t('GitHub 登录未完成，草稿已保留。', 'Sign-in was cancelled. Your draft is saved.'));
  }
}
