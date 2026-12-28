// The article and its comments accept untrusted text. Always build elements
// explicitly and restrict the handful of external navigation destinations.
export function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

export function button(label, onClick, cls) {
  const node = el('button', cls, label);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function link(url, label, cls) {
  const a = el('a', cls, label);
  if (url?.startsWith('https://github.com/')) {
    Object.assign(a, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  }
  return a;
}

export function github() {
  const icon = el('i', 'fa fa-github');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

export function avatar({ login, avatar }) {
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

export function iconButton(path, label, action, cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true,
    stroke: 'currentColor', fill: 'none', 'stroke-width': 1.7,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  })) svg.setAttribute(k, v);
  const line = document.createElementNS(svg.namespaceURI, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  const control = button(svg, action, cls);
  control.title = label;
  control.setAttribute('aria-label', label);
  return control;
}

// Use a disclosure with real links and buttons so Tab order and opening a
// GitHub link in a new tab still work without custom keyboard emulation.
export function options(label, createItems) {
  const popup = el('span', 'qc-menu');
  const trigger = iconButton('M5 12h.01M12 12h.01M19 12h.01', label, () => {
    toggle(popup.hidden);
  }, 'qc-trigger');
  trigger.querySelector('path').setAttribute('stroke-width', 3);
  const group = el('span', 'qc-options', trigger, popup);
  function toggle(open) {
    trigger.setAttribute('aria-expanded', String(open));
    popup.hidden = !open;
    if (open) {
      // Most readers never open a row menu. Create only the actions they need.
      if (!popup.childElementCount) popup.append(...createItems());
      popup.firstElementChild.focus({ preventScroll: true });
      popup.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }
  toggle(false);
  group.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !popup.hidden) {
      event.preventDefault();
      toggle(false);
      trigger.focus();
    }
  });
  group.addEventListener('focusout', event => {
    // WebKit focuses the non-tabbable parent article on a mouse press. Do
    // not hide a command before its click arrives. Outside pointer presses
    // are handled separately from Tab navigation.
    if (event.relatedTarget?.tabIndex >= 0 && !group.contains(event.relatedTarget)) toggle(false);
  });
  // Restore focus before an action opens another control, so cancelling a
  // dialog returns to a visible button, not to an item in a closed popup.
  popup.addEventListener('click', () => {
    trigger.focus({ preventScroll: true });
    toggle(false);
  }, true);
  return group;
}

export function confirmAction(root, title, detail, label, cancel, action, reasons) {
  const heading = el('h3', '', title);
  heading.id = 'qc-confirm-title';
  const info = el('p', '', detail);
  info.id = 'qc-confirm-detail';
  const dialog = el('dialog', 'qc-confirm', heading, info);
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.setAttribute('aria-describedby', info.id);
  if (reasons) dialog.append(reasons);
  const dismiss = button(cancel, () => dialog.close());
  dismiss.autofocus = true;
  dialog.append(el('div', 'qc-actions', dismiss, button(label, () => {
    dialog.close();
    action(reasons?.value);
  }, 'qc-danger')));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  root.append(dialog);
  dialog.showModal();
}

export function timeLabel(t) {
  const locale = t('zh-CN', 'en');
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
  const relative = new Intl.RelativeTimeFormat(locale);
  const units = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  return value => {
    const when = new Date(value);
    const delta = (Date.now() - when.getTime()) / 1000;
    const unit = units.find(([seconds]) => delta >= seconds);
    const text = unit ? relative.format(-Math.floor(delta / unit[0]), unit[1]) : t('刚刚', 'Just now');
    const time = el('time', '', text);
    time.dateTime = value;
    time.title = date.format(when);
    time.setAttribute('aria-label', text + ' · ' + time.title);
    return time;
  };
}
