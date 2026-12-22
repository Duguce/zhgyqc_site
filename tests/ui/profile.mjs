import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Measure only the local fixture. No telemetry or test hooks ship to readers.
export async function profile({browser, site, localResponse, root, output, ci, engine}) {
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
