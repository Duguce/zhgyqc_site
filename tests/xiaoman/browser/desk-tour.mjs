import assert from 'node:assert/strict';

export async function deskTour({page,shot,ready,key,escape,click,command}){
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
}
