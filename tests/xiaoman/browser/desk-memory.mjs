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
    await page.goto('/nest/?weather=clear&period=day');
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
    await press('#sit');
    await seated();
    await press('.task-light');
    const lit = await el('.task-light').getAttribute('aria-pressed');
    await press('.journal');
    assert.match(await el('#journal .resume').textContent(),/42%/);
    const target = el('#journal li a').nth(1);
    await target.click();
    await page.waitForURL('**/blogs/**');
    await page.goBack();
    await seated();
    assert.equal(await el('#journal[open],#papers[open]').count(),0);
    assert.equal(await el('.task-light').getAttribute('aria-pressed'),lit);
    assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('journal')),true);
    assert.match(await el('#journal .resume').textContent(),/42%/);
    await press('.camera');
    await el('.photo-wall__viewer[open]').waitFor();
    assert.equal(decodeURIComponent(new URL(page.url()).hash.slice(1)),photo);
    await page.goBack();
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
    await el('.floor #resident[data-spot=lamp] #messenger').waitFor();
    assert.equal(await el('#resident').count(),1);
    assert.deepEqual(errors,[]);
    console.log('Desk book, camera, return focus, lamp and cross-tab clearing OK');
  } finally {
    await context.close();
  }
}
