// Run after syncing the widget to the dev box. Uses the portal's Playwright install.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('../../ultimo-bots-portal/node_modules/playwright');

const origin = 'https://srv1765521.hstgr.cloud';
const cachePath = '/wp-content/cache/min/1/ultimo-bots-widget/dist/bundle.js?ver=123';

test('the release loader pins the published core and the portal can still find its filename', () => {
  const dist = path.join(__dirname, '../dist');
  const code = readFileSync(path.join(dist, 'bundle.js'), 'utf8');
  const core = code.length < 20000 && code.match(/core\/widget\.[0-9a-f]+\.js/);
  assert.ok(core && existsSync(path.join(dist, core[0])));
  assert.ok(code.includes('https://robert-kloepsch.github.io/ultimo-bots-widget/dist/' + core[0]));
});

test('a cached loader and a lazy-rendered host still produce one clickable widget', async (t) => {
  const id = process.env.WIDGET_TEST_BOT_ID;
  assert.match(id || '', /^[a-zA-Z0-9_-]+$/, 'Set WIDGET_TEST_BOT_ID to a dev box agent');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const width of [1280, 390]) {
    await t.test(`viewport ${width}`, async (t) => {
      const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: width < 500 });
      t.after(() => page.close());
      const cores = [];
      let configs = 0;
      // Only bundle.js is copied by the optimizer. The original core and API stay on the box.
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
        if (url.pathname === '/widget/cache-test') return route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><style>[data-wpr-lazyrender]{content-visibility:auto}</style>
            <div data-wpr-lazyrender="1" id="chat-widget-container" data-user-id="${id}"></div>
            <script defer src="${cachePath}"></script><script defer src="/widget/bundle.js"></script>`,
        });
        if (url.pathname + url.search === cachePath) return route.continue({ url: origin + '/widget/bundle.js' });
        if (url.pathname.includes('/core/widget.')) cores.push(url.pathname);
        if (url.pathname === '/api/widget_configuration/' + id) configs++;
        return route.continue();
      });
      await page.goto(origin + '/widget/cache-test');
      const icon = page.locator('.saicf-chat-widget-icon');
      await icon.click({ timeout: 12000 });
      await page.locator('.saicf-chat-window:not(.hidden)').waitFor({ state: 'visible' });
      assert.equal(cores.length, 1);
      assert.match(cores[0], /^\/widget\/core\/widget\.[0-9a-f]+\.js$/);
      assert.equal(configs, 1);
    });
  }
});
