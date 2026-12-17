import assert from 'node:assert/strict';

export async function nest(page) {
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
    await page.goto(path+'?weather=clear&temp=27');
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
    await page.waitForURL(before);
  }
  page.off('request',watch);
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
  const still = await page.locator('.room').getAttribute('style');
  await page.mouse.move(75,200);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.room').getAttribute('style'),still);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.mouse.move(1100,100);
  await page.waitForFunction(()=>document.querySelector('.room').style.transform !== '');
  for (const [width,height,art] of [[1440,900,'study'],[2560,1080,'study'],[820,1024,'square'],[768,1024,'loft'],[390,844,'loft'],[320,568,'loft']]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(art=>{
      const image = document.querySelector('.study');
      return image.complete && image.naturalWidth && image.currentSrc.includes('/'+art+'.');
    },art);
    for (const selector of ['#messenger','.book','.bell','#exit']) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box.x+box.width/2 > 0 && box.x+box.width/2 < width &&
        box.y+box.height/2 > 0 && box.y+box.height/2 < height, selector+' cropped at '+width);
    }
  }
  console.log('Nest entry, return, gestures, motion preferences and responsive artwork OK');
}
