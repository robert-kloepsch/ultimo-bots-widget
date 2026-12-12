// Run after syncing the widget to the dev box. No changes to the dev agent's settings.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('../../ultimo-bots-portal/node_modules/playwright');

const origin = 'https://srv1765521.hstgr.cloud';

test('the message field beside the launcher', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function openPage(t, { touch = false, config = {} } = {}) {
    const page = await browser.newPage({
      viewport: { width: touch ? 390 : 1280, height: 800 },
      hasTouch: touch,
      isMobile: touch,
    });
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
    const close = page.locator('.saicf-teaser-hide');
    await input.waitFor({ state: 'attached' });
    if (touch) {
      assert.equal(await close.isVisible(), false, 'the X waits for the field');
      await page.evaluate(() => window.scrollBy(0, innerHeight / 2));
    }
    await input.waitFor();
    return { page, input, close, card: page.locator('.saicf-teaser-card') };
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
    assert.deepEqual([x.width, x.height], [24, 24]);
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

  await t.test('touch shows a 24px X with a 44px target on arrival and after reload', async (t) => {
    const { page, input, close, card } = await openPage(t, { touch: true });
    await close.waitFor();
    assert.equal(await card.isVisible(), false);
    const target = await close.boundingBox();
    const icon = await close.locator('svg').boundingBox();
    assert.deepEqual([target.width, target.height], [44, 44]);
    assert.deepEqual([icon.width, icon.height], [24, 24]);
    // A team reply above the launcher must leave the entire touch target free.
    const popup = page.locator('.saicf-pop-up-container');
    await popup.evaluate(el => {
      const reply = document.createElement('div');
      reply.className = 'saicf-pop-up-message saicf-agent-pop-up show';
      reply.textContent = 'Hello';
      el.appendChild(reply);
      el.classList.remove('hidden');
    });
    const stack = await popup.boundingBox();
    assert.ok(stack.y + stack.height + 4 <= target.y);
    // Tap in the transparent padding, away from the visible X.
    await close.tap({ position: { x: 2, y: 2 } });
    await input.waitFor({ state: 'hidden' });
    assert.equal(await close.isVisible(), false);
    assert.ok(await page.locator('.saicf-chat-widget-icon').isVisible());
    assert.equal(await page.locator('.saicf-chat-window').isVisible(), false);
    await page.reload();
    await input.waitFor({ state: 'attached' });
    await page.evaluate(() => window.scrollBy(0, innerHeight / 2));
    await input.waitFor();
    assert.ok(await close.isVisible());
  });

  for (const touch of [false, true]) {
    await t.test(`the questions' X keeps the field available on ${touch ? 'touch' : 'desktop'}`, async (t) => {
      const { input, close, card } = await openPage(t, { touch });
      const press = locator => touch ? locator.tap() : locator.click();
      await press(input);
      await card.waitFor();
      // A tap near the bottom corner used to be redirected to the first question on mobile.
      if (touch) await close.tap({ position: { x: 42, y: 42 } });
      else await close.click();
      await card.waitFor({ state: 'hidden' });
      // After the cards collapse, the browser recalculates :hover on the next frame.
      if (!touch) await close.waitFor({ state: 'hidden', timeout: 1000 });
      assert.ok(await input.isVisible());
      if (touch) assert.ok(await close.isVisible());
      await press(input);
      await card.waitFor();
    });
  }

  await t.test('without questions, tapping the X dismisses even a focused touch field', async (t) => {
    const { input, close } = await openPage(t, {
      touch: true, config: { widget_horizontal_alignment: 'left', predefined_questions: [] },
    });
    await input.tap();
    await close.tap();
    await input.waitFor({ state: 'hidden' });
  });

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
