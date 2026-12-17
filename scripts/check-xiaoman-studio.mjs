// Run against hugo server. Supply the production build as the first argument.
// Use --update only when deliberately refreshing the reviewed SVG snapshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pixelDifference } from './pixel-difference.mjs';

const build = process.argv[2] || 'public';
const output = join(process.env.UI_OUTPUT || '.audit/ui','xiaoman');
const refs = 'tests/xiaoman';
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
const baseURL = 'http://127.0.0.1:1313';
const page = await browser.newPage({baseURL,viewport:{width:1280,height:840}});
page.on('pageerror',err => errors.push(err.message));
page.on('console',msg => { if (msg.type()==='error') errors.push(msg.text()); });
page.setDefaultTimeout(6000);

async function frames() {
  // A fixed panel removes font metrics and OS-dependent control height.
  await page.addStyleTag({content:'.frame{width:820px;height:520px;flex:none}'});
  for (const [clip,t] of [['butterfly',2.55],['snowPal',3.51],['reading',1.86],['fly',.85],['drag',.94]]) {
    await page.selectOption('#action',clip);
    await page.evaluate(t=>studio.seek(t),t);
    const {x,y,width,height} = await page.locator('#frame').boundingBox();
    const png = await page.screenshot({clip:{x:Math.round(x+width/2)-(clip === 'fly' ? 260 : 192),y:Math.round(y+height/2)-192,width:384,height:384}});
    const ref = join(refs,clip+'.png');
    if (update) await writeFile(ref,png);
    else {
      const delta = await pixelDifference(page,await readFile(ref),png);
      if (delta > .016) {
        errors.push(clip + ' keyframe changed by ' + (100*delta).toFixed(2)+'%');
        await writeFile(join(output,clip+'.actual.png'),png);
      }
    }
  }
}

async function interrupt() {
  return page.evaluate(() => {
    const root = document.getElementById('actor').shadowRoot;
    const props = ['cookie','leaf','petal','snowball','muffler','spray','bloom','autumn','spectacles',
      'sparkles','steam','drizzle','drops','flake','flushed'];
    for (const name of studio.actions) {
      studio.select(name);
      studio.paint();
      for (let i=0; i<5; i++) studio.advance(.09);
      if (/NaN|Infinity|undefined/.test(root.querySelector('svg').outerHTML)) throw Error(name+' generated invalid SVG');
      studio.select('drag');
      studio.paint();
      for (const id of props) {
        const el = root.getElementById(id);
        if (el && +el.getAttribute('opacity') !== 0) throw Error(name+' left '+id);
      }
      for (const id of ['bendL','bendR']) {
        if (root.getElementById(id).getAttribute('visibility') !== 'hidden') throw Error(name+' left bent arm');
      }
      if (root.getElementById('surprise')) throw Error(name+' left a discovery');
    }
    return studio.actions.length;
  });
}

async function soak() {
  const cdp = await page.context().newCDPSession(page);
  async function metrics() {
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize} = await cdp.send('Runtime.getHeapUsage');
    const {nodes,jsEventListeners} = await cdp.send('Memory.getDOMCounters');
    return {usedSize,nodes,jsEventListeners};
  }
  // Drive the same mounted renderer for half an hour of visible time.
  const run = n => page.evaluate(n=>{
    for (let i=0; i<n; i++) {
      studio.select(studio.actions[i%studio.actions.length]);
      for (let k=0; k<10; k++) studio.advance(.2);
    }
    studio.select('wag');
    studio.paint();
  },n);
  await run(100);
  const before = await metrics();
  for (let i=0; i<9; i++) await run(100);
  const after = await metrics();
  console.log('Simulated 30 minutes',before,after);
  assert.ok(after.usedSize-before.usedSize < 3*1024*1024);
  assert.ok(after.nodes-before.nodes < 40);
  assert.ok(after.jsEventListeners-before.jsEventListeners <= 2);
  await cdp.detach();
}

async function layouts() {
  for (const [width,sky,period,season,temp] of [
    [320,'rain','night','spring',11],[390,'snow','day','winter',-20],
    [768,'fog','night','autumn',4],[1024,'overcast','day','summer',40],
    [1360,'clear','night','winter',-8],[1920,'clouds','day','spring',20]
  ]) {
    await page.setViewportSize({width,height:844});
    await page.goto('/xiaoman-studio/?width='+width+'#heart');
    await page.evaluate(({sky,period,season,temp})=>{
      for (const [id,val] of Object.entries({sky,period,season,temp,theme:period==='night'?'dark':'light'})) {
        document.getElementById(id).value=val;
      }
      document.getElementById('sky').dispatchEvent(new Event('input'));
      studio.seek(1.12);
    },{sky,period,season,temp});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(await page.evaluate(()=>studio.state().weather.season)===season);
    assert.ok(await page.locator('#surprise').count());
    await page.getByLabel('Replay').click();
    await page.getByLabel('Pause').click();
    await page.locator('#seek').fill('0.5');
    assert.equal(await page.locator('#seek').inputValue(),'0.5');
  }
  assert.equal(await page.evaluate(()=>localStorage.length),0);
}

async function homepage() {
  await page.setViewportSize({width:1360,height:844});
  await page.addInitScript(() => { Math.random = () => .5; });
  const discoveries = [];
  page.on('request',r => {
    if (new URL(r.url()).pathname.startsWith('/xiaoman/extras.')) discoveries.push(r.url());
  });
  await page.goto('/?xiaoman=auto&weather=clear&season=spring');
  const pet = page.locator('#messenger');
  await page.locator('dialog[data-action=idle] #messenger').waitFor();
  assert.equal(discoveries.length,0);
  const box = await pet.boundingBox();
  const move = (x,y) => page.mouse.move(box.x+box.width*(.5+x),box.y+box.height*(.5+y));
  for (let i=0; i<=48; i++) {
    const t = Math.PI*i/24, c = Math.cos;
    await move(.64*Math.sin(t)**3,(-13*c(t)+5*c(2*t)+2*c(3*t)+c(4*t))*.04);
  }
  await page.locator('dialog[data-action=heart] #surprise').waitFor({state:'attached'});
  assert.equal(discoveries.length,1);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#surprise').waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/?xiaoman=auto&weather=clear&season=spring&idle=butterfly');
  await page.locator('dialog[data-action=butterfly] #surprise').waitFor({state:'attached',timeout:11000});
  await page.locator('#messenger').press('Shift+F10');
  await page.locator('#wheel:not([inert])').waitFor();
  assert.equal(await page.locator('#surprise').count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#surprise').count(),0);
}

try {
  await page.goto('/xiaoman-studio/');
  await frames();
  console.log('Checked interruptions across',await interrupt(),'clips');
  await soak();
  await layouts();
  await homepage();
  assert.deepEqual(errors,[]);
  console.log('Studio keyframes, controls, device/sky matrix and homepage OK');
} finally {
  await browser.close();
}
