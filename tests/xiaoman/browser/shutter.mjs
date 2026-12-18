import assert from 'node:assert/strict';

export async function shutter(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(12000);
  const el = s=>page.locator(s);
  const press = key=>page.keyboard.press(key);
  const inspect = el('#inspect');
  const active = attrs=>el('#inspect[open]'+attrs).waitFor();
  async function lift() {
    await el('.lens.rendered').waitFor();
    await el('.camera').tap();
    await active('[data-mode=live]');
    await el('main[data-stage=shooting]').waitFor();
  }
  const local = async ()=>{
    await press('a');
    await active('[data-roll=nest][data-mode=single]');
    return inspect.getAttribute('data-photo');
  };
  try {
    await page.goto('/nest/?weather=snow&period=day#desk');
    if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) return;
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
    assert.ok(id);
    await press('a');
    await active('[data-mode=album]');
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
    await page.reload();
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
    await page.addInitScript(()=>{
      Object.defineProperty(window,'indexedDB',{get(){
        throw new DOMException('Storage is blocked','SecurityError');
      }});
    });
    await page.reload();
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
