// Export the same scene as the page, without taking a screenshot or loading
// another copy of the landscape renderer. Proofs never allocate a 4K bitmap.
const sizes = {
  phone: [1440, 3200], desktop: [3840, 2160], tablet: [2732, 2048],
  landscape: [2400, 1600], poetry: [1600, 2400], mascot: [1800, 2250]
};
const song = 'Georgia, "Songti SC", STSong, "Noto Serif SC", SimSun, serif';
const release = canvas => { canvas.width = canvas.height = 0; };

function inscription(ctx, view, fields, w, h, style) {
  const ink = view.dark ? '#e8e9e5' : '#243343';
  const muted = view.dark ? '#c5cbd0' : '#465969';
  const seal = view.dark ? '#d7755d' : '#a34432';
  const { title, date, poem } = fields;
  const line = (text, x, y, size, color = ink, width = w) => {
    ctx.font = size + 'px ' + song;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  };
  function vertical(text, x, y, size, color) {
    for (const c of text) {
      line(c, x, y, size, color);
      y += size * 1.21;
    }
  }
  function stamp(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(.024);
    ctx.fillStyle = seal;
    ctx.fillRect(-size * .75, -size * .8, size * 1.5, size * 2.8);
    ctx.textAlign = 'center';
    vertical(view.season, 0, 0, size, view.dark ? '#171d23' : '#fffaf1');
    ctx.restore();
  }
  ctx.textBaseline = 'middle';
  if (style === 'poetry') {
    // Right to left. Omit horizontal punctuation from upright verse columns.
    ctx.textAlign = 'center';
    const y = .115 * h;
    if (title) {
      vertical(view.name, w * .82, y, .077 * h);
      stamp(w * .82, y + .176 * h, .016 * h);
    }
    if (poem) {
      const x = w * (title ? .6 : .69);
      view.poem.lines.forEach((text, i) =>
        vertical(text.slice(0, -1), x - i * w * .094, y, .031 * h));
      vertical(view.poem.title, x - w * .28, y, .018 * h, muted);
      vertical(view.poem.author, x - w * .33, y, .018 * h, muted);
    }
    if (date) {
      vertical(view.lunar, w * .109, y, .016 * h, muted);
      line(view.date.replaceAll('-', '.'), w * .109, y + .245 * h, h * .014, muted);
    }
    return;
  }

  const phone = style === 'phone', centered = style === 'mascot';
  const x = w * (centered ? .5 : style === 'desktop' ? .12 : .076);
  const size = phone ? w * .146 : centered ? h * .095 : Math.min(h * .145, w * .093);
  const body = size * .335, small = size * .21;
  const height = (date ? size * .51 : 0) + (title ? size * 1.35 : 0) + (poem ? size * 1.42 : 0);
  // Keep the top quarter free of type on lock screens. Leave the right side
  // of the valley clear for the sun, pavilion and companion in all formats.
  let y = h * (phone ? .37 : centered ? .205 : .474) - height / 2;
  ctx.textAlign = centered ? 'center' : 'left';
  if (date) {
    line(view.date.replaceAll('-', '.') + '   ·   ' + view.lunar, x, y + small / 2, small, muted);
    y += size * .51;
  }
  if (title) {
    const left = centered ? x - size * 1.275 : x;
    ctx.textAlign = 'left';
    line(view.name, left, y + size * .51, size);
    stamp(left + size * 2.28, y + size * .4, small);
    ctx.textAlign = centered ? 'center' : 'left';
    y += size * 1.35;
  }
  if (poem) {
    line(view.poem.lines[0], x, y + body / 2, body);
    line(view.poem.lines[1], x, y + body * 2.05, body);
    line(view.byline, x, y + body * 3.61, small, muted);
  }
}

function footer(ctx, view, fields, w, h) {
  const { greeting, sender, brand } = fields;
  const size = w * .024;
  ctx.font = size + 'px ' + song;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = view.dark ? '#e8e9e5' : '#243343';
  // Keep graphemes intact, including emoji and Latin combining characters.
  const chars = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(greeting), s => s.segment)
    : Array.from(greeting);
  const width = sender || brand ? .655 * w : w;
  const lines = [''];
  for (const char of chars) {
    const i = lines.length - 1;
    if (ctx.measureText(lines[i] + char).width > width && !/^[，。！？、,.!?]/.test(char)) lines.push(char);
    else lines[i] += char;
  }
  const step = Math.min(size * 1.55, h / lines.length);
  lines.forEach((text, i) => ctx.fillText(text, 0, h / 2 + (i - (lines.length - 1) / 2) * step, width));
  ctx.textAlign = 'right';
  if (sender) {
    ctx.font = size * .9 + 'px ' + song;
    ctx.fillText(sender, w, h * (brand ? .35 : .5), .31 * w);
  }
  if (brand) {
    ctx.fillStyle = view.dark ? '#c5cbd0' : '#526275';
    ctx.font = 'italic ' + size * .71 + 'px Georgia, serif';
    ctx.fillText('zhgyqc.site', w, h * (sender ? .68 : .5));
  }
}

function compose(output, fields, view, draw, mascot, cache) {
  const { style, title, date, poem, greeting, sender, brand, card } = fields;
  const [width, height] = sizes[style];
  const scale = cache ? 1024 / Math.max(width, height) : 1;
  const W = output.width = Math.round(width * scale);
  const H = output.height = Math.round(height * scale);
  const pad = card ? Math.round(.031 * W) : 0;
  const foot = card && (greeting || sender || brand) ? Math.round(.083 * W) : 0;
  const w = W - 2 * pad, h = H - 2 * pad - foot;
  const wash = Boolean(title || date || poem || (!card && brand));
  const scene = cache?.canvas ?? (card ? document.createElement('canvas') : output);
  // Reuse the proof's base while typing. The final wallpaper is rendered
  // directly into its destination, so even the 4K option needs one canvas.
  try {
    if (!cache || w !== scene.width || h !== scene.height || wash !== cache.wash) {
      scene.width = w;
      scene.height = h;
      draw(scene, { portrait: h > w, wash, clockSpace: style === 'phone' });
      if (cache) cache.wash = wash;
    }
    const ctx = output.getContext('2d');
    ctx.resetTransform();
    if (scene !== output) {
      ctx.fillStyle = view.dark ? '#171d23' : '#f8f8f6';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(scene, pad, pad);
    }
    ctx.translate(pad, pad);
    if (fields.pet && mascot) {
      const featured = style === 'mascot';
      const size = w * (featured ? .374 : h > w ? .28 : .15);
      const x = w * (featured ? .844 : h > w ? .877 : .89);
      // The SVG has a transparent margin below the feet. Match their
      // contact point to the near bank, which scales with the painted valley.
      const valley = h > w ? Math.min(h * (style === 'phone' ? .5 : .575), w * .97) : h;
      const bank = h - valley * (featured ? 27 : 30) / 440;
      const y = bank + size * .032;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, '#121b2680');
      shade.addColorStop(1, '#121b2600');
      ctx.save();
      ctx.translate(x, bank);
      ctx.scale(size * .25, size * .035);
      ctx.fillStyle = shade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      ctx.drawImage(mascot, x - size / 2, y - size * .7, size, size * .7);
      ctx.restore();
    }
    ctx.save();
    inscription(ctx, view, fields, w, h, style);
    ctx.restore();
    if (foot) {
      ctx.translate(0, h);
      footer(ctx, view, fields, w, foot + pad);
    } else if (brand) {
      const unit = Math.min(w, h);
      ctx.font = 'italic ' + unit * .026 + 'px Georgia, serif';
      ctx.fillStyle = (style === 'phone' ? view.night : view.dark) ? '#e8e9e5' : '#445861';
      ctx.fillText('zhgyqc.site', w * .075, h - unit * .06);
    }
  } finally {
    if (!cache && scene !== output) release(scene);
  }
}

export function openPrint(kind, view, draw, mascot) {
  const dialog = document.getElementById('studio');
  if (dialog.open) return;
  const card = kind === 'postcard';
  const label = card ? '明信片' : '壁纸';
  const form = dialog.querySelector('form');
  const proof = dialog.querySelector('canvas');
  const submit = form.querySelector('#download');
  const status = form.querySelector('#feedback');
  const cache = { canvas: document.createElement('canvas') };
  const fields = name => form.elements.namedItem(name);
  const events = new AbortController();
  const { signal } = events;
  let frame, url, busy = false, version = 0;

  function options() {
    const value = name => fields(name).value.trim();
    const result = {
      card, style: value(card ? 'layout' : 'size'),
      greeting: card && value('greeting'), sender: card && value('sender')
    };
    for (const name of ['title', 'date', 'poem', 'pet', 'brand']) result[name] = fields(name).checked;
    return result;
  }
  function invalidate() {
    version++;
    if (url) URL.revokeObjectURL(url);
    url = null;
    status.replaceChildren();
  }
  function preview() {
    invalidate();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      try {
        compose(proof, options(), view, draw, mascot, cache);
      } catch {
        cache.wash = null;
        status.textContent = '预览未生成，请调整选项后重试。';
      }
    });
  }
  async function download(event) {
    event.preventDefault();
    if (busy) return;
    invalidate();
    const job = version;
    busy = submit.disabled = true;
    status.textContent = '正在生成高清图片…';
    const canvas = document.createElement('canvas');
    try {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (job !== version || !dialog.open) return;
      compose(canvas, options(), view, draw, mascot);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (job !== version || !dialog.open) return;
      if (!blob) throw new Error('Empty PNG');
      url = URL.createObjectURL(blob);
      const original = document.createElement('a');
      original.href = url;
      original.textContent = '查看原图';
      original.target = '_blank';
      original.rel = 'noopener';
      status.replaceChildren(original, '，可长按保存。');
      const link = document.createElement('a');
      link.download = [view.name, view.date, label].join('-') + '.png';
      link.href = url;
      form.append(link);
      link.click();
      link.remove();
    } catch {
      if (job === version) status.textContent = '图片未能保存，请重试或换个尺寸。';
    } finally {
      release(canvas);
      if (!signal.aborted) busy = submit.disabled = false;
    }
  }

  dialog.querySelector('#save-title').textContent = view.name + ' · ' + label;
  dialog.querySelector('#wall-fields').hidden = card;
  dialog.querySelector('#card-fields').hidden = !card;
  submit.disabled = false;
  fields('pet').disabled = !mascot;
  if (!mascot) fields('pet').checked = false;
  dialog.querySelector('#close').addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
  }, { signal });
  dialog.addEventListener('close', () => {
    events.abort();
    invalidate();
    cancelAnimationFrame(frame);
    release(cache.canvas);
    release(proof);
  }, { once: true });
  form.addEventListener('input', preview, { signal });
  form.addEventListener('submit', download, { signal });
  dialog.showModal();
  preview();
}
