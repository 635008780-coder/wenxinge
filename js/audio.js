// 声音：音效采样（BigSoundBank CC0，已切片）、环境音循环、代码合成的配乐（古琴拨弦 + 铺底 + 混响）、台词配音
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, master, bus = {}, rev, revIn;
const bufs = {}, VOICE_DIR = 'voice/';
// 各路音量：配乐压低（手机小音量时也不吵），台词和开场视频的人声最大
const BUS = { sfx: .9, amb: .5, mus: .3, voice: 1 };
const rnd = Math.random;

function init() {
  if (ctx) return ctx;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(master);
  for (const [k, v] of Object.entries(BUS)) { bus[k] = ctx.createGain(); bus[k].gain.value = v; bus[k].connect(comp); }
  // 混响：指数衰减噪声脉冲
  rev = ctx.createConvolver(); const L = ctx.sampleRate * 4.2, ir = ctx.createBuffer(2, L, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < 200 ? i / 200 : 1); }
  rev.buffer = ir; revIn = ctx.createGain(); revIn.gain.value = .55; revIn.connect(rev); rev.connect(comp);
  return ctx;
}
// 声音上下文没在跑（第一次碰屏幕之前、切到后台）时不排新音，免得一恢复就一齐响
let resumeAt = -1e9;
export function resume() { init(); if (ctx.state !== 'running') { resumeAt = performance.now(); ctx.resume().catch(() => {}); } }
// 碰过屏幕以后（已解锁）：上下文被打断（iOS 放完视频、来电）就顺手恢复，不用等下一次点击
const live = () => { if (!ctx) return false; if (ctx.state !== 'running' && unlocked && !document.hidden) resume(); return ctx.state === 'running' || performance.now() - resumeAt < 1500; };
// 第一次碰屏幕时解锁声音：iOS 要在手势里播一段声音；静音键打开时 WebAudio 会被静音，
// 设成"播放"类会话（Safari 17+ 有 audioSession），老版本用一段循环的无声 <audio> 顶住
let unlocked = false;
function silentWav() {
  const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
export function unlock() {
  resume();
  // 已解锁过：每次碰屏幕都把"顶住会话"的无声循环续上（被视频、来电打断后它会停）
  if (unlocked) { if (silentEl && silentEl.paused && !document.hidden) silentEl.play().catch(() => { }); return; }
  unlocked = true;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { }
  try { const a = new Audio(silentWav()); a.loop = true; a.setAttribute('playsinline', ''); a.volume = .01; silentEl = a; a.play().catch(() => { unlocked = false; }); } catch (e) { }
}
let silentEl = null;
// 切到后台：整体暂停；回来：恢复（iOS 回来后可能要再碰一下屏幕，unlock 会再 resume）
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { ctx.suspend().catch(() => {}); silentEl?.pause(); }
  else { resume(); silentEl?.play().catch(() => {}); }
});
['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach(e => addEventListener(e, unlock, { passive: true }));

async function load(name, dir = 'audio/') {
  const key = dir + name;
  if (!bufs[key]) bufs[key] = (async () => { init(); const r = await fetch(key + '.mp3'); if (!r.ok) throw new Error('404 ' + key); return await ctx.decodeAudioData(await r.arrayBuffer()); })();
  return bufs[key];
}
export const preload = names => names.forEach(n => load(n).catch(() => {}));
// 进场景时预取这一场景的台词配音（大殿 Z、妈祖庙 A、相馆 X、星殿 Y）
const VCOUNT = { Z: 13, A: 10, X: 9, Y: 11 };
export function preloadVoices(pfx) { const n = VCOUNT[pfx] || 0; for (let i = 1; i <= n; i++) load(pfx + String(i).padStart(2, '0'), VOICE_DIR).catch(() => {}); }

let muted = false;
export function setMuted(m) { muted = m; init(); master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .15); }
export const isMuted = () => muted;

// 播放一个采样
export async function play(name, o = {}) {
  try {
    init(); if (!live()) return null; const b = await load(name); if (!live()) return null; const t = ctx.currentTime + (o.delay || 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1;
    const g = ctx.createGain(); g.gain.value = o.vol ?? 1;
    let node = s.connect(g);
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; node = node.connect(p); }
    node.connect(bus[o.bus || 'sfx']);
    if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w).connect(revIn); }
    s.start(t, o.offset || 0, o.dur);
    return s;
  } catch (e) { return null; }
}
// 同类采样随机取一个（例如 rattle0..5），音高也随机一点
const COUNT = { knock: 3, rattle: 6, rattleb: 6, stick: 5, bei: 8, muyu: 3, tap: 2, coin: 4, flip: 5 };
export function hit(base, o = {}) { const n = COUNT[base] || 1; return play(base + ((rnd() * n) | 0), { ...o, rate: (o.rate || 1) * (1 + (rnd() - .5) * (o.var ?? .12)) }); }

// ── 代码合成的小音效 ──
function noiseBuf(d) { const b = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * d | 0), ctx.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = rnd() * 2 - 1; return b; }
export const synth = {
  // 一声轻"嗒"：木头齿轮/罗盘刻度
  tick(v = .25, f = 2600) { init(); const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(.03); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .03); s.connect(bp).connect(g).connect(bus.sfx); s.start(t); },
  // 灵粒的风铃泛音
  glint(v = .12, base = 1318) { init(); const t = ctx.currentTime;[1, 1.5, 2.01, 2.99].forEach((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = base * m * (1 + (rnd() - .5) * .004); g.gain.setValueAtTime(.0001, t + i * .05); g.gain.linearRampToValueAtTime(v / (i + 1), t + i * .05 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4); o.connect(g); g.connect(bus.sfx); g.connect(revIn); o.start(t + i * .05); o.stop(t + 2.6); }); },
  // 呼的一声
  whoosh(d = .8, v = .22) { init(); const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(d); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + d * .55); f.frequency.exponentialRampToValueAtTime(500, t + d); const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + d * .4); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g); g.connect(bus.sfx); g.connect(revIn); s.start(t); },
  // 绳结松开：两下摩擦 + 一下弹
  knot() { init(); const t = ctx.currentTime;[0, .12].forEach(d => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(.12); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t + d); g.gain.linearRampToValueAtTime(.18, t + d + .04); g.gain.exponentialRampToValueAtTime(.0001, t + d + .12); s.connect(f).connect(g).connect(bus.sfx); s.start(t + d); }); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(420, t + .26); o.frequency.exponentialRampToValueAtTime(160, t + .36); g.gain.setValueAtTime(.12, t + .26); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(g).connect(bus.sfx); o.start(t + .26); o.stop(t + .45); },
  // 铜环转动：持续的金属摩擦，返回停止函数
  grind(v = .08) { init(); const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(2); s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 14; const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g); g.connect(bus.sfx); g.connect(revIn); s.start(t); return { set(x) { g.gain.setTargetAtTime(v * x, ctx.currentTime, .05); f.frequency.setTargetAtTime(2600 + x * 1600, ctx.currentTime, .1); }, stop() { g.gain.setTargetAtTime(0, ctx.currentTime, .08); setTimeout(() => s.stop(), 400); } }; },
  // 点燃：短促的"噗"
  ignite() { init(); const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(.6); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(400, t + .5); const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .55); s.connect(f).connect(g).connect(bus.sfx); s.start(t); },
  // 低沉的"嗡"：仪式完成时
  hum(v = .2, f0 = 98) { init(); const t = ctx.currentTime;[1, 2, 3.01].forEach((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f0 * m; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v / (i + 1.5), t + .3); g.gain.exponentialRampToValueAtTime(.0001, t + 4); o.connect(g); g.connect(bus.sfx); g.connect(revIn); o.start(t); o.stop(t + 4.2); }); },
};

for (const k of Object.keys(synth)) { const f = synth[k]; synth[k] = (...a) => { init(); if (!live()) return k === 'grind' ? { set() { }, stop() { } } : undefined; return f(...a); }; }

// ── 环境音：多条循环交叉淡入 ──
let ambNow = [];
export async function ambience(list = []) {
  init(); const t = ctx.currentTime;
  ambNow.forEach(a => { a.g.gain.setTargetAtTime(0, t, 1.2); setTimeout(() => { try { a.s.stop(); } catch (e) { } }, 6000); });
  ambNow = [];
  for (const [name, vol] of list) {
    try {
      const b = await load(name), s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(bus.amb);
      s.start(ctx.currentTime, rnd() * b.duration); g.gain.setTargetAtTime(vol, ctx.currentTime, 1.5);
      ambNow.push({ s, g });
    } catch (e) { }
  }
}

// ── 配乐：五声音阶的古琴式拨弦（Karplus-Strong 预先算好）+ 铺底 + 远处诵经 ──
const PLUCK = {};
function pluckBuf(freq, dur = 4.5, bright = .5) {
  const key = freq.toFixed(1) + bright; if (PLUCK[key]) return PLUCK[key];
  const sr = ctx.sampleRate, n = sr * dur | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const N = Math.max(2, Math.round(sr / freq)), line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = (rnd() * 2 - 1) * (1 - bright * .5);
  let p = 0, last = 0; const damp = .4985 + bright * .0013;
  for (let i = 0; i < n; i++) { const cur = line[p]; const nx = line[(p + 1) % N]; const v = damp * (cur + nx); line[p] = v * .9995 + (rnd() - .5) * .0002; last = v; d[i] = cur; p = (p + 1) % N; }
  // 起音带一点"指甲"噪声，像琴弦被勾了一下
  for (let i = 0; i < 300; i++) d[i] += (rnd() * 2 - 1) * .3 * (1 - i / 300);
  return (PLUCK[key] = b);
}
const SCALE = { gong: [0, 2, 4, 7, 9], shang: [0, 2, 5, 7, 10], jue: [0, 3, 5, 8, 10], zhi: [0, 2, 5, 7, 9], yu: [0, 3, 5, 7, 10] };
// 手机外放几乎放不出 200Hz 以下：主旋律放在 260–1000Hz，低音只做点缀
const MUSIC = {
  gate: { root: 293.7, mode: 'yu', tempo: 2.4, dens: .6, oct: [0, 1], pad: [.5, 1], padV: .03, bright: .45, flute: .55 },
  hall: { root: 220, mode: 'shang', tempo: 3.6, dens: .38, oct: [0], pad: [.5, 1], padV: .022, bright: .28, flute: .3, bell: false, vol: .45 }, // 中堂：轻、慢、柔
  dadian: { root: 261.6, mode: 'gong', tempo: 2.8, dens: .5, oct: [0, 1], pad: [.5, 1], padV: .028, bright: .4, chant: true, flute: .35 },
  xiang: { root: 220, mode: 'shang', tempo: 2.2, dens: .6, oct: [1, 2], pad: [.5, 1], padV: .025, bright: .5, flute: .3 },
  mazu: { root: 246.9, mode: 'zhi', tempo: 2.3, dens: .55, oct: [0, 1], pad: [.5, 1], padV: .028, bright: .5, flute: .5 },
  xing: { root: 329.6, mode: 'yu', tempo: 2.6, dens: .5, oct: [0, 1], pad: [.5, 1, 1.5], padV: .025, bright: .7, bell: true, flute: .35 },
};
// 箫：正弦+一点三角波，带气声和揉音，长音
function flute(dest, f, t, dur, v) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
  o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.001;
  vib.frequency.value = 4.6 + rnd(); vg.gain.value = f * .006; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
  const g2 = ctx.createGain(); g2.gain.value = .12;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(dur + .5); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2.5; const ng = ctx.createGain(); ng.gain.value = .22;
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .35); g.gain.setValueAtTime(v, t + dur * .6); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  // 起音时音高从下面滑上来一点
  o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .18);
  o.connect(g); o2.connect(g2).connect(g); n.connect(bp).connect(ng).connect(g); g.connect(dest);
  [o, o2, vib, n].forEach(x => { x.start(t); x.stop(t + dur + .1); });
}
let mus = null;
export function music(kind) {
  init();
  if (mus) { const m = mus; m.g.gain.setTargetAtTime(0, ctx.currentTime, 1.5); clearTimeout(m.tm); setTimeout(() => m.nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 6000); mus = null; }
  const C = MUSIC[kind]; if (!C) return;
  const g = ctx.createGain(); g.gain.value = 0; g.connect(bus.mus); const wet = ctx.createGain(); wet.gain.value = .9; g.connect(wet).connect(revIn);
  g.gain.setTargetAtTime(C.vol ?? 1, ctx.currentTime, 2.5);
  const nodes = [];
  // 铺底：低八度 + 五度，缓慢起伏
  C.pad.forEach((m, i) => {
    const o = ctx.createOscillator(), og = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = i ? 'sine' : 'triangle'; o.frequency.value = C.root * m; o.detune.value = (rnd() - .5) * 8;
    lp.type = 'lowpass'; lp.frequency.value = 1400; og.gain.value = C.padV / (i + 1);
    lfo.frequency.value = .05 + rnd() * .05; lg.gain.value = C.padV / (i + 1) * .7; lfo.connect(lg).connect(og.gain);
    o.connect(lp).connect(og).connect(g); o.start(); lfo.start(); nodes.push(o, lfo);
  });
  // 远处诵经：低沉人声共振峰（多人、略走音）
  if (C.chant) {
    const ch = ctx.createGain(); ch.gain.value = 0; ch.connect(g);
    [[1, 0], [1.003, 7], [.997, -6], [1.5, 3]].forEach(([m, dt]) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = C.root * .5 * m; o.detune.value = dt;
      [[650, 6, .5], [1100, 8, .25], [2400, 10, .08]].forEach(([f, q, v]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const vg = ctx.createGain(); vg.gain.value = v * .05; o.connect(bp).connect(vg).connect(ch); });
      o.start(); nodes.push(o);
    });
    const breath = () => { if (mus !== M) return; const t = ctx.currentTime; ch.gain.setTargetAtTime(.9, t, 1.2); ch.gain.setTargetAtTime(.15, t + 5 + rnd() * 3, 1.5); M.ct = setTimeout(breath, 9000 + rnd() * 4000); };
    setTimeout(breath, 1500);
  }
  const sc = SCALE[C.mode];
  let step = 0;
  const M = { g, nodes, tm: 0 };
  const loop = () => {
    if (mus !== M) return;
    const t = ctx.currentTime + .05, on = ctx.state === 'running';
    if (on && rnd() < C.dens) {
      const deg = sc[(rnd() * sc.length) | 0], oct = C.oct[(rnd() * C.oct.length) | 0];
      const f = C.root * Math.pow(2, oct + deg / 12);
      const s = ctx.createBufferSource(); s.buffer = pluckBuf(f, C.bell ? 3 : 4.5, C.bright); const pg = ctx.createGain(); pg.gain.value = .14 + rnd() * .08;
      const pan = ctx.createStereoPanner(); pan.pan.value = (rnd() - .5) * .8;
      // 古琴的"吟猱"：音高轻轻颤一下
      if (!C.bell && rnd() < .4) { s.playbackRate.setValueAtTime(1, t + .3); s.playbackRate.linearRampToValueAtTime(1.012, t + .55); s.playbackRate.linearRampToValueAtTime(.994, t + .85); s.playbackRate.linearRampToValueAtTime(1, t + 1.2); }
      s.connect(pg).connect(pan).connect(g); s.start(t);
      if (C.bell) { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = f * 4; og.gain.setValueAtTime(.025, t); og.gain.exponentialRampToValueAtTime(.0001, t + 2.5); o.connect(og).connect(g); o.start(t); o.stop(t + 2.6); }
      // 偶尔再接一个音，形成短句
      if (rnd() < .45) { const d2 = sc[(sc.indexOf(deg) + 1 + ((rnd() * 2) | 0)) % sc.length]; const s2 = ctx.createBufferSource(); s2.buffer = pluckBuf(C.root * Math.pow(2, oct + d2 / 12), 4, C.bright); const g2 = ctx.createGain(); g2.gain.value = .1; s2.connect(g2).connect(pan); s2.start(t + C.tempo * .38); }
    }
    // 箫：每隔几拍吹一句（两三个长音，级进）
    if (on && C.flute && step % 3 === 1 && rnd() < C.flute) {
      let di = (rnd() * sc.length) | 0; const oc = C.oct[C.oct.length - 1]; let tt = t + .2;
      const n = 2 + ((rnd() * 2) | 0);
      for (let i = 0; i < n; i++) { const d = 1.2 + rnd() * 1.4; flute(g, C.root * Math.pow(2, oc + sc[di] / 12), tt, d + .4, .05); tt += d; di = Math.max(0, Math.min(sc.length - 1, di + (rnd() < .5 ? -1 : 1))); }
    }
    step++;
    M.tm = setTimeout(loop, C.tempo * 1000 * (.75 + rnd() * .5));
  };
  mus = M; loop();
}
export function duck(on) { init(); bus.mus.gain.setTargetAtTime(on ? BUS.mus * .25 : BUS.mus, ctx.currentTime, .4); bus.amb.gain.setTargetAtTime(on ? BUS.amb * .4 : BUS.amb, ctx.currentTime, .4); }

// ── 台词配音：voice/编号.mp3 存在就播，不存在就静默（只显示字幕）──
let voiceSrc = null;
export async function voice(id) {
  if (!id) return null;
  try {
    init(); const b = await load(id, VOICE_DIR);
    if (!live()) return b.duration;
    if (voiceSrc) try { voiceSrc.stop(); } catch (e) { }
    const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = 1; s.connect(g).connect(bus.voice);
    duck(true); s.onended = () => { if (voiceSrc === s) { voiceSrc = null; duck(false); } };
    s.start(); voiceSrc = s;
    return b.duration;
  } catch (e) { return null; }
}
// ── 开场视频的声音：从视频里分出来的音轨，按视频的播放时间同步播。
// <video> 本身一直静音，不去抢手机的声音通道（iOS 上视频出声会把网页声音挤掉，看完就全站没声）。
export function track(name) {
  init(); const bp = load(name); bp.catch(() => { });
  let src = null, t0 = 0, off = 0, buf = null, dead = false, lastV = -1, lastAt = 0, drift = 0;
  bp.then(b => { buf = b; }).catch(() => { });
  const stopSrc = () => { if (src) { try { src.stop(); } catch (e) { } src = null; } };
  const start = vt => {
    stopSrc(); if (!buf || !live() || vt >= buf.duration - .05) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(bus.voice);
    t0 = ctx.currentTime; off = vt; s.start(t0, vt); src = s;
  };
  return {
    ready: bp,
    // 每帧调一次：vt=视频当前时间；视频卡住（缓冲）时先停声，走起来再从同一处接上
    sync(vt, playing) {
      if (dead) return; const now = performance.now();
      if (vt !== lastV) { lastV = vt; lastAt = now; }
      const moving = playing && now - lastAt < 450;
      if (!moving) { stopSrc(); drift = 0; return; }
      if (!src) { start(vt); return; }
      // 视频时间有的浏览器是一跳一跳报的：偏差持续十几帧才重接，免得声音一卡一卡
      const at = off + ctx.currentTime - t0;
      drift = Math.abs(at - vt) > .22 ? drift + 1 : 0;
      if (drift > 12) { drift = 0; start(vt); }
    },
    stop(fade = .25) { dead = true; if (!src) return; const s = src; src = null; const g = ctx.createGain(); try { s.disconnect(); s.connect(g).connect(bus.voice); g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); setTimeout(() => { try { s.stop(); } catch (e) { } }, fade * 1000 + 300); } catch (e) { } },
  };
}
export function stopVoice() { if (voiceSrc) { try { voiceSrc.stop(); } catch (e) { } voiceSrc = null; duck(false); } }
export const now = () => (ctx ? ctx.currentTime : 0);
