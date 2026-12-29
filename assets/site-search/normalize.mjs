// Keep Han runs intact for substring matching. Separate changes of script and
// digits so “ＷＳＬ２网络” can also be found with “wsl 2”.
const words = /\p{Script=Han}+|\p{Number}+|(?:(?!\p{Script=Han})[\p{Letter}\p{Mark}])+/gu;
export function tokens(text) {
  const items = [];
  for (const { 0: raw, index } of text.matchAll(words)) {
    const key = raw.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();
    if (key) items.push({ raw, key, index });
  }
  return items;
}

// Preserve offsets into the original string, including the punctuation inside
// phrases. Highlighting and article deep links must use the actual spelling.
export function indexText(text, vocabulary) {
  const offsets = [];
  const tails = new Map();
  let key = '';
  for (const word of tokens(text)) {
    if (vocabulary && /^[a-z]{3,32}$/.test(word.key) && !vocabulary.has(word.key)) {
      vocabulary.set(word.key, word.raw);
    }
    if (key) {
      key += ' ';
      offsets.push(word.index);
    }
    key += word.key;
    for (let i = 0; i < word.key.length; i++) offsets.push(word.index + i);
    if (word.key.length !== word.raw.length) tails.set(key.length, word.index + word.raw.length);
  }
  return { key, text, offsets, tails };
}

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const monthYear = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+((?:19|20)\d{2})\b/i;

export function parseQuery(input) {
  let date = '';
  const calendar = /\b((?:19|20)\d{2})(?:\s*(?:年|[-./])\s*|\s+|(?=\d{2}\b))(\d{1,2})(?!\d)(?:(?:月|[-./])(\d{1,2})(?!\d)日?|月)?/;
  let text = input.normalize('NFKC')
    .replace(monthYear, (_, month, year) => year + '-' + (months.indexOf(month.slice(0, 3).toLowerCase()) + 1))
    .replace(calendar, (_, year, month, day) => {
      date = year + '-' + month.padStart(2, '0') + (day ? '-' + day.padStart(2, '0') : '');
      return ' ';
    }).replace(/(\d{4})年/g, '$1 ');
  if (!date) text = text.replace(/\b(\d{1,2})月/, (_, month) => {
    date = month.padStart(2, '0');
    return ' ';
  });
  return { date, words: tokens(text) };
}

// A single insertion, deletion, substitution, or adjacent transposition.
export function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + (a.length > b.length ? 1 : 0)) === b.slice(i + (b.length > a.length ? 1 : 0));
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
