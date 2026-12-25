import assert from 'node:assert/strict';

export async function roomTour({page,baseURL,shot,ready,escape,click,command}){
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
      const reeds=scene.getObjectByName('Reed screens');
      const roll=scene.getObjectByName('Reed rollers');
      const slats=reeds.children[0].geometry;
      // The last drawn reed must be inside the roller, even mid-travel.
      const drop=reeds.position.y-roll.position.y;
      if(roll.position.y!==env.daylight.blindHeight.value)
        throw Error('Reed shadow detached from the moving blind');
      const drawn=slats.drawRange.count;
      const length=-slats.attributes.position.getY(slats.index.getX(drawn-1));
      if(!Number.isFinite(length)||Math.abs(length-drop)>.043)
        throw Error('Detached blind roller');
      const gl=renderer.getContext();
      return {drop,season:env.season,weights:fall.seasons.value.toArray(),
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
    assert.ok(data.drop>0&&data.drop<2);
    assert.equal(data.drop>.2,wet||snow,'Seasonal screen position');
    assert.equal(data.moving,!data.paused);
    assert.equal(data.instances,39);
    assert.equal(data.ratio,data.device);
    assert.ok(data.antialias);
  }
  await command('Rest on the rug');
  await page.waitForFunction(()=>retreat.pet.asleep,null,{timeout:30000});
  await page.waitForTimeout(1600);await ready('rest');await shot('rug');
  assert.ok(await page.evaluate(()=>Math.abs(retreat.pet.root.position.y-.012)<.001));
  await command('Xiaoman');
  await page.waitForFunction(()=>retreat.pet.phase==='table',null,{timeout:30000});
  await ready('room');
  assert.ok(await page.evaluate(()=>retreat.pet.actor.travel.matrixWorld.elements.every(Number.isFinite)));
  // Sample both passages independently of the machine's render speed.
  await page.evaluate(async()=>{
    const {tour,scene,camera}=retreat;
    const lamps=[],panels=[],screens=[];
    scene.traverse(o=>{
      if(o.name==='study'||(o.isPointLight&&o.getWorldPosition(camera.position.clone()).y>3))
        throw Error('Unexpected hanging lamp or overhead point light');
      if(o.material?.name==='LotusCoffer')panels.push(o);
      if(o.material?.name==='Clerestory')screens.push(o);
      if(o.name==='wall')lamps.push(o.getWorldPosition(camera.position.clone()));
    });
    if(lamps.length!==2)throw Error('Missing wall lights');
    if(panels.length!==1||!panels[0].visible)throw Error('Expected one batch of lotus panels');
    if(screens.length!==1)throw Error('Expected a single batch of clerestory panes');
    // Check the real drag stop as well as the local preview angle. Even
    // when both bays project on screen the middle beam can hide a petal.
    const {Raycaster}=await document.querySelector('main').cameraStage.engine;
    const ray=new Raycaster(),aspect=camera.aspect;
    const ceiling=panels[0].parent.children.filter(o=>o.isMesh&&o.visible&&!o.material.transparent);
    for(const view of ['room','beams'])for(const ratio of [16/9,16/10,390/844]){
      camera.aspect=ratio;
      tour.go(view,true);
      if(view==='room')tour.drag(0,-1.4);
      tour.update(1,0);
      for(const [z,depth] of [[2.8,.855],[4.67,.805]]){
        for(const x of [-.834,.834])for(const dz of [-depth,depth]){
          const p=camera.position.clone().set(x,3.99,z+dz).project(camera);
          if(!(Math.max(Math.abs(p.x),Math.abs(p.y))<.96&&p.z>0&&p.z<1))
            throw Error('Coffer outside frame '+[view,ratio,z]);
        }
        if(ratio!==16/9)continue;
        for(const [x,dz] of [[0,0],[0,-.48],[0,.48],[-.48,0],[.48,0]]){
          // Stay off the exact centre seam shared by radial triangles.
          const p=camera.position.clone().set(x+.008,3.97,z+dz).project(camera);
          ray.setFromCamera(p,camera);
          if(ray.intersectObjects(ceiling,false)[0]?.object!==panels[0])
            throw Error('Obstructed lotus relief '+[view,z,x,dz]);
        }
      }
    }
    camera.aspect=aspect;
    tour.go('room',true);tour.update(0,0);
    const transom=screens[0],scroll=scene.getObjectByName('Hanging scroll');
    transom.geometry.computeBoundingBox();
    const opening=transom.geometry.boundingBox.clone().applyMatrix4(transom.matrixWorld);
    const centre=opening.getCenter(camera.position.clone());
    const art=scroll.getWorldPosition(camera.position.clone());
    if(centre.x< -4.59||centre.x> -4.41||opening.min.y<3.1||opening.max.y>3.7||
      Math.abs(centre.z-art.z)>.01||opening.max.z-opening.min.z<1.65)
      throw Error('Clerestory is outside the entrance bay');
    function clearance(){
      if(lamps.some(p=>p.distanceTo(camera.position)<.7))throw Error('Camera too close to study lighting');
    }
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
      clearance();
      const {x,y,z}=camera.position,gap=right.position.z-left.position.z-.92;
      const t=(i+1)/60;
      if(t>=7.6&&t<=7.8){
        const focus=art.clone().project(camera);
        if(Math.hypot(focus.x,focus.y)>.045||focus.z<=0||focus.z>=1)
          throw Error('Lost the hanging scroll at the threshold');
      }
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
            // During the side sweep the plume used to brush the image
            // of the rangefinder even though the objects were far apart.
            if(t>=8.25&&t<=8.56){
              const dial=camera.position.clone().set(1.159,1.125,1.944).project(camera);
              if(p.y-dial.y<.136)throw Error('Feather merges with camera dial at '+t);
            }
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
    for(const view of ['room','desk','rest'])for(const side of [-1,0,1])for(const tilt of [-1,1]){
      tour.go(view,true);tour.drag(side*2,tilt*2);tour.update(1,0);
      clearance();
      if(view!=='rest'){
        const dir=camera.getWorldDirection(camera.position.clone());
        const angle=Math.atan2(-dir.x,-dir.z)*side;
        if(side&&angle<(view==='room'?1.44:.86))throw Error('Restricted orbit '+view);
        if(view==='room'&&(Math.abs(camera.position.x)>3.8||camera.position.z<2.65||
          -tilt*dir.y<.39))throw Error('Unsafe or restricted room view');
      }
      for(const destination of ['outside',view]){
        tour.go(destination);
        for(let i=0;i<145;i++){
          tour.update(1/60,i/60);
          clearance();
          const {x,y,z}=camera.position;
          if(Math.abs(z)<.21&&(Math.abs(x)>.94||Math.hypot(x,y-2.17)>1.25))throw Error('Window collision '+[view,x,y,z]);
          if(Math.abs(z+.336)<.16&&Math.abs(x)>.71)throw Error('Blind collision '+[view,x,y,z]);
          if(z>.95&&z<2.4&&Math.abs(x)<1.69&&y<1.88)throw Error('Low desk pass '+[view,x,y,z]);
        }
      }
    }
    tour.go('room',true);tour.drag(Math.PI,.25);tour.update(1,0);
    if(camera.getWorldDirection(camera.position.clone()).z<.95)throw Error('Rear wall unreachable');
  });
  // The rear elevation has no commands. Inspect it without hijacking a
  // single click or sending the visitor back to the site on Escape.
  const {width,height}=page.viewportSize();
  await page.mouse.dblclick(width*.47,height*.59);
  await page.waitForFunction(()=>retreat.tour.focused&&retreat.camera.fov<25);
  await shot('rear-detail');
  await escape();
  await page.waitForFunction(()=>!retreat.tour.focused&&retreat.camera.fov>48);
  await ready('room');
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
}
