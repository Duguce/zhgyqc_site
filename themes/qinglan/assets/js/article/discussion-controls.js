import { renderMarkdown } from './comment-markdown.js';
import { button, confirmAction, el, link, options } from './discussion-ui.js';

const emojis = { THUMBS_UP: '👍', THUMBS_DOWN: '👎', LAUGH: '😄', HOORAY: '🎉',
  CONFUSED: '😕', HEART: '❤️', ROCKET: '🚀', EYES: '👀' };
const names = {
  THUMBS_UP: ['赞', 'Thumbs up'], THUMBS_DOWN: ['不赞同', 'Thumbs down'], LAUGH: ['大笑', 'Laugh'],
  HOORAY: ['庆祝', 'Celebrate'], CONFUSED: ['困惑', 'Confused'], HEART: ['喜欢', 'Like'],
  ROCKET: ['火箭', 'Rocket'], EYES: ['关注', 'Eyes']
};

export function reactions(context, item) {
  const { t, signedIn, locked, react, login } = context;
  const bar = el('div', 'qc-reactions');
  bar.dataset.id = item.id;
  const counts = new Map(item.reactions.map(entry => [entry.content, entry]));
  function reaction(key, picker = false) {
    const entry = counts.get(key);
    const on = signedIn && !!entry?.viewerHasReacted;
    const heart = key === 'HEART' && !picker;
    const label = t(...names[key]);
    const control = button(heart ? (on ? '♥' : '♡') : emojis[key], () => {
      if (!signedIn) return login();
      if (picker) control.parentElement.remove();
      react(item, key, !on, bar);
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
  if (signedIn && !locked) {
    const more = button(el('i', 'fa fa-smile-o'), () => {
      const line = bar.parentElement;
      const old = line.nextElementSibling;
      if (old?.classList.contains('qc-picker')) {
        old.remove();
        more.setAttribute('aria-expanded', 'false');
        return;
      }
      const picker = el('div', 'qc-picker', ...Object.keys(emojis).map(key => reaction(key, true)));
      picker.setAttribute('role', 'group');
      picker.setAttribute('aria-label', more.getAttribute('aria-label'));
      picker.onkeydown = event => {
        if (event.key === 'Escape') { event.preventDefault(); more.click(); more.focus(); }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          const controls = Array.from(picker.children);
          const offset = event.key === 'ArrowLeft' ? -1 : 1;
          controls[(controls.indexOf(event.target) + offset + controls.length) % controls.length].focus();
        }
      };
      picker.onfocusout = event => {
        if (event.relatedTarget?.tabIndex >= 0 && !picker.contains(event.relatedTarget) && event.relatedTarget !== more) {
          picker.remove();
          more.setAttribute('aria-expanded', 'false');
        }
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

export function bodyFor(item, { t, zh }) {
  if (item.hidden) return el('div', 'qc-minimized', t('评论已隐藏', 'Hidden comment'));
  const text = item.body;
  const body = el('div', 'qc-text');
  const block = document.createDocumentFragment();
  block.append(body);
  // Avoid parsing or requesting embeds below a long comment's fold. An
  // excerpt, unlike a clipped container, has no invisible focusable links.
  const excerpt = Array.from(text.split('\n', 9).join('\n').slice(0, 1200)).slice(0, 600).join('');
  // A single code block has its own folding and copy controls. Never
  // interpret a cut-off Markdown link, table, formula, or code sample.
  const fences = text.match(/^ {0,3}(?:`{3,}|~{3,})/gm);
  const standaloneCode = fences?.length === 2 && /^(?:`{3,}|~{3,})/.test(text.trimStart())
    && /\n {0,3}(?:`{3,}|~{3,})\s*$/.test(text);
  if (excerpt === text || standaloneCode) body.append(renderMarkdown(text, zh));
  else {
    const toggle = button('', () => expand(toggle.getAttribute('aria-expanded') !== 'true'), 'qc-expand');
    function expand(full) {
      body.replaceChildren(full ? renderMarkdown(text, zh) : el('p', '', excerpt.trimEnd() + '…'));
      toggle.setAttribute('aria-expanded', String(full));
      toggle.textContent = full ? t('收起', 'Show less') : t('展开全文', 'Read more');
    }
    expand(false);
    block.append(toggle);
  }
  return block;
}

export function management({ t, root, send }, discussion) {
  const unlock = t('解锁讨论', 'Unlock discussion');
  const lock = t('锁定讨论', 'Lock discussion');
  const id = discussion.id;
  return options(t('讨论管理', 'Manage discussion'), () => [
    discussion.locked ? button(unlock, () => send({ action: 'unlock', id })) :
      button(lock, () => confirmAction(root, lock,
        t('锁定后，大家仍可阅读，暂时无法在本站发言、编辑或添加表情。',
          'Comments will stay visible. Posting, editing and reactions on this site will pause.'),
        t('确认锁定', 'Confirm lock'), t('取消', 'Cancel'), () => send({ action: 'lock', id })))
  ]);
}

function hideReasons(t) {
  const select = el('select');
  select.setAttribute('aria-label', t('隐藏原因', 'Reason for hiding'));
  const reasons = {
    OFF_TOPIC: t('偏离主题', 'Off topic'), SPAM: t('垃圾信息', 'Spam'),
    ABUSE: t('不当内容', 'Abuse'), DUPLICATE: t('重复内容', 'Duplicate'),
    OUTDATED: t('内容过时', 'Outdated'), RESOLVED: t('问题已解决', 'Resolved'),
    LOW_QUALITY: t('低质量内容', 'Low quality')
  };
  for (const [value, label] of Object.entries(reasons)) select.add(new Option(label, value));
  return select;
}

export function commentOptions(context, item, open, article) {
  return options(context.t('更多操作', 'More actions'), () => actions(context, item, open, article));
}

function actions({ t, root, send, inform, signedIn, locked }, item, open, article) {
  const { id } = item;
  const copy = t('复制评论链接', 'Copy comment link');
  const notify = message => inform(message, false, article.querySelector('.qc-content'));
  async function copyLink() {
    const url = location.origin + location.pathname + '#' + article.id;
    try {
      await navigator.clipboard.writeText(url);
      notify(t('评论链接已复制。', 'Comment link copied.'));
    } catch {
      const field = el('input', 'qc-copy-link');
      field.readOnly = true;
      field.value = url;
      field.setAttribute('aria-label', copy);
      const content = article.querySelector('.qc-content');
      content.querySelector('.qc-copy-link')?.remove();
      content.querySelector('.qc-meta').after(field);
      field.onblur = () => field.remove();
      field.focus();
      field.select();
    }
  }
  const items = [button(copy, copyLink)];
  if (!locked && !item.hidden) items.push(button(t('引用回复', 'Quote reply'), () => open('reply', true)));
  items.push(link(item.url, t('在 GitHub 查看', 'View on GitHub')));
  if (signedIn && !locked) {
    if (item.canEdit && !item.hidden) items.push(button(t('编辑', 'Edit'), () => open('edit')));
    if (item.canHide) {
      const hide = t('隐藏评论', 'Hide comment');
      items.push(item.hidden ? button(t('恢复评论', 'Restore comment'), () => send({ action: 'restore', id })) :
        button(hide, () => confirmAction(root, hide,
          t('请选择原因。这条评论也会在 GitHub 上隐藏，之后可以恢复。',
            'Choose a reason. This also hides the comment on GitHub. You can restore it later.'),
          t('确认隐藏', 'Confirm hide'), t('取消', 'Cancel'),
          classifier => send({ action: 'hide', id, classifier }), hideReasons(t))));
    }
    if (item.canDelete && !item.hidden) {
      const remove = t('删除评论', 'Delete comment');
      items.push(button(remove, () => {
        if (item.replyCount || item.replies?.length) {
          notify(t('这条评论已有回复，为保留对话，无法在本站删除。',
            'This comment has replies. Deletion is disabled here to preserve the conversation.'));
          return;
        }
        confirmAction(root, remove,
          t('将同时从本站和 GitHub 永久删除这条评论。此操作无法撤销。',
            'This permanently deletes the comment here and on GitHub. This cannot be undone.'),
          t('确认删除', 'Confirm deletion'), t('取消', 'Cancel'), () => send({ action: 'delete', id }));
      }, 'qc-danger'));
    }
  }
  return items;
}
