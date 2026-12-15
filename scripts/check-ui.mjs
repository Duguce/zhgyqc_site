// Optional offline browser checks. Run "make ui-update" once for reference
// images, then "make ui" on the same machine. Set UI_BROWSER=webkit for WebKit.
// --ci uses the committed, text-free landscape crops. Refresh only after review
// with: node scripts/check-ui.mjs public --ci --update (Chromium).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const engine = process.env.UI_BROWSER || 'chromium';
const update = process.argv.includes('--update');
const ci = process.argv.includes('--ci');
const root = resolve(process.argv[2] || 'public');
const output = resolve(process.env.UI_OUTPUT || '.audit/ui', engine);
const baseline = ci ? resolve('tests/landscape') : join(output, 'baseline');
await mkdir(output, { recursive: true });
await mkdir(baseline, { recursive: true });
const browser = await playwright[engine].launch({ channel: process.env.UI_CHANNEL });
const errors = [];
const site = 'https://zhgyqc.site';
let forecast;

async function localResponse(route) {
  const url = new URL(route.request().url());
  if (url.pathname === '/api/weather') {
    return forecast ? route.fulfill({ json: forecast }) : route.fulfill({ status: 503, body: '{}' });
  }
  const file = resolve(root, '.' + decodeURIComponent(url.pathname).replace(/\/$/, '/index.html'));
  if (url.origin !== site || !file.startsWith(root + sep)) return route.abort();
  await route.fulfill({ path: file });
}

// Optional for local runs. CI injects axe into the offline browser only.
async function checkAccessibility(page) {
  if (!process.env.UI_A11Y || engine !== 'chromium') return;
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const failures = await page.evaluate(async () => {
    const result = await axe.run({ runOnly: {
      type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']
    } });
    return result.violations.map(v => [v.id, v.nodes.map(n => n.target), v.nodes[0].failureSummary]);
  });
  assert.deepEqual(failures, [], page.url() + ': ' + JSON.stringify(failures));
}

async function checkSkipLink(page) {
  // WebKit on macOS can skip links during plain Tab navigation.
  if (engine === 'webkit') await page.locator('.skip-link').focus();
  else await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.matches('main'));
}

// The clean starter is built with a dark default and jade accent in CI.
async function checkStarter(directory) {
  const page = await browser.newPage({ colorScheme: 'light', reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  const base = 'https://example.org/project/';
  await page.route('**/*', route => {
    const url = route.request().url();
    assert.ok(url.startsWith(base), 'Unexpected starter request: ' + url);
    const path = new URL(url).pathname.slice('/project/'.length);
    return route.fulfill({ path: join(directory, (path || './').replace(/\/$/, '/index.html')) });
  });
  for (const width of [2560, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.equal(await page.locator('html').getAttribute('data-accent'), 'jade');
    assert.equal(await page.locator('.weather-layer').count(), 0);
    const images = page.locator('.hero-photo, .pub-thumb img');
    assert.equal(await images.count(), 2);
    // WebKit can replace a srcset candidate during the first layout after a
    // viewport change. Decode only loaded sources and verify the final choice.
    await page.waitForFunction(async () => {
      const images = [...document.querySelectorAll('.hero-photo, .pub-thumb img')];
      if (images.length !== 2 || images.some(img => !img.complete || !img.currentSrc)) return false;
      const urls = images.map(img => img.currentSrc);
      try {
        await Promise.all(images.map(img => img.decode()));
      } catch (error) {
        if (error.name !== 'EncodingError') throw error;
        return false;
      }
      await new Promise(requestAnimationFrame);
      return images.every((img, i) => img.currentSrc === urls[i] && img.complete && img.naturalWidth);
    }, null, { timeout: 8000 });
    if (width === 1280) {
      await checkAccessibility(page);
      await checkSkipLink(page);
    }
    await checkLongLabels(page);
    const paperLink = page.locator('.pub-links a').first();
    assert.equal(await paperLink.evaluate(el => getComputedStyle(el).color), palette.dark[4]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('[data-theme-toggle]').click();
    await page.locator('.nav-links a[href$="/moments/"]').click();
    await page.waitForURL(base + 'moments/');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.locator('.collection-photos').click();
    await page.locator('.photo-wall__grid.is-arranged').waitFor();
    assert.equal(await page.locator('.photo-wall__tile').count(), 3);
    await page.evaluate(() => localStorage.clear());
  }
  await page.close();
}

// Stress actual containers, including the clipped page wrapper where a
// document-level scrollWidth check alone would miss overflowing text.
async function checkLongLabels(page) {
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

// Measure only the local fixture. No telemetry or test hooks ship to readers.
async function profile() {
  // Use an independent browser clock. The visual fixtures freeze the date.
  const page = await browser.newPage();
  await page.route('**/*', localResponse);
  await page.goto(site, { waitUntil: 'networkidle' });
  await page.locator('.weather-layer canvas').waitFor();
  const metrics = await page.evaluate(async () => {
    const canvas = document.querySelector('.weather-layer canvas');
    const ctx = canvas.getContext('2d');
    const clear = ctx.clearRect;
    let paints = 0;
    ctx.clearRect = function (...args) {
      paints++;
      return clear.apply(this, args);
    };
    const start = performance.now();
    await new Promise(resolve => setTimeout(resolve, 1200));
    const seconds = (performance.now() - start) / 1000;
    delete ctx.clearRect;
    return {
      firstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      loadMs: Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd),
      precipitationFps: Math.round(paints / seconds),
      assets: performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name)).filter(url => url.origin === location.origin &&
          /\.(css|js|woff2|webp|png|svg|jpe?g)$/.test(url.pathname)).map(url => url.pathname)
    };
  });
  const { assets, ...report } = metrics;
  const files = ['index.html', ...new Set(assets)];
  report.htmlCssJsGzipBytes = report.fontBytes = report.imageBytes = 0;
  for (const file of files) {
    const data = await readFile(join(root, file));
    if (/\.(html|css|js)$/.test(file)) report.htmlCssJsGzipBytes += gzipSync(data).length;
    else if (file.endsWith('.woff2')) report.fontBytes += data.length;
    else report.imageBytes += data.length;
  }
  await writeFile(join(output, 'profile.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Local rain sample', report);
  // Cold Chromium homepage, 1280 × 720 at 1x. Timings are diagnostic only.
  if (ci && engine === 'chromium') {
    for (const [metric, limit] of Object.entries({
      htmlCssJsGzipBytes: 32 * 1024, fontBytes: 320 * 1024, imageBytes: 120 * 1024
    })) {
      assert.ok(report[metric] > 0 && report[metric] <= limit, metric + ': ' + report[metric]);
    }
  }
}

// Compare decoded pixels, ignoring small differences in text antialiasing.
async function snapshot(page, name, png = null, tolerance = .001) {
  png ??= await page.screenshot({ animations: 'disabled' });
  const reference = join(baseline, name + '.png');
  if (update) return writeFile(reference, png);
  const expected = await readFile(reference);
  if (png.equals(expected)) return;
  const difference = await page.evaluate(async sources => {
    const pixels = await Promise.all(sources.map(async src => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    const [a, b] = pixels;
    if (a.length !== b.length) return 1;
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 45) changed++;
    }
    return changed * 4 / a.length;
  }, [expected.toString('base64'), png.toString('base64')]);
  if (difference > tolerance) {
    await writeFile(join(output, name + '.actual.png'), png);
    errors.push(name + ' changed by ' + (difference * 100).toFixed(2) + '%');
  }
}

// A static crop clear of fonts and user content keeps the checked-in images
// portable. Allow for small differences in SVG rasterization between engines.
async function landscapes(page) {
  await page.setViewportSize({ width: 1660, height: 900 });
  for (const [name, month, hour, temperature] of [
    ['spring-dawn', 3, 6, 13], ['summer-noon', 6, 12, 30],
    ['autumn-dusk', 9, 17.8, 16], ['winter-night', 11, 21, -6]
  ]) {
    const midnight = Date.UTC(2026, month, 24, -8);
    await page.clock.setFixedTime(new Date(midnight + hour * 3600000));
    await page.emulateMedia({ colorScheme: hour < 18 ? 'light' : 'dark' });
    forecast = {
      sky: 'clear', utcOffset: 28800, temperature, recentTemperature: temperature, wind: .3, clouds: .1,
      intensity: 0, day: hour < 18, sunrise: midnight / 1000 + 21600, sunset: midnight / 1000 + 64800
    };
    await page.goto(site);
    await page.locator('[data-sky="clear"] .ridge-disc').waitFor();
    const png = await page.screenshot({
      clip: { x: 1280, y: 84, width: 380, height: 312 }, scale: 'css', animations: 'disabled'
    });
    await snapshot(page, name, png, .01);
  }
}

const palette = {
  light: ['rgb(255, 255, 255)', 'rgb(36, 51, 67)', 'rgb(65, 78, 88)', 'rgb(128, 99, 37)', 'rgb(68, 95, 119)'],
  dark: ['rgb(32, 40, 48)', 'rgb(232, 233, 229)', 'rgb(197, 203, 208)', 'rgb(208, 183, 130)', 'rgb(167, 193, 210)']
};

async function checkPublications(page, mode) {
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
async function checkWeatherRecovery() {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', localResponse);
  await page.clock.install();
  let stalled;
  await page.route('**/api/weather*', route => { stalled = route; }, { times: 1 });
  const request = page.waitForRequest('**/api/weather*');
  await page.goto(site);
  await request;
  const failed = page.waitForEvent('requestfailed', req => req.url().includes('/api/weather'));
  await page.clock.fastForward(8500);
  await failed;
  await stalled.abort().catch(() => {}); // The browser may have already closed the route.
  await page.locator('.hero-name').waitFor();
  const retry = async data => {
    forecast = data;
    const response = page.waitForResponse('**/api/weather*');
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await (await response).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  };
  await retry({ sky: 'snow', day: false, clouds: 5, wind: 0, intensity: 1 });
  assert.ok(await page.locator('.weather-credit').isHidden());
  assert.equal(await page.locator('.weather-layer[data-sky], .weather-layer canvas').count(), 0);
  await retry({ sky: 'clear', day: true, clouds: .1, wind: 0, intensity: 0 });
  await page.locator('.weather-layer[data-sky="clear"]').waitFor({ state: 'attached' });
  await page.close();
}

async function checkPhone() {
  const device = engine === 'webkit' ? 'iPhone 13' : 'Pixel 7';
  const page = await browser.newPage({ ...playwright.devices[device], colorScheme: 'light' });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', localResponse);
  forecast = { sky: 'snow', temperature: -5, wind: -.4, clouds: 1, intensity: .8, day: false };
  await page.goto(site);
  await page.locator('.weather-layer canvas').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const layout = await checkPublications(page, 'light');
  await page.locator('[data-theme-toggle]').tap();
  await page.locator('html[data-theme="dark"]').waitFor();
  assert.deepEqual(await checkPublications(page, 'dark'), layout);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await page.locator('.landscape.tracking').count(), 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.weather-layer canvas').waitFor({ state: 'detached' });
  await page.close();
}

async function checkInteractions(page) {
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
}

async function run() {
  if (process.argv.includes('--starter-only')) {
    assert.ok(process.env.UI_STARTER, 'Set UI_STARTER to a built starter directory');
    await checkStarter(process.env.UI_STARTER);
    assert.deepEqual(errors, []);
    console.log(engine, 'Passed standalone starter checks');
    return;
  }
  if (process.env.UI_STARTER) await checkStarter(process.env.UI_STARTER);
  // A fixed high-DPI viewport keeps thumbnail sampling consistent across runs.
  const page = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  await page.route('**/*', localResponse);
  page.on('pageerror', error => errors.push(error.message));
  if (ci) await landscapes(page);
  if (process.env.UI_A11Y && engine === 'chromium') {
    forecast = null;
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      for (const path of ['/', '/moments/', '/blogs/', '/photos/', '/404.html',
        '/blogs/2023-03-18-steps-to-run-a-django-blog-project-in-aliyun/']) {
        await page.goto(site + path, { waitUntil: 'networkidle' });
        await checkAccessibility(page);
        if (path !== '/photos/' && path !== '/404.html') await checkSkipLink(page);
      }
    }
  }
  // The same tablet layout must survive a thaw and a palette change.
  await page.setViewportSize({ width: 768, height: 1024 });
  let tablet;
  for (const [temperature, colorScheme] of [[-12, 'light'], [3, 'dark']]) {
    forecast = { sky: 'snow', utcOffset: 28800, temperature, day: colorScheme === 'light', wind: .3, clouds: .5, intensity: .7 };
    await page.emulateMedia({ colorScheme });
    await page.goto(site);
    const layer = page.locator('.weather-layer[data-sky="snow"]');
    await layer.waitFor({ state: 'attached' });
    assert.equal(await layer.evaluate(el => el.style.getPropertyValue('--thaw')), temperature < 0 ? '0%' : '90%');
    await page.evaluate(() => document.fonts.ready);
    const layout = await checkPublications(page, colorScheme);
    if (tablet) assert.deepEqual(layout, tablet);
    tablet = layout;
  }

  const layouts = new Map();
  for (const [index, sky] of ['clear', 'clouds', 'overcast', 'fog', 'rain', 'snow'].entries()) {
    for (const day of [true, false]) {
      const month = [3, 6, 9, 11, 6, 11][index];
      await page.clock.setFixedTime(new Date(Date.UTC(2026, month, 17, day ? 4 : 13)));
      const width = (index % 2 === 0) === day ? 1360 : 390;
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: day ? 'light' : 'dark' });
      forecast = { sky, day, utcOffset: 28800, temperature: [15, 29, 17, 2, 24, -7][index], wind: .3, clouds: .5, intensity: .7 };
      await page.goto(site);
      await page.locator('.weather-layer[data-sky="' + sky + '"]').waitFor({ state: 'attached' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await document.querySelector('img.hero-photo').decode();
        // Give both engines time to paint the selected responsive sources.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      assert.equal(await page.locator('.weather-layer canvas, .weather-pause').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const layout = await checkPublications(page, day ? 'light' : 'dark');
      if (!layouts.has(width)) layouts.set(width, layout);
      else assert.deepEqual(layout, layouts.get(width), 'Publication layout changed at ' + width);
      if (!ci) await snapshot(page, sky + '-' + (day ? 'day' : 'night') + '-' + width);
    }
  }

  // Include motion for this pass. A composited view transition can tint the
  // thumbnail even when the underlying CSS colors are already correct.
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'light' });
  await page.locator('.weather-layer canvas').waitFor();
  await page.locator('.pub-item').first().scrollIntoViewIfNeeded();
  for (const mode of ['dark', 'light']) {
    const samples = await page.evaluate(async () => {
      const nodes = ['.pub-item', '.pub-title', '.pub-authors', '.pub-venue-short', '.pub-links a']
        .map(selector => document.querySelector(selector));
      const frames = [];
      document.querySelector('[data-theme-toggle]').click();
      for (let i = 0; i < 16; i++) {
        if (document.activeViewTransition) throw new Error('Full viewport transition');
        await new Promise(requestAnimationFrame);
        frames.push(nodes.map((node, i) => getComputedStyle(node)[i ? 'color' : 'backgroundColor']));
      }
      return frames;
    });
    for (const sample of samples) assert.deepEqual(sample, palette[mode]);
    assert.equal(await page.locator('html').getAttribute('data-theme'), mode);
    const card = page.locator('.pub-item').first();
    if (!ci) await snapshot(page, 'publications-' + mode, await card.screenshot());
  }

  forecast = null;
  await page.reload();
  await page.locator('.weather-layer:not([data-sky]) .landscape').waitFor();
  assert.equal(await page.locator('.landscape.in-view, .weather-layer canvas').count(), 0);
  assert.ok(await page.locator('.weather-credit').isHidden());
  const rain = { sky: 'rain', day: true, temperature: 8, wind: .2, clouds: 1, intensity: .7 };
  forecast = rain;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.locator('.weather-layer canvas').waitFor();
  await checkInteractions(page);
  await page.close();
  if (engine === 'chromium') await checkWeatherRecovery();
  if (engine === 'webkit' || engine === 'chromium') await checkPhone();
  forecast = rain;
  await profile();
  assert.deepEqual(errors, []);
  console.log(engine, update ? 'Saved references in' : 'Passed visual checks against', baseline);
}

try {
  await run();
} finally {
  await browser.close();
}
