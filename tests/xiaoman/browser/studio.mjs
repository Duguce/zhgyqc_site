import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { keyframes } from '../../../assets/xiaoman/studio/keyframes.mjs';
import { pixelDifference } from '../../../scripts/pixel-difference.mjs';

export async function frames(page, { refs, update, errors, output }) {
  // A fixed panel removes font metrics and OS-dependent control height.
  await page.addStyleTag({content:'.frame{width:820px;height:520px;flex:none}'});
  for (const [clip,t] of Object.entries(keyframes)) {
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

export async function interrupt(page) {
  return page.evaluate(() => {
    const root = document.getElementById('actor').shadowRoot;
    const props = ['cookie','leaf','petal','snowball','muffler','spray','bloom','autumn','spectacles',
      'sparkles','steam','drizzle','drops','flake','flushed'];
    for (const name of studio.actions) for (const progress of [0.02, 0.5, 0.96]) {
      studio.select(name);
      studio.paint();
      const end = studio.duration() * progress;
      for (let t=0; t<end; t+=.1) studio.advance(Math.min(.1, end-t));
      if (/NaN|Infinity|undefined/.test(root.querySelector('svg').outerHTML)) throw Error(name+' generated invalid SVG');
      studio.select('drag');
      studio.paint();
      for (const id of props) {
        const el = root.getElementById(id);
        if (el && +el.getAttribute('opacity') !== 0) throw Error(name+' left '+id);
      }
      if (root.getElementById('surprise')) throw Error(name+' left a discovery');
      // The paws can follow through briefly, without retaining a prop.
      studio.advance(.2);
      for (const id of ['bendL','bendR']) {
        if (root.getElementById(id).getAttribute('visibility') !== 'hidden') throw Error(name+' left bent arm');
      }
    }
    studio.select('melt');
    studio.paint();
    for (let i=0; i<35; i++) studio.advance(.1);
    const bead = root.getElementById('drizzle');
    const held = bead.getAttribute('transform');
    studio.advance(.32);
    if (+bead.getAttribute('opacity') <= 0 || held === bead.getAttribute('transform')) {
      throw Error('Melt should release the water bead');
    }
    const paw = () => root.getElementById('hand_R').transform.baseVal.getItem(0).matrix.e;
    const start = paw();
    studio.select('drag');
    studio.paint();
    if (+bead.getAttribute('opacity')) throw Error('Drag left a water bead');
    if (start <= 0 || Math.abs(paw()-start) > .01) throw Error('Interrupted paw snapped');
    studio.advance(.09);
    if (!(paw() > 0 && paw() < start)) throw Error('Paw did not retract gradually');
    studio.advance(.11);
    if (root.getElementById('bendR').getAttribute('visibility') !== 'hidden') throw Error('Raised paw remained');
    return studio.actions.length;
  });
}

export async function soak(page) {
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

export async function workbench(page) {
  await page.goto('/xiaoman-studio/?tools#land');
  const [soft, fast] = await page.evaluate(()=>[0,1].map(impact=>{
    studio.seek(0);
    studio.state().impact = impact;
    studio.advance(.12);
    const pet = document.getElementById('actor').shadowRoot.getElementById('pet');
    return new DOMMatrix(pet.style.transform).d;
  }));
  assert.ok(fast < soft && soft < 1, 'A faster landing should compress the body more');
  await page.evaluate(()=>studio.seek(.3));
  await page.click('#mark');
  await page.fill('#seek','0.1');
  await page.click('#marks button');
  assert.equal(await page.inputValue('#seek'),'0.3');
  await page.click('#mark');
  assert.equal(await page.locator('#marks button').count(),0);
  await page.click('#add');
  await page.selectOption('#category',{label:'Stories'});
  await page.fill('#search','mel');
  await page.waitForFunction(()=>document.querySelector('#clips button:not([hidden]) img')?.naturalWidth);
  assert.equal(await page.textContent('#count'),'1');
  await page.click('#clips button:not([hidden])');
  assert.equal(await page.inputValue('#action'),'melt');
  await page.click('#add');
  await page.click('#sequence');
  const actor = await page.evaluateHandle(()=>studio.state());
  await page.waitForFunction(()=>document.querySelector('#queue [aria-current]')?.textContent.includes('Melt'));
  await page.click('#play');
  assert.ok(await page.evaluate(original=>studio.state()===original,actor), 'Queue replaced the live rig');
  await actor.dispose();
  await page.click('#compare');
  await page.selectOption('#b-sky','rain');
  assert.equal(await page.getAttribute('#other','data-sky'),'rain');
  assert.equal(await page.getAttribute('#frame','data-sky'),'clear');
  await page.click('#bones');
  assert.equal(await page.locator('#joints circle').count(),24);
  assert.match(await page.textContent('#nodes'),/SVG nodes/);
  for (const width of [1280,320]) {
    await page.setViewportSize({width,height:840});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  }
  await page.click('#compare');
  await page.click('#bones');
  assert.equal(await page.locator('#joints').count(),0);
  await page.click('#clear');
  assert.ok(await page.isDisabled('#sequence'));

  await page.goto('/xiaoman-studio/?compare=28#probe');
  assert.equal(await page.inputValue('#temp'),'7');
  assert.equal(await page.inputValue('#b-temp'),'28');
  const scarf = await page.evaluate(()=>{
    studio.seek(1.48);
    return ['actor','peer'].map(id=>document.getElementById(id).shadowRoot
      .getElementById('bendL').getAttribute('visibility'));
  });
  assert.deepEqual(scarf,['visible','hidden']);
  for (const [name,sky,period] of [['evening','clear','dusk'],['bundle','snow','day'],['fan','clear','day']]) {
    await page.evaluate(name=>{location.hash=name},name);
    await page.waitForFunction(name=>studio.state().action===name,name);
    assert.equal(await page.inputValue('#sky'),sky);
    assert.equal(await page.inputValue('#period'),period);
  }
}

export async function layouts(page) {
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

export async function homepage(page) {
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
