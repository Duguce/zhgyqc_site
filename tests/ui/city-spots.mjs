import assert from 'node:assert/strict';

// Exercise the shipped map bundle without a network request or API credentials.
export async function checkCitySpots(page, site) {
  await page.route('**/config/config*.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'window.AMAP_CONFIG = {key:"offline"};'
  }));
  await page.addInitScript(() => {
    class Layer { on() {} setLabel() {} setMap() {} }
    class Directions {
      search(from, to, done) {
        done('complete', {routes: [{distance: 1500, time: 300, path: [from, to]}]});
      }
    }
    window.AMap = {
      Map: class {
        off() {} on() {} setBounds() {} setCenter() {} setZoom() {}
        setCity(name, done) { done(); }
      },
      Geocoder: class {}, Bounds: class {}, Pixel: class {}, Marker: Layer, Polyline: Layer,
      PlaceSearch: class {
        setCity() {}
        search(name, done) {
          const pois = [1, 2].map(lng => ({name: name + lng, location: {lng, lat: 30}}));
          done('complete', {poiList: {pois}});
        }
      },
      DrivingPolicy: {LEAST_TIME: 0}, Driving: Directions, Walking: Directions, Riding: Directions
    };
    window.html2canvas = async el => {
      window.posterText = el.textContent;
      return document.createElement('canvas');
    };
    HTMLAnchorElement.prototype.click = function () { window.posterFile = this.download; };
  });
  await page.setViewportSize({width: 1280, height: 840});
  await page.goto(site + '/features/city-spots/');
  await page.fill('#poi-keyword', '公园');
  await page.click('#search-poi');
  for (const i of [0, 1]) await page.click('[data-result-index="' + i + '"]');
  assert.equal(await page.innerText('#stat-pins'), '2');
  await page.click('#optimize-route');
  await page.waitForFunction(() => document.querySelector('#route-info').textContent.includes('1.5'));
  await page.click('[data-sid="0"][data-mode="walking"]');
  await page.waitForSelector('.city-spots-seg-btn.sel[data-mode="walking"]');
  await page.click('#export-route-image');
  await page.waitForFunction(() => !!window.posterFile);
  assert.match(await page.evaluate(() => window.posterText), /公园1.*公园2/s);
  assert.match(await page.evaluate(() => window.posterFile), /^路线清单-北京-.*\.png$/);
  await page.fill('#city-input', '上海');
  await page.click('#apply-city');
  assert.equal(await page.innerText('#stat-city'), '上海');
  assert.equal(await page.innerText('#stat-pins'), '0');
  assert.ok(await page.locator('#route-info').isHidden());
}
