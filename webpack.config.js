// webpack.config.js
//
// Two builds (since 08.12.2026, see src/loader.js):
// 1. core:   src/index.js  -> dist/core/widget.<contenthash>.js  (the whole widget)
// 2. loader: src/loader.js -> dist/bundle.js                     (the URL every customer embeds, < 2 KB)
// The loader is built after the core and gets the core's file name baked in.
//
// Core files are never deleted by a build (clean keeps dist/core/): a browser or GitHub Pages may still
// hold an older bundle.js for up to 10 minutes, and it must find the core it was built with. Remove old
// core files only by hand, and only when they are older than a day.
//
// Both builds are minified: dist/ is what every non-Webflow customer downloads on every page view.
// Trade-off: no source maps; rebuild locally with mode:'development' to debug.
const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');

const DIST = path.resolve(__dirname, 'dist');
// The dev box sets its own directory when it builds against the dev API.
const ASSET_BASE = process.env.WIDGET_ASSET_BASE || 'https://robert-kloepsch.github.io/ultimo-bots-widget/dist/';
// When the core build is done, its file name is kept here for the loader build.
let coreFile = null;

// When the loader fetches the core (src/loader.js): 'settled' ships; 'load' and 'lcp' were measured against it.
const START = process.env.WIDGET_START || 'settled';

const core = {
  name: 'core',
  entry: './src/index.js',
  output: {
    filename: 'core/widget.[contenthash:10].js',
    // on-demand parts of the core (src/public-path.js says where from), immutable like the core itself
    chunkFilename: 'core/[name].[contenthash:10].js',
    // own names on the page, so a host page's own webpack app never shares our chunk registry
    uniqueName: 'ultimoBotsWidget',
    chunkLoadingGlobal: '__ultimoBotsChunks',
    path: DIST,
    clean: { keep: /^core[\\/]/ },
    publicPath: '',
  },
  mode: 'production',
  module: {
    rules: [
      { test: /\.css$/i, use: ['style-loader', 'css-loader'] },
      { test: /\.(png|jpg|jpeg|gif|svg)$/i, type: 'asset/resource' },
    ],
  },
  plugins: [
    { apply(compiler) {
      compiler.hooks.done.tap('UltimoCoreName', (stats) => {
        const js = Object.keys(stats.compilation.assets).filter((n) => /^core\/widget\.[0-9a-f]+\.js$/.test(n));
        if (js.length !== 1) throw new Error(`expected one core file, got ${js.join(', ')}`);
        coreFile = js[0];
      });
    } },
    new CopyWebpackPlugin({ patterns: [{ from: './src/cloud.png', to: 'cloud.png' }] }),
  ],
};

const loader = {
  name: 'loader',
  dependencies: ['core'],
  entry: './src/loader.js',
  output: { filename: 'bundle.js', path: DIST, clean: false, publicPath: '' },
  mode: 'production',
  target: ['web', 'es5'],
  plugins: [
    new webpack.DefinePlugin({
      __ULTIMO_CORE_URL__: webpack.DefinePlugin.runtimeValue(() => {
        if (!coreFile) throw new Error('core build missing');
        return JSON.stringify(new URL(coreFile, ASSET_BASE).href);
      }, true),
      __ULTIMO_START__: JSON.stringify(START),
    }),
    // dist/index.html: a local layout check page (it calls the production API)
    new HtmlWebpackPlugin({ template: './src/index.html' }),
  ],
};

module.exports = [core, loader];
