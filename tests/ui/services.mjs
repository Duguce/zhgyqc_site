import assert from 'node:assert/strict';

// No external traffic. Simulate the Giscus client and its cross-origin frame
// separately so an iframe load without a usable discussion is covered too.
export async function checkServices(browser, site, localResponse) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 720 }, colorScheme: 'light', reducedMotion: 'reduce'
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  try {
    await page.route('**/*', localResponse);
    await page.clock.install();
    let clients = 0, frames = 0, trackers = 0;
    await page.route('https://gc.zgo.at/count.js', route => {
      trackers++;
      return route.abort();
    });
    await page.route('https://giscus.app/client.js', route => {
      if (++clients === 1) return route.abort();
      return route.fulfill({
        contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
        body: `const el = document.createElement("iframe");
          el.className = "giscus-frame";
          el.src = "https://giscus.app/mock";
          document.querySelector(".giscus").replaceChildren(el);`
      });
    });
    await page.route('https://giscus.app/mock', route => route.fulfill({
      contentType: 'text/html',
      body: ++frames === 1 ? '<body>Unavailable</body>' : `<body><script>
        onmessage = e => document.body.dataset.theme = e.data.giscus.setConfig.theme;
        parent.postMessage({giscus: {resizeHeight: 200}}, "${site}");
      </script>`
    }));
    await page.goto(site + '/blogs/2023-03-18-steps-to-run-a-django-blog-project-in-aliyun/');
    const summary = page.locator('.scholar-comments summary');
    const retry = page.locator('.scholar-comments button');
    const frame = page.frameLocator('iframe.giscus-frame');
    assert.equal(clients, 0);
    assert.equal(trackers, await page.locator('script[data-analytics-site]').count());
    await summary.press('Enter');
    await retry.waitFor();
    assert.equal(await retry.textContent(), '重试');
    const direct = page.locator('[data-error-message] a');
    await direct.waitFor();
    const discussion = new URL(await direct.getAttribute('href'));
    assert.equal(discussion.origin, 'https://github.com');
    assert.ok(discussion.pathname.startsWith('/Duguce/zhgyqc_site/discussions'));
    if (!/\/discussions\/\d+$/.test(discussion.pathname)) {
      assert.ok(discussion.searchParams.get('discussions_q')?.includes('blogs/2023-03-18-steps-to-run-a-django-blog-project-in-aliyun/'));
    }
    assert.ok(await retry.evaluate(el => el.closest('details').scrollWidth <= el.closest('details').clientWidth));
    await retry.click();
    await frame.getByText('Unavailable').waitFor();
    // The toggle event runs after details.open changes. Advance the clock
    // only after the listener has paused/resumed the timeout.
    const toggle = () => summary.evaluate(el => new Promise(resolve => {
      el.parentElement.addEventListener('toggle', () => resolve(), { once: true });
      el.click();
    }));
    await toggle();
    await page.clock.fastForward(13000);
    await toggle();
    await page.locator('.scholar-comments [data-loading-message]').waitFor();
    await page.clock.fastForward(13000);
    await retry.click();
    await frame.locator('body[data-theme="light"]').waitFor({ state: 'attached' });
    await page.locator('[data-theme-toggle]').click();
    await frame.locator('body[data-theme="dark"]').waitFor({ state: 'attached' });
    await summary.click();
    await summary.click();
    await page.locator('iframe.giscus-frame').waitFor();
    assert.equal(clients, 2);
    assert.equal(frames, 2);
    assert.equal(await page.locator('script[data-mapping="pathname"][data-lang="zh-CN"]').count(), 1);
    assert.ok(await retry.isHidden());
    assert.ok(await direct.isHidden());

    // A return link opens comments directly. Counting must still honor opt-out.
    const previous = trackers;
    await page.evaluate(() => localStorage.setItem('site-analytics-opt-out', 'true'));
    await page.goto(site + '/moments/2026-06-01-capturing-the-moon/#giscus-comments');
    await page.locator('.scholar-comments[open] iframe.giscus-frame').waitFor();
    assert.ok(await summary.evaluate(el => el.getBoundingClientRect().top < innerHeight));
    assert.equal(await page.locator('script[data-lang="en"]').count(), 1);
    assert.equal(trackers, previous);

    await page.route('**/stats/data.json', route => route.fulfill({ json: { version: 1, state: 'not_configured' } }));
    await page.route('**/stats/data.json', route => route.abort(), { times: 1 });
    await page.goto(site + '/stats/');
    await page.locator('#stats-retry').click();
    await page.locator('#site-statistics[data-state="pending"]').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
