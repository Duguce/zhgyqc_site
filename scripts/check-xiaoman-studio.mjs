// Run against hugo server. Supply the production build as the first argument.
// Use --update only when deliberately refreshing the reviewed SVG snapshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { frames, interrupt, soak, layouts, homepage } from '../tests/xiaoman/browser/studio.mjs';

const build = process.argv[2] || 'public';
const output = join(process.env.UI_OUTPUT || '.audit/ui','xiaoman');
const refs = 'tests/xiaoman/frames';
const update = process.argv.includes('--update');
await mkdir(output, {recursive:true});
if (update) await mkdir(refs, {recursive:true});
assert.ok(!(await readdir(build)).includes('xiaoman-studio'));
const files = await readdir(join(build,'xiaoman'));
assert.ok(!files.some(name => name.includes('studio')));
const sizes = {};
for (const file of files) {
  const name = file.split('.')[0];
  sizes[name] = gzipSync(await readFile(join(build,'xiaoman',file))).length;
}
assert.ok(sizes.motion < 5120 && sizes.extras < 6144);
const summon = ['pet','motion','life','days','character','stage'].reduce((n,k)=>n+sizes[k],0);
assert.ok(summon <= 40*1024, 'Summon size '+summon);
console.log('Production excludes Studio. Summon and discoveries (gzip bytes)',summon,sizes.extras);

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
  console.log('Checked interruptions across',await interrupt(page),'clips');
  await soak(page);
  await layouts(page);
  await homepage(page);
  assert.deepEqual(errors,[]);
  console.log('Studio keyframes, controls, device/sky matrix and homepage OK');
} finally {
  await browser.close();
}
