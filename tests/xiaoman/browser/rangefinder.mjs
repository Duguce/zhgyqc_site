import assert from 'node:assert/strict';

export async function rangefinder(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1200,height:760}});
  const errors = [], loads = [], captures = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{ if (/\/nest\/capture\./.test(r.url())) captures.push(r.url()); });
  page.on('request',r=>{ if (/\/nest\/(inspect|three|qy35|controls)\./.test(r.url())) loads.push(r.url()); });
  const el = s=>page.locator(s);
  const open = async () => {
    await el('.camera').click();
    await page.waitForFunction(()=>{
      const dialog = document.querySelector('#inspect');
      return dialog.open && dialog.style.getPropertyValue('--lift') === '1';
    });
  };
  try {
    await page.goto('/nest/?xiaoman=2d&weather=clear&period=day');
    await el('main[data-controls=ready]:not([inert]) .room.ready').waitFor();
    const supported = await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    if (supported) {
      assert.equal(await el('.lens.rendered canvas').count(),1,'Camera must be painted before the first approach');
      assert.equal(await el('.camera').getAttribute('aria-haspopup'),'dialog');
    }
    await el('#sit').click();
    await el('.seated #desk:not([inert]) .camera').waitFor();
    if (supported) {
      await el('.lens.rendered canvas').waitFor();
      const lens = () => el('.lens canvas').evaluate(c=>c.toDataURL());
      const original = await lens();
      await el('.task-light').click();
      await page.waitForFunction(before=>document.querySelector('.lens canvas').toDataURL() !== before,original);
      const shared=await el('#resident').evaluate(el=>!!el.shadowRoot.companionEngine);
      const expected=shared?3:4;
      assert.equal(loads.length,expected);
      assert.equal(loads.some(url=>url.includes('/nest/three.')), !shared);
      assert.deepEqual(captures,[],'Shooting code waits for pickup');
      assert.equal(await el('#inspect button,#inspect a,.roll,.playback').count(),0);
      const display = el('#inspect canvas');
      const mode = value=>el('#inspect[data-mode="'+value+'"]').waitFor();
      const number = n=>el('#inspect[data-number="'+n+'"]').waitFor();
      const selected = () => el('#inspect').getAttribute('data-photo');
      const projected = el('#projector[data-phase=open] iframe:not([inert])');
      const closeProjection = async () => {
        await el('#projector .close').click();
        await el('#projector').waitFor({state:'hidden'});
        assert.ok(await el('.camera').evaluate(link=>link===document.activeElement));
        assert.equal(new URL(page.url()).hash,'#desk');
      };
      // Coordinates in millimetres on the back plate, viewed from -Z.
      const aim = async (x,y) => {
        const box = await display.boundingBox();
        const mm = box.width*.94/144;
        return [box.x+box.width/2+x*mm,box.y+box.height/2+(y*Math.cos(.24)+20*Math.sin(.24))*mm];
      };
      const tap = async (x,y)=>page.mouse.click(...await aim(x,y));
      await el('.camera').click();
      await el('#inspect[open]').waitFor();
      await page.keyboard.press('Escape');
      await el('#inspect').waitFor({state:'hidden'});
      await open();
      assert.ok(await el('.lens').isHidden());
      await mode('live');
      await page.keyboard.press('a');
      await mode('single');
      await number(1);
      const back = await display.screenshot();
      await page.mouse.move(...await aim(-12,9));
      await page.mouse.down();
      await page.mouse.move(...await aim(45,12),{steps:8});
      await page.mouse.up();
      // The raycaster sees the last rendered pose. Let pending pointer
      // events and their draw finish before taking the comparison frame.
      const painted = () => page.evaluate(()=>new Promise(resolve=>{
        requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)));
      }));
      await painted();
      const side = await display.screenshot();
      assert.ok(!back.equals(side),'Drag rotates without activating the LCD');
      // mouse.wheel can return before the zoom handler runs on slow GPUs.
      await display.evaluate(canvas=>{
        canvas.addEventListener('wheel',()=>canvas.dataset.zoomHandled='true',{once:true});
      });
      await page.mouse.wheel(0,150);
      await el('#inspect canvas[data-zoom-handled]').waitFor();
      await painted();
      assert.ok(!side.equals(await display.screenshot()),'Wheel zooms the object');
      await page.keyboard.press('Home');
      await painted();
      await page.keyboard.press('a');
      await mode('album');
      await page.keyboard.press('PageUp');
      const total = await el('#catalog').evaluate(el=>Object.keys(JSON.parse(el.textContent).photos.items).length);
      await number(total);
      await page.keyboard.press('PageDown');
      await number(1);
      await tap(47,26);
      await mode('info');
      await tap(33,26);
      await mode('album');
      await tap(40,9);
      await mode('single');
      await page.keyboard.press('PageDown');
      await number(2);
      const chosen = await selected();
      assert.notEqual(chosen,decodeURIComponent(new URL(await el('.camera').evaluate(a=>a.href)).hash.slice(1)));
      await tap(47,-8);
      await page.keyboard.press('Escape');
      await el('#inspect').waitFor({state:'hidden'});
      assert.equal(await el('#projector[open]').count(),0);
      assert.equal(await page.evaluate(()=>localStorage.getItem('xiaoman.nest.v1.photos')),null);
      await page.setViewportSize({width:390,height:844});
      await page.emulateMedia({reducedMotion:'reduce'});
      await open();
      await mode('live');
      await page.keyboard.press('a');
      await number(1);
      await page.mouse.move(...await aim(40,1));
      await page.mouse.down();
      await page.mouse.move(...await aim(47,5),{steps:5});
      await page.mouse.up();
      await number(2);
      await tap(34,9);
      await number(1);
      // Even from the browser cache, an image may not be decoded when
      // tapped. Delay this page of thumbnails until after the selection.
      await page.evaluate(()=>{
        const decode = Image.prototype.decode;
        const gate = new Promise(resolve=>{ window.releaseFrames = ()=>{
          Image.prototype.decode = decode;
          resolve();
        }; });
        Image.prototype.decode = async function() {
          await gate;
          return decode.call(this);
        };
      });
      await tap(33,-8);
      await mode('album');
      await tap(-12,2);
      await number(1);
      await page.evaluate(()=>window.releaseFrames());
      await mode('single');
      await number(2);
      assert.equal(await selected(),chosen);
      await tap(-12,9);
      await projected.waitFor();
      assert.equal(await projected.evaluate(f=>decodeURIComponent(f.contentDocument.location.hash.slice(1))),chosen);
      assert.equal(await el('#inspect[open]').count(),0);
      await closeProjection();
      await page.waitForFunction(id=>decodeURIComponent(document.querySelector('.camera').hash.slice(1))===id,chosen);
      await open();
      await mode('live');
      await page.keyboard.press('a');
      await mode('single');
      assert.equal(await selected(),chosen);
      await page.keyboard.press('i');
      await mode('info');
      await tap(40,9);
      await projected.waitFor();
      assert.match(await projected.evaluate(f=>f.contentDocument.location.pathname),/^\/moments\/.+/);
      await closeProjection();
      await open();
      await tap(0,-22);
      assert.ok(await el('#inspect').isVisible(),'A tap on the model keeps it in hand');
      await page.mouse.click(25,245);
      await el('#inspect').waitFor({state:'hidden'});
      await open();
      assert.equal(loads.length,expected,'Reopening reuses the rig');
      assert.equal(captures.length,1,'Reopening reuses capture code');
      await display.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
      await el('#inspect').waitFor({state:'hidden'});
    }
    await el('.lens img').waitFor();
    assert.equal(await el('.camera').getAttribute('aria-haspopup'),null);
    assert.equal(await el('.camera').evaluate(a=>a.href),await el('.desk-camera').evaluate(a=>a.href));
    await page.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type,...args) {
        if (type === 'webgl2' && this.closest('#inspect')) {
          window.probed = true;
          return null;
        }
        return get.call(this,type,...args);
      };
    });
    loads.length = 0;
    await page.reload();
    await el('.seated #desk:not([inert]) .camera').waitFor();
    await page.waitForFunction(()=>window.probed);
    assert.equal(loads.length,1,'Unavailable GPU skips engine and model');
    await el('.camera').click();
    await page.waitForURL('**/photos/**');
    assert.deepEqual(errors,[]);
    console.log('Rangefinder',supported ? 'rotation, zoom, recovery and fallback' : 'non-WebGL fallback','OK');
  } finally {
    await page.close();
  }
}
