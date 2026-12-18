import { addressBook } from './navigation.mjs';

export function browser(panel,catalog,dismiss) {
  const find = selector => panel.querySelector(selector);
  const field = find('input');
  const display = find('.display');
  const notice = find('.notice');
  const retry = find('.retry');
  const back = find('.back'), forward = find('.forward');
  const home = new URL(panel.dataset.home,location.href);
  const book = addressBook(home,catalog);
  const history = [];
  let index = -1, active, pending, timeout;

  function cancel() {
    clearTimeout(timeout);
    pending?.remove();
    pending = null;
    display.removeAttribute('aria-busy');
    retry.hidden = true;
    retry.onclick = null;
    notice.textContent = '';
  }
  function reset() {
    cancel();
    active?.remove();
    active = null;
    history.length = 0;
    index = -1;
    field.setCustomValidity('');
    field.value = '';
    back.disabled = forward.disabled = true;
  }
  function bind(doc) {
    doc.addEventListener('keydown',e=>{
      if (e.key === 'Escape' && !e.defaultPrevented && !doc.querySelector('dialog[open]')) {
        e.preventDefault();
        dismiss();
      }
    });
    doc.addEventListener('click',e=>{
      const link = e.target.closest?.('a[href]');
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const url = new URL(link.href,doc.baseURI);
      if (['mailto:','tel:'].includes(url.protocol) || link.hasAttribute('download')) return;
      e.preventDefault();
      const destination = book.resolve(url);
      if (destination) visit(destination);
    });
  }
  function visit(entry,to = index+1,record = true) {
    if (!entry) {
      field.setCustomValidity('Enter a search or an HTTP or HTTPS address.');
      field.reportValidity();
      return;
    }
    if (entry.external) {
      window.open(entry.external,'_blank','noopener,noreferrer');
      field.value = history[index]?.label || '';
      return;
    }
    cancel();
    field.setCustomValidity('');
    field.value = entry.label;
    // A fresh browsing context avoids writing iframe navigations into
    // the room's #desk history. Keep the last good page while loading.
    const frame = pending = document.createElement('iframe');
    frame.title = entry.label;
    frame.dataset.projected = '';
    frame.inert = true;
    display.setAttribute('aria-busy','true');
    if (!active) notice.textContent = 'Opening '+entry.label+'…';
    function fail() {
      if (pending !== frame) return;
      cancel();
      notice.textContent = 'This page could not load.';
      retry.hidden = false;
      retry.onclick = () => visit(entry,to,record);
    }
    frame.onerror = fail;
    timeout = setTimeout(fail,15000);
    function reveal() {
      if (pending !== frame) return;
      const doc = frame.contentDocument;
      if (!doc?.querySelector('script[data-nest]')) return fail();
      bind(doc);
      doc.documentElement.dataset.theme = document.documentElement.dataset.theme;
      frame.title = doc.title;
      if (active) history[index].scroll = active.contentWindow.scrollY;
      if (record) history.splice(to,Infinity,entry);
      index = to;
      back.disabled = !index;
      forward.disabled = index === history.length-1;
      pending = null;
      cancel();
      active?.remove();
      active = frame;
      if (entry.scroll != null) frame.contentWindow.scrollTo({top:entry.scroll,behavior:'instant'});
      frame.inert = false;
    }
    frame.addEventListener('reader-ready',reveal,{once:true});
    frame.onload = reveal;
    frame.src = entry.local.href;
    display.append(frame);
  }
  field.onfocus = () => field.select();
  field.oninput = () => field.setCustomValidity('');
  field.onblur = () => field.setCustomValidity('');
  find('form').onsubmit = event => {
    event.preventDefault();
    visit(book.input(field.value));
  };
  back.onclick = () => visit(history[index-1],index-1,false);
  forward.onclick = () => visit(history[index+1],index+1,false);
  find('.home').onclick = () => visit(book.resolve(home));
  return {start:()=>visit(book.resolve(home)),reset};
}
