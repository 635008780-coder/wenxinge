// 仪式：叩门推门、点香、摇签落签、掷圣杯、拨罗盘、转浑天仪、锦囊抽穗、添灯
import * as THREE from 'three';
import { makeHand, makeMatch, modelPoints, handModel } from './shapes.js';
import { model } from './glb.js';
import { dissolvable, fitPlane, planeFrame, pcaAlign, contactPoints, Body, world, setGrade } from './props.js';
export { setGrade };
import * as A from './audio.js';
import { sleep } from './ui.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 画面上 (u,v) 那一点，沿视线落到桌面平面上（不改变它在画面里的位置）
function onPlane(E, pl, u, v) {
  const p = E.at(u, v), o = E.cam.position, d = V3().subVectors(p, o).normalize();
  const den = d.dot(pl.n); if (Math.abs(den) < 1e-4) return p;
  const t = V3().subVectors(pl.c, o).dot(pl.n) / den; return o.clone().addScaledVector(d, t);
}
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = Math.random;
export function basisQuat(yDir, zHint) {
  const y = yDir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const bez = (a, c, b, k) => { const m = 1 - k; return V3(m * m * a.x + 2 * m * k * c.x + k * k * b.x, m * m * a.y + 2 * m * k * c.y + k * k * b.y, m * m * a.z + 2 * m * k * c.z + k * k * b.z); };

// 指针拖动（在舞台上），返回停止函数
function drag(stage, { down, move, up }) {
  let on = false, last = null;
  const pd = e => { if (e.target.closest('.opt,#bar,.modal,.quick,.pay,.qbar,.cezi')) return; on = true; last = { x: e.clientX, y: e.clientY, t: performance.now() }; down && down(e); };
  const pm = e => { if (!on) return; const t = performance.now(); move && move(e, e.clientX - last.x, e.clientY - last.y, Math.max(1, t - last.t)); last = { x: e.clientX, y: e.clientY, t }; };
  const pu = e => { if (!on) return; on = false; up && up(e); };
  stage.addEventListener('pointerdown', pd); addEventListener('pointermove', pm); addEventListener('pointerup', pu); addEventListener('pointercancel', pu);
  return () => { stage.removeEventListener('pointerdown', pd); removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); removeEventListener('pointercancel', pu); };
}

// 清理 3D 道具层
export function clearProps(E) {
  [...E.props.children].forEach(o => { E.props.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry !== undefined && m.userData.keepGeo !== true && 0; m.material && m.material.dispose && m.material.dispose(); } }); });
  E.warm.intensity = 0;
}
// 显形：溶解光边 + 粒子
async function materialize(E, obj, color, dur = 1.4, emitAt) {
  const U = dissolvable(obj, color); U.uDis.value = 0; U.uGlow.value = .0;
  if (emitAt) E.burst(5, 'mote', emitAt, { rate: 9, dur: .5, spread: .05 });
  A.synth.glint(.09, 1175);
  await E.tween(dur, k => U.uDis.value = k, e => e);
  U.uDis.value = 1.2; return U;
}
async function dematerialize(E, obj, U, dur = 1) { if (!U) return; await E.tween(dur, k => U.uDis.value = 1 - k, e => e); obj.visible = false; }
// 影子接收面（沿给定平面）
function shadowPlane(E, pl, size = 1.6, op = .45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity: op, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  m.receiveShadow = true; m.position.copy(pl.c).addScaledVector(pl.n, .002); m.quaternion.setFromUnitVectors(V3(0, 0, 1), pl.n); E.props.add(m); return m;
}

// 两只灵粒手（左手镜像）
function twoHands(E, n = 12288) {
  const h = makeHand(n / 2);
  const R = { curl: .4, spread: .4, wrist: 0, pos: V3(), quat: new THREE.Quaternion(), scale: .16, armFade: .5 };
  const L = { ...R, pos: V3(), quat: new THREE.Quaternion(), mirror: true };
  const fn = (P, N) => { h.write(L, P, N, 0); h.write(R, P, N, h.count); return h.count * 2; };
  fn.live = true;
  return { R, L, fn, hand: h };
}

// ═════════ 叩门 + 推门（门扇是有厚度感的 3D 合页门）═════════
// cfg: { closed, open, depth, w, h, knock:[u,v], leaves:[[u0,v0,u1,v1,hingeSide('l'|'r')],...], arch, light:[u,v], color }
export async function door(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  // 门扇贴图、开门图先拉，推门时不再等
  const texP = cfg.noLeaves ? null : new Promise(ok => new THREE.TextureLoader().load(cfg.closed, t => { t.colorSpace = THREE.NoColorSpace; ok(t); }, undefined, () => ok(null)));
  if (cfg.open) { const im = new Image(); im.src = cfg.open; }
  // 一进来就可以点：点一下＝叩门，不用等手成形
  let tapped = false; const unListen = ui.listen(() => { tapped = true; });
  const hand = await handModel(12288);
  const doorP = E.at(cfg.knock[0], cfg.knock[1]);
  E.bodyA = .6; E.glowK = cfg.glow || 1.9;
  E.place(E.air(.8, 1.0, 1.0));
  // 真手（Hi3D 握拳模型取点）：右手从右下方伸过来，手背朝镜头，拳面朝门
  const back = V3().subVectors(E.cam.position, doorP).normalize();
  const yaw = cfg.handYaw ?? window.__yaw ?? .25, zd = back.clone().applyAxisAngle(V3(0, 1, 0), yaw).add(V3(0, -.1, 0));
  const quat = basisQuat(V3(.12, 1, -.05), zd), scale = (cfg.handScale || .2) * 1.55;
  const base = { pos: V3(), quat, scale, mirror: true, armFade: .5 };
  // 哪个方向的腕部弯曲是"往后收"：拳面离门更远的那边
  const SG = hand.knuckle({ ...base, wrist: -.3 }).dot(back) > hand.knuckle({ ...base, wrist: .3 }).dot(back) ? 1 : -1;
  const BACKW = -.3 * SG, TOUCH = 0;
  const pose = { ...base, wrist: BACKW * .3 };
  const kn = hand.knuckle({ ...base, wrist: TOUCH });
  const rest = doorP.clone().addScaledVector(back, .02).sub(kn);
  let off = .08, bob = 1;
  const live = (P, N) => { pose.pos.copy(rest).addScaledVector(back, off).add(V3(0, Math.sin(E.clock * 1.6) * .006 * bob, 0)); return hand.write(pose, P, N); };
  live.live = true;
  E.go(rest.clone().addScaledVector(back, .08).add(V3(0, .03, 0)), { k: 8, c: 3.4, wander: .01 });
  E.stag = .7; E.shape(live);
  A.synth.whoosh(.8, .14);
  const form = E.formTo(1, ui.rm ? .1 : .9);
  E.focus = pose.pos;
  E.tween(.9, k => { pose.wrist = lerp(BACKW * .3, BACKW, k); off = lerp(.08, .03, k); });
  await form; ui.guard(id);
  if (!tapped) {
    E.hint(hand.knuckle(pose), cfg.label || '叩门');
    let waiting = true;
    (async () => { while (waiting) { await E.tween(1.4, k => { if (waiting) pose.wrist = BACKW * (1 - .25 * Math.sin(k * Math.PI)); }, e => e); } })();
    await new Promise(res => { const t0 = performance.now(); const chk = () => { if (tapped || ui.run !== id || performance.now() - t0 > (ui.rm ? 10 : ui.auto ? 900 : 15000)) return res(); requestAnimationFrame(chk); }; chk(); });
    waiting = false; pose.wrist = BACKW;
  }
  unListen(); E.hint(null); ui.guard(id);
  const knock = async (v, i) => {
    await E.tween(.11, k => { pose.wrist = lerp(BACKW, TOUCH, k); off = lerp(.03, 0, k); }, e => e * e);
    A.hit('knock', { vol: v, wet: .25 });
    const kp = hand.knuckle(pose);
    E.burst(2, 'spark', kp, { speed: .3, spread: .004, rate: 8 });
    E.light(0, cfg.knock[0] - .02, cfg.knock[1], .05, .9, '#ffb066');
    E.tween(.4, k => E.lightI(0, .9 * (1 - k)), e => e);
    E.kick(.5); E.shake(.004);
    await E.tween(i === 2 ? .25 : .16, k => { pose.wrist = lerp(TOUCH, BACKW, k); off = lerp(0, .03, k); }, e => 1 - (1 - e) * (1 - e));
  };
  for (let i = 0; i < 3; i++) { await knock(1, i); await E.wait(.06); }
  ui.guard(id);
  // 拳头轻贴门，灵粒顺门缝流进去；门同时开始转
  const seam = cfg.light || [.5, .55];
  E.light(1, seam[0], seam[1], .06, 0, cfg.color || '#ffc27a');
  E.tween(.9, k => E.lightI(1, .7 * Math.sin(k * Math.PI)), e => e);
  await E.tween(.35, k => { pose.wrist = lerp(BACKW, TOUCH, k); off = lerp(.03, .006, k); }); ui.guard(id);
  E.stag = .3; E.go(E.at(seam[0], seam[1], .01), { k: 12, c: 4.5, wander: .005 });
  E.formTo(0, .55).then(() => { E.shape(null); E.go(E.at(seam[0], seam[1], -.08), { k: 8, c: 4, wander: 0 }); });
  E.tween(1, k => E.bodyA = .6 * (1 - k));
  E.focus = null;
  await E.wait(.3); ui.guard(id);
  if (cfg.noLeaves) {
    const s = cfg.light || [.5, .55];
    E.light(1, s[0], s[1], .12, 0, cfg.color || '#ffc27a');
    A.play(cfg.creak || 'creakS', { vol: .8, wet: .4 });
    E.burst(3, 'mote', E.at(s[0], s[1], .02), { rate: 10, dur: .8, spread: .06 });
    E.tween(1.4, k => E.lightI(1, 1.2 * k), e => e);
    await E.viewTo(s[0], s[1], 2.2, 1.4, e => e * e * (3 - 2 * e));
  } else { const tx = await texP; await openLeaves(E, ui, { ...cfg, tex: tx }); }

  E.lookLock = false;
}

// 合页门扇：图上切出门扇，按合页转开；后面露出开门图
async function openLeaves(E, ui, cfg) {
  const id = ui.run;
  const tex = cfg.tex || await new Promise(ok => new THREE.TextureLoader().load(cfg.closed, t => { t.colorSpace = THREE.NoColorSpace; ok(t); }));
  const dC = E.depthAt(.5, .5);
  const leaves = cfg.leaves.map(([u0, v0, u1, v1, side]) => {
    const pA = E.at(u0, v0, 0, dC), pB = E.at(u1, v1, 0, dC);
    const w = pB.x - pA.x, h = pA.y - pB.y;
    // 第十轮：门扇有厚度（盒子，侧面取门边颜色压暗；凸体+背面剔除，不靠深度测试也不会穿插）
    const T = w * .1;
    const g = new THREE.BoxGeometry(w, h, T);
    const uv = g.attributes.uv, ps = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, clamp(ps.getX(i) / w + .5, 0, 1)), 1 - lerp(v1, v0, clamp(ps.getY(i) / h + .5, 0, 1)));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uShade: { value: 0 }, uArch: { value: cfg.arch || 0 }, uAC: { value: new THREE.Vector2(...(cfg.archC || [.5, .3])) }, uBox: { value: new THREE.Vector4(u0, v0, u1, v1) }, uFade: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map; uniform float uShade, uArch, uFade; uniform vec4 uBox; uniform vec2 uAC; varying vec2 vUv; varying vec3 vN;
        void main(){ vec2 im = vec2(vUv.x, 1.-vUv.y);
          if (uArch > 0. && im.y < uAC.y) { vec2 d = (im - uAC) * vec2(1., 1.78); if (length(d) > uArch) discard; }
          vec3 c = texture2D(map, vUv).rgb;
          if (abs(vN.z) < .5) c = c * (abs(vN.x) > .5 ? .5 : .38) + vec3(.035,.02,.01);
          else if (vN.z < 0.) c *= .55;
          c *= 1. - uShade; gl_FragColor = vec4(c, uFade); }`,
      side: THREE.FrontSide, transparent: true,
    });
    const m = new THREE.Mesh(g, mat);
    const pivot = new THREE.Group();
    const hx = side === 'l' ? pA.x : pB.x;
    pivot.position.set(hx, (pA.y + pB.y) / 2, pA.z + .004);
    m.position.set(side === 'l' ? w / 2 : -w / 2, 0, -T / 2);
    pivot.add(m); E.props.add(pivot); m.renderOrder = 2;
    return { pivot, mat, side };
  });
  await sleep(60);
  await E.setImage(cfg.open, .05); ui.guard(id);
  // 第八轮：照开门演示 A 做——门扇向里转开约 105°（越转越暗），同时镜头朝门里慢慢推近（先慢后快），不淡出门扇；接着由场景切换压暗
  const LT = cfg.light || [.5, .55];
  E.light(1, LT[0], LT[1], .2, 0, cfg.color || '#ffc27a');
  leaves.forEach(L => { L.mat.depthTest = false; L.mat.depthWrite = false; L.pivot.children[0].renderOrder = 9; });
  A.play(cfg.creak || 'creakS', { vol: .9, wet: .35, delay: .25 });
  const eo = x => 1 - Math.pow(1 - x, 3);
  const push = (async () => { await E.wait(.5); await E.viewTo(LT[0], LT[1], 1.45, 2, e => e * e); })();
  await E.tween(2, k => {
    const t = k * 2, p = eo(clamp((t - .3) / 1.7, 0, 1)), a = p * 1.833;
    leaves.forEach(L => { L.pivot.rotation.y = L.side === 'l' ? a : -a; L.mat.uniforms.uShade.value = p * .5; });
    E.lightI(1, p * .5);
  }, e => e); ui.guard(id);
  await E.wait(.2); ui.guard(id);
  // 场景切换（压暗）开始时门扇还在画面里；暗下来之后再收掉
  setTimeout(() => { leaves.forEach(L => E.props.remove(L.pivot)); tex.dispose(); }, ui.rm ? 0 : 900);
  push.catch(() => {});
}

// ═════════ 点香（灵粒化火柴）═════════
export async function incense(E, ui, cfg) {
  const id = ui.run;
  const match = makeMatch(2600);
  const dB = E.depthAt(cfg.burner[0], cfg.burner[1]);
  const tipP = cfg.tips.map(([u, v]) => E.at(u, v, .006, dB));
  const burner = E.at(cfg.burner[0], cfg.burner[1], 0, dB);
  const sprites = [];
  E.bodyA = .6; E.glowK = 1.2;
  E.place(E.air(.2, 1.08, 1.05));
  E.go(burner.clone().add(V3(.05, .06, .2)), { k: 5, c: 2.6 });
  await E.wait(1.8); ui.guard(id);
  E.focus = burner;
  const cen = burner.clone().add(V3(0, .02, -.04));
  await E.tween(2.6, k => { const a = -Math.PI / 2 + k * Math.PI * 2.2; E.go(cen.clone().add(V3(Math.cos(a) * .15, .03 + Math.sin(k * 6) * .02, Math.sin(a) * .13)), { k: 11, c: 4.2, wander: .005 }); }, e => e); ui.guard(id);
  const tm = tipP[1].clone();
  E.go(tm.clone().add(V3(.06, .07, .08)), { k: 7, c: 3.4 });
  await E.wait(.8); ui.guard(id);
  const pose = { pos: tm.clone().add(V3(.15, .05, .08)), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI + .25)), scale: .13 };
  const live = (P, N) => match.write(pose, P, N); live.live = true;
  E.stag = .6; E.shape(live);
  E.go(pose.pos.clone().add(V3(-.06, 0, 0)), { k: 9, c: 4, wander: .02 });
  A.synth.whoosh(.8, .14);
  await E.formTo(1, 1.3); ui.guard(id);
  // 等你：点一下划火柴
  E.hint(pose.pos.clone(), cfg.label || '点香');
  await ui.tapOrWait(ui.rm ? 10 : 9000); ui.guard(id); E.hint(null);
  const p0 = pose.pos.clone();
  await E.tween(.18, k => pose.pos.copy(p0).add(V3(.04 * k, -.03 * k, 0)), e => e * e);
  A.play('match', { vol: .9 }); A.synth.ignite();
  const head = () => match.head(pose);
  E.burst(2, 'spark', head(), { speed: .3, rate: 8 });
  const flame = E.sprite(0); flame.size(.018, .04); sprites.push(flame);
  const glow = E.sprite(1, '#ffb050'); glow.size(.08, .08); sprites.push(glow);
  let fl = 0;
  const follow = () => { const h = head(); flame.pos = h.clone().add(V3(0, .012, 0)); glow.pos = h; E.emit(0, 'flame', h, { rate: .9 * fl, spread: .002, vel: V3() }); E.light(2, ...E._uv(h), .045, .4 * fl, '#ffb050'); };
  E.tween(.35, k => { fl = k; flame.i = k * 1.1; glow.i = k * .35; });
  E.onFrame.add(follow);
  await E.tween(.4, k => pose.pos.copy(p0).add(V3(.04 - .04 * k, -.03 + .03 * k, 0))); ui.guard(id);
  const tipOffset = () => V3().subVectors(pose.pos, head());
  const goHeadTo = (target, dur) => { const a = pose.pos.clone(), b = target.clone().add(tipOffset()); return E.tween(dur, k => pose.pos.lerpVectors(a, b, k)); };
  const embers = [];
  for (let i = 0; i < tipP.length; i++) {
    await goHeadTo(tipP[i].clone().add(V3(.002, .004, .004)), i ? .5 : .7); ui.guard(id);
    A.synth.whoosh(.35, .1);
    const em = E.sprite(1, '#ff6a20'); em.size(.018, .018); em.pos = tipP[i]; sprites.push(em);
    const core = E.sprite(1, '#ffd0a0'); core.size(.008, .008); core.pos = tipP[i]; sprites.push(core);
    embers.push(em, core);
    E.tween(.4, k => { em.i = k * .7; core.i = k * 1.2; });
    E.emit(3 + i, 'smoke', tipP[i].clone().add(V3(0, .004, 0)), { rate: .32, spread: .002 });
    E.light(i === 0 ? 0 : i === 1 ? 1 : 3, ...E._uv(tipP[i]), .022, .32, '#ff7a30');
    await E.wait(.25); ui.guard(id);
    await goHeadTo(tipP[i].clone().add(V3(.015, .02, .01)), .2); ui.guard(id);
  }
  const q0 = pose.quat.clone();
  await E.tween(.6, k => { pose.quat.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.sin(k * Math.PI * 6) * .35 * (1 - k))); fl = Math.max(0, 1 - k * 1.6); flame.i = fl * 1.3; glow.i = fl * .5; }, e => e); ui.guard(id);
  E.burst(2, 'smoke', head(), { rate: 4, dur: .15, spread: .004 });
  E.onFrame.delete(follow); E.emit(0, null, V3()); E.lightI(2, 0); flame.remove(); glow.remove();
  E.stag = .5;
  E.go(tm.clone().add(V3(0, .12, -.02)), { k: 6, c: 3, wander: .03 });
  await E.formTo(0, 1.0); E.shape(null); ui.guard(id);
  const up0 = tm.clone();
  await E.tween(2.6, k => { const a = k * Math.PI * 3; E.go(up0.clone().add(V3(Math.cos(a) * .06, .08 + k * .45, Math.sin(a) * .05)), { k: 8, c: 3.4, wander: .01 }); }, e => e); ui.guard(id);
  E.tween(1.2, k => E.bodyA = .6 * (1 - k));
  E.focus = null;
  // 香一直燃着（余烬微微呼吸）
  const breathe = (dt, t) => embers.forEach((s, i) => s.i = (i % 2 ? 1.1 : .65) * (.8 + .2 * Math.sin(t * 2.3 + i)));
  E.onFrame.add(breathe);
  return { stop() { E.onFrame.delete(breathe); sprites.forEach(s => s.remove()); for (let i = 1; i < 6; i++) E.emit(i, null, V3()); [0, 1, 3].forEach(i => E.lightI(i, 0)); } };
}

// ═════════ 摇签：双手捧签筒，签一根根晃，一支跳出来落在桌上 ═════════
export async function qian(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  // 大殿供桌桌面在画里几乎是一条线，拟合不稳：直接用水平面穿过放签筒的那一点
  const pl = cfg.flat ? { c: E.at(cfg.at[0], cfg.at[1]), n: V3(0, 1, 0) } : fitPlane(E, ...cfg.table);
  const fr = planeFrame(pl);
  shadowPlane(E, pl, 2.2, .5);
  E.rig({ key: '#fff0d8', keyI: 2.4, keyPos: [-1.1, 2, 2.2], rim: '#ffc890', rimI: 1.4, hemi: '#ffe8c8', hemiI: 1, env: .9, exp: 1.05 });
  E.key.target.position.copy(pl.c);
  // 签筒
  const tube = await model('tube'); ui.guard(id);
  const H = cfg.H || .38, tsz = tube.userData.size; tube.scale.setScalar(H);
  const R = Math.min(tsz.x, tsz.z) * H / 2; // 外半径
  const rig = new THREE.Group(); rig.add(tube);
  // 竹签：一把
  const stickBase = await model('stick_lo'); ui.guard(id);
  const { R: Rm } = pcaAlign(stickBase); // 最长轴→x
  const alignQ = new THREE.Quaternion().setFromRotationMatrix(Rm).premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.PI / 2));
  const SL = H * 1.12; // 签长
  const sticks = [];
  const NS = 26;
  for (let i = 0; i < NS; i++) {
    const s = i === 0 ? await model('stick') : stickBase.clone(true);
    if (i) s.traverse(m => { if (m.isMesh) m.material = m.material.clone(); });
    if (i === 0) { const { R: R0 } = pcaAlign(s); s.userData.q = new THREE.Quaternion().setFromRotationMatrix(R0).premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.PI / 2)); }
    s.quaternion.copy(i === 0 ? s.userData.q : alignQ); s.scale.setScalar(SL);
    const holder = new THREE.Group(); holder.add(s);
    const a = i * 2.39996, r = Math.sqrt((i + .5) / NS) * R * .62;
    const base = V3(Math.cos(a) * r, -H * .42 + SL / 2 + (rnd() - .5) * .03, Math.sin(a) * r);
    holder.position.copy(base);
    holder.rotation.set((rnd() - .5) * .12, rnd() * 6.28, (rnd() - .5) * .12);
    rig.add(holder);
    sticks.push({ g: holder, base, tilt: holder.rotation.clone(), ax: 0, az: 0, vx: 0, vz: 0, dy: 0, vy: 0, k: 70 + rnd() * 60, chosen: false });
  }
  const chosen = sticks[(rnd() * 8) | 0]; chosen.chosen = true;
  // 位置：先在桌上显形，再被灵粒双手捧到胸前
  const onTable = (cfg.at ? onPlane(E, pl, cfg.at[0], cfg.at[1]) : fr.o.clone().addScaledVector(fr.x, cfg.tableX || 0).addScaledVector(fr.z, cfg.tableZ || 0)).addScaledVector(pl.n, H * .42 + .004);
  rig.position.copy(onTable); rig.quaternion.copy(fr.q);
  E.props.add(rig);
  const U = [];
  rig.traverse(m => { if (m.isMesh) m.visible = true; });
  const uT = dissolvable(tube, '#ffd27a'); uT.uDis.value = 0;
  sticks.forEach(s => { const u = dissolvable(s.g, '#ffe2a0'); u.uDis.value = 0; U.push(u); });
  E.bodyA = .6; E.glowK = 1.3; E.stag = .8;
  E.place(E.air(.5, 1.1, 1.1));
  E.go(onTable.clone().addScaledVector(pl.n, .3), { k: 5, c: 2.6 });
  await E.wait(1.2); ui.guard(id);
  E.burst(5, 'mote', onTable.clone().addScaledVector(pl.n, .2), { rate: 10, dur: .8, spread: .12 });
  A.synth.glint(.1, 1175);
  await E.tween(1.6, k => { uT.uDis.value = k * 1.2; U.forEach((u, i) => u.uDis.value = clamp(k * 1.4 - i * .01, 0, 1.2)); }, e => e); ui.guard(id);
  // 灵粒化成一双手，捧起签筒
  const hold = cfg.hold || [.5, .56, .62];
  const holdP = E.air(hold[0], hold[1], hold[2]);
  const hands = twoHands(E);
  // 双手握住筒身：掌心贴两侧，手指往前绕过筒身，拇指在上（从自己眼睛看出去的手）
  const hsc = R * 1.95;
  const handFollow = () => {
    const c = rig.position, up = V3(0, 1, 0).applyQuaternion(rig.quaternion), side = V3(1, 0, 0).applyQuaternion(rig.quaternion), fwd = V3(0, 0, 1).applyQuaternion(rig.quaternion);
    const fd = fwd.clone().negate().addScaledVector(up, .18).normalize();
    [[hands.R, 1], [hands.L, -1]].forEach(([h, sg]) => {
      const pc = c.clone().addScaledVector(side, sg * (R + .07 * hsc)).addScaledVector(up, -H * .16).addScaledVector(fwd, R * .15);
      h.pos.copy(pc).addScaledVector(fd, -.42 * hsc);
      h.quat.copy(basisQuat(fd, side.clone().multiplyScalar(sg).addScaledVector(fwd, .22).addScaledVector(up, .12)));
      h.scale = hsc;
    });
  };
  handFollow(); hands.R.curl = hands.L.curl = .72; hands.R.spread = hands.L.spread = .1; hands.R.armFade = hands.L.armFade = .3;
  const liveFn = (P, N) => { handFollow(); return hands.fn(P, N); }; liveFn.live = true; E.shape(liveFn);
  E.go(rig.position.clone().addScaledVector(V3(0, 1, 0), -.1), { k: 8, c: 3 });
  A.synth.whoosh(1, .14);
  await E.formTo(1, 1.4); ui.guard(id);
  E.glowK = 2.1;
  // 捧起：沿弧线到胸前，筒身前倾
  const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(cfg.tilt ?? .42, 0, 0));
  const q0 = rig.quaternion.clone(), p0 = rig.position.clone(), mid = p0.clone().lerp(holdP, .5).add(V3(0, .12, .1));
  await E.tween(1.4, k => { rig.position.copy(bez(p0, mid, holdP, k)); rig.quaternion.copy(q0).slerp(tiltQ, k); }); ui.guard(id);
  E.focus = holdP;
  // ── 摇：上下拖动或连点；手机也可直接晃 ──
  const st = { target: holdP.clone(), vel: V3(), prevVel: V3(), prog: 0, peaksCD: 0, idle: 0, auto: false, last: 0 };
  let dragOn = false, dragY = 0;
  const off = drag(ui.stage, {
    down: () => { dragOn = true; st.idle = 0; },
    move: (e, dx, dy) => { dragY = clamp(dragY + dy / ui.stage.clientHeight * 1.6, -.25, .25); st.target.copy(holdP).add(V3(dragY * .2, -dragY, 0)); st.idle = 0; },
    up: () => { dragOn = false; dragY = 0; st.target.copy(holdP); },
  });
  const jolt = () => { st.vel.add(V3((rnd() - .5) * .6, 2.6, .3)); st.idle = 0; };
  const tapF = () => jolt(); ui.stage.addEventListener('pointerdown', tapF);
  const dm = e => { const a = e.accelerationIncludingGravity || e.acceleration; if (!a) return; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0); if (Math.abs(m - 9.8) > 6) jolt(); };
  addEventListener('devicemotion', dm);
  E.hint(holdP.clone().add(V3(0, -.12, 0)), '上下晃动签筒');
  ui.brief(cfg.who, cfg.line || '双手捧起签筒，摇到有一支签自己跳出来。', 2600, { voice: cfg.voice, face: false });
  let rattleCD = 0, done = false, pop = null;
  const acc = V3(), lp = V3();
  const step = (dtAll) => {
    if (done) return;
    let rem = Math.min(dtAll, .1);
    while (rem > 1e-5) { const dt = Math.min(1 / 60, rem); rem -= dt; sub(dt); }
    handFollow();
  };
  const sub = (dt) => {
    st.idle += dt;
    if (!dragOn && st.idle > (ui.rm ? .2 : ui.auto ? 1.5 : 7)) { st.auto = true; }
    if (st.auto) { const t = E.clock; st.target.copy(holdP).add(V3(0, Math.sin(t * 13) * .07 + Math.sin(t * 7.1) * .02, 0)); }
    // 弹簧跟随
    const k = 140, c = 2 * Math.sqrt(k) * .32;
    const a = V3().subVectors(st.target, rig.position).multiplyScalar(k).addScaledVector(st.vel, -c);
    st.vel.addScaledVector(a, dt); rig.position.addScaledVector(st.vel, dt);
    acc.subVectors(st.vel, st.prevVel).divideScalar(Math.max(dt, 1e-3)); st.prevVel.copy(st.vel);
    // 筒身随速度摆
    const sw = clamp(st.vel.x * .6, -.3, .3), pitch = clamp(-st.vel.y * .18, -.25, .25);
    rig.quaternion.copy(tiltQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, sw)));
    // 每根签：被加速度推一下，再弹回
    const aL = acc.clone().applyQuaternion(rig.quaternion.clone().invert());
    sticks.forEach((s, i) => {
      if (s === pop) return;
      const f = .0009 * (1 + (i % 5) * .15);
      s.vx += (-s.k * s.ax - 7 * s.vx + aL.z * f * 40) * dt; s.vz += (-s.k * s.az - 7 * s.vz - aL.x * f * 40) * dt;
      s.vy += (-s.k * 2 * s.dy - 10 * s.vy - aL.y * f * .7) * dt;
      s.ax = clamp(s.ax + s.vx * dt, -.16, .16); s.az = clamp(s.az + s.vz * dt, -.16, .16); s.dy = clamp(s.dy + s.vy * dt, -.012, .05);
      const rise = s.chosen ? st.prog * SL * .36 : 0;
      s.g.position.set(s.base.x, s.base.y + s.dy + rise, s.base.z);
      s.g.rotation.set(s.tilt.x + s.ax, s.tilt.y, s.tilt.z + s.az);
    });
    // 一次"摇"的峰值：出声、长进度
    rattleCD -= dt;
    const am = acc.length();
    if (am > 9 && rattleCD <= 0) {
      rattleCD = .09;
      const v = clamp(am / 40, .25, 1);
      A.hit(rnd() < .5 ? 'rattle' : 'rattleb', { vol: v, pan: clamp(rig.position.x * 2, -.6, .6) });
      st.prog = Math.min(1, st.prog + (.045 * v + .02) * (ui.auto ? 3 : 1));
      E.kick(.15 * v);
      if (rnd() < .5) E.burst(4, 'mote', rig.position.clone().addScaledVector(V3(0, 1, 0).applyQuaternion(rig.quaternion), H * .55), { rate: 5, dur: .1, spread: .05 });
      E.hint(null);
    }
  };
  E.onFrame.add(step);
  await new Promise(res => { const ck = () => { if (st.prog >= 1 || ui.run !== id) return res(); setTimeout(ck, 60); }; ck(); });
  ui.guard(id);
  done = true; off(); ui.stage.removeEventListener('pointerdown', tapF); removeEventListener('devicemotion', dm); E.onFrame.delete(step);
  E.hint(null);
  // ── 跳出：变成刚体，落到桌上 ──
  A.hit('stick', { vol: 1 });
  const s = chosen.g; s.updateMatrixWorld(true);
  const wp = V3(), wq = new THREE.Quaternion(), ws = V3(); s.matrixWorld.decompose(wp, wq, ws);
  rig.remove(s); E.props.add(s); s.position.copy(wp); s.quaternion.copy(wq); s.scale.copy(ws);
  const W = world({ c: pl.c.clone().addScaledVector(pl.n, .006), n: pl.n }, 9);
  const axis = V3(0, 1, 0).applyQuaternion(rig.quaternion);
  const body = W.add(new Body(s, contactPoints(s, 60), { mass: 1, size: V3(.02, SL, .02), e: .38, mu: .35, roll: .5 }));
  const sAt = cfg.at || [.5, .56], dropT = .62;
  const land = cfg.land || [sAt[0] - .1 - rnd() * .05, sAt[1] + .026];
  const tgt = onPlane(E, pl, land[0], land[1]).addScaledVector(pl.n, SL * .3);
  body.v.subVectors(tgt, s.position).divideScalar(dropT).addScaledVector(pl.n, 9 * .5 * dropT).addScaledVector(axis, .35);
  body.w.set((rnd() - .5) * 3, (rnd() - .5) * 2, (rnd() < .5 ? -1 : 1) * (5 + rnd() * 3));
  // 手放下签筒（筒退回桌面、淡出）
  E.formTo(0, 1.2); E.stag = .5; E.glowK = 1.2;
  E.tween(1, k => E.bodyA = .6 - .3 * k);
  E.go(rig.position.clone().add(V3(.18, .3, 0)), { k: 3, c: 2.4 });
  const rp = rig.position.clone(), rq = rig.quaternion.clone();
  E.tween(1.4, k => { rig.position.lerpVectors(rp, onTable, k); rig.quaternion.copy(rq).slerp(fr.q, k); });
  let hits = 0, simT = 0;
  await new Promise(res => {
    const ph = dt => {
      simT += dt;
      if (simT > 6) { E.onFrame.delete(ph); return res(); }
      W.step(Math.min(dt, 1 / 30), (v) => {
        hits++; A.hit('stick', { vol: clamp(v / 2.5, .2, 1), rate: 1 + rnd() * .2 }); E.shake(.003 * clamp(v, 0, 2));
        E.burst(2, 'spark', s.position, { rate: 3, dur: .05, speed: .2 });
      });
      if (W.asleep || ui.run !== id) { E.onFrame.delete(ph); res(); }
    };
    E.onFrame.add(ph);
    setTimeout(() => { E.onFrame.delete(ph); res(); }, 30000);
  });
  ui.guard(id);
  E.shape(null);
  E.tween(1, k => uT.uDis.value = 1.2 * (1 - k));
  sticks.forEach((x, i) => x !== chosen && E.tween(1, k => U[i].uDis.value = 1.2 * (1 - k)));
  // 镜头推近这支签
  const [su, sv] = E._uv(s.position);
  E.focus = s.position;
  await E.viewTo(clamp(su, .25, .75), clamp(sv, .25, .75), 1.6, 1.6); ui.guard(id);
  E.lookLock = false;
  return { stick: s, uv: [su, sv], pos: s.position.clone() };
}

// ═════════ 掷圣杯：抛起、落桌、弹跳、翻滚、摇晃 ═════════
// 结果由真实刚体模拟决定：先在后台把这一掷算完，再按记录播放（这样每一下碰撞声都对得上画面）
export async function bei(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  const pl = fitPlane(E, ...cfg.table);
  const fr = planeFrame(pl);
  if (!cfg.keep) {
    shadowPlane(E, pl, 2.4, .55);
    E.rig({ key: '#fff0dc', keyI: 2.6, keyPos: [-.9, 2.2, 2], rim: '#ffb070', rimI: 1.6, hemi: '#ffe0c8', hemiI: 1.05, env: 1, exp: 1.1 });
    E.key.target.position.copy(pl.c);
  }
  const S = cfg.size || .24;
  const cups = cfg.cups || await Promise.all(['beiL', 'beiR'].map(n => model(n))); ui.guard(id);
  const restOn = (u, v, flatUp, yaw) => {
    const onP = onPlane(E, pl, u, v);
    const q = fr.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(flatUp ? Math.PI : 0, yaw, 0)));
    return { p: onP, q };
  };
  let U = cfg.U;
  if (!cfg.cups) {
    cups.forEach(c => { c.scale.setScalar(S); E.props.add(c); });
    // 在画上原本放筊杯的地方显形
    const r0 = restOn(cfg.spots[0][0], cfg.spots[0][1], false, Math.PI / 2 + .25), r1 = restOn(cfg.spots[1][0], cfg.spots[1][1], false, Math.PI / 2 - .25);
    [r0, r1].forEach((r, i) => { cups[i].position.copy(r.p).addScaledVector(pl.n, S * .14); cups[i].quaternion.copy(r.q); });
    U = cups.map(c => { const u = dissolvable(c, '#ffb27a', { twoFace: true }); u.uDis.value = 0; return u; });
    E.bodyA = .6; E.glowK = 1.4;
    E.place(E.air(.85, 1.08, 1.1));
    E.go(cups[0].position.clone().lerp(cups[1].position, .5).addScaledVector(pl.n, .25), { k: 5, c: 2.6 });
    await E.wait(1.2); ui.guard(id);
    E.burst(5, 'mote', cups[0].position.clone().lerp(cups[1].position, .5).addScaledVector(pl.n, .1), { rate: 10, dur: .8, spread: .14 });
    A.synth.glint(.1, 988);
    await E.tween(1.5, k => U.forEach((u, i) => u.uDis.value = clamp(k * 1.3 - i * .15, 0, 1.2)), e => e); ui.guard(id);
  }
  // 影子：离桌面近才投影（举在手里时不在桌上乱投）
  const shF = () => cups.forEach(c => { const h = V3().subVectors(c.position, pl.c).dot(pl.n); const on = h < S * .7; if (c.userData.sh !== on) { c.userData.sh = on; c.traverse(o => { if (o.isMesh) o.castShadow = on; }); } });
  E.onFrame.add(shF);
  // 灵粒化成一双手，把两片杯合在掌心
  const hands = twoHands(E);
  const holdP = E.air(cfg.hold[0], cfg.hold[1], cfg.hold[2]);
  const camDir = V3().subVectors(E.cam.position, holdP).normalize();
  // 双手捧杯：两片杯平面相对合成一只"蚌"，横躺在两掌心里，朝看的人微微倾斜
  const sc = S * .66; hands.R.curl = hands.L.curl = .42; hands.R.spread = hands.L.spread = .12; hands.R.scale = hands.L.scale = sc; hands.R.armFade = hands.L.armFade = .3;
  const TQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(.62, 0, 0));
  const ax = V3(1, 0, 0).applyQuaternion(TQ), ay = V3(0, 1, 0).applyQuaternion(TQ), az = V3(0, 0, 1).applyQuaternion(TQ);
  const th = cups[0].userData.size.y * S;
  const fR = V3().addScaledVector(ax, -1).addScaledVector(ay, .3).addScaledVector(az, -.35).normalize();
  const fL = V3().addScaledVector(ax, 1).addScaledVector(ay, .3).addScaledVector(az, -.35).normalize();
  let onPeak = null, lift = 0, shakeX = 0, shakeY = 0, vY = 0, tgtY = 0, pkCD = 0, lastV = 0; const SYU = .32, SYD = .2; // 第九轮：照签筒那样大开大合（拖多少走多少，点一下往上一颠），往上幅度更大
  const handPose = () => {
    const c = holdP.clone().add(V3(0, lift + shakeY, 0)).addScaledVector(ax, shakeX);
    const cR = c.clone().addScaledVector(ax, S * .3).addScaledVector(ay, -th * 1.05), cL = c.clone().addScaledVector(ax, -S * .3).addScaledVector(ay, -th * 1.05);
    hands.R.pos.copy(cR).addScaledVector(fR, -.55 * sc); hands.L.pos.copy(cL).addScaledVector(fL, -.55 * sc);
    hands.R.quat.copy(basisQuat(fR, ay.clone().negate()));
    hands.L.quat.copy(basisQuat(fL, ay.clone().negate()));
  };
  handPose();
  const liveFn = (P, N) => { handPose(); return hands.fn(P, N); }; liveFn.live = true;
  E.stag = .8; E.shape(liveFn);
  E.go(holdP.clone(), { k: 7, c: 3 });
  A.synth.whoosh(.9, .14);
  E.formTo(1, 1.3);
  // 两片杯飞进掌心：平面相对合拢
  const inHand = i => ({ p: holdP.clone().addScaledVector(ay, (i ? .5 : -.5) * th), q: basisQuat(i ? ay : ay.clone().negate(), i ? ax.clone().negate() : ax) });
  const start = cups.map(c => ({ p: c.position.clone(), q: c.quaternion.clone() }));
  await E.tween(1.3, k => cups.forEach((c, i) => { const t = inHand(i); const mid = start[i].p.clone().lerp(t.p, .5).addScaledVector(pl.n, .18); c.position.copy(bez(start[i].p, mid, t.p, k)); c.quaternion.copy(start[i].q).slerp(t.q, k); })); ui.guard(id);
  E.focus = holdP;
  // 合掌时手轻轻上下（像在心里默念）
  E.glowK = 1.8;
  const jq = new THREE.Quaternion();
  const bobF = (dt, t) => {
    lift = Math.sin(t * 1.6) * .008; shakeX *= Math.pow(.02, dt); for (let r = Math.min(dt, .1); r > 1e-5; r -= 1 / 60) { const h = Math.min(1 / 60, r); vY += ((tgtY - shakeY) * 140 - 7.6 * vY) * h; shakeY += vY * h; if (shakeY > SYU) { shakeY = SYU; vY = Math.min(0, vY); } if (shakeY < -SYD) { shakeY = -SYD; vY = Math.max(0, vY); } } pkCD -= dt; if (onPeak && Math.sign(vY) !== Math.sign(lastV) && Math.abs(lastV) > .65 && pkCD <= 0) { pkCD = .2; onPeak(Math.abs(lastV)); } lastV = vY;
    cups.forEach((c, i) => { const h = inHand(i); c.position.copy(h.p).add(V3(0, lift + shakeY * (1 + i * .1) + (i ? 1 : -1) * Math.min(.03, Math.abs(vY) * .012), 0)).addScaledVector(ax, shakeX * (1.15 + i * .2)); jq.setFromAxisAngle(ax, clamp(-vY * .12, -.35, .35) * (i ? -1 : 1)); c.quaternion.copy(jq).multiply(h.q); });
  };
  E.onFrame.add(bobF);
  // 先在掌心里摇：上下拖、点一下、或者直接晃手机都会摇响。
  // 2.0：摇 2 下就出"抛出"按钮；摇到第 3 下自动抛（不用再找甩的手势）；摇够后猛甩手机或往上一划也能抛
  const hintAt = holdP.clone().add(V3(0, .19, 0));
  const MOT = window.DeviceMotionEvent, needPerm = !!(MOT && typeof MOT.requestPermission === 'function') && window.__wxgMotion !== '已允许';
  E.hint(hintAt, '晃晃手机，或上下拖动');
  let swipe = 0, shakes = 0, tossBtn = null, permBtn = null, dragY = 0; const NEED = ui.rm || ui.auto ? 1 : 2, AUTO = NEED + 1;
  const thrown = new Promise(res => {
    let y0 = null, t0 = 0, mx = 0, lastDir = 0, lastClk = 0, finished = false, dmLast = 0, dmPrev = 0, dmRise = false;
    const clack = v => { A.hit('bei', { vol: v, rate: 1.15, wet: .1 }); E.kick(.15); };
    const counted = () => {
      shakes++;
      if (shakes === NEED) {
        E.hint(hintAt, '再摇一下 · 或点抛出');
        permBtn?.remove(); permBtn = null;
        tossBtn = document.createElement('div'); tossBtn.className = 'qbar'; tossBtn.innerHTML = '<button class="opt on">抛 出</button>';
        ui.layer.appendChild(tossBtn); tossBtn.onclick = () => { swipe = 1; go(); };
      }
      if (shakes >= AUTO) setTimeout(() => { swipe = .9 + rnd() * .3; go(); }, 260); // 第三下：让碰响先出来再抛
    };
    const jiggle = (v = 1) => { vY += 2.6 * v; E.kick(.1); };
    // 掌心里的杯每颠到顶/底响一声；200ms 内只算一下（以前 90ms + 0.9 的门槛，轻摇常常不算数）
    onPeak = v => { const now = performance.now(); if (now - lastClk > 200 && now - dmLast > 450) { lastClk = now; clack(.25 + Math.min(.45, v * .12)); counted(); } };
    // 晃手机：找加速度的峰值，峰值超过 3.2 m/s² 记一下（250ms 冷却）；摇够以后一次猛甩（>16）直接抛
    const dm = e => {
      const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null, g = e.accelerationIncludingGravity;
      let m;
      if (a) m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      else if (g && g.x != null) m = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.8);
      else return;
      const now = performance.now();
      if (shakes >= NEED && m > 16) { swipe = clamp(m / 18, .8, 1.5); go(); return; }
      if (m > dmPrev) dmRise = true;
      else if (dmRise && dmPrev > 3.2 && now - dmLast > 250) { dmLast = now; dmRise = false; jiggle(Math.min(1.4, .6 + dmPrev / 12)); clack(.3 + Math.min(.4, dmPrev / 30)); lastClk = now; counted(); }
      else if (m < dmPrev) dmRise = false;
      dmPrev = m;
    };
    const go = () => { if (finished) return; finished = true; off(); removeEventListener('devicemotion', dm); tossBtn?.remove(); permBtn?.remove(); res(); };
    addEventListener('devicemotion', dm);
    // 苹果手机：加速度要用户点按授权。进门时没授权上的，这里给一个小按钮
    if (needPerm && !(ui.rm || ui.auto)) {
      permBtn = document.createElement('div'); permBtn.className = 'qbar'; permBtn.innerHTML = '<button class="opt">开启摇一摇</button>';
      ui.layer.appendChild(permBtn);
      permBtn.onclick = e => { e.stopPropagation(); window.__wxgAskMotion?.().then(ok => { if (!permBtn) return; permBtn.remove(); permBtn = null; E.hint(hintAt, ok ? '晃晃手机' : '上下拖动来摇'); }); };
    }
    const off = drag(ui.stage, {
      down: e => { y0 = e.clientY; t0 = performance.now(); mx = 0; },
      move: (e, dx, dy) => {
        if (y0 == null) return;
        // 上下摇：杯在掌心里上下颠、碰响（像摇签筒那样）
        const now = performance.now();
        if (shakes >= NEED && y0 - e.clientY > ui.stage.clientHeight * .16 && now - t0 < 400) { swipe = clamp((y0 - e.clientY) / ((now - t0) || 1) * 1.2, .6, 1.6); go(); return; } // 往上一划＝抛
        if (Math.abs(dy) >= Math.abs(dx)) {
          mx += Math.abs(dy); dragY = clamp(dragY + dy / ui.stage.clientHeight * 1.6, -.2, .26); tgtY = -dragY;
          const dir = Math.sign(dy);
          if (dir && dir !== lastDir) { y0 = e.clientY; t0 = now; }
          lastDir = dir || lastDir;
        }
      },
      // 点一下：摇一下（不再一点就抛）
      up: e => { if (y0 != null && mx < 20 && Math.abs(e.clientY - y0) < 10) jiggle(1); y0 = null; dragY = 0; tgtY = 0; },
    });
    if (ui.rm || ui.auto) setTimeout(() => { swipe = 1; go(); }, ui.rm ? 200 : 2500);
  });
  await thrown; ui.guard(id);
  E.onFrame.delete(bobF); E.hint(null);
  // 预先算好一掷
  const want = cfg.want; // 'holy' | 'laugh' | 'yin'
  const pts = cups.map(c => { const q = c.quaternion.clone(), p = c.position.clone(); c.quaternion.identity(); c.position.set(0, 0, 0); c.updateMatrixWorld(true); const r = contactPoints(c, 80); c.quaternion.copy(q); c.position.copy(p); return r; });
  const landP = onPlane(E, pl, cfg.land[0], cfg.land[1]);
  const G = 18;
  const T = .78;
  const throwFrom = cups.map(c => ({ p: c.position.clone(), q: c.quaternion.clone() }));
  let rec = null, resKind = null, best = null;
  const kindOf = (qs) => {
    const d = qs.map(q => V3(0, 1, 0).applyQuaternion(q).dot(pl.n));
    if (d.some(x => Math.abs(x) < .55)) return null;
    const up = d.map(x => x > 0 ? '凸' : '平'); // 凸面朝上 / 平面朝上
    return up[0] !== up[1] ? 'holy' : up[0] === '平' ? 'laugh' : 'yin';
  };
  for (let attempt = 0; attempt < 70; attempt++) {
    const W = world(pl, G);
    const bodies = cups.map((c, i) => {
      c.position.copy(throwFrom[i].p); c.quaternion.copy(throwFrom[i].q); c.updateMatrixWorld(true);
      const b = W.add(new Body(c, pts[i], { mass: 1, size: c.userData.size.clone().multiplyScalar(S), e: .3 + rnd() * .12, mu: .42, roll: .55 }));
      const tgt = landP.clone().addScaledVector(fr.x, (i ? 1 : -1) * (.09 + rnd() * .05) + (rnd() - .5) * .03).addScaledVector(fr.z, (rnd() - .5) * .08);
      const g = pl.n.clone().multiplyScalar(-G);
      b.v.subVectors(tgt, c.position).divideScalar(T).addScaledVector(g, -.5 * T).multiplyScalar(.92 + .16 * swipe * (.9 + rnd() * .2));
      b.w.set((rnd() - .5) * 2, (rnd() - .5) * 2, (rnd() - .5) * 2).normalize().multiplyScalar(9 + rnd() * 12);
      return b;
    });
    const frames = [], events = [];
    let t = 0, calm = 0;
    while (t < 5) {
      W.step(1 / 60, (v, b) => events.push({ t, v, i: bodies.indexOf(b) }));
      t += 1 / 60;
      frames.push(cups.map(c => [c.position.clone(), c.quaternion.clone()]));
      if (W.asleep) { calm += 1 / 60; if (calm > .25) break; }
    }
    const k = kindOf(cups.map(c => c.quaternion));
    // 落点要在镜头里、两片别离太远也别叠在一起
    const uv = cups.map(c => E._uv(c.position));
    let off = 0; uv.forEach(([u, v]) => { off += Math.max(0, Math.abs(u - cfg.land[0]) - .24) + Math.max(0, cfg.land[1] - .18 - v) + Math.max(0, v - cfg.land[1] - .1); });
    const gap = cups[0].position.distanceTo(cups[1].position);
    if (gap < S * .9 || Math.abs(uv[0][0] - uv[1][0]) < .13) off += .2; if (gap > S * 2.2) off += (gap - S * 2.2);
    const score = (k ? 0 : 5) + off * 10 + (want && k !== want ? 3 : 0);
    if (!best || score < best.score) best = { score, frames, events, k };
    if (score === 0) break;
  }
  rec = best; resKind = best.k || 'holy';
  // 杯子其实早就停了、只剩极细的晃动：把这段"静止"剪掉，落定就出结果
  { const F = rec.frames; let lastMove = 0;
    for (let i = 1; i < F.length; i++) if (F[i].some((c, j) => c[0].distanceTo(F[i - 1][j][0]) > .0004 || c[1].angleTo(F[i - 1][j][1]) > .004)) lastMove = i;
    if (lastMove + 12 < F.length) F.length = lastMove + 12; }
  cups.forEach((c, i) => { c.position.copy(throwFrom[i].p); c.quaternion.copy(throwFrom[i].q); });
  // 手往上一送
  A.synth.whoosh(.6, .2);
  E.tween(.25, k => lift = k * .08).then(() => { E.formTo(0, .8); E.stag = .4; E.go(E.at(cfg.land[0] - .3, cfg.land[1] - .16, .14), { k: 4, c: 2.5 }); });
  E.tween(.6, k => E.bodyA = .6 * (1 - k * .7));
  E.viewTo(cfg.land[0], cfg.land[1] + .07, 1.3, 1.1);
  E.focus = landP;
  // 播放
  await new Promise(res => {
    let t = 0, fi = 0, ei = 0;
    const pb = dt => {
      t += dt;
      while (fi < rec.frames.length - 1 && (fi + 1) / 60 <= t) fi++;
      const f = rec.frames[fi]; if (f) cups.forEach((c, i) => { c.position.copy(f[i][0]); c.quaternion.copy(f[i][1]); });
      while (ei < rec.events.length && rec.events[ei].t <= t) {
        const ev = rec.events[ei++]; const v = clamp(ev.v / 3, .15, 1);
        A.hit('bei', { vol: v, rate: .92 + rnd() * .16, pan: clamp(cups[ev.i].position.x * 2, -.6, .6), wet: .15 });
        E.shake(.006 * v); E.kick(.3 * v);
        E.burst(2 + ev.i, 'spark', cups[ev.i].position, { rate: 4 * v + 1, dur: .05, speed: .25 * v });
        E.burst(4, 'mote', cups[ev.i].position, { rate: 3, dur: .1, spread: .03 });
      }
      if (fi >= rec.frames.length - 1 || ui.run !== id) { E.onFrame.delete(pb); res(); }
    };
    E.onFrame.add(pb);
  });
  E.onFrame.delete(shF); shF();
  ui.guard(id);
  E.shape(null);
  await E.wait(.3);
  E.lookLock = false;
  return { kind: resKind, cups, U, pl, fr };
}
// 再掷前：把杯从桌上收回手里（复用同一对杯）
export async function beiAgain(E, ui, cfg, prev) {
  await E.viewTo(.5, .5, 1, 1);
  return bei(E, ui, { ...cfg, cups: prev.cups, U: prev.U, keep: true });
}

// ═════════ 拨罗盘（相馆）：转内盘，把光点对准时辰 ═════════
export async function luopan(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  const pl = fitPlane(E, ...cfg.table);
  const fr = planeFrame(pl);
  shadowPlane(E, pl, 2, .5);
  E.rig({ key: '#fff0d4', keyI: 2.4, keyPos: [-1.2, 2.2, 1.8], rim: '#ffb060', rimI: 1.4, hemi: '#ffe6c0', hemiI: 1, env: 1, exp: 1.08 });
  const [outer, inner] = await Promise.all([model('lp_out'), model('lp_in')]); ui.guard(id);
  const g = new THREE.Group(); E.props.add(g);
  const D = cfg.size || .62;
  // 内盘模型本身斜了约 9.8°、直径和外壳一样大（会穿进外圈）：先扶正，再缩到外壳凹槽里（凹槽半径约 .37，槽底 y≈-.066，单位=外壳直径）
  outer.scale.setScalar(D);
  inner.quaternion.set(-0.08475, 0, 0.00751, 0.99637); inner.position.set(0, .0109, 0);
  const IK = cfg.innerK || .84, innerFix = new THREE.Group(); innerFix.add(inner); innerFix.scale.setScalar(D * IK);
  innerFix.position.y = (-.063 + .033 * IK + .022) * D;
  const spin = new THREE.Group(); spin.add(innerFix); g.add(outer, spin);
  const onP = onPlane(E, pl, cfg.at[0], cfg.at[1]);
  g.position.copy(onP).addScaledVector(pl.n, outer.userData.size.y * D / 2 + .002); g.quaternion.copy(fr.q);
  E.key.target.position.copy(g.position);
  const Uo = dissolvable(outer, '#ffc27a'), Ui = dissolvable(inner, '#ffe2a0'); Uo.uDis.value = Ui.uDis.value = 0;
  E.bodyA = .6; E.glowK = 1.3;
  E.place(E.air(.9, .2, 1.05));
  E.go(g.position.clone().addScaledVector(pl.n, .2), { k: 5, c: 2.6 });
  E.viewTo(cfg.at[0], cfg.at[1] + .04, cfg.zoom || 1.55, 1.8);
  await E.wait(1.4); ui.guard(id);
  E.burst(5, 'mote', g.position.clone().addScaledVector(pl.n, .05), { rate: 10, dur: .8, spread: .18 });
  A.synth.glint(.1, 880);
  await E.tween(1.6, k => { Uo.uDis.value = k * 1.2; Ui.uDis.value = clamp(k * 1.3 - .2, 0, 1.2); }, e => e); ui.guard(id);
  // 灵粒绕罗盘一圈后停在外圈"目标"刻度上
  const rOut = D * .47, rIn = D * .3 * IK / .7;
  const ringPt = (r, a, on) => { const v = V3(Math.cos(a) * r, outer.userData.size.y * D * .55, Math.sin(a) * r); return (on || g).localToWorld(v); };
  await E.tween(2, k => E.go(ringPt(rOut * 1.05, k * Math.PI * 2 - Math.PI / 2), { k: 12, c: 4.5, wander: .004 }), e => e); ui.guard(id);
  const aT = -Math.PI / 2; // 目标：正前方（朝向看的人）
  const tgt = E.sprite(1, cfg.color || '#ffcf80'); tgt.size(.05, .05);
  const mark = E.sprite(1, '#ffffff'); mark.size(.04, .04);
  let ang = cfg.start ?? (Math.PI * (.6 + rnd() * .6)) * (rnd() < .5 ? -1 : 1);
  const markLocal = a0 => V3(Math.cos(aT) * rIn, 0, Math.sin(aT) * rIn);
  const upd = () => { spin.rotation.y = ang; spin.updateMatrixWorld(true); const mp = spin.localToWorld(markLocal().add(V3(0, innerFix.position.y + .035 * D * IK, 0))); mark.pos = mp; tgt.pos = ringPt(rOut * .92, aT); };
  upd(); E.go(tgt.pos.clone().addScaledVector(pl.n, .04), { k: 10, c: 4 });
  E.tween(.8, k => { tgt.i = k * .9; mark.i = k * 1.1; });
  E.onFrame.add(upd);
  // 拖动转内盘
  const center = () => { const s = E.project(g.position); const r = ui.stage.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; };
  let prevA = null, tickAcc = 0, done = false, vel = 0, grind = A.synth.grind(.07);
  E.hint(mark.pos.clone(), cfg.label || '转动内盘');
  const off = drag(ui.stage, {
    down: e => { const c = center(); prevA = Math.atan2(e.clientY - c.y, e.clientX - c.x); E.hint(null); },
    move: e => { const c = center(); const a = Math.atan2(e.clientY - c.y, e.clientX - c.x); let d = a - prevA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; prevA = a; ang -= d; vel = -d; tickAcc += Math.abs(d); if (tickAcc > Math.PI / 12) { tickAcc = 0; A.synth.tick(.22, 2400 + rnd() * 600); E.kick(.08); } grind.set(clamp(Math.abs(d) * 12, 0, 1)); },
    up: () => grind.set(0),
  });
  await new Promise(res => {
    const ck = (dt) => {
      let d = ((ang % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      if (ui.rm) ang *= .5; else if (ui.auto) ang *= .985;
      if (Math.abs(d) < .09 || ui.run !== id) { E.onFrame.delete(ck); res(); }
    };
    E.onFrame.add(ck);
    // 太久不动：灵粒替你拨
    setTimeout(() => { if (!done) E.tween(2.2, k => { ang = ang * (1 - k * .5); }); }, ui.rm ? 50 : 15000);
  });
  done = true; off(); grind.stop(); E.hint(null); ui.guard(id);
  // 对准：吸附、叮、二十四山亮一圈
  const a0 = ang; await E.tween(.35, k => ang = a0 * (1 - k));
  A.play('chime', { vol: .8, wet: .5 }); A.synth.hum(.12, 110);
  for (let i = 0; i < 24; i++) setTimeout(() => { E.burst(i % 2 ? 3 : 4, 'mote', ringPt(rOut * .9, i / 24 * Math.PI * 2), { rate: 6, dur: .06, spread: .01 }); if (i % 3 === 0) A.synth.tick(.12, 3200); }, i * 45);
  E.light(0, cfg.at[0], cfg.at[1], .18, 0, '#ffcf80'); await E.tween(1.2, k => E.lightI(0, Math.sin(k * Math.PI) * .9));
  await E.tween(.8, k => { tgt.i = .9 * (1 - k); mark.i = 1.1 * (1 - k); });
  E.onFrame.delete(upd); tgt.remove(); mark.remove();
  E.tween(1.2, k => E.bodyA = .6 * (1 - k));
  E.lookLock = false;
  return { g, out: [Uo, Ui] };
}

// ═════════ 转浑天仪（星殿）：拨动内环，把那一晚的星对准 ═════════
export async function hunyi(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  const pl = fitPlane(E, ...cfg.table);
  const fr = planeFrame(pl);
  shadowPlane(E, pl, 2, .5);
  E.rig({ key: '#dfe8ff', keyI: 2.2, keyPos: [1.2, 2, 2.2], rim: '#8fb0ff', rimI: 1.8, hemi: '#c8d4ff', hemiI: .9, ground: '#20180f', env: 1.1, exp: 1.12 });
  const [base, ring] = await Promise.all([model('hy_base'), model('hy_ring')]); ui.guard(id);
  const S = cfg.size || .5;
  base.scale.setScalar(S); ring.scale.setScalar(S * (cfg.ringK || .62));
  const g = new THREE.Group(); E.props.add(g);
  const onP = onPlane(E, pl, cfg.at[0], cfg.at[1]);
  g.position.copy(onP).addScaledVector(pl.n, base.userData.size.y * S / 2); g.quaternion.copy(fr.q);
  // 内环轴按出生地纬度倾斜
  const axisG = new THREE.Group(); axisG.position.y = (cfg.ringY || .12) * S; axisG.rotation.z = (90 - Math.abs(cfg.lat || 30)) * Math.PI / 180 * .5;
  const spin = new THREE.Group(); spin.add(ring); axisG.add(spin); g.add(base, axisG);
  E.key.target.position.copy(g.position);
  const Ub = dissolvable(base, '#cfe0ff'), Ur = dissolvable(ring, '#e6eeff'); Ub.uDis.value = Ur.uDis.value = 0;
  E.bodyA = .6; E.glowK = 1.4;
  E.place(E.air(.8, .05, 1.05));
  E.go(g.position.clone().add(V3(0, .25, .15)), { k: 5, c: 2.6 });
  E.viewTo(cfg.at[0] + .05, cfg.at[1] - .05, cfg.zoom || 1.45, 1.8);
  await E.wait(1.3); ui.guard(id);
  E.burst(5, 'mote', g.position.clone().add(V3(0, .1, 0)), { rate: 10, dur: .9, spread: .2 });
  A.synth.glint(.1, 1318);
  await E.tween(1.8, k => { Ub.uDis.value = k * 1.2; Ur.uDis.value = clamp(k * 1.3 - .25, 0, 1.2); }, e => e); ui.guard(id);
  const RR = ring.userData.size.x * S * (cfg.ringK || .62) * .5;
  const onRing = a => spin.localToWorld(V3(Math.cos(a) * RR, 0, Math.sin(a) * RR));
  await E.tween(2.2, k => E.go(g.localToWorld(V3(Math.cos(k * 6.283) * RR * 1.3, (cfg.ringY || .12) * S + Math.sin(k * 12) * .02, Math.sin(k * 6.283) * RR * 1.3)), { k: 12, c: 4.5, wander: .004 }), e => e); ui.guard(id);
  const star = E.sprite(1, '#ffffff'); star.size(.045, .045);
  const tgt = E.sprite(1, '#9fc0ff'); tgt.size(.07, .07);
  const tgtP = g.localToWorld(V3(0, (cfg.ringY || .12) * S + RR * 1.05, RR * .25));
  let ang = (Math.PI * (.7 + rnd() * .5)) * (rnd() < .5 ? -1 : 1), vel = 0, turned = 0;
  const aStar = Math.PI / 2; // 星在环上的位置
  const upd = (dt) => { if (!dragging) { ang += vel * dt; turned += Math.abs(vel * dt); vel *= Math.exp(-dt * 2.5); } spin.rotation.y = ang; spin.updateMatrixWorld(true); star.pos = onRing(aStar - Math.PI / 2 + Math.PI); tgt.pos = tgtP; grind.set(clamp(Math.abs(vel) * .5, 0, 1)); };
  let dragging = false; const grind = A.synth.grind(.06);
  E.onFrame.add(upd);
  E.tween(.8, k => { star.i = k * 1.2; tgt.i = k * .8; });
  E.go(tgtP.clone().add(V3(0, .05, .05)), { k: 9, c: 4 });
  E.hint(g.position.clone().add(V3(0, .05, 0)), cfg.label || '左右拨动内环');
  let tickAcc = 0;
  const off = drag(ui.stage, {
    down: () => { dragging = true; E.hint(null); },
    move: (e, dx, dy, dt) => { const d = dx / ui.stage.clientWidth * 4.2; ang += d; vel = d / (dt / 1000); tickAcc += Math.abs(d); turned += Math.abs(d); if (tickAcc > .26) { tickAcc = 0; A.synth.tick(.14, 3600 + rnd() * 800); E.kick(.06); } },
    up: () => { dragging = false; },
  });
  // 对准判定：星点与目标点在屏幕上的距离
  await new Promise(res => {
    const t0 = performance.now();
    const ck = () => {
      const a = E.project(star.pos), b = E.project(tgt.pos);
      const dist = Math.hypot(a.x - b.x, a.y - b.y), Wd = ui.stage.clientWidth;
      // 对准：松手时离目标够近；或拖着慢慢经过目标；转了两圈多也算（再由灵粒把它推正）
      const near = (!dragging && dist < Wd * .085) || (dragging && dist < Wd * .05 && Math.abs(vel) < 2.5);
      const spun = !dragging && turned > Math.PI * 4.5;
      if (near || spun || ui.run !== id || ui.rm || (ui.auto && performance.now() - t0 > 5000) || performance.now() - t0 > 20000) { E.onFrame.delete(ck); res(); }
      else if (!dragging && dist < Wd * .16 && Math.abs(vel) < 1.2) vel *= Math.exp(-.12); // 靠近时像有磁力，慢慢停在星位上
      if (performance.now() - t0 > 14000 && !dragging && Math.abs(vel) < .3) vel = .8; // 灵粒推一把
    };
    E.onFrame.add(ck);
  });
  off(); grind.stop(); E.hint(null); ui.guard(id);
  vel = 0; dragging = true; // 停住，由下面把内环轻轻推到正对星位
  { let best = ang, bd = 1e9; const q = E.project(tgt.pos);
    for (let i = -48; i <= 48; i++) { const a = ang + i / 48 * Math.PI; spin.rotation.y = a; spin.updateMatrixWorld(true); const p = E.project(onRing(aStar - Math.PI / 2 + Math.PI)); const d = Math.hypot(p.x - q.x, p.y - q.y) + Math.abs(i) * .4; if (d < bd) { bd = d; best = a; } }
    spin.rotation.y = ang; const a0 = ang; await E.tween(ui.rm ? .05 : .7, k => { ang = a0 + (best - a0) * k; }); }
  A.play('chime2', { vol: .9, wet: .6 }); A.synth.hum(.12, 131);
  E.burst(3, 'spark', tgt.pos, { rate: 12, dur: .3, speed: .4 });
  E.light(0, cfg.at[0], cfg.at[1] - .1, .25, 0, '#9fc0ff'); await E.tween(1.4, k => E.lightI(0, Math.sin(k * Math.PI) * .9));
  // 星光从浑天仪升起
  E.stag = .5;
  await E.tween(1.6, k => E.go(g.position.clone().add(V3(0, .2 + k * .6, .1)), { k: 8, c: 3.4 }), e => e);
  E.onFrame.delete(upd); await E.tween(.6, k => { star.i = 1.2 * (1 - k); tgt.i = .8 * (1 - k); }); star.remove(); tgt.remove();
  E.lookLock = false;
  return { g };
}

// ═════════ 锦囊：拉开穗子 ═════════
export async function pouch(E, ui, cfg) {
  const id = ui.run;
  E.lookLock = true;
  const m = await model(cfg.model); ui.guard(id);
  E.rig({ key: '#fff2dc', keyI: 2.6, keyPos: [-1, 1.6, 2.6], rim: cfg.rim || '#ffc890', rimI: 2, hemi: '#fff0dc', hemiI: 1.3, env: 1.2, exp: 1.12 });
  const P = E.air(.5, .46, 1.15);
  const S = .5; m.scale.setScalar(S);
  const pivot = new THREE.Group(); pivot.add(m); m.position.y = -m.userData.size.y * S * .5 * 0; pivot.position.copy(P); E.props.add(pivot);
  E.key.target.position.copy(P);
  E.warm.position.copy(P).add(V3(.2, .3, .4)); E.warm.intensity = 0;
  if (window.__LP) E.lightLook(window.__LP, P); // 光环境方案试验
  const U = dissolvable(m, cfg.edge || '#ffd27a'); U.uDis.value = 0;
  E.bodyA = .6; E.glowK = 1.3; E.stag = .6;
  E.place(E.air(.2, 1.1, 1.1));
  E.go(P.clone().add(V3(0, .1, .1)), { k: 5, c: 2.6 });
  await E.wait(.9); ui.guard(id);
  // 灵粒绕三圈，锦囊在中间凝出来
  E.burst(5, 'mote', P, { rate: 10, dur: 1, spread: .1 });
  A.synth.glint(.1, 1046);
  // 活的锦囊：像挂在一根看不见的线上——左右转、轻轻摆、上下浮、一呼一吸地亮，身边一直有光点飘
  let alive = 1, pullK = 0;
  const spinF = (dt, t) => {
    pivot.rotation.y = Math.sin(t * .7) * .6 + Math.sin(t * .31) * .2;
    pivot.rotation.z = Math.sin(t * 1.15) * .11 * alive;
    pivot.position.y = P.y + Math.sin(t * 1.3) * .014 * alive - pullK * .03;
    const br = 1 + Math.sin(t * 2.1) * .018 * alive; pivot.scale.set(br, br * (1 + pullK * .08), br);
    if (E.warm.intensity > .2) E.warm.intensity = 1.2 + Math.sin(t * 2.4) * .35 * alive;
  };
  E.emit(1, 'mote', P, { rate: 2.2, spread: .09 });
  E.onFrame.add(spinF);
  E.tween(2, k => E.warm.intensity = k * 1.2);
  await Promise.all([
    E.tween(2.2, k => U.uDis.value = k * 1.2, e => e),
    E.tween(2.2, k => { const a = k * Math.PI * 6; E.go(P.clone().add(V3(Math.cos(a) * .2, (k - .5) * .2, Math.sin(a) * .15)), { k: 14, c: 5, wander: .004 }); }, e => e),
  ]); ui.guard(id);
  // 穗子在下方：往下拉
  const tassel = P.clone().add(V3(0, -m.userData.size.y * S * .55, .05));
  E.go(tassel.clone().add(V3(.05, -.03, .05)), { k: 9, c: 4 });
  E.hint(tassel, cfg.label || '往下拉穗子');
  let pull = 0;
  await new Promise(res => {
    let y0 = null;
    const off = drag(ui.stage, {
      down: e => { y0 = e.clientY; E.hint(null); },
      move: e => { if (y0 == null) return; pull = clamp((e.clientY - y0) / (ui.stage.clientHeight * .14), 0, 1.2); pullK = pull; alive = 1 - pull * .7; pivot.rotation.x = pull * .25; if (pull >= 1) { off(); res(); } },
      up: () => { if (pull < 1) { const p0 = pull; E.tween(.3, k => { pull = p0 * (1 - k); pullK = pull; alive = 1 - pull * .7; pivot.rotation.x = pull * .25; }); } else { off(); res(); } y0 = null; },
    });
    if (ui.rm || ui.auto) setTimeout(() => { off(); res(); }, ui.rm ? 100 : 2500);
    setTimeout(() => { off(); res(); }, 16000);
  });
  E.hint(null);
  ui.guard(id);
  E.onFrame.delete(spinF); E.emit(1, null, P);
  A.play('cloth', { vol: .8 }); A.synth.knot();
  // 线一松：锦囊弹一下、转一圈往上飘
  const r0 = pivot.rotation.y, y0p = pivot.position.y;
  await E.tween(.55, k => { pivot.rotation.y = r0 + k * Math.PI * 2; pivot.rotation.x *= .85; pivot.rotation.z *= .85; pivot.position.y = y0p + Math.sin(k * Math.PI * .5) * .05; const sc = 1 + Math.sin(k * Math.PI) * .1; pivot.scale.set(sc, sc, sc); }, e => 1 - Math.pow(1 - e, 3)); ui.guard(id);
  E.kick(.8); E.shake(.004);
  // 锦囊松开：化成光，纸条展开
  E.burst(3, 'spark', P, { rate: 14, dur: .25, speed: .35 });
  E.burst(4, 'mote', P, { rate: 12, dur: .8, spread: .12 });
  await E.tween(1, k => { U.uDis.value = 1.2 * (1 - k); pivot.scale.setScalar(1 + k * .15); E.warm.intensity = 1.2 * (1 - k); }, e => e);
  E.props.remove(pivot);
  E.go(E.air(.5, .3, 1.2), { k: 4, c: 3 });
  E.tween(1.2, k => E.bodyA = .6 * (1 - k * .6));
  E.lookLock = false;
}

// ═════════ 添灯：灵粒化灯，送进场景里的那盏灯 ═════════
export async function lamp(E, ui, cfg) {
  const id = ui.run;
  const pts = await modelPoints(cfg.model, 10000); ui.guard(id);
  const target = E.at(cfg.light[0], cfg.light[1], .004);
  const sprites = [];
  E.bodyA = .6; E.glowK = 1.3;
  E.place(E.air(.5, 1.12, 1.15));
  const here = E.air(.5, .6, .9);
  E.go(here, { k: 5, c: 2.6 });
  await E.wait(1.6); ui.guard(id);
  const pose = { pos: here.clone(), quat: new THREE.Quaternion(), scale: .26 };
  let spin = 0, bobA = 1;
  const live = (P, N) => { spin += .004; pose.quat.setFromEuler(new THREE.Euler(.12, spin, Math.sin(E.clock * .9) * .05)); return pts.write({ ...pose, pos: pose.pos.clone().add(V3(0, Math.sin(E.clock * 1.3) * .008 * bobA, 0)) }, P, N); };
  live.live = true;
  E.stag = .8; E.shape(live);
  A.synth.whoosh(1, .14);
  const top = () => pose.pos.clone().add(V3(0, pts.size.y * pose.scale * .5 + .004 * pose.scale / .2, 0)).add(V3(0, Math.sin(E.clock * 1.3) * .008 * bobA, 0));
  const flame = E.sprite(0); sprites.push(flame);
  const glow = E.sprite(1, cfg.color || '#ffc070'); sprites.push(glow);
  const fol = () => { const t = top(); flame.pos = t.clone().add(V3(0, .022 * pose.scale / .2, 0)); flame.size(.022 * pose.scale / .2, .05 * pose.scale / .2); glow.pos = t; glow.size(.3 * pose.scale / .2, .3 * pose.scale / .2); };
  E.onFrame.add(fol);
  await E.formTo(1, 1.6); ui.guard(id);
  A.synth.ignite();
  await E.tween(.6, k => { flame.i = k * .7; glow.i = k * .25; }); ui.guard(id);
  E.focus = pose.pos;
  E.hint(here, cfg.label || '送灯');
  await ui.tapOrWait(ui.rm ? 10 : 12000); ui.guard(id);
  E.hint(null);
  A.synth.whoosh(.7, .14);
  await E.tween(.5, k => { flame.i = lerp(.7, 1.3, k); glow.i = lerp(.25, .5, k); }); ui.guard(id);
  const a = pose.pos.clone(), c = V3((a.x + target.x) / 2 - .05, Math.max(a.y, target.y) + .25, (a.z + target.z) / 2 + .1);
  E.go(target, { k: 4, c: 3 }); E.focus = null;
  const s0 = pose.scale;
  await E.tween(2.6, k => {
    pose.pos.copy(bez(a, c, target, k)); pose.scale = lerp(s0, .045, k); bobA = 1 - k;
    E.emit(4, 'mote', top(), { rate: .9, spread: .01 * pose.scale / .2 });
    E.go(pose.pos, { k: 14, c: 5, wander: .005, maxV: 5 });
  }); ui.guard(id);
  E.emit(4, null, V3());
  A.play('chime', { vol: .7, wet: .6 });
  E.stag = .3;
  await E.tween(.7, k => { pose.scale = lerp(.045, .004, k); flame.i = 1.3 * (1 - k); glow.i = .5 * (1 - k); });
  E.onFrame.delete(fol);
  E.go(target, { k: 20, c: 6, wander: 0 });
  E.formTo(0, .5);
  await E.tween(.7, k => E.bodyA = .6 * (1 - k)); E.shape(null);
  const f2 = E.sprite(0); f2.pos = target.clone().add(V3(0, .004, 0)); f2.size(.011, .024); sprites.push(f2);
  const g2 = E.sprite(1, cfg.color || '#ffbf70'); g2.pos = target; g2.size(.16, .16); sprites.push(g2);
  const [lu, lv] = cfg.light;
  E.light(0, lu, lv, .07, 0, cfg.color || '#ffb870'); E.light(1, lu - .03, lv - .05, .16, 0, '#ffcf90');
  await E.tween(1.1, k => { const w = Math.sin(k * Math.PI * 5) * (1 - k); f2.i = .6 + w * .8 + k * .3; f2.size(.011 * (1 + w * .4), .024 * (1 + w * .6)); g2.i = .1 + Math.abs(w) * .3; }, e => e);
  await E.tween(1.4, k => { f2.i = .9 + k * .3; g2.i = .1 + k * .32; E.lightI(0, k * .55); E.lightI(1, k * .22); });
  const flick = (dt, t) => { const fl = Math.sin(t * 7.3) * .06 + Math.sin(t * 13.1) * .04; f2.i = 1.2 + fl; g2.i = .42 + fl; };
  E.onFrame.add(flick);
  return { stop() { E.onFrame.delete(flick); sprites.forEach(s => s.remove()); E.lightI(0, 0); E.lightI(1, 0); flame.remove(); glow.remove(); } };
}

// ═════════ 中堂门名：光写成的字 + 一团雾晕，颜色跟门外的时辰走，一直轻轻浮动 ═════════
// list: [{ key, name, when, at:[u,v], w (图上宽度), yaw (度，墙面朝向), glow:[核心色, 光色, 雾色], stars }]
function mistTex(c1, c2, seed, stars) {
  const W = 640, H = 360, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  let r = seed * 9301 + 49297; const R = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const blob = (x, y, rad, col, al) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col + al); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  g.globalCompositeOperation = 'lighter';
  // 雾团：很淡的软圆铺底（只是一层底光，主要靠下面的烟丝）
  for (let i = 0; i < 30; i++) { const a = R() * 7, d = Math.pow(R(), .6); blob(W / 2 + Math.cos(a) * d * W * .28, H / 2 + Math.sin(a) * d * H * .26, 50 + R() * 70, c2, '1a'); }
  // 烟丝：一缕缕弯曲的光烟，从字的两侧绕到字下、尾巴往上卷
  const path = (pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); } const l = pts[pts.length - 1]; g.lineTo(l[0], l[1]); };
  const wisp = (pts, bright) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    [[26, '0c'], [12, '1e'], [5, '40']].forEach(([lw, al]) => { g.strokeStyle = c2 + al; g.lineWidth = lw; path(pts); g.stroke(); });
    g.shadowColor = c2; g.shadowBlur = 10; g.strokeStyle = c1 + (bright ? 'ee' : '88'); g.lineWidth = bright ? 2 : 1.2; path(pts); g.stroke(); g.shadowBlur = 0;
    // 沿线撒烟点
    for (let k = 0; k < 40; k++) { const i = R() * (pts.length - 1) | 0, t = R(), x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; blob(x + (R() - .5) * 26, y + (R() - .5) * 20, 10 + R() * 22, c2, '22'); }
  };
  const side = R() > .5 ? 1 : -1;
  // 字下一条长的，两头往上卷
  wisp([[W * .14, H * .5], [W * .2, H * .72], [W * .38, H * .78], [W * .55, H * .7], [W * .7, H * .76], [W * .84, H * .66], [W * .86, H * .5], [W * .8, H * .44]], true);
  // 左上、右侧各一缕短的
  wisp([[W * .2, H * .28], [W * .3, H * .18], [W * .42, H * .24], [W * .36, H * .32]], false);
  wisp([[W * .78, H * .3], [W * .88, H * .36], [W * .9, H * .58], [W * .8, H * .62]], false);
  for (let i = 0; i < 3; i++) { const y0 = H * (.3 + R() * .4), x0 = W * (.12 + R() * .1); wisp([[x0, y0], [x0 + W * .15, y0 + H * (R() - .5) * .3], [x0 + W * .3, y0 + H * (R() - .5) * .3], [x0 + W * (.45 + R() * .2), y0 + H * (R() - .5) * .2]], false); }
  // 光点
  for (let i = 0; i < (stars ? 70 : 28); i++) { const x = W * (.1 + R() * .8), y = H * (.12 + R() * .76), rr = .6 + R() * (stars ? 1.9 : 1.3); g.fillStyle = '#ffffff' + (R() > .5 ? 'dd' : '77'); g.shadowColor = c2; g.shadowBlur = 6; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
  g.shadowBlur = 0;
  // 四边淡出
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(W / 2, H / 2, H * .1, W / 2, H / 2, W * .5); m.addColorStop(0, '#000'); m.addColorStop(.6, '#000d'); m.addColorStop(1, '#0000');
  g.save(); g.scale(1, H / W); g.fillStyle = m; g.fillRect(0, 0, W, W); g.restore();
  return cv;
}
function wordTex(name, core, glow) {
  const W = 640, H = 360, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const fs = name.length > 2 ? 160 : 190; g.font = `${fs}px WXLongCang, WXWenKai, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const t = name, y = H / 2 + 4;
  // 外光 → 内光 → 白芯：光晕只画影子（字本身画在画布外，用阴影偏移拉回来），不会叠成一团白
  const off = W * 2;
  [[90, 1], [50, 1], [24, 1], [10, 1], [4, 1]].forEach(([b, a]) => { g.save(); g.shadowColor = glow; g.shadowBlur = b; g.shadowOffsetX = off; g.globalAlpha = a; g.fillStyle = '#000'; g.fillText(t, W / 2 - off, y); g.restore(); });
  g.shadowBlur = 3; g.shadowColor = glow; g.fillStyle = core; g.strokeStyle = core; g.lineWidth = fs * .03; g.lineJoin = 'round'; g.strokeText(t, W / 2, y); g.fillText(t, W / 2, y);
  return cv;
}
export async function plaques(E, list) {
  try { await Promise.race([document.fonts.load('80px WXLongCang', list.map(x => x.name).join('')), sleep(2500)]); } catch (e) { }
  // 用 DOM 画（和 2D 预览一模一样的叠加效果），每帧按 3D 墙面的三个角投影到屏幕上，跟着视差和墙的角度走
  const host = document.createElement('div'); host.className = 'hallNames';
  const gl = document.getElementById('gl'); gl.after(host);
  const BW = 320, BH = 180;
  const items = list.map((it, i) => {
    const [core, glow, fog] = it.glow || ['#fff6dc', '#ffc860', '#ffb040'];
    const [u, v] = it.at, p = E.at(u, v, .015), pl = E.at(u - it.w / 2, v), pr = E.at(u + it.w / 2, v);
    const yaw = (it.yaw || 0) * Math.PI / 180, W = pl.distanceTo(pr) / Math.max(.6, Math.cos(yaw)), H = W * BH / BW;
    const el = document.createElement('div'); el.className = 'hn';
    const c1 = mistTex(glow, fog, i * 7 + 1, it.stars), c2 = mistTex(core, fog, i * 7 + 4, it.stars), c3 = wordTex(it.name, core, glow);
    c1.className = 'm1'; c2.className = 'm2'; c3.className = 'w';
    el.append(c1, c2, c3); host.appendChild(el);
    const ax = V3(Math.cos(yaw), 0, -Math.sin(yaw)), up = V3(0, 1, 0);
    return { ...it, el, c1, c2, c3, base: p.clone(), ax, up, W, H, k: 0, ph: i * 1.7 };
  });
  let sel = null, alive = true, t0 = 0;
  const C = V3(), P = V3();
  const fr = (dt, t) => {
    t0 = Math.min(1, t0 + dt * .7);
    items.forEach(x => {
      const on = sel === x.key, dim = sel && !on;
      x.k += ((on ? 1 : 0) - x.k) * Math.min(1, dt * 5);
      const tt = t + x.ph;
      C.copy(x.base).addScaledVector(x.ax, Math.sin(tt * .5) * x.W * .012).addScaledVector(x.up, Math.sin(tt * .8) * x.W * .03);
      const s = 1 + x.k * .06;
      const q00 = E.project(P.copy(C).addScaledVector(x.ax, -x.W / 2 * s).addScaledVector(x.up, x.H / 2 * s));
      const q10 = E.project(P.copy(C).addScaledVector(x.ax, x.W / 2 * s).addScaledVector(x.up, x.H / 2 * s));
      const q01 = E.project(P.copy(C).addScaledVector(x.ax, -x.W / 2 * s).addScaledVector(x.up, -x.H / 2 * s));
      x.el.style.transform = `matrix(${(q10.x - q00.x) / BW},${(q10.y - q00.y) / BW},${(q01.x - q00.x) / BH},${(q01.y - q00.y) / BH},${q00.x},${q00.y})`;
      x.el.style.opacity = t0 * (dim ? .55 : 1);
      x.c1.style.opacity = .95 * (.8 + .2 * Math.sin(tt * .7) + x.k * .3);
      x.c2.style.opacity = .45 * (.8 + .2 * Math.sin(tt * 1.1 + 2) + x.k * .3);
      x.c1.style.transform = `translate(${Math.sin(tt * .3) * 6}px,0) rotate(${Math.sin(tt * .23) * 4}deg)`;
      x.c2.style.transform = `scaleX(-1) translate(${Math.sin(tt * .5) * 8}px,0) rotate(${Math.sin(tt * .34 + 1) * 5}deg)`;
      x.c3.style.opacity = .9 + .1 * Math.sin(tt * 1.6);
    });
  };
  E.onFrame.add(fr);
  return {
    items,
    select(k) { sel = k; },
    remove() { if (!alive) return; alive = false; E.onFrame.delete(fr); host.classList.add('out'); setTimeout(() => host.remove(), 600); },
  };
}
