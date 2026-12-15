/* 问心阁 2.0 · 启动守护（普通脚本，ES5 写法，最老的手机浏览器也能跑）
 * 1. 测试开关：网址加 ?sim=nofloat,nohalf,nowebgl,nofont 可以强制走降级路线
 * 2. 补几个老浏览器缺的函数
 * 3. 记下出错信息；主程序出致命错误或 20 秒还没进去时，在启动页上给出说明和“重新载入”
 * 4. 兼容自检面板：网址加 ?diag，或在 ⓘ 说明里点“兼容自检”
 * 主程序在 dist/app.js（由 js/ 里的源码打包而来，见 tools/build.mjs）。
 */
(function () {
  var VER = '2.0.0';
  window.__wxgVer = VER;
  var sim = {}, m = /[?&]sim=([^&#]*)/.exec(location.search);
  if (m) decodeURIComponent(m[1]).split(',').forEach(function (k) { if (k) sim[k] = 1; });
  window.__wxgSim = sim;
  if (sim.nofont) document.documentElement.className += ' nofont';

  // ── 补函数 ──
  function def(o, k, f) { if (!o[k]) try { Object.defineProperty(o, k, { configurable: true, writable: true, value: f }); } catch (e) { o[k] = f; } }
  if (typeof globalThis === 'undefined') window.globalThis = window;
  def(Object, 'fromEntries', function (it) { var o = {}; Array.from(it).forEach(function (p) { o[p[0]] = p[1]; }); return o; });
  def(Array.prototype, 'flat', function (d) { d = d === undefined ? 1 : d; return this.reduce(function (a, x) { return a.concat(Array.isArray(x) && d > 0 ? x.flat(d - 1) : [x]); }, []); });
  def(Array.prototype, 'flatMap', function (f, t) { return this.map(f, t).flat(); });
  def(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(b); });
  def(String.prototype, 'padStart', function (n, s) { var r = String(this); s = s === undefined ? ' ' : String(s); while (r.length < n) r = s + r; return r.slice(r.length - Math.max(n, String(this).length)); });

  // ── 出错记录 ──
  var errs = []; window.__wxgErrs = errs;
  function note(s) { s = String(s).slice(0, 220); if (errs.indexOf(s) < 0 && errs.length < 30) errs.push(s); }
  addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window && (t.src || t.href)) note('资源没载到：' + String(t.src || t.href).split('/').slice(-2).join('/'));
    else note((e.message || '脚本错误') + (e.filename ? '（' + e.filename.split('/').pop().split('?')[0] + ':' + e.lineno + '）' : ''));
  }, true);
  addEventListener('unhandledrejection', function (e) { var r = e.reason; note('Promise：' + (r && r.message || r)); });

  var ready = false;
  function stage() { return document.getElementById('stage') || document.body; }
  function panel(html, btns) {
    var el = document.getElementById('bootErr');
    if (!el) { el = document.createElement('div'); el.id = 'bootErr'; stage().appendChild(el); }
    el.innerHTML = html + '<div class="btns">' + (btns || '') + '</div>';
    return el;
  }
  var RELOAD = '<button data-wxg="reload">重新载入</button>';
  function tail() { return errs.length ? '<small>' + errs.slice(-4).map(esc).join('<br>') + '</small>' : ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  window.__wxgBoot = {
    ready: function () { ready = true; var el = document.getElementById('bootErr'); if (el) el.parentNode.removeChild(el); },
    note: note,
  };
  window.__wxgFatal = function (e, where) {
    note((where ? where + '：' : '') + (e && e.message || e));
    if (window.console) console.error(e);
    if (ready && where !== 'webgl') return; // 已经进去了的错误，不挡画面
    var go = document.getElementById('bootGo'); if (go) { go.textContent = '没能打开'; go.disabled = true; }
    if (e && e.code === 'nowebgl') panel('<b>这台手机的浏览器打不开问心阁的 3D 画面。</b><br>问心阁需要 WebGL2。可以试试：换用手机自带浏览器以外的 Chrome、Edge 或夸克打开；把系统和浏览器更新到最新；苹果手机要 iOS 15 以上。' + tail(), '<button data-wxg="diag">自检详情</button>' + RELOAD);
    else panel('<b>载入时出了点问题。</b><br>先点“重新载入”试试；如果还不行，点“自检详情”截图发给开发者。' + tail(), '<button data-wxg="diag">自检详情</button>' + RELOAD);
  };
  // 太老的浏览器：连 WebGL2 都没有，直接说明（不用等 20 秒）
  if (!window.WebGL2RenderingContext) setTimeout(function () { window.__wxgFatal({ code: 'nowebgl', message: '浏览器没有 WebGL2' }, 'webgl'); }, 300);
  setTimeout(function () {
    if (ready || document.getElementById('bootErr')) return;
    panel('<b>还在载入……</b><br>网络慢的话再等一会儿；如果一直不动，点“重新载入”。' + tail(), '<button data-wxg="diag">自检详情</button>' + RELOAD);
  }, 20000);

  // ── 兼容自检 ──
  function sup(p, v) { try { return !!(window.CSS && CSS.supports && CSS.supports(p, v)); } catch (e) { return false; } }
  function row(k, v, cls) { return '<div>' + k + '：<span class="' + (cls || '') + '">' + esc(v) + '</span></div>'; }
  function diag() {
    var s = document.getElementById('stage'), caps = window.__wxgCaps || {}, h = '';
    var ua = navigator.userAgent;
    var cm = /Chrom(e|ium)\/(\d+)/.exec(ua), sf = /Version\/(\d+[.\d]*).*Safari/.exec(ua), hw = /HuaweiBrowser\/([\d.]+)/.exec(ua), hm = /OpenHarmony|HarmonyOS|ArkWeb/.test(ua), wx = /MicroMessenger/.test(ua);
    h += '<h4>问心阁 ' + VER + ' · 兼容自检</h4>';
    h += row('浏览器', (hw ? '华为浏览器 ' + hw[1] + ' · ' : '') + (hm ? '鸿蒙 · ' : '') + (wx ? '微信内置 · ' : '') + (cm ? '内核 Chromium ' + cm[2] : sf ? 'Safari ' + sf[1] : '其他'));
    h += row('屏幕 / 舞台', innerWidth + '×' + innerHeight + ' / ' + (s ? s.offsetWidth + '×' + s.offsetHeight : '无'), s && s.offsetWidth > 50 && s.offsetHeight > 50 ? 'ok' : 'bad');
    h += row('新式尺寸 dvh / cqw / color-mix', [sup('height', '1dvh'), sup('width', '1cqw'), sup('color', 'color-mix(in srgb,red,blue)')].map(function (b) { return b ? '有' : '无→用兜底'; }).join(' / '), 'ok');
    h += row('WebGL2', caps.webgl2 ? '有' : (window.WebGL2RenderingContext ? '没能创建' : '没有'), caps.webgl2 ? 'ok' : 'bad');
    if (caps.webgl2) {
      h += row('显卡', caps.gpu || '未知');
      h += row('灵粒模拟', { float32: '32 位浮点（完整）', half16: '16 位浮点（苹果/部分安卓的常见情况，效果一样）', off: '关闭，用柔光替身' }[caps.sim] || caps.sim, caps.sim === 'off' ? 'warn' : 'ok');
      h += row('浮点线性过滤', caps.floatLinear ? '有' : '无→灵粒尾巴改用 16 位', 'ok');
    }
    var fk = '无法检测';
    try { if (document.fonts) fk = (document.fonts.check('16px WXWenKai', '问') ? '文楷已载' : '文楷未载') + ' · ' + (document.fonts.check('40px WXLongCang', '阁') ? '龙藏已载' : '龙藏未载'); } catch (e) { }
    h += row('字体', fk + (sim.nofont ? '（测试开关：不用网页字体）' : ''), /未载/.test(fk) ? 'warn' : 'ok');
    var dm = window.DeviceMotionEvent, perm = dm && typeof dm.requestPermission === 'function';
    h += row('摇一摇（加速度）', !dm ? '没有 → 用点按/上滑' : perm ? '有，需授权（' + (window.__wxgMotion || '未请求') + '）' : '有' + (window.__wxgMotion ? '（' + window.__wxgMotion + '）' : ''), dm ? 'ok' : 'warn');
    var framed = false; try { framed = window.top !== window; } catch (e) { framed = true; }
    h += row('打开方式', framed ? '嵌在预览框里' : '独立网页');
    var keys = Object.keys(sim); if (keys.length) h += row('测试开关', keys.join(','), 'warn');
    h += row('进度', ready ? '已进入' : '未进入', ready ? 'ok' : 'warn');
    h += '<div>出错记录：' + (errs.length ? '' : '<span class="ok">无</span>') + '</div>' + errs.map(function (x) { return '<div class="bad">· ' + esc(x) + '</div>'; }).join('');
    h += '<div style="opacity:.6;margin-top:6px;word-break:break-all">' + esc(ua) + '</div>';
    h += '<button data-wxg="close">关闭</button>';
    var el = document.getElementById('diag'); if (!el) { el = document.createElement('div'); el.id = 'diag'; stage().appendChild(el); }
    el.innerHTML = h;
  }
  window.__wxgDiag = diag;
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-wxg]') : null; if (!t) return;
    var a = t.getAttribute('data-wxg');
    if (a === 'reload') location.reload();
    else if (a === 'diag') diag();
    else if (a === 'close') { var d = document.getElementById('diag'); if (d) d.parentNode.removeChild(d); }
  }, true);
  if (/[?&]diag\b/.test(location.search)) addEventListener('load', function () { setTimeout(diag, 2500); });
})();
