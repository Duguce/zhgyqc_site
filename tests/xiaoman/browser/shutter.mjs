import assert from 'node:assert/strict';

export async function shutter(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(12000);
  const el = s=>page.locator(s);
  const press = key=>page.keyboard.press(key);
  const inspect = el('#inspect');
  const stored=(name,id)=>page.evaluate(async ([name,id])=>{
    const get=req=>new Promise((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const db=await get(indexedDB.open('xiaoman.nest.camera'));
    try {
      const store=db.transaction(name).objectStore(name);
      if (!id) return await get(store.count());
      const {view,exposure,samples}=await get(store.get(id));
      return {view,exposure,samples};
    } finally { db.close(); }
  },[name,id]);
  const active = attrs=>el('#inspect[open]'+attrs).waitFor();
  async function lift() {
    await page.waitForFunction(()=>window.retreat?.tour.view==='desk'||document.documentElement.hasAttribute('data-unavailable'),null,{timeout:30000});
    assert.equal(await page.locator('main[data-stage=desk]:not([inert])').count(),1,'Desk did not finish rendering');
    await press('h');
    await el('#list button').filter({hasText:'Inspect camera'}).tap();
    await active('[data-mode=live]');
    await el('main[data-stage=shooting]').waitFor();
  }
  const local = async ()=>{
    await press('a');
    await active('[data-roll=nest][data-mode=single]');
    return inspect.getAttribute('data-photo');
  };
  try {
    await page.goto('/nest/?weather=snow&period=day&view=desk',{waitUntil:'domcontentloaded',timeout:30000});
    if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) return;
    // Simulate a v1 roll with seven negatives. A grid may migrate only
    // the six thumbnails on the visible page. New shots use the v2 store.
    await page.evaluate(async()=>{
      const request=idb=>new Promise((resolve,reject)=>{
        idb.onsuccess=()=>resolve(idb.result);
        idb.onerror=()=>reject(idb.error);
      });
      const opening=indexedDB.open('xiaoman.nest.camera',1);
      opening.onupgradeneeded=()=>opening.result.createObjectStore('photos',{keyPath:'id'});
      const db=await request(opening);
      const pixel=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve));
      const blob=await pixel.arrayBuffer();
      const tx=db.transaction('photos','readwrite');
      for(let time=1;time<=7;time++) tx.objectStore('photos').put({
        time,id:'legacy-'+time,caption:'From Nest 32',blob,thumb:blob,exposure:{iso:100}
      });
      await new Promise((resolve,reject)=>{ tx.oncomplete=resolve; tx.onabort=reject; });
      db.close();
    });
    await lift();
    const box = await el('#inspect canvas').boundingBox();
    const mm = box.width*.94/144;
    const release = [box.x+box.width/2+55*mm,box.y+box.height/2-39*mm];
    await page.mouse.move(...release);
    await page.mouse.down();
    await active('[data-focus=locked]');
    await page.waitForTimeout(300);
    await page.mouse.up();
    assert.equal(await inspect.getAttribute('data-review'),null);
    await page.keyboard.down('f');
    await active('[data-focus=locked]');
    await press('Escape');
    await page.keyboard.up('f');
    await active('[data-mode=live]:not([data-focus])');
    await page.touchscreen.tap(...release);
    await active('[data-review=saved]');
    const id = await local();
    assert.ok(id && !id.startsWith('legacy-'));
    assert.equal(await stored('thumbs'),1);
    await press('a');
    await active('[data-mode=album]');
    assert.equal(await stored('thumbs'),6);
    await press('PageUp');
    await active('[data-number="8"]');
    assert.equal(await inspect.getAttribute('data-photo'),'legacy-1');
    assert.equal(await stored('thumbs'),8);
    await press('PageDown');
    await active('[data-number="1"]');
    await press('Shift+a');
    await active('[data-roll=site][data-mode=album]');
    await press('Shift+a');
    await active('[data-roll=nest][data-mode=album]');
    await press('Enter');
    await active('[data-mode=single]');
    await press('p');
    const print = el('#projector[data-phase=open] .negative');
    await print.waitFor();
    assert.deepEqual(await print.evaluate(async img=>{
      await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    }),[1500,1000]);
    assert.equal(await el('#projector iframe').count(),0);
    const button = el('#projector .print-tools button');
    await button.click();
    assert.equal(await button.textContent(),'Confirm delete');
    await button.click();
    await el('#projector .print-tools button:text("Undo")').waitFor();
    await button.click();
    await print.waitFor();
    await el('#projector .close').click();
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    await lift();
    assert.equal(await local(),id);
    await press('Backspace');
    await active('[data-mode=live]');
    await press('PageDown');
    await page.keyboard.down('f');
    await active('[data-focus=locked]');
    await press('Space');
    await page.keyboard.up('f');
    await active('[data-review=saved]');
    assert.notEqual(await local(),id);
    await press('PageDown');
    await active('[data-number="2"]');
    assert.equal(await inspect.getAttribute('data-photo'),id);
    assert.equal(await page.evaluate(()=>localStorage.getItem('xiaoman.nest.v1.photos')),null);
    await press('Backspace');
    await active('[data-mode=live]');
    await press('Enter');
    await active('[data-focus=locked]');
    const x=box.x+box.width/2, y=box.y+box.height/2;
    await page.mouse.click(x-30*mm,y+6*mm);
    await active('[data-focus=locked]');
    await page.keyboard.down('f');
    await page.mouse.move(x-12*mm,y+10*mm);
    await page.mouse.down();
    await page.mouse.move(x-2*mm,y+10*mm,{steps:4});
    await page.mouse.up();
    await page.waitForTimeout(80);
    await press('Space');
    await page.keyboard.up('f');
    await active('[data-review=saved]');
    const manual=await local();
    const picked=await stored('photos',manual);
    assert.equal(picked.view.target,'point');
    assert.equal(picked.view.plane,0);
    assert.ok(picked.view.x<470);
    await press('Backspace');
    await active('[data-mode=live]');
    await press('Enter');
    // Select 1/2s via the engraved speed dial. A second release while
    // exposing must neither cut the exposure short nor duplicate the image.
    for (let i=0;i<2;i++) await page.mouse.click(x+14*mm,y-40*mm);
    await press('Space');
    await active('[data-review=exposing]');
    await press('Space');
    await active('[data-review=saved]');
    const slow=await local();
    const result=await stored('photos',slow);
    assert.equal(result.exposure.denominator,2);
    assert.ok(result.samples>1);
    assert.equal(await stored('photos'),11);
    await page.addInitScript(()=>{
      Object.defineProperty(window,'indexedDB',{get(){
        throw new DOMException('Storage is blocked','SecurityError');
      }});
    });
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    await lift();
    await press('Space');
    await page.waitForFunction(()=>document.querySelector('#inspect output').value.includes('Session only'));
    await press('p');
    await print.waitFor();
    assert.equal(await el('#projector .print-tools span').textContent(),'Session only');
    assert.deepEqual(errors,[]);
    console.log('Shutter, two rolls, local print, undo, reload and blocked storage OK');
  } finally { await page.close(); }
}
