(() => {
  'use strict';
  const root = document.getElementById('site-statistics');
  if (!root) return;
  const byId = id => document.getElementById(`stats-${id}`);
  const number = new Intl.NumberFormat('en-US');
  const average = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
  const clock = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
  const calendar = new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Shanghai', year: 'numeric', month: 'short', day: 'numeric'});
  const shortCalendar = new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Shanghai', month: 'short', day: 'numeric'});
  const compact = new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1});
  const buttons = [...root.querySelectorAll('[data-period]')];
  const sectionNames = {home: 'Home', blogs: 'Blog', moments: 'Moments'};
  const sourceNames = new Map([['github.com', 'GitHub'], ['scholar.google.com', 'Google Scholar']]);
  let snapshot, period = '7';

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function notice(text) {
    byId('notice').textContent = text;
    byId('notice').hidden = !text;
  }
  function validPath(path) {
    return typeof path === 'string' && path.length < 1200 && !/[?#\\\s]/.test(path) &&
      (path === '/' || /^\/(blogs|moments)\/(?!\/)/.test(path)) &&
      !path.split('/').some(part => /^(\.|%2e){1,2}$/i.test(part));
  }
  function validate(data) {
    if (!data || data.version !== 1 || !['ready', 'not_configured'].includes(data.state)) throw new Error('Unsupported snapshot');
    if (data.state !== 'ready') return;
    for (const key of ['7', '30']) {
      const p = data.periods?.[key];
      if (!p || !Number.isSafeInteger(p.total) || p.total < 0 || !Number.isSafeInteger(p.pageCount) || p.pageCount < 0 ||
          !Number.isInteger(p.coveredDays) || p.coveredDays < 1 || p.coveredDays > Number(key) ||
          !Array.isArray(p.daily) || p.daily.length !== p.coveredDays ||
          !Array.isArray(p.pages) || p.pages.length > 5 || !Array.isArray(p.sources) || p.sources.length > 5) throw new Error('Invalid period');
      if (p.daily.some(d => !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isSafeInteger(d.visits) || d.visits < 0) ||
          p.daily.reduce((sum, d) => sum + d.visits, 0) !== p.total) throw new Error('Invalid daily totals');
      if (p.pages.some(row => !validPath(row.path) || typeof row.title !== 'string' || row.title.length > 500 ||
          !['home', 'blogs', 'moments'].includes(row.kind) || !Number.isSafeInteger(row.visits) || row.visits < 1)) throw new Error('Invalid page');
      if (p.sources.some(row => typeof row.name !== 'string' || row.name.length > 253 || !Number.isSafeInteger(row.visits) || row.visits < 1)) throw new Error('Invalid source');
    }
    if (!Number.isFinite(Date.parse(data.generatedAt)) || !Number.isFinite(Date.parse(data.dataThrough)) || !/^\d{4}-\d{2}-\d{2}$/.test(data.startedAt)) throw new Error('Invalid timestamp');
  }
  function dayStart(value) { return new Date(`${value}T00:00:00+08:00`); }
  function date(value, format = calendar) { return format.format(dayStart(value)); }
  function visitsLabel(count) { return `${number.format(count)} ${count === 1 ? 'visit' : 'visits'}`; }
  function pageLabel(page) {
    const pagination = /^\/(blogs|moments)\/page\/([1-9]\d*)\/?$/.exec(page.path);
    if (pagination) return `${sectionNames[pagination[1]]} · Page ${pagination[2]}`;
    if (page.path === '/blogs/') return sectionNames.blogs;
    if (!/[\u3400-\u9fff]/.test(page.title)) return page.title;
    const slug = page.path.split('/').filter(Boolean).at(-1).replace(/^\d{4}-\d{2}-\d{2}-/, '');
    if (!/^[a-z0-9-]+$/i.test(slug)) return page.kind === 'blogs' ? 'Blog article' : 'Moment';
    return slug.replace(/-/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
  }
  function timestamp(value) {
    const time = new Date(value);
    return `${shortCalendar.format(time)}, ${clock.format(time)}`;
  }
  function setTime(id, value, label) {
    const time = byId(id);
    time.dateTime = value;
    time.textContent = label;
  }
  function renderChart(daily) {
    const host = byId('chart');
    const readout = byId('readout');
    const previousDay = host.querySelector('[aria-pressed="true"]')?.dataset.date;
    const restoreFocus = host.contains(document.activeElement);
    const max = Math.max(...daily.map(day => day.visits));

    const ns = 'http://www.w3.org/2000/svg';
    const sparse = daily.length <= 3;
    const width = host.clientWidth || 700;
    const narrow = width < 440;
    const height = narrow ? 152 : 174;
    const top = 19;
    const baseline = height - 23;
    const plotWidth = sparse ? Math.min(width - 44, daily.length * 120) : width - 44;
    const left = sparse ? (width - plotWidth) / 2 : 34;
    const step = plotWidth / daily.length;
    const unit = 10 ** Math.floor(Math.log10(Math.max(1, max / 2)));
    const upper = Math.max(4, Math.ceil(max / (2 * unit)) * 2 * unit);
    const scaleY = value => baseline - (baseline - top) * value / upper;
    const points = daily.map((day, i) => [left + (i + .5) * step, scaleY(day.visits)]);
    const cutoffDay = calendar.format(new Date(snapshot.dataThrough));
    const partialIndex = daily.findIndex(day => date(day.date) === cutoffDay);
    byId('partial-key').hidden = partialIndex === -1;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('aria-hidden', 'true');

    function shape(tag, attrs, text, parent = svg) {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
      if (text !== undefined) node.textContent = text;
      parent.append(node);
      return node;
    }

    const defs = shape('defs', {});
    const gradient = shape('linearGradient', {id: 'stats-bar-gradient', x2: '0%', y2: '100%'}, undefined, defs);
    shape('stop', {offset: '0%', class: 'stats-bar-stop'}, undefined, gradient);
    shape('stop', {offset: '100%', class: 'stats-bar-stop', 'stop-opacity': .56}, undefined, gradient);
    if (partialIndex !== -1) {
      const pattern = shape('pattern', {id: 'stats-partial-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse'}, undefined, defs);
      shape('path', {d: 'M-1 1L1 -1 M0 8L8 0 M7 9L9 7', class: 'stats-chart-hatch'}, undefined, pattern);
      shape('rect', {x: left + partialIndex * step, y: top, width: step, height: baseline - top, rx: 4, class: 'stats-chart-partial-band'});
    }

    for (const value of [0, upper / 2, upper]) {
      const y = scaleY(value);
      shape('line', {x1: left, y1: y, x2: left + plotWidth, y2: y, class: value === 0 ? 'stats-baseline' : 'stats-grid-line'});
      shape('text', {x: left - 8, y: y + 4, 'text-anchor': 'end'}, compact.format(value));
    }
    const showDailyLabels = daily.length <= 7;
    const labelCount = showDailyLabels ? daily.length : narrow ? 3 : 5;
    for (let label = 0; label < labelCount; label++) {
      const i = Math.round(label * (daily.length - 1) / Math.max(1, labelCount - 1));
      const [center] = points[i];
      const x = showDailyLabels ? center : label === 0 ? left : label === labelCount - 1 ? left + plotWidth : center;
      const anchor = showDailyLabels ? 'middle' : label === 0 ? 'start' : label === labelCount - 1 ? 'end' : 'middle';
      const value = showDailyLabels && i > 0 ? String(Number(daily[i].date.slice(-2))) : date(daily[i].date, shortCalendar);
      shape('text', {x, y: height - 5, 'text-anchor': anchor}, value);
    }

    const barWidth = Math.min(40, step * .54);
    const bars = daily.map((day, i) => {
      const [x, y] = points[i];
      const classes = i === partialIndex ? 'stats-chart-bar is-partial' : 'stats-chart-bar';
      if (showDailyLabels) {
        const exact = number.format(day.visits);
        const label = exact.length * 8 <= step - 8 ? exact : compact.format(day.visits);
        shape('text', {x, y: y - 8, 'text-anchor': 'middle', class: 'stats-chart-value'}, label);
      }
      return day.visits
        ? shape('rect', {x: x - barWidth / 2, y, width: barWidth, height: baseline - y, rx: Math.min(4, barWidth / 3), class: classes})
        : shape('circle', {cx: x, cy: baseline - 2.5, r: 2.5, class: classes});
    });
    const stage = element('div', undefined, 'stats-chart-stage');
    const targets = element('div', undefined, 'stats-chart-targets');
    targets.setAttribute('role', 'group');
    targets.setAttribute('aria-label', 'Daily visits. Use the arrow keys to move between dates.');
    targets.style.inset = `${100 * top / height}% ${100 * (width - left - plotWidth) / width}% ${100 * (height - baseline) / height}% ${100 * left / width}%`;

    let active;
    function dayVisits(index) {
      const visits = visitsLabel(daily[index].visits);
      return index === partialIndex ? visits + ' so far' : visits;
    }
    const days = daily.map((day, i) => {
      const button = element('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.dataset.date = day.date;
      button.setAttribute('aria-label', `${date(day.date)}: ${dayVisits(i)}`);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') select(i); });
      button.addEventListener('click', () => select(i));
      button.addEventListener('focus', () => select(i));
      button.addEventListener('keydown', event => {
        const next = {ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: daily.length - 1}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        days[Math.max(0, Math.min(next, days.length - 1))].focus();
      });
      return button;
    });

    function select(i) {
      if (active !== undefined) {
        days[active].tabIndex = -1;
        days[active].setAttribute('aria-pressed', 'false');
        bars[active].classList.remove('is-active');
      }
      active = i;
      days[i].tabIndex = 0;
      days[i].setAttribute('aria-pressed', 'true');
      bars[i].classList.add('is-active');
      readout.textContent = `${date(daily[i].date, shortCalendar)} · ${dayVisits(i)}`;
    }

    const previousIndex = daily.findIndex(day => day.date === previousDay);
    select(previousIndex === -1 ? daily.length - 1 : previousIndex);
    targets.append(...days);
    stage.append(svg, targets);
    host.replaceChildren(stage);
    if (restoreFocus) days[active].focus({preventScroll: true});
  }
  function appendRankingRow(host, name, visits, total) {
    const share = total ? Math.min(100, 100 * visits / total) : 0;
    const shareLabel = share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
    const row = element('li', undefined, 'stats-ranking-row');
    const track = element('div', undefined, 'stats-share-track');
    const fill = element('span');
    track.setAttribute('aria-hidden', 'true');
    fill.style.width = `${share}%`;
    track.append(fill);
    row.append(name, element('span', number.format(visits), 'stats-row-count'), track,
      element('span', shareLabel, 'stats-row-share'));
    host.append(row);
  }
  function renderPages(pages, total) {
    const host = byId('pages'); host.replaceChildren();
    if (!pages.length) host.append(element('li', 'No visits recorded yet.', 'stats-placeholder'));
    const base = new URL(root.dataset.siteRoot, location.origin);
    for (const page of pages) {
      const target = new URL(page.path.slice(1), base);
      if (target.origin !== location.origin || !target.pathname.startsWith(base.pathname)) continue;
      const name = element('div', undefined, 'stats-row-name');
      const link = element('a', pageLabel(page));
      link.href = target.href;
      name.append(link);
      if (!/^\/(blogs|moments)\/(page\/\d+\/)?$/.test(page.path)) {
        name.append(element('span', sectionNames[page.kind], 'stats-row-label'));
      }
      appendRankingRow(host, name, page.visits, total);
    }
  }
  function renderSources(sources, total) {
    const host = byId('sources'); host.replaceChildren();
    if (!sources.length) host.append(element('li', 'No source data yet.', 'stats-placeholder'));
    for (const source of sources) {
      const name = element('div', sourceNames.get(source.name) || source.name, 'stats-row-name');
      if (source.name === 'Direct or unknown') name.title = 'Visits without referrer information';
      appendRankingRow(host, name, source.visits, total);
    }
  }
  function render() {
    const p = snapshot.periods[period];
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.period === period)));
    byId('range').textContent = calendar.formatRange(dayStart(p.start), dayStart(p.end));
    byId('total').textContent = number.format(p.total);
    byId('average').textContent = average.format(p.total / p.coveredDays);
    byId('page-count').textContent = number.format(p.pageCount);
    renderChart(p.daily); renderPages(p.pages, p.total); renderSources(p.sources, p.total);
  }
  async function load() {
    root.dataset.state = 'loading';
    byId('retry').hidden = true;
    byId('status').textContent = 'Loading statistics…';
    notice('');
    const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 8000);
    try {
      const source = new URL(root.dataset.source, location.href);
      if (source.origin !== location.origin) throw new Error('Unexpected origin');
      const response = await fetch(source, {signal: abort.signal, credentials: 'omit'});
      if (!response.ok) throw new Error('Snapshot unavailable');
      const text = await response.text();
      if (text.length > 100000) throw new Error('Snapshot too large');
      const data = JSON.parse(text); validate(data);
      if (data.state === 'not_configured') {
        root.dataset.state = 'pending';
        byId('status').textContent = 'Statistics will appear after the first successful update.';
        return;
      }
      snapshot = data;
      setTime('started', data.startedAt, date(data.startedAt));
      setTime('through', data.dataThrough, timestamp(data.dataThrough));
      setTime('updated', data.generatedAt, timestamp(data.generatedAt));
      if (data.demo === true) notice('This preview uses sample data.');
      else if (Date.now() - Date.parse(data.generatedAt) > 86400000) notice('The last update is over 24 hours old.');
      else notice('');
      root.dataset.state = 'ready';
      render();
      buttons.forEach(button => { button.disabled = false; });
      byId('chart-caption').hidden = false;
      const status = byId('status');
      status.textContent = 'Statistics loaded. Updated every 6 hours.';
      status.classList.add('stats-sr-only');
      if (typeof ResizeObserver !== 'undefined') {
        let lastWidth = 0;
        new ResizeObserver(entries => {
          const width = Math.round(entries[0].contentRect.width);
          if (width !== lastWidth) { lastWidth = width; renderChart(snapshot.periods[period].daily); }
        }).observe(byId('chart'));
      }
    } catch (_) {
      root.dataset.state = 'error';
      notice('');
      byId('status').textContent = 'Statistics are temporarily unavailable.';
      byId('retry').hidden = false;
    } finally { clearTimeout(timeout); }
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    period = button.dataset.period;
    render();
  }));
  byId('retry').addEventListener('click', load);
  load();
})();
