// Load the dev widget on distinct documents in the same tab. No chat or API writes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('../../ultimo-bots-portal/node_modules/playwright');

const origin = 'https://srv1765521.hstgr.cloud';
const start = Date.UTC(2026, 11, 14, 12);
const badgeKey = 'saicf-welcome-badge-demo';

test('welcome count across page visits', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function visit(t, { touch = false, config = {}, blocked = false } = {}) {
    const page = await browser.newPage({
      viewport: { width: touch ? 390 : 1280, height: 800 }, hasTouch: touch, isMobile: touch,
    });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    t.after(() => assert.deepEqual(errors, []));
    if (blocked) await page.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } });
    });
    await page.routeWebSocket(/.*/, () => {});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
      if (url.pathname.startsWith('/badge-test/')) return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><meta name="viewport" content="width=device-width">
          <div id="chat-widget-container" data-user-id="${url.searchParams.get('bot')}"></div>
          <script src="/widget/bundle.js"></script>`,
      });
      if (url.pathname.startsWith('/api/widget_configuration/')) return route.fulfill({
        json: { teaser_input: true, pop_up_messages: true, pop_up_delay_seconds: 5,
          welcome_message: ['Hello'], ...config },
      });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    const launcher = page.locator('.saicf-chat-widget-icon');
    const badge = page.locator('.saicf-unread-badge');
    const state = () => page.evaluate(k => sessionStorage.getItem(k), badgeKey);
    async function go(path, elapsed, bot = 'demo') {
      // Advance the visit clock independently of network latency between documents.
      await page.clock.setFixedTime(start + elapsed);
      await page.goto(origin + '/badge-test/' + path + '?bot=' + bot);
      await launcher.waitFor();
    }
    await go('first', 0);
    return { page, launcher, badge, state, go };
  }

  for (const touch of [false, true]) {
    await t.test((touch ? 'touch' : 'desktop') + ' · remaining delay, silent restore, read once', async t => {
      const { page, launcher, badge, state, go } = await visit(t, { touch });
      assert.equal(await state(), String(start + 5000));
      assert.equal(await badge.isVisible(), false);
      await go('second', 3000);
      assert.equal(await state(), String(start + 5000));
      assert.equal(await badge.isVisible(), false);
      await badge.waitFor({ timeout: 3500 });
      assert.equal(await badge.getAttribute('aria-label'), '1');
      assert.equal(await state(), 'shown');
      await go('third', 6000);
      for (const reload of [false, true]) {
        if (reload) { await page.reload(); await launcher.waitFor(); }
        assert.ok(await badge.isVisible());
        assert.equal(await badge.evaluate(el => el.classList.contains('pop')), false);
        assert.equal(await badge.getAttribute('aria-label'), '1');
      }
      await launcher.click();
      await page.locator('.saicf-chat-window.show').waitFor();
      assert.equal(await state(), null);
      await go('fourth', 12000);
      assert.equal(await badge.isVisible(), false);
      assert.equal(await state(), null);
      await go('another', 13000, 'other');
      assert.equal(await badge.isVisible(), false);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('saicf-welcome-badge-other')), String(start + 18000));
    });
  }

  await t.test('navigation crosses the deadline and Back restores the current read state', async t => {
    const { page, badge, go, state } = await visit(t, { config: { welcome_message: ['A', '', 'B'] } });
    await go('late', 6500);
    assert.equal(await state(), 'shown');
    assert.equal(await badge.getAttribute('aria-label'), '2');
    // Simulate a page restored from the back/forward cache after opening the chat elsewhere.
    await page.evaluate(() => {
      sessionStorage.setItem('saicf-popup-seen-demo', '1');
      sessionStorage.removeItem('saicf-welcome-badge-demo');
      sessionStorage.setItem('saicf-unread-demo', '1');
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    assert.ok(await badge.isVisible());
    assert.equal(await badge.getAttribute('aria-label'), '1');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('saicf-unread-demo')), '1');
  });

  await t.test('opening before the deadline cancels it and a fresh tab starts over', async t => {
    const { page, launcher, state, go, badge } = await visit(t);
    await launcher.click();
    await page.locator('.saicf-chat-window.show').waitFor();
    await go('later', 10000);
    assert.equal(await state(), null);
    assert.equal(await badge.isVisible(), false);
    const fresh = await visit(t);
    assert.equal(await fresh.state(), String(start + 5000));
    assert.equal(await fresh.badge.isVisible(), false);
  });

  await t.test('blocked storage keeps the page usable', async t => {
    const { badge } = await visit(t, { blocked: true, config: { pop_up_delay_seconds: 0 } });
    await badge.waitFor();
    assert.equal(await badge.getAttribute('aria-label'), '1');
  });

  await t.test('card mode and disabled greetings never start a badge countdown', async t => {
    const config = { teaser_input: false, pop_up_delay_seconds: 0 };
    const { page, badge, state, go } = await visit(t, { config });
    await page.locator('.saicf-pop-up-message.show').first().waitFor();
    assert.equal(await badge.isVisible(), false);
    assert.equal(await state(), null);
    config.teaser_input = true;
    config.pop_up_messages = false;
    await go('off', 100);
    assert.equal(await state(), null);
    config.pop_up_messages = true;
    config.welcome_message = [' '];
    await go('empty', 200);
    assert.equal(await badge.isVisible(), false);
    assert.equal(await state(), null);
  });
});
