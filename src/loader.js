// dist/bundle.js: the small loader every customer page downloads (the embed URL stays the same).
//
// Why: the whole widget (~80 KB gzip) used to download right away, next to the host page's own hero image.
// On a slow phone line that pushed the page's Largest Contentful Paint back by ~0.45 s, and Lighthouse
// mobile counted ~0.9 s and 6 points against every customer site (measured 08.12.2026,
// outputs/widget-seo-speed-2026-12-08). This loader is about 1 KB gzip and fetches the real widget
// (dist/core/widget.<hash>.js) only once the page has painted its first screen ('settled' below), at the
// latest after CAP_MS. The widget's config call and font follow from the core, so they start after that too.
// No public JS API exists on this line, so nothing needs queueing; the only page globals the core sets
// (globalThis.marked / DOMPurify when the page has none) now appear later.
//
// Rules it keeps:
// - The core file name carries its content hash and is never overwritten, so a loader cached by a browser
//   or by GitHub Pages always gets exactly the core it was built with: old and new files never mix.
// - The core reads its bot id from document.currentScript: every data-* attribute of this tag is copied
//   to the core's tag (Webflow hosted-script path: data-bot_id).
// - One widget per page: a second copy of this loader stays idle; the core's own check
//   (window.__ultimoBotsEmbedStarted) still covers a page that also carries an old full bundle.
// - In the portal's design preview (a srcdoc frame) and on a page that has already loaded, the core is
//   fetched at once.
(function () {
  var w = window;
  var d = document;
  var CORE = __ULTIMO_CORE_FILE__; // e.g. "core/widget.0123456789.js", set by webpack.config.js
  var DEFAULT_BASE = 'https://robert-kloepsch.github.io/ultimo-bots-widget/dist/';
  var START = __ULTIMO_START__; // 'settled' (default) | 'load' | 'lcp': build-time switch, the last two only for measurements
  var CAP_MS = 6000; // a page whose load event comes later still gets its widget by then

  var me = d.currentScript;
  if (w.__ultimoBotsLoader) {
    try { console.info('Ultimo Bots: the widget script is on this page more than once; this copy stays idle.'); } catch (e) { /* */ }
    return;
  }
  w.__ultimoBotsLoader = 1;

  var src = me && me.src && /^https?:/i.test(me.src) ? me.src : '';
  var base = src ? src.replace(/[^/?#]*(?:[?#].*)?$/, '') : DEFAULT_BASE;
  var attrs = [];
  if (me && me.attributes) {
    for (var i = 0; i < me.attributes.length; i++) {
      var a = me.attributes[i];
      if (/^data-/i.test(a.name)) attrs.push([a.name, a.value]);
    }
  }

  var started = false;
  function go() {
    if (started) return;
    started = true;
    var s = d.createElement('script');
    s.src = base + CORE;
    s.async = true;
    try { s.fetchPriority = 'low'; } catch (e) { /* older browsers */ }
    for (var j = 0; j < attrs.length; j++) s.setAttribute(attrs[j][0], attrs[j][1]);
    (d.head || d.documentElement).appendChild(s);
  }
  function idle(fn) {
    if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1000 });
    else setTimeout(fn, 50);
  }

  var srcdoc = false;
  try { srcdoc = w.location.href === 'about:srcdoc'; } catch (e) { /* */ }
  if (srcdoc || d.readyState === 'complete') { if (srcdoc) go(); else idle(go); return; }

  var now = w.performance && performance.now ? performance.now() : 0;
  setTimeout(go, Math.max(0, CAP_MS - now));

  function afterLoad() {
    if (d.readyState === 'complete') idle(go);
    else w.addEventListener('load', function () { idle(go); }, { once: true });
  }

  if (START === 'settled') {
    // Chosen by measurement (08.12.2026). In order:
    // 1. first screen loaded: the load event, or every image in the viewport has loaded (the host's hero),
    //    so a slow tracker further down the page does not hold the widget back;
    // 2. then painted: an image LCP entry from that moment on (the hero on screen). A loaded image is painted a
    //    frame later, and a widget request started in between is still charged to the page's LCP by
    //    Lighthouse (measured: the first version started 0-30 ms too early in half the runs). If no new
    //    LCP entry comes (the largest element is text, not an image: 600 ms; no LCP support: 300 ms), start anyway.
    // Then the browser's next idle moment; CAP_MS above is the latest start.
    var screenAt = -1;
    var lastLcp = -1;
    var lcpOk = false;
    var fallback = 0;
    var ready = function () { clearTimeout(fallback); idle(go); };
    var maybe = function () {
      if (screenAt < 0 || started) return;
      if (lastLcp >= screenAt) { ready(); return; }
      if (!fallback) {
        fallback = setTimeout(ready, lcpOk ? 600 : 300);
      }
    };
    var now2 = function () { return w.performance && performance.now ? performance.now() : 0; };
    // since: when the first screen was first seen loaded (the hero's paint follows that moment)
    var screenDone = function (since) {
      if (screenAt >= 0) return;
      screenAt = (typeof since === 'number' ? since : now2()) - 20;
      maybe();
    };
    try {
      lcpOk = !!(PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.indexOf('largest-contentful-paint') >= 0);
      if (lcpOk) {
        new PerformanceObserver(function (list) {
          var es = list.getEntries();
          // only image paints count: a heading painted after the load event is not the hero
          for (var x = 0; x < es.length; x++) if (es[x].url && es[x].startTime > lastLcp) lastLcp = es[x].startTime;
          maybe();
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }
    } catch (e) { lcpOk = false; }
    var tries = 0;
    var clearSince = -1;
    var check = function () {
      if (started || screenAt >= 0) return;
      if (d.readyState === 'complete') { screenDone(); return; }
      var vh = w.innerHeight || 800;
      var vw = w.innerWidth || 1200;
      var pending = false;
      var imgs = d.images;
      for (var k = 0; k < imgs.length && !pending; k++) {
        var im = imgs[k];
        if (im.complete) continue;
        var r = im.getBoundingClientRect();
        if (r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw && r.width > 1 && r.height > 1) pending = true;
      }
      if (!pending && clearSince < 0) clearSince = now2();
      if (!pending && ++tries >= 2) { screenDone(clearSince); return; }
      if (pending) { tries = 0; clearSince = -1; }
      setTimeout(check, 150);
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', check, { once: true });
    else check();
    w.addEventListener('load', function () { screenDone(); }, { once: true });
    return;
  }

  if (START === 'lcp' && w.PerformanceObserver) {
    // after the largest paint has settled: no new LCP entry for 500 ms
    var timer = 0;
    var po;
    try {
      po = new PerformanceObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(function () { try { po.disconnect(); } catch (e) { /* */ } idle(go); }, 500);
      });
      po.observe({ type: 'largest-contentful-paint', buffered: true });
      return;
    } catch (e) { /* no LCP support (older Safari): fall back to the load event */ }
  }
  afterLoad();
})();
