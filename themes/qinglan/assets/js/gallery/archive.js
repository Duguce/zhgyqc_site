// Choose row breaks together so portrait-heavy rows and short tails do not
// force abrupt height changes. Use actual aspect ratios, never crop to fill.
export function rows(ratios, width, gap) {
  const phone = width < 580;
  const target = phone ? width / 2.15 : Math.min(275, width / 3.15);
  const count = ratios.length;
  const cost = Array(count + 1).fill(Infinity);
  const breaks = [];
  cost[count] = 0;
  for (let i = count - 1; i >= 0; --i) {
    let sum = 0;
    for (let j = i; j < Math.min(i + (phone ? 3 : 8), count); ++j) {
      sum += ratios[j];
      const fit = (width - 1 - gap * (j - i)) / sum;
      const last = j === count - 1;
      const height = last ? Math.min(target * 1.15, fit) : fit;
      const loss = (height / target - 1) ** 2 + cost[j + 1]
        + (last && fit > target ? .25 * (1 - target / fit) : 0);
      if (loss < cost[i]) {
        breaks[i] = { end: j + 1, height };
        cost[i] = loss;
      }
    }
  }
  const widths = [];
  for (let i = 0; i < count;) {
    const { end, height } = breaks[i];
    while (i < end) widths.push(Math.floor(ratios[i++] * height * 10) / 10);
  }
  return widths;
}

export function createArchive(wall, grid, tiles) {
  const originals = tiles.slice();
  const ordered = tiles.slice().sort((a, b) => b.dataset.sort.localeCompare(a.dataset.sort)
    || (a.dataset.moment || '').localeCompare(b.dataset.moment || ''));
  const years = wall.querySelector('[data-years]');
  const separate = ordered.length > 500;
  const groups = new Map();
  const slots = new Map();
  let width = 0;
  let currentYear;
  const yearOf = tile => ordered.length > 50 ? tile.dataset.sort.slice(0, 4) || 'Undated' : '';
  for (const tile of ordered) {
    const year = yearOf(tile);
    if (!groups.has(year)) {
      const container = document.createElement('div');
      container.className = 'archive-year';
      if (year) {
        const title = document.createElement('h2');
        title.textContent = year;
        container.append(title);
        years?.add(new Option(year, year));
      }
      groups.set(year, { container, prints: [] });
    }
    groups.get(year).prints.push(tile);
  }

  function arrange() {
    if (!slots.size || !grid.clientWidth || width === grid.clientWidth) return;
    width = grid.clientWidth;
    const gap = parseFloat(getComputedStyle(grid).columnGap);
    for (const { prints, container } of groups.values()) {
      if (container.hidden) continue;
      const ratios = prints.map(tile => {
        const img = tile.firstElementChild;
        return img.getAttribute('width') / img.getAttribute('height');
      });
      const widths = rows(ratios, width, gap);
      prints.forEach((tile, i) => {
        tile.style.setProperty('--print-width', widths[i] + 'px');
        tile.firstElementChild.sizes = Math.ceil(widths[i]) + 'px';
      });
    }
  }

  function setYear(year) {
    currentYear = year;
    if (years) years.value = year;
    if (separate) {
      for (const [key, { container }] of groups) container.hidden = key !== year;
    }
    width = 0;
    arrange();
  }
  years?.addEventListener('change', () => {
    setYear(years.value);
    groups.get(currentYear).container.scrollIntoView({ block:'start' });
  });
  if (window.ResizeObserver) new ResizeObserver(arrange).observe(grid);
  else window.addEventListener('resize', arrange);

  return {
    open() {
      // Move the anchors themselves so Tab, the lightbox and visual order agree.
      for (const tile of originals) {
        const slot = document.createComment('');
        slots.set(tile, slot);
        tile.replaceWith(slot);
      }
      tiles.splice(0, tiles.length, ...ordered);
      for (const { container, prints } of groups.values()) {
        container.append(...prints);
        grid.append(container);
      }
      if (years) years.hidden = groups.size < 2;
      grid.classList.add('is-arranged');
      setYear(currentYear || yearOf(ordered[0]));
    },
    close() {
      for (const [tile, slot] of slots) slot.replaceWith(tile);
      slots.clear();
      for (const { container } of groups.values()) container.remove();
      if (years) years.hidden = true;
      tiles.splice(0, tiles.length, ...originals);
      grid.classList.remove('is-arranged');
    },
    reveal(tile) {
      if (separate && currentYear !== yearOf(tile)) setYear(yearOf(tile));
    }
  };
}
