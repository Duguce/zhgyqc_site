import { renderMarkdown } from './comment-markdown.js';
import { button, el, github, iconButton } from './discussion-ui.js';

const limit = 10000;

// Keep drafts on this tab only. A reader may have open drafts for several
// articles and different replies. Blocked sessionStorage falls back to memory.
export function draftsFor(path) {
  const name = 'qinglan:comments:' + path;
  let entries = new Map();
  try { entries = new Map(JSON.parse(sessionStorage.getItem(name))); } catch {}
  return {
    get: key => typeof entries.get(key) === 'string' ? entries.get(key) : undefined,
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

function toolbar(input, t, inform) {
  const bar = el('div', 'qc-toolbar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t('Markdown 格式', 'Markdown formatting'));
  const extra = el('div', 'qc-formats');
  const dots = iconButton('M5 12h.1M12 12h.1M19 12h.1',
    t('更多格式', 'More formats'), () => toggle(extra.hidden), 'qc-toolbar-more');
  dots.querySelector('path').setAttribute('stroke-width', 3);
  function toggle(open) {
    dots.setAttribute('aria-expanded', String(open));
    extra.hidden = !open;
    if (open) dots.focus({ preventScroll: true });
  }
  toggle(false);
  bar.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !extra.hidden) {
      toggle(false);
      dots.focus();
    }
  });

  function format(label, before, after = '', icon = '', placeholder = label, block = false) {
    const insert = () => {
      const start = input.selectionStart, end = input.selectionEnd;
      const value = input.value;
      const selected = value.slice(start, end);
      const prefix = block && start && value[start - 1] !== '\n' ? '\n' + before : before;
      const suffix = block && end < value.length && value[end] !== '\n' ? after + '\n' : after;
      let body = selected || placeholder;
      if (block && !after) body = body.replaceAll('\n', '\n' + before);
      if (value.length - selected.length + prefix.length + body.length + suffix.length > limit) {
        inform(t('文字过长，请缩短后再插入。', 'Shorten your text before inserting more.'));
        return;
      }
      input.setRangeText(prefix + body + suffix, start, end, 'end');
      toggle(false);
      input.focus({ preventScroll: true });
      const at = start + prefix.length;
      if (selected && after === '](https://)') {
        const url = at + body.length + 2;
        input.setSelectionRange(url, url + 'https://'.length);
      } else input.setSelectionRange(at, at + body.length);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    if (icon) bar.append(iconButton(icon, label, insert));
    else extra.append(button(label, insert));
  }
  format(t('加粗', 'Bold'), '**', '**', 'M7 4h6a4 4 0 0 1 0 8H7m0 0h7a4 4 0 0 1 0 8H7V4');
  format(t('斜体', 'Italic'), '*', '*', 'M11 4h9M4 20h9M15.5 4l-7 16');
  format(t('行内代码', 'Inline code'), '`', '`', 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16', 'code');
  format(t('引用', 'Quote'), '> ', '', 'M4 13v-7h6v7q0 4-5 5M4 13h6m4 0v-7h6v7q0 4-5 5m-1-5h6', undefined, true);
  format(t('链接', 'Link'), '[', '](https://)', 'M9 15l6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3m2-2 3-3a4 4 0 0 0-6-6l-3 3');
  format(t('标题', 'Heading'), '### ', '', '', undefined, true);
  format(t('删除线', 'Strikethrough'), '~~', '~~');
  format(t('列表', 'List'), '- ', '', '', t('列表项', 'List item'), true);
  format(t('任务', 'Task'), '- [ ] ', '', '', undefined, true);
  format(t('表格', 'Table'), '| ', ' | B |\n| --- | --- |\n| 1 | 2 |', '', 'A', true);
  format(t('公式', 'Math'), '$', '$', '', 'x^2');
  format(t('代码块', 'Code block'), '```python\n', '\n```', '', 'print("Hello")', true);
  format(t('图片', 'Image'), '![', '](https://)', '', t('图片说明', 'Alt text'));
  bar.append(dots, extra);
  return bar;
}

export function editor(context, action, target, quote = false) {
  const { drafts, t, zh, login, send, inform, signedIn } = context;
  const key = target ? action + ':' + target.id : 'comment';
  const main = !target;
  const editing = action === 'edit';
  const label = main ? t('写下你的想法…', 'Share a thought…') :
    editing ? t('编辑评论', 'Edit comment') : t('回复 ', 'Reply to ') + target.login;
  const mention = action === 'reply' && target.isReply ? '@' + target.login + ' ' : '';
  const original = editing ? target.body : '';
  const form = el('form', 'qc-editor');
  const input = el('textarea');
  input.setAttribute('aria-label', label);
  Object.assign(input, { placeholder: label, rows: 1, maxLength: limit, required: true,
    value: drafts.get(key) ?? (original || mention) });

  const preview = el('div', 'qc-text qc-preview');
  preview.hidden = true;
  const tools = toolbar(input, t, inform);
  const expand = () => {
    form.classList.add('is-open');
    input.rows = 3;
  };
  if (!main || input.value) expand();
  input.addEventListener('focus', expand);
  form.addEventListener('focusout', () => {
    if (main) requestAnimationFrame(() => {
      if (!input.value && !form.matches(':active') && !form.contains(document.activeElement)) {
        form.classList.remove('is-open');
        input.rows = 1;
      }
    });
  });
  const toggle = button(t('预览', 'Preview'), () => {
    preview.hidden = !preview.hidden;
    tools.hidden = input.hidden = !preview.hidden;
    if (preview.hidden) preview.replaceChildren();
    else preview.replaceChildren(renderMarkdown(input.value, zh));
    toggle.textContent = input.hidden ? t('继续写', 'Write') : t('预览', 'Preview');
    if (!input.hidden) input.focus();
  }, 'qc-preview-toggle');
  const controls = el('div', 'qc-actions', toggle);
  if (!main) controls.append(button(t('取消', 'Cancel'), () => {
    drafts.put('active', null);
    drafts.put(key, null);
    const article = form.closest('article');
    form.remove();
    article.focus({ preventScroll: true });
  }));
  const submit = button(editing ? t('保存', 'Save') : main ? t('发布评论', 'Post') : t('回复', 'Reply'), null, 'qc-submit');
  submit.type = 'submit';
  function sync() {
    toggle.disabled = !input.value.trim();
    submit.disabled = toggle.disabled || input.value === original || input.value.trim() === mention.trim();
  }
  sync();
  input.addEventListener('input', () => {
    sync();
    drafts.put(key, input.value);
    if (!main) drafts.put('active', key);
  });
  if (quote) {
    const excerpt = target.body.length > 600 ? target.body.slice(0, 600) + '…' : target.body;
    const quoted = '> ' + excerpt.trim().replace(/\r?\n/g, '\n> ') + '\n\n';
    if (input.value.length + quoted.length <= limit) {
      input.value = quoted + input.value;
      input.dispatchEvent(new Event('input'));
    } else inform(t('草稿过长，已保留原文。', 'Quote too long. Your draft is unchanged.'));
  }
  input.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !event.isComposing && !submit.disabled) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  if (signedIn) controls.append(submit);
  else {
    const signIn = button(t('用 GitHub 登录', 'Sign in with GitHub'), () => login(main ? undefined : key), 'qc-signin');
    signIn.prepend(github());
    controls.append(signIn);
  }
  form.append(tools, input, preview, controls);
  form.onsubmit = event => {
    event.preventDefault();
    if (!signedIn) return login(main ? undefined : key);
    if (submit.disabled) return;
    send({ action, id: target?.id, body: input.value }, key);
  };
  return form;
}
