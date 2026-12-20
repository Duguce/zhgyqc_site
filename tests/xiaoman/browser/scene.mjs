import assert from 'node:assert/strict';

// Sample the actual hand-off from a site page, including a late day/night
// reversal while the room plate is still missing.
export async function scene(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1200,height:680},colorScheme:'light'});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  let release;
  const gate = new Promise(resolve=>{ release=resolve; });
  try {
    await page.addInitScript(()=>{
      if (location.pathname !== '/nest/') return;
      const samples = window.samples = [];
      function observe() {
        const card = document.getElementById('arrival');
        if (card) {
          const {opacity,backgroundColor} = getComputedStyle(card);
          samples.push([backgroundColor,+opacity,document.querySelector('main')?.dataset.stage]);
        }
        if (!document.querySelector('.room.ready')) requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
    });
    await page.route('**/api/weather*',async route=>{
      if (!page.url().includes('/nest/')) return route.abort();
      await page.waitForFunction(()=>window.samples.length>=3);
      await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
        json:{sky:'rain',day:false,temperature:5,wind:.28,intensity:.65,clouds:.8}});
    });
    await page.route('**/nest/study.*.webp',async route=>{await gate;await route.continue();});
    await page.goto('/?nest=classic');
    await page.evaluate(()=>window.dispatchEvent(new Event('xiaoman:visit-nest')));
    await page.waitForURL('**/nest/**',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.documentElement.dataset.period==='night');
    assert.equal(await page.locator('main').evaluate(m=>getComputedStyle(m).visibility),'hidden');
    release();
    await page.locator('main[data-stage=room] .ready').waitFor();
    const samples = await page.evaluate(()=>window.samples);
    assert.equal(new Set(samples.map(s=>s[0])).size,1,'No late loading palette change');
    assert.ok(samples.filter(s=>s[2]==='arriving' && s[1]===1).length>=3);
    assert.ok(samples.some(s=>s[1]<1 && s[1]>0));
    assert.ok(samples.every((s,i)=>!i || s[1]<=samples[i-1][1]),'Reveal only once');
    await page.unroute('**/api/weather*');
    await page.unroute('**/nest/study.*.webp');
    await turnFrames(page);
    assert.deepEqual(errors,[]);
    console.log('Stable arrival, curved leaf, interruption, resize and reading OK');
  } finally {
    release();
    await page.close();
  }
}

async function turnFrames(page) {
  // Step only the room clock, preserving browser-native image decode and paint.
  await page.addInitScript(()=>{
    const raf = requestAnimationFrame.bind(window), cancel = cancelAnimationFrame.bind(window);
    const queue = new Map();
    let now, serial = 0;
    // On tab restore the room samples performance.now() to restart its clock.
    // Keep it on the same timeline as the stepped frames, even on slow CI.
    const realNow = performance.now.bind(performance);
    performance.now = () => now ?? realNow();
    window.requestAnimationFrame = fn=>{
      if (!document.querySelector('.room.ready')) return raf(fn);
      queue.set(--serial,fn);
      return serial;
    };
    window.cancelAnimationFrame = id=>id<0 ? queue.delete(id) : cancel(id);
    window.step = count=>{
      now ??= performance.now();
      while (count-->0) {
        now+=50;
        const frame = [...queue];
        queue.clear();
        for (const [,fn] of frame) fn(now);
      }
    };
  });
  await page.goto('/nest/?weather=clear&period=day&turn=demo');
  await page.locator('main[data-stage=room]').waitFor({state:'attached'});
  // Allow the optional module to resolve before advancing two synthetic
  // seconds in a single task. The paper itself still comes from the room.
  const spread = page.locator('canvas.spread');
  await spread.evaluate(async el=>{ await import(new URL(el.dataset.ink,location.href).href); });
  const step = n=>page.evaluate(n=>window.step(n),n);
  const click = selector=>page.locator(selector).evaluate(el=>el.click());
  const stage = ()=>page.getAttribute('main','data-stage');
  const leaf = page.locator('.page-turn');
  const pixels = ()=>leaf.evaluate(el=>el.toDataURL());
  const check = async ()=>{
    const sample = await leaf.evaluate(el=>{
      const {width:w,height:h} = el;
      const rgba = el.getContext('2d').getImageData(0,0,w,h).data;
      // Near the central gutter each horizontal section stays attached,
      // even for the frame where the sheet is closest to edge-on.
      const band = y=>{
        const line = Math.round(h*y);
        for (let x=Math.floor(w*.466);x<w*.516;x++) if (rgba[(line*w+x)*4+3]>25) return true;
        return false;
      };
      const r = el.getBoundingClientRect(), b = document.querySelector('.book').getBoundingClientRect();
      return !el.hidden && [.55,.64,.75,.87].every(band) && Math.abs(r.x-b.x)<1 && Math.abs(r.bottom-b.bottom)<1;
    });
    assert.ok(sample,'Painted leaf stays attached to book');
  };
  await step(49);
  await check();
  const save = (key,value) => page.evaluate(({key,value})=>{
    key = 'xiaoman.nest.v1.'+key;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(value));
    window.dispatchEvent(new StorageEvent('storage',{key}));
  },{key,value});
  const catalog = await page.locator('#catalog').evaluate(el=>JSON.parse(el.textContent));
  const id = Object.keys(catalog.blogs.items)[0];
  const note = Object.keys(catalog.moments.items)[0];
  await save('blogs',{id,progress:.42});
  assert.equal(await page.locator('.book').getAttribute('href'),null,'Finish turning before adding the bookmark');
  await click('#sit');
  await page.waitForFunction(()=>document.querySelector('main').dataset.stage==='approaching',null,{polling:30});
  await save('moments',note);
  assert.equal(await page.locator('.letter time').textContent(),'');
  await save('blogs',null);
  // A late frame should lengthen the dolly, never teleport the desk.
  const sweep = n=>page.evaluate(n=>{
    const rect = s=>document.querySelector(s).getBoundingClientRect();
    const root = document.querySelector('main');
    // Moving layout boxes force WebKit to rasterize the masked desk again.
    // Sample local offsets as well as the projected screen coordinates.
    const anchors = [...document.querySelectorAll('.workbench,.prop,.lamplight,.vapour')];
    const tops = anchors.map(el=>el.offsetTop);
    let previous = rect('.workbench').width;
    for (let i=0;i<n;i++) {
      window.step(1);
      const desk = rect('.workbench'), lamp = rect('.brass');
      assertFrame(desk.width >= previous-.1 && desk.width-previous < .03*innerWidth, 'zoom');
      assertFrame(anchors.every((el,j)=>el.offsetTop===tops[j]), 'fixed paint bounds');
      assertFrame(Math.abs(lamp.width/lamp.height-420/360)<.01, 'upright');
      assertFrame(!root.scrollLeft && !root.scrollTop && !scrollY && !scrollX, 'scroll');
      assertFrame(document.querySelectorAll('#resident').length===1, 'resident');
      previous = desk.width;
    }
    function assertFrame(ok,label) {
      if (!ok) throw new Error('Unstable desk transition: '+label);
    }
  },n);
  const first = await leaf.evaluate(el=>el.width);
  await sweep(10);
  assert.equal(await leaf.evaluate(el=>el.width),first,'Zoom reuses the moving leaf raster');
  await check();
  const visibility = hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{value,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  const push = ()=>page.locator('.room').evaluate(el=>el.style.getPropertyValue('--push'));
  const pose = await push(), paper = await pixels();
  await visibility(true);
  await step(20);
  assert.equal(await stage(),'hidden');
  assert.equal(await push(),pose,'No camera movement in a hidden tab');
  assert.ok(await pixels()===paper,'No page movement in a hidden tab');
  await visibility(false);
  assert.equal(await stage(),'approaching');
  await page.setViewportSize({width:390,height:844});
  await step(10);
  await check();
  await sweep(37);
  assert.equal(await stage(),'desk');
  assert.equal(await page.locator('.letter time').textContent(),catalog.moments.items[note].date);
  assert.equal(await page.locator('.book').getAttribute('href'),null);
  assert.equal(await page.locator('#resident.travelling').count(),0);
  assert.ok(await leaf.isHidden());
  assert.ok(await spread.evaluate(el=>{
    if (el.hidden) return false;
    const ctx = el.getContext('2d');
    return [.3,.7].every(x=>ctx.getImageData(el.width*x,el.height*.7,1,1).data[3]>240);
  }),'The new left and right pages remain visible after landing');
  await step(129);
  await check();
  await click('.journal');
  assert.equal(await stage(),'reading');
  const frozen = await pixels();
  await step(45);
  assert.ok(frozen===await pixels(),'Reading freezes the leaf');
  await page.keyboard.press('Escape');
  await step(5);
  assert.equal(await stage(),'desk');
  await check();
  await page.emulateMedia({reducedMotion:'reduce'});
  await leaf.waitFor({state:'hidden'});
  await page.evaluate(()=>window.step(1));
  assert.ok(await leaf.isHidden());
  await page.emulateMedia({reducedMotion:'no-preference'});
  // A different query forces a fresh greeting even if the prior dolly
  // already put #desk on this history entry.
  // This check samples the SVG pupil matrix. The WebGL renderer leaves
  // those joints untouched. The preceding dolly uses the default renderer.
  await page.goto('/nest/?xiaoman=2d&weather=clear&period=day&temp=20&turn=demo#desk');
  await page.locator('main[data-stage=desk]').waitFor({state:'attached'});
  await spread.evaluate(async el=>{ await import(new URL(el.dataset.ink,location.href).href); });
  const pupil = () => page.locator('#resident').evaluate(el =>
    el.shadowRoot.getElementById('pupil_R').transform.baseVal.getItem(0).matrix.e);
  await step(49);
  await check();
  assert.ok(await pupil()>3,'The greeting can continue while the eyes find the lifted corner');
  await step(22);
  await check();
  assert.ok(await pupil()<-1,'The eyes follow the paper across the spine');
  await click('.stand');
  await step(14);
  assert.equal(await stage(),'leaving');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('main[data-stage=room] .floor #resident').waitFor({state:'attached'});
  assert.ok(await leaf.isHidden(),'A motion preference change settles the desk and the page');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/nest/?weather=snow&period=night&turn=demo');
  await page.locator('main[data-stage=room]').waitFor({state:'attached'});
  await step(55);
  assert.ok(await leaf.isHidden(),'Snowy nights keep the page still');
  for (const progress of [.42,1]) {
    await page.evaluate(progress=>{
      const catalog = JSON.parse(document.getElementById('catalog').textContent);
      const id = Object.keys(catalog.blogs.items)[0];
      localStorage.setItem('xiaoman.nest.v1.blogs',JSON.stringify({id,progress}));
    },progress);
    await page.goto('/nest/?weather=clear&period=day&turn=demo');
    await page.locator('main[data-stage=room]').waitFor({state:'attached'});
    await step(55);
    assert.ok(await page.locator(progress===1 ? '.book .cover' : '.book .bookmark').isVisible());
    assert.ok(await leaf.isHidden(),'A bookmark or a closed cover prevents the turn');
  }
}
