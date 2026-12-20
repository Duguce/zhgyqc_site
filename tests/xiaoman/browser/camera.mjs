import assert from 'node:assert/strict';

export async function camera(browser,baseURL) {
  const chromium = browser.browserType().name() === 'chromium';
  const page = await browser.newPage({baseURL,viewport:{width:1280,height:720},hasTouch:chromium});
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  const wait = mode => page.locator('main[data-stage='+mode+']').waitFor();
  try {
    await page.goto('/nest/?xiaoman=2d&weather=clear&period=day');
    await page.locator('main[data-controls=ready]:not([inert])').waitFor();
    assert.equal(await page.locator('#exit').count(),0);
    const pet = await page.locator('#resident').elementHandle();
    await page.evaluate(()=>{
      const main = document.querySelector('main');
      for (const options of [{deltaX:200},{ctrlKey:true},{metaKey:true}]) {
        main.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,...options}));
      }
    });
    // Dragging the window must not activate its underlying navigation link.
    const box = await page.locator('.outlook').boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.85,box.y+box.height*.7,{steps:6});
    await page.mouse.up();
    await page.waitForTimeout(250);
    assert.equal(await page.locator('main').getAttribute('data-stage'),'room');
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(()=>+document.querySelector('.room').style.getPropertyValue('--push')>.2);
    await page.mouse.wheel(0,150);
    await wait('leaving');
    await wait('room');
    await page.waitForURL(url=>!url.hash);
    await page.mouse.wheel(0,-140);
    await wait('desk');
    assert.equal(new URL(page.url()).hash,'#desk');
    assert.equal(await page.locator('.stand:focus').count(),0);
    assert.ok(await pet.evaluate(el=>el.isConnected && el.parentElement.matches('.floor')));
    await page.locator('.journal').click();
    await wait('reading');
    await page.mouse.wheel(0,300);
    await page.keyboard.press('Escape');
    await wait('desk');
    await page.mouse.click(830,90);
    await wait('room');
    await page.waitForURL(url=>!url.hash);
    if (chromium) {
      const cdp = await page.context().newCDPSession(page);
      await page.emulateMedia({reducedMotion:'reduce'});
      const swipe = async (from,to) => {
        for (const [type,y] of [['touchStart',from],['touchMove',(from+to)/2],['touchMove',to],['touchEnd']]) {
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y ? [{x:780,y}] : []});
        }
      };
      await swipe(205,50);
      await wait('desk');
      assert.equal(await page.locator('.stand:focus').count(),0);
      await swipe(50,205);
      await wait('room');
      assert.equal(await page.locator('#sit:focus').count(),0);
    }
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
}
