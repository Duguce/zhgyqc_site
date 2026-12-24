// Run against hugo server. Supply the production build as the first argument.
// Use --update only when deliberately refreshing the reviewed SVG snapshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fallback } from './preflight.mjs';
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
// Charge the only room for the entire cold scene, including its shared
// companion and camera. Never count the compatibility redirect as a room.
const nestDir = join(build,'nest');
const redirect = await readFile(join(nestDir,'cascade','index.html'),'utf8');
assert.ok(redirect.includes('location.replace') && !redirect.includes('id="world"'));
assert.match(room,/id=["']?world/);
assert.doesNotMatch(room,/<body[^>]*data-preview|Classic Nest|id="resident"/);
const bytes={};
for(const dir of [nestDir,join(nestDir,'cascade'),join(build,'models','xiaoman')]){
  for(const file of await readdir(dir,{withFileTypes:true})){
    if(!file.isFile() || (dir!==nestDir && file.name==='index.html'))continue;
    const name=file.name.split('.')[0];
    if(dir.endsWith('xiaoman') && name!=='cascade' && !file.name.endsWith('.glb'))continue;
    const source=await readFile(join(dir,file.name));
    bytes[name]=/\.(js|css|html)$/.test(file.name)?gzipSync(source).length:source.length;
  }
}
assert.ok(bytes.index<20*1024 && bytes.cascade+bytes.world+bytes.panels+bytes.browser<250*1024,'Room code budget');
assert.ok(bytes.companion<8*1024*1024 && bytes.qy35<1024*1024,'Model budget');
assert.ok(bytes.inspect<9*1024 && bytes.controls<8*1024 && bytes.lab<10*1024 && bytes.capture<12*1024,'Camera code budget');
assert.ok(bytes.lanterns<1024*1024 && bytes.silk<600*1024,'Lantern geometry and silk');
assert.ok(bytes.surface<600*1024 && bytes.fixtures<40*1024,'Desk textures');
assert.ok(!['room','table','roam','three','worktop','loft','study'].some(name=>name in bytes));
const total=Object.values(bytes).reduce((a,b)=>a+b,0);
assert.ok(total<21*1024*1024,'Cold Nest assets: '+total);
console.log('Nest budget including models and textures',total);
const files = await readdir(join(build,'xiaoman'));
assert.ok(!files.some(name => name.includes('studio')));
const sizes = {};
for (const file of files) {
  const name = file.split('.')[0];
  sizes[name] = gzipSync(await readFile(join(build,'xiaoman',file))).length;
}
assert.ok(sizes.motion < 5120 && sizes.extras <= 5*1024 && sizes.hover < 2560);
const initial = sizes.pet + sizes.motion + sizes.drawing;
assert.ok(initial <= 19*1024, 'Initial rig and controller size '+initial);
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
  await page.close();
  await fallback(browser,baseURL);
  console.log('Nest redirect and navigation without WebGL OK');
  assert.deepEqual(errors,[]);
  console.log('Studio keyframes, controls, device/sky matrix and homepage OK');
} finally {
  await browser.close();
}
