// Where the core's on-demand parts (dist/core/<name>.<hash>.js, e.g. the waiting-room games) are fetched from:
// the folder above this core file, so the box, GitHub Pages and any mirror all serve their own parts.
// Imported first by src/index.js; document.currentScript is only set while the core runs for the first time.
// A core run from a blob (the portal's design preview) falls back to the GitHub Pages folder.
const s = document.currentScript;
const src = s && s.src && /^https?:/i.test(s.src) ? s.src.replace(/[?#].*$/, '') : '';
// eslint-disable-next-line no-undef, camelcase
__webpack_public_path__ = src
  ? src.replace(/core\/[^/]*$/, '').replace(/[^/]*$/, '')
  : 'https://robert-kloepsch.github.io/ultimo-bots-widget/dist/';
