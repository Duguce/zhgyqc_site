// Run against hugo server. Supply the production build as the first argument.
// Use --update only when deliberately refreshing the reviewed SVG snapshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { continuity } from './continuity.mjs';
import { arrival } from './arrival.mjs';
import { nest } from './nest.mjs';
import { roaming } from './roam.mjs';
import { desk } from './desk.mjs';
import { deskMemory } from './desk-memory.mjs';
import { frames, interrupt, soak, workbench, layouts, homepage } from './studio.mjs';

const build = process.argv[2] || 'public';
const output = join(process.env.UI_OUTPUT || '.audit/ui','xiaoman');
// Linux headless Chromium uses a different SVG rasterizer from macOS Chrome.
const refs = join('tests/xiaoman/frames', process.platform === 'linux' && !process.env.UI_CHANNEL ? 'linux' : '');
const update = process.argv.includes('--update');
await mkdir(output, {recursive:true});
if (update) await mkdir(refs, {recursive:true});
assert.ok(!(await readdir(build)).includes('xiaoman-studio'));
const room = await readFile(join(build,'nest/index.html'),'utf8');
assert.ok(!/<meta\b[^>]*\bdata-preview/.test(room) && !room.includes('127.0.0.1:1314'));
assert.ok(!room.includes('get("arrival")') && room.includes('role="progressbar"'));
assert.ok(room.includes('noindex') && /id=["']?catalog/.test(room));
for (const section of ['','blogs','moments','photos','features/city-spots']) {
  const html = await readFile(join(build,section,'index.html'),'utf8');
  const script = html.match(/<script\b[^>]*\bdata-nest=[^>]*>/)?.[0];
  assert.ok(script && !script.includes('data-preview'),section);
}
// Budgets refer to the Beijing build. Count the heaviest selected plate
// and seasonal branch, never the sum of mutually exclusive crops.
const nestDir = join(build,'nest');
const bytes = {};
const retreat = await readFile(join(nestDir,'cascade','index.html'),'utf8');
assert.ok(retreat.includes('id="world"') && retreat.includes('noindex') && !/<(?:meta|body)\b[^>]*\bdata-preview/.test(retreat));
for (const file of await readdir(nestDir)) {
  // The alternative room has its own assets and never loads on the classic path.
  if (file === 'cascade') continue;
  const source = await readFile(join(nestDir,file));
  const size = /\.(js|css|html)$/.test(file) ? gzipSync(source).length : source.length;
  bytes[file.split('.')[0] + (file.endsWith('.css') ? 'CSS' : '')] = size;
}
const background = branch => Math.max(bytes.loft,bytes.square + branch,bytes.study) + (bytes.ridge ?? bytes.mountains);
const winter = background(bytes.branch) + (bytes.snow ?? 0);
assert.ok(winter <= 2600*1024, 'Winter plate budget '+winter);
assert.ok(background(bytes.blossoms) <= 2060*1024, 'Bloom plate budget');
// Allow 3 KiB for the curved leaf renderer and scene coordination.
assert.ok(bytes.index < 20*1024 && bytes.room + bytes.roomCSS < 53*1024, 'Room markup and code budgets');
assert.ok(bytes.roam <= 5*1024, 'Post-arrival movement budget');
assert.ok(bytes.worktop + bytes.fixtures + bytes["qy35-rest"] < 800*1024, 'Shared desk layers budget');
assert.ok(bytes.three < 160*1024 && bytes.inspect < 9*1024 && bytes.controls < 8*1024 && bytes.qy35 < 1024*1024, "On-demand 3D camera budget");
assert.ok(bytes.lab < 10*1024, 'On-demand film and viewfinder budget');
assert.ok(bytes.capture < 12*1024, 'On-demand capture budget');
assert.ok(bytes.surface < 600*1024, 'On-demand desk plate budget');
const files = await readdir(join(build,'xiaoman'));
assert.ok(!files.some(name => name.includes('studio')));
const sizes = {};
for (const file of files) {
  const name = file.split('.')[0];
  sizes[name] = gzipSync(await readFile(join(build,'xiaoman',file))).length;
}
assert.ok(sizes.motion < 5120 && sizes.extras <= 5*1024 && sizes.hover < 2560);
// Charge the shared vector drawing to both cold paths, even though a
// visitor who opens Nest from the site downloads it only once.
const initial = sizes.pet + sizes.motion + sizes.drawing;
assert.ok(initial <= 19*1024, 'Initial rig and controller size '+initial);
assert.ok(bytes.room + bytes.roomCSS + sizes.drawing < 53*1024, 'Cold room size');
const summon = ['pet','motion','drawing','life','days'].reduce((n,k)=>n+sizes[k],0);
assert.ok(summon <= 36*1024, 'Summon size '+summon);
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
  console.log('Checked interruptions across',await interrupt(page),'clips at start, midpoint and end');
  await soak(page);
  await workbench(page);
  await layouts(page);
  await homepage(page);
  await arrival(browser,baseURL);
  await continuity(browser,baseURL);
  await roaming(browser,baseURL);
  await desk(browser,baseURL);
  await deskMemory(browser,baseURL);
  await nest(page);
  assert.deepEqual(errors,[]);
  console.log('Studio keyframes, controls, device/sky matrix and homepage OK');
} finally {
  await browser.close();
}
