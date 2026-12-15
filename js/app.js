// 问心阁 · 完整版（不接 AI）：开场 → 中堂分流 → 四个场景（大殿求签 / 妈祖庙掷杯 / 相馆八字 / 星殿星盘塔罗）→ 锦囊 → 添灯 → 回中堂
import { createSpirit } from './engine.js';
import { createUI, sleep, esc, Abort, THEME } from './ui.js';
import * as A from './audio.js';
import * as CZ from './cezi.js';
import * as R from './rites.js';
import { tarot, preloadTarot } from './tarot.js';
import { preload as preloadGLB } from './glb.js';

// 2.0：原来这里用了顶层 await（老一点的安卓/华为浏览器不认，整页卡在“载入中”）。现在整段包进 main()，打包成普通脚本也能跑。
(async function main() {

const $ = s => document.querySelector(s);
const stage = $('#stage');
let E;
try { E = await createSpirit($('#gl')); } catch (e) { window.__wxgFatal?.(e, 'webgl'); return; }
const ui = createUI(E, stage);
window.__E = E; window.__ui = ui;
const rnd = Math.random, pick = a => a[(rnd() * a.length) | 0];
const pad2 = n => String(n).padStart(2, '0');

// ── 场景图 ──
const BIG = new Set(['hall', 'hall_dadian', 'hall_xiang', 'hall_mazu', 'hall_xing', 'dadian_cu', 'xiang_cu', 'mazu_cu', 'xing_cu']);
const BUST = { mazu_def: '?r6', ...Object.fromEntries(['dadian', 'xiang', 'xing'].flatMap(k => ['talk', 'lis', 'grave'].map(f => [k + '_' + f, '?r11']))) }; // 换过内容的图：加参数绕开旧缓存
const SC = (name, depth) => ({ img: `img/${name}.jpg${BUST[name] || ''}`, depth: `img/d/${depth || name}.jpg`, w: BIG.has(name) ? 768 : 608, h: BIG.has(name) ? 1376 : 1088 });
async function scene(name, o = {}) { E.lookK = o.still ? 0 : 1; R.setGrade(name.split('_')[0]); await E.setScene(SC(name, o.depth), { fade: o.fade ?? 0, keepLights: o.keepLights, keepSprites: o.keepSprites }); }

// ── 四个场景的设定 ──
const K = {
  dadian: {
    name: '大殿', when: '清晨', fit: '心里有事，又不想说出口的人', how: '求一支观音灵签', who: '知竹', hall: [.161, .44],
    amb: [['amb_dadian', .5], ['amb_bowl', .1]],
    door: { knock: [.35, .49], leaves: [[.055, .135, .5, .925, 'l'], [.5, .135, .945, .925, 'r']], light: [.5, .52], color: '#ffd9a0' },
    lamp: { model: 'lamp_dadian', light: [.894, .432], color: '#ffbf70', name: '莲花灯', where: '观音像前' },
    subs: [[2.8, 5.5, '百首灵签一筒盛'], [5.7, 8.5, '雪夜山门落小僧'], [8.6, 11.5, '合掌摇签双筊定'], [11.7, 15, '签诗我念你来听']], // 2.2：按音轨实测的四句起止重对（原来后三句晚 0.3–0.9 秒）
  },
  xiang: {
    name: '相馆', when: '午后', fit: '站在岔路口、想把来龙去脉看清的人', how: '测一个字，细细说', who: '玄微先生', hall: [.385, .45],
    amb: [['amb_xiang', .5]],
    door: { knock: [.585, .565], leaves: [[.215, .11, .585, .935, 'l'], [.585, .11, .955, .935, 'r']], light: [.585, .5], color: '#ffc27a', handScale: .19 },
    lamp: { model: 'lamp_xiang', light: [.068, .44], color: '#ffd28a', name: '书灯', where: '先生的书案上' },
    subs: [[.5, 3.1, '四柱排开命几行'], [3.8, 6.8, '拆来一字见端详'], [7.5, 10.6, '掌中纹路眉间色'], [11.6, 15, '江湖墨镜廿年霜']],
  },
  mazu: {
    name: '妈祖庙', when: '黄昏', fit: '想要一句痛快"行不行"的人', how: '掷圣杯，一到九杯随你', who: '丸嬷', hall: [.616, .45],
    amb: [['amb_mazu', .45], ['amb_gull', .14]],
    door: { knock: [.47, .6], leaves: [[.145, .33, .5, .945, 'l'], [.5, .33, .855, .945, 'r']], light: [.5, .62], color: '#ffb070' },
    lamp: { model: 'lamp_mazu', light: [.235, .44], color: '#ff9a50', name: '浪灯', where: '妈祖像前' },
    subs: [[.44, 3.4, '风雨守灯等船归', '（潮汕话）'], [4.3, 7, '捶丸四十鬓边灰'], [8.1, 10.75, '一平一凸是圣杯'], [11.8, 14.5, '妈祖点头掷三回']],
  },
  xing: {
    name: '星殿', when: '夜', fit: '睡不着、想抬头看看天的人', how: '排星盘，抽三张塔罗', who: '夜鹭', hall: [.84, .44],
    amb: [['amb_xing', .45], ['amb_fire', .08]],
    door: { knock: [.5, .5], leaves: [[.08, .1, .5, .97, 'l'], [.5, .1, .92, .97, 'r']], light: [.5, .5], color: '#9fc0ff', arch: .42, archC: [.5, .335], glow: 2.2 },
    lamp: { model: 'lamp_xing', light: [.62, .17], color: '#a8c8ff', name: '星灯', where: '星殿穹顶下' },
    subs: [[.2, 3, '恒河月色刺桐潮'], [3.8, 6.7, '大漠长风海路遥'], [7.9, 10.5, '生辰排作星盘看'], [11.4, 15, '再抽塔罗问今宵']],
  },
};
const ORDER = ['dadian', 'xiang', 'mazu', 'xing'];

// ── 本地记录：今天进过哪扇门、点过几盏灯 ──
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('wxg_' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wxg_' + k, JSON.stringify(v)); } catch (e) { } } };
const today = () => new Date().toDateString();
const visited = () => { const v = store.get('lit', {}); return v.day === today() ? v.list : []; };
const markVisited = k => { const l = visited(); if (!l.includes(k)) l.push(k); store.set('lit', { day: today(), list: l }); };
// 供过灯的门：按档位亮 1 / 7 / 30 天
const litDoors = () => { const m = store.get('lampUntil', {}); return ORDER.filter(k => m[k] > Date.now()); };
function lampUntil(k, days) { const m = store.get('lampUntil', {}); const t = Math.max(m[k] || 0, Date.now()) + days * 864e5; m[k] = t; store.set('lampUntil', m); return new Date(t); }
// 走完过一次完整流程，就开放"直达"
const markDone = k => { const l = store.get('done', []); if (!l.includes(k)) { l.push(k); store.set('done', l); } };
const quickOpen = () => true; // 第五轮：中堂左上角一直有「快速直达」
function quickBtn(show) { $('#bQuick').hidden = !(show && quickOpen()); }
// 少重复：最近出过的不再出（记在本机）
function pickFresh(key, n, keep) {
  const rec = store.get('rec_' + key, []); keep = Math.min(keep ?? Math.ceil(n * .6), n - 1);
  let pool = [...Array(n).keys()].filter(i => !rec.includes(i)); if (!pool.length) pool = [...Array(n).keys()];
  const i = pick(pool); rec.push(i); while (rec.length > keep) rec.shift(); store.set('rec_' + key, rec); return i;
}
// 锦囊：先挑和所问之事对得上的，其次通用的；最近给过的不再给
function pickKit(k, topic) {
  const L = WX.KITS[k], rec = store.get('rec_kit_' + k, []), all = L.map((_, i) => i);
  const ok = i => !rec.includes(i);
  const match = all.filter(i => topic && L[i][0] === topic.k && ok(i)), gen = all.filter(i => !L[i][0] && ok(i));
  let i = match.length && (rnd() < .75 || !gen.length) ? pick(match) : gen.length ? pick(gen) : pick(all.filter(ok).length ? all.filter(ok) : all);
  rec.push(i); while (rec.length > 4) rec.shift(); store.set('rec_kit_' + k, rec);
  return L[i][1];
}

// 签簿、杯帖里吓人的字，换成不吓人的说法
const soft = v => WX.SOFT.reduce((t, [r, x]) => t.replace(r, x), String(v));

// ═════════ 启动 ═════════
const IMG_FIRST = ['hall'];
async function boot() {
  const bar = $('#bootBar'), go = $('#bootGo');
  const list = IMG_FIRST.flatMap(n => [`img/${n}.jpg`, `img/d/${n}.jpg`]).concat(['img/hall_glow.png']);
  let n = 0;
  // 2.0：每一步都有超时，任何一个资源失败或卡住，都照样往下走，不会停在“载入中”
  await Promise.all(list.map(src => new Promise(r => { const i = new Image(); let done = false; const f = () => { if (done) return; done = true; n++; bar.style.width = (n / list.length * 100) + '%'; r(); }; i.onload = i.onerror = f; setTimeout(f, 12000); i.src = src; })));
  try { A.preload(['knock0', 'knock1', 'knock2', 'creakS', 'creak', 'chime', 'chime2', 'whoosh', 'paper', 'page0', 'tap0', 'tap1', 'amb_lake', 'amb_wind', 'amb_bowl', 'metal']); } catch (e) { console.warn(e); }
  if (document.fonts && document.fonts.load && !window.__wxgSim?.nofont) try { await Promise.race([Promise.all([document.fonts.load('40px WXLongCang', '问心阁大殿相馆妈祖庙星殿'), document.fonts.load('16px WXWenKai', '入阁')]), sleep(4000)]); } catch (e) { }
  try { await Promise.race([scene('hall'), sleep(15000).then(() => { throw new Error('中堂画面 15 秒没载完'); })]); } catch (e) { console.warn(e); window.__wxgBoot?.note(String(e && e.message || e)); }
  window.__wxgBoot?.ready();
  go.disabled = false; go.textContent = '入 阁';
  go.click(); // 载完直接进中堂，不用点
}
// 第一次碰屏幕时顺手"解锁"视频元素，之后开场视频能直接带声自动播放
let vidUnlocked = false;
function unlockVid() {
  if (vidUnlocked) return; vidUnlocked = true;
  const v = $('#vid'); if (v.classList.contains('on')) return;
  v.muted = true; v.defaultMuted = true; // 视频永远静音（声音走网页音轨），这里只是让它以后能自己播
  if (!v.src) { v.preload = 'metadata'; v.src = 'video/dadian.mp4'; }
  const p = v.play(); if (p) p.then(() => { if (!v.classList.contains('on')) v.pause(); }).catch(() => { vidUnlocked = false; });
}
['touchend', 'click', 'pointerup'].forEach(e => addEventListener(e, unlockVid, { passive: true }));
let booted = false;
$('#bootGo').onclick = async () => {
  if (booted) return; booted = true;
  A.resume();
  $('#boot').classList.add('gone');
  const jump = location.hash.slice(1);
  if (K[jump]) return enter(jump, { skipDoor: new URLSearchParams(location.search).has('nodoor') });
  if (jump === 'hall') return hall(true);
  if (jump === 'idle') return;
  const qj = QUICK.find(x => 'q_' + x.k === jump); if (qj) return run(id => qj.fn(id));
  hall(true);
};
$('#bSnd').onclick = () => { const m = !A.isMuted(); A.setMuted(m); $('#bSnd').classList.toggle('off', m); };
$('#bHome').onclick = () => { if (ui.theme === 'hall' || ui.theme === 'gate') return; hall(false); };
function gyroLine() {
  const g = E.gyroInfo();
  const st = g.n > 0 ? `正常（已收到 ${g.n} 次）` : g.nul > 0 ? '手机没有提供方向数据' : '没有收到';
  return `<b>陀螺仪自检：</b>${st}；授权：${g.perm}${g.err ? '（' + esc(g.err) + '）' : ''}；${g.framed ? '页面嵌在预览框里' : '独立打开'}。 <button class="diagBtn" data-wxg="diag">兼容自检</button>`;
}
$('#bInfo').onclick = () => ui.modal(`<h3>问心阁</h3>
  <p>湖心一座阁，中堂四扇门：<b>大殿</b>求一支观音灵签，<b>妈祖庙</b>掷圣杯，<b>相馆</b>请先生测一个字，<b>星殿</b>排星盘、抽塔罗。</p>
  <p>拖动画面或倾斜手机可以环顾。跟着那团光走：它停在哪里，就点哪里。</p>
  <p class="gyro">${gyroLine()}</p>
  <p><b>计算口径：</b>八字按出生城市经度和均时差换算真太阳时，子时默认 23 点换日；星座按出生时刻用天文算法计算，上升星座需要准确的出生时间和城市。</p>
  <p>签诗、杯象、命理与星象的解读，是给你换个角度看自己的镜子，不替你做决定。身体的事，请以医生的话为准。</p>
  <p><b>如果此刻很难受：</b>全国心理援助热线 <span class="tel">12356</span>；希望24热线 <span class="tel">400-161-9995</span>；情况危急请拨 <span class="tel">110</span> / <span class="tel">120</span>。你不必一个人扛。</p>`);

// ── 通用：说话人、音乐、环境声 ──
const WHO = k => THEME[k].who;
function sounds(k, extra) { A.ambience(extra || K[k].amb); A.music(k); }
async function run(fn) { const id = ui.newRun(); try { await fn(id); } catch (e) { if (!(e instanceof Abort)) console.error(e); } }

// ═════════ 开场：湖心外景，叩门 ═════════
function gate() {
  return run(async id => {
    ui.setTheme('gate'); ui.noPerson(); $('#bHome').hidden = true;
    A.ambience([['amb_lake', .5], ['amb_wind', .22]]); A.music('gate');
    await scene('gate'); ui.guard(id);
    $('#veil').classList.remove('on');
    await ui.title('问心阁', '湖心 · 暮色四合'); ui.guard(id);
    await ui.say('', '湖上起了雾。阁里亮着灯，像是在等人。<span class="sm">跟着那团光走。它停在哪里，就点哪里。</span>', { face: false, auto: 9000 }); ui.guard(id);
    ui.hush();
    await R.door(E, ui, { knock: [.5, .555], leaves: [[.447, .47, .5, .62, 'l'], [.5, .47, .553, .62, 'r']], light: [.5, .55], closed: 'img/gate.jpg', open: null, noLeaves: true, handScale: .075, label: '叩门' }).catch(e => { if (e instanceof Abort) throw e; console.error(e); });
    ui.guard(id);
    await ui.veil(async () => { await E.viewTo(.5, .5, 1, .01); await hall(true, true); }, 'white', 900);
  });
}

// ═════════ 中堂：四扇门 ═════════
// 门匾位置（门楣上）、墙面朝向
const PLAQ = { // 门名：中堂图（方案三 光字雾晕）里原有的字，at = 字的中心；相位错开，各自浮动
  dadian: { at: [.178, .273], ph: 0 },
  xiang: { at: [.391, .294], ph: 1.7 },
  mazu: { at: [.617, .294], ph: 3.1 },
  xing: { at: [.842, .272], ph: 4.6, stars: true },
};
const GLOW_BAND = [272 / 1376, 480 / 1376]; // img/hall_glow.png 覆盖的竖向范围
// 门名层：字、雾、烟丝从图里抠出来，贴回原处动起来
async function hallNames() {
  const g = await E.glow('img/hall_glow.png', { v0: GLOW_BAND[0], v1: GLOW_BAND[1], doors: ORDER.map(k => [...PLAQ[k].at, PLAQ[k].ph, PLAQ[k].stars]) });
  return { select(k) { g.emph(ORDER.map(x => x === k ? 1.5 : .55)); }, remove(f) { g.remove(f); } };
}
// 第八轮："再点进门"=方案 B 竖排金雾：门洞里起一层金色雾（门里的画面虚化），竖排光字
const DOORWAY = { dadian: [.10, .324, .215, .53], xiang: [.31, .351, .455, .538], mazu: [.545, .351, .69, .538], xing: [.77, .32, .90, .53] };
let doorMistEl = null;
function doorMist(c) {
  doorMistEl?._kill(); doorMistEl = null; if (!c) return;
  const [u0, v0, u1, v1] = DOORWAY[c], col = THEME[c].c[0];
  const el = document.createElement('div'); el.className = 'dmist'; el.style.setProperty('--c', col);
  el.innerHTML = `<canvas></canvas><i class="f1"></i><i class="f2"></i><i class="f3"></i><b>${[...'再点进门'].map(x => `<em>${x}</em>`).join('')}</b>`;
  ui.layer.appendChild(el);
  const mc = el.querySelector('canvas'); let unM = null;
  const fit = () => { const W = ui.stage.clientWidth, H = ui.stage.clientHeight; mc.width = Math.max(2, Math.round(W / 4)); mc.height = Math.max(2, Math.round(H / 4)); };
  fit(); unM = E.mirror(mc);
  let live = true;
  const pA = E.at(u0, v0, .01), pB = E.at(u1, v1, .01);
  const tick = () => {
    if (!live || !el.isConnected) { unM?.(); return; }
    const a = E.project(pA), b = E.project(pB);
    el.style.left = a.x + 'px'; el.style.top = a.y + 'px'; el.style.width = (b.x - a.x) + 'px'; el.style.height = (b.y - a.y) + 'px';
    mc.style.left = -a.x + 'px'; mc.style.top = -a.y + 'px'; mc.style.width = ui.stage.clientWidth + 'px'; mc.style.height = ui.stage.clientHeight + 'px';
    requestAnimationFrame(tick);
  };
  tick(); requestAnimationFrame(() => el.classList.add('on'));
  el._kill = () => { live = false; unM?.(); el.classList.remove('on'); setTimeout(() => el.remove(), 700); };
  doorMistEl = el;
}
let hallLamps = [], hallPQ = null;
function hall(first, inline) {
  const body = async id => {
    ui.setTheme('hall'); ui.noPerson(); $('#bHome').hidden = true; A.stopVoice();
    R.clearProps(E); E.stopAll(); hallLamps.forEach(s => s.remove()); hallLamps = []; hallPQ?.remove(); hallPQ = null; clearOverlays(); doorMist(null); E.hint(null); E.lightI(0, 0); E.lightI(2, 0);
    A.ambience([['amb_wind', .16], ['amb_bowl', .08], ['amb_lake', .16]]); A.music('hall');
    E.viewTo(.5, .5, 1, .01);
    await scene('hall'); ui.guard(id);
    $('#veil').classList.remove('on');
    ui.dock(.01); // 对话框压到最底下，不挡罗盘
    E.bodyA = .6; E.glowK = 1.2; E.persona('gold');
    E.place(E.air(.5, 1.1, 1.1)); E.go(E.at(.5, .62, .3), { k: 4, c: 2.6 });
    // 点过灯的门：门楣上挂一盏小灯（按供灯档位亮 1 / 7 / 30 天）
    litDoors().forEach(k => { const [u] = PLAQ[k].at; const g = E.sprite(1, THEME[k].c[0]); g.pos = E.at(u, PLAQ[k].at[1] - .045, .03); g.size(.1, .1); g.i = .7; const f = E.sprite(0); f.pos = E.at(u, PLAQ[k].at[1] - .05, .035); f.size(.012, .026); f.i = 1; hallLamps.push(g, f); });
    const pq = await hallNames(); if (ui.run !== id) pq.remove(0); else hallPQ = pq; ui.guard(id);
    quickBtn(true);
    let sel = null, k = null;
    const intro = () => { if (!sel && ui.run === id) ui.say('', first ? '四扇门后，是四个不同的时辰。<span class="sm">点一扇门，看看它适合谁；再点一次，推门进去。拿不准，就点地上的罗盘。</span>' : '回到中堂了。还想去哪扇门后看看？<span class="sm">点一扇门看介绍，再点一次进去。</span>', { face: false, wait: false }).catch(() => { }); };
    if (first) { ui.title('问心阁 · 中堂', '四扇门 · 四个时辰', 2200); setTimeout(intro, ui.rm ? 50 : 3000); } else intro();
    const select = c => {
      sel = c; pq.select(c);
      const d = K[c];
      E.go(E.at(d.hall[0], d.hall[1], .15), { k: 6, c: 3 });
      doorMist(c);
      A.synth.glint(.08, 1175); A.hit('tap', { vol: .35 });
      prefetch(c);
      ui.say(d.name + ' · ' + d.when, `${d.how}。<span class="sm">适合：${d.fit}。再点一次这扇门，推门进去。</span>`, { face: false, wait: false });
    };
    while (!k) {
      const c = await pickDoor(id, sel); ui.guard(id);
      if (c === 'compass') { select(await compass(id)); continue; }
      if (c === sel) k = c; else select(c);
    }
    E.hint(null); doorMist(null); quickBtn(false); ui.hush();
    pq.select(k);
    A.synth.whoosh(1.1, .15);
    await E.viewTo(PLAQ[k].at[0], (PLAQ[k].at[1] + K[k].hall[1]) / 2, 1.45, .9, e => e * e); ui.guard(id);
    await enter(k, { fromHall: true, id, onLeave: () => { pq.remove(); hallPQ = null; hallLamps.forEach(s => s.remove()); hallLamps = []; ui.dock(null); } });
  };
  if (inline) return body(ui.run);
  return run(body);
}
// 等一次点门：返回门的 key，或 'compass'
function pickDoor(id, sel) {
  return new Promise((res, rej) => {
    const h = e => {
      if (ui.run !== id) { stage.removeEventListener('pointerup', h); return rej(new Abort()); }
      if (e.target.closest('.opt,#bar,.modal,.quick,.pay')) return;
      const r = stage.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      let best = null, bd = 1e9;
      ORDER.forEach(k => {
        // 门洞和门匾都算
        [[K[k].hall[0], K[k].hall[1]], PLAQ[k].at].forEach(([u, v]) => { const p = E.project(E.at(u, v, .02)); const d = Math.hypot(p.x / r.width - x, (p.y / r.height - y) * .55); if (d < bd) { bd = d; best = k; } });
      });
      const cp = E.project(E.at(.502, .703)), cdx = (x - cp.x / r.width) / .3, cdy = (y - cp.y / r.height) / .085;
      if (cdx * cdx + cdy * cdy < 1 && bd > .08) { stage.removeEventListener('pointerup', h); return res('compass'); }
      if (bd < .13) { stage.removeEventListener('pointerup', h); res(best); }
    };
    stage.addEventListener('pointerup', h);
    if (ui.rm || ui.auto) setTimeout(() => { stage.removeEventListener('pointerup', h); res(new URLSearchParams(location.search).get('door') || 'dadian'); }, 1200);
  });
}
// 拿不准：转罗盘，指针停在哪扇门（只是替你选中，再点一次才进去）
async function compass(id) {
  const c = E.at(.502, .703, .02);
  ui.brief('', '罗盘转起来了……', 1800, { face: false });
  A.play('metal', { vol: .5, wet: .5 });
  const k = pick(ORDER);
  const target = ORDER.indexOf(k);
  E.light(2, .502, .703, .2, 0, '#ffd27a'); E.tween(.6, t => E.lightI(2, t * .6));
  await E.tween(3.2, t => { const a = t * Math.PI * 2 * (3 + target * .25); E.go(c.clone().add(new E.THREE.Vector3(Math.cos(a) * .25, .04, Math.sin(a) * .12)), { k: 14, c: 5 }); if ((t * 40 | 0) !== ((t - .016) * 40 | 0)) A.synth.tick(.1, 2600); }, e => 1 - Math.pow(1 - e, 3)); ui.guard(id);
  E.tween(.8, t => E.lightI(2, .6 * (1 - t)));
  A.play('chime', { vol: .6, wet: .5 });
  return k;
}
// 提前把这扇门后要用的图、模型、配音拉下来，进门时不卡
const prefetched = new Set();
function prefetch(k) {
  if (prefetched.has(k)) return; prefetched.add(k);
  const names = [k + '_out', 'door_' + k, 'doorO_' + k, k, k === 'mazu' ? 'mazu_def' : k + '_def', k + '_cu'].concat(k === 'dadian' ? ['dadian_gui'] : []).concat(FACESET[k] ? ['talk', 'lis', 'grave'].map(f => k + '_' + f) : []);
  names.forEach(n => { const i = new Image(); i.src = `img/${n}.jpg${BUST[n] || ''}`; i.decode?.().catch(() => { }); if (!/_(talk|lis|grave)$/.test(n)) { const d = new Image(); d.src = `img/d/${n}.jpg`; } });
  preloadGLB(GLBS[k]);
  A.preloadVoices({ dadian: 'Z', mazu: 'A', xiang: 'X', xing: 'Y' }[k]);
  A.preload(SFX[k]);
  const v = document.createElement('link'); v.rel = 'preload'; v.as = 'video'; v.href = `video/${k}.mp4`; document.head.appendChild(v);
  const p0 = new Image(); p0.src = `img/v0_${k}.jpg`; A.preload(['vo_' + k]);
  if (k === 'xing') setTimeout(preloadTarot, 6000);
}
const FACESET = { dadian: 1, xiang: 1, xing: 1, mazu: 1 };
const GLBS = { dadian: ['tube', 'stick', 'stick_lo', 'jn_dadian', 'lamp_dadian'], mazu: ['beiL', 'beiR', 'jn_mazu', 'lamp_mazu'], xiang: ['lp_out', 'lp_in', 'jn_xiang', 'lamp_xiang'], xing: ['hy_base', 'hy_ring', 'jn_xing', 'lamp_xing'] };
const SFX = { dadian: ['rattle0', 'rattle1', 'rattle2', 'rattleb0', 'rattleb1', 'stick0', 'stick1', 'stick2', 'match', 'muyu0', 'creakS'], mazu: ['bei0', 'bei1', 'bei2', 'bei3', 'bei4', 'bei5', 'bei6', 'bei7', 'chime2', 'bell', 'gong', 'creakS'], xing: ['shuffle', 'flip0', 'flip1', 'flip2', 'chime2', 'creakS'], xiang: ['pour', 'write', 'creakS'] };

// ═════════ 进门：中堂门 → 外景 → 叩门推门 → 全景 → 人物开场 ═════════
async function enter(k, o = {}) {
  const body = async id => {
    const d = K[k];
    $('#bHome').hidden = false;
    prefetch(k);
    if (!o.skipDoor) {
      // 外景：这一处的门外 → 推近 → 这一处自己的大门（叩门、推门）
      await ui.veil(async () => { o.onLeave?.(); leaveHall(); ui.setTheme(k); ui.noPerson(); E.stopAll(); R.clearProps(E); A.stopVoice(); E.viewTo(.5, .5, 1, .01); await scene(k + '_out'); sounds(k); }, 'dark', 600); ui.guard(id);
      E.place(E.air(.5, 1.1, 1)); E.bodyA = .6;
      const push = E.viewTo(.5, .55, 1.25, 3, e => e * e);
      await ui.title(d.name, d.when + ' · ' + d.how, 2000); ui.guard(id);
      await push; ui.guard(id);
      await ui.veil(async () => { E.viewTo(.5, .5, 1, .01); await scene('door_' + k); }, 'dark', 450); ui.guard(id);
      await R.door(E, ui, { ...d.door, closed: `img/door_${k}.jpg`, open: `img/doorO_${k}.jpg` }); ui.guard(id);
    } else { o.onLeave?.(); leaveHall(); ui.setTheme(k); ui.noPerson(); E.stopAll(); R.clearProps(E); sounds(k); }
    // 人物开场视频（每次都放）：暗场里先把视频第一帧摆好、人物图垫在后面，亮起来看到的就是视频第一帧，不跳
    let vok = false;
    await ui.veil(async () => { E.stopAll(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene(k); await scene(k === 'mazu' ? 'mazu_def' : k + '_def'); vok = await prepVideo(k); }, 'dark', 600); ui.guard(id);
    if (vok) { await opening(k, id); ui.guard(id); }
    else await sleep(ui.rm ? 10 : 600);
    await FLOW[k](id);
  };
  if (o.id != null) return body(o.id);
  return run(body);
}
// 开场视频：先把第一帧（海报图＝视频第 0 帧）摆上，等一小会儿视频数据
async function prepVideo(k) {
  const v = $('#vid');
  try {
    v.muted = true; v.defaultMuted = true; v.pause();
    v.poster = `img/v0_${k}.jpg`; v.src = `video/${k}.mp4`; v.load();
    const pos = new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = v.poster; i.decode?.().then(r, r); });
    const dat = new Promise(r => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); });
    await Promise.race([pos, sleep(2500)]);
    v.classList.add('on');
    await Promise.race([dat, sleep(ui.rm ? 50 : 1200)]);
    await sleep(ui.rm ? 10 : 450); // 等淡入走完
    return true;
  } catch (e) { console.warn(e); v.classList.remove('on'); return false; }
}
// 人物开场视频（15 秒定场诗，网页叠字幕，1 秒后可跳过）。
// 视频本身静音，声音是分出来的音轨，走网页自己的声音通道按视频时间同步：不再和网页声音抢，看完也不断声
async function opening(k, id) {
  const v = $('#vid'), d = K[k];
  const sub = ui.showSub(d.subs.map(s => [s[2], s[3]]));
  A.stopVoice(); A.duck(true); A.music(null);
  const trk = A.track('vo_' + k);
  const skip = document.createElement('button'); skip.id = 'skip'; skip.textContent = '跳过 ›'; skip.style.display = 'none'; stage.appendChild(skip);
  let ended = false, endNow, tapEl = null;
  const done = new Promise(res => { endNow = res; v.onended = () => res(); skip.onclick = () => res(); if (ui.rm || ui.auto) setTimeout(res, ui.rm ? 300 : 2500); });
  const playT = ms => Promise.race([v.play(), new Promise((_, rej) => setTimeout(() => rej(new Error('play timeout')), ms))]);
  const onPlaying = () => { setTimeout(() => { if (!ended) skip.style.display = ''; }, 1000); };
  v.addEventListener('playing', onPlaying, { once: true });
  await Promise.race([trk.ready.catch(() => { }), sleep(1500)]); // 音轨一般早就预取好了
  await sleep(ui.rm ? 10 : 250);
  try { await playT(6000); } catch (e) {
    // 省电模式等情况下浏览器不许自动播放：停在第一帧上，轻触画面就放（这是手势里的播放，一定放得出来）
    tapEl = document.createElement('div'); tapEl.className = 'vidTap'; tapEl.innerHTML = '<b>轻触画面</b><small>听' + esc(d.name === '相馆' ? '先生' : WHO(k)) + '说两句</small>'; stage.appendChild(tapEl);
    requestAnimationFrame(() => tapEl.classList.add('on'));
    skip.style.display = '';
    const go = () => { v.play().catch(() => endNow()); tapEl?.remove(); tapEl = null; stage.removeEventListener('pointerup', go); };
    stage.addEventListener('pointerup', go);
    done.then(() => { stage.removeEventListener('pointerup', go); tapEl?.remove(); });
  }
  // 卡死兜底：画面 6 秒不动就往下走
  let lastT = -1, lastAt = performance.now();
  let cur = -1;
  const tick = () => {
    if (ended) return; const t = v.currentTime;
    const i = d.subs.findIndex(s => t >= s[0] && t < s[1]); if (i !== cur) { cur = i; sub.set(i); }
    trk.sync(t, !v.paused && !v.ended && v.readyState >= 3);
    if (t !== lastT) { lastT = t; lastAt = performance.now(); } else if (!tapEl && performance.now() - lastAt > 6000) endNow();
    if (v.duration && t > v.duration - .45) endNow();
    requestAnimationFrame(tick);
  };
  tick();
  const fin = () => { ended = true; trk.stop(.3); skip.remove(); tapEl?.remove(); v.removeEventListener('playing', onPlaying); v.classList.remove('on'); setTimeout(() => { if (!v.classList.contains('on')) v.pause(); }, 700); A.duck(false); };
  await Promise.race([done, new Promise((_, rej) => { const c = () => { if (ended) return; if (ui.run !== id) rej(new Abort()); else setTimeout(c, 200); }; c(); })]).catch(e => { fin(); sub.clear(); throw e; });
  fin(); sub.set(-1); sounds(k);
  await sleep(ui.rm ? 10 : 900);
}

// ═════════ 共用：所问之事 ═════════
async function askTopic(k, line, voice, o = {}) {
  await ui.say(WHO(k), line, { voice, wait: false, after: 'lis' });
  const i = await ui.choose(WX.TOPICS.map(t => [t.k, o.noDesc ? null : t.d]).map(x => x[1] ? x : [x[0]]), { grid: true });
  A.synth.glint(.06, 1318);
  return WX.TOPICS[i];
}
// 2.1：所问之事之后，再追一问"卡在哪"（每类四个 + 自己写一句）。写的那句只在这一次解读里用，不存、不上传。
const HOT = `<p>全国心理援助热线 <a class="tel" href="tel:12356">12356</a></p>
  <p>希望24热线 <a class="tel" href="tel:4001619995">400-161-9995</a></p>
  <p>此刻若有危险，请拨 <a class="tel" href="tel:110">110</a> 或 <a class="tel" href="tel:120">120</a>。</p>`;
function writePanel(k) {
  const f = document.createElement('div'); f.className = 'pay ask';
  f.innerHTML = `<h3>写 一 句</h3><div class="sub">四十字以内，只在这一回用，不留底</div>
    <textarea maxlength="40" rows="3" placeholder="心里那件事，一句话就好"></textarea>
    <div class="acts"><button class="opt on go" id="wok">就这句</button><button class="opt on ghost" id="wno">不写了</button></div>`;
  ui.layer.appendChild(f); requestAnimationFrame(() => f.classList.add('on'));
  const ta = f.querySelector('textarea'); setTimeout(() => { try { ta.focus(); } catch (e) { } }, 400);
  return new Promise(res => {
    const done = v => { A.synth.glint(.08, 1318); try { ta.blur(); } catch (e) { } f.classList.remove('on'); setTimeout(() => f.remove(), 500); res(v); };
    f.querySelector('#wok').onclick = () => done(ta.value.trim().slice(0, 40) || null);
    f.querySelector('#wno').onclick = () => done(null);
    if (ui.auto) setTimeout(() => f.querySelector('#wno').click(), 1500);
  });
}
// 写下的话里有轻生、自伤的意思：不解签，先给热线
function crisisPanel(k) {
  const f = document.createElement('div'); f.className = 'pay ask crisis';
  f.innerHTML = `<h3>此 事 非 签 所 能 解</h3>
    <p class="how">你写下的这句话，${esc(WHO(k))}看见了。这样的事，签不答，杯不答，星也不答。<br>先找一个能接得住你的人，说一说。</p>
    ${HOT}
    <p class="note">电话那头是专门做这件事的人，不用想好怎么开口。</p>
    <div class="acts"><button class="opt on go" id="cno">先不问了</button><button class="opt on ghost" id="cgo">我现在安全，接着问</button></div>`;
  ui.layer.appendChild(f); requestAnimationFrame(() => f.classList.add('on'));
  return new Promise(res => {
    const done = v => { f.classList.remove('on'); setTimeout(() => f.remove(), 500); res(v); };
    f.querySelector('#cno').onclick = () => done(0);
    f.querySelector('#cgo').onclick = () => done(1);
  });
}
// 2.2：情绪这一问回来（2.0 的问法），选完由当场的人回一句
async function askFeel(k, id, line) {
  await ui.say(WHO(k), line, { wait: false, after: 'lis' });
  const i = await ui.choose(WX.FEEL.map(f => [f.k, f.d])); ui.guard(id);
  A.synth.glint(.06, 1318);
  const f = WX.FEEL[i];
  await ui.say(WHO(k), f.ack[k], { face: 'grave', after: 'def' }); ui.guard(id);
  return f;
}
async function askKnot(k, id, topic, line) {
  const L = WX.KNOTS[topic.k], G = WX.KNOT_GEN[topic.k];
  await ui.say(WHO(k), line, { wait: false, after: 'lis' });
  const i = await ui.choose([...L.map(x => [x.k, x.d]), ['都不是', '我自己写一句']]); ui.guard(id);
  A.synth.glint(.06, 1318);
  if (i < L.length) return L[i];
  ui.hush();
  const own = await writePanel(k); ui.guard(id);
  if (!own) return { k: '', say: '', ...G };
  if (WX.CRISIS.test(own)) {
    const c = await crisisPanel(k); ui.guard(id);
    if (c === 0) { hall(false); throw new Abort(); }
    return { k: '', say: '', own, both: WX.KNOT_GEN['心事'].down, heavy: true };
  }
  if (WX.GRAVE.test(own)) return { k: '', say: '', own, both: WX.KNOT_GEN['身体'].both, heavy: true };
  return { k: '', say: '', own, ...G };
}
// 白话段：先把人心里那件事说出来，再按征象顺缓说一句
function knotLine(knot, dir) {
  const head = knot.own ? `你写的是："${esc(knot.own)}"。` : esc(knot.say);
  const tail = knot.both || (dir === 'up' ? knot.up : knot.down) || '';
  return { head, tail: esc(tail), med: !!knot.both, heavy: !!knot.heavy };
}
// 2.3 下段：照原测字的写法"看象说人"——
// 看见你（结 + 滋味）→ 底下那层意思 → 一处一处读具体的象（签里的意象、怎么掷的杯、八字五行、日月与牌）→ 落到你这件事上该怎么做 → 心里怎么放 → 带回去问自己的一句
function baihua(o) {
  const { topic, feel, dir, lead = '', signs = [] } = o;
  const knot = o.knot || { say: '', ...WX.KNOT_GEN[topic.k] };
  const kl = knotLine(knot, dir);
  const G = WX.KNOT_GEN[topic.k];
  const why = knot.why || G.why, ask = knot.ask || G.ask;
  const fm = feel ? esc(feel.mirror) : '';
  const fa = feel ? esc(dir === 'up' ? feel.up : feel.down) : '';
  const out = [];
  if (kl.head || fm) out.push(`<p>${kl.head}${fm}</p>`);
  if (why) out.push(`<p>${esc(why)}</p>`);
  signs.forEach(x => x && out.push(`<p>${x}</p>`));
  if (lead || kl.tail) out.push(`<p>${lead}${kl.tail}</p>`);
  if (fa && !kl.med) out.push(`<p>${fa}</p>`);
  if (ask) out.push(`<p class="ask">回去以后，问自己一句：${esc(ask)}</p>`);
  if (kl.heavy) out.push(heavyLine());
  return out.join('\n    ');
}
// 大殿：签诗、签题里的意象，按出现先后取三处（像测字拆部件）
function qianSigns(verse, title) {
  const hits = [], seen = new Set();
  WX.QIMG.forEach(([re, t], gi) => {
    const r = new RegExp(re), mv = verse.match(r), mt = mv ? null : title.match(r);
    const m = mv || mt; if (!m) return;
    hits.push({ i: mv ? mv.index : 1000 + mt.index, w: m[0], t, src: mv ? '签里' : '典故里', f: /^(浪|江|水)/.test(re) ? 'w' : t });
  });
  // 江、浪、水是一家，只取一处，免得三处都在说水
  return hits.sort((a, b) => a.i - b.i).filter(h => !seen.has(h.f) && seen.add(h.f)).slice(0, 3)
    .map(h => `${h.src}有「${esc(h.w)}」——${esc(h.t)}`);
}
const kk = knot => knot && knot.k ? `"${esc(knot.k)}"这件事` : '心里那件事';
const heavyLine = () => `<p class="dim">心里实在压得慌，可以打 <a class="tel" href="tel:12356">12356</a>，那头有人听。</p>`;
// 锦囊 + 供灯 + 告别
async function ending(k, id, o) {
  markDone(k);
  await ui.say(WHO(k), o.pouchLine, { voice: o.pouchVoice }); ui.guard(id);
  ui.hush();
  await R.pouch(E, ui, { model: 'jn_' + k, label: '往下拉穗子', rim: THEME[k].c[0], edge: THEME[k].c[0] }); ui.guard(id);
  const kit = pickKit(k, o.topic);
  const sh = ui.sheet([{ cls: 'qian kit kit_' + k, folds: 3, anim: k, pre: [`img/kit_${k}.jpg`], html: kitHtml(kit, o.seal, k) }]);
  await sh.open(0); ui.guard(id);
  E.burst(4, 'mote', E.air(...sh.uvOf(0), 1.2), { rate: 8, dur: .6, spread: .1 });
  if (o.afterKit) ui.brief(WHO(k), o.afterKit, 3500, { voice: o.afterKitVoice, face: false });
  await sh.addActs([['收好了']]); ui.guard(id);
  ui.hush();
  await sh.close(); ui.guard(id);
  // 供灯（随喜）：先供灯油，再点灯
  const L = K[k].lamp;
  await ui.say(WHO(k), o.lampLine, { wait: false });
  const c = await ui.choose([[`供一盏${L.name}`, `送到${L.where}`], ['不必了']]); ui.guard(id);
  let lit = null;
  if (c === 0) {
    ui.hush();
    const tier = await payPanel(k, id); ui.guard(id);
    if (tier) {
      lit = await R.lamp(E, ui, { model: L.model, light: L.light, color: L.color, label: '送灯' }); ui.guard(id);
      const n = store.get('lamps', 0) + 1; store.set('lamps', n);
      const until = lampUntil(k, tier.days);
      const w = document.createElement('div'); w.className = 'lampwall';
      w.innerHTML = `<p>这是你在问心阁供的</p><div class="n">第 ${n} 盏灯</div><div class="dots">${'<i></i>'.repeat(Math.min(n, 40))}</div><p style="font-size:13px;opacity:.85;letter-spacing:.12em">${esc(tier.name)}，亮到 ${until.getMonth() + 1} 月 ${until.getDate()} 日。<br>回到中堂，这扇门上也会挂着你的灯。</p>`;
      ui.layer.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
      A.synth.hum(.1, 196); A.play('chime', { vol: .5, wet: .6 });
      await ui.tapOrWait(ui.rm ? 10 : 6000); ui.guard(id);
      w.classList.remove('on'); setTimeout(() => w.remove(), 1000);
    }
  }
  markVisited(k);
  await ui.say(WHO(k), o.bye, { voice: o.byeVoice }); ui.guard(id);
  ui.hush();
  if (lit) setTimeout(() => lit.stop(), 1500);
  await ui.veil(async () => { await hall(false, true); }, 'dark', 900);
}
// 锦囊：竖排写在签纸上，按句子分列，从右往左（和观音灵签同一种纸）
function kitHtml(kit, seal, k) {
  const ph = kit.split(/(?<=[，。；：！？、])/).map(x => x.replace(/[，。；：！？、“”"（）()]/g, '')).filter(Boolean);
  // 一个短句尽量整列写下（不在"小物件"中间断开）；太长才平均拆成几列
  const cut = K => ph.flatMap(p => { const n = Math.ceil(p.length / K), sz = Math.ceil(p.length / n), r = []; for (let i = 0; i < p.length; i += sz) r.push(p.slice(i, i + sz)); return r; });
  let cols = cut(14);
  while (cols.length > 6) { let j = 0, m = 1e9; for (let i = 0; i < cols.length - 1; i++) { const l = cols[i].length + cols[i + 1].length; if (l < m) { m = l; j = i; } } cols.splice(j, 2, cols[j] + cols[j + 1]); }
  // 相馆锦囊纸有朱丝栏：字放在栏格正中（栏宽约 10.4%，中间一格宽）
  const X = k === 'xiang' ? [83.3, 72.9, 62.6, 50, 37.4, 27.1] : [86.3, 71.8, 57.4, 42.8, 28.2, 13.7];
  const vt = t => [...t].map(c => `<i>${esc(c)}</i>`).join('');
  const big = Math.max(...cols.map(c => c.length));
  const W = k === 'xiang' ? 10 : 14.5;
  return `<div class="hd">锦囊</div>${cols.map((c, i) => `<div class="col" style="left:${(X[i] - W / 2).toFixed(2)}%;width:${W}%"><span${big > 14 ? ' style="font-size:calc(5.4*min(1vw,.5625vh));font-size:5.4cqw;gap:calc(1.1*min(1vw,.5625vh));gap:1.1cqw"' : big > 12 ? ' style="font-size:calc(6.2*min(1vw,.5625vh));font-size:6.2cqw;gap:calc(1.6*min(1vw,.5625vh));gap:1.6cqw"' : ''}>${vt(c)}</span></div>`).join('')}<span class="seal">${esc(seal)}</span>`;
}
// 供灯：三档灯油，扫码供养；点"我已供灯"才点灯（个人收款码收不到到账通知，按人的心意算）
const TIERS = [{ v: '6.6', days: 1, name: '一日灯' }, { v: '18.8', days: 7, name: '七日灯' }, { v: '66', days: 30, name: '月灯' }];
function payPanel(k, id) {
  const L = K[k].lamp;
  const f = document.createElement('div'); f.className = 'pay';
  let sel = 1;
  f.innerHTML = `<h3>供 一 盏 ${esc(L.name)}</h3><div class="sub">送到${esc(L.where)}</div>
    <div class="tiers">${TIERS.map((t, i) => `<button data-i="${i}"><b>${t.v}</b><small>${t.name}${t.days > 1 ? ' · ' + t.days + '日' : ''}</small></button>`).join('')}</div>
    <img class="qr" src="img/pay_qr.png" alt="微信收款码">
    <p class="how">用微信扫一扫（手机上可长按图片识别，或截图后扫码），<br>输入灯油 <b id="pamt"></b> 元。</p>
    <p class="note">灯油钱用来维护问心阁、添新签新灯。供与不供，签诗和锦囊都一样；灯亮的日子，按你选的那一档。</p>
    <div class="acts"><button class="opt on go" id="pdone">我已供灯</button><button class="opt on ghost" id="pno">暂 不</button></div>`;
  const upd = () => { f.querySelectorAll('.tiers button').forEach((b, i) => b.classList.toggle('on', i === sel)); f.querySelector('#pamt').textContent = TIERS[sel].v; };
  f.querySelector('.tiers').onclick = e => { const b = e.target.closest('button'); if (!b) return; sel = +b.dataset.i; upd(); A.synth.tick(.15, 2200); };
  upd();
  ui.layer.appendChild(f); requestAnimationFrame(() => f.classList.add('on'));
  return new Promise(res => {
    const done = (v, e) => { if (e) ui.sparks(e.clientX, e.clientY); A.synth.glint(.08, 1318); f.classList.remove('on'); setTimeout(() => f.remove(), 500); res(v); };
    f.querySelector('#pdone').onclick = e => done(TIERS[sel], e);
    f.querySelector('#pno').onclick = e => done(null, e);
    if (ui.auto) setTimeout(() => f.querySelector('#pdone').click(), 2500);
  });
}

// 汉字数字
const CN = '〇一二三四五六七八九';
const cnNum = n => n <= 10 ? (n === 10 ? '十' : CN[n]) : n < 20 ? '十' + (n % 10 ? CN[n % 10] : '') : n < 100 ? CN[n / 10 | 0] + '十' + (n % 10 ? CN[n % 10] : '') : '一百';

// ═════════ 大殿 · 求签（知竹）═════════
// 抽签号：最近抽过的 30 支不再出（同一台手机）
// 2.1：第六十四、七十四签（典故是石崇、韩非被害，诗里直说"命到泉关"）不放进签筒，免得心里本就压着事的人抽到吓一跳
const QIAN_SKIP = [64, 74];
function drawQianNo() { for (; ;) { const n = 1 + pickFresh('qian', 100, 30); if (!QIAN_SKIP.includes(n)) return n; } }
// 摇一次签筒：返回签号（大殿特写上）
async function shakeQian(id, o = {}) {
  ui.hush();
  const r = await R.qian(E, ui, { table: [.28, .5, .95, .64], at: [.56, .56], flat: true, hold: [.5, .44, .55], who: '知竹', voice: o.voice || null, line: o.line || '再摇一次。不急。', tilt: .42 }); ui.guard(id);
  const n = drawQianNo();
  const p = E.project(r.pos); const tag = ui.inkTag(`第${cnNum(n)}签`, p.x, p.y);
  A.play('bell', { vol: .55, wet: .7 });
  await sleep(ui.rm ? 10 : o.tagMs || 2600); ui.guard(id);
  tag.remove();
  return n;
}
// 签纸（竖排签诗）+ 解签；acts 是纸下的按钮，返回点了第几个
async function qianSheet(id, n, topic, acts, knot, feel) {
  const q = WX.QIAN[n - 1];
  const [num, title, rank, verse, bh, jie, fields] = q;
  const lines = verse.split(/[，。]/).filter(Boolean).slice(0, 4);
  // 签簿没写等级的 27 支，按"凡事……"那句定顺缓；中签以下一律按"宜守"说
  const tier = rank ? (/上|大吉/.test(rank) ? 'up' : /下/.test(rank) ? 'down' : 'mid') : /可成|自就|大吉|吉利/.test(jie) ? 'up' : 'none';
  const dir = tier === 'up' || /中吉|中上/.test(rank) ? 'up' : 'down';
  const cols = [86.3, 71.8, 57.4, 42.8, 28.2, 13.7];
  const vt = s => [...String(s)].map(c => `<i>${esc(c)}</i>`).join(''); // 竖排：一字一行，不依赖字体的竖排支持
  const qHtml = `<div class="hd">观音灵签</div>
    <div class="col no" data-c="0" style="left:${(cols[0] - 7.25).toFixed(2)}%"><span>${vt('第' + cnNum(num) + '签')}</span></div>
    ${lines.map((l, i) => `<div class="col" data-c="${i + 1}" style="left:${(cols[i + 1] - 7.25).toFixed(2)}%"><span>${vt(l)}</span></div>`).join('')}
    <div class="col tt" data-c="5" style="left:${(cols[5] - 7.25).toFixed(2)}%"><span>${vt(title)}</span></div>
    ${rank ? `<div class="rank" style="left:${cols[0]}%">${vt(rank)}</div>` : ''}`;
  const tq = topic.k !== '身体' && topic.q && fields && fields[topic.q];
  const xm = (jie || '').match(/此签(.+?)之象/), fm = (jie || '').match(/凡事(.+?)[。也]/);
  const xiang = xm ? xm[1].replace('凶危有财', '危中有财') : '';
  const med = !!(knot && knot.both) || (!knot && topic.k === '身体');
  const xs = xiang ? `签上是「${esc(xiang)}」之象。` : '';
  const lead = med ? `${xs}身子的事签不断，它照的是你的心：${dir === 'up' ? '心气是顺的，别自己吓自己。' : '心要先定一定，急不来。'}`
    : `${xs}${dir === 'up' ? '签是顺着你的' : '签劝的是一个"守"字'}。拿它照你${kk(knot)}——`;
  const jHtml = `<h4>第${cnNum(num)}签${rank ? ' · ' + esc(rank) : ''}</h4>
    <p class="src">出《观音灵签》第${cnNum(num)}签。签题、等级以通行百签本为准，各庙版本略有出入。</p>
    <h5>典故</h5><p>${esc(title)}</p>
    ${bh ? `<h5>签意</h5><p>${esc(WX.SOFT_BH.reduce((t, [r, v]) => t.replace(r, v), bh))}</p>` : ''}
    ${xiang ? `<h5>圣意</h5><p>此签「${esc(xiang)}」之象${fm ? '，凡事' + esc(soft(fm[1])) : ''}。</p>` : ''}
    ${tq ? `<h5>签簿 · 问${esc(topic.q)}</h5><p>${esc(soft(tq))}</p>` : ''}
    <div class="divi"></div>
    ${baihua({ topic, feel, knot, dir, lead, signs: qianSigns(lines.join('，'), title) })}
    <span class="seal">问心阁 · 大殿</span>`;
  const sh = ui.sheet([{ cls: 'qian', folds: 3, html: qHtml, ink: false }, { cls: 'jie', folds: 3, html: jHtml }]);
  await sleep(50);
  await sh.open(0); ui.guard(id);
  // 签诗一列一列显出来（右起）
  const spans = [...sh.papers[0].querySelectorAll('.col span')];
  const order = [0, 1, 2, 3, 4, 5].map(i => spans.filter(s => s.closest('.col').dataset.c === String(i))).flat();
  for (const s of order) { s.classList.add('in'); A.synth.tick(.06, 1400); E.burst(4, 'mote', E.air(...sh.uvOf(0), 1.2), { rate: 3, dur: .2, spread: .15 }); await sleep(ui.rm ? 5 : 500); }
  sh.papers[0].querySelectorAll('.rank').forEach(r => r.classList.add('in'));
  A.play('bell', { vol: .4, wet: .7 });
  await sleep(ui.rm ? 10 : 700);
  await sh.open(1); ui.guard(id);
  const rv = { up: ['是好签。好签要惜着用，莫急着花光。', 'Z08'], mid: ['中签，不上不下，正好留了余地。', 'Z09'], down: ['下签莫慌。签说的是今天的天气，不是一辈子的天气。', 'Z10'], none: ['这一支，签簿上不标等级，要看诗。', null] }[tier];
  ui.brief('知竹', rv[0] + '<span class="sm">往下翻，签诗的意思都写在后面。</span>', 4200, { voice: rv[1] || undefined, face: false });
  const c = await sh.addActs(acts); ui.guard(id);
  ui.hush();
  await sh.close(); ui.guard(id);
  return c;
}
async function dadian(id) {
  const H = '知竹';
  await ui.say(H, '施主早。先到佛前，上一炷香。', { voice: 'Z01' }); ui.guard(id);
  ui.hush();
  const inc = await R.incense(E, ui, { tips: [[.624, .399], [.651, .409], [.659, .398]], burner: [.655, .47], label: '点香' }); ui.guard(id);
  A.hit('muyu', { vol: .5, wet: .4 });
  await ui.say(H, '心里默念想问的事，不用说出口。', { voice: 'Z02' }); ui.guard(id);
  let topic = await askTopic('dadian', '默念的那件事，大概是哪一类？<span class="sm">只点个类别就好，内容留在心里。</span>', null); ui.guard(id);
  let feel = await askFeel('dadian', id, '这件事搁在你心里，更像哪一种？');
  let knot = await askKnot('dadian', id, topic, '这桩心事，系在哪一处？<span class="sm">还是不用说出口。</span>'); ui.guard(id);
  await ui.say(H, '好。菩萨听见了。', { auto: 2500 }); ui.guard(id);
  for (let round = 1; ; round++) {
    let n = 0, tries = 0;
    for (; ;) {
      tries++;
      await ui.veil(async () => { if (inc.stop && round === 1 && tries === 1) inc.stop(); ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('dadian_cu'); }, 'dark', 500); ui.guard(id);
      n = await shakeQian(id, round === 1 && tries === 1 ? { voice: 'Z03', line: '双手捧起签筒，摇到有一支签自己跳出来。' } : { line: round > 1 && tries === 1 ? '心里换上这件事，再摇。' : '再摇一次。不急。' });
      await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('dadian'); await scene('dadian_def'); }, 'dark', 500); ui.guard(id);
      await ui.say(H, '落了。我给你捡起来。', { voice: 'Z04', auto: 2200 }); ui.guard(id);
      if (tries >= 3) break;
      await ui.say(H, `第${cnNum(n)}签。这一支，是你心里要问的那一支吗？`, { voice: 'Z05', wait: false });
      const c = await ui.choose([['是这一支'], ['再摇一次', '心里不踏实']]); ui.guard(id);
      if (c === 0) break;
      await ui.say(H, '不急。签放回去，再摇一次。', { voice: 'Z06', auto: 2500 }); ui.guard(id);
    }
    await ui.say(H, '好，就是它了。我去签诗柜里给你取签诗。', { voice: 'Z07', auto: 2500 }); ui.guard(id);
    ui.hush();
    await ui.veil(async () => { ui.noPerson(); await scene('dadian_gui'); }, 'dark', 500); ui.guard(id);
    A.play('creak', { vol: .5 }); E.light(0, .62, .6, .14, 0, '#ffd9a0'); E.tween(1.4, k => E.lightI(0, k * .7));
    E.viewTo(.6, .6, 1.3, 2.4);
    await sleep(ui.rm ? 10 : 1600); ui.guard(id);
    A.play('paper', { vol: .8 });
    const c = await qianSheet(id, n, topic, [['看完了'], ['再求一支', '换一件事再问']], knot, feel);
    if (c === 0) break;
    // 再求一支：换一件事
    await ui.veil(async () => { E.lightI(0, 0); E.viewTo(.5, .5, 1, .01); ui.personScene('dadian'); await scene('dadian_def'); }, 'dark', 500); ui.guard(id);
    topic = await askTopic('dadian', '好。这回默念的是哪一类？', null, { noDesc: true }); ui.guard(id);
    feel = await askFeel('dadian', id, '这件事搁在你心里，更像哪一种？');
    knot = await askKnot('dadian', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
  }
  await ui.veil(async () => { E.lightI(0, 0); E.viewTo(.5, .5, 1, .01); ui.personScene('dadian'); await scene('dadian_def'); }, 'dark', 500); ui.guard(id);
  await ui.say(H, '签已解过。这支签诗，菩萨给的是你，不是旁人。'); ui.guard(id);
  await ending('dadian', id, {
    topic, pouchLine: '求了签的人，都可以带一个锦囊走。拉开穗子看看。', pouchVoice: 'Z12', seal: '大殿 · 知竹',
    lampLine: '殿里还有一排莲花灯。想供一盏，就送到观音像前。<span class="sm">供不供都好，心到了就行。</span>',
    bye: '施主慢走，下台阶看脚下。', byeVoice: 'Z13',
  });
}

// ═════════ 妈祖庙 · 掷圣杯（丸嬷）═════════
const BEI_CFG = { table: [.22, .6, .86, .88], spots: [[.36, .7], [.66, .69]], hold: [.5, .55, .62], land: [.5, .74], size: .26 };
const BEI_NAME = { holy: '圣杯', laugh: '笑杯', yin: '阴杯' };
// 测试用：?want=holy 固定结果
const WANT = new URLSearchParams(location.search).get('want');
function wantBei() { if (WANT) return WANT; const r = rnd(); return r < .5 ? 'holy' : r < .75 ? 'laugh' : 'yin'; }
// 掷一杯：落地、标出杯名；返回 prev（下一杯复用同一对杯）
async function throwBei(id, prev, o = {}) {
  const res = prev ? await R.beiAgain(E, ui, { ...BEI_CFG, want: wantBei() }, prev) : await R.bei(E, ui, { ...BEI_CFG, want: wantBei() }); ui.guard(id);
  const c = res.cups[0].position.clone().lerp(res.cups[1].position, .5); const pp = E.project(c);
  const tag = ui.inkTag(BEI_NAME[res.kind] + (o.small ? `<small>${o.small}</small>` : ''), pp.x, pp.y - 20);
  if (res.kind === 'holy') { A.play('chime2', { vol: .8, wet: .6 }); E.burst(3, 'spark', c, { rate: 14, dur: .3, speed: .35 }); }
  else A.play('bell', { vol: .35, wet: .5 });
  res.tag = tag; res.c = c;
  return res;
}
// ── 掷圣杯：先选掷几杯（1–9），一杯一杯掷，每杯都标出杯名；掷完可以「再掷」（回到选杯数）或「就这样」。
// 杯帖只在「就这样」时出，按最后那一组来讲。三种杯：圣杯＝一平一凸，应允；笑杯＝两个平面朝天，笑而不答；阴杯＝两个凸面朝天，暂不允。
async function chooseCount() {
  await ui.say('丸嬷', '这回掷几杯？<span class="sm">一杯问一句；想稳当些，就连掷三杯、九杯。</span>', { face: false, wait: false });
  const i = await ui.choose([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [(n === 1 ? '一' : cnNum(n)) + ' 杯']), { grid: true });
  A.synth.glint(.06, 1318);
  return i + 1;
}
const BEI_SHORT = { holy: '圣', laugh: '笑', yin: '阴' };
function beiHud(n) {
  const hud = document.createElement('div'); hud.className = 'streak beiHud';
  hud.innerHTML = `<div class="l">掷 ${cnNum(n)} 杯</div><b>0 / ${n}</b><div class="h">${'<i></i>'.repeat(n)}</div>`;
  ui.layer.appendChild(hud); requestAnimationFrame(() => hud.classList.add('on'));
  return {
    el: hud,
    set(res, pop) {
      const b = hud.querySelector('b'); b.textContent = `${res.length} / ${n}`; if (pop) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      hud.querySelector('.h').innerHTML = Array.from({ length: n }, (_, i) => res[i] ? `<i class="${res[i]}">${BEI_SHORT[res[i]]}</i>` : '<i></i>').join('');
    },
    done(txt) { hud.querySelector('.l').textContent = txt; },
    remove() { hud.classList.remove('on'); setTimeout(() => hud.remove(), 500); },
  };
}
// 掷一组：n 杯，一杯一杯来；返回 { res:[kind...], prev, hud }
async function beiSeries(id, n, prev) {
  const H = '丸嬷';
  ui.dock('top'); // 对话框挂上方，不挡落桌的筊杯
  const hud = beiHud(n);
  ui.brief(H, n === 1 ? '双手捧杯，上下摇一摇，心里默念。<span class="sm">摇好了点「抛出」，或往上一甩。</span>' : `好，一共掷${cnNum(n)}杯。<span class="sm">每一杯都先上下摇一摇，摇好了点「抛出」。</span>`, 3000, { voice: n === 1 ? 'A03' : null, face: false });
  const res = [], said = {};
  for (let t = 1; t <= n; t++) {
    prev = await throwBei(id, prev, { small: n > 1 ? `第${cnNum(t)}杯` : '' }); ui.guard(id);
    res.push(prev.kind); hud.set(res, true);
    const last = t === n, allHoly = res.every(k => k === 'holy');
    if (last && n >= 3 && allHoly) {
      if (n === 9) await superLuck(id, n);
      else { A.play('gong', { vol: .4, wet: .6 }); ui.brief(H, `${cnNum(n)}连圣杯！杯杯都应，妈祖连连点头。`, 3000, { face: false }); }
    } else {
      // 每杯一句：只讲杯意，不催人重掷；配音只在第一次出现这种杯、且后面还有杯时放（配音里有"再来一次"）
      const v = { holy: 'A04', laugh: 'A05', yin: 'A06' }[prev.kind];
      const useV = !said[prev.kind] && (prev.kind === 'holy' || !last); said[prev.kind] = 1;
      const line = useV ? { holy: '圣杯！一平一凸，妈祖应你啦。', laugh: '笑杯，两面朝天。妈祖在笑，是问得不清楚，再讲一遍。', yin: '阴杯，两面伏地。勿惊，再来一次。' }[prev.kind] : pick(WX.MAZU.quick[prev.kind]);
      ui.brief(H, line + (!last ? `<span class="sm">还有 ${cnNum(n - t)} 杯。</span>` : ''), 2400, { voice: useV ? v : null, face: false });
    }
    await sleep(ui.rm ? 10 : 1500); ui.guard(id);
    prev.tag.remove();
  }
  const c = { holy: 0, laugh: 0, yin: 0 }; res.forEach(k => c[k]++);
  hud.done(n === 1 ? '掷 完 了' : `${cnNum(n)} 杯 掷 完`);
  return { res, prev, hud, count: c };
}
// 一组掷完的一句话
function beiTally(r) {
  const n = r.res.length, c = r.count;
  if (n === 1) return { holy: '圣杯，妈祖应了。', laugh: '笑杯，妈祖笑而不答。', yin: '阴杯，这一杯妈祖没应。' }[r.res[0]];
  return `${cnNum(n)}杯里，` + ['holy', 'laugh', 'yin'].filter(k => c[k]).map(k => `${cnNum(c[k])}个${BEI_NAME[k]}`).join('、') + '。';
}
// 杯帖：按最后那一组来讲
function beiHtml(res, topic, knot, feel) {
  const M = WX.MAZU, n = res.length, c = { holy: 0, laugh: 0, yin: 0 }; res.forEach(k => c[k]++);
  const mx = Math.max(c.holy, c.laugh, c.yin), tops = ['holy', 'laugh', 'yin'].filter(k => c[k] === mx);
  let L;
  if (n === 1 && res[0] === 'holy') { const h = M.holy[0]; L = [...h[pickFresh('mazu1', h.length, 1)]]; L[0] = '圣杯'; }
  else if (n === 1) { const o = M.one[res[0]]; L = o[pickFresh('mazuO' + res[0], o.length, 1)]; }
  else if (c.holy === n) { const S = M.streak; L = S[pickFresh('mazuS', S.length, 1)].map(x => x.replace(/\{n\}/g, cnNum(n))); }
  else L = M.mix[tops.length === 1 ? tops[0] : 'even'];
  const [ttl, a, b, c2, d, note] = L;
  // 白话的顺缓：圣杯最多为顺；笑杯最多是"答在你心"；其余（阴杯最多、几种一样多）为缓
  const dir = tops.length === 1 && tops[0] === 'holy' ? 'up' : tops.length === 1 && tops[0] === 'laugh' ? 'laugh' : 'down';
  const med = !!(knot && knot.both) || (!knot && topic.k === '身体');
  const lead = med ? '身子的事，妈祖只管安心，病交给大夫。你求的这几杯，是求一个心定。'
    : dir === 'up' ? `妈祖这回是应了的。拿它照你${kk(knot)}——`
      : dir === 'laugh' ? `妈祖笑而不答，是把答案留给你：${kk(knot)}怎么办，你心里先冒出来的那个念头，多半就是了。`
        : `妈祖这回没急着点头，不是不疼你。拿它照你${kk(knot)}——`;
  const BR2 = WX.BEIREAD, signs = [BR2.count(n)];
  if (n >= 2 && c.holy === n) signs.push(BR2.allHoly);
  else {
    signs.push(BR2.first[res[0]]);
    if (n >= 2) signs.push(BR2.last[res[n - 1]]);
    const flips = res.filter((k, i) => i && k !== res[i - 1]).length;
    if (n >= 4 && flips >= n - 1) signs.push(BR2.flip);
    else if (n >= 3 && c.yin >= 2 && c.holy) signs.push(BR2.manyYin);
    else if (n >= 3 && c.laugh >= 2) signs.push(BR2.manyLaugh);
  }
  const row = `<div class="beiRow">${res.map(k => `<span class="${k}">${BEI_SHORT[k]}<small>${M.sym[k]}</small></span>`).join('')}</div>`;
  const tally = n > 1 ? `<p class="src">${cnNum(n)}杯：${['holy', 'laugh', 'yin'].filter(k => c[k]).map(k => `${M.name[k]}${cnNum(c[k])}`).join('，')}。平为阳⚊，凸为阴⚋。</p>` : `<p class="src">平为阳⚊，凸为阴⚋。</p>`;
  return `<h4>${esc(ttl)}</h4>${row}${tally}<div class="poem">${esc(a)}<br>${esc(b)}<br>${esc(c2)}<br>${esc(d)}</div>
    <h5>杯意</h5><p>${esc(note)}</p>
    <h5>老例</h5><p class="dim">${esc(M.laoli)}</p>
    <div class="divi"></div>
    ${baihua({ topic, feel, knot, dir: dir === 'up' ? 'up' : 'down', lead, signs: signs.map(esc) })}
    <span class="seal">妈祖庙 · 丸嬷</span>`;
}
// 掷到满意为止：选杯数 → 掷 → 再掷 / 就这样；返回最后一组
async function beiLoop(id, o = {}) {
  let prev = null, last = null;
  for (; ;) {
    if (o.scene !== false) { await ui.veil(async () => { E.stopAll(); ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('mazu_cu'); }, 'dark', 500); ui.guard(id); prev = null; }
    ui.dock('top');
    const n = await chooseCount(); ui.guard(id); ui.hush();
    last = await beiSeries(id, n, prev); ui.guard(id); prev = last.prev;
    await ui.say('丸嬷', beiTally(last) + '<span class="sm">还想再掷，就重新选几杯；就这样的话，阿嬷给你看杯帖。</span>', { face: false, wait: false });
    const c = await ui.choose([['再 掷', '重新选掷几杯'], ['就这样', '按这一回出杯帖']], { autoPick: 1 }); ui.guard(id);
    last.hud.remove(); ui.hush(); ui.dock(null);
    if (c === 1) break;
    o.scene = false; // 再掷：就在桌上接着来，不用重新进特写
    E.viewTo(.5, .5, 1, .6);
  }
  E.viewTo(.5, .5, 1, 1);
  return last;
}
async function beiSheet(id, res, topic, acts, knot, feel) {
  const sh = ui.sheet([{ cls: 'jie', folds: 3, html: beiHtml(res, topic, knot, feel) }]);
  await sh.open(0); ui.guard(id);
  const c = await sh.addActs(acts); ui.guard(id);
  await sh.close(); ui.guard(id);
  return c;
}
async function mazu(id) {
  const H = '丸嬷';
  await ui.say(H, '来啦。先在妈祖面前站好。<span class="sm">（潮汕话）</span>', { voice: 'A01', face: false }); ui.guard(id);
  let topic = await askTopic('mazu', '心里同妈祖讲：你是谁，住哪里，想问什么事。<span class="sm">问的是哪一类？</span>', 'A02'); ui.guard(id);
  const feel = await askFeel('mazu', id, '这件事搁在你心里，更像哪一种？<span class="sm">同阿嬷讲，阿嬷不笑你。</span>');
  const knot = await askKnot('mazu', id, topic, '这桩心事，系在哪一处？<span class="sm">点一个，阿嬷替你同妈祖讲。</span>'); ui.guard(id);
  // 合掌：灵粒飞到妈祖像前
  ui.hush();
  const statue = E.at(.22, .32, .05);
  E.bodyA = .6; E.glowK = 1.3; E.place(E.air(.9, 1.05, 1.05)); E.go(statue, { k: 5, c: 2.6 });
  E.hint(statue, '合掌默念');
  await ui.tapOrWait(ui.rm ? 10 : 8000); ui.guard(id); E.hint(null);
  A.play('bell', { vol: .5, wet: .7 }); A.synth.hum(.1, 110);
  E.light(0, .22, .32, .15, 0, '#ffb070'); await E.tween(1.6, k => E.lightI(0, Math.sin(k * Math.PI) * .8)); ui.guard(id);
  const last = await beiLoop(id); ui.guard(id);
  await beiSheet(id, last.res, topic, [['收好了']], knot, feel);
  await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('mazu'); await scene('mazu_def'); }, 'dark', 500); ui.guard(id);
  await ending('mazu', id, {
    topic, pouchLine: '来，阿嬷给你一个锦囊，拉开看看。', pouchVoice: 'A08', seal: '妈祖庙 · 丸嬷', afterKit: '收好啦，比掷多少杯都灵。', afterKitVoice: 'A09',
    lampLine: '妈祖面前有灯，海上的船看得见。要不要供一盏浪灯？',
    bye: '慢慢行。回去记得食饭。', byeVoice: 'A10',
  });
}

// ═════════ 报生辰（真太阳时 / 星盘）═════════
// 填生辰（相馆=琥珀罗盘、星殿=星座连线：只取方案图中间的面板——毛玻璃虚化真实场景 + 从方案图抠出的字和线，可变部分由网页补上）
function birthForm(k) {
  const v = store.get('birth', { sex: '女', cal: 'solar', date: '1995-06-15', time: '08:30', unk: false, prov: 0, city: 0, zi: 1, leap: false });
  const C = WX.CITIES, X = k === 'xing';
  const P = (x0, y0, x1, y1) => `left:${x0 / 6.08}%;top:${y0 / 10.88}%;width:${(x1 - x0) / 6.08}%;height:${(y1 - y0) / 10.88}%`;
  const L = X
    ? { date: [255, 446, 400, 476], time: [255, 520, 400, 550], unk: [400, 520, 464, 550], city: [255, 595, 472, 625], leap: [400, 446, 464, 476], go: [165, 770, 442, 838] }
    : { date: [232, 508, 420, 540], time: [232, 594, 420, 624], unk: [420, 594, 488, 624], city: [232, 681, 525, 711], leap: [420, 508, 488, 540], go: [128, 785, 480, 858] };
  const f = document.createElement('div'); f.className = 'bfx bf_' + k;
  const rings = X ? '' : [['fsex', '男', 262, 342, 80], ['fsex', '女', 357, 342, 80], ['fcal', 'solar', 261, 432, 90], ['fcal', 'lunar', 357, 432, 90]]
    .map(([g, val, x, y, d]) => `<button class="ring" data-g="${g}" data-v="${val}" aria-label="${{ solar: '公历', lunar: '农历' }[val] || val}" style="${P(x - d / 2, y - d / 2, x + d / 2, y + d / 2)}"><i style="background-image:url(img/bf_g_${{ 男: 'nan', 女: 'nv', solar: 'gong', lunar: 'nong' }[val]}.png)"></i></button>`).join('');
  const radios = !X ? '' : [['solar', 295, 683, 270, 362], ['lunar', 415, 683, 392, 482]]
    .map(([val, x, y, a, b]) => `<button class="rad" data-g="fcal" data-v="${val}" style="${P(a, y - 18, b, y + 18)}"><i style="left:${(x - a) / (b - a) * 100}%"></i></button>`).join('');
  const PB = X ? [45, 296, 563, 862] : [55, 120, 549, 888]; // 面板在方案图里的位置
  f.innerHTML = `<div class="bfi"><div class="bfg" style="${P(PB[0] - 34, PB[1] - 40, PB[2] + 34, PB[3] + 40)}"></div><div class="bfd" style="${P(...PB)};background-image:url(img/bfp_${k}.webp)"></div>${rings}${radios}
    <label class="fld" style="${P(...L.date)}"><span class="val" id="vdate"></span><input type="date" id="fdate" min="1901-01-01" max="2099-12-31" value="${esc(v.date)}"></label>
    <label class="tg" id="leapl" style="${P(...L.leap)}" hidden><input type="checkbox" id="fleap" ${v.leap ? 'checked' : ''}><span>闰月</span></label>
    <label class="fld" style="${P(...L.time)}"><span class="val" id="vtime"></span><input type="time" id="ftime" value="${esc(v.time)}"></label>
    <label class="tg" style="${P(...L.unk)}"><input type="checkbox" id="funk" ${v.unk ? 'checked' : ''}><span>不记得</span></label>
    <div class="fld two" style="${P(...L.city)}"><select id="fprov">${C.map((p, i) => `<option value="${i}" ${+v.prov === i ? 'selected' : ''}>${esc(p[0])}</option>`).join('')}</select><em>·</em><select id="fcity"></select></div>
    <button class="go" id="fgo" style="${P(...L.go)}" aria-label="${X ? '请星光落下' : '请先生排盘'}"></button></div>`;
  ui.layer.appendChild(f); // 'on' 等毛玻璃底画好一帧后再加（先面板、后文字）
  // 面板里的虚化：整屏画面缩小复制进来，CSS 模糊，面板裁出中间这一块
  const g = f.querySelector('.bfg'), mc = document.createElement('canvas'); g.appendChild(mc);
  const fitM = () => { const sr = ui.stage.getBoundingClientRect(), gr = g.getBoundingClientRect(); mc.width = Math.max(2, Math.round(sr.width / 4)); mc.height = Math.max(2, Math.round(sr.height / 4)); Object.assign(mc.style, { left: (sr.left - gr.left) + 'px', top: (sr.top - gr.top) + 'px', width: sr.width + 'px', height: sr.height + 'px' }); };
  requestAnimationFrame(() => requestAnimationFrame(fitM)); setTimeout(fitM, 1100);
  const unM = E.mirror(mc);
  setTimeout(() => f.isConnected && f.classList.add('on'), ui.rm ? 0 : 260);
  const qb = $('#bQuick'), qbH = qb.hidden; qb.hidden = true; // 填表时不露快速直达
  const upd = () => f.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', b.dataset.v === v[b.dataset.g === 'fsex' ? 'sex' : 'cal']));
  const onCal = () => { f.querySelector('#leapl').hidden = v.cal !== 'lunar'; };
  f.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { v[b.dataset.g === 'fsex' ? 'sex' : 'cal'] = b.dataset.v; upd(); onCal(); A.synth.tick(.15, 2200); });
  upd(); onCal();
  const prov = f.querySelector('#fprov'), city = f.querySelector('#fcity');
  const fillCity = (keep) => { const list = C[+prov.value][1]; city.innerHTML = list.map((c, i) => `<option value="${i}">${esc(c[0])}</option>`).join(''); city.value = keep && +v.prov === +prov.value ? v.city : 0; };
  prov.onchange = () => fillCity(false); fillCity(true);
  const unk = f.querySelector('#funk'), tm = f.querySelector('#ftime'); const onUnk = () => { tm.disabled = unk.checked; tm.parentNode.classList.toggle('off', unk.checked); showV(); }; unk.onchange = onUnk;
  // 日期、时间用自己的字显示（系统控件只负责弹出选择器）
  const dIn = f.querySelector('#fdate');
  const showV = () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dIn.value);
    f.querySelector('#vdate').textContent = m ? `${+m[1]}年${+m[2]}月${+m[3]}日` : '请选择出生日期';
    f.querySelector('#vtime').textContent = unk.checked ? '不记得了' : (tm.value || '请选择出生时间');
  };
  dIn.oninput = dIn.onchange = showV; tm.oninput = tm.onchange = showV; onUnk();
  // 第十轮 bug：连点推对话时，落在「排盘」按钮上的那一下会直接把表交掉 → 面板完全出来、且手指离开过屏幕后才接受点击
  let armed = false, downOK = false;
  let armedAt = 0; setTimeout(() => { armed = true; armedAt = performance.now(); f.classList.add('ready'); }, ui.rm || ui.auto ? 0 : 1600);
  // 连点的那一串里的任何一下都不算（和上一下隔不到 .7 秒）；要停一下、看清面板再点
  f.addEventListener('pointerdown', e => { const t = performance.now(); downOK = armed && t - (window.__prevPD || 0) > 700 && t - armedAt > 350; }, true);
  if (ui.auto) setTimeout(() => { downOK = true; f.querySelector('#fgo').click(); }, 1800);
  return new Promise(res => {
    f.querySelector('#fgo').onclick = e => {
      if (!armed || !downOK) return;
      v.date = f.querySelector('#fdate').value; v.time = tm.value || '12:00'; v.unk = unk.checked; v.prov = +prov.value; v.city = +city.value; v.leap = f.querySelector('#fleap').checked;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) { f.querySelector('#fdate').focus(); return; }
      ui.sparks(e.clientX, e.clientY); A.synth.glint(.08, 1318);
      f.querySelector('#fgo').classList.add('press');
      store.set('birth', v);
      const c = C[v.prov][1][v.city];
      setTimeout(() => { f.classList.add('out'); qb.hidden = qbH; setTimeout(() => { unM(); f.remove(); }, 900); }, ui.rm ? 0 : 260);
      res({ ...v, cityName: c[0], lat: c[1], lon: c[2], tz: c[3] || 'Asia/Shanghai' });
    };
  });
}
function solarDate(b) {
  const [y, m, d] = b.date.split('-').map(Number);
  if (b.cal === 'lunar') { const s = Lunar.fromYmd(y, b.leap ? -m : m, d).getSolar(); return [s.getYear(), s.getMonth(), s.getDay()]; }
  return [y, m, d];
}

// ── 八字规则 ──
const WXG = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水', 寅: '木', 卯: '木', 巳: '火', 午: '火', 辰: '土', 戌: '土', 丑: '土', 未: '土', 申: '金', 酉: '金', 亥: '水', 子: '水' };
const WXC = { 木: 'inherit', 火: 'inherit', 土: 'inherit', 金: 'inherit', 水: 'inherit' }; // 2.3：八字一律用纸上墨色，不分五行上色
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }, KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const MOTHER = Object.fromEntries(Object.entries(SHENG).map(([a, b]) => [b, a]));
const YANG = new Set(['甲', '丙', '戊', '庚', '壬']);
function shishen(dm, g) {
  const a = WXG[dm], b = WXG[g], same = YANG.has(dm) === YANG.has(g);
  if (a === b) return same ? '比肩' : '劫财';
  if (SHENG[a] === b) return same ? '食神' : '伤官';
  if (KE[a] === b) return same ? '偏财' : '正财';
  if (KE[b] === a) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}
const BR = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
function bazi(b) {
  const [y, m, d] = solarDate(b), [hh, mm] = b.unk ? [12, 0] : b.time.split(':').map(Number);
  const utc = WXChart.localToUTC(y, m, d, hh, mm, b.tz), tst = WXChart.trueSolar(utc.date, b.lon);
  const useT = b.unk ? null : tst;
  const sol = useT ? Solar.fromYmdHms(useT.y, useT.m, useT.d, useT.h, useT.mi, 0) : Solar.fromYmdHms(y, m, d, 12, 0, 0);
  const lunar = sol.getLunar(), ec = lunar.getEightChar(); ec.setSect(b.zi || 1);
  const cols = [['年柱', ec.getYear(), ec.getYearShiShenGan(), ec.getYearNaYin()], ['月柱', ec.getMonth(), ec.getMonthShiShenGan(), ec.getMonthNaYin()], ['日柱', ec.getDay(), '日主', ec.getDayNaYin()], ['时柱', b.unk ? '？？' : ec.getTime(), b.unk ? '时辰不详' : ec.getTimeShiShenGan(), b.unk ? '' : ec.getTimeNaYin()]];
  const cnt = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 }; cols.forEach(c => [...c[1]].forEach(ch => WXG[ch] && cnt[WXG[ch]]++));
  const dm = ec.getDayGan(), dEl = WXG[dm];
  // 身强弱：同我、生我者的个数（月令加倍）
  let sup = 0, tot = 0;
  cols.forEach((c, ci) => [...c[1]].forEach((ch, j) => { if (!WXG[ch] || (ci === 2 && j === 0)) return; const w = ci === 1 && j === 1 ? 2 : 1; tot += w; if (WXG[ch] === dEl || WXG[ch] === MOTHER[dEl]) sup += w; }));
  const ratio = sup / Math.max(1, tot), strong = ratio >= .5 ? '旺' : ratio <= .3 ? '弱' : '中';
  const xi = strong === '旺' ? SHENG[dEl] : strong === '弱' ? MOTHER[dEl] : Object.entries(cnt).sort((a, b2) => a[1] - b2[1])[0][0];
  const now = Solar.fromDate(new Date()).getLunar();
  const yg = now.getYearGanByLiChun(), ss = shishen(dm, yg);
  const yun = ec.getYun(b.sex === '男' ? 1 : 0), dys = yun.getDaYun().slice(1, 7).map(x => x.getGanZhi() + '（' + x.getStartYear() + '）');
  const hourBr = b.unk ? null : ec.getTime()[1];
  return { y, m, d, utc, tst, lunar, ec, cols, cnt, dm, dEl, strong, xi, ss, yg, nowYear: now.getYearInGanZhiByLiChun(), yun, dys, hourBr };
}

// 命帖：真太阳时 + 四柱
// 起运：从出生那天算起，过多久交第一步大运（不是从今天算）
function yunLine(yun) {
  const Y = yun.getStartYear(), M = yun.getStartMonth(), D = yun.getStartDay(), st = yun.getStartSolar();
  const span = `${Y ? Y + '年' : ''}${M ? M + '个月' : ''}${D ? D + '天' : ''}` || '不到一天';
  return `出生后${span}起运，${st.getYear()}年${st.getMonth()}月交第一步大运，往后每十年换一步`;
}
function mingHtml(z, b) {
  const dst = b.tz === 'Asia/Shanghai' && z.utc.offset !== 480;
  const calc = b.unk ? `出生时辰不详：只排年、月、日三柱，时柱空着，不编造。`
    : `${b.cal === 'lunar' ? `农历${b.leap ? '闰' : ''}${b.date.slice(5).replace('-', '月')}日 → 公历 ${z.y}年${z.m}月${z.d}日<br>` : ''}钟表时间 <b>${z.y}-${pad2(z.m)}-${pad2(z.d)} ${esc(b.time)}</b>（${esc(b.cityName)}${dst ? '，当年夏令时，已减一小时' : ''}）<br>经度 ${b.lon.toFixed(2)}°，修正 ${Math.round(b.lon * 4 - z.utc.offset) >= 0 ? '+' : ''}${Math.round(b.lon * 4 - z.utc.offset)} 分；均时差 ${z.tst.eot >= 0 ? '+' : ''}${z.tst.eot.toFixed(1)} 分<br>真太阳时 <b>${z.tst.y}-${pad2(z.tst.m)}-${pad2(z.tst.d)} ${pad2(z.tst.h)}:${pad2(z.tst.mi)}</b> · 子时${(b.zi || 1) == 1 ? '23 点换日' : '0 点换日'}`;
  return `<h4>命 帖</h4><div class="meta">${esc(b.sex)}命 · 生肖${esc(z.lunar.getYearShengXiao())} · ${esc(z.lunar.toString())}</div>
    <div class="pillars">${z.cols.map((c, i) => `<div class="pl"><small>${c[0]}</small><div class="gz" data-i="${i}">${[...c[1]].map(ch => `<span style="color:${WXC[WXG[ch]] || 'inherit'}">${ch}</span>`).join('<br>')}</div><small>${esc(c[2])}</small><small>${esc(c[3])}</small></div>`).join('')}</div>
    <div class="wx">${Object.entries(z.cnt).map(([k2, n]) => `<span style="color:${WXC[k2]}">${k2} ${n}</span>`).join('')}</div>
    <p style="text-align:center">日主 <b>${z.dm}${z.dEl}</b> · ${z.strong === '旺' ? '偏旺' : z.strong === '弱' ? '偏弱' : '近中和'}${Object.entries(z.cnt).filter(x => !x[1]).map(x => ' · 缺' + x[0]).join('')} · 喜用 <b>${z.xi}</b></p>
    <p style="font-size:.84em;text-align:center;opacity:.85">${esc(yunLine(z.yun))}<br>大运（括号里是交运年份）：${esc(z.dys.join('、'))}</p>
    <div class="calc">${calc}<br>年柱以立春交节为界，月柱以十二节为界，交节时刻按天文历算到分钟。</div>`;
}
// 2.1 相馆的帖：上一张命帖（四柱、十神、纳音、五行、大运），下一张测字 + 白话
function xiangDir(z) {
  if (z.strong === '旺') return 'up';
  if (z.strong === '弱') return 'down';
  return ['食神', '正财', '正官', '正印', '比肩', '偏财'].includes(z.ss) ? 'up' : 'down';
}
// 八字里哪一行最多、缺哪一行（时辰不详时只说多的，不说缺）
function wxLine(z, b) {
  const E2 = Object.entries(z.cnt), mx = Math.max(...E2.map(x => x[1])), many = E2.find(x => x[1] === mx);
  const lack = E2.filter(x => !x[1]).map(x => x[0]);
  const a = mx >= 3 ? WX.WXMANY[many[0]].replace('{n}', cnNum(mx)) : '';
  const l = b.unk ? '' : lack.length ? WX.WXLACK[lack[0]] : WX.WXLACK.none;
  return esc(a + l);
}
function piCeziPapers(z, b, topic, knot, rd, feel) {
  const X = WX.XIANG, el = X.el[z.xi], dir = xiangDir(z);
  const med = !!(knot && knot.both) || (!knot && topic.k === '身体');
  const zEl = Object.keys(WX.ZI5).find(e => WX.ZI5[e].includes(rd.ch));
  const ming = z.strong === '旺' ? `你是${z.dm}${z.dEl}日主，命里自身有力。${kk(knot)}，你扛得起，也推得动，要防的是一个人闷头使劲。`
    : z.strong === '弱' ? `你是${z.dm}${z.dEl}日主，命里身弱。${kk(knot)}，一个人硬扛不来，得借人的力，开口求人不丢人。`
      : dir === 'up' ? `你是${z.dm}${z.dEl}日主，命里不偏不倚，今年${z.ss}当头，${kk(knot)}是能往前走一步的。` : `你是${z.dm}${z.dEl}日主，命里不偏不倚，今年${z.ss}当头，${kk(knot)}宜稳不宜冲。`;
  const ziLine = `你挑的是「${esc(rd.ch)}」，又亲手写了一遍。字从你命里喜的${esc(z.xi)}行来，是给你补的那一口气：这阵子做这件事，记着往${esc(z.xi)}上靠。`;
  const cz = `<h4>测 字</h4>
    <div class="bigzi">${esc(rd.ch)}</div>
    ${zEl ? `<p class="src">「${esc(rd.ch)}」属${zEl}，从你命里喜用的${esc(z.xi)}行取来。</p>` : ''}
    <h5>拆字</h5>${rd.sec.head}${rd.sec.struct}
    <h5>看笔</h5>${rd.sec.hand}
    <h5>命局</h5><p>${esc(X.dm[z.dm])}</p><p>${esc(X.strong[z.strong])}</p>
    <h5>流年 · ${esc(z.nowYear)}</h5><p>今年天干为${esc(z.yg)}，于你${esc(X.ss[z.ss])}</p>
    <h5>宜</h5><p>命里喜<b>${z.xi}</b>：颜色宜${esc(el.c)}，方位宜${esc(el.dir)}，做事宜在${esc(el.t)}。${esc(el.act)}。</p>
    <div class="divi"></div>
    ${baihua({ topic, feel, knot, dir, lead: med ? esc(`你是${z.dm}${z.dEl}日主。身子的事听大夫的，我这儿只看心气。`) : `落到你${kk(knot)}上——`, signs: [med ? '' : ming, wxLine(z, b), esc(WX.SSKNOT[z.ss] || ''), ziLine] })}
    <span class="seal">相馆 · 玄微</span>`;
  return [{ cls: 'ming', folds: 3, html: mingHtml(z, b) }, { cls: 'jie', folds: 4, html: cz }];
}
// 先展开命帖（四柱一柱一柱显出来），再展开测字帖
async function xiangSheet(id, z, b, topic, knot, rd, acts, feel) {
  const sh = ui.sheet(piCeziPapers(z, b, topic, knot, rd, feel));
  await sh.open(0); ui.guard(id);
  const gz = [...sh.papers[0].querySelectorAll('.gz')];
  for (const g of gz) { g.classList.add('in'); A.synth.tick(.06, 1200); await sleep(ui.rm ? 5 : 450); }
  A.play('bell', { vol: .4, wet: .7 });
  ui.brief('玄微先生', `四柱排出来了。日主${z.dm}${z.dEl}，喜${z.xi}。<span class="sm">往下翻，是你写的那个字。</span>`, 3600, { face: false });
  await sleep(ui.rm ? 10 : 1800); ui.guard(id);
  await sh.open(1); ui.guard(id);
  const c = await sh.addActs(acts); ui.guard(id);
  ui.hush();
  await sh.close(); ui.guard(id);
  return c;
}
// 取字：按喜用五行，从偏旁属该行的字里取五个（不再随机抓字）
function pickZi(id, xi) {
  const zs = []; const pool = [...(WX.ZI5[xi] || WX.ZI5['土'])];
  while (zs.length < 5) zs.push(pool.splice((rnd() * pool.length) | 0, 1)[0]);
  const w = document.createElement('div'); w.className = 'ziPick';
  const pos = [[22, 30], [70, 26], [46, 44], [20, 60], [74, 58]];
  w.innerHTML = zs.map((z, i) => `<button style="left:${pos[i][0]}%;top:${pos[i][1]}%;--d:${(i * .37).toFixed(2)}s;--t:${(3.6 + i * .3).toFixed(1)}s">${z}</button>`).join('') + '<p class="tip">挑一个，看着顺眼的</p>';
  ui.layer.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
  A.synth.glint(.08, 988); setTimeout(() => A.synth.glint(.06, 1318), 400);
  return new Promise(res => {
    w.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      w.onclick = null; b.classList.add('pick'); w.classList.add('picked'); ui.sparks(e.clientX, e.clientY); A.synth.glint(.1, 1568); A.synth.hum(.08, 196);
      setTimeout(() => { w.classList.remove('on'); setTimeout(() => w.remove(), 700); res(b.textContent); }, ui.rm ? 10 : 1100);
    };
    if (ui.rm || ui.auto) setTimeout(() => w.querySelector('button')?.click(), ui.rm ? 50 : 2200);
  });
}

// ═════════ 相馆 · 测字（玄微先生）：生辰是取字的一步 ═════════
async function xiang(id) {
  const H = '玄微先生';
  await ui.say(H, '来了？坐。茶刚沏好，不急着算。', { voice: 'X01' }); ui.guard(id);
  ui.hush();
  const cup = E.at(.63, .72, .02);
  E.bodyA = .6; E.glowK = 1.3; E.place(E.air(.95, .95, 1.05)); E.go(cup.clone().add(new E.THREE.Vector3(0, .05, .05)), { k: 5, c: 2.6 });
  E.hint(cup, '端茶');
  await ui.tapOrWait(ui.rm ? 10 : 9000); ui.guard(id); E.hint(null);
  A.play('pour', { vol: .6 }); E.emit(1, 'smoke', E.at(.63, .69, .03), { rate: .5, spread: .006 });
  E.light(0, .63, .71, .06, .5, '#ffcf90');
  E.go(E.at(.63, .6, .2), { k: 4, c: 2.6 });
  await sleep(ui.rm ? 10 : 1600); ui.guard(id);
  const topic = await askTopic('xiang', '算命这事儿，先得知道你为什么来。', 'X02'); ui.guard(id);
  await ui.say(H, WX.XIANG.topic[topic.k]); ui.guard(id);
  const feel = await askFeel('xiang', id, '那这件事搁在你心里，更像哪一种？');
  const knot = await askKnot('xiang', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
  await ui.say(H, '我大概听明白了。把生辰报给我。', { voice: 'X03' }); ui.guard(id);
  await ui.say(H, '今天给你测一个字。字不凭空来——先排你的生辰，我从你命里取几个字给你挑。', { face: false }); ui.guard(id);
  ui.hush(); E.emit(1, null, new E.THREE.Vector3()); E.lightI(0, 0);
  const b = await birthForm('xiang'); ui.guard(id);
  const z = bazi(b);
  await ui.say(H, '把罗盘请出来。按你出生那地方的太阳，先把时辰校准。', { voice: 'X04', wait: false });
  await sleep(ui.rm ? 10 : 1500);
  await ui.veil(async () => { ui.noPerson(); R.clearProps(E); await scene('xiang_cu'); }, 'dark', 600); ui.guard(id);
  ui.hush();
  const label = z.hourBr ? `转动内盘，对准${z.hourBr}时` : '转动内盘，对准日柱';
  await R.luopan(E, ui, { table: [.12, .14, .72, .4], at: [.4, .245], size: .44, zoom: 1.6, label, color: '#ffcf80' }); ui.guard(id);
  A.play('bell', { vol: .45, wet: .7 });
  if (!b.unk) ui.brief(H, '真太阳时和钟表差的这几分钟，有时候就差一个时辰。', 2600, { voice: 'X05', face: false });
  await sleep(ui.rm ? 10 : 2600); ui.guard(id);
  await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('xiang'); await scene('xiang_def'); }, 'dark', 600); ui.guard(id);
  await ui.say(H, '（摘下墨镜）嗯。我看到了一些东西。你听我慢慢说。', { voice: 'X06', face: 'grave' }); ui.guard(id);
  const rd = await cezi(id, topic, z); ui.guard(id);
  await xiangSheet(id, z, b, topic, knot, rd, [['受教了']], feel); ui.guard(id);
  await ui.say(H, '八字是天给的，字是你自己挑、自己写的。两样对上了，话就不会说偏。'); ui.guard(id);
  await ending('xiang', id, {
    topic, pouchLine: '最后，给你一个锦囊。', seal: '相馆 · 玄微',
    lampLine: '书案上这盏灯，陪我看了几十年的命书。你要愿意，替自己供一盏。',
    bye: '慢走。哪天想聊，茶还是热的。', byeVoice: 'X09',
  });
}

// ═════════ 相馆 · 测字（八字之后：先生从八字里看出几个字 → 挑一个 → 写 → 和八字合成一张帖）═════════
async function cezi(id, topic, z) {
  const H = '玄微先生';
  await ui.say(H, `你命里喜${z.xi}。我从${z.xi}行的字里取了五个。<span class="sm">挑一个你看着顺眼的。</span>`, { face: false, wait: false }); ui.guard(id);
  const ch = await pickZi(id, z.xi); ui.guard(id);
  await ui.say(H, `「${ch}」。好。把它写下来，心里想着那件事，随手写，<em>不用写好看</em>。`, { face: false }); ui.guard(id);
  ui.hush();
  // 写字时桌面不要随镜头漂移（俯拍桌面的深度图一漂就像横向一伸一缩）
  await ui.veil(async () => { ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('xiang_cu', { still: true }); }, 'dark', 500); ui.guard(id);
  const res = await CZ.pad(ui, { tip: `写一个「${ch}」`, autoChar: ch }); ui.guard(id);
  A.play('bell', { vol: .35, wet: .7 });
  const rd = await CZ.read(res, topic, { ch }); ui.guard(id);
  await ui.veil(async () => { E.viewTo(.5, .5, 1, .01); ui.personScene('xiang'); await scene('xiang_def'); }, 'dark', 500); ui.guard(id);
  await ui.say(H, `嗯，「${ch}」。先给你看命帖，再说这个字。`, { face: 'grave', after: 'def' }); ui.guard(id);
  return rd;
}

// ═════════ 星殿 · 星盘 + 塔罗（夜鹭）═════════
// 星盘（第九轮用户选方案 I 古星图金线）：图里白羊在正上方、逆时针排列（已镜像修正，符号贴回正向）
// 黄经 L 在图上的角度 θ = 75° + L（数学角，逆时针）；整盘按上升点转到左边（9 点钟）。日月升降都画在转盘里，跟着盘一起转，永远对得上
function wheelSVG(ch) {
  const C = 350, th = L => (75 + L) * Math.PI / 180;
  const P = (L, r) => [C + r * Math.cos(th(L)), C - r * Math.sin(th(L))];
  const phi = ch.asc ? 180 - 75 - ch.asc.lon : 0; // 上升点放到左边
  const f = n => n.toFixed(1);
  let s = `<svg viewBox="0 0 700 700"><defs><radialGradient id="xwG" cx="350" cy="350" r="310" gradientUnits="userSpaceOnUse"><stop offset=".48" stop-color="#ffd98a" stop-opacity="0"/><stop offset=".75" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient><filter id="xwB"><feGaussianBlur stdDeviation="3"/></filter></defs>`;
  // 太阳所在的星座：那一格亮起来（交界日就两格都淡淡亮）
  const wedge = (i, op) => { const a0 = i * 30, a1 = a0 + 30, [x0, y0] = P(a0, 158), [x1, y1] = P(a1, 158), [x2, y2] = P(a1, 302), [x3, y3] = P(a0, 302); return `<path class="xwS" style="--op:${op}" d="M${f(x0)} ${f(y0)} A158 158 0 0 0 ${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)} A302 302 0 0 1 ${f(x3)} ${f(y3)} Z" fill="url(#xwG)"/>`; };
  const SI = n => WXChart.SIGNS.indexOf(n);
  if (ch.sunSure) s += wedge(SI(ch.sun.sign), .9); else (ch.sunRange || []).forEach(n => s += wedge(SI(n), .5));
  // 上升—下降轴
  if (ch.asc) { const [ax, ay] = P(ch.asc.lon, 152), [dx, dy] = P(ch.desc.lon, 152); s += `<line class="xwL" style="--d:2.9s" x1="${f(ax)}" y1="${f(ay)}" x2="${f(dx)}" y2="${f(dy)}" stroke="#ffe7b0" stroke-width="2" stroke-opacity=".75"/>`; }
  const mk = (L, lab, col, r, d) => { const [x, y] = P(L, r), [lx, ly] = P(L, 152); return `<g class="xwM" style="--d:${d}s"><line x1="350" y1="350" x2="${f(lx)}" y2="${f(ly)}" stroke="${col}" stroke-width="1.6" stroke-opacity=".7"/><circle cx="${f(lx)}" cy="${f(ly)}" r="4" fill="${col}"/><circle cx="${f(x)}" cy="${f(y)}" r="21" fill="${col}" opacity=".35" filter="url(#xwB)"/><circle cx="${f(x)}" cy="${f(y)}" r="16" fill="#120c24" stroke="${col}" stroke-width="2"/><text transform="rotate(${f(phi)} ${f(x)} ${f(y)})" x="${f(x)}" y="${f(y + 6)}" font-size="17" text-anchor="middle" fill="${col}" font-family="WXLongCang,serif">${lab}</text></g>`; };
  s += mk(ch.sun.lon, '日', '#ffd27a', 116, 1.9);
  if (ch.moonSure) s += mk(ch.moon.lon, '月', '#e6ecff', 96, 2.4);
  if (ch.asc) { s += mk(ch.asc.lon, '升', '#ffb3c6', 128, 2.9); s += mk(ch.desc.lon, '降', '#c4b6ff', 128, 3.2); }
  s += '</svg>';
  return `<div class="xw" style="--rot:${f(-phi)}deg"><div class="xwR"><img src="img/xp_wheel.webp?r10" alt="">${s}</div><i class="xwSweep"></i><canvas class="xwTw" width="350" height="350"></canvas></div>`;
}
// 星盘上的星星一闪一闪（只是装饰，不动数据）
function wheelTwinkle(cv) {
  const g = cv.getContext('2d'), N = 46, S = [];
  for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = 40 + Math.random() * 120; S.push({ x: 175 + Math.cos(a) * r, y: 175 + Math.sin(a) * r, p: Math.random() * 6, v: .6 + Math.random() * 1.4, s: .6 + Math.random() * 1.4 }); }
  const t0 = performance.now();
  const st = () => { if (!cv.isConnected) return; const t = (performance.now() - t0) / 1000; g.clearRect(0, 0, 350, 350); g.globalCompositeOperation = 'lighter';
    for (const p of S) { const k = Math.pow(Math.max(0, Math.sin(t * p.v + p.p)), 8); if (k < .02) continue; const r = p.s * (1 + 2.5 * k);
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3); gr.addColorStop(0, `rgba(255,244,214,${k})`); gr.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = gr; g.fillRect(p.x - r * 3, p.y - r * 3, r * 6, r * 6);
      g.fillStyle = `rgba(255,250,235,${k * .8})`; g.fillRect(p.x - r * 2.4, p.y - .35, r * 4.8, .7); g.fillRect(p.x - .35, p.y - r * 2.4, .7, r * 4.8); }
    requestAnimationFrame(st); };
  requestAnimationFrame(st);
}
// 星与牌（ch 为空＝只看牌）
function starHtml(ch, topic, cards, knot, b, feel) {
  const X = WX.XING, M = WX.MAJOR;
  const dg = o => `${Math.floor(o.deg)}°${pad2(Math.floor((o.deg % 1) * 60))}′`;
  const sky = [];
  if (ch) {
    sky.push(ch.sunSure ? `太阳 · ${ch.sun.sign} ${ch.timeKnown ? dg(ch.sun) : ""}`.trim() : `太阳 · ${ch.sunRange.join('或')}（当日交宫）`);
    sky.push(ch.moonSure ? `月亮 · ${ch.moon.sign} ${ch.timeKnown ? dg(ch.moon) : ''}`.trim() : `月亮 · ${ch.moonRange.join('或')}（时辰不详，当日跨宫）`);
    if (ch.asc) sky.push(`上升 · ${ch.asc.sign} ${dg(ch.asc)}　下降 · ${ch.desc.sign}`);
    else sky.push('上升 · 时辰不详，不排');
  }
  const when = b ? `${esc(b.date.replace(/-/g, '.'))} ${b.unk ? '时辰不详' : esc(b.time)} · ${esc(b.cityName)}` : '';
  const dir = cards[2] && cards[2].r ? 'down' : 'up';
  const g = cards[2], gn = g ? `「${esc(M[g.n][0])}」${g.r ? '逆位' : '正位'}` : '';
  const med = !!(knot && knot.both) || (!knot && topic.k === '身体');
  const lead = med ? `身子的事，星和牌都不断，它们照的是你的心：${dir === 'up' ? '心可以松一松。' : '心先慢下来。'}`
    : `${dir === 'up' ? '指引这一张，是在往前推你一把' : '指引这一张，是叫你慢下来'}。拿它照你${kk(knot)}——`;
  const signs = [];
  if (ch) {
    const ZE = WX.ZODIAC_EL;
    if (ch.sunSure && ch.moonSure) {
      const se = ZE[ch.sun.sign], me = ZE[ch.moon.sign];
      signs.push(esc(`太阳在${ch.sun.sign}，月亮在${ch.moon.sign}——${se === me ? WX.SUNMOON.same : WX.SUNMOON[se + me]}${X.moon[ch.moon.sign].replace(/^月亮在.+?：/, '')}`));
    } else signs.push(esc(X.sun[ch.sunSure ? ch.sun.sign : ch.sunRange[0]]) + (ch.moonSure ? esc(X.moon[ch.moon.sign]) : ''));
  }
  if (ch && ch.asc) signs.push(esc(X.asc[ch.asc.sign]) + (topic.k === '姻缘' ? esc(X.desc[ch.desc.sign]) : ''));
  cards.forEach((c, i) => signs.push(`${esc(X.pos[i])}那张是${esc(X.card[c.n][c.r ? 1 : 0])}`));
  const spread = cards.map((c, i) => `<p><b>${esc(X.pos[i])} · ${esc(M[c.n][0])}</b> <span class="en">${esc(M[c.n][1])}</span> · ${c.r ? '逆位' : '正位'}<br><span class="dim">${esc(c.r ? M[c.n][3] : M[c.n][2])}</span></p>`).join('');
  return `<h4>星 与 牌</h4>
    ${ch ? `<h5>天象</h5>${when ? `<p class="src">${when}　回归黄道，按天文历推算</p>` : ''}<div class="sky">${sky.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
    <h5>牌阵 · 三张大阿尔卡那</h5>${spread}<p class="src">牌义依韦特体系（Rider-Waite）。</p>
    <div class="divi"></div>
    ${baihua({ topic, feel, knot, dir, lead, signs })}
    <span class="seal">星殿 · 夜鹭</span>`;
}
// 星盘展示（完整流程和直达共用）
async function showWheel(id, b, ch, y, m, d) {
  const H = '夜鹭';
  const deg = s => `${s.sign}座 ${Math.floor(s.deg)}°${pad2(Math.floor((s.deg % 1) * 60))}′`;
  E.dim = 0; E.tween(1, k => E.dim = k * .45);
  const wb = document.createElement('div'); wb.className = 'wheelBox';
  const sunTxt = ch.sunSure ? deg(ch.sun) : ch.sunRange.join('座或') + '座', moonTxt = ch.moonSure ? deg(ch.moon) : ch.moonRange.join('座或') + '座';
  wb.innerHTML = wheelSVG(ch) + `<div class="stars4"><div><small>太阳</small><b>${esc(sunTxt)}</b></div><div><small>月亮</small><b>${esc(moonTxt)}</b></div><div><small>上升</small><b>${ch.asc ? esc(deg(ch.asc)) : '需出生时间'}</b></div><div><small>下降</small><b>${ch.desc ? esc(deg(ch.desc)) : '需出生时间'}</b></div></div><p class="note">${esc(b.cityName)} · ${b.unk ? '出生时间不详，只给能确定的部分' : `${y}-${pad2(m)}-${pad2(d)} ${esc(b.time)}`}</p>`;
  ui.layer.appendChild(wb); wheelTwinkle(wb.querySelector('.xwTw')); requestAnimationFrame(() => requestAnimationFrame(() => wb.classList.add('on')));
  ui.dock(.005); // 星盘在中间，对话框压到最底下
  A.play('chime2', { vol: .7, wet: .6 });
  wb.querySelectorAll('.stars4 div').forEach((x, i) => setTimeout(() => x.classList.add('in'), (ui.rm ? 0 : 1500) + i * 450));
  ui.say(H, '这是你出生那一刻的天空。', { voice: 'Y05', wait: false, face: false });
  await sleep(ui.rm ? 10 : 3200); ui.guard(id);
  const sg = (ok, o, r) => ok ? o.sign : r.join('或');
  await ui.say(H, ch.asc ? `太阳在${sg(ch.sunSure, ch.sun, ch.sunRange)}，月亮在${sg(ch.moonSure, ch.moon, ch.moonRange)}，那一刻东方地平线上，正升起${ch.asc.sign}。` : `太阳在${ch.sunSure ? ch.sun.sign : ch.sunRange.join('或')}。没有出生时间，上升星座我不替你猜。`, { face: false }); ui.guard(id);
  wb.classList.remove('on'); setTimeout(() => wb.remove(), 1000); E.tween(1, k => E.dim = .45 * (1 - k)); ui.dock(null);
}
async function xing(id) {
  const H = '夜鹭';
  await ui.say(H, '你来了。坐吧，今晚的星星很清楚。', { voice: 'Y01' }); ui.guard(id);
  ui.hush();
  const book = E.at(.84, .72, .02);
  E.bodyA = .6; E.glowK = 1.5; E.place(E.air(.8, .02, 1.05)); E.go(book.clone().add(new E.THREE.Vector3(0, .06, .05)), { k: 5, c: 2.6 });
  E.hint(book, '翻开星图');
  await ui.tapOrWait(ui.rm ? 10 : 9000); ui.guard(id); E.hint(null);
  A.play('page0', { vol: .7 }); A.synth.glint(.1, 1568); E.burst(4, 'mote', book, { rate: 10, dur: .6, spread: .08 });
  E.light(0, .84, .72, .1, 0, '#a8c8ff'); E.tween(1.2, k => E.lightI(0, k * .5));
  await sleep(ui.rm ? 10 : 1200); ui.guard(id);
  const topic = await askTopic('xing', '今晚，是什么让你抬头看天？', 'Y02'); ui.guard(id);
  await ui.say(H, WX.XING.topic[topic.k]); ui.guard(id);
  const feel = await askFeel('xing', id, '它在你心里，是什么样子的？');
  const knot = await askKnot('xing', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
  await ui.say(H, '告诉我你出生的时刻和地方，我替你找回那一晚的天空。', { voice: 'Y03' }); ui.guard(id);
  ui.hush(); E.lightI(0, 0);
  const b = await birthForm('xing'); ui.guard(id);
  const [y, m, d] = solarDate(b), [hh, mm] = b.unk ? [12, 0] : b.time.split(':').map(Number);
  const ch = WXChart.chart({ y, m, d, h: hh, mi: mm, tz: b.tz, lat: b.lat, lon: b.lon, timeKnown: !b.unk });
  const deg = s => `${s.sign}座 ${Math.floor(s.deg)}°${pad2(Math.floor((s.deg % 1) * 60))}′`;
  await ui.say(H, '转动浑天仪，把那一晚的星星对准。', { voice: 'Y04', wait: false });
  await sleep(ui.rm ? 10 : 1400);
  await ui.veil(async () => { ui.noPerson(); R.clearProps(E); await scene('xing_cu'); }, 'dark', 600); ui.guard(id);
  ui.hush();
  await R.hunyi(E, ui, { table: [.05, .58, .55, .8], at: [.24, .62], size: .5, lat: b.lat, label: '左右拨动内环' }); ui.guard(id);
  ui.hush(); // 对准了就收起"转动浑天仪"那句，免得转完还在提示
  await showWheel(id, b, ch, y, m, d);
  const X = WX.XING;
  E.viewTo(.5, .5, 1, 1.2);
  // 塔罗
  ui.say(H, '现在洗牌。心里想着那件事。', { voice: 'Y06', wait: false, face: false });
  const t = await tarot(E, ui, {
    from: [.12, .83], pos: X.pos,
    onFan: () => ui.say(H, '凭感觉，抽三张。不用想。', { voice: 'Y07', wait: false, face: false }),
    onPicked: () => ui.say(H, '翻开它们。', { voice: 'Y08', wait: false, face: false }),
  }); ui.guard(id);
  ui.hush();
  await sleep(ui.rm ? 10 : 1200);
  await t.lift();
  const rHtml = starHtml(ch, topic, t.cards, knot, b, feel);
  const sh = ui.sheet([{ cls: 'jie', folds: 3, html: rHtml }]);
  sh.el.style.paddingTop = '42%';
  await sh.open(0); ui.guard(id);
  await sh.addActs([['我记住了']]); ui.guard(id);
  await sh.close(); await t.close(); ui.guard(id);
  await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('xing'); await scene('xing_def'); }, 'dark', 600); ui.guard(id);
  await ui.say(H, '那一晚的天空，就是这个样子。三张牌，也是你自己抽的。'); ui.guard(id);
  await ending('xing', id, {
    topic, pouchLine: '最后，带一个锦囊走。', pouchVoice: 'Y10', seal: '星殿 · 夜鹭',
    lampLine: '穹顶下有一片星灯。想供一盏，留在这里吗？',
    bye: '晚安。下次抬头的时候，记得今晚。', byeVoice: 'Y11',
  });
}

// ═════════ 直达：熟悉流程后，直接摇签 / 掷圣杯 / 排八字 / 抽塔罗，做完可以再来 ═════════
const QUICK = [
  { k: 'dadian', t: '摇签', s: '大殿 · 观音灵签', fn: quickQian },
  { k: 'mazu', t: '掷圣杯', s: '妈祖庙 · 一到九杯', fn: quickBei },
  { k: 'xiang', t: '测字', s: '相馆 · 报生辰，从八字取字', fn: quickBazi },
  { k: 'xing', t: '星盘', s: '星殿 · 星盘和三张塔罗', fn: quickTarot },
];
function quickMenu() {
  if (document.querySelector('.quick')) return;
  A.synth.glint(.08, 1318);
  const q = document.createElement('div'); q.className = 'quick';
  q.innerHTML = `<div class="box"><h3>快 速 直 达</h3><div class="sub">不走门，直接去做那一件事；做完可以再来</div><div class="g">${QUICK.map((x, i) => `<button data-i="${i}" style="--qc:${THEME[x.k].c[0]}"><b>${x.t}</b><small>${x.s}</small></button>`).join('')}</div><button class="x">${ui.theme === 'hall' ? '关 闭' : '回 中 堂'}</button></div>`;
  stage.appendChild(q); requestAnimationFrame(() => q.classList.add('on'));
  const close = () => { q.classList.remove('on'); setTimeout(() => q.remove(), 450); };
  q.onclick = e => {
    const b = e.target.closest('.g button');
    if (b) { close(); A.synth.glint(.08, 1568); A.hit('tap', { vol: .5 }); const x = QUICK[+b.dataset.i]; run(id => x.fn(id)); }
    else if (e.target.closest('.x') || e.target === q) { close(); if (ui.theme !== 'hall') hall(false); }
  };
}
$('#bQuick').onclick = quickMenu;
window.addEventListener('pointerdown', () => { window.__prevPD = window.__lastPD || 0; window.__lastPD = performance.now(); }, true);
// 收掉浮在画面上的临时层
function clearOverlays() { document.querySelectorAll('.streak,.qbar,.superLuck,.pay,.lampwall,.wheelBox,.inkTag,.sheet,.form,.bfx,.ziPick,.vidTap,.tarot').forEach(e => e.remove()); }
function leaveHall() { doorMist(null); quickBtn(false); hallPQ?.remove(); hallPQ = null; hallLamps.forEach(s => s.remove()); hallLamps = []; }
async function quickPrep(k, id, img, person) {
  await ui.veil(async () => {
    hallPQ?.remove(); hallPQ = null; hallLamps.forEach(s => s.remove()); hallLamps = [];
    clearOverlays(); ui.dock(null); ui.hush(); ui.setTheme(k); E.stopAll(); R.clearProps(E); A.stopVoice(); E.hint(null); E.lightI(0, 0);
    E.viewTo(.5, .5, 1, .01); if (person) ui.personScene(k); else ui.noPerson();
    await scene(img); sounds(k);
    $('#bHome').hidden = false; quickBtn(true); prefetch(k);
  }, 'dark', 500); ui.guard(id);
}
const backToHall = () => ui.veil(() => hall(false, true), 'dark', 600);

async function quickQian(id) {
  await quickPrep('dadian', id, 'dadian_def', true);
  let topic = await askTopic('dadian', '直接求签。这回心里问的是哪一类？', null, { noDesc: true }); ui.guard(id);
  let feel = await askFeel('dadian', id, '这件事搁在你心里，更像哪一种？');
  let knot = await askKnot('dadian', id, topic, '这桩心事，系在哪一处？<span class="sm">还是不用说出口。</span>'); ui.guard(id);
  for (; ;) {
    await ui.veil(async () => { ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('dadian_cu'); }, 'dark', 400); ui.guard(id);
    const n = await shakeQian(id, { line: '捧起签筒，摇到有一支签跳出来。', tagMs: 1800 });
    A.play('paper', { vol: .8 });
    const c = await qianSheet(id, n, topic, [['再摇一支'], ['换个问题'], ['回中堂']], knot, feel);
    if (c === 2) return backToHall();
    if (c === 1) {
      await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('dadian'); await scene('dadian_def'); }, 'dark', 400); ui.guard(id);
      topic = await askTopic('dadian', '这回问哪一类？', null, { noDesc: true }); ui.guard(id);
      feel = await askFeel('dadian', id, '这件事搁在你心里，更像哪一种？');
      knot = await askKnot('dadian', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
    }
  }
}

// 选"要连几个圣杯"：1–9；直达里多一个"不限，随便掷"
async function quickBei(id) {
  await quickPrep('mazu', id, 'mazu_cu', false);
  const topic = await askTopic('mazu', '直接掷杯。心里问的是哪一类？', null, { noDesc: true }); ui.guard(id);
  const feel = await askFeel('mazu', id, '这件事搁在你心里，更像哪一种？<span class="sm">同阿嬷讲，阿嬷不笑你。</span>');
  const knot = await askKnot('mazu', id, topic, '这桩心事，系在哪一处？<span class="sm">点一个，阿嬷替你同妈祖讲。</span>'); ui.guard(id);
  ui.hush();
  for (; ;) {
    const last = await beiLoop(id, { scene: false }); ui.guard(id);
    const c = await beiSheet(id, last.res, topic, [['再求一回'], ['回中堂']], knot, feel);
    if (c === 1) return backToHall();
    R.clearProps(E); E.viewTo(.5, .5, 1, .6);
  }
}
// 连续九个圣杯：超级好运
async function superLuck(id, n) {
  const s = document.createElement('div'); s.className = 'superLuck';
  s.innerHTML = `<b>超级好运</b><i>连续${cnNum(n)}个圣杯</i>`;
  ui.layer.appendChild(s); requestAnimationFrame(() => s.classList.add('on'));
  A.play('gong', { vol: .6, wet: .6 }); A.play('chime2', { vol: .9, wet: .7, delay: .5 }); A.synth.glint(.16, 1046); setTimeout(() => A.synth.glint(.12, 1568), 600);
  for (let i = 0; i < 8; i++) setTimeout(() => E.burst(4, 'spark', E.air(.15 + rnd() * .7, .25 + rnd() * .45, 1.1), { rate: 18, dur: .4, speed: .5 }), i * 180);
  E.shake(.006);
  ui.brief('丸嬷', `${cnNum(n)}个圣杯连着来！妈祖连连点头，难得一见。`, 4200, { face: false });
  await ui.tapOrWait(ui.rm ? 10 : 5000); ui.guard(id);
  s.classList.remove('on'); setTimeout(() => s.remove(), 900);
}

// 直达·算命（第十轮）：不喝茶、不转罗盘；只留 问事 → 报生辰 → 从八字取字 → 写字 → 合帖
async function quickBazi(id) {
  const H = '玄微先生';
  await quickPrep('xiang', id, 'xiang_def', true);
  let topic = await askTopic('xiang', '算命这事儿，先得知道你为什么来。', 'X02', { noDesc: true }); ui.guard(id);
  let feel = await askFeel('xiang', id, '那这件事搁在你心里，更像哪一种？');
  let knot = await askKnot('xiang', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
  await ui.say(H, '我大概听明白了。把生辰报给我。', { voice: 'X03' }); ui.guard(id);
  await ui.say(H, '今天给你测一个字。字不凭空来——先排你的生辰，我从你命里取几个字给你挑。', { face: false }); ui.guard(id);
  ui.hush(); E.lightI(0, 0);
  const b = await birthForm('xiang'); ui.guard(id);
  const z = bazi(b);
  let first = true;
  for (; ;) {
    ui.hush();
    if (first) { first = false; await ui.say(H, '（摘下墨镜）嗯。我看到了一些东西。你听我慢慢说。', { voice: 'X06', face: 'grave' }); ui.guard(id); }
    const rd = await cezi(id, topic, z); ui.guard(id);
    const c = await xiangSheet(id, z, b, topic, knot, rd, [['再测一个字'], ['换个问题'], ['回中堂']], feel); ui.guard(id);
    if (c === 2) return backToHall();
    if (c === 1) { topic = await askTopic('xiang', '这回想看哪一方面？', null, { noDesc: true }); ui.guard(id); feel = await askFeel('xiang', id, '那这件事搁在你心里，更像哪一种？'); knot = await askKnot('xiang', id, topic, '这桩心事，系在哪一处？'); ui.guard(id); }
  }
}

// 直达·星盘（第十轮）：不翻星图、不转浑天仪；只留 问事 → 报生辰 → 星盘 → 三张塔罗
async function quickTarot(id) {
  const H = '夜鹭';
  await quickPrep('xing', id, 'xing_def', true);
  let topic = await askTopic('xing', '今晚，是什么让你抬头看天？', 'Y02', { noDesc: true }); ui.guard(id);
  let feel = await askFeel('xing', id, '它在你心里，是什么样子的？');
  let knot = await askKnot('xing', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
  await ui.say(H, '告诉我你出生的时刻和地方，我替你找回那一晚的天空。', { voice: 'Y03' }); ui.guard(id);
  ui.hush(); E.lightI(0, 0);
  const b = await birthForm('xing'); ui.guard(id);
  const [y, m, d] = solarDate(b), [hh, mm] = b.unk ? [12, 0] : b.time.split(':').map(Number);
  const ch = WXChart.chart({ y, m, d, h: hh, mi: mm, tz: b.tz, lat: b.lat, lon: b.lon, timeKnown: !b.unk });
  await ui.veil(async () => { ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('xing_cu'); }, 'dark', 500); ui.guard(id);
  await showWheel(id, b, ch, y, m, d);
  let again = false;
  for (; ;) {
    if (again) { await ui.veil(async () => { ui.noPerson(); R.clearProps(E); E.viewTo(.5, .5, 1, .01); await scene('xing_cu'); }, 'dark', 400); ui.guard(id); }
    again = true;
    ui.say(H, '现在洗牌。心里想着那件事。', { voice: 'Y06', wait: false, face: false });
    const t = await tarot(E, ui, {
      from: [.12, .83], pos: WX.XING.pos,
      onFan: () => ui.say(H, '凭感觉，抽三张。不用想。', { voice: 'Y07', wait: false, face: false }),
      onPicked: () => ui.say(H, '翻开它们。', { voice: 'Y08', wait: false, face: false }),
    }); ui.guard(id);
    ui.hush();
    await sleep(ui.rm ? 10 : 1000);
    await t.lift();
    const sh = ui.sheet([{ cls: 'jie', folds: 3, html: starHtml(ch, topic, t.cards, knot, b, feel) }]);
    sh.el.style.paddingTop = '42%';
    await sh.open(0); ui.guard(id);
    const c = await sh.addActs([['再抽三张'], ['换个问题'], ['回中堂']]); ui.guard(id);
    await sh.close(); await t.close(); ui.guard(id);
    if (c === 2) return backToHall();
    if (c === 1) {
      await ui.veil(async () => { R.clearProps(E); E.viewTo(.5, .5, 1, .01); ui.personScene('xing'); await scene('xing_def'); }, 'dark', 400); ui.guard(id);
      topic = await askTopic('xing', '这回想着哪一类事？', null, { noDesc: true }); ui.guard(id);
      feel = await askFeel('xing', id, '它在你心里，是什么样子的？');
      knot = await askKnot('xing', id, topic, '这桩心事，系在哪一处？'); ui.guard(id);
    }
  }
}

const FLOW = { dadian, xiang, mazu, xing };
window.__T = { R, scene, K, enter, FLOW, hall, run, ending, birthForm, bazi, tarot, QUICK, quickMenu, superLuck, payPanel, cezi, CZ, kitHtml, pickKit, wheelSVG, wheelTwinkle };
boot().catch(e => window.__wxgFatal?.(e, 'boot'));
})().catch(e => window.__wxgFatal?.(e, 'main'));
