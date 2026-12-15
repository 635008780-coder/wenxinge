// 问心阁 2.0 打包：把 js/app.js 及其引用的模块打成一个普通脚本 dist/app.js
// 目的：老一点的安卓 WebView / 华为浏览器不支持 importmap 和顶层 await，打包后不再需要。
// 用法：npm i -D esbuild && node tools/build.mjs
// hz_data.js / hz_dec.js 体积大、只在测字时用，保持单独文件按需加载（路径相对 dist/）。
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lazy = {
  name: 'lazy-hz',
  setup(b) {
    b.onResolve({ filter: /hz_(data|dec)\.js$/ }, a => ({ path: '../js/' + path.basename(a.path), external: true }));
    b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(root, 'lib/three.module.min.js') }));
  },
};
await build({
  entryPoints: [path.join(root, 'js/app.js')],
  outfile: path.join(root, 'dist/app.js'),
  bundle: true, format: 'iife', minify: true, legalComments: 'none',
  target: ['chrome64', 'safari15', 'firefox68'], // 苹果需 iOS 15+（WebGL2 本来就要 15+）
  supported: { 'dynamic-import': true },
  plugins: [lazy],
  banner: { js: '/* 问心阁 2.4.3 · 由 tools/build.mjs 从 js/ 打包，别直接改这个文件 */' },
  logLevel: 'info',
});
