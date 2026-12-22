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
async function checkHorizontalDrag(view){
  const {width,height}=page.viewportSize();
  for(const side of [-1,1]){
    const heading=await page.evaluate(()=>{
      const {camera}=retreat;
      const dir=camera.getWorldDirection(camera.position.clone());
      return Math.atan2(dir.x,-dir.z);
    });
    await page.mouse.move(width/2,height/2);
    await page.mouse.down();
    await page.mouse.move(width*(.5+side*.16),height/2,{steps:5});
    await page.mouse.up();
    // Check the actual sight line after pointer input, not the orbit position.
    await page.waitForFunction(({side,heading})=>{
      const {camera}=retreat;
      const dir=camera.getWorldDirection(camera.position.clone());
      return (Math.atan2(dir.x,-dir.z)-heading)*side<-.2;
    },{side,heading},{timeout:3000});
    assert.equal(await page.evaluate(()=>retreat.tour.view),view);
    assert.equal(await page.locator('dialog[open]').count(),0);
    await page.evaluate(view=>{
      retreat.tour.go(view,true);
      retreat.tour.update(0,0);
    },view);
  }
}
async function checkLandscape(season,wet,snow){
  const data=await page.evaluate(async()=>{
    const {scene,env,renderer}=retreat;
    let fall,mist;
    scene.traverse(node=>{
      const u=node.material?.uniforms;
      if(u?.runoff&&u?.frost)fall=u;
      if(node.geometry?.isInstancedBufferGeometry&&node.geometry.hasAttribute('centre'))mist=node;
    });
    if(!fall||!mist)throw Error('Incomplete mountain scenery');
    for(const name of ['Tea steam','Incense']){
      const plume=scene.getObjectByName(name);
      if(!plume||plume.visible===env.paused||plume.material.depthWrite)
        throw Error('Incorrect motion or depth setting on '+name);
      if(!plume.material.uniforms.flow.value.toArray().every(Number.isFinite))
        throw Error('Invalid plume transform');
    }
    const time=fall.time.value;
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
    const gl=renderer.getContext();
    return {season:env.season,weights:fall.seasons.value.toArray(),
      wet:fall.conditions.value.z,snow:fall.conditions.value.w,
      moving:fall.time.value>time,paused:env.paused,
      instances:mist.geometry.instanceCount,ratio:renderer.getPixelRatio(),
      device:devicePixelRatio,antialias:gl.getContextAttributes().antialias};
  });
  assert.equal(data.season,season);
  const names=['winter','spring','summer','autumn'];
  names.forEach((name,i)=>assert.ok(Math.abs(data.weights[i]-Number(name===season))<.001));
  assert.equal(data.wet>.5,wet);
  assert.equal(data.snow>.5,snow);
  assert.equal(data.moving,!data.paused);
  assert.equal(data.instances,39);
  assert.equal(data.ratio,data.device);
  assert.ok(data.antialias);
}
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
  await checkHorizontalDrag('room');
  await click(.315,.505,'lamp');
  assert.equal(await page.evaluate(()=>retreat.env.lamp),0);
  await click(.315,.505,'lamp');
  await click(.502,.563,'pet');
  await key('h');
  assert.equal(await page.getByText('Tea break').count(),0);
  await escape();
  assert.equal(await page.evaluate(()=>retreat.tour.view),'room');
  for(const x of [.86,.16]){
    await click(x,.439,'decor');
    assert.equal(await page.locator('dialog[open]').count(),0);
    assert.equal(await page.evaluate(()=>retreat.tour.view),'room');
  }
  await click(.366,.675,'papers');
  await page.waitForSelector('#papers[open]');
  await page.locator('#papers article button').first().click();
  await escape();
  await click(.501,.236,'window');await ready('outside');await shot('valley');
  await checkHorizontalDrag('outside');
  await escape();await ready('room');
  for(const input of ['wheel','Enter','Space','ArrowUp']){
    await page.mouse.move(621,180);
    await page.waitForFunction(()=>document.querySelector('#hint').textContent==='Look outside');
    if(input==='wheel')await page.mouse.wheel(0,-155);
    else await key(input);
    await ready('outside');
    assert.ok(await page.evaluate(()=>retreat.camera.position.z < -1),input+' crosses the window');
    if(input==='wheel')await page.mouse.wheel(0,155);
    else await escape();
    await ready('room');
  }
  await page.mouse.move(615,515);
  await page.mouse.wheel(0,-155);
  await page.waitForFunction(()=>retreat.tour.view==='desk');
  // A menu selection made before the dolly stops must run once on arrival.
  await command('Inspect camera');
  await ready('desk');
  await page.waitForSelector('#inspect[open][data-mode=live]');
  await page.waitForFunction(()=>document.querySelector('#inspect').style.getPropertyValue('--lift')==='1');
  await escape();
  await page.locator('#inspect').waitFor({state:'hidden'});
  await shot('desk');
  // A tiny camera shift used to flip the depth test for most of the
  // lamplight. Sample a fixed patch rather than comparing the moving pet.
  const flicker=await page.evaluate(()=>{
    const {camera,scene,renderer}=retreat;
    const probe=document.createElement('canvas');
    probe.width=144;probe.height=128;
    const ctx=probe.getContext('2d',{willReadFrequently:true});
    const spot=camera.position.clone().set(-1.12,.872,1.51).project(camera);
    const x=Math.round((1+spot.x)*renderer.domElement.width/2)-72;
    const y=Math.round((1-spot.y)*renderer.domElement.height/2)-64;
    const start=camera.position.y;
    let prev,delta=0;
    try{
      for(let i=0;i<5;i++){
        camera.position.y=start+i*.00001;
        renderer.render(scene,camera);
        ctx.drawImage(renderer.domElement,x,y,144,128,0,0,144,128);
        const data=ctx.getImageData(0,0,144,128).data;
        if(prev)for(let j=0;j<data.length;j+=4)delta+=Math.abs(data[j]-prev[j]);
        prev=data;
      }
    }finally{camera.position.y=start;renderer.render(scene,camera)}
    return delta/(144*128*4);
  });
  assert.ok(flicker<1,'Unstable desk lighting: '+flicker);
  await click(.488,.68,'journal');await page.waitForSelector('#list a');
  assert.equal(await page.locator('#card small').count(),0);
  assert.ok(await page.locator('#list time').count()>0);
  await shot('journal');await escape();
  await command('Moments');await page.waitForSelector('#card[data-kind=moments] a');
  await shot('letters');await escape();
  await click(.679,.661,'decor');
  assert.equal(await page.locator('dialog[open]').count(),0);
  await click(.228,.66,'papers');await page.waitForSelector('#papers[open]');
  assert.equal(await page.locator('#papers .filters span').textContent(),'1');
  await escape();
  await click(.089,.657,'cup');
  assert.equal(await page.locator('#hint').textContent(),'A quiet moment');
  await click(.302,.52,'mac');
  await page.waitForSelector('#projector iframe:not([inert])');
  await page.waitForTimeout(650);await shot('mac');
  await page.click('#projector .close');await page.waitForSelector('#projector',{state:'hidden'});
  await page.evaluate(()=>{
    const {renderer}=retreat;
    const sync=renderer.readRenderTargetPixels,asyncRead=renderer.readRenderTargetPixelsAsync;
    const reads={blocking:0,background:0};
    renderer.readRenderTargetPixels=function(...args){
      if(args[3]>700)reads.blocking++;
      return sync.apply(this,args);
    };
    renderer.readRenderTargetPixelsAsync=function(...args){
      if(args[3]>700)reads.background++;
      return asyncRead.apply(this,args);
    };
    window.endReadProbe=()=>{
      renderer.readRenderTargetPixels=sync;
      renderer.readRenderTargetPixelsAsync=asyncRead;
      return reads;
    };
  });
  await click(.87,.64,'camera');
  await page.waitForSelector('#inspect[data-mode=live]');
  const reads=await page.evaluate(()=>window.endReadProbe());
  assert.equal(reads.blocking,0);
  assert.ok(reads.background>=4);
  await page.waitForFunction(()=>document.querySelector('#inspect').style.getPropertyValue('--lift')==='1');
  await shot('camera');
  await key('m');
  await key('v');await page.waitForSelector('#inspect[data-finder=open]');await shot('finder');
  await escape();await page.waitForSelector('#inspect:not([data-finder])');
  await key('Space');await page.waitForSelector('#inspect[data-review=saved]');
  assert.equal(await page.evaluate(()=>window.audioCreated),false);
  await key('a');await page.waitForSelector('#inspect[data-roll=nest][data-mode=single]');
  await key('p');await page.waitForSelector('#projector[data-phase=open] .negative');
  await shot('negative');
  await page.click('#projector .close');await page.waitForSelector('#projector',{state:'hidden'});
  await ready('desk');
  await escape();await ready('room');
  console.log('Objects, paper library, projection, photo and view changes OK');
  await command('Rest on the rug');
  await page.waitForFunction(()=>retreat.pet.asleep,null,{timeout:30000});
  await page.waitForTimeout(1600);await ready('rest');await shot('rug');
  assert.ok(await page.evaluate(()=>Math.abs(retreat.pet.root.position.y-.012)<.001));
  await command('Xiaoman');
  await page.waitForFunction(()=>retreat.pet.phase==='table',null,{timeout:30000});
  await ready('room');
  assert.ok(await page.evaluate(()=>retreat.pet.actor.travel.matrixWorld.elements.every(Number.isFinite)));
  // Sample both passages independently of the machine's render speed.
  await page.evaluate(()=>{
    const {tour,scene,camera}=retreat;
    const left=scene.getObjectByName('DoorLeft'),right=scene.getObjectByName('DoorRight');
    const guide=scene.getObjectByName('ArrivalFeather');
    const bookmark=scene.getObjectByName('PageBookmark');
    const saved=bookmark.visible;
    bookmark.visible=false;
    const portrait=camera.clone();
    portrait.aspect=390/844;
    tour.go('entry');
    let lastGap=0,widest=0,passed=false,previous,priorPoint,guidePassed=false;
    const frames=12.2*60;
    for(let i=0;i<frames+2;i++){
      tour.update(1/60,i/60);
      const {x,y,z}=camera.position,gap=right.position.z-left.position.z-.92;
      const t=(i+1)/60;
      if(i+1<frames&&tour.view!=='entry')throw Error('Entry ended early at '+t);
      if(t>1.5&&t<11.86&&!guide.visible)throw Error('Guide disappeared at '+t);
      if((t<1.4||t>11.9)&&guide.visible)throw Error('Unexpected guide at '+t);
      if(t>10.65&&guide.visible){
        if(guide.position.distanceTo(bookmark.getWorldPosition(camera.position.clone()))>.001||
           guide.quaternion.angleTo(bookmark.getWorldQuaternion(camera.quaternion.clone()))>.001)
          throw Error('Feather moved after landing at '+t);
      }
      if(guide.visible){
        portrait.matrixWorldInverse.copy(camera.matrixWorldInverse);
        portrait.fov=camera.fov+(1.48-portrait.aspect)*26;
        portrait.updateProjectionMatrix();
        for(const lens of [camera,portrait]){
          const p=guide.position.clone().project(lens);
          if(!(Math.abs(p.x)<.87&&Math.abs(p.y)<.87&&p.z>0&&p.z<1))throw Error('Guide out of frame at '+t);
          if(lens===camera){
            if(priorPoint&&p.distanceTo(priorPoint)>.04)throw Error('Abrupt feather turn at '+t);
            priorPoint=p;
          }
        }
        if(Math.abs(guide.position.x+4.7)<.16){
          if(Math.abs(guide.position.z-2.8)+.13>gap/2)throw Error('Guide clipped door at '+t);
          guidePassed=true;
        }
      }
      if(previous&&previous.angleTo(camera.quaternion)>.02)throw Error('Abrupt camera turn '+i);
      previous=camera.quaternion.clone();
      if(x>-4.4&&Math.abs(x)<1.69&&z<2.4&&y<1.88)throw Error('Entry clipped the desk');
      if(x < -5 && z>1.86 && z<3.74 && y<1.08)throw Error('Entry clipped the bridge rail');
      if(x>-11.5&&x<-5.1&&z>0&&Math.abs(z-2.8)>.095)throw Error('Bridge alignment '+[x,z]);
      if(gap<-.00001||gap>1.829||Math.abs(gap-lastGap)>.054)throw Error('Sliding door left its track');
      if(passed?gap>lastGap+1e-6:gap<lastGap-1e-6)throw Error('Unexpected door reversal');
      widest=Math.max(widest,gap);
      lastGap=gap;
      if(Math.abs(x+4.7)<.2&&Math.abs(z-2.8)<2){
        passed=true;
        if(Math.abs(z-2.8)+.15>gap/2||y<=.15||y>2.66)throw Error('Entry clipped the door '+[x,y,z,gap]);
      }
    }
    if(tour.view!=='room'||guide.visible)throw Error('Entry did not settle');
    if(!passed||!guidePassed||widest<1.827||Math.abs(lastGap)>1e-5)throw Error('Incomplete entry');
    // A returning reader gets one feather at the saved page position.
    bookmark.visible=true;
    tour.go('entry');
    tour.update(10.63,10.63);
    if(!guide.visible||bookmark.material.visible||
       guide.position.distanceTo(bookmark.getWorldPosition(camera.position.clone()))>.001||
       guide.quaternion.angleTo(bookmark.getWorldQuaternion(camera.quaternion.clone()))>.001)
      throw Error('Guide did not match the bookmark before handoff');
    tour.update(.04,10.67);
    if(guide.visible||!bookmark.material.visible)throw Error('Bookmark handoff failed');
    tour.update(2,12.67);
    bookmark.visible=saved;
    for(const view of ['room','desk','rest'])for(const side of [-1,1])for(const tilt of [-1,1]){
      tour.go(view,true);tour.drag(side*2,tilt*2);tour.update(1,0);
      if(view!=='rest'){
        const dir=camera.getWorldDirection(camera.position.clone());
        const angle=Math.atan2(-dir.x,-dir.z)*side;
        if(angle<(view==='room'?1.44:.86))throw Error('Restricted orbit '+view);
        if(view==='room'&&(Math.abs(camera.position.x)>3.8||camera.position.z<2.65||
          -tilt*dir.y<.39))throw Error('Unsafe or restricted room view');
      }
      for(const destination of ['outside',view]){
        tour.go(destination);
        for(let i=0;i<145;i++){
          tour.update(1/60,i/60);
          const {x,y,z}=camera.position;
          if(Math.abs(z)<.21&&(Math.abs(x)>.94||Math.hypot(x,y-2.17)>1.25))throw Error('Window collision '+[view,x,y,z]);
          if(z>.95&&z<2.4&&Math.abs(x)<1.69&&y<1.88)throw Error('Low desk pass '+[view,x,y,z]);
        }
      }
    }
    tour.go('room',true);tour.update(0,0);
  });
  await command('Look outside');await ready('outside');
  await command('Replay arrival');await page.waitForTimeout(3000);await shot('approach');
  await escape();
  assert.equal(await page.evaluate(()=>retreat.tour.view),'entry');
  await ready('room');
  await page.evaluate(()=>sessionStorage.removeItem('xm.retreat.arrived.v1'));
  await page.reload();
  await page.waitForSelector('main[data-stage=entry]:not([inert])');
  await escape();
  assert.equal(await page.evaluate(()=>retreat.tour.view),'entry');
  await ready('room');
  await page.reload();
  await page.waitForFunction(()=>!!window.retreat);
  assert.equal(await page.evaluate(()=>retreat.tour.view),'room');
  for(const season of ['spring','summer','autumn']){
    const rainy=season==='summer';
    await page.goto('/nest/?season='+season+'&weather='+(rainy?'rain&period=dusk':'clear&period=day'));
    await ready('room');
    await checkLandscape(season,rainy,false);
  }
  await page.evaluate(()=>sessionStorage.removeItem('xm.retreat.arrived.v1'));
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/nest/?weather=snow&temp=-9&period=night&season=winter');
  await page.waitForFunction(()=>!!window.retreat);
  assert.equal(await page.evaluate(()=>retreat.tour.view),'room');
  await page.waitForTimeout(220);await shot('mobile');
  assert.ok(await page.evaluate(()=>retreat.env.snow&&retreat.env.night&&retreat.env.temp===-9));
  await checkLandscape('winter',false,true);
  await command('Mac mini');await page.waitForSelector('#projector iframe:not([inert])');
  await page.click('#projector .close');
  await page.waitForSelector('#projector',{state:'hidden'});
  await page.setViewportSize({width:1240,height:760});
  await ready('desk');
  // The destination loads weather and comments independently of the room.
  await page.route('**/api/weather*',route=>route.fulfill({json:{sky:'clear',temperature:19,day:true}}));
  await page.route('https://giscus.app/**',route=>route.fulfill({contentType:'text/javascript',body:''}));
  const note=await page.evaluate(()=>{
    const [id,item]=Object.entries(JSON.parse(document.querySelector('#catalog').textContent).moments.items)[0];
    localStorage.setItem('xiaoman.nest.v1.moments',JSON.stringify(id));
    retreat.ui.refresh();
    return item.path;
  });
  await click(.726,.55,'moments');
  await page.waitForURL(new URL(note,baseURL).href);
  assert.deepEqual(errors,[]);
  console.log('Rug, replay, silent camera, portrait layout and reduced motion OK');
  await nest(browser,baseURL);
  await viewfinder(browser,baseURL);
  await shutter(browser,baseURL);
  console.log('Original finder and shutter suites passed in the 3D room');
} catch(err){
  console.error(errors.slice(0,3));
  console.error(await page.evaluate(()=>[location.href,document.body.dataset.view,window.retreat?.pet.phase]));
  await shot('failure');
  throw err;
} finally {await browser.close()}
