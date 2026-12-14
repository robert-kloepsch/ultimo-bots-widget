// Run against the dev server's own JS bundles. Network doubles only for the API
// and WebSocket: no customer data, messages, notifications or live sessions.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('../../ultimo-bots-portal/node_modules/playwright');
const dev = 'https://srv1765521.hstgr.cloud';
const link = 'https://chat.srv1765521.hstgr.cloud';
const bot = '179192990543119849095lesiT';
const session = 'sessionId-' + bot;
const transcript = 'chat-history-' + bot;
const saved = 'ultimo_chat_archive-' + bot;
const active = 'ultimo_conv_active-' + bot;
const secret = 'ultimo_live_resume-' + bot;
const token = 'ultimo_live_session_token-' + bot;
const cursor = 'ultimo_live_last_agent_msg-' + bot;
const info = 'ultimo_chat_info-' + bot;
const key = (page, name) => page.evaluate(name => localStorage.getItem(name), name);
const set = (page, data) => page.evaluate(values => {
  for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
}, data);
const idle = () => String(Date.now() - 31 * 60000);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('visitor chat history', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  async function setup(t, hosted = false, width = 1280, locale = 'de-DE', config = {}) {
    const url = hosted ? link + '/' + bot : dev + '/widget/deine-chats.html';
    const context = await browser.newContext({ viewport: { width, height: 810 }, locale,
      isMobile: width < 500, hasTouch: width < 500 });
    t.after(() => context.close());
    const log = { heartbeats: [], disconnects: [], acks: [], errors: [], replies: {}, slow: null, votes: [] };
    await context.routeWebSocket(/.*/, () => {});
    await context.route('**/*', async route => {
      const request = route.request();
      const { origin, pathname } = new URL(request.url());
      if (origin !== dev && origin !== link) return route.abort();
      if (!pathname.startsWith('/api/')) return route.continue();
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' };
      const reply = json => route.fulfill({ json, headers });
      if (request.method() === 'OPTIONS') return reply({});
      if (pathname.includes('widget_configuration/')) return reply({
        header_text: 'Kundenservice', theme_color: '#1b1c20', welcome_message: ['Wie kann ich dir helfen?'],
        header_font_color: '#ffffff', predefined_questions: ['Lieferung', 'Rückgabe'], teaser_input: true,
        ...config,
      });
      const body = request.postDataJSON() || {};
      const id = body.session_id;
      if (pathname.endsWith('/live/heartbeat')) {
        log.heartbeats.push(body);
        if (id === log.slow) await delay(1900);
        return reply({ session_status: 'active', session_token: 'token-' + id, resume_secret: 'secret-' + id });
      }
      if (pathname.endsWith('/live/resume')) {
        const messages = (log.replies[id] || []).filter(m => m.id > body.after_id);
        return reply({ session_token: 'token-' + id, agent_display_name: messages.length ? 'Lea' : null, messages });
      }
      if (pathname.includes('/live/ack/')) log.acks.push(body);
      if (pathname.endsWith('/live/disconnect')) log.disconnects.push(body);
      if (pathname.includes('/answer-feedback/')) {
        log.votes.push(body);
        if (log.latency) await delay(log.latency);
        if (log.failVote) return route.fulfill({ status: 403, headers });
        return reply({ rating: body.rating });
      }
      if (pathname.endsWith('/chatbot_response')) {
        const optedIn = new URL(request.url()).searchParams.get('answer_feedback') === '1';
        const feedback = log.receipt && optedIn
          ? 'event: answer_feedback\ndata: ' + JSON.stringify(log.receipt) + '\n\n' : '';
        return route.fulfill({ contentType: 'text/event-stream', headers,
          body: 'data: Gerne!\n\n' + feedback + 'event: end\ndata: ok\n\n' });
      }
      return reply({});
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => log.errors.push(e.message));
    async function launch(page) {
      if (!hosted) await page.locator('.saicf-chat-widget-icon').click();
      await page.locator('.saicf-h-back[aria-label]').waitFor({ state: 'attached' });
    }
    const input = page.locator(hosted ? 'textarea.chat-input' : 'textarea.saicf-chat-input');
    async function send(text) {
      await input.fill(text);
      await input.press('Enter');
      await page.locator('.saicf-h-back:enabled').waitFor();
      await page.waitForFunction(k => (localStorage.getItem(k) || '').includes('Gerne!'), transcript);
    }
    await page.goto(url);
    await launch(page);
    return { page, url, log, launch, send, input, click: sel => page.locator('.saicf-h-' + sel).first().click() };
  }

  for (const hosted of [false, true]) {
    await t.test((hosted ? 'hosted mobile' : 'widget desktop') + ' · answer feedback', async t => {
      const { page, log, launch, send } = await setup(t, hosted, hosted ? 390 : 1280);
      assert.equal(await page.locator('.saicf-feedback').count(), 0);
      log.receipt = { id: 44, sent: new Date().toISOString(), proof: 'a'.repeat(64) };
      await send('Lieferung');
      const up = page.locator('.saicf-f-up'), down = page.locator('.saicf-f-down');
      const thumbStyle = button => button.evaluate(el => {
        const icon = getComputedStyle(el.querySelector('path'));
        return [icon.fill, icon.fillOpacity, getComputedStyle(el).backgroundColor];
      });
      const selected = ['rgb(64, 64, 64)', '1', 'rgba(0, 0, 0, 0)'];
      const hover = 'rgb(240, 241, 245)';
      const checkSelected = async button => {
        if (!hosted) await page.mouse.move(0, 0);
        assert.deepEqual(await thumbStyle(button), selected);
        if (!hosted) {
          await button.hover();
          assert.deepEqual(await thumbStyle(button), [selected[0], '1', hover]);
        }
      };
      const input = page.locator('.saicf-f-input');
      const savedVote = (rating, reason = '') => page.waitForFunction(([k, r, text]) =>
        JSON.parse(localStorage.getItem(k) || '[]').some(m =>
          m.feedback?.id === 44 && m.feedback.rating === r && m.feedback.reason === text),
      [transcript, rating, reason]);
      const time = page.locator('time.saicf-f-clock');
      assert.equal(await time.textContent(), 'Gerade eben');
      assert.ok(await time.getAttribute('title'));
      if (hosted) assert.ok((await up.boundingBox()).width >= 44);
      await up.click();
      await savedVote(1);
      await checkSelected(up);
      assert.equal(log.votes[0].session_id, await key(page, session));
      assert.equal(log.votes[0].id, 44);
      await down.click();
      await savedVote(-1);
      await checkSelected(down);
      assert.equal((await thumbStyle(up))[0], 'none');
      assert.equal(await up.getAttribute('aria-pressed'), 'false');
      assert.equal(await down.getAttribute('aria-pressed'), 'true');
      await input.fill('  Lieferdatum fehlt  ');
      await page.locator('.saicf-f-save').click();
      await savedVote(-1, 'Lieferdatum fehlt');
      await page.reload();
      await launch(page);
      assert.equal(await down.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await thumbStyle(down), selected);
      await page.locator('.saicf-f-explain').click();
      assert.equal(await input.inputValue(), 'Lieferdatum fehlt');
      await page.locator('.saicf-f-skip').click();
      const feedbackGaps = () => page.locator('.saicf-f-line button').evaluateAll(buttons => {
        const rects = buttons.map(b => b.getBoundingClientRect());
        return rects.slice(1).map((rect, i) => rect.left - rects[i].right);
      });
      assert.deepEqual(await feedbackGaps(), [4, 4]);
      if (!hosted) {
        for (const control of [up, down, page.locator('.saicf-f-explain')]) {
          await control.hover();
          assert.equal(await control.evaluate(el => getComputedStyle(el).backgroundColor), hover);
          assert.deepEqual(await feedbackGaps(), [4, 4]);
        }
      }
      await down.click();
      await savedVote(0);
      assert.equal((await thumbStyle(down))[0], 'none');
      assert.equal(await input.isVisible(), false);
      assert.deepEqual(log.votes.map(v => v.rating), [1, -1, -1, 0]);
      assert.equal(log.votes.at(-1).reason, '');
      log.latency = 450;
      await page.locator('.saicf-feedback').evaluate(el => {
        el.querySelector('.saicf-f-up').click();
        el.querySelector('.saicf-f-down').click();
        el.querySelector('.saicf-f-down').click();
      });
      await savedVote(1);
      await savedVote(0);
      assert.deepEqual(log.votes.slice(-2).map(v => v.rating), [1, 0]);
      log.failVote = true;
      await up.click();
      await page.locator('.saicf-f-status:not(:empty)').waitFor();
      assert.equal(await up.getAttribute('aria-pressed'), 'false');
      assert.deepEqual(log.errors, []);
    });

    for (const width of [390, 1280]) {
      await t.test((hosted ? 'hosted' : 'widget') + ' · feedback editor at ' + width, async t => {
        const { page, launch, log } = await setup(t, hosted, width, 'en-GB');
        const rows = Array.from({ length: 26 }, (_, i) => [
          { kind: 'message', sender: 'user', text: 'Question ' + i },
          { kind: 'message', sender: 'bot', text: 'Reply ' + i, feedback: {
            id: i + 1, sent: new Date().toISOString(), proof: (i + 1).toString(16).padStart(64, '0'),
            rating: i === 12 ? -1 : 0, reason: '',
          } },
        ]).flat();
        await set(page, { [session]: 'ratings', [transcript]: JSON.stringify(rows), [active]: String(Date.now()) });
        await page.reload();
        await launch(page);
        const feedback = page.locator('.saicf-feedback');
        const editor = page.locator('.saicf-f-editor:visible');
        const field = editor.locator('textarea');
        const visibleWithGap = async gap => {
          await editor.waitFor();
          await page.waitForFunction(([el, min]) => {
            const box = el.getBoundingClientRect();
            const chat = el.closest('.saicf-chat-body, .chat-body').getBoundingClientRect();
            const bottom = Math.min(chat.bottom, visualViewport.offsetTop + visualViewport.height);
            return box.top >= chat.top && bottom - box.bottom >= min - 1;
          }, [await editor.elementHandle(), gap]);
        };
        // The newest answer sits at the bottom after a reload.
        await feedback.last().locator('.saicf-f-down').click();
        await visibleWithGap(16);
        await editor.locator('.saicf-f-skip').click();
        await feedback.last().getByRole('button', { name: 'Add a reason' }).click();
        await visibleWithGap(16);
        assert.ok(await field.evaluate(el => el.matches(':focus')));
        const size = await field.evaluate(el => {
          const css = getComputedStyle(el);
          const lines = (el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)) / parseFloat(css.lineHeight);
          return { lines, resize: css.resize, height: el.clientHeight };
        });
        assert.equal(size.resize, 'none');
        assert.ok(Math.abs(size.lines - 2) < 0.05, 'exactly two text lines fit');
        await field.fill('First\nSecond\nThird\nFourth');
        assert.equal(await field.evaluate(el => el.clientHeight), size.height);
        assert.ok(await field.evaluate(el => el.scrollHeight > el.clientHeight));
        if (width < 500) {
          // An overlay keyboard can shrink only the visual viewport.
          await page.evaluate(() => {
            Object.defineProperty(visualViewport, 'height', { configurable: true, value: 490 });
            visualViewport.dispatchEvent(new Event('resize'));
          });
          await visibleWithGap(16);
          await editor.locator('.saicf-f-save').tap();
          await editor.waitFor({ state: 'hidden', timeout: 3000 });
          assert.equal(log.votes.at(-1).reason, 'First\nSecond\nThird\nFourth');
          await page.evaluate(() => {
            delete visualViewport.height;
            visualViewport.dispatchEvent(new Event('resize'));
          });
          await feedback.last().getByRole('button', { name: 'Edit reason' }).click();
          await page.setViewportSize({ width, height: 490 });
          await visibleWithGap(16);
        }
        await field.press('Escape');
        const earlier = feedback.nth(12).locator('.saicf-f-explain');
        await earlier.evaluate(el => el.scrollIntoView({ block: 'end' }));
        const hostY = await page.evaluate(() => window.scrollY);
        await earlier.click();
        await visibleWithGap(48);
        assert.equal(await page.evaluate(() => window.scrollY), hostY);
        assert.ok(await feedback.nth(12).locator('textarea').evaluate(el => el.matches(':focus')));
        assert.deepEqual(log.errors, []);
      });
    }

    await t.test((hosted ? 'hosted' : 'widget') + ' · history follows the custom or hidden footer', async t => {
      const label = 'Service & Beratung <Team>';
      const url = 'https://example.org/support?lang=de&from=chat';
      const own = { custom_branding_text: label, custom_branding_logo_path: dev + '/widget/cloud.png', custom_branding_url: url };
      for (const branding of [own, {}]) {
        const { page, send, click, log } = await setup(t, hosted, 320, 'en-US', { remove_powered_by: true, ...branding });
        await send('Delivery');
        await click('back');
        const foot = page.locator('.saicf-h-foot');
        const hint = foot.locator('.saicf-h-hint');
        assert.equal(await hint.innerText(), 'Last 30 days in this browser');
        assert.equal(await foot.getByText('Powered by Ultimo Bots').count(), 0);
        if (branding === own) {
          const link = foot.getByRole('link', { name: label });
          assert.equal(await link.getAttribute('href'), url);
          assert.equal(await link.getAttribute('target'), '_blank');
          assert.equal(await link.locator('img').getAttribute('src'), own.custom_branding_logo_path);
          const line = await hint.boundingBox();
          assert.ok((await link.boundingBox()).y >= line.y + line.height);
          assert.ok(await foot.evaluate(el => el.scrollWidth <= el.clientWidth));
          await click('open');
          await click('back');
          assert.equal(await foot.locator('a').count(), 1);
        } else {
          assert.equal(await hint.evaluate(el => el.nextElementSibling === null), true);
        }
        assert.deepEqual(log.errors, []);
      }
    });

    await t.test((hosted ? 'hosted' : 'widget') + ' · first visit, switching, unread, removal', async t => {
      const { page, log, launch, send, input, click } = await setup(t, hosted, hosted ? 390 : 320);
      assert.equal(await page.locator('.saicf-h-back').isVisible(), false);
      await send('Liefertermin');
      const first = await key(page, session);
      await page.waitForFunction(k => !!localStorage.getItem(k), secret);
      await page.reload();
      await launch(page);
      await input.waitFor();
      assert.equal(await key(page, session), first);
      await input.fill('Unfertiger Text');
      await click('write');
      await page.waitForFunction(([s, old]) => localStorage.getItem(s) !== old, [session, first]);
      const second = await key(page, session);
      assert.equal(await input.inputValue(), '');
      assert.equal(await key(page, secret), null);
      assert.equal(await key(page, transcript), null);
      await send('Rahmengröße');
      assert.equal(await key(page, token), 'token-' + second);
      assert.equal(log.disconnects.length, 0);
      log.replies[first] = [{ id: 9, content: 'Freitag klappt!', timestamp: new Date().toISOString() }];
      await set(page, { [active]: idle() });
      await page.reload();
      await launch(page);
      const list = page.locator('.saicf-h-list');
      await list.getByText('Neue Antwort von Lea').waitFor();
      const poweredBy = page.locator('.saicf-h-foot').getByRole('link', { name: 'Powered by Ultimo Bots' });
      await poweredBy.waitFor();
      if (!hosted) {
        assert.equal(await poweredBy.getAttribute('href'), 'https://www.ultimo-bots.com');
        await poweredBy.dispatchEvent('mousedown');
      }
      const tracking = new URL(await poweredBy.getAttribute('href'), page.url());
      assert.equal(tracking.pathname, '/api/acquisition/powered-by');
      assert.equal(tracking.searchParams.get('bot'), bot);
      assert.equal(tracking.searchParams.get('from'), hosted ? 'chat_link' : 'widget');
      assert.equal(await list.locator('.saicf-h-row').count(), 2);
      assert.equal(await list.locator('.saicf-h-avatar, .saicf-h-open svg').count(), 0);
      assert.equal(await list.locator('.saicf-h-topic').first().innerText(), 'Liefertermin');
      assert.equal(await list.evaluate(el => el.scrollWidth <= el.clientWidth), true);
      assert.equal(log.acks.length, 0);
      await click('open');
      await page.getByText('Freitag klappt!', { exact: true }).waitFor();
      assert.equal(await key(page, session), first);
      assert.equal(await key(page, cursor), '9');
      assert.equal(await key(page, secret), 'secret-' + first);
      assert.equal(await key(page, token), 'token-' + first);
      assert.ok(!(await key(page, transcript)).includes('Rahmengröße'));
      await click('back');
      assert.equal(await list.locator('.saicf-h-fresh').count(), 0);
      const row = list.locator('.saicf-h-row').filter({ hasText: 'Rahmengröße' });
      await row.locator('button.saicf-h-more').click();
      await click('forget');
      await click('cancel');
      assert.equal(await list.locator('.saicf-h-row').count(), 2);
      await row.locator('button.saicf-h-more').click();
      await click('forget');
      await click('remove');
      assert.equal(await list.locator('.saicf-h-row').count(), 1);
      await click('create');
      await input.waitFor();
      assert.ok(!(await key(page, saved)).includes(second));
      await click('back');
      await click('open');
      await page.getByText('Freitag klappt!', { exact: true }).waitFor();
      assert.equal(await page.getByText('Freitag klappt!', { exact: true }).count(), 1);
      await page.locator(hosted ? '.chat-ellipsis-btn' : '.saicf-ellipsis-btn').click();
      await click('clear');
      await click('remove');
      await input.waitFor();
      assert.equal(await key(page, saved), null);
      assert.equal(await key(page, transcript), null);
      assert.equal(await key(page, secret), null);
      assert.deepEqual(log.disconnects.map(x => x.session_id), [second, first]);
      assert.deepEqual(log.errors, []);
    });
  }

  for (const [hosted, width, setting, logo] of [
    [false, 1280, 50, false], [false, 1024, 0, true], [false, 390, 50, false],
    [false, 320, 25, true], [true, 390, 25, true], [true, 1280, 50, false],
  ]) {
    await t.test((hosted ? 'hosted' : 'widget') + ' · stable window and corners at ' + width + 'px, setting ' + setting, async t => {
      const { page, send, click, log } = await setup(t, hosted, width, 'de-DE', {
        widget_border_radius: setting, header_icon_path: logo ? dev + '/widget/cloud.png' : null,
      });
      if (width === 1024) await page.setViewportSize({ width, height: 540 });
      const question = 'Kann ich meine Lieferadresse noch ändern?';
      await send(question);
      const panel = page.locator(hosted ? '.chat-window' : '.saicf-chat-window');
      const header = page.locator(hosted ? '.chat-header' : '.saicf-chat-header');
      const box = await panel.boundingBox();
      const top = await header.boundingBox();
      const radius = selector => page.locator(selector).first().evaluate(el => getComputedStyle(el).borderTopLeftRadius);
      const frame = 16 * setting / 50 + 'px';
      const control = 10 * setting / 50 + 'px';
      if (!hosted && width >= 769) assert.equal(await radius('.saicf-chat-window'), frame);
      assert.equal(await radius(hosted ? '.chat-send-btn' : '.saicf-send-message'), control);
      const actions = header.locator('.saicf-h-nav');
      assert.equal(await actions.count(), hosted ? 3 : 4);
      const back = await header.locator('.saicf-h-back').boundingBox();
      const title = await header.locator(hosted ? '.chat-header-title' : '.saicf-chat-title').boundingBox();
      const first = logo ? await header.locator('img').boundingBox() : title;
      assert.equal(first.x, back.x + back.width, 'no extra gap after the back target');
      if (logo) assert.equal(title.x - first.x - first.width, 8, 'keep the logo-to-title gap');
      const desktop = width >= 500;
      let previousRight = box.x;
      let highlightRight;
      let hover;
      for (const [i, button] of (await actions.all()).entries()) {
        const bounds = await button.boundingBox();
        assert.deepEqual([bounds.width, bounds.height], [i > 0 ? 38 : 44, 44]);
        assert.ok(bounds.x >= previousRight && bounds.x + bounds.width <= box.x + box.width);
        previousRight = bounds.x + bounds.width;
        if (desktop) await button.hover();
        const [corners, background, size] = await button.evaluate(el => {
          const css = getComputedStyle(el, '::before');
          const scale = new DOMMatrix(css.transform);
          return [css.borderRadius, css.backgroundColor,
            [parseFloat(css.width) * scale.a, parseFloat(css.height) * scale.d]];
        });
        assert.equal(corners, frame);
        assert.deepEqual(size, [33, 33]);
        const left = bounds.x + (bounds.width - size[0]) / 2;
        if (i > 1) assert.equal(left - highlightRight, 5);
        highlightRight = left + size[0];
        if (desktop) {
          assert.notEqual(background, 'rgba(0, 0, 0, 0)');
          hover ??= background;
          assert.equal(background, hover);
        }
      }
      const centerX = rect => rect.x + rect.width / 2;
      const lastActionX = centerX(await actions.last().boundingBox());
      await click('back');
      assert.deepEqual(await panel.boundingBox(), box);
      assert.deepEqual(await page.locator('.saicf-h-head').boundingBox(), top);
      assert.equal(await radius('.saicf-h-row'), frame);
      const row = page.locator('.saicf-h-row').first();
      const rowColor = () => row.evaluate(el => getComputedStyle(el, '::after').backgroundColor);
      const transparent = 'rgba(0, 0, 0, 0)';
      assert.equal(await row.evaluate(el => getComputedStyle(el).backgroundColor), transparent);
      assert.equal(await rowColor(), transparent);
      assert.ok(await page.locator('.saicf-h-screen').evaluate(el => el.matches(':focus')));
      if (desktop) {
        await row.hover();
        assert.notEqual(await rowColor(), transparent);
        await page.locator('.saicf-h-title').hover();
        if (!hosted) await page.keyboard.press('Tab'); // Skip the widget's close button.
        await page.keyboard.press('Tab');
        assert.ok(await row.locator('.saicf-h-open').evaluate(el => el.matches(':focus-visible')));
        assert.equal(await rowColor(), transparent);
      }
      // Measure the stroke of the chat icon, excluding its transparent SVG margins.
      const iconX = await page.locator('.saicf-h-head > svg path').evaluate(path =>
        path.getBoundingClientRect().left - parseFloat(getComputedStyle(path).strokeWidth) * path.getScreenCTM().a / 2);
      const titleX = (await row.locator('.saicf-h-topic').boundingBox()).x;
      assert.ok(Math.abs(titleX - iconX) < 1, 'titles start at the left edge of the header icon');
      assert.equal((await row.boundingBox()).height, 60);
      assert.equal(await row.locator('.saicf-h-topic').getAttribute('title'), question);
      assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth));
      const date = await row.locator('.saicf-h-date').boundingBox();
      const more = await row.locator('.saicf-h-more').boundingBox();
      assert.deepEqual([more.width, more.height], [44, 44]);
      assert.equal(centerX(more), lastActionX);
      if (!hosted) assert.equal(centerX(await page.locator('.saicf-h-close').boundingBox()), lastActionX);
      assert.ok(more.x - (date.x + date.width) >= (width <= 360 ? 8 : 12));
      if (!hosted) assert.equal(await radius('.saicf-h-close'), frame);
      for (const selector of ['.saicf-h-create', '.saicf-h-more']) assert.equal(await radius(selector), control);
      await click('more');
      assert.equal(await radius('.saicf-h-menu'), control);
      await click('forget');
      assert.equal(await radius('.saicf-h-sheet'), frame);
      assert.equal(await radius('.saicf-h-remove'), control);
      await click('cancel');
      await click('open');
      assert.deepEqual(await panel.boundingBox(), box);
      // Overflow must stay inside the list. The footer and the header stay put.
      await set(page, { [saved]: JSON.stringify(Array.from({ length: 12 }, (_, i) => ({
        id: 'prior-' + i, updated: Date.now() - i * 1000, history: JSON.stringify([{ sender: 'user', text: 'Frage ' + i }]),
      }))) });
      await click('back');
      assert.deepEqual(await panel.boundingBox(), box);
      assert.ok(await page.locator('.saicf-h-list').evaluate(el => el.scrollHeight > el.clientHeight));
      const middle = page.locator('.saicf-h-row').nth(1);
      assert.equal(await middle.evaluate(el =>
        el.getBoundingClientRect().left + parseFloat(getComputedStyle(el, '::before').left)), titleX);
      if (desktop) {
        await middle.hover();
        const gaps = await middle.evaluate(el => {
          const divider = getComputedStyle(el, '::before');
          const hover = getComputedStyle(el, '::after');
          return [parseFloat(hover.top) - parseFloat(divider.height), parseFloat(hover.bottom)];
        });
        assert.deepEqual(gaps, [3, 3]);
        assert.equal((await middle.boundingBox()).height, 60);
      }
      await page.locator('.saicf-h-open').last().scrollIntoViewIfNeeded();
      assert.equal((await page.locator('.saicf-h-topic').last().boundingBox()).x, titleX);
      assert.equal(centerX(await page.locator('.saicf-h-more').last().boundingBox()), lastActionX);
      assert.deepEqual(await page.locator('.saicf-h-head').boundingBox(), top);
      assert.deepEqual(log.errors, []);
    });
  }

  await t.test('legacy snapshot, expired chat, no welcome-only rows, bot isolation', async t => {
    const { page, launch, input, log } = await setup(t, false, 1280, 'en-GB');
    const data = JSON.stringify([{ sender: 'user', text: '<p>Where is my order?</p>' }]);
    await set(page, { [session]: 'old', [transcript]: data, [active]: idle(), 'chat-history-other': data });
    await page.reload();
    await launch(page);
    await page.getByText('Where is my order?', { exact: true }).first().waitFor();
    assert.equal(await page.locator('.saicf-h-row').count(), 1);
    assert.equal(log.heartbeats.length, 0);
    const rows = JSON.parse(await key(page, saved));
    rows[0].updated = Date.now() - 31 * 86400000;
    await set(page, { [saved]: JSON.stringify(rows), [transcript]: '[{"sender":"bot","text":"Welcome"}]', [active]: idle() });
    await page.reload();
    await launch(page);
    await input.waitFor();
    assert.equal(await key(page, saved), null);
    assert.equal(await key(page, 'chat-history-other'), data);
    assert.equal(await page.locator('.saicf-h-back').isVisible(), false);
    assert.deepEqual(log.errors, []);
  });

  await t.test('late heartbeat and another tab never mix credentials or drafts', async t => {
    const { page, url, launch, send, click, log } = await setup(t);
    log.slow = await key(page, session);
    await send('Probefahrt');
    await click('write');
    await send('Versand');
    const current = await key(page, session);
    await delay(2100);
    assert.equal(await key(page, secret), 'secret-' + current);
    assert.equal(await key(page, token), 'token-' + current);
    assert.equal(JSON.parse(await key(page, saved))[0].resume, 'secret-' + log.slow);
    const tab = await page.context().newPage();
    tab.setDefaultTimeout(10000);
    await tab.goto(url);
    await launch(tab);
    await tab.locator('.saicf-chat-input').fill('Nur im Versand');
    await click('back');
    await page.locator('.saicf-h-open').filter({ hasText: 'Probefahrt' }).click();
    await tab.locator('.saicf-message-row.user').filter({ hasText: 'Probefahrt' }).waitFor();
    assert.equal(await tab.locator('.saicf-chat-input').inputValue(), '');
    assert.equal(await key(tab, session), log.slow);
    assert.equal((await key(page, transcript)).includes('Versand'), false);
    assert.equal(JSON.parse(await key(tab, info)).id, log.slow);
    assert.deepEqual(log.errors, []);
  });

  await t.test('a question from the launcher starts fresh after a break', async t => {
    const { page, send, log } = await setup(t);
    await send('Frage von gestern');
    const before = await key(page, session);
    await set(page, { [active]: idle() });
    await page.reload();
    const teaser = page.locator('.saicf-teaser-input');
    await teaser.fill('Neue Frage');
    await teaser.press('Enter');
    await page.locator('.saicf-h-back:enabled').waitFor();
    assert.notEqual(await key(page, session), before);
    assert.match(await key(page, transcript), /Neue Frage/);
    assert.doesNotMatch(await key(page, transcript), /Frage von gestern/);
    assert.equal(JSON.parse(await key(page, saved))[0].id, before);
    assert.deepEqual(log.errors, []);
  });

  await t.test('storage denied still allows switching within the page', async t => {
    const { page, launch, click, input, log } = await setup(t);
    await page.addInitScript(() => {
      for (const name of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, name, { get: () => { throw new Error('blocked'); } });
      }
    });
    await page.reload();
    await launch(page);
    await input.fill('Test ohne Speicher');
    await input.press('Enter');
    await page.locator('.saicf-h-back:enabled').waitFor();
    await click('write');
    await click('back');
    assert.equal(await page.locator('.saicf-h-hint').innerText(), 'Nur in diesem Tab');
    await click('open');
    await page.locator('.saicf-message-row.user').filter({ hasText: 'Test ohne Speicher' }).waitFor();
    assert.deepEqual(log.errors, []);
  });
});
