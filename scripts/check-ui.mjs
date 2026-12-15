// Optional offline browser checks. Run "make ui-update" once for reference
// images, then "make ui" on the same machine. Set UI_BROWSER=webkit for WebKit.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const playwright = createRequire(import.meta.url)('playwright');
const engine = process.env.UI_BROWSER || 'chromium';
const update = process.argv.includes('--update');
const root = resolve(process.argv[2] || 'public');
const output = resolve('.audit/ui', engine);
const baseline = join(output, 'baseline');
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

// Measure only the local fixture. No telemetry or test hooks ship to readers.
async function profile() {
  // Use an independent browser clock. The visual fixtures freeze the date.
  const page = await browser.newPage();
  await page.route('**/*', localResponse);
  await page.goto(site);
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
          /^\/(css|js)\//.test(url.pathname)).map(url => url.pathname)
    };
  });
  const { assets, ...report } = metrics;
  const files = ['index.html', ...new Set(assets)];
  report.htmlCssJsGzipBytes = 0;
  for (const file of files) report.htmlCssJsGzipBytes += gzipSync(await readFile(join(root, file))).length;
  await writeFile(join(output, 'profile.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Local rain sample', report);
}

// Compare decoded pixels, ignoring small differences in text antialiasing.
async function snapshot(page, name, png = null) {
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
  if (difference > .001) {
    await writeFile(join(output, name + '.actual.png'), png);
    errors.push(name + ' changed by ' + (difference * 100).toFixed(2) + '%');
  }
}

try {
  // A fixed high-DPI viewport keeps thumbnail sampling consistent across runs.
  const page = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  await page.route('**/*', localResponse);
  page.on('pageerror', error => errors.push(error.message));
  for (const [index, sky] of ['clear', 'clouds', 'overcast', 'fog', 'rain', 'snow'].entries()) {
    for (const day of [true, false]) {
      const month = [3, 6, 9, 11, 6, 11][index];
      await page.clock.setFixedTime(new Date(Date.UTC(2026, month, 17, day ? 4 : 13)));
      const width = (index % 2 === 0) === day ? 1360 : 390;
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: day ? 'light' : 'dark' });
      forecast = { sky, day, temperature: [15, 29, 17, 2, 24, -7][index], wind: .3, clouds: .5, intensity: .7 };
      await page.goto(site);
      await page.locator('.weather-layer[data-sky="' + sky + '"]').waitFor({ state: 'attached' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        const images = document.querySelectorAll('.hero-photo img, .pub-thumb img');
        await Promise.all([...images].map(img => {
          img.loading = 'eager';
          return img.decode();
        }));
        // Give both engines time to paint the selected responsive sources.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      assert.equal(await page.locator('.weather-layer canvas, .weather-pause').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await snapshot(page, sky + '-' + (day ? 'day' : 'night') + '-' + width);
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
    for (const sample of samples) assert.deepEqual(sample, samples.at(-1));
    assert.equal(await page.locator('html').getAttribute('data-theme'), mode);
    const card = page.locator('.pub-item').first();
    await snapshot(page, 'publications-' + mode, await card.screenshot());
  }

  forecast = null;
  await page.reload();
  await page.locator('.weather-layer:not([data-sky]) .landscape').waitFor();
  assert.equal(await page.locator('.landscape.in-view, .weather-layer canvas').count(), 0);
  assert.ok(await page.locator('.weather-credit').isHidden());
  forecast = { sky: 'rain', day: true, temperature: 8, wind: .2, clouds: 1, intensity: .7 };
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.locator('.weather-layer canvas').waitFor();
  await profile();
  assert.deepEqual(errors, []);
  console.log(engine, update ? 'Saved references in' : 'Passed visual checks against', baseline);
} finally {
  await browser.close();
}
