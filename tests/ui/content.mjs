import assert from 'node:assert/strict';

// Stress actual containers, including the clipped page wrapper where a
// document-level scrollWidth check alone would miss overflowing text.
export async function checkLongLabels(page) {
  const clipped = await page.evaluate(async () => {
    const changed = new Map();
    for (const selector of ['.hero-name', '.hero-contact', '.pub-title', '.pub-authors',
      '.pub-links a', '.timeline-title', '.nav-links a']) {
      const element = document.querySelector(selector);
      changed.set(element, [...element.childNodes]);
      element.textContent = '跨语言 · ' + 'ResearchGroup'.repeat(6);
    }
    await document.fonts.ready;
    const result = [...document.querySelectorAll('.wrapper, .hero, .pub-item, .nav, .nav-actions, .pub-body, .timeline-item')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
    for (const [element, children] of changed) element.replaceChildren(...children);
    return result;
  });
  assert.deepEqual(clipped, [], 'Overflow at ' + page.viewportSize().width + ': ' + clipped);
}

export const palette = {
  light: ['rgb(255, 255, 255)', 'rgb(36, 51, 67)', 'rgb(65, 78, 88)', 'rgb(128, 99, 37)', 'rgb(68, 95, 119)'],
  dark: ['rgb(32, 40, 48)', 'rgb(232, 233, 229)', 'rgb(197, 203, 208)', 'rgb(208, 183, 130)', 'rgb(167, 193, 210)']
};

export async function checkPublications(page, mode) {
  const cards = await page.locator('.pub-item').evaluateAll(items => Promise.all(items.map(async card => {
    const image = card.querySelector('.pub-thumb img');
    image.loading = 'eager';
    await image.decode();
    // currentSrc decoded without srcset gives true resource pixels, whereas
    // image.naturalWidth may be density-corrected by the browser.
    const source = new Image();
    source.src = image.currentSrc;
    await source.decode();
    const { width, height } = image.getBoundingClientRect();
    const selectors = ['.pub-title', '.pub-authors', '.pub-venue-short', '.pub-links a'];
    const range = document.createRange();
    const box = card.getBoundingClientRect();
    const lines = [...card.querySelectorAll('.pub-body > span')].map(el => {
      range.selectNodeContents(el);
      return [...range.getClientRects()].map(rect => [
        rect.x - box.x, rect.y - box.y, rect.width, rect.height
      ].map(Math.round));
    });
    const colors = selectors.map(s => getComputedStyle(card.querySelector(s)).color);
    return {
      layout: [box.width, box.height, width, height, ...lines],
      palette: [getComputedStyle(card).backgroundColor, ...colors],
      fit: getComputedStyle(image).objectFit,
      density: width && height && Math.max(source.naturalWidth / width, source.naturalHeight / height),
      title: card.querySelector('.pub-title').textContent.trim()
    };
  })));
  assert.ok(cards.length);
  for (const card of cards) {
    assert.deepEqual(card.palette, palette[mode], card.title);
    assert.equal(card.fit, 'contain', card.title);
    assert.ok(card.density >= 2, card.title + ' has an undersized thumbnail');
  }
  return cards.map(card => card.layout);
}

// Keep the page usable during an outage, reject malformed data, then recover.
export async function checkInteractions(page, site) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(site + '/moments/');
  await page.evaluate(() => document.fonts.ready);
  const photos = page.locator('.collection-photos');
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    const link = await photos.boundingBox();
    const row = await page.locator(width > 480 ? '.collection-intro p' : '.collection-intro h1').boundingBox();
    assert.ok(link.height >= 44 && link.x > row.x + row.width);
    assert.ok(Math.abs(link.y + link.height / 2 - row.y - row.height / 2) < 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }

  await photos.press('Enter');
  await page.waitForURL(site + '/photos/');
  const tiles = page.locator('.photo-wall__tile');
  // Reject one full-size request, including a possible prefetch. The preview
  // must remain usable, and retry must load the same tile without navigating.
  const next = await tiles.nth(1).evaluate(tile => tile.href);
  const rejectPhoto = route => route.fulfill({ status: 503, body: 'temporarily unavailable' });
  await page.route(next, rejectPhoto);
  await tiles.first().press('Enter');
  const full = page.locator('dialog[open] img:not([data-preview])');
  await full.waitFor();
  await page.keyboard.press('ArrowRight');
  const retry = page.locator('dialog [data-retry]');
  await retry.waitFor();
  await page.locator('dialog [data-preview]').waitFor();
  await page.unroute(next, rejectPhoto);
  await retry.click();
  await page.waitForFunction(url => document.querySelector('dialog img:not([data-preview])')?.src === url, next);
  assert.equal(await full.count(), 1);
  assert.ok(await retry.isHidden());
  assert.equal(await page.locator('.landscape, .weather-layer canvas').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  assert.ok(await tiles.first().evaluate(tile => document.activeElement === tile));

  await page.goto(site + '/blogs/');
  await page.locator('.scholar-pagination [rel="next"]').click();
  await page.waitForURL('**/blogs/page/2/');
  assert.equal(await page.locator('.pagination-pages [aria-current]').textContent(), '2');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // This post includes Chinese section IDs and several code blocks.
  await page.goto(site + '/blogs/2023-03-18-steps-to-run-a-django-blog-project-in-aliyun/');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.scholar-toc summary').click();
  const links = page.locator('.scholar-toc a');
  await links.first().click();
  await page.locator('.scholar-toc a[aria-current="location"]').waitFor({ state: 'attached' });
  const hash = new URL(page.url()).hash;
  await links.nth(1).evaluate(link => document.getElementById(decodeURIComponent(link.hash.slice(1))).scrollIntoView());
  await page.waitForFunction(() => document.querySelectorAll('.scholar-toc a')[1].ariaCurrent === 'location');
  assert.equal(new URL(page.url()).hash, hash);
  assert.equal(await page.locator('.landscape, .weather-layer canvas').count(), 0);
  const figures = page.locator('.scholar-body__content figure a img');
  assert.equal(await figures.count(), 3);
  assert.ok(await figures.evaluateAll(images => images.every(img =>
    img.src === img.parentElement.href && new URL(img.src).origin === location.origin &&
    img.hasAttribute('width') && img.hasAttribute('height'))));

  // A failed inline screenshot must recover without losing its zoom control.
  await page.route('**/images/posts/decision-tree-mail.png', rejectPhoto, { times: 2 });
  await page.goto(site + '/blogs/2023-07-22-decision-tree/');
  const screenshot = page.locator('.scholar-body__content img').first();
  await screenshot.evaluate(img => { img.loading = 'eager'; });
  const error = page.locator('.scholar-image-error');
  await error.waitFor();
  assert.ok((await error.textContent()).includes(await screenshot.getAttribute('alt')));
  const placeholder = await error.boundingBox();
  // The second retry must still request the same URL, including on WebKit.
  const reload = error.locator('button:not([aria-disabled])');
  await reload.press('Enter');
  await reload.press('Enter');
  await error.waitFor({ state: 'detached' });
  await screenshot.evaluate(img => img.decode());
  assert.ok(Math.abs((await screenshot.boundingBox()).height - placeholder.height) < 2);
  assert.ok(await page.locator('.scholar-image-trigger:focus').count());
  await page.keyboard.press('Enter');
  await page.locator('.scholar-lightbox[open] img').evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await page.locator('.scholar-lightbox[open]').waitFor({ state: 'detached' });
}
