import {deskTour} from './desk-tour.mjs';
import {roomTour} from './room-tour.mjs';
// Run against the personal site served by Hugo, with the companion enabled.
import {viewfinder} from './viewfinder.mjs';
import {shutter} from './shutter.mjs';
import {nest} from './nest.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.UI_CHANNEL});
const baseURL='http://127.0.0.1:'+(process.env.XIAOMAN_PORT||1313);
const output=(process.env.UI_OUTPUT||'.audit/ui')+'/retreat';
await mkdir(output,{recursive:true});
const page=await browser.newPage({baseURL,viewport:{width:1240,height:760}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.location().url+' '+msg.text().slice(0,200))});
page.setDefaultTimeout(15000);
const shot=name=>page.screenshot({path:output+'/'+name+'.png'});
const ready=view=>page.waitForFunction(view=>window.retreat?.tour.view===view&&!retreat.tour.moving,view);
const key=k=>page.keyboard.press(k);
const escape=()=>key('Escape');
const command=async text=>{
  await key('h');
  await page.locator('#list button').filter({hasText:text}).first().click();
};
const click=async (x,y,id)=>{
  const {width,height}=page.viewportSize();
  const pt={x:width*x,y:height*y};
  await page.mouse.move(pt.x,pt.y);
  const hit=await page.evaluate(([x,y])=>retreat.ui.pick(x*2-1,1-y*2),[x,y]);
  assert.equal(hit,id);
  await page.mouse.click(pt.x,pt.y);
};
try{
  await page.addInitScript(()=>{
    window.audioCreated=false;
    window.AudioContext=class {constructor(){window.audioCreated=true}};
  });
  await page.goto('/?weather=clear&period=dusk');
  await key('Alt+Shift+N');
  await page.waitForURL('**/nest/**');
  await page.waitForSelector('main[data-stage=entry]:not([inert])');
  assert.equal(await page.locator('#arrival,#skip').count(),0);
  assert.ok(await page.evaluate(()=>retreat.camera.position.z < -9));
  for(const k of ['Escape','Enter','Space','ArrowUp','h'])await key(k);
  await page.mouse.click(1160,34);
  await page.mouse.wheel(0,-120);
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.evaluate(()=>retreat.tour.view),'entry');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('xm.retreat.arrived.v1')),null);
  await page.waitForFunction(()=>retreat.tour.entryTime>=8.41&&retreat.pet.actor.gesture==='Listen',
    null,{timeout:30000});
  assert.ok(await page.evaluate(()=>retreat.pet.actor.target?.x<0),'Xiaoman follows the arriving feather');
  await page.waitForFunction(()=>retreat.tour.view==='room',null,{timeout:35000});
  assert.equal(await page.evaluate(()=>retreat.pet.actor.target),null);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('xm.retreat.arrived.v1')),'1');
  await page.reload();
  await page.waitForFunction(()=>!!window.retreat);
  assert.equal(await page.evaluate(()=>retreat.tour.view),'room');
  assert.equal(await page.locator('#arrival,#return,#menu,#sound,#finder').count(),0);
  assert.equal(await page.locator('main button:visible, main a:visible').count(),0);
  assert.ok(await page.evaluate(()=>!performance.getEntriesByType('resource').some(r=>r.name.includes('/nest/browser.'))),'Projector code deferred');
  await shot('room');
  const budget=await page.evaluate(()=>{
    const {renderer,scene,camera}=retreat;
    renderer.render(scene,camera);
    const {calls,triangles}=renderer.info.render;
    return {calls,triangles,textures:renderer.info.memory.textures};
  });
  console.log('Room at 1240 × 760',budget);
  assert.ok(budget.calls<=210 && budget.triangles<700000,'Room geometry budget');
  assert.equal(await page.evaluate(()=>retreat.env.sky),'Clear');
  await page.evaluate(()=>{
    const {scene,renderer}=retreat, reliefs=new Set();
    let probes=0;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      const mat=o.material, map=mat.normalMap;
      if(!map?.name)return;
      if(mat.envMap&&mat.envMap!==scene.environment)probes++;
      if(!map.image?.width||!o.geometry.getAttribute(map.channel?'uv'+map.channel:'uv'))
        throw Error('Missing surface coordinates for '+map.name);
      reliefs.add(map.name);
    });
    for(const name of ['lime','chalk','granite','elm','washi','bronze','fired','nap'])
      if(!reliefs.has(name))throw Error('Missing surface '+name);
    if(!probes||!renderer.shadowMap.enabled)throw Error('Outdoor lighting unavailable');
  });
  console.log('Full entry and warm-up ready');
  const controls={page,baseURL,shot,ready,key,escape,click,command};
  await deskTour(controls);
  await roomTour(controls);
  assert.deepEqual(errors,[]);
  console.log('Rug, replay, silent camera, portrait layout and reduced motion OK');
  await page.close();
  await nest(browser,baseURL);
  await viewfinder(browser,baseURL);
  await shutter(browser,baseURL);
  console.log('Original finder and shutter suites passed in the 3D room');
} catch(err){
  console.error(errors.slice(0,3));
  if(!page.isClosed()){
    console.error(await page.evaluate(()=>[location.href,document.body.dataset.view,window.retreat?.pet.phase]));
    await shot('failure');
  }
  throw err;
} finally {await browser.close()}
