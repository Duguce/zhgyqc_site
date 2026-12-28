import { renderMarkdown } from './comment-markdown.js';
import { button, el, github, iconButton } from './discussion-ui.js';

const limit = 10000;
const quoteWriters = new WeakMap();

// The article owns selection and attribution. Only the editor can safely
// leave preview, preserve the selection and update its own draft.
export function insertArticleQuote(form, markdown) {
  return quoteWriters.get(form)?.(markdown) ?? false;
}

// Keep drafts on this tab only. A reader may have open drafts for several
// articles and different replies. Blocked sessionStorage falls back to memory.
export function draftsFor(path) {
  const name = 'qinglan:comments:' + path;
  let entries = new Map();
  let stored = true;
  try { entries = new Map(JSON.parse(sessionStorage.getItem(name))); } catch { stored = false; }
  return {
    get stored() { return stored; },
    get(key) {
      const saved = entries.get(key);
      if (typeof saved === 'string') return saved;
      if (typeof saved?.text === 'string') return saved.text;
    },
    base(key) {
      const saved = entries.get(key);
      if (typeof saved?.original === 'string') return { original: saved.original, version: saved.version };
    },
    put(key, value, base) {
      if (value) entries.set(key, base ? { ...base, text: value } : value);
      else entries.delete(key);
      try {
        if (entries.size) sessionStorage.setItem(name, JSON.stringify([...entries]));
        else sessionStorage.removeItem(name);
        stored = true;
      } catch { stored = false; }
      return stored || !entries.size;
    }
  };
}

// One path for programmatic insertions, including length checks and input
// notifications. setRangeText by itself neither honours maxlength nor fires input.
function replace(input, start, end, text, caret = text.length, length = 0) {
  if (input.value.length - end + start + text.length > limit) return false;
  input.setRangeText(text, start, end, 'end');
  input.setSelectionRange(start + caret, start + caret + length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function toolbar(input, t, tooLong, shortcuts) {
  const bar = el('div', 'qc-toolbar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t('Markdown 格式', 'Markdown formatting'));
  const extra = el('div', 'qc-formats');
  const examples = el('div', 'qc-math-samples');
  const samples = button(t('公式示例', 'Math examples'), () => {
    showExamples(examples.hidden);
    if (!examples.hidden) examples.firstElementChild.focus();
  });
  function showExamples(open) {
    examples.hidden = !open;
    samples.setAttribute('aria-expanded', String(open));
  }
  const dots = iconButton('M5 12h.1M12 12h.1M19 12h.1',
    t('更多格式', 'More formats'), () => toggle(extra.hidden), 'qc-toolbar-more');
  dots.querySelector('path').setAttribute('stroke-width', 3);
  function toggle(open) {
    dots.setAttribute('aria-expanded', String(open));
    extra.hidden = !open;
    showExamples(false);
    if (open) dots.focus({ preventScroll: true });
  }
  toggle(false);
  bar.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !extra.hidden) {
      if (!examples.hidden) {
        showExamples(false);
        samples.focus();
      } else {
        toggle(false);
        dots.focus();
      }
    }
  });

  function format(label, before, after = '', icon = '', placeholder = label, block = false, key = '') {
    const insert = () => {
      const start = input.selectionStart, end = input.selectionEnd;
      const value = input.value;
      const selected = value.slice(start, end);
      const prefix = block && start && value[start - 1] !== '\n' ? '\n' + before : before;
      const suffix = block && end < value.length && value[end] !== '\n' ? after + '\n' : after;
      let body = selected || placeholder;
      if (block && !after) body = body.replaceAll('\n', '\n' + before);
      const url = selected && after === '](https://)';
      const offset = prefix.length + (url ? body.length + 2 : 0);
      if (!replace(input, start, end, prefix + body + suffix, offset,
        url ? 'https://'.length : body.length)) return tooLong();
      toggle(false);
      input.focus({ preventScroll: true });
    };
    const control = icon ? iconButton(icon, label, insert) : button(label, insert);
    if (key) {
      shortcuts.set(key.toLowerCase(), insert);
      control.setAttribute('aria-keyshortcuts', 'Control+' + key + ' Meta+' + key);
      control.title += ' (' + (/Mac|iP[ah]/.test(navigator.platform) ? '⌘' : 'Ctrl+') + key + ')';
    }
    (icon ? bar : extra).append(control);
  }
  format(t('加粗', 'Bold'), '**', '**', 'M7 4h6a4 4 0 0 1 0 8H7m0 0h7a4 4 0 0 1 0 8H7V4', undefined, false, 'B');
  format(t('斜体', 'Italic'), '*', '*', 'M11 4h9M4 20h9M15.5 4l-7 16', undefined, false, 'I');
  format(t('行内代码', 'Inline code'), '`', '`', 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16', 'code');
  format(t('引用', 'Quote'), '> ', '', 'M4 13v-7h6v7q0 4-5 5M4 13h6m4 0v-7h6v7q0 4-5 5m-1-5h6', undefined, true);
  format(t('链接', 'Link'), '[', '](https://)', 'M9 15l6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3m2-2 3-3a4 4 0 0 0-6-6l-3 3', undefined, false, 'K');
  format(t('标题', 'Heading'), '### ', '', '', undefined, true);
  format(t('删除线', 'Strikethrough'), '~~', '~~');
  format(t('列表', 'List'), '- ', '', '', t('列表项', 'List item'), true);
  format(t('任务', 'Task'), '- [ ] ', '', '', undefined, true);
  format(t('表格', 'Table'), '| ', ' | B |\n| --- | --- |\n| 1 | 2 |', '', 'A', true);
  format(t('公式', 'Math'), '$', '$', '', 'x^2');
  format(t('代码块', 'Code block'), '```python\n', '\n```', '', 'print("Hello")', true);
  format(t('图片', 'Image'), '![', '](https://)', '', t('图片说明', 'Alt text'));
  for (const [label, tex] of [
    [t('分数', 'Fraction'), '\\frac{a}{b}'],
    [t('根式', 'Root'), '\\sqrt{x^2 + y^2}'],
    [t('求和', 'Sum'), '\\sum_{i=1}^{n} x_i'],
    [t('积分', 'Integral'), '\\int_0^1 f(x)\\,dx'],
    [t('矩阵', 'Matrix'), '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}']
  ]) {
    const example = button(label, () => {
      // Samples do not overwrite selected prose. Select the sample for editing.
      const at = input.selectionEnd;
      if (!replace(input, at, at, '$$' + tex + '$$', 2, tex.length)) return tooLong();
      toggle(false);
      input.focus({ preventScroll: true });
    });
    example.title = tex;
    examples.append(example);
  }
  extra.append(samples, examples);
  bar.append(dots, extra);
  return bar;
}

function inFence(before) {
  let fence;
  for (const match of before.matchAll(/^(?:[ \t]*>)*[ \t]*(`{3,}|~{3,})([^\n]*)/gm)) {
    if (!fence) fence = match[1];
    else if (match[1].startsWith(fence) && !match[2].trim()) fence = null;
  }
  return !!fence;
}

function continueList(input, event, tooLong) {
  const at = input.selectionStart;
  if (at !== input.selectionEnd) return;
  const before = input.value.slice(0, at);
  const start = before.lastIndexOf('\n') + 1;
  const end = input.value.indexOf('\n', at);
  const line = input.value.slice(start, end < 0 ? undefined : end);
  const match = /^((?:[ \t]*>)*[ \t]*)([-*+]|\d{1,9}[.)])([ \t]+)(\[[ xX]\][ \t]+)?/.exec(line);
  if (!match || at < start + match[0].length || inFence(before)) return;
  event.preventDefault();
  const [, indent, bullet, space, task] = match;
  if (!line.slice(match[0].length).trim()) {
    // A second Enter exits the list, without leaving indentation behind.
    const quote = indent.slice(0, indent.lastIndexOf('>') + 1);
    replace(input, start, start + line.length, quote ? quote + ' ' : '');
  } else {
    const next = bullet.replace(/^\d+/, digits => String(Number(digits) + 1).padStart(digits.length, '0'));
    const marker = indent + next + space + (task ? '[ ] ' : '');
    if (!replace(input, at, at, '\n' + marker)) tooLong();
  }
}

function imagePaste(input, event, t, keepLink) {
  const paste = event.clipboardData;
  const raw = paste?.getData('text/plain');
  const at = input.selectionStart;
  // Leave ordinary clipboard handling and existing link destinations alone.
  if (!raw || paste.files?.length || at !== input.selectionEnd || raw.length > 2048 ||
      !/^https:\/\/[^\s\\<>"`\0-\x1f]+$/i.test(raw)) return;
  let url;
  try { url = new URL(raw); } catch { return; }
  if (url.username || url.password || url.port ||
      !(/\.(?:png|jpe?g|gif|avif|webp)$/i.test(url.pathname) ||
        (url.hostname === 'github.com' && /^\/user-attachments\/assets\/[\da-f-]{36}$/i.test(url.pathname)))) return;
  const before = input.value.slice(0, at);
  const line = before.slice(before.lastIndexOf('\n') + 1);
  if (/\]\([^)]*$/.test(line) || line.match(/`+/g)?.length % 2 || inFence(before)) return;
  const src = raw.replaceAll('(', '%28').replaceAll(')', '%29');
  const markdown = '![' + t('图片', 'Image') + '](' + src + ')';
  if (input.value.length + markdown.length > limit) return;
  event.preventDefault();
  replace(input, at, at, markdown);
  keepLink.hidden = false;
  keepLink.onclick = () => {
    // Hide on the next keystroke, so undo never reverts later edits.
    if (input.value.slice(at, at + markdown.length) === markdown) replace(input, at, at + markdown.length, raw);
    input.focus();
  };
}

function autoSize(input) {
  if (CSS.supports('field-sizing', 'content')) return;
  function size() {
    if (input.hidden || !input.isConnected) return;
    const top = input.scrollTop;
    input.style.height = 'auto';
    if (input.rows > 1) input.style.height = input.scrollHeight + 'px';
    input.scrollTop = top;
  }
  // ResizeObserver also catches mounting with a restored draft and rotating
  // the phone. Width changes only, so our height adjustment cannot loop.
  let width;
  new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return;
    width = entry.contentRect.width;
    size();
  }).observe(input);
  input.addEventListener('input', size);
}

// A restored edit must never silently overwrite a newer GitHub revision.
// Require an explicit review even for drafts saved before versions existed.
function reviewEdit(t, base, target, accept) {
  const review = el('details', 'qc-review');
  const title = el('summary', '', base
    ? t('原评论已更新，请对照后再保存。', 'Comment changed. Review it before saving.')
    : t('旧草稿缺少版本信息，请核对原文。', 'This draft has no version. Review the current comment.'));
  review.append(title);
  if (base) review.append(el('strong', '', t('编辑前', 'Before editing')), el('p', '', base.original));
  review.append(el('strong', '', t('当前原文', 'Current comment')), el('p', '', target.body),
    button(t('已核对，继续编辑', 'Reviewed, continue editing'), () => {
      review.remove();
      accept();
    }));
  return review;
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
  const saved = drafts.get(key);
  const current = editing ? { original, version: target.version } : undefined;
  let base = editing && saved ? drafts.base(key) : current;
  let needsReview = editing && !!saved && (!base?.version || base.version !== target.version);
  const form = el('form', 'qc-editor');
  const input = el('textarea');
  input.setAttribute('aria-label', label);
  Object.assign(input, { placeholder: label, rows: 1, maxLength: limit, required: true,
    value: saved ?? (original || mention) });
  input.setSelectionRange(input.value.length, input.value.length);
  autoSize(input);

  const preview = el('div', 'qc-text qc-preview');
  preview.hidden = true;
  const tooLong = () => inform(t('文字过长，请缩短后再插入。', 'Shorten your text before inserting more.'), false, form);
  const shortcuts = new Map();
  const tools = toolbar(input, t, tooLong, shortcuts);
  const status = el('span', 'qc-draft');
  status.setAttribute('role', 'status');
  const keepLink = button(t('保留普通链接', 'Keep plain link'), null, 'qc-paste-link');
  keepLink.hidden = true;
  const feedback = el('div', 'qc-feedback', status, keepLink);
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
  function write() {
    preview.hidden = true;
    preview.replaceChildren();
    tools.hidden = input.hidden = feedback.hidden = false;
    toggle.textContent = t('预览', 'Preview');
    input.focus({ preventScroll: true });
  }
  const toggle = button(t('预览', 'Preview'), () => {
    if (!preview.hidden) {
      write();
      input.scrollIntoView({ block: 'nearest' });
      return;
    }
    preview.replaceChildren(renderMarkdown(input.value, zh));
    preview.hidden = false;
    tools.hidden = input.hidden = feedback.hidden = true;
    toggle.textContent = t('继续写', 'Write');
    toggle.focus({ preventScroll: true });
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
  submit.setAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');
  function draftStatus(hasDraft, restored = false) {
    const unavailable = hasDraft && !drafts.stored;
    const message = !hasDraft ? '' : unavailable
      ? t('无法暂存，离开此页前请复制草稿。', 'Storage unavailable. Copy your draft before leaving.')
      : restored ? t('已恢复草稿', 'Draft restored') : t('草稿已存于此标签页', 'Draft saved in this tab');
    if (status.textContent !== message) status.textContent = message;
    status.classList.toggle('is-warning', unavailable);
  }
  function sync() {
    toggle.disabled = !input.value.trim();
    submit.disabled = needsReview || toggle.disabled || input.value === original ||
      input.value.length > limit || input.value.trim() === mention.trim();
  }
  function save() {
    sync();
    keepLink.hidden = true;
    const value = editing && !needsReview && input.value === original ? '' : input.value;
    if (!main && drafts.get('active') !== key) drafts.put('active', key);
    drafts.put(key, value, base);
    draftStatus(!!value);
  }
  sync();
  draftStatus(!!saved, true);
  input.addEventListener('input', save);
  if (needsReview) form.append(reviewEdit(t, base, target, () => {
    base = current;
    needsReview = false;
    save();
    write();
  }));
  if (quote) {
    const partial = typeof quote === 'string';
    const excerpt = partial ? quote.replace(/([\\`*_[\]<>~$|])/g, '\\$1') :
      target.body.length > 600 ? Array.from(target.body).slice(0, 600).join('') + '…' : target.body;
    const quoted = '> ' + excerpt.trim().replace(/\r\n?|\n/g, '\n> ') + '\n\n';
    if (!replace(input, 0, 0, quoted)) tooLong();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  let composing = false, literalBreak = false;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; });
  if (main) quoteWriters.set(form, markdown => {
    if (composing || !markdown?.trim() || !form.isConnected || form.closest('[inert]')) return false;
    const at = input.selectionEnd;
    const before = input.value.slice(0, at);
    const gap = before && !before.endsWith('\n\n') ? before.endsWith('\n') ? '\n' : '\n\n' : '';
    const block = gap + markdown.trim().replace(/\r\n?/g, '\n') + '\n\n';
    if (input.value.length + block.length > limit) {
      inform(t('引用太长，原草稿已保留。', 'Quote too long. Your draft is unchanged.'), false, form);
      form.scrollIntoView({ block: 'end' });
      return false;
    }
    write();
    replace(input, at, at, block);
    input.scrollIntoView({ block: 'center' });
    return true;
  });
  input.addEventListener('paste', event => {
    if (!composing) imagePaste(input, event, t, keepLink);
  });
  input.addEventListener('beforeinput', event => {
    // Virtual keyboards often send beforeinput without a useful keydown.
    if (!literalBreak && !composing && !event.isComposing && event.cancelable && event.inputType === 'insertLineBreak') {
      continueList(input, event, tooLong);
    }
  });
  input.addEventListener('keyup', () => { literalBreak = false; });
  input.addEventListener('keydown', event => {
    literalBreak = event.key === 'Enter' && (event.shiftKey || event.altKey || event.keyCode === 229);
    if (composing || event.isComposing || event.keyCode === 229 || event.altKey || event.shiftKey) return;
    if (!event.metaKey && !event.ctrlKey) {
      if (event.key === 'Enter') continueList(input, event, tooLong);
      return;
    }
    const insert = shortcuts.get(event.key?.toLowerCase());
    if (insert) {
      event.preventDefault();
      if (!event.repeat) insert();
    } else if (event.key === 'Enter' && !submit.disabled) {
      event.preventDefault();
      if (!event.repeat) form.requestSubmit();
    }
  });
  if (signedIn) controls.append(submit);
  else {
    const signIn = button(t('用 GitHub 登录', 'Sign in with GitHub'), () => login(main ? undefined : key), 'qc-signin');
    signIn.prepend(github());
    controls.append(signIn);
  }
  form.append(tools, input, feedback, preview, controls);
  form.onsubmit = event => {
    event.preventDefault();
    if (composing) return;
    if (!signedIn) return login(main ? undefined : key);
    if (submit.disabled) return;
    send({ action, id: target?.id, body: input.value, baseVersion: base?.version }, key);
  };
  return form;
}
