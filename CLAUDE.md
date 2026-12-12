# CLAUDE.md — ultimo-bots-widget

The **embeddable chat widget**, the most production-critical code in the workspace. One `<script>` tag
renders a floating bubble + chat window inside a **Shadow DOM** on one host `<div>`, on any customer site.

> Workspace entry point (read first, not repeated here): [`../CLAUDE.md`](../CLAUDE.md).
> Architecture: [`../ultimo-bots-ai-docs/ultimo-bots-widget/OVERVIEW.md`](../ultimo-bots-ai-docs/ultimo-bots-widget/OVERVIEW.md)
> (§1–7 last reviewed 2026-05-20 and partly stale; where it contradicts this file, this file wins — verified 2026-10-20).
> Product: [`11-channel-website-widget.md`](../ultimo-bots-ai-docs/features/11-channel-website-widget.md).

---

## Two live release lines — check which one you are on

| | **`main`** (this checkout) | **`webflow-1.3.0`** (see section at the end) |
|---|---|---|
| Build | `npm run build` → [`webpack.config.js`](webpack.config.js) | `npm run build:release` → `webpack.release.js` |
| Artifact | committed `dist/bundle.js` (unversioned) | `release/<version>/ultimo-widget.js` (gitignored, immutable per version) |
| Served from | GitHub Pages, branch `main`: `https://robert-kloepsch.github.io/ultimo-bots-widget/dist/bundle.js` | repo `ultimo-bots-cdn` → `https://widget.ultimo-bots.com/<version>/ultimo-widget.js`, now **1.3.2** |
| Loaded by | most customer sites: portal embed snippet (`ChannelGuide.js`, `integrationModal.js`), WordPress plugin, Shopify theme loader (`extensions/ultimo-chat/assets/ultimo-loader.js`), MCP embed code (`management.py`), webpage `_app.js`, docs `app/layout.tsx`; Wix via an embedded-script component (`wix.py`; its script URL is configured in the Wix app, not in code) | Webflow app installs: backend registers it with an SRI hash (`register_and_apply_widget` in `ultimo-bots-backend/src/controller/webflow.py`, `WIDGET_VERSION = "1.3.2"`, `WIDGET_INTEGRITY_HASH`) |
| Deploy | **a push to `main` IS the deploy.** No CI, no tests, no rollback beyond revert + push | new CDN directory + backend constants in lockstep |

- The live bundle equals `origin/main:dist/bundle.js` (verified 2026-10-20).
- The branches **diverged at `7bcac4f`** (2026-08-18). Only on `main`: the pre-chat form in the visitor's
  language (`9fbe658`), live chat across tabs and visits (`db76c5e`), the waiting-game leaderboard, voice
  input, the counting "Powered by" redirect, and the embed staying idle next to the hosted release
  (`187f179`). Only on `webflow-1.3.0`: the Webflow-review hardening and releases 1.2.0–1.3.2. Merging them is a **separate, owner-approved task** — never merge or cherry-pick
  between them on your own.
- Pushing `main` or `ultimo-bots-cdn` is a **production change**: the owner's explicit approval first.
- **Never run `npm run build:release` on `main`.** Main's `package.json` is still `1.0.0` and its
  `webpack.release.js` lacks the commerce gate; it would overwrite the local `release/1.0.0/` with code
  that was never released. Release builds come only from `webflow-1.3.0`.

---

## Stack (`main`)

- **Vanilla JS** in [`src/loader.js`](src/loader.js), [`src/index.js`](src/index.js) and [`src/games/`](src/games/).
- **webpack 5**, production mode ([`webpack.config.js`](webpack.config.js)). The minified loader and hashed
  files under `dist/core/` ship without source maps.
- **Bundled deps:** `marked 11.1.1` + `dompurify 3.4.17` (lockfile), statically imported, no runtime CDN
  imports. On `main` they are also written to `globalThis.marked` / `globalThis.DOMPurify` when the page has
  no copy of its own (`src/index.js:9–10`).
- **Shadow DOM** (`attachShadow`, `src/index.js:418`) + `:host { all: initial }`; class prefix **`saicf-*`**
  (legacy, keep it); npm name `swiss_bot_widget` (legacy, ignore).
- **Backend URLs hardcoded** to `https://portal.ultimo-bots.com/api/…` and `wss://portal.ultimo-bots.com/api/ws`.

## Build, test, deploy (`main`)

```bash
npm ci            # node_modules may come from webflow-1.3.0; ci restores main's lockfile
npm run build     # = webpack → dist/core/widget.<hash>.js (the widget), dist/bundle.js (loader), index.html, cloud.png
```

- **Loader + core (branch feature/widget-speed, from 2026-12-08):** `dist/bundle.js` is a ~1 KB loader
  ([`src/loader.js`](src/loader.js)); it fetches `dist/core/widget.<contenthash>.js` once the host page has painted its
  first screen (LCP entry + viewport images or load event, at the latest 6 s), so the widget no longer competes with
  the page's LCP. Core files are immutable and **never deleted by a build** (`clean.keep`): a cached loader must
  find its core. A rollback restores the previous `bundle.js` and keeps all of `dist/core/`. The portal Design preview
  (`widgetSandbox.js`) follows the loader to the core. Measurements: `../outputs/widget-seo-speed-2026-12-08/`.
- **Cache plugins (2026-12-12).** Webpack writes the absolute GitHub Pages core URL into the loader.
  WP Rocket may copy just `bundle.js` to the page's own cache, so resolving the core relative to
  `document.currentScript.src` would give a 404. The dev sync sets `WIDGET_ASSET_BASE` to the box's
  `/widget/` URL. Leave it unset for release builds. When a site still serves an old copy after a
  deploy, refresh its minified JS and page caches. WP Rocket may delay scripts until interaction.
  The host needs inline `content-visibility: visible` so lazy rendering cannot position the fixed
  launcher and window relative to the host's zero-sized box.
- **Closed launcher on touch devices (from 2026-12-08):** where `(hover: hover)` is false, the default bubble icon and the
  unread badge are drawn once into bitmaps at the screen's resolution (`drawBubbleBitmap`, `layoutUnreadBadge`), at the
  exact spot of the hidden SVG: iPhone Safari redraws inline SVG in the fixed launcher while its toolbar slides and the
  icon and badge trembled. Devices with a mouse keep the SVG and the hover animation. Test page with variants:
  `https://srv1765521.hstgr.cloud/widget/zitter-test.html` (source in `../outputs/widget-seo-speed-2026-12-08/tools/`).
- **On-demand chunks:** the waiting-room games (`src/games/`) are a separate file `dist/core/games.<contenthash>.js`, fetched with `import()` only when a visitor waits for a live agent. [`src/public-path.js`](src/public-path.js) (imported first) points webpack at the folder the core was loaded from (fallback: the GitHub Pages dist), `uniqueName` / `chunkLoadingGlobal` keep our chunks apart from a host page's own webpack. A failed fetch offers no game; the next wait tries again. Not split (yet): the product gallery (inside the main closure) and marked/DOMPurify (sanitizing is synchronous). A site CSP that allows exactly `.../dist/bundle.js` must also allow `.../dist/core/`.

- **Test on the dev box** (the only test environment): from this repo, `bash ../_deploy/sync-to-dev.sh ultimo-bots-widget`
  copies the working tree to the box, points it at the dev API and rebuilds; the bundle is then served at
  `https://srv1765521.hstgr.cloud/widget/bundle.js` (see [`../DEPLOYMENT-dev.md`](../DEPLOYMENT-dev.md)).
  The widget is not on Mutagen.
- **Loader regression test.** After the local build and dev sync, set `WIDGET_TEST_BOT_ID` to a dev
  agent and run `node --test tests/loader-cache.test.cjs` here (uses the portal's Playwright and Chromium).
  It checks the release URL locally and opens the dev widget on a simulated optimized page at two widths.
- `dist/index.html` and [`test.html`](test.html) call the **production** API (hardcoded URLs, fixed bot ids);
  `test.html` even loads the live bundle. Use them for layout checks only.
- **Deploy** (after approval): commit `dist/` (bundle.js and the new core file) built from the committed source, push `main`. GitHub
  Pages needs minutes to propagate. A site's optimization cache can hold a copy longer.

---

## Where things are in `src/index.js` (`main` @ `57e41df`)

| Lines | What |
|---|---|
| 1–20 | imports, globals, `OWN_SCRIPT_BOT_ID` (bot id from our own `<script data-bot_id>`) |
| 22 / 134 / 158 / 181 | `FONT_SOURCES`; AI disclosure (EU AI Act Art. 50(1)); pre-chat texts in 8 languages; voice-input texts |
| 243–319 | bootstrap (below) |
| 321 | `initializeChatWidget` starts (its body runs to the end of the file): 380–400 host container style (`display: 'block'` at 392), 418 shadow root, 422–437 `body.no-scroll` style in `<head>` |
| ~2517–2610 | config load: `widget_configuration`, `warm_lead_function`, live-chat settings + agent availability |
| 3982–~5550 | conversation storage (3982), then the **live-agent state machine**: `connectLiveWs` 4134, heartbeat 5037, polling 5116, visibility 5390 |
| 5653 | `sendMessage`; AI answer stream = `EventSource` GET `chatbot_response?user_input=…` (5743) |
| 5971–~6780 | product gallery + Shopify add-to-cart (`pc*`); 6783 activity timeline; 6960/7005 chat history |

Backend contract markers in comments: `W1`–`W17`, `join_ack`, `rejoin races`.

## Bootstrap (`src/index.js:243–319`)

0. A script from `widget.ultimo-bots.com/<version>/ultimo-widget.js` on the page (the Webflow App's release)
   → this embed stays idle.
1. Look for `<div id="chat-widget-container" data-user-id="…">`.
2. Webflow hosted-script path: no container, but our own `<script>` carries `data-bot_id` → create the container.
3. Otherwise poll every 200 ms **and** watch `document.body` with a `MutationObserver` (armed on
   `DOMContentLoaded` if the script runs in `<head>`). First hit wins; the observer disconnects.
4. Give up after 60 s with a console error. Test on Wix and Webflow if you change this.

## Product gallery + Shopify add-to-cart

- Renders the product cards of the SSE `products` event (vanilla port of the portal's `ProductCarousel.js`).
- Cards from a Shopify-mirrored catalog carry `variants` (backend `products._attach_variants_to_cards`) and get
  a buy button (`pcBuildCard` → `pcOpenVariantSheet` / `pcDirectAdd` → `pcAddToCart`, `POST /cart/add.js`,
  same-origin because the widget runs inline, not in an iframe). No Shopify cart → checkout permalink.
- After an add, `pcSyncThemeCart` repaints the theme's drawer/badge (Dawn, Horizon, generic tiers).
  Details: OVERVIEW §8.1.
- **Widget-only by design**: the hosted chat (`../ultimo-bots-frontend`) keeps a plain "View" link.

## Waiting-room games (`src/games/`)

While a visitor waits for a live agent, the waiting notice offers "Play a Game" (memory, whack). Contract:
`createGameCenter`, `armOffer(noticeEl)`, `teardown()`. The module owns **no** live-chat state, so it is not
mirrored in the frontend. Dev harness: `src/games/harness.html` (header explains how to serve it).

---

## Conventions — do not violate

- **Keep the live-agent logic 1:1 with [`../ultimo-bots-frontend/src/useLiveAgent.js`](../ultimo-bots-frontend/src/useLiveAgent.js).**
  Any WS / heartbeat / polling / session-token change goes into both, same PR. Gallery, games and the
  pre-chat form are not part of that contract.
- **Shadow DOM isolation.** `<head>` only gets the existing preconnect/font `<link>`s and the
  `saicf-global-scroll-style` (`body.no-scroll`) block; `body` only gets our host container.
- **Keep the `saicf-` prefix**; renaming breaks every selector and partner integrations.
- **`marked` / DOMPurify stay bundled** — never reintroduce runtime CDN imports (Webflow Marketplace
  rejected that delivery chain in 2026-07). `ensureMarked()` / `loadDompurify()` are awaited no-ops.
- **`pointer-events: none` on the host**; visible elements opt back in.
- **Never drop `display: 'block'` from the host's inline style** (`src/index.js:392`), and keep it without
  `!important`. The host has no light-DOM children, so it matches `div:empty`; Shopify Dawn's
  `div:empty { display: none }` hid the whole widget, silently (fixed 2026-08-09). Triage: every node measures
  `0x0` while computed styles look normal → look at the host, not the launcher.
- **Full backend URLs only** (the widget runs on customer domains). **`z-index: 2147483647`** stays.
- **Per-bot storage keys** (`{key}-{botId}`).
- **No "chatbot" in default copy.** Debt: default `promotingText` (`src/index.js:2517`) and the
  `bot_not_found` text (5773).

## Storage keys (per bot, on the host page's origin)

| Key | Storage | Purpose |
|---|---|---|
| `sessionId-{botId}` | localStorage* | conversation id |
| `ultimo_live_session_token-{botId}` | localStorage* | live-chat session token |
| `chat-history-{botId}` | localStorage* | rendered transcript snapshot, restored on reload |
| `ultimo_live_last_agent_msg-{botId}` | localStorage* | id of the last agent message seen |
| `ultimo_conv_active-{botId}` | localStorage* | time of the last activity |
| `ultimo_live_resume-{botId}` | localStorage* | resume secret for `/api/live/resume` on a later visit |
| `ultimo_live_chime-{botId}` | localStorage | one chime for all tabs |
| `saicf-popup-seen-{botId}` | sessionStorage | proactive pop-up shown once per session |
| `saicf-prechat-completed-{botId}` | localStorage | pre-chat form completed |
| `ultimo_teaser_dismissed-{botId}` | localStorage | no longer used: the X of the message field (`teaser_input`) hid it for good from 2026-12-07 to 2026-12-08; the widget now removes the key on load |

\* Shared by every tab of the site (`src/index.js:3982`); a conversation ends 30 minutes after the last
activity unless the team replied since, then it continues on the next visit for up to 30 days. With
localStorage blocked these fall back to sessionStorage.

## Known traps

- **No CI, source map or SRI on `main`.** A bad push ships instantly to every non-Webflow customer.
- **`src/widget.css` is dead** (runtime CSS is a template string in `index.js`).
- **`src/home|about|services|contact.html`** are leftover demo pages, unused.
- **Hardcoded backend URLs**: no per-customer staging; the dev box rewrites them with `sed` at sync time.

---

## Webflow release line (branch `webflow-1.3.0`)

Read-only from `main`: `git show webflow-1.3.0:<path>`. That branch's own `CLAUDE.md` still has the old
`../docs/` links and some pre-divergence claims; this section is the checked summary (2026-10-20).

- **What only it has** (none of this is on `main`): module-scoped libraries (no page
  globals); the `window.__ULTIMO_BOTS__` mount registry with `destroy(botId?)`, rolled back when the config
  load aborts the mount; config strings sanitised (`escapeHtml`, `safeCssColor`, `safeAssetUrl`,
  `safeNumber`); AI stream as `fetch` POST with manual SSE parsing; `X-Live-Session-Token` header instead of
  tokens in URLs; `fetchWithTimeout` + stream watchdogs (25 s first byte, 65 s stall); owned timers/listeners
  (`ownSetTimeout`, `ownSetInterval`, `ownGlobalListener`, `registerCleanup`); no `body.no-scroll` (Webflow
  finding 5); Shopify commerce code compiled out of the release via `__ULTIMO_COMMERCE__` (DefinePlugin);
  1.3.1: source map next to the artifact, `data-runtime-ready` marker, bot-id fallback from the applied tag.
- **Gates** (`scripts/`, `tests/`): `npm run gate` = `gate:static` (defect classes A–G) → `build:release` →
  `gate:runtime` (Chromium via `../ultimo-bots-portal/node_modules/playwright`) → `gate:claims` (measures
  the artifact, writes `release/<v>/claims-report.json`) → `gate:provenance` (clean tree = local build =
  CDN file = backend version + hash). Also `gate:live <url>`, `gate:cors`. Details: OVERVIEW §8.2.
- **Release flow** (each push is production → owner approval): bump `package.json` version (never reuse
  one) → `npm ci` → `gate:static`, `build:release`, `gate:runtime`, `gate:claims` → copy `release/<v>/` to
  `../ultimo-bots-cdn/<v>/`, record the SRI in its README, push → set `WIDGET_VERSION` / `WIDGET_INTEGRITY_HASH`
  in `webflow.py` (1.3.2 uses `sha256-…`) → deploy backend → `gate:provenance` (and so `npm run gate`) green.
- That branch's committed `dist/bundle.js` is still the pre-divergence `7bcac4f` build; never publish it.

## Where to go next

- Architecture: [`../ultimo-bots-ai-docs/ultimo-bots-widget/OVERVIEW.md`](../ultimo-bots-ai-docs/ultimo-bots-widget/OVERVIEW.md)
- Product: [`11-channel-website-widget.md`](../ultimo-bots-ai-docs/features/11-channel-website-widget.md) ·
  live chat: [`17-live-chat.md`](../ultimo-bots-ai-docs/features/17-live-chat.md) ·
  `widget_configuration` payload: [`21-customization-branding.md`](../ultimo-bots-ai-docs/features/21-customization-branding.md)
- React twin (keep in sync): [`../ultimo-bots-frontend/CLAUDE.md`](../ultimo-bots-frontend/CLAUDE.md)
- CDN repo: [`../ultimo-bots-cdn/README.md`](../ultimo-bots-cdn/README.md) · workspace: [`../CLAUDE.md`](../CLAUDE.md)
