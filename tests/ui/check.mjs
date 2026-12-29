// Optional offline browser checks. Run "make ui-update" once for reference
// images, then "make ui" on the same machine. Set UI_BROWSER=webkit for WebKit.
// --ci uses the committed, text-free landscape crops. Refresh only after review
// with: node tests/ui/check.mjs public --ci --update (Chromium).
import { checkGallery, checkTouchGallery } from './gallery.mjs';
import { pixelDifference } from '../shared/pixel-difference.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { checkArticleViewer } from './article-viewer.mjs';
import { checkReadingPosition } from './reading-position.mjs';
import { checkServices } from './services.mjs';
import { checkComments } from './comments.mjs';
import { checkRichComments } from './comment-rich.mjs';
import { checkCommentEditor } from './comment-editor.mjs';
import { checkCommentQuotes } from './comment-quotes.mjs';
import { checkMath } from './math.mjs';
import { checkCitySpots } from './city-spots.mjs';
import { checkSiteSearch } from './site-search.mjs';
import { checkSeasons } from './seasons.mjs';
import { profile } from './profile.mjs';
import { checkInteractions, checkLongLabels, checkPublications, palette } from './content.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const engine = process.env.UI_BROWSER || 'chromium';
const update = process.argv.includes('--update');
const ci = process.argv.includes('--ci');
const root = resolve(process.argv[2] || 'public');
const output = resolve(process.env.UI_OUTPUT || '.audit/ui', engine);
const baseline = ci ? resolve('tests/weather/landscape') : join(output, 'baseline');
await mkdir(output, { recursive: true });
await mkdir(baseline, { recursive: true });
const browser = await playwright[engine].launch({ channel: process.env.UI_CHANNEL });
const errors = [];
const site = 'https://zhgyqc.site';
let forecast;

async function localResponse(route) {
  const url = new URL(route.request().url());
  if (url.pathname === '/api/comments') {
    return route.fulfill({ status: 503, json: { error: 'disabled' } });
  }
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

// Compare decoded pixels, ignoring small differences in text antialiasing.
async function snapshot(page, name, png = null, tolerance = .001) {
  png ??= await page.screenshot({ animations: 'disabled' });
  const reference = join(baseline, name + '.png');
  if (update) return writeFile(reference, png);
  const expected = await readFile(reference);
  if (png.equals(expected)) return;
  const difference = await pixelDifference(page, expected, png);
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
  await checkInteractions(page, site);
  await checkGallery(page, site);
  await checkCitySpots(page, site);
  await page.close();

  const article = await browser.newPage({ reducedMotion: 'reduce' });
  article.on('pageerror', error => errors.push(error.message));
  await article.route('**/*', localResponse);
  await checkMath(article, site);
  await checkReadingPosition(article, site);
  await article.close();
  await checkSiteSearch(browser, site, localResponse, checkAccessibility);
  await checkSeasons(browser, site, localResponse, checkAccessibility);
  await checkArticleViewer(browser, site, localResponse);
  await checkServices(browser, site, localResponse);
  await checkComments(browser, site, localResponse);
  await checkRichComments(browser, site, localResponse);
  await checkCommentEditor(browser, site, localResponse);
  await checkCommentQuotes(browser, site, localResponse);
  if (engine === 'chromium') await checkTouchGallery(browser, localResponse, site);
  if (engine === 'chromium') await checkWeatherRecovery();
  if (engine === 'webkit' || engine === 'chromium') await checkPhone();
  forecast = rain;
  await profile({browser, site, localResponse, root, output, ci, engine});
  assert.deepEqual(errors, []);
  console.log(engine, update ? 'Saved references in' : 'Passed visual checks against', baseline);
}

try {
  await run();
} finally {
  await browser.close();
}
