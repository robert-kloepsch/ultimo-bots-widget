// Run after syncing the widget to the dev box. No changes to the dev agent's settings.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('../../ultimo-bots-portal/node_modules/playwright');

const origin = 'https://srv1765521.hstgr.cloud';

test('the message field beside the launcher', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function openPage(t, { touch = false, config = {} } = {}) {
    const page = await browser.newPage({ viewport: { width: touch ? 390 : 1280, height: 800 }, hasTouch: touch });
    t.after(() => page.close());
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
      if (url.pathname.startsWith('/api/widget_configuration/')) {
        return route.fulfill({ json: { teaser_input: true, predefined_questions: ['How can I order?'], ...config } });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await page.goto(origin + '/widget/teaser-test.html');
    const input = page.locator('.saicf-teaser-input');
    await input.waitFor({ state: 'attached' });
    if (touch) await page.evaluate(() => window.scrollBy(0, innerHeight / 2));
    await input.waitFor();
    return { page, input, close: page.locator('.saicf-teaser-hide'), card: page.locator('.saicf-teaser-card') };
  }

  await t.test('hover reveals the X across the gap and dismissal lasts until reload', async (t) => {
    const { page, input, close, card } = await openPage(t);
    const launcher = page.locator('.saicf-chat-widget-icon');
    await launcher.hover();
    assert.equal(await close.isVisible(), false);
    await input.hover();
    await close.waitFor();
    assert.equal(await card.isVisible(), false);
    await page.mouse.move(0, 0);
    await close.waitFor({ state: 'hidden' });

    await input.hover();
    const field = await input.boundingBox();
    const x = await close.boundingBox();
    assert.equal(x.x, field.x);
    assert.ok(x.y + x.height < field.y);
    await page.mouse.move(x.x + x.width / 2, (x.y + x.height + field.y) / 2, { steps: 8 });
    await close.click();
    await input.waitFor({ state: 'hidden' });
    assert.deepEqual(await page.evaluate(() =>
      [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter(key => key.includes('teaser'))
    ), []);
    assert.equal(await page.locator('.saicf-chat-window').isVisible(), false);
    await launcher.click();
    await page.locator('.saicf-chat-window.show').waitFor();
    await launcher.click();
    await page.locator('.saicf-chat-window.hidden').waitFor({ state: 'attached' });
    assert.equal(await input.isVisible(), false);
    await page.reload();
    await input.waitFor();
  });

  for (const touch of [false, true]) {
    await t.test(`the questions' X keeps the field available on ${touch ? 'touch' : 'desktop'}`, async (t) => {
      const { input, close, card } = await openPage(t, { touch });
      const press = locator => touch ? locator.tap() : locator.click();
      await press(input);
      await card.waitFor();
      await press(close);
      await card.waitFor({ state: 'hidden' });
      assert.ok(await input.isVisible());
      assert.equal(await close.isVisible(), false);
      await press(input);
      await card.waitFor();
    });
  }

  await t.test('a left-aligned launcher mirrors the X even without predefined questions', async (t) => {
    const { input, close } = await openPage(t, {
      config: { widget_horizontal_alignment: 'left', predefined_questions: [] },
    });
    await input.hover();
    const field = await input.boundingBox();
    const x = await close.boundingBox();
    assert.equal(x.x + x.width, field.x + field.width);
    await close.click();
    await input.waitFor({ state: 'hidden' });
  });
});
