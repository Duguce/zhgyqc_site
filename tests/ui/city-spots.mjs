import { checkMeet } from './city-meet.mjs';
import { checkWander } from './city-wander.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function checkHeader(page, header) {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({width, height: 844});
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await header.locator('[data-theme-toggle]').isVisible());
    const fits = await header.evaluate(nav => {
      const boxes = [...nav.querySelectorAll('a, h1, [data-theme-toggle]')]
        .map(el => el.getBoundingClientRect()).filter(box => box.width && box.height)
        .sort((a, b) => a.left - b.left);
      return Math.max(...boxes.map(b => b.top)) < Math.min(...boxes.map(b => b.bottom)) &&
        boxes.every((b, i) => b.left >= 0 && b.right <= innerWidth && (!i || boxes[i - 1].right <= b.left + 1));
    });
    assert.ok(fits, 'Header must fit on one line at ' + width + 'px on ' + page.url());
    const title = header.locator('h1');
    if (await title.count()) {
      const box = await title.boundingBox();
      assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1, 'Center City Spots in the viewport at ' + width);
      assert.equal(await title.evaluate(el => getComputedStyle(el).fontStyle), 'italic');
    }
  }
}

// Test the real UI and PNG encoder without API credentials or external requests.
export async function checkCitySpots(page, site) {
  await page.route('**/config/config*.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'window.AMAP_CONFIG = {key:"offline"};'
  }));
  await page.addInitScript(() => {
    class Layer {
      constructor(options) { this.options = options; }
      getContent() { return this.options.content; }
      on() {}
      setMap() {}
    }
    // Deliberately leave the rectangle between the two stops in different directions.
    const directions = detour => class {
      search(from, to, done) {
        const result = {routes: [{distance: 1500, time: 300, path: [from, detour, to]}]};
        if (window.failRoutes) return done('error', {});
        if (window.delayRoutes) window.finishRoute = () => done('complete', result);
        else done('complete', result);
      }
    };
    window.routeFits = [];
    window.AMap = {
      Map: class {
        constructor(id, options) {
          window.tileStyle = options.mapStyle;
          window.initialCenter = options.center;
        }
        on(type, listener) { if (type === 'complete') queueMicrotask(listener); }
        off() {} setCenter() {} setZoom() {}
        setBounds({corners}) {
          window.routeFits.push({corners, height: document.getElementById('city-spots-map').clientHeight});
        }
        setMapStyle(style) { window.tileStyle = style; }
      },
      Bounds: class { constructor(sw, ne) { this.corners = [sw, ne]; } },
      Geocoder: class {}, Pixel: class {}, Marker: Layer, Polyline: Layer,
      Geolocation: class {
        getCurrentPosition(done) {
          if (window.denyLocation) return done('error', {message:'Geolocation permission denied.', status:0});
          const finish = () => done('complete', {position: {lng:116.39, lat:39.92},
            formattedAddress: '私人定位地址', accuracy: 5});
          if (window.delayLocation) window.finishLocation = finish;
          else finish();
        }
      },
      Transfer: class {
        search(from, to, done) {
          if (window.limitNextTransit) {
            window.limitNextTransit = false;
            return done('error', {infocode:'10021', info:'CUQPS_HAS_EXCEEDED_THE_LIMIT'});
          }
          done('complete', {plans: [{time: 480, distance: 2100,
            segments: [{transit: {path: [from, [2.5,31.75], to]}}]}]});
        }
      },
      PlaceSearch: class {
        searchNearBy(keyword, [lng, lat], radius, done) {
          const pois = [-.006, -.003, .002, .004, .006].map((dx, i) => ({
            id: keyword + i, name: keyword + (i+1), address: '景区北门',
            location: {lng:lng+dx, lat:lat+.001}
          }));
          done('complete', {poiList:{pois}});
        }
        setCity() {}
        search(name, done) {
          const pois = [1, 2, 3].map(lng => ({name: name + lng, location: {lng, lat: 30}}));
          done('complete', {poiList: {pois}});
        }
      },
      DrivingPolicy: {LEAST_TIME: 0},
      Driving: directions([4, 29]), Walking: directions([1.5, 31]), Riding: directions([0.5, 32])
    };
  });
  await page.setViewportSize({width: 1280, height: 840});
  await page.goto(site + '/features/');
  const scope = () => page.getAttribute('meta[name="site-weather"]', 'data-scope');
  assert.equal(await scope(), 'list');
  assert.deepEqual(await page.locator('.nav-links a').allTextContents(), ['Home', 'Moments', 'Blog']);
  await checkHeader(page, page.locator('.header .nav'));
  await page.click('[data-theme-toggle]');
  const theme = await page.getAttribute('html', 'data-theme');
  await page.locator('.feature-entry[href$="/city-spots/"]').click();
  await page.waitForSelector('.map-ready');
  const header = page.locator('.app-header');
  assert.equal(await header.locator('.nav-logo, .nav-links').count(), 0);
  assert.equal(await header.getByRole('link', {name: 'Features'}).evaluate(a => a.href), site + '/features/');
  assert.equal(await header.locator('h1').innerText(), 'City Spots');
  await checkHeader(page, header);
  await page.setViewportSize({width: 1280, height: 840});
  assert.equal(await page.getAttribute('html', 'data-theme'), theme);
  const tiles = await page.evaluate(() => window.tileStyle);
  await header.locator('[data-theme-toggle]').click();
  assert.notEqual(await page.getAttribute('html', 'data-theme'), theme);
  await page.waitForFunction(initial => window.tileStyle !== initial, tiles);
  assert.ok(await page.isDisabled('#optimize-route'));
  assert.ok(await page.isDisabled('#export-route-image'));
  await page.fill('#poi-keyword', '公园');
  await page.click('#search-poi');
  for (const i of [0, 1]) await page.click('[data-result-index="' + i + '"]');
  const count = () => page.innerText('#stat-pins');
  const reload = async () => {
    await page.reload();
    await page.waitForSelector('.map-ready');
  };
  const expectFit = async corners => {
    await page.waitForFunction(expected =>
      JSON.stringify(window.routeFits.at(-1)?.corners) === JSON.stringify(expected), corners);
    return page.evaluate(() => window.routeFits.at(-1));
  };
  const changeCity = async name => {
    await page.click('#choose-city');
    await page.fill('#city-input', name);
    await page.click('#apply-city');
  };
  await changeCity('北京市');
  assert.equal(await count(), '2');
  await page.check('#route-mode input[value="riding"]');
  await reload();
  assert.equal(await count(), '2');
  assert.ok(await page.isHidden('#route-info'));
  assert.ok(await page.isChecked('#route-mode input[value="riding"]'));
  await expectFit([[1, 30], [2, 30]]);
  await page.evaluate(() => { window.failRoutes = true; });
  await page.click('#optimize-route');
  assert.match(await page.innerText('#route-info'), /未能生成/);
  assert.ok(await page.isDisabled('#export-route-image'));
  await page.evaluate(() => { window.failRoutes = false; });
  await page.click('#optimize-route');
  await page.waitForFunction(() => document.querySelector('#route-info').textContent.includes('1.5'));
  assert.ok(await page.isVisible('.city-spots-seg-btn.sel[data-mode="riding"]'));
  await expectFit([[0.5, 30], [2, 32]]);
  await page.click('[data-sid="0"][data-mode="walking"]');
  await page.waitForSelector('.city-spots-seg-btn.sel[data-mode="walking"][aria-pressed="true"]');
  assert.ok(await page.isChecked('#route-mode input[value="walking"]'));
  await expectFit([[1, 30], [2, 31]]);
  await page.check('#route-mode input[value="riding"]');
  assert.ok(await page.isVisible('.city-spots-seg-btn.sel[data-mode="riding"]'));
  await expectFit([[0.5, 30], [2, 32]]);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-route-image')]);
  assert.match(download.suggestedFilename(), /^路线清单-北京-.*\.png$/);
  const png = await readFile(await download.path());
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.readUInt32BE(16) >= 720 && png.readUInt32BE(20) > 720);

  await page.click('#clear-pins');
  assert.equal(await count(), '0');
  await page.click('#undo-clear');
  assert.equal(await count(), '2');
  assert.ok(await page.isEnabled('#export-route-image'));
  await reload();
  assert.ok(await page.isEnabled('#export-route-image'));
  await expectFit([[0.5, 30], [2, 32]]);
  await page.setViewportSize({width: 390, height: 844});
  await page.click('#sheet-handle');
  await page.check('#route-mode input[value="driving"]');
  const fit = await expectFit([[1, 29], [4, 30]]);
  assert.equal(await page.getAttribute('.city-spots-shell', 'data-sheet'), 'half');
  assert.ok(fit.height > 350, 'fit after the mobile sheet restores the map viewport');
  await page.setViewportSize({width: 667, height: 375});
  await page.waitForFunction(() => window.routeFits.at(-1)?.height === document.getElementById('city-spots-map').clientHeight);
  assert.ok(await page.isHidden('#sheet-handle'));
  assert.ok(await page.evaluate(() => window.routeFits.at(-1).height > innerHeight * .75));
  await page.setViewportSize({width: 390, height: 844});
  await page.waitForFunction(() => window.routeFits.at(-1)?.height > 350);
  await page.evaluate(() => { window.delayRoutes = true; });
  await page.click('#optimize-route');
  assert.ok(await page.isDisabled('#export-route-image'));
  await page.click('#sheet-handle');
  await page.click('[data-pin-index="0"][data-action="down"]');
  await page.evaluate(() => { window.routeFits.length = 0; window.finishRoute(); });
  assert.match(await page.locator('#pinned-places li').first().innerText(), /公园2/);
  assert.ok(await page.isHidden('#route-info'));
  assert.ok(await page.isDisabled('#export-route-image'));
  await page.click('#sheet-handle');
  assert.equal(await page.getAttribute('.city-spots-shell', 'data-sheet'), 'closed');
  assert.ok(await page.isHidden('#itinerary'));
  await page.click('#sheet-handle');
  assert.equal(await page.getAttribute('.city-spots-shell', 'data-sheet'), 'half');
  assert.equal(await page.evaluate(() => window.routeFits.length), 0, 'ignore stale routes after reordering');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await reload();
  assert.match(await page.locator('#pinned-places li').first().innerText(), /公园2/);
  assert.ok(await page.isHidden('#route-info'));
  page.once('dialog', dialog => dialog.dismiss());
  await changeCity('上海');
  assert.equal(await count(), '2');
  page.once('dialog', dialog => dialog.accept());
  await changeCity('上海');
  assert.equal(await page.innerText('#stat-city'), '上海');
  assert.equal(await count(), '0');
  assert.ok(await page.isHidden('#route-info'));

  // Start a new route in a different city. Refresh during a mode change:
  // all legs must be freshly queried before exporting or fitting the detours.
  await page.fill('#poi-keyword', '美术馆');
  await page.click('#search-poi');
  for (const i of [0, 1, 2]) await page.click('[data-result-index="' + i + '"]');
  await page.check('#route-mode input[value="driving"]');
  await page.click('#optimize-route');
  await page.waitForSelector('#export-route-image:enabled');
  await page.evaluate(() => { window.delayRoutes = true; });
  await page.click('[data-sid="0"][data-mode="walking"]');
  await reload();
  assert.equal(await page.innerText('#stat-city'), '上海');
  assert.equal(await count(), '3');
  assert.equal(await page.locator('#search-results li').count(), 0);
  assert.ok(await page.isVisible('[data-sid="0"][data-mode="walking"].sel'));
  assert.ok(await page.isVisible('[data-sid="1"][data-mode="driving"].sel'));
  const restored = await expectFit([[1, 29], [4, 31]]);
  assert.ok(restored.height > 350);
  assert.ok(await page.isEnabled('#export-route-image'));
  await page.click('[data-pin-index="0"][data-action="delete"]');
  await page.click('[data-pin-index="0"][data-action="delete"]');
  await reload();
  assert.equal(await count(), '1');
  assert.deepEqual(await page.evaluate(() => window.initialCenter), [3, 30]);
  assert.ok(await page.isDisabled('#optimize-route'));
  await page.click('#clear-pins');
  await reload();
  assert.equal(await count(), '0');
  assert.ok(await page.isHidden('#undo-notice'));

  // Optional modes do not fetch their bundles or request location on Plan startup.
  assert.ok(await page.evaluate(() => !performance.getEntriesByType('resource').some(r =>
    /city-(wander|meet|cards)\./.test(r.name))));
  await page.evaluate(() => { window.denyLocation = true; });
  await page.click('#locate');
  await page.waitForFunction(() => document.querySelector('#map-status').textContent.includes('未获定位权限'));
  assert.equal(await count(), '0');

  // A pending GPS fix must never supersede a later manual selection.
  await page.setViewportSize({width: 1280, height: 844});
  await page.fill('#poi-keyword', '公园');
  await page.click('#search-poi');
  await page.evaluate(() => { window.denyLocation = false; window.delayLocation = true; });
  await page.click('#locate');
  await page.waitForFunction(() => !!window.finishLocation);
  for (const i of [0, 2, 1]) await page.click('[data-result-index="' + i + '"]');
  await page.evaluate(() => window.finishLocation());
  await page.click('#close-results');
  const names = () => page.locator('#pinned-places .station strong').allTextContents();
  const before = await names();
  assert.deepEqual(before, ['公园1', '公园3', '公园2']);
  await page.click('#plan-sort');
  assert.deepEqual(await names(), ['公园1', '公园2', '公园3']);
  await page.click('#plan-sort');
  assert.deepEqual(await names(), before);
  await page.check('#plan-loop');
  await page.click('#plan-duration');
  await page.fill('[data-stay-index="2"]', '15');
  await page.click('#plan-duration');
  await page.check('#route-mode input[value="transit"]');
  await page.click('#optimize-route');
  await page.waitForSelector('#export-route-image:enabled');
  await page.click('[data-sid="2"][data-mode="walking"]');
  await page.waitForSelector('#export-route-image:enabled');
  assert.match(await page.innerText('#route-info'), /含停留 15分钟/);
  assert.equal(await page.locator('.leg').count(), 3);
  await reload();
  await page.waitForSelector('#export-route-image:enabled');
  assert.ok(await page.isChecked('#plan-loop'));
  assert.equal(await page.inputValue('[data-stay-index="2"]'), '15');
  assert.ok(await page.isVisible('[data-sid="2"][data-mode="walking"].sel'));
  await page.click('#from-plan-meet');
  await page.waitForSelector('#meet-find:enabled');
  assert.equal(await page.locator('[data-meet-origin]').count(), 3);
  await page.click('#meet-find');
  await page.click('.city-modes [data-workspace="plan"]');
  assert.deepEqual(await names(), before);
  assert.ok(await page.isEnabled('#export-route-image'));
  await page.click('#clear-pins');
  await reload();
  await checkMeet(page,site);
  await checkWander(page,site);
}
