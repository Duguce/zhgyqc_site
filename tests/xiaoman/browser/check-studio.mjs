// Run against hugo server. Supply the production build as the first argument.
// Use --update only when deliberately refreshing the reviewed SVG snapshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBudget } from '../../../scripts/site/check-budget.mjs';
import { fallback } from './preflight.mjs';
import { frames, interrupt, soak, workbench, layouts, homepage } from './studio.mjs';

const build = process.argv[2] || 'public';
const output = join(process.env.UI_OUTPUT || '.audit/ui','xiaoman');
// Linux headless Chromium uses a different SVG rasterizer from macOS Chrome.
const refs = join('tests/xiaoman/frames', process.platform === 'linux' && !process.env.UI_CHANNEL ? 'linux' : '');
const update = process.argv.includes('--update');
await mkdir(output, {recursive:true});
if (update) await mkdir(refs, {recursive:true});
await checkBudget(build);

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:process.env.UI_CHANNEL});
const errors = [];
const baseURL = 'http://127.0.0.1:' + (process.env.XIAOMAN_PORT || 1313);
const page = await browser.newPage({baseURL,viewport:{width:1280,height:840}});
page.on('pageerror',err => errors.push(err.message));
page.on('console',msg => { if (msg.type()==='error') errors.push(msg.text()); });
page.setDefaultTimeout(6000);

try {
  await page.goto('/xiaoman-studio/');
  await frames(page, { refs, update, errors, output });
  console.log('Checked interruptions across',await interrupt(page),'clips at start, midpoint and end');
  await soak(page);
  await workbench(page);
  await layouts(page);
  await homepage(page);
  await page.close();
  await fallback(browser,baseURL);
  console.log('Nest redirect and navigation without WebGL OK');
  assert.deepEqual(errors,[]);
  console.log('Studio keyframes, controls, device/sky matrix and homepage OK');
} finally {
  await browser.close();
}
