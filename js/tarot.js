// 塔罗：聚牌 → 劈牌交错洗 → 星环飞旋 → 扇形摊开 → 抽三张 → 一张张翻开（牌面是生成的画，牌名由代码叠上）
import * as A from './audio.js';
import { sleep, esc } from './ui.js';
const pad2 = n => String(n).padStart(2, '0');
const rnd = Math.random;

// 牌图先全部下载并解码好，再让牌出现（不然会先看到一圈空牌框/影子，图后到）
let tarotP = null;
export function preloadTarot() {
  if (!tarotP) tarotP = Promise.all(['back', ...Array.from({ length: 22 }, (_, i) => pad2(i))].map(n => { const im = new Image(); im.src = `tarot/${n}.jpg`; return (im.decode ? im.decode() : new Promise(r => im.onload = r)).catch(() => { }).then(() => im); }));
  return tarotP;
}
export async function tarot(E, ui, cfg) {
  const id = ui.run, rm = ui.rm;
  const keep = await Promise.race([preloadTarot(), sleep(5000)]); ui.guard(id); tarot.keep = keep;
  const box = document.createElement('div'); box.className = 'tarot'; ui.layer.appendChild(box);
  const W = () => ui.stage.clientWidth, H = () => ui.stage.clientHeight;
  // 牌：22 张大阿尔卡那，洗乱；逆位约三成
  const order = [...Array(22).keys()]; for (let i = 21; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  const deck = order.map(n => ({ n, r: rnd() < .3 }));
  const cards = deck.map((c, i) => {
    const el = document.createElement('div'); el.className = 'tc';
    el.innerHTML = `<div class="s bk"></div><div class="s fr${c.r ? ' rev' : ''}"><div class="art" style="background-image:url(tarot/${pad2(c.n)}.jpg)"></div><div class="num">${WX.ROMAN[c.n]}</div><div class="cap">${esc(WX.MAJOR[c.n][0])}${c.r ? ' · 逆' : ''}</div></div><div class="shine"></div>`;
    el.style.transition = 'none'; el.style.opacity = 0;
    box.appendChild(el); return { el, ...c, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  });
  const put = (c, o = {}, dur) => {
    Object.assign(c, o);
    if (dur != null) c.el.style.transition = `transform ${rm ? .01 : dur}s cubic-bezier(.2,.8,.2,1), opacity .5s, filter .5s`;
    c.el.style.transform = `translate3d(${c.x}px,${c.y}px,${c.z}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.s})`;
  };
  // 1. 从桌上那叠牌的位置聚到中间
  const from = cfg.from || [.12, .83];
  cards.forEach((c, i) => { put(c, { x: (from[0] - .5) * W(), y: (from[1] - .5) * H(), z: 0, rx: 55, rz: -12, s: .7 }); });
  await sleep(30);
  cards.forEach((c, i) => { c.el.style.opacity = 1; put(c, { x: 0, y: -H() * .04 - i * .6, z: i * .4, rx: 0, rz: (rnd() - .5) * 3, s: 1 }, .9 + i * .02); });
  A.play('shuffle', { vol: .6, offset: .2, dur: 1.2 });
  E.go(E.air(.5, .42, 1.2), { k: 6, c: 3 });
  await sleep(rm ? 30 : 1300); ui.guard(id);
  // 2. 劈牌：分两叠，交错落回（三次）
  for (let r = 0; r < 3; r++) {
    const half = cards.length / 2 | 0;
    cards.forEach((c, i) => { const L = i < half; put(c, { x: (L ? -1 : 1) * W() * .2, y: -H() * .04 - (L ? i : i - half) * .6, rz: L ? -9 : 9, ry: L ? 14 : -14, z: i * .4 }, .45); });
    A.synth.whoosh(.4, .1);
    await sleep(rm ? 20 : 480); ui.guard(id);
    // 交错
    const mixed = []; for (let i = 0; i < half; i++) { mixed.push(cards[i]); if (cards[half + i]) mixed.push(cards[half + i]); } for (let i = half * 2; i < cards.length; i++) mixed.push(cards[i]);
    cards.splice(0, cards.length, ...mixed);
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i]; c.el.style.zIndex = i;
      put(c, { x: (rnd() - .5) * 4, y: -H() * .04 - i * .6, rz: (rnd() - .5) * 4, ry: 0, z: i * .4 }, .22);
      if (i % 3 === 0) A.hit('flip', { vol: .35, rate: 1.1 + rnd() * .3 });
      if (!rm) await sleep(24);
    }
    E.kick(.3);
    await sleep(rm ? 20 : 260); ui.guard(id);
  }
  // 3. 星环：牌飞出成环，绕着转，灵粒在环心
  A.play('shuffle', { vol: .7 });
  A.synth.glint(.08, 1568);
  const ringR = W() * .36;
  let ringA = 0, ringOn = true;
  const ringStep = (dt, t) => {
    if (!ringOn) return; ringA += dt * 70;
    cards.forEach((c, i) => { const a = (i / cards.length) * 360 + ringA; const rad = a * Math.PI / 180; put(c, { x: Math.sin(rad) * ringR, y: -H() * .08 + Math.cos(rad * 2) * 12, z: Math.cos(rad) * ringR - ringR * .3, ry: a, rx: 0, rz: 0, s: .82 }); c.el.style.zIndex = Math.round(Math.cos(rad) * 100 + 100); });
  };
  cards.forEach(c => c.el.style.transition = `transform ${rm ? .01 : .8}s cubic-bezier(.2,.8,.2,1)`);
  ringStep(0, 0);
  await sleep(rm ? 20 : 820);
  cards.forEach(c => c.el.style.transition = 'none');
  E.onFrame.add(ringStep);
  const center = E.air(.5, .42, 1.1);
  await E.tween(rm ? .1 : 2.4, k => { const a = k * Math.PI * 4; E.go(center.clone().add(new E.THREE.Vector3(Math.cos(a) * .12, Math.sin(a * .5) * .05, Math.sin(a) * .08)), { k: 12, c: 4.5 }); }, e => e);
  ringOn = false; E.onFrame.delete(ringStep); ui.guard(id);
  // 4. 扇形摊开
  const N = cards.length, span = 104, pivotY = H() * .46;
  cards.forEach((c, i) => {
    const a = -span / 2 + span * i / (N - 1);
    c.fan = a; c.el.style.zIndex = i;
    put(c, { x: Math.sin(a * Math.PI / 180) * pivotY * .62, y: H() * .2 - Math.cos(a * Math.PI / 180) * pivotY * .62 + pivotY * .62 * .9 - H() * .02, z: 0, rx: 0, ry: 0, rz: a * .9, s: .78 }, .9 + i * .015);
  });
  A.play('shuffle', { vol: .5, offset: .5, dur: .8 });
  await sleep(rm ? 30 : 1100); ui.guard(id);
  if (cfg.onFan) cfg.onFan();
  // 5. 抽三张
  const slots = [[-.3, -.2], [0, -.2], [.3, -.2]];
  const picked = [];
  const posEls = [];
  await new Promise(res => {
    cards.forEach(c => {
      c.el.onpointerenter = () => { if (!c.taken && picked.length < 3) { c.el.classList.add('hot'); put(c, { s: .86 }, .2); } };
      c.el.onpointerleave = () => { if (!c.taken) { c.el.classList.remove('hot'); put(c, { s: .78 }, .2); } };
      c.el.onclick = () => {
        if (c.taken || picked.length >= 3 || ui.run !== id) return;
        c.taken = true; c.el.classList.remove('hot'); picked.push(c);
        const k = picked.length - 1, [sx, sy] = slots[k];
        c.el.style.zIndex = 200 + k;
        A.hit('flip', { vol: .6 }); A.synth.glint(.07, 1318 + k * 200);
        put(c, { x: sx * W(), y: sy * H(), z: 60, rz: 0, ry: 0, s: 1.02 }, .7);
        c.el.classList.add('glow');
        const t = document.createElement('div'); t.className = 'tpos'; t.textContent = cfg.pos[k];
        t.style.left = (50 + sx * 100) + '%'; t.style.top = (50 + sy * 100 + 18.5) + '%'; box.appendChild(t); setTimeout(() => t.classList.add('in'), 400); posEls.push(t);
        E.burst(4, 'mote', E.air(.5 + sx, .5 + sy, 1.1), { rate: 8, dur: .3, spread: .04 });
        if (picked.length >= 3) res();
      };
    });
    if (rm || ui.auto) setTimeout(() => { for (let i = 0; i < 3; i++) cards[i * 5].el.onclick(); }, rm ? 50 : 1500);
  });
  ui.guard(id);
  await sleep(rm ? 20 : 700);
  // 其余的牌收走
  cards.forEach(c => { if (!c.taken) { c.el.style.opacity = 0; put(c, { y: H() * .6, s: .6 }, .8); } });
  A.play('shuffle', { vol: .4, offset: 1, dur: .6 });
  await sleep(rm ? 20 : 600);
  if (cfg.onPicked) await cfg.onPicked();
  // 6. 翻牌
  await new Promise(res => {
    let n = 0;
    const flip = c => {
      if (c.open) return; c.open = true; n++;
      A.hit('flip', { vol: .8 }); setTimeout(() => A.play('chime', { vol: .35, rate: 1 + n * .12, wet: .6 }), 500);
      c.el.classList.add('flip');
      put(c, { ry: 180, z: 90, s: 1.06 }, .9);
      setTimeout(() => put(c, { z: 60, s: 1.02 }, .6), 900);
      const k = picked.indexOf(c), [sx, sy] = slots[k];
      E.burst(3, 'spark', E.air(.5 + sx, .5 + sy, 1.15), { rate: 10, dur: .2, speed: .3 });
      if (n >= 3) setTimeout(res, rm ? 10 : 1300);
    };
    picked.forEach(c => c.el.onclick = () => ui.run === id && flip(c));
    if (rm) picked.forEach(flip); else if (ui.auto) picked.forEach((c, i) => setTimeout(() => flip(c), 900 + i * 900));
  });
  ui.guard(id);
  return {
    cards: picked.map(c => ({ n: c.n, r: c.r })),
    async lift() { picked.forEach((c, i) => put(c, { y: -H() * .31, s: .7, x: slots[i][0] * W() * .9 }, 1)); posEls.forEach(t => { t.classList.remove('in'); setTimeout(() => t.remove(), 900); }); await sleep(rm ? 20 : 1000); },
    async close() { box.style.transition = 'opacity .8s'; box.style.opacity = 0; await sleep(rm ? 20 : 800); box.remove(); },
  };
}
