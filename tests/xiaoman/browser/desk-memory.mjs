import assert from 'node:assert/strict';

// Follow real site links. Back must restore the view without replaying
// the approach or reviving the journal that originally owned focus.
export async function deskMemory(browser,baseURL) {
  const context = await browser.newContext({baseURL, reducedMotion:'reduce'});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(10000);
  const el = selector => page.locator(selector);
  const press = selector => el(selector).click();
  const seated = () => el('.seated .room.ready #desk:not([inert]) .journal').waitFor();
  try {
    await page.goto('/nest/?xiaoman=2d&weather=clear&period=day');
    await el('.room.ready').waitFor();
    assert.ok(await el('.snapshot').isHidden());
    const catalog = await el('#catalog').evaluate(e => JSON.parse(e.textContent));
    const blog = Object.keys(catalog.blogs.items)[0];
    const photo = Object.keys(catalog.photos.items)[3];
    const other = await context.newPage();
    await other.goto('/');
    await other.evaluate(({blog,photo}) => {
      localStorage.setItem('xiaoman.nest.v1.blogs',JSON.stringify({id:blog,progress:.42}));
      localStorage.setItem('xiaoman.nest.v1.photos',JSON.stringify([photo]));
    },{blog,photo});
    await el('.snapshot').waitFor();
    assert.equal(await el('.snapshot').evaluate(img=>img.src),await el('.print.first img').evaluate(img=>img.src));
    await el('.bookmark').waitFor();
    await checkPhotoRace(page,other,catalog,photo);
    await press('.folder');
    const rows = el('#papers article');
    const keys = await rows.evaluateAll(items=>items.slice(0,2).map(item=>item.dataset.paper));
    await other.evaluate(id=>localStorage.setItem('xiaoman.nest.v1.papers',JSON.stringify([id])),keys[1]);
    await rows.first().locator('button').click();
    const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('xiaoman.nest.v1.papers')));
    assert.deepEqual(saved.sort(),keys.sort(),'Keep the other tab’s saved paper');
    await page.keyboard.press('Escape');
    await press('#sit');
    await seated();
    await press('.task-light');
    const lit = await el('.task-light').getAttribute('aria-pressed');
    await press('.journal');
    assert.match(await el('#journal .resume').textContent(),/42%/);
    await other.evaluate(id=>localStorage.setItem('xiaoman.nest.v1.blogs',
      JSON.stringify({id,progress:.61})),blog);
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('xiaoman.nest.v1.blogs')).progress===.61);
    assert.match(await el('#journal .resume').textContent(),/42%/,'Do not move an open reading list');
    await page.keyboard.press('Escape');
    await el('.book[aria-label*="61%"]').waitFor({state:'attached'});
    await press('.journal');
    const target = el('#journal li a').nth(1);
    const article = await target.evaluate(link=>link.href);
    assert.match(new URL(article).pathname,/\/blogs\//);
    await target.click();
    // Verify the selected article without waiting for third-party comments.
    await page.waitForURL(article,{waitUntil:'domcontentloaded'});
    await el('h1').first().waitFor();
    await page.goBack();
    await seated();
    assert.equal(await el('#journal[open],#papers[open]').count(),0);
    assert.equal(await el('.task-light').getAttribute('aria-pressed'),lit);
    assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('journal')),true);
    assert.match(await el('#journal .resume').textContent(),/61%/);
    await press('.camera');
    await el('#inspect[open], .photo-wall__viewer[open]').waitFor();
    if (await el('#inspect[open]').count()) {
      await page.keyboard.press('p');
      const frame = el('#projector[data-phase=open] iframe:not([inert])');
      await frame.waitFor();
      assert.equal(await frame.evaluate(f=>decodeURIComponent(f.contentDocument.location.hash.slice(1))),photo);
      await press('#projector .close');
      await el('#projector').waitFor({state:'hidden'});
    } else {
      await el('.photo-wall__viewer[open]').waitFor();
      assert.equal(decodeURIComponent(new URL(page.url()).hash.slice(1)),photo);
      await page.goBack();
    }
    await seated();
    await other.evaluate(()=>localStorage.clear());
    await el('.snapshot').waitFor({state:'hidden'});
    assert.ok(await el('.bookmark').isHidden());
    assert.equal(await el('#journal .resume').getAttribute('href'),null);

    // Exercise a real animated transition after a cold history restore.
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(() => history.replaceState({...history.state,returnTo:'.mail',perch:'lamp'},''));
    await page.reload();
    await seated();
    await el('#resident[data-spot=lamp] #messenger').waitFor();
    await page.keyboard.press('Escape');
    await el('.remote:not([inert]) #sit').waitFor();
    await el('main[data-stage=room] .floor #resident[data-spot=lamp] #messenger').waitFor();
    assert.equal(await el('#resident').count(),1);
    assert.deepEqual(errors,[]);
    console.log('Desk book, camera, return focus, lamp and cross-tab clearing OK');
  } finally {
    await context.close();
  }
}

async function checkPhotoRace(page,other,catalog,photo) {
  const {items,featured} = catalog.photos;
  const [slow,latest] = Object.keys(items).filter(id=>id!==photo && !featured.includes(id));
  const url = new URL(items[slow].src,page.url()).href;
  const select = id=>other.evaluate(id=>localStorage.setItem('xiaoman.nest.v1.photos',JSON.stringify([id])),id);
  const visible = id=>page.waitForFunction(src=>{
    const picture = document.querySelector('.snapshot');
    const print = document.querySelector('.print.first img');
    return !picture.hidden && picture.naturalWidth && picture.getAttribute('src')===src && picture.src===print.src;
  },items[id].src);
  let release;
  const gate = new Promise(resolve=>{ release=resolve; });
  await page.route(url,async route=>{ await gate; await route.continue(); });
  try {
    await page.evaluate(()=>{
      window.unrelated = [];
      const observer = new MutationObserver(records=>window.unrelated.push(...records.map(r=>r.target.className)));
      for (const selector of ['.book','.letter','#papers']) {
        observer.observe(document.querySelector(selector),{subtree:true,attributes:true,childList:true});
      }
    });
    const requested = page.waitForRequest(url);
    await select(slow);
    await requested;
    await visible(photo);
    await select(latest);
    await visible(latest);
    const finished = page.waitForResponse(url);
    release();
    await (await finished).finished();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('.snapshot').getAttribute('src'),items[latest].src);
    assert.deepEqual(await page.evaluate(()=>window.unrelated),[]);
    await select(photo);
    await visible(photo);
  } finally {
    release();
    await page.unroute(url);
  }
}
