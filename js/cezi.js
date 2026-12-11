// 测字：宣纸米字格上手写一个字 → 一次认出（只取第一名）→ 拆字 + 笔迹柔刚 + 按所问收尾
import * as HZ from './hz.js';
import * as A from './audio.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pick = a => a[Math.random() * a.length | 0];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 写字板：返回 strokes [[[x,y,t],...]] 和格子边长
export function pad(ui, opt = {}) {
  HZ.preload();
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'cezi';
    w.innerHTML = `<div class="tip">${esc(opt.tip || '心里想着那件事，写一个字')}</div>
      <div class="sq"><canvas></canvas><svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect x="1" y="1" width="98" height="98"/><path d="M1 1L99 99M99 1L1 99M50 1V99M1 50H99"/></svg></div>
      <div class="acts"><button class="opt on" data-a="clr">重 写</button><button class="opt on" data-a="ok" disabled>写 好 了</button></div>`;
    ui.layer.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
    const cv = w.querySelector('canvas'), sq = w.querySelector('.sq'), ok = w.querySelector('[data-a=ok]');
    let S = 0, ctx;
    const fit = () => { const r = sq.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); S = r.width; cv.width = S * d; cv.height = S * d; ctx = cv.getContext('2d'); ctx.scale(d, d); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; redraw(); };
    const strokes = []; let cur = null, lw = 0;
    const width = (v) => Math.max(S * .018, Math.min(S * .062, S * (.06 - v * .018))); // 慢＝粗（墨多），快＝细
    function seg(a, b, wA, wB) {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      for (let i = 1; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, r = (wA + (wB - wA) * t) / 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    }
    function redraw() {
      if (!ctx) return; ctx.clearRect(0, 0, S, S); ctx.fillStyle = 'rgba(24,16,10,.9)';
      for (const s of strokes) { let pw = s[0][3] || S * .04; for (let i = 1; i < s.length; i++) { seg(s[i - 1], s[i], pw, s[i][3]); pw = s[i][3]; } if (s.length === 1) { ctx.beginPath(); ctx.arc(s[0][0], s[0][1], S * .03, 0, 7); ctx.fill(); } }
    }
    const P = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * S, (e.clientY - r.top) / r.height * S, performance.now()]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const p = P(e); lw = S * .045; p[3] = lw; cur = [p]; strokes.push(cur); ctx.fillStyle = 'rgba(24,16,10,.9)'; ctx.beginPath(); ctx.arc(p[0], p[1], lw / 2, 0, 7); ctx.fill(); A.hit && A.play('write', { vol: .12, dur: .25 }); });
    cv.addEventListener('pointermove', e => {
      if (!cur) return; e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        const p = P(ev), q = cur[cur.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 1.2) continue;
        const v = d / Math.max(1, p[2] - q[2]) * 1000 / S; // 每秒几个格宽
        lw = lw * .7 + width(v) * .3; p[3] = lw; seg(q, p, q[3], lw); cur.push(p);
      }
    });
    const up = () => { if (!cur) return; cur = null; ok.disabled = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    w.querySelector('.acts').onclick = e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'clr') { strokes.length = 0; redraw(); ok.disabled = true; A.synth?.tick?.(.15, 1600); }
      if (a === 'ok' && strokes.length) { w.classList.remove('on'); setTimeout(() => w.remove(), 500); res({ strokes: strokes.map(s => s.map(p => [p[0], p[1], p[2]])), size: S, img: cv.toDataURL() }); }
    };
    setTimeout(fit, 30); addEventListener('resize', fit);
    // 自动测试：照模板替人写一个字
    if (ui.auto || ui.rm) setTimeout(async () => {
      const ch = opt.autoChar || '安'; const { HZ: data } = await import('./hz_data.js');
      const line = data.split('\n').find(l => l[0] === ch), B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      const s = line.slice(1), n = s.length / 10; let t = performance.now();
      for (let i = 0; i < n; i++) { const st = []; for (let k = 0; k < 5; k++) { const o = (i * 5 + k) * 2; t += 40; st.push([S * (.12 + .76 * B.indexOf(s[o]) / 63), S * (.12 + .76 * B.indexOf(s[o + 1]) / 63), t, S * (.03 + .02 * Math.sin(k))]); } strokes.push(st); }
      redraw(); ok.disabled = false; await sleep(ui.rm ? 10 : 900); ok.click();
    }, ui.rm ? 10 : 1200);
  });
}

// 识别 + 拆字 + 笔迹 → 一张纸的 HTML 和先生要说的一句
export async function read(res, topic, o = {}) {
  const C = WX.CEZI;
  // 挑好了字再写：字是已知的，不用认（不会认错）
  const r = o.ch ? { ch: o.ch, conf: 1 } : await HZ.recognize(res.strokes);
  const an = HZ.analyze(res.strokes, res.size);
  const { DEC, RAD } = await import('./hz_dec.js');
  const ch = r.ch || '一';
  const dec = DEC[ch] || '';
  const idc = /^[⿰-⿻]/.test(dec) ? dec[0] : '';
  const parts = idc ? [...dec.slice(1)].filter(x => !/[⿰-⿻？]/.test(x)) : [];
  const seen = new Set(), lines = [];
  const pos = idc === '⿰' || idc === '⿲' ? ['左边', '中间', '右边'] : idc === '⿱' || idc === '⿳' ? ['上头', '中间', '底下'] : ['外头', '里头', '里头'];
  parts.forEach((p, i) => { const m = C.comp[p]; if (m && !seen.has(m[0])) { seen.add(m[0]); lines.push(`${pos[parts.length === 2 && i === 1 ? 2 : Math.min(i, 2)]}是「${esc(p)}」——${esc(m[1])}。`); } });
  const rad = RAD[ch]; if (!lines.length && rad && C.comp[rad]) lines.push(`部首是「${esc(rad)}」——${esc(C.comp[rad][1])}。`);
  const nStroke = (await import('./hz_data.js')).HZ.split('\n').find(l => l[0] === ch)?.length;
  const n = nStroke ? (nStroke - 1) / 10 : res.strokes.length;
  const hand = [];
  if (an) {
    const lv = an.hard < -.45 ? 0 : an.hard < -.15 ? 1 : an.hard <= .15 ? 2 : an.hard <= .45 ? 3 : 4;
    hand.push(C.hand[lv]);
    if (an.size > .8) hand.push(C.big); else if (an.size < .42) hand.push(C.small);
    if (an.slant > 5) hand.push(C.up); else if (an.slant < -5) hand.push(C.down);
    if (an.speed > 3.2) hand.push(C.fast); else if (an.speed < .75) hand.push(C.slow);
    if (an.shake > .5) hand.push(C.shake);
  }
  const open = (r.conf > .25 ? C.sure : C.unsure).replaceAll('{c}', ch);
  const html = `<h4>测 字</h4>
    <div class="cz"><img src="${res.img}" alt=""><b>${esc(ch)}</b></div>
    <p>${esc(open)}</p>
    <h5>拆字</h5><p>${esc(C.struct[idc] ?? C.struct[''])}</p>${lines.map(l => `<p>${l}</p>`).join('')}
    <p>${esc((n % 2 ? C.odd : C.even).replace('{n}', n))}</p>
    <h5>看笔</h5>${hand.map(h => `<p>${esc(h)}</p>`).join('')}
    <h5>断</h5><p>${esc(C.topic[topic?.k] || C.topic['心事'])}</p>
    <div class="poem" style="margin-top:1em">${esc(pick(C.gatha))}</div>
    <span class="seal">相馆 · 测字</span>`;
  // 拆开的几段，给相馆"八字 + 测字"合成一张帖用
  const sec = {
    head: `<div class="cz"><img src="${res.img}" alt=""><b>${esc(ch)}</b></div><p>${esc(open)}</p>`,
    struct: `<p>${esc(C.struct[idc] ?? C.struct[''])}</p>${lines.map(l => `<p>${l}</p>`).join('')}<p>${esc((n % 2 ? C.odd : C.even).replace('{n}', n))}</p>`,
    hand: hand.map(h => `<p>${esc(h)}</p>`).join(''),
    close: C.topic[topic?.k] || C.topic['心事'],
  };
  return { ch, html, open, sure: r.conf > .25, an, sec };
}
