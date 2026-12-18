// Only the published site catalog is eligible to load inside the desk.
// Keep the deployment prefix when previewing a project site on localhost.
export function addressBook(home, catalog) {
  const paths = new Set([home.pathname]);
  const lists = new Set();
  for (const section of Object.values(catalog)) {
    if (section.path) lists.add(new URL(section.path,home).pathname);
    for (const item of [section,...Object.values(section.items || {})]) {
      if (item.path) paths.add(new URL(item.path,home).pathname);
    }
  }
  function resolve(url) {
    if (url.username || url.password || !['https:','http:'].includes(url.protocol)) return null;
    const canonical = url.origin === 'https://zhgyqc.site';
    if (canonical || url.origin === home.origin) {
      let path = url.pathname;
      if (canonical && !path.startsWith(home.pathname)) path = home.pathname + path.slice(1);
      if (!paths.has(path) && paths.has(path+'/')) path += '/';
      const page = path.match(/^(.*\/)page\/[1-9]\d*\/?$/);
      if (paths.has(path) || (page && lists.has(page[1]))) {
        const local = new URL(home);
        local.pathname = path;
        local.hash = url.hash;
        return {local, label:'zhgyqc.site'+(path === home.pathname ? '' : '/'+path.slice(home.pathname.length))+url.hash};
      }
    }
    return {external:url.href};
  }
  function input(value) {
    const text = value.trim();
    if (!text) return null;
    try {
      if (/^https?:\/\//i.test(text)) return resolve(new URL(text));
      if (/^[a-z][a-z\d+.\-]*:/i.test(text)) return null;
      if (/^\/(?!\/)/.test(text)) return resolve(new URL(text.slice(1),home));
      if (/^[^\s/?#@]+\.[a-z]{2,}(?:[/?#]|$)/i.test(text)) return resolve(new URL('https://'+text));
      return {external:'https://www.google.com/search?q='+encodeURIComponent(text)};
    } catch { return null; }
  }
  return {resolve,input};
}
