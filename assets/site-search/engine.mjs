import { indexText, oneEdit, parseQuery } from './normalize.mjs';

const weights = { title: 120, sections: 89, keywords: 82, author: 72, summary: 60, body: 40 };

function aliases(groups, vocabulary) {
  const lookup = new Map();
  let longest = 1;
  for (const group of groups) {
    const keys = [...new Set(group.map(value => indexText(value, vocabulary).key).filter(Boolean))];
    for (const key of keys) {
      lookup.set(key, keys);
      longest = Math.max(longest, key.split(' ').length);
    }
  }
  // Treat “Temple of Heaven” as one alternative to 天坛, not three OR terms.
  return words => {
    const clauses = [];
    for (let i = 0; i < words.length;) {
      let n = Math.min(longest, words.length - i);
      let key;
      for (; n > 0; n--) {
        key = words.slice(i, i + n).map(w => w.key).join(' ');
        if (lookup.has(key) || n === 1) break;
      }
      const alternatives = lookup.get(key) || [];
      clauses.push([key, ...alternatives.filter(a => a !== key)].map((term, index) => ({
        term, alias: index > 0, prefix: !index && /^[a-z]{3,}$/.test(term) && !vocabulary.has(term)
      })));
      i += n;
    }
    return clauses;
  };
}

// Only complete Latin words match short queries (e.g. “AI” should not
// match “Beihai”). Prefix matches start at a word boundary and rank lower.
function locate(field, { term: key, prefix: allowPrefix }) {
  const left = /^\p{Script=Han}/u.test(key) ? '' : ' ';
  const right = /\p{Script=Han}$/u.test(key) ? '' : ' ';
  const needle = left + key;
  let index = field.padded.indexOf(needle + right);
  const prefix = index < 0;
  if (prefix && allowPrefix) index = field.padded.indexOf(needle);
  if (index < 0) return null;
  const start = index + left.length - 1;
  const at = field.offsets[start];
  const end = start + key.length;
  const term = field.text.slice(at, field.tails.get(end) ?? field.offsets[end - 1] + 1);
  const bonus = prefix ? -14 : field.key === key ? 27 : start === 0 ? 6 : 0;
  return { at, term, bonus };
}

// Hugo preserves table rows and paragraph boundaries in the search index.
// Keep an excerpt inside the matching block, even in very short paragraphs.
function excerpt(text, at = 0, term = '') {
  if (term) {
    const from = text.lastIndexOf('\n', at) + 1;
    const until = text.indexOf('\n', at + term.length);
    const line = text.slice(from, until < 0 ? text.length : until);
    const rating = /\s+(?:⭐\uFE0F?){1,5}\s*$/u;
    if (rating.test(line)) {
      const books = [];
      for (const row of text.split('\n')) {
        if (!row.includes(term) || !rating.test(row)) continue;
        const label = row.replace(/^\d+\s+/, '');
        books.push((label.includes(term) ? label : row).replace(rating,
          stars => ' · ' + stars.match(/⭐/g).length + ' 星'));
        if (books.length === 2) break;
      }
      if (books.length) return books.join('　/　');
    }
    text = line;
    at -= from;
  }
  const start = Math.max(0, at - 38);
  const end = start + 118;
  const snippet = text.slice(start, end).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, '').trim();
  return (start ? '…' : '') + snippet + (end < text.length ? '…' : '');
}

function rank({ doc, date, fields }, clauses) {
  let score = 1;
  let titleHit = false;
  let bestText;
  const terms = new Set();
  for (const alternatives of clauses) {
    const first = alternatives[0].term;
    const year = /^(?:19|20)\d{2}$/.test(first);
    let points = year && date.startsWith(first) ? 87 : 0;
    for (const field of fields) {
      if (year && field.name !== 'title') continue;
      let best;
      for (const variant of alternatives) {
        const hit = locate(field, variant);
        if (!hit) continue;
        const value = weights[field.name] + hit.bonus - (variant.alias ? 8 : 0);
        if (!best || value > best.value) best = { ...hit, value };
      }
      if (!best) continue;
      points = Math.max(points, best.value);
      terms.add(best.term);
      if (field.name === 'title') titleHit = true;
      if (field.name === 'body' || field.name === 'sections' || field.name === 'summary') {
        if (!bestText || field.name === 'body' && bestText.name !== 'body') {
          bestText = { ...best, name: field.name, text: field.text };
        }
      }
    }
    if (!points) return null;
    score += points;
  }
  const bodyHit = !titleHit && !!bestText && bestText.name !== 'summary';
  // Keep the passage anchor first, including when another field matched an alias.
  const anchor = bodyHit ? bestText.term : '';
  terms.delete(anchor);
  return {
    doc, score, bodyHit, terms: anchor ? [anchor, ...terms] : [...terms],
    snippet: bestText && !titleHit ? excerpt(bestText.text, bestText.at, bestText.term) : excerpt(doc.summary || doc.body || '')
  };
}

export function createEngine(documents, synonyms = []) {
  const vocabulary = new Map();
  const index = documents.map(doc => {
    const fields = [];
    for (const name of Object.keys(weights)) {
      const value = doc[name];
      if (!value) continue;
      const text = Array.isArray(value) ? value.join(' ') : value;
      const field = indexText(text, name === 'body' || name === 'summary' ? null : vocabulary);
      fields.push({ ...field, name, padded: ' ' + field.key + ' ' });
    }
    return { doc, fields, date: String(doc.date || '') };
  });
  const expand = aliases(synonyms, vocabulary);
  const han = synonyms.flat().filter(word => /^\p{Script=Han}+$/u.test(word))
    .sort((a, b) => b.length - a.length);

  // Only split a phrase like 上海彩虹 if every part is a known topic.
  // Prefer 上海外滩 over 上海 + 外滩 and leave unknown book titles intact.
  function splitPhrase(word) {
    if (!/^\p{Script=Han}{2,}$/u.test(word.key)) return word;
    const parts = [];
    let offset = 0;
    while (offset < word.key.length) {
      const key = han.find(topic => word.key.startsWith(topic, offset));
      if (!key || parts.length === 16) return word;
      parts.push({ key });
      offset += key.length;
    }
    return parts;
  }

  function find(words, date) {
    const clauses = expand(words);
    if (clauses.some(([{ term }]) => /^[a-z]$/.test(term))) return [];
    const matches = [];
    for (const item of index) {
      if (date && !(date.length === 2 ? item.date.slice(5, 7) === date : item.date.startsWith(date))) continue;
      const result = rank(item, clauses);
      if (result) matches.push(result);
    }
    matches.sort((a, b) => b.score - a.score ||
      String(b.doc.date || '').localeCompare(String(a.doc.date || '')));
    const seen = new Set();
    return matches.filter(({ doc }) => {
      if (seen.has(doc.url)) return false;
      seen.add(doc.url);
      return true;
    });
  }

  return function search(query) {
    const empty = { results: [], suggestion: '' };
    const input = String(query ?? '').trim();
    if (!input || input.length > 160) return empty;
    const { words, date } = parseQuery(input);
    if ((!words.length && !date) || words.length > 16) return empty;
    const results = find(words, date);
    if (results.length) return { results, suggestion: '' };
    const topics = words.flatMap(splitPhrase);
    if (topics.length > words.length && topics.length <= 16) {
      const matches = find(topics, date);
      if (matches.length) return { results: matches, suggestion: '' };
    }
    // Correct at most one English word, using titles and metadata only.
    // Never expand the whole body vocabulary or guess a short acronym.
    const unknown = words.filter(w => /^[a-z]{5,32}$/.test(w.key) && !vocabulary.has(w.key));
    if (unknown.length !== 1) return empty;
    const word = unknown[0];
    let attempts = 0;
    for (const [key, raw] of vocabulary) {
      if (!oneEdit(word.key, key)) continue;
      const corrected = find(words.map(w => w === word ? { key } : w), date);
      if (corrected.length) return { results: corrected, suggestion: input.normalize('NFKC').replace(word.raw, raw) };
      if (++attempts >= 4) break;
    }
    return empty;
  };
}
