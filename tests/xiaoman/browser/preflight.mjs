import assert from 'node:assert/strict';

export function withoutRoomWebGL(page) {
  return page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return this.id==='world' && type==='webgl2' ? null : get.call(this,type,...args);
    };
  });
}

export async function fallback(browser,baseURL) {
  const page=await browser.newPage({baseURL,viewport:{width:390,height:760}});
  try{
    await withoutRoomWebGL(page);
    await page.goto('/nest/cascade/?weather=snow&period=night#desk');
    await page.waitForURL('**/nest/?weather=snow&period=night#desk');
    await page.locator('.arr-links').waitFor();
    assert.deepEqual(await page.locator('.arr-links a').allTextContents(),
      ['Home','Research','Blog','Moments','Photos']);
    assert.equal(await page.locator('.arr-track:visible,.arr-actions:visible').count(),0);
    await page.locator('.arr-links a').first().click();
    await page.waitForURL(baseURL+'/');
    await page.goto('/nest/#from=home&sky=snow&temperature=-5&period=night');
    assert.equal(page.url(),baseURL+'/nest/');
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>history.state.visit),
      {from:'home',sky:'snow',temperature:'-5',period:'night'});
    assert.equal(await page.locator('html').getAttribute('data-arrival-period'),'night');
  }finally{await page.close()}
}

// Hold all three models and the painted silk. A resize while loading must not reveal a partial scene.
export async function preflight(browser,baseURL) {
  const page=await browser.newPage({baseURL,reducedMotion:'reduce'});
  try{
    const actor='**/models/xiaoman/companion.*.glb',camera='**/nest/qy35.*.glb';
    const pending=[actor,camera,'**/nest/cascade/lanterns.*.glb','**/nest/cascade/silk.*.webp'].map(pattern=>{
      const received=page.waitForRequest(pattern);
      let release;
      const gate=new Promise(resolve=>release=resolve);
      return {received,release,setup:page.route(pattern,async route=>{
        await gate;
        await route.continue();
      })};
    });
    await Promise.all(pending.map(item=>item.setup));
    await page.goto('/nest/?weather=clear&period=day#desk',{waitUntil:'domcontentloaded'});
    await Promise.all(pending.map(item=>item.received));
    await page.setViewportSize({width:840,height:510});
    for(const item of pending){
      await page.locator('#arrival .arr-track').waitFor();
      assert.equal(await page.locator('main').evaluate(m=>m.inert),true);
      const reply=page.waitForResponse((await item.received).url());
      item.release();
      await (await reply).finished();
    }
    await page.locator('main[data-stage=desk]:not([inert])').waitFor();
    assert.equal(await page.locator('#arrival').count(),0);
    // Recover twice in place. A stale reflection target can look correct
    // while leaving an INVALID_OPERATION on the new WebGL context.
    for(let i=0;i<2;i++){
      await page.evaluate(()=>{
        const gl=retreat.renderer.getContext();
        const ext=gl.getExtension('WEBGL_lose_context');
        gl.canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),300),{once:true});
        ext.loseContext();
      });
      await page.locator('main[inert]').waitFor();
      await page.locator('main[data-stage=desk]:not([inert])').waitFor();
      assert.equal(await page.locator('#arrival').count(),0);
      assert.equal(await page.evaluate(()=>retreat.renderer.getContext().getError()),0);
    }
    // A context that never returns must still expose the site links.
    await page.evaluate(()=>retreat.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await page.locator('.arr-links').waitFor();
    assert.equal(await page.locator('main').evaluate(m=>m.inert),true);
  }finally{await page.close()}
}

// Cover transient failures separately from unsupported graphics. A retry
// must replace only the missing texture, leaving all three models intact.
export async function recovery(browser,baseURL){
  const page=await browser.newPage({baseURL,reducedMotion:'reduce',viewport:{width:840,height:510}});
  const pattern='**/nest/cascade/gorge.*.webp';
  let count=0,models=0;
  page.on('request',r=>{if(r.url().endsWith('.glb'))models++});
  try{
    page.setDefaultTimeout(60000);
    await page.route(pattern,route=>++count===1?route.fulfill({status:503,body:''}):route.continue());
    await page.addInitScript(()=>{
      const original=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){
        if(this.src.startsWith('blob:'))return Promise.reject(new Error('Decode rejected'));
        return original.call(this);
      };
    });
    await page.goto('/nest/?period=night&weather=clear');
    await page.locator('main[data-stage=room]:not([inert])').waitFor();
    assert.equal(count,2);
    assert.equal(models,3);
    assert.equal(await page.locator('#arrival').count(),0);
    await page.unroute(pattern);
    count=0;
    await page.route(pattern,route=>{count++;return route.fulfill({status:503,body:''})});
    await page.reload();
    await page.locator('.arr-links').waitFor();
    assert.equal(count,2);
    assert.equal(await page.locator('.arr-track:visible,.arr-caption:visible').count(),0);
    assert.equal(await page.getByText(/classic nest/i).count(),0);
  }finally{await page.close()}
}
