// Run against a local Hugo server with params.companion.enabled set to true.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { workstation } from '../tests/xiaoman/browser/workstation.mjs';
import { viewfinder } from '../tests/xiaoman/browser/viewfinder.mjs';
import { photography } from '../tests/xiaoman/browser/photography.mjs';
import { shutter } from '../tests/xiaoman/browser/shutter.mjs';
import { rangefinder } from '../tests/xiaoman/browser/rangefinder.mjs';
import { camera } from '../tests/xiaoman/browser/camera.mjs';
import { scene } from '../tests/xiaoman/browser/scene.mjs';
import { journey, avoidance } from '../tests/xiaoman/browser/layout.mjs';
import { drag, touchCompanion, gestures } from '../tests/xiaoman/browser/input.mjs';
import { motion, actions, personality } from '../tests/xiaoman/browser/actions.mjs';
import { calendar, sleepCycle, environment } from '../tests/xiaoman/browser/lifecycle.mjs';
import { pageReactions, recovery, optionalSiteElements } from '../tests/xiaoman/browser/page.mjs';

const playwright = createRequire(import.meta.url)('playwright');
const browser = await playwright[process.env.UI_BROWSER || 'chromium'].launch({ channel: process.env.UI_CHANNEL });
const baseURL = 'http://127.0.0.1:' + (process.env.XIAOMAN_PORT || 1313);
const errors = [];

async function openPage(options) {
  const page = await browser.newPage({ baseURL, ...options });
  page.on('pageerror', err => errors.push(err.message));
  return page;
}

async function check() {
  await optionalSiteElements(openPage);
  await camera(browser,baseURL);
  await rangefinder(browser,baseURL);
  await shutter(browser,baseURL);
  await photography(browser,baseURL);
  await viewfinder(browser,baseURL);
  await scene(browser,baseURL);
  await workstation(browser,baseURL);
  if (browser.browserType().name() !== 'chromium') {
    await journey(openPage, 1280, 'clear', 'day');
    await motion(openPage);
    await drag(openPage, false);
    await recovery(openPage);
    assert.deepEqual(errors, []);
    console.log(browser.browserType().name(), 'companion smoke checks OK');
    return;
  }
  for (const [width, sky, period] of [
    [320, 'clear', 'day'], [390, 'snow', 'night'], [768, 'fog', 'day'], [1024, 'rain', 'night'],
    [1160, 'clouds', 'day'], [1280, 'overcast', 'night'], [1360, 'clear', 'day'], [1920, 'snow', 'night']
  ]) await journey(openPage, width, sky, period);
  await motion(openPage);
  await actions(openPage);
  await personality(openPage);
  await calendar(openPage);
  await gestures(openPage);
  await environment(openPage);
  await avoidance(openPage);
  await sleepCycle(openPage);
  await drag(openPage, false);
  if (browser.browserType().name() === 'chromium') {
    await drag(openPage, true);
    await touchCompanion(openPage);
  }
  await pageReactions(openPage);
  await recovery(openPage);
  assert.deepEqual(errors, []);
}

try {
  await check();
} finally {
  await browser.close();
}
