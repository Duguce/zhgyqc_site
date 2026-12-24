import assert from 'node:assert/strict';
import {rangefinder} from './rangefinder.mjs';

export async function nest(browser,baseURL) {
  const page=await browser.newPage({baseURL,reducedMotion:'reduce',viewport:{width:760,height:480}});
  const errors=[],models=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',r=>{if(r.url().endsWith('.glb'))models.push(r.url())});
  page.setDefaultTimeout(60000);
  const command=async name=>{
    await page.keyboard.press('h');
    await page.getByRole('button',{name,exact:true}).click();
  };
  try{
    await page.goto('/nest/?weather=snow&period=night&temp=-6');
    await page.waitForFunction(()=>!!window.retreat||document.documentElement.hasAttribute('data-unavailable'));
    assert.equal(await page.locator('[data-unavailable]').count(),0,'The 3D Nest suite requires WebGL 2');
    assert.equal(await page.locator('main[data-stage=room]:not([inert])').count(),1);
    assert.equal(await page.locator('#arrival,#skip,#return,#sound,#menu').count(),0);
    const loaded=models.slice();
    assert.deepEqual(loaded.map(url=>url.split('/').pop().split('.')[0]).sort(),['companion','lanterns','qy35']);
    assert.ok(await page.evaluate(()=>retreat.renderer.info.render.calls>0&&retreat.env.snow&&retreat.env.night));
    await command('Research papers');
    const first=page.locator('#papers article').first();
    await first.locator('button').click();
    await page.locator('#papers .filters button').click();
    assert.equal(await page.locator('#papers article:visible').count(),1);
    await page.keyboard.press('Escape');
    await command('Reading journal');
    assert.ok(await page.locator('#list time').count()>0);
    await page.keyboard.press('Escape');
    await command('Moments');
    assert.ok(await page.locator('#list a').count()>1);
    await page.keyboard.press('Escape');
    try {
      await rangefinder(page);
    } catch(error) {
      console.error('Camera failure',errors,await page.evaluate(()=>{
        const panel=document.querySelector('#inspect');
        return {
          stage:document.querySelector('main')?.dataset.stage, visibility:document.visibilityState,
          open:panel?.open, lift:panel?.style.getPropertyValue('--lift'), ...panel?.dataset,
          status:panel?.querySelector('output')?.value, unavailable:document.documentElement.hasAttribute('data-unavailable')
        };
      }).catch(()=>page.url()));
      throw error;
    }
    assert.deepEqual(models,loaded,'Inspection must reuse the loaded models');
    await page.keyboard.press('Escape');
    await page.locator('main[data-stage=room]').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForURL(baseURL+'/');
    assert.deepEqual(errors,[]);
    console.log('WebGL Nest, weather, papers, journal, live camera and shutter OK');
  }finally{await page.close()}
}
