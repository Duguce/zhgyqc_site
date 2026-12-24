import assert from 'node:assert/strict';

export async function viewfinder(browser,baseURL) {
  const page=await browser.newPage({baseURL,viewport:{width:1280,height:820},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const key=k=>page.keyboard.press(k);
  const active=attrs=>page.locator('#inspect[open]'+attrs).waitFor();
  const open=()=>active('[data-finder=open]');
  const back=()=>active(':not([data-finder])');
  try {
    await page.goto('/nest/?weather=snow&period=day&view=desk',{waitUntil:'domcontentloaded',timeout:30000});
    if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) return;
    await page.waitForFunction(()=>window.retreat?.tour.view==='desk'||document.documentElement.hasAttribute('data-unavailable'),null,{timeout:30000});
    assert.equal(await page.locator('main[data-stage=desk]:not([inert])').count(),1,'Desk did not finish rendering');
    await page.mouse.click(1114,523);
    await page.waitForFunction(()=>document.querySelector('#inspect').style.getPropertyValue('--lift')==='1');
    await active('[data-mode=live]');
    const rear=await page.locator('#inspect > canvas').boundingBox();
    const mm=rear.width*.94/144;
    const at=(x,y)=>[rear.x+rear.width/2+x*mm,rear.y+rear.height/2+y*mm];
    await page.mouse.move(...at(40,14));
    await page.mouse.down();
    await active('[data-choosing=film]');
    await page.mouse.up();
    await key('PageDown');
    await key('Enter');
    await page.mouse.click(...at(-43,-21));
    await open();
    const glass=page.locator('.ground-glass canvas');
    assert.deepEqual(await glass.evaluate(c=>[c.width,c.height]),[1500,1000]);
    await key('c');
    await key('ArrowRight');
    await key('Escape');
    await open();
    await key('Escape');
    await back();
    // Interrupt both directions in the same frame. No delayed disposal.
    await page.evaluate(()=>{
      for(let i=0;i<3;i++) document.dispatchEvent(new KeyboardEvent('keydown',{key:'v',bubbles:true}));
    });
    await open();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.touchscreen.tap(10,10);
    await back();
    await key('v');
    await open();
    await glass.hover();
    await page.mouse.wheel(0,-190);
    await page.waitForTimeout(200);
    await glass.tap();
    await active('[data-focus=locked]');
    await key('g');
    await key('Space');
    await active('[data-review=saved]');
    await key('p');
    await page.locator('#projector[data-phase=open] .negative').waitFor();
    const picker=page.locator('.print-tools select');
    assert.equal(await picker.inputValue(),'1');
    const grain=page.locator('.print-tools input');
    assert.ok(await grain.isChecked());
    await picker.selectOption('5');
    await page.locator('.print-tools select:enabled').waitFor();
    assert.equal(await picker.inputValue(),'5');
    assert.equal(await page.locator('.negative').evaluate(async img=>{
      await img.decode();
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0,100,60);
      const data=ctx.getImageData(0,0,100,60).data;
      let min=255,max=0;
      for(let i=0;i<data.length;i+=4) {
        if(data[i]!==data[i+1] || data[i]!==data[i+2]) return false;
        min=Math.min(min,data[i]); max=Math.max(max,data[i]);
      }
      return max-min>70;
    }),true);
    await grain.uncheck();
    await page.locator('.print-tools select:enabled').waitFor();
    await picker.selectOption('0');
    await page.locator('.print-tools select:enabled').waitFor();
    const result=await page.locator('.negative').evaluate(async img=>{
      await img.decode();
      const get=req=>new Promise((resolve,reject)=>{
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
      const db=await get(indexedDB.open('xiaoman.nest.camera'));
      const [photo]=await get(db.transaction('photos').objectStore('photos').getAll());
      db.close();
      const raw=new Uint8Array(await new Blob([photo.blob]).arrayBuffer());
      const output=new Uint8Array(await (await fetch(img.src)).arrayBuffer());
      const {red,blue,bias,f}=photo.exposure;
      const metered=Math.abs(bias)<=.57 && Math.abs(red)<=.05 && Math.abs(blue)<=.05 &&
        Math.abs(red)+Math.abs(blue)+Math.abs(bias)>0 && f===photo.view.f;
      return [metered,photo.view.zoom>1,photo.film,photo.grain,img.naturalWidth,img.naturalHeight,
        raw.length===output.length && raw.every((v,i)=>v===output[i])];
    });
    assert.deepEqual(result,[true,true,0,false,1500,1000,true]);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}
