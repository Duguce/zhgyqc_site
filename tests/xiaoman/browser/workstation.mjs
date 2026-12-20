import assert from 'node:assert/strict';

export async function workstation(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1440,height:850}});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  const el = s=>page.locator(s);
  const panel = el('#projector');
  const control = s=>panel.locator(s);
  const ready = () => el('#projector[data-phase=open]').waitFor();
  const path = route => page.waitForFunction(route=>
    document.querySelector('#projector iframe:not([inert])')?.contentWindow.location.pathname===route,route);
  const dismiss = async () => {
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    assert.equal(await control('iframe').count(),0);
    assert.equal(await el('main').getAttribute('data-stage'),'desk');
  };
  try {
    await page.goto('/nest/?xiaoman=2d&weather=clear&period=night&theme=dark');
    await el('.room.ready').waitFor();
    assert.equal(await control('iframe').count(),0);
    await el('.remote .computer').click();
    await ready();
    await path('/');
    const frame = panel.frameLocator('iframe:not([inert])');
    assert.equal(await frame.locator('.weather-layer').count(),0);
    await frame.getByText('Blog',{exact:true}).first().click();
    await path('/blogs/');
    await control('.back').click();
    await path('/');
    await control('.forward').click();
    await path('/blogs/');
    // A failed internal navigation leaves the previous page readable.
    await page.route('**/moments/',route=>route.fulfill({status:503,contentType:'text/html',body:'Busy'}),{times:1});
    await control('input').fill('zhgyqc.site/moments/');
    await control('input').press('Enter');
    await control('.retry').waitFor();
    await path('/blogs/');
    await control('.retry').click();
    await path('/moments/');
    const note = await el('#catalog').evaluate(node=>Object.values(JSON.parse(node.textContent).moments.items)[0]);
    // Hold the third-party comment script past the first readable frame.
    let release;
    const gate = new Promise(resolve=>{release=resolve;});
    await page.route('https://giscus.app/**',async route=>{
      await gate;
      await route.abort();
    });
    await control('input').fill(note.path);
    await control('input').press('Enter');
    try {await path(note.path);} finally {release();}
    await control('.home').click();
    await path('/');
    await page.evaluate(()=>{window.open=(...args)=>{window.opened=args;};});
    await control('input').fill('Mac mini');
    await control('input').press('Enter');
    assert.deepEqual(await page.evaluate(()=>window.opened),['https://www.google.com/search?q=Mac%20mini','_blank','noopener,noreferrer']);
    await control('.expand').click();
    assert.equal(await control('.expand').getAttribute('aria-pressed'),'true');
    await dismiss();
    await page.waitForFunction(path=>document.querySelector('.mail').pathname===path,note.path);
    await el('#desk .computer').click();
    await el('#projector[data-phase=opening]').waitFor({state:'attached'});
    await dismiss();
    await page.emulateMedia({reducedMotion:'reduce'});
    // A gallery inside the glass owns its own navigation. Changing photos
    // must leave the room's #desk return point intact.
    await el('#desk .computer').click();
    await path('/');
    const historyLength = await page.evaluate(()=>history.length);
    await control('input').fill('/photos/');
    await control('input').press('Enter');
    await path('/photos/');
    await frame.locator('.photo-wall__tile').first().click();
    const viewer = frame.locator('.photo-wall__viewer[open]');
    await viewer.waitFor();
    const hash = () => control('iframe:not([inert])').evaluate(f=>f.contentWindow.location.hash);
    const first = await hash();
    await viewer.locator('[data-step="1"]').click();
    const second = await hash();
    assert.ok(second && first && second !== first);
    assert.equal(await control('input').inputValue(),'zhgyqc.site/photos/');
    await control('input').focus();
    assert.equal(await control('input').inputValue(),'zhgyqc.site/photos/'+second);
    await control('.home').click();
    await path('/');
    await control('.back').click();
    await path('/photos/');
    await viewer.waitFor();
    assert.equal(await hash(),second);
    await viewer.locator('[data-close]').click();
    await viewer.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>history.length),historyLength);
    await control('.close').click();
    await panel.waitFor({state:'hidden'});
    await page.waitForFunction(hash=>document.querySelector('.camera').hash===hash,second);
    await el('.snapshot:not([hidden])').waitFor();
    assert.equal(await el('.snapshot').evaluate(img=>img.src),await el('.print.first img').evaluate(img=>img.src));
    for (const [width,height] of [[390,844],[320,568],[820,1024],[844,390],[1280,800]]) {
      await page.setViewportSize({width,height});
      await el('#desk .computer').click();
      await ready();
      await path('/');
      const source = await el('.mini').boundingBox();
      const spot = await control('.emitter').boundingBox();
      assert.ok(Math.abs(spot.x+spot.width/2-source.x-source.width/2)<2,'Lid X at '+width);
      assert.ok(Math.abs(spot.y+spot.height/2-source.y-.41*source.height)<2,'Lid Y at '+width);
      const close = await control('.close').boundingBox();
      assert.ok(close.x+close.width<=width && close.y>=0,'Toolbar fits at '+width);
      await control('.close').click();
      await panel.waitFor({state:'hidden'});
    }
    assert.equal(await el('#resident.beside-screen').count(),0);
    assert.equal(await el('main .room').evaluate(room=>room.style.translate),'');
    await page.goBack();
    await el('main[data-stage=room]').waitFor();
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
