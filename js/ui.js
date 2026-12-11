// 界面层：对话面板（打字、点任意处推进、配音、表情）、选项、标题卡、遮幕、字幕、纸张（折痕展开、可滚动）、表单
import { renderPanel } from './panels.js';
import * as A from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class Abort extends Error { }

export const THEME = {
  gate: { c: ['#ffcf7a', '#fff1cc', '#5a3a10'], panel: 'lotus', persona: 'amber' },
  hall: { c: ['#ffd27a', '#fff3cf', '#6b4a12'], panel: 'lotus', persona: 'gold' },
  dadian: { c: ['#ffd27a', '#fff3cf', '#6b4a12'], panel: 'lotus', persona: 'gold', who: '知竹' },
  xiang: { c: ['#ff9a3c', '#ffe0b0', '#5a2a08'], panel: 'luopan', persona: 'amber', who: '玄微先生' },
  mazu: { c: ['#ff5a36', '#ffc29a', '#5a0f08'], panel: 'wave', persona: 'vermilion', who: '丸嬷' },
  xing: { c: ['#8fb8ff', '#e6eeff', '#16205a'], panel: 'D', persona: 'star', who: '夜鹭' },
};

// 纸的底图：一开始就拉下来解码好，纸出来时底图一定先在（不再先出字后出纸）
const PAPERS = ['img/pp_plain_t.jpg', 'img/pp_plain_m.jpg', 'img/pp_plain_b.jpg', 'img/paper_qian.jpg'];
const PSC = { xiang: 1, mazu: 1, xing: 1 }; // 这三处用各自场景的纸（大殿仍是灵签纸 + 原解签纸）
const ldImg = src => new Promise(r => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(r, r) : r()); i.onerror = r; i.src = src; });
const pCache = {};
const paperFor = k => PSC[k] ? (pCache[k] ||= Promise.all(['t', 'm', 'b'].map(x => ldImg(`img/pp_${k}_${x}.jpg`)).concat(ldImg(`img/paper_${k}.jpg`)))) : Promise.resolve();
const paperReady = Promise.all(PAPERS.map(src => new Promise(r => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(r, r) : r()); i.onerror = r; i.src = src; })));
// 墨字：把纸上的字拆成一个个 <i class="k">，按顺序一个个"洇"出来。
// 一张纸分几折时每折各有一份同样的内容，按同一顺序编号，所以几份会同步显出
const fr = x => x - Math.floor(x);
function inkify(root) {
  let k = 0;
  const walk = n => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) {
        const t = c.nodeValue; if (!t.trim()) continue;
        const f = document.createDocumentFragment();
        for (const ch of t) {
          if (/\s/.test(ch)) { f.appendChild(document.createTextNode(ch)); continue; }
          const i = document.createElement('i'); i.className = 'k'; i.style.setProperty('--k', k); i.style.setProperty('--o', (.84 + .16 * fr(Math.sin(k * 12.9898) * 43758.5453)).toFixed(2));
          i.textContent = ch; f.appendChild(i); k++;
        }
        c.replaceWith(f);
      } else if (c.nodeType === 1 && !c.classList.contains('noink') && !c.classList.contains('gz') && !c.classList.contains('seal') && c.tagName !== 'IMG' && c.tagName.toLowerCase() !== 'svg') walk(c);
    }
  };
  walk(root); return k;
}

export function createUI(E, stage) {
  const pnl = $('#pnl'), cho = $('#cho'), layer = $('#ui'), veilEl = $('#veil'), ttl = $('#ttl'), sub = $('#sub');
  const QS = new URLSearchParams(location.search);
  const rm = QS.has('rm'); // 测试：减少动画等待
  const auto = QS.has('auto'); // 测试：自动点下一步、自动选
  const picks = (QS.get('pick') || '').split(',').filter(x => x !== '').map(Number);
  if (rm) stage.classList.add('rm');
  let run = 0; // 每次"回中堂"等打断时加一，旧流程自动作废
  const guard = id => { if (id !== run) throw new Abort(); };

  // ── 点任意处 ──
  const taps = new Set();
  stage.addEventListener('pointerup', e => {
    if (e.target.closest('.opt,.form,.sheet,#bar,.modal,#skip,.tc,#boot,.quick,.pay,.qbar,.cezi')) return;
    taps.forEach(f => f(e));
  });
  const tap = () => new Promise(res => { const f = e => { taps.delete(f); res(e); }; taps.add(f); if (auto) setTimeout(() => { if (taps.has(f)) f(null); }, 900); });
  // 监听任意一次点击（不消耗），返回取消函数
  const listen = f => { taps.add(f); return () => taps.delete(f); };
  // 对话框停靠高度（离底部的比例）：中堂放低，露出地上的罗盘
  let dockF = .21;
  const dock = f => { const top = f === 'top'; stage.classList.toggle('dockTop', top); dockF = top ? .21 : f ?? .21; $('#pnl').style.setProperty('--dock', (dockF * 100) + '%'); };
  const tapOrWait = ms => new Promise(res => { if (auto) ms = Math.min(ms, 900); let done = false; const f = () => { if (done) return; done = true; taps.delete(f); res('tap'); }; taps.add(f); setTimeout(() => { if (!done) { done = true; taps.delete(f); res('auto'); } }, ms); });

  // ── 主题 ──
  let theme = 'gate', panelScheme = null;
  function setTheme(k) {
    theme = k; paperFor(k); const t = THEME[k];
    ['--c', '--c2', '--c3'].forEach((v, i) => document.documentElement.style.setProperty(v, t.c[i]));
    if (t.persona) E.persona(t.persona);
  }

  // ── 表情 ──
  let faceKey = null, face = null; // faceKey: 当前人物场景（例如 'xiang'），有表情图才换
  const FACES = { dadian: 1, xiang: 1, xing: 1, mazu: 1 };
  function personScene(k) { faceKey = k; face = 'def'; }
  function noPerson() { faceKey = null; face = null; }
  function setFace(f) { if (!faceKey || !FACES[faceKey] || face === f) return; face = f; E.setImage(`img/${faceKey}_${f}.jpg${faceKey === 'mazu' && f === 'def' ? '?r6' : f !== 'def' && faceKey !== 'mazu' ? '?r11' : ''}`, .35); }

  // ── 对话 ──
  let typer = 0, sayN = 0;
  async function say(who, text, o = {}) {
    const id = run; const my = ++sayN;
    cho.innerHTML = '';
    const scheme = o.panel || THEME[theme].panel;
    pnl.querySelector('.nm').textContent = who || '';
    const tx = pnl.querySelector('.tx'); tx.innerHTML = '';
    pnl.classList.remove('done', 'hide', 'wait');
    if (panelScheme !== scheme || !pnl.classList.contains('in')) { renderPanel(pnl, scheme); panelScheme = scheme; }
    const t0 = performance.now(); const dur = o.voice ? A.voice(o.voice) : null;
    if (o.face !== false) setFace(o.face || 'talk');
    // 打字：按字出现（保留简单的 <em> 标记）
    const parts = String(text).split(/(<em>.*?<\/em>|<span class="sm">.*?<\/span>)/);
    const cur = document.createElement('span'); cur.className = 'cur';
    let skip = false; const sk = () => { skip = true; }; taps.add(sk);
    const speed = rm ? 0 : (o.speed || 52);
    for (const p of parts) {
      if (!p) continue;
      if (my !== sayN) break;
      if (p.startsWith('<')) { const t = document.createElement('template'); t.innerHTML = p; const node = t.content.firstChild; const full = node.textContent; node.textContent = ''; tx.appendChild(node); for (const ch of full) { if (my !== sayN) break; node.textContent += ch; if (!skip && speed) await sleep(speed); } }
      else { const node = document.createTextNode(''); tx.appendChild(node); for (const ch of p) { if (my !== sayN) break; node.textContent += ch; tx.appendChild(cur); if (!skip && speed) await sleep(ch.match(/[，。？！；：…—]/) ? speed * 4 : speed); } }
      if (id !== run || my !== sayN) break;
    }
    taps.delete(sk); if (my !== sayN) return; cur.remove();
    guard(id);
    pnl.classList.add('done');
    if (o.face !== false) setFace(o.after || 'def');
    if (o.wait === false) return;
    pnl.classList.add('wait');
    // 有配音时，等配音说完再允许自动推进；点一下随时推进
    await sleep(rm ? 0 : 250);
    // 自动推进时至少等配音念完（潮汕话句子较长）
    if (o.auto) { const d = dur ? await dur : null; const left = d ? d * 1000 - (performance.now() - t0) + 450 : 0; await tapOrWait(Math.max(o.auto, left)); } else await tap();
    if (my === sayN) pnl.classList.remove('wait');
    guard(id);
    A.synth.tick(.12, 1800);
  }
  function hush() { pnl.classList.add('hide'); cho.innerHTML = ''; pnl.style.bottom = ''; }
  // 说一句就收：不挡住接下来的动作
  function brief(who, text, ms = 2600, o = {}) {
    const p = say(who, text, { ...o, wait: false }); const n = sayN;
    p.then(() => setTimeout(() => { if (n === sayN) pnl.classList.add('hide'); }, rm ? 0 : ms)).catch(() => { });
    return p;
  }

  // ── 选项（无边框，按下有明显反馈 + 火花）──
  function sparks(x, y, n = 14) {
    const r = stage.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'); s.className = 'spark';
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 60;
      s.style.left = (x - r.left) + 'px'; s.style.top = (y - r.top) + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d - 10 + 'px');
      stage.appendChild(s); setTimeout(() => s.remove(), 900);
    }
  }
  function choose(opts, o = {}) {
    const id = run;
    cho.className = o.grid ? 'grid' : '';
    cho.innerHTML = '';
    const btns = opts.map((t, i) => {
      const b = document.createElement('button'); b.className = 'opt';
      const [main, small] = Array.isArray(t) ? t : [t];
      b.innerHTML = esc(main) + (small ? `<small>${esc(small)}</small>` : '');
      cho.appendChild(b); setTimeout(() => b.classList.add('on'), 80 + i * (rm ? 0 : 110)); return b;
    });
    // 选项放在对话框下方；放不下就把对话框往上抬
    const H = stage.clientHeight, pad = H * .03;
    if (o.top != null) cho.style.bottom = o.top;
    else {
      cho.style.bottom = pad + 'px';
      const need = cho.offsetHeight + pad + 10, base = H * dockF;
      pnl.style.bottom = need > base && !pnl.classList.contains('hide') ? need + 'px' : '';
    }
    if (auto) setTimeout(() => { const i = picks.length ? picks.shift() : (o.autoPick ?? 0); btns[Math.min(i, btns.length - 1)]?.click(); }, 700);
    return new Promise((res, rej) => {
      btns.forEach((b, i) => b.addEventListener('click', e => {
        if (id !== run) return rej(new Abort());
        if (cho.dataset.busy) return; cho.dataset.busy = 1;
        b.classList.add('press'); sparks(e.clientX, e.clientY); A.synth.glint(.08, 1568); A.hit('tap', { vol: .5 });
        btns.forEach(x => x !== b && x.classList.add('gone'));
        setTimeout(() => b.classList.add('pick'), 120);
        setTimeout(() => { cho.innerHTML = ''; cho.style.bottom = ''; pnl.style.bottom = ''; delete cho.dataset.busy; res(i); }, rm ? 0 : 650);
      }));
    });
  }

  // ── 遮幕、标题、字幕 ──
  async function veil(fn, kind = 'dark', ms = 750) {
    veilEl.className = kind === 'white' ? 'white' : '';
    requestAnimationFrame(() => veilEl.classList.add('on'));
    await sleep(rm ? 30 : ms); if (fn) await fn(); await sleep(rm ? 30 : 200);
    veilEl.classList.remove('on'); await sleep(rm ? 30 : 500);
  }
  async function title(big, small, ms = 2600) {
    ttl.innerHTML = `<div class="t"><b>${esc(big)}</b>${small ? `<i>${esc(small)}</i>` : ''}</div>`;
    const t = ttl.firstChild; requestAnimationFrame(() => t.classList.add('on'));
    await sleep(rm ? 50 : ms); t.classList.remove('on'); await sleep(rm ? 30 : 1200); t.remove();
  }
  function showSub(lines) { // lines: [[text, small?]]
    sub.innerHTML = ''; let el = null;
    return {
      set(i) {
        if (el) { const o = el; o.classList.remove('on'); setTimeout(() => o.remove(), 500); el = null; }
        if (i < 0 || !lines[i]) return;
        el = document.createElement('div'); el.className = 'ln';
        el.innerHTML = esc(lines[i][0]) + (lines[i][1] ? `<small>${esc(lines[i][1])}</small>` : '');
        sub.appendChild(el); requestAnimationFrame(() => el && el.classList.add('on'));
      },
      clear() { sub.innerHTML = ''; },
    };
  }

  // ── 纸 ──
  // 构建：sheet(papers[], acts[]) ；每张纸 {cls, html, folds} ；返回 {el, open(), close(), wait()}
  const deck = (top) => { // 毛边：随机锯齿 SVG
    let d = top ? 'M0,14 ' : 'M0,0 L100,0 '; const n = 60;
    const pts = []; for (let i = 0; i <= n; i++) pts.push([i * 100 / n, (top ? 2 : 1) + Math.random() * 9]);
    if (top) { d += pts.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' L100,14 Z'; }
    else { d = 'M0,0 L100,0 ' + pts.reverse().map(p => `L${p[0].toFixed(1)},${(14 - p[1]).toFixed(1)}`).join(' ') + ' Z'; d = 'M0,0 L100,0 L100,' + (14 - pts[0][1]).toFixed(1) + ' ' + pts.map(p => `L${p[0].toFixed(1)},${(14 - p[1]).toFixed(1)}`).join(' ') + ' Z'; }
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 14' preserveAspectRatio='none'><path d='${d}' fill='black'/></svg>`)}")`;
  };
  function sheet(papers, acts = []) {
    const el = document.createElement('div'); el.className = 'sheet';
    el.style.setProperty('--deckT', deck(true)); el.style.setProperty('--deckB', deck(false));
    const built = papers.map(p => {
      const pp = document.createElement('div'); pp.className = 'paper deckle ' + (p.cls || '');
      const folds = p.folds || 3;
      // 一张纸切成几段折页：每段显示整张纸的一部分（用同一内容 + clip）
      pp.innerHTML = `<div class="probe face" style="visibility:hidden;position:absolute;left:0;right:0">${p.html}</div>`;
      el.appendChild(pp);
      return { pp, p, folds };
    });
    const actBox = document.createElement('div'); actBox.className = 'acts'; el.appendChild(actBox);
    if (PSC[theme]) el.dataset.sc = theme; const scReady = Promise.all([paperFor(theme), ...papers.flatMap(p => (p.pre || []).map(ldImg))]);
    layer.appendChild(el);
    // 量出高度后再切段
    built.forEach(({ pp, p, folds }) => {
      const probe = pp.querySelector('.probe'); const H = probe.offsetHeight; probe.remove();
      const segH = H / folds;
      pp.style.height = H + 'px';
      for (let i = 0; i < folds; i++) {
        const f = document.createElement('div'); f.className = 'fold';
        f.style.height = segH + 'px'; f.style.overflow = 'hidden';
        f.innerHTML = `<div class="face" style="height:${H}px;margin-top:${-i * segH}px">${p.html}</div><div class="sh"></div>`;
        if (i) { const c = document.createElement('div'); c.className = 'crease'; c.style.top = (i * segH) + 'px'; pp.appendChild(c); }
        pp.appendChild(f);
      }
      // 初始：只露第一段，其余段折在上方（背面朝人，看不见），展开时一段段翻下来
      const fs = [...pp.querySelectorAll('.fold')];
      if (p.ink !== false) { let n = 0; fs.forEach(f => { n = inkify(f.querySelector('.face')); }); pp._ink = n; pp.classList.add('inky'); pp.style.setProperty('--n', n); }
      // 卷轴展开（第六轮用户选 B）：整张纸先收成中间一条线，两根轴往上下滚开
      pp.querySelectorAll('.crease').forEach(c => c.remove());
      // 第十轮：所有纸张都用灵粒聚成（和锦囊一样），粒子颜色跟场景走
      pp.dataset.anim = p.anim || theme; pp.style.opacity = 0;
      pp._folds = fs; pp._H = H; pp._segH = segH;
    });
    const papersEl = built.map(b => b.pp);
    // 字一个个显出来；点一下就全部显出
    async function ink(pp) {
      const N = pp._ink || 0; if (!N || pp._inked) return; pp._inked = true;
      const sp = rm ? .001 : Math.min(.05, Math.max(.014, 5 / N));
      pp.style.setProperty('--sp', sp + 's');
      pp.classList.add('ink');
      A.play('write', { vol: .22, dur: Math.min(2.5, N * sp) });
      await new Promise(res => {
        let done = false; const fin = () => { if (done) return; done = true; stage.removeEventListener('pointerdown', skip, true); res(); };
        const skip = e => { if (e.target.closest('.opt,#bar')) return; pp.classList.add('inkNow'); setTimeout(fin, 350); };
        stage.addEventListener('pointerdown', skip, true);
        setTimeout(fin, (N * sp + .75) * 1000);
      });
    }
    // 锦囊纸条：四个场景各自的出场方式
    const tween = (D, f, ease = x => x) => new Promise(res => { if (rm) { f(1); return res(); } const t0 = performance.now(); const st = () => { const q = Math.min(1, (performance.now() - t0) / D); f(ease(q)); if (q < 1) requestAnimationFrame(st); else res(); }; requestAnimationFrame(st); });
    const eo3 = x => 1 - Math.pow(1 - x, 3), eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    // 锦囊纸条（第九轮）：灵粒从四周旋进来，聚成一张小纸条，纸从光里显出来；四个场景粒子颜色不同
    const PCOL = { dadian: ['255,214,200', '255,190,120'], xiang: ['230,240,190', '255,214,130'], mazu: ['255,200,160', '170,230,225'], xing: ['220,225,255', '170,170,255'] };
    async function motes(pp, k) {
      const sr = stage.getBoundingClientRect(), r = pp.getBoundingClientRect();
      const W = sr.width, H = sr.height, dpr = Math.min(2, devicePixelRatio || 1);
      const cv = document.createElement('canvas'); cv.className = 'motes'; cv.width = W * dpr; cv.height = H * dpr; layer.appendChild(cv);
      const g = cv.getContext('2d'); g.scale(dpr, dpr);
      const x0 = r.left - sr.left, y0 = r.top - sr.top, rw = r.width, rh = Math.min(r.height, H - y0);
      const cx = x0 + rw / 2, cy = y0 + rh / 2, R0 = Math.hypot(W, H) * .55, col = PCOL[k] || PCOL.dadian;
      const N = rm ? 10 : 1100, P = [];
      for (let i = 0; i < N; i++) {
        const edge = Math.random() < .35; let tx, ty;
        if (edge) { const e = Math.random() * 2 * (rw + rh); tx = e < rw ? x0 + e : e < rw + rh ? x0 + rw : e < 2 * rw + rh ? x0 + rw - (e - rw - rh) : x0; ty = e < rw ? y0 : e < rw + rh ? y0 + (e - rw) : e < 2 * rw + rh ? y0 + rh : y0 + rh - (e - 2 * rw - rh); }
        else { tx = x0 + Math.random() * rw; ty = y0 + Math.random() * rh; }
        const a = Math.random() * 6.283, rr = R0 * (.45 + Math.random() * .6);
        P.push({ sx: cx + Math.cos(a) * rr, sy: cy + Math.sin(a) * rr * .8, tx, ty, d: Math.random() * .7 + (ty - y0) / rh * .25, sz: .6 + Math.random() * 1.6, c: col[Math.random() < .7 ? 0 : 1], sw: (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .8), ph: Math.random() * 6.283 });
      }
      pp.style.transition = 'none'; pp.style.opacity = 0; pp.style.filter = 'blur(10px) brightness(1.8)'; pp.style.transform = 'scale(.94)';
      A.synth.whoosh && A.synth.whoosh(1.1, .12); A.synth.glint(.07, 1568);
      A.play('paper', { vol: .45, rate: 1.1, delay: 1.2 });
      const T = rm ? .05 : 2.9, t0 = performance.now();
      const ee = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      await new Promise(res => {
        const st = () => {
          const t = (performance.now() - t0) / 1000;
          g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
          for (const p of P) {
            const q = Math.min(1, Math.max(0, (t - p.d) / 1.35)), e = ee(q);
            if (q <= 0) continue;
            const sw = (1 - e) * p.sw, dx = p.tx - p.sx, dy = p.ty - p.sy;
            const x = p.sx + dx * e - dy * sw * .35, y = p.sy + dy * e + dx * sw * .35;
            const fade = t > 2.05 ? Math.max(0, 1 - (t - 2.05) / .8) : 1;
            const al = Math.min(1, q * 3) * fade * (.55 + .45 * Math.sin(t * 9 + p.ph));
            if (al <= .01) continue;
            g.fillStyle = `rgba(${p.c},${al.toFixed(3)})`; g.beginPath(); g.arc(x, y, p.sz * (1 + (1 - e) * .6), 0, 6.283); g.fill();
          }
          const v = Math.min(1, Math.max(0, (t - 1.15) / 1.1)), ve = v * v * (3 - 2 * v);
          pp.style.opacity = ve; pp.style.filter = `blur(${(10 * (1 - ve)).toFixed(2)}px) brightness(${(1 + .8 * (1 - ve)).toFixed(3)})`; pp.style.transform = `scale(${(.94 + .06 * ve).toFixed(4)})`;
          if (t < T) requestAnimationFrame(st); else res();
        };
        requestAnimationFrame(st);
      });
      cv.remove(); pp.style.filter = ''; pp.style.transform = ''; pp.style.opacity = 1;
    }
    const ANIM = new Proxy({}, { get: (_, k) => pp => motes(pp, k) });
    async function open(i = 0, o = {}) {
      const pp = papersEl[i]; if (!pp) return;
      await Promise.race([Promise.all([paperReady, scReady]), sleep(2500)]);
      if (pp.dataset.anim) { await ANIM[pp.dataset.anim](pp); await sleep(rm ? 30 : 200); if (o.ink !== false) await ink(pp); return; }
      const H = pp.offsetHeight, top = pp.offsetTop, vh = el.clientHeight;
      // 从纸中线卷开；纸比屏幕高时，从屏幕里看得见的位置开始
      const c = Math.max(40, Math.min(H / 2, vh * .45 - (top - el.scrollTop)));
      const rods = [0, 1].map(() => { const r = document.createElement('div'); r.className = 'rod'; r.style.left = (pp.offsetLeft - pp.offsetWidth * .035) + 'px'; r.style.width = (pp.offsetWidth * 1.07) + 'px'; el.appendChild(r); return r; });
      const set = q => {
        const a = c * (1 - q), b = (H - c) * (1 - q);
        pp.style.clipPath = `inset(${a}px -6% ${b}px -6%)`;
        rods[0].style.top = (top + c - c * q - 8) + 'px'; rods[1].style.top = (top + c + (H - c) * q - 8) + 'px';
      };
      set(0); pp.style.transition = 'opacity .35s'; rods.forEach(r => { r.style.opacity = 0; r.style.transition = 'opacity .35s'; });
      requestAnimationFrame(() => { pp.style.opacity = 1; rods.forEach(r => r.style.opacity = 1); });
      A.play('paper', { vol: .7, rate: .9 + Math.random() * .2 });
      await sleep(rm ? 20 : 320);
      A.play('page0', { vol: .45, rate: .8 + Math.random() * .2, delay: .1 });
      const D = rm ? 30 : Math.min(2100, 1150 + H * .45), t0 = performance.now();
      const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      await new Promise(res => { const step = () => { const q = Math.min(1, (performance.now() - t0) / D); set(eio(q)); if (q < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
      pp.style.clipPath = 'none';
      rods.forEach(r => { r.style.transition = 'opacity .6s'; r.style.opacity = 0; setTimeout(() => r.remove(), 700); });
      await sleep(rm ? 30 : 250);
      if (o.ink !== false) await ink(pp);
    }
    function addActs(list) {
      actBox.innerHTML = '';
      return new Promise(res => list.forEach((t, i) => {
        const b = document.createElement('button'); b.className = 'opt on'; const [m, s] = Array.isArray(t) ? t : [t];
        b.innerHTML = esc(m) + (s ? `<small>${esc(s)}</small>` : ''); actBox.appendChild(b);
        b.onclick = e => { b.classList.add('press'); sparks(e.clientX, e.clientY); A.synth.glint(.08, 1568); setTimeout(() => res(i), rm ? 0 : 380); };
        if (auto && i === 0) setTimeout(() => b.click(), 2500);
      }));
    }
    async function close() { el.style.transition = 'opacity .7s, filter .7s'; el.style.opacity = 0; el.style.filter = 'blur(6px)'; A.play('paper', { vol: .4, rate: 1.2 }); await sleep(rm ? 30 : 700); el.remove(); }
    // 纸的世界坐标（给粒子用）：返回屏幕中心的 uv
    function uvOf(i = 0) { const r = papersEl[i].getBoundingClientRect(), s = stage.getBoundingClientRect(); return [(r.left + r.width / 2 - s.left) / s.width, (r.top + Math.min(r.height, s.height * .6) / 2 - s.top) / s.height]; }
    return { el, papers: papersEl, open, ink: i => ink(papersEl[i]), close, addActs, uvOf };
  }

  // 墨字浮标
  function inkTag(html, x, y) {
    const t = document.createElement('div'); t.className = 'inkTag'; t.innerHTML = html.replace(/(^|>)([^<]+)/g, (m, a, x) => a + [...x].map(c => `<i>${c}</i>`).join('')); t.style.left = x + 'px'; t.style.top = y + 'px';
    layer.appendChild(t); requestAnimationFrame(() => t.classList.add('on'));
    return { el: t, async remove() { t.classList.remove('on'); await sleep(900); t.remove(); }, move(x, y) { t.style.left = x + 'px'; t.style.top = y + 'px'; } };
  }

  function modal(html, btn = '好') {
    return new Promise(res => {
      const m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = `<div class="box">${html}<button class="opt on">${esc(btn)}</button></div>`;
      stage.appendChild(m); m.querySelector('.opt').onclick = () => { m.remove(); res(); };
    });
  }

  return {
    get run() { return run; }, newRun() { run++; cho.innerHTML = ''; layer.innerHTML = ''; hush(); sub.innerHTML = ''; ttl.innerHTML = ''; return run; }, guard,
    tap, tapOrWait, listen, dock, setTheme, get theme() { return theme; }, personScene, noPerson, setFace,
    say, brief, hush, choose, sparks, auto, veil, title, showSub, sheet, inkTag, modal, layer, stage, rm,
  };
}
