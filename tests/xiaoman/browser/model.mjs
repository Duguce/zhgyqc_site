// Run against a local Hugo preview with WebGL 2. No screenshots or mock
// clocks are needed to exercise the live renderer and its fallback.
import assert from 'node:assert/strict';
import {preflight,recovery} from './preflight.mjs';
import {createRequire} from 'node:module';

const pw=createRequire(import.meta.url)('playwright');
const baseURL='http://127.0.0.1:'+(process.env.XIAOMAN_PORT||1313);
const browser=await pw[process.env.UI_BROWSER||'chromium'].launch({channel:process.env.UI_CHANNEL});
const page=await browser.newPage({baseURL,viewport:{width:1360,height:850}});
const errors=[],resources=[];
page.on('console',m=>{if(m.text().includes('Multiple instances of Three.js'))errors.push(m.text())});
page.setDefaultTimeout(16000);
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('/models/xiaoman/')) resources.push(r.url())});
const el=selector=>page.locator(selector);
const active=()=>el('dialog[data-model="3d"] .companion-model').waitFor();
const mode=name=>el('dialog[data-renderer='+name+']').waitFor({state:'attached'});
const snap=async name=>{
  if(process.env.UI_OUTPUT)await page.screenshot({path:process.env.UI_OUTPUT+'/'+name+'.png'});
};
try{
  await page.route('**/api/weather*',r=>r.fulfill({json:{sky:'clear',temperature:19,day:true}}));
  await page.goto('/?weather=clear');
  assert.deepEqual(resources,[]);
  // Opt into a cold 3D flight after page load to observe the entire launch.
  await page.evaluate(()=>{
    history.replaceState(null,'','/?weather=clear&xiaoman=3d');
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...rest){
      const context=get.call(this,type,...rest);
      if(type==='webgl2'&&context)window.petContext=context;
      return context;
    };
  });
  // Record visible frames, not just the final renderer label. The
  // original SVG stays in the DOM as the weather and interaction layer.
  await page.evaluate(()=>{
    const feather=document.querySelector('#xm > button');
    window.arrival=[];
    function sample(){
      const root=feather.nextElementSibling?.shadowRoot;
      const dialog=root?.querySelector('dialog');
      if(dialog && +getComputedStyle(root.querySelector('.perch')).opacity>0 &&
          +root.querySelector('#pet').style.opacity>0){
        const model=dialog.dataset.model;
        window.arrival.push([dialog.dataset.action,model||'svg']);
        if(dialog.dataset.action!=='fly')return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  // A cold model can exceed the former 1.25s deadline. Keep the feather
  // in place without showing a progress bar or starting a vector flight.
  await page.route('**/models/xiaoman/*.glb',async route=>{
    await new Promise(resolve=>setTimeout(resolve,1600));
    await route.continue();
  },{times:1});
  await el('#xm > button').click();
  await mode('loading');
  assert.equal(await el('[role=progressbar]').count(),0);
  await active();
  await page.waitForFunction(()=>window.arrival.at(-1)?.[0]==='idle');
  const sequence=await page.evaluate(()=>window.arrival);
  assert.equal(sequence[0][0],'fly');
  assert.ok(sequence.every(([,model])=>model==='3d'));
  assert.ok(sequence.length>3);
  console.log('First flight through landing:',sequence.length,'frames with a single renderer');
  // Feeding moves the props but the model must not animate the hidden
  // anatomy. Watch mutations so even a reset within the frame is caught.
  const mutations=await el('#messenger').evaluateHandle(node=>{
    const root=node.getRootNode(), changes=[];
    const observer=new MutationObserver(records=>{
      for(const r of records)changes.push(r.target.id);
    });
    for(const id of ['tailBase','torso','lash_R','pupil_R','ear_R','tip0_R','hand_R'])
      observer.observe(root.getElementById(id),{attributes:true});
    return {observer,changes};
  });
  await el('#messenger').press('Shift+F10');
  await el('#wheel:not([inert]) [data-pick=Feed]').click();
  await el('dialog[data-model][data-action=feed]').waitFor({state:'attached'});
  await el('#messenger').evaluate(async node=>{
    const root=node.getRootNode(), start=performance.now();
    while(+root.getElementById('bite1').getAttribute('r')<80){
      if(performance.now()-start>4000)throw Error('Missing bite overlay');
      await new Promise(requestAnimationFrame);
    }
  });
  assert.deepEqual(await mutations.evaluate(m=>m.changes),[]);
  await page.evaluate(()=>window.petContext.getExtension('WEBGL_lose_context').loseContext());
  await mode('fallback');
  await page.waitForFunction(m=>m.changes.includes('tailBase'),mutations);
  await mutations.evaluate(m=>m.observer.disconnect());
  await mutations.dispose();
  assert.equal(await el('.companion-model').count(),0);
  await el('#messenger').press('Shift+F10');
  await el('#wheel:not([inert]) [data-pick=Nest]').click();
  await page.waitForURL('**/nest/**');
  const stage=name=>el('main[data-stage='+name+']:not([inert])').waitFor({timeout:45000});
  await stage('room');
  await snap('Homecoming');
  const first=await el('#world').elementHandle();
  // At this aspect ratio the centre is inside the moon window, just
  // above the moving head. Aim at the fixed journal on the desktop.
  assert.equal(await page.evaluate(()=>retreat.ui.pick(0,1-2*568/850)),'journal');
  await page.mouse.move(680,568);
  await page.mouse.wheel(0,-140);
  await stage('desk');
  await page.waitForFunction(()=>!retreat.tour.moving);
  const shot=await el('main').evaluate(r=>{
    const v=r.cameraStage.portrait();
    return [v.img.width,v.img.height,v.eyes];
  });
  assert.ok(shot[0]>=935&&shot[1]>=570);
  assert.equal(shot[2].length,2);
  assert.ok(shot[2].every(p=>Number.isFinite(p.depth)&&p.x>930&&p.x<1510&&p.y>340&&p.y<760));
  await page.mouse.wheel(0,140);
  await stage('room');
  assert.ok(await first.evaluate(c=>c.isConnected));
  // Lists use the real pet and door in local preview. Reading surfaces
  // must never create an actor or a second copy of the model.
  const quiet=['/photos/'];
  await page.setViewportSize({width:1360,height:850});
  for(const path of ['/blogs/','/moments/','/404.html']){
    await page.goto(path+'?xiaoman=3d&weather=rain&temp=5',{waitUntil:'domcontentloaded'});
    await active();
    if(path!=='/404.html') quiet.push(await el('.entry-card h2 a').first().getAttribute('href'));
    assert.equal(await el('.companion-model').count(),1);
    await page.keyboard.press('Alt+Shift+n');
    await page.waitForURL('**/nest/**');
    assert.equal(new URL(page.url()).pathname,'/nest/');
    await stage('room');
  }
  for(const path of quiet){
    resources.length=0;
    await page.goto(path+'?xiaoman=3d&weather=clear',{waitUntil:'domcontentloaded'});
    await el('script[data-nest]').waitFor({state:'attached'});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.equal(await el('#messenger').count(),0);
    assert.deepEqual(resources,[]);
  }
  resources.length=0;
  await page.goto('/?weather=clear');
  // The default flight is the original drawing. Only entering the room
  // should bring in the driver, engine and model.
  await el('#xm > button').click();
  await mode('vector');
  await el('dialog[data-action=idle]').waitFor({state:'attached'});
  assert.deepEqual(resources,[]);
  await el('#messenger').press('Shift+F10');
  await el('#wheel:not([inert]) [data-pick=Nest]').click();
  await page.waitForURL('**/nest/**');
  assert.equal(new URL(page.url()).searchParams.has('xiaoman'),false);
  await el('main[data-stage=room]:not([inert])').waitFor();
  assert.equal(resources.filter(r=>r.endsWith('.glb')).length,1);
  console.log('Default SVG flight, no model transfer until WebGL Nest entry OK');
  resources.length=0;
  await page.goto('/?xiaoman=2d&weather=clear');
  await mode('vector');
  await page.keyboard.press('Alt+Shift+n');
  await page.waitForURL('**/nest/**');
  await stage('room');
  assert.equal(await el('#world').count(),1);
  await page.goto('/?xiaoman=3d&weather=clear');
  await active();
  await el('dialog[data-action=idle][data-model]').waitFor({state:'attached'});
  await snap('Homepage');
  await page.evaluate(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  await el('#dismiss').evaluate(b=>b.click());
  await el('#messenger').waitFor({state:'detached'});
  resources.length=0;
  await el('#xm > button').click();
  await mode('vector');
  assert.ok(!resources.some(r=>r.includes('/companion.')));
  await page.goto('/xiaoman-compare/?scene=home&weather=clear&period=day');
  const panels=page.frames().filter(f=>f.parentFrame()===page.mainFrame());
  assert.equal(panels.length,2);
  for(const [i,renderer] of ['vector','webgl'].entries()){
    await panels[i].locator('dialog[data-renderer='+renderer+']').waitFor({state:'attached'});
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('output')].map(o=>o.value).join('/')==='SVG/WebGL');
  await snap('Comparison');
  const reloaded=page.waitForEvent('framenavigated',f=>f===panels[1]);
  await el('button:has-text("Replay")').click();
  await reloaded;
  await page.waitForFunction(()=>[...document.querySelectorAll('output')].map(o=>o.value).join('/')==='SVG/WebGL');
  // Hold a valid response beyond the automatic deadline. No late change
  // is allowed, even if the transfer succeeds after the SVG has landed.
  let release;
  const delay=new Promise(resolve=>{release=resolve});
  const glb='**/models/xiaoman/*.glb';
  await page.route(glb,async route=>{
    const response=await route.fetch();
    await delay;
    await route.fulfill({response}).catch(()=>{}); // aborted by the watchdog
  });
  await page.goto('/?xiaoman=3d&weather=clear');
  await mode('loading');
  await el('dialog[data-arriving]').waitFor({state:'attached'});
  await mode('fallback');
  release();
  await el('dialog[data-action=idle]:not([data-arriving])').waitFor({state:'attached'});
  assert.equal(await el('.companion-model').count(),0);
  await page.unroute(glb);
  await el('#dismiss').evaluate(b=>b.click());
  await el('#xm > button').click();
  await active();
  // A slow model must neither block the wheel nor discard its state on failure.
  let rejectModel;
  const pending=new Promise(resolve=>{rejectModel=resolve});
  await page.route('**/models/xiaoman/*.glb',async route=>{await pending;await route.abort()});
  await page.goto('/?xiaoman=3d',{waitUntil:'domcontentloaded'});
  await mode('loading');
  await el('#messenger').press('Shift+F10');
  await el('#wheel:not([inert])').waitFor();
  rejectModel();
  await mode('fallback');
  await el('#wheel:not([inert])').waitFor();
  await el('#wheel [data-pick=Feed]').click();
  await el('dialog[data-action=feed]').waitFor({state:'attached'});
  assert.deepEqual(errors,[]);
  await preflight(browser,baseURL);
  await recovery(browser,baseURL);
  console.log('Site entry points, quiet pages, 2D comparison, desk, eye AF, shutter, data saving and fallbacks OK');
}finally{await browser.close()}
