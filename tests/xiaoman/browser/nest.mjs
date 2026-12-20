import assert from 'node:assert/strict';

export async function nest(page) {
  // Stub direct room visits and pages reached through keepsakes.
  const weather = route => route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
    json:{sky:'clear',day:true,wind:0,clouds:0,intensity:0,temperature:19}});
  await page.route('**/api/weather*', weather);
  const requests = [];
  const watch = req => {
    if (new URL(req.url()).pathname.startsWith('/nest/')) requests.push(req.url());
  };
  page.on('request',watch);
  await page.setViewportSize({width:1280,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  const links = [['/','wag'],['/blogs/','study'],['/moments/','inspect'],['/photos/','scan']];
  for (const [path,greeting] of links) {
    requests.length = 0;
    await page.goto(path+'?nest=classic&weather=clear&temp=27',{waitUntil:'domcontentloaded'});
    if (path === '/blogs/' || path === '/moments/') {
      const article = await page.locator('.entry-card h2 a').first().getAttribute('href');
      if (article) links.push([article,greeting]);
    }
    const before = page.url();
    assert.equal(await page.locator('#visit-nest, a[href*="/nest/"]').count(), 0,
      'No Nest links or overlay targets on ' + path);
    assert.deepEqual(requests,[], 'The room must not load on a regular site page');
    await page.evaluate(() => window.dispatchEvent(new Event('xiaoman:visit-nest')));
    await page.locator('#resident dialog[data-action="'+greeting+'"]').waitFor({state:'attached'});
    assert.equal(new URL(page.url()).pathname,'/nest/');
    await page.keyboard.press('Escape');
    await page.waitForURL(before,{waitUntil:'domcontentloaded'});
  }
  page.off('request',watch);
  await checkLibrary(page);
  await page.evaluate(() => localStorage.removeItem('xiaoman.nest.v1.blogs'));
  await page.goto('/xiaoman-studio/');
  await page.getByRole('link', {name:'Visit Nest'}).click();
  await page.waitForURL('**/nest/');
  await page.locator('.book').click();
  const actor = page.locator('#resident dialog');
  assert.equal(await actor.getAttribute('data-action'),'study');
  await page.locator('.bell').click();
  assert.equal(await actor.getAttribute('data-action'),'spread');
  await page.locator('#messenger').click();
  assert.equal(await actor.getAttribute('data-action'),'pet');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('xiaoman.memory.v1')).pats > 0));
  await page.locator('.basket').click();
  assert.equal(await actor.getAttribute('data-action'),'sleep');
  await page.locator('#resident.resting').waitFor({state:'attached'});
  await page.locator('#messenger').click();
  assert.equal(await actor.getAttribute('data-action'),'wake');
  assert.equal(await page.locator('.basket').getAttribute('aria-pressed'),'false');
  const still = await page.locator('.room').getAttribute('style');
  await page.mouse.move(75,200);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.room').getAttribute('style'),still);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.mouse.move(1100,100);
  await page.waitForFunction(()=>document.querySelector('.room').style.transform !== '');
  for (const [width,height,art] of [[1440,900,'study'],[2560,1080,'study'],[820,1024,'square'],[768,1024,'loft'],[844,390,'study'],[390,844,'loft'],[320,568,'loft']]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(art=>{
      const image = document.querySelector('.study');
      return image.complete && image.naturalWidth && image.currentSrc.includes('/'+art+'.');
    },art);
    for (const selector of ['#messenger','.book','.letter','.print.first','.print.second','.lamp','.bell','.folder','.basket','.outlook']) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box.x+box.width/2 > 0 && box.x+box.width/2 < width &&
        box.y+box.height/2 > 0 && box.y+box.height/2 < height, selector+' cropped at '+width);
    }
  }
  try { await checkKeepsakes(page); }
  finally { await page.unroute('**/api/weather*', weather); }
  await checkEnvironment(page);
  console.log('Nest entry, return, gestures, motion preferences and responsive artwork OK');
}

async function checkLibrary(page) {
  await page.goto('/?weather=clear');
  await page.locator('#xm > button').press('Enter');
  await page.locator('#messenger').press('Enter');
  await page.locator('#wheel:not([inert]) [data-pick=Nest]').click();
  await page.waitForURL('**/nest/?weather=clear');
  const folder = page.locator('.folder');
  const dialog = page.locator('#papers');
  await folder.click();
  const first = dialog.locator('article').first();
  const mark = first.locator('button');
  const filter = dialog.locator('.filters button');
  await mark.click();
  assert.equal(await mark.getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(new URL(page.url()).pathname,'/nest/');
  await page.reload();
  await page.locator('.folder.filled').click();
  await filter.click();
  assert.equal(await dialog.locator('article:visible').count(),1);
  const hash = await first.locator('h3 a').evaluate(link => link.hash);
  await first.locator('h3 a').click();
  await page.waitForURL('**/'+hash,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(hash => {
    const y = document.querySelector(hash).getBoundingClientRect().top;
    return y >= 0 && y < innerHeight;
  },hash);
  await page.keyboard.press('Alt+Shift+n');
  await folder.click();
  await first.locator('em').waitFor();
  await filter.click();
  await mark.click();
  await dialog.locator('p').waitFor();
  await dialog.locator('form button').click();
  assert.equal(await page.locator('.folder.filled').count(),0);
  console.log('Nest wheel, saved papers, return anchors and last opened paper OK');
}

async function checkKeepsakes(page) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:1280,height:800});
  const visit = async () => {
    await page.keyboard.press('Alt+Shift+n');
    await page.waitForURL('**/nest/');
    await page.locator('#messenger').waitFor();
  };
  const blog = '/blogs/2024-10-22-modify-git-commit-messages/';
  await page.goto(blog,{waitUntil:'domcontentloaded'});
  const y = await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({top:560,behavior:'instant'});
    return scrollY;
  });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('xiaoman.nest.v1.blogs'))?.progress > 0);
  await visit();
  await page.keyboard.press('Escape');
  await page.waitForURL('**'+blog,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(y => Math.abs(scrollY-y) < 4, y);
  await visit();
  await page.locator('.bookmark').waitFor();
  await page.locator('.book').click();
  await page.waitForURL('**'+blog,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(y => Math.abs(scrollY-y) < 4, y);
  await page.mouse.wheel(0,12000);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('xiaoman.nest.v1.blogs')).progress === 1);
  await visit();
  await page.locator('.cover').waitFor();
  await page.locator('.book').click();
  await page.waitForURL('**'+blog,{waitUntil:'domcontentloaded'});
  assert.equal(await page.evaluate(()=>scrollY),0);

  await page.goto('/moments/');
  const note = await page.locator('.entry-card h2 a').first().getAttribute('href');
  await page.goto(note,{waitUntil:"domcontentloaded"});
  await visit();
  assert.match(await page.locator('.letter time').textContent(), /^\d{4}\.\d{2}\.\d{2}$/);
  await page.locator('.letter').click();
  await page.waitForURL(note,{waitUntil:"domcontentloaded"});

  await page.goto('/photos/');
  await page.locator('.photo-wall__tile').nth(3).click();
  const first = new URL(page.url()).hash;
  await page.keyboard.press('ArrowRight');
  const second = new URL(page.url()).hash;
  assert.ok(first && second && first !== second);
  await visit();
  await page.locator('.print.second.mounted').waitFor();
  assert.deepEqual(await page.locator('.print').evaluateAll(frames=>frames.map(f=>f.hash)), [second, first]);
  await page.locator('.print.second').click();
  await page.locator('.photo-wall__viewer[open]').waitFor();
  assert.equal(new URL(page.url()).hash,first);
  await page.goBack();
  await page.locator('.print.first.mounted').waitFor();
  assert.equal(await page.locator('.print.first').evaluate(el=>el.hash),first);
  console.log('Nest bookmarks, completion, dated letters and gallery deep links OK');
}

async function checkEnvironment(page) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/xiaoman-studio/');
  await page.selectOption('#theme','dark');
  await page.selectOption('#period','morning');
  await page.selectOption('#sky','snow');
  await page.selectOption('#season','winter');
  await page.locator('#temp').fill('-12');
  await page.locator('#nest-preview').click();
  const pane = page.locator('.vista canvas');
  await page.waitForFunction(()=>document.querySelector('.snowcap')?.naturalWidth);
  assert.equal(await page.getAttribute('html','data-theme'),'dark');
  assert.equal(await page.getAttribute('html','data-period'),'day');
  const frozen = await pane.evaluate(el=>el.toDataURL());
  await page.waitForTimeout(120);
  assert.equal(await pane.evaluate(el=>el.toDataURL()),frozen);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(image=>document.querySelector('.vista canvas').toDataURL() !== image,frozen);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/nest/?weather=clear&period=night&phase=.5&theme=light');
  await page.locator('.room.ready').waitFor();
  assert.ok(await pane.isHidden());
  assert.equal(await page.locator('.snowcap').getAttribute('src'),null);
  const lamp = page.locator('.lamp');
  assert.equal(await lamp.getAttribute('aria-pressed'),'true');
  await lamp.click();
  assert.equal(await lamp.getAttribute('aria-pressed'),'false');
  await lamp.press('Enter');
  assert.equal(await lamp.getAttribute('aria-pressed'),'true');
  assert.equal(await page.getAttribute('html','data-theme'),'light');

  // One valid observation, shared with the page we just left.
  let requests = 0;
  const forecast = route => {
    requests++;
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
      json:{sky:'rain',temperature:12,wind:-.4,day:true,clouds:.95,intensity:.8,
        issued:Math.floor(Date.now()/1000),utcOffset:28800}});
  };
  await page.evaluate(()=>sessionStorage.removeItem('site-weather'));
  await page.route('**/api/weather*',forecast);
  try {
    await page.goto('/moments/');
    await page.waitForFunction(()=>sessionStorage.getItem('site-weather'));
    await page.keyboard.press('Alt+Shift+n');
    await page.waitForURL('**/nest/');
    await pane.waitFor();
    assert.equal(await page.getAttribute('html','data-sky'),'rain');
    assert.equal(await page.getAttribute('html','data-wind'),'west');
    assert.equal(requests,1);
  } finally {
    await page.unroute('**/api/weather*',forecast);
    await page.evaluate(()=>sessionStorage.removeItem('site-weather'));
  }
  console.log('Nest Studio presets, still/animated snow, lamp and shared weather cache OK');
}
