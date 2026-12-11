// 灵粒可以化成的形状：程序化的手（带关节，可握拳、敲门）、火柴、从 3D 模型表面取点的灯
import * as THREE from 'three';
import { loadGLB } from './glb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = Math.random;

// ── 胶囊体表面取点（沿 y 轴，半径 r0→r1，两端半球）。存成参数，运行时按关节位置还原 ──
function capsulePoints(L, r0, r1, n, c0 = 1, c1 = 1) {
  const aBody = Math.PI * (r0 + r1) * L, aC0 = 2 * Math.PI * r0 * r0 * c0, aC1 = 2 * Math.PI * r1 * r1 * c1, tot = aBody + aC0 + aC1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = rnd() * tot, phi = rnd() * Math.PI * 2;
    if (k < aBody) out.push({ kind: 0, t: rnd(), phi });
    else { // 半球：均匀取方向
      const h = rnd(), cap = k < aBody + aC0 ? 1 : 2; // h = 沿轴向的余弦
      out.push({ kind: cap, h, phi });
    }
  }
  return out;
}
// 把胶囊参数点还原到世界：A→B 两端，半径 r0,r1
function capsuleEval(pt, A, B, r0, r1, e1, e2, ax, outP, outN) {
  if (pt.kind === 0) {
    const r = r0 + (r1 - r0) * pt.t, c = Math.cos(pt.phi), s = Math.sin(pt.phi);
    outN.set(0, 0, 0).addScaledVector(e1, c).addScaledVector(e2, s);
    outP.copy(A).lerp(B, pt.t).addScaledVector(outN, r);
  } else {
    const h = pt.h, q = Math.sqrt(1 - h * h), c = Math.cos(pt.phi) * q, s = Math.sin(pt.phi) * q;
    const sgn = pt.kind === 1 ? -1 : 1, r = pt.kind === 1 ? r0 : r1, C = pt.kind === 1 ? A : B;
    outN.set(0, 0, 0).addScaledVector(e1, c).addScaledVector(e2, s).addScaledVector(ax, sgn * h);
    outP.copy(C).addScaledVector(outN, r);
  }
}
const _ax = V(), _e1 = V(), _e2 = V(), _ref = V();
function frameFrom(A, B, hint) {
  _ax.subVectors(B, A).normalize();
  _ref.copy(hint); if (Math.abs(_ax.dot(_ref)) > .95) _ref.set(1, 0, 0);
  _e1.crossVectors(_ax, _ref).normalize(); _e2.crossVectors(_ax, _e1).normalize();
}

function fk(i, c, sp, out) {
  const f = FINGERS[i];
  c = Math.min(1, c * [.9, 1, 1.05, 1.12][i]); // 食指松一点、小指紧一点，像真手
  const curlA = [[.12 + 1.45 * c, .1 + 1.7 * c, .05 + 1.05 * c], [.1 + 1.5 * c, .1 + 1.75 * c, .05 + 1.1 * c], [.1 + 1.52 * c, .12 + 1.75 * c, .06 + 1.1 * c], [.12 + 1.5 * c, .14 + 1.7 * c, .08 + 1.05 * c]][i];
  const splay = [.16, .04, -.08, -.22][i];
  const dir = V(0, 1, 0).applyAxisAngle(V(0, 0, 1), splay * sp), side = V(1, 0, 0).applyAxisAngle(V(0, 0, 1), splay * sp);
  out[0].set(f.x * (1 - .12 * c), f.y - .04 * c, .02);
  const d = dir.clone();
  for (let j = 0; j < 3; j++) { d.applyAxisAngle(side, -curlA[j]); out[j + 1].copy(out[j]).addScaledVector(d, f.L[j]); }
  return out;
}
// ── 手：右手，局部坐标 手掌宽≈1，手指朝 +y，手背朝 +z，拇指在 -x ──
const FINGERS = [ // 掌指关节位置 x,y ; 三节长度 ; 半径
  { x: -.36, y: 1.0, L: [.50, .30, .24], r: .105 },
  { x: -.12, y: 1.05, L: [.55, .34, .26], r: .108 },
  { x: .12, y: 1.02, L: [.51, .32, .25], r: .102 },
  { x: .35, y: .93, L: [.40, .25, .21], r: .09 },
];
export function makeHand(n) {
  // 各部件的面积权重
  const parts = [];
  parts.push({ type: 'palm', w: 3.2 });
  parts.push({ type: 'arm', w: 1.0 });
  parts.push({ type: 'thenar', w: .7 }); // 大鱼际：拇指根那块肉
  FINGERS.forEach((f, i) => f.L.forEach((L, j) => parts.push({ type: 'fing', f: i, j, L, r0: f.r * (1 - j * .09), r1: f.r * (1 - (j + 1) * .09), w: L * f.r * 7 })));
  [[.42, .14, .125], [.34, .125, .115], [.28, .115, .1]].forEach(([L, r0, r1], j) => parts.push({ type: 'thumb', j, L, r0, r1, w: L * r0 * 7 }));
  const W = parts.reduce((a, p) => a + p.w, 0);
  const pts = [];
  for (const p of parts) {
    const k = Math.max(8, Math.round(n * p.w / W));
    if (p.type === 'palm') {
      for (let i = 0; i < k; i++) { // 圆角盒（超椭球）表面
        let d = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (d.lengthSq() < .01) d.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
        d.normalize();
        const e = 2.25; const f = Math.pow(Math.pow(Math.abs(d.x), e) + Math.pow(Math.abs(d.y), e) + Math.pow(Math.abs(d.z), e), 1 / e);
        const q = V(d.x / f, d.y / f, d.z / f);
        const nrm = V(Math.sign(q.x) * Math.pow(Math.abs(q.x), e - 1), Math.sign(q.y) * Math.pow(Math.abs(q.y), e - 1), Math.sign(q.z) * Math.pow(Math.abs(q.z), e - 1)).normalize();
        const yy = (q.y + 1) / 2; // 0 腕 → 1 指根
        pts.push({ part: p, local: V(q.x * .5 * (.7 + .3 * Math.sqrt(yy)), .5 + q.y * .52, q.z * (.2 - .05 * yy) - (1 - q.x * q.x) * .035), nrm, g: .3 + q.y * .25 });
      }
    } else if (p.type === 'thenar') {
      capsulePoints(.36, .15, .12, k, 1, 1).forEach(c => pts.push({ part: p, cap: c, g: .32 + rnd() * .1 }));
    } else if (p.type === 'arm') {
      capsulePoints(1, .33, .26, k, 0, 0).forEach(c => pts.push({ part: p, cap: c, g: c.t * .25 }));
    } else {
      capsulePoints(p.L, p.r0, p.r1, k, 0, p.j === 2 ? 1 : 0).forEach(c => pts.push({ part: p, cap: c, g: (p.type === 'thumb' ? .5 + p.j * .15 : .65 + p.j * .12) + (c.kind === 0 ? c.t * .12 : .12) }));
    }
  }
  // 生长顺序：从手腕到指尖（灵粒先到的那一头先成形）
  pts.forEach(p => p.g += rnd() * .12);
  pts.sort((a, b) => a.g - b.g);
  while (pts.length > n) pts.splice((rnd() * pts.length) | 0, 1);

  const P = V(), Nn = V();
  const J = FINGERS.map(() => [V(), V(), V(), V()]);
  const T = [V(), V(), V(), V()];
  const M = new THREE.Matrix4(), MR = new THREE.Matrix3();
  /**
   * pose: { curl 0..1（张开→握拳）, spread, wrist 腕屈伸(弧度), pos, quat, scale, armFade }
   * 写入 pos/nrm（Float32Array, 每点 4 个数），返回点数
   */
  function write(pose, outP, outN, off = 0) {
    const c = pose.curl, sp = pose.spread ?? (1 - c);
    // 手掌局部系 → 世界：腕关节在原点，先腕屈伸，再整体姿态
    const wrist = new THREE.Matrix4().makeRotationX(-(pose.wrist || 0));
    const sx = pose.scale * (pose.mirror ? -1 : 1);
    M.compose(pose.pos, pose.quat, V(sx, pose.scale, pose.scale)).multiply(wrist);
    const Marm = new THREE.Matrix4().compose(pose.pos, pose.quat, V(sx, pose.scale, pose.scale));
    // 手指：正向运动学（在手掌局部系中算关节点）
    FINGERS.forEach((f, i) => fk(i, c, sp, J[i]));
    // 拇指：张开与握拳两组关节点之间插值
    const TO = [V(-.38, .22, -.06), V(-.72, .52, -.12), V(-.9, .8, -.16), V(-1.02, 1.04, -.18)];
    const TF = [V(-.38, .22, -.1), V(-.52, .45, -.38), V(-.28, .6, -.56), V(-.02, .64, -.58)];
    for (let k = 0; k < 4; k++) T[k].copy(TO[k]).lerp(TF[k], c);
    const ARM = [V(0, -1.0, .03), V(0, -.04, 0)], TH = [V(-.3, .1, -.07), V(-.4, .44, -.1)];
    const hintZ = V(0, 0, 1);
    let i = off;
    for (const p of pts) {
      const part = p.part;
      if (part.type === 'palm') {
        P.copy(p.local); Nn.copy(p.nrm);
      } else if (part.type === 'thenar') {
        frameFrom(TH[0], TH[1], hintZ); capsuleEval(p.cap, TH[0], TH[1], .15, .12, _e1, _e2, _ax, P, Nn);
      } else if (part.type === 'arm') {
        frameFrom(ARM[0], ARM[1], hintZ);
        capsuleEval(p.cap, ARM[0], ARM[1], .33, .26, _e1, _e2, _ax, P, Nn); P.z *= .74; // 手腕是扁的
      } else if (part.type === 'fing') {
        const A = J[part.f][part.j], B = J[part.f][part.j + 1];
        frameFrom(A, B, hintZ); capsuleEval(p.cap, A, B, part.r0, part.r1, _e1, _e2, _ax, P, Nn);
      } else {
        const A = T[part.j], B = T[part.j + 1];
        frameFrom(A, B, hintZ); capsuleEval(p.cap, A, B, part.r0, part.r1, _e1, _e2, _ax, P, Nn);
      }
      const isArm = part.type === 'arm';
      const m = isArm ? Marm : M;
      P.applyMatrix4(m); MR.setFromMatrix4(m); Nn.applyMatrix3(MR).normalize();
      // 前臂越往后越淡
      let w = part.type === 'palm' || part.type === 'thenar' ? .62 : part.type === 'fing' ? 1 + part.j * .15 : 1;
      if (isArm) { const yy = p.cap.kind === 0 ? p.cap.t : p.cap.kind === 1 ? 0 : 1; w = Math.pow(yy, 1.6) * (pose.armFade ?? 1); }
      outP[i * 4] = P.x; outP[i * 4 + 1] = P.y; outP[i * 4 + 2] = P.z; outP[i * 4 + 3] = Math.max(w, .001);
      outN[i * 4] = Nn.x; outN[i * 4 + 1] = Nn.y; outN[i * 4 + 2] = Nn.z; outN[i * 4 + 3] = 1;
      i++;
    }
    return i;
  }
  // 敲门时的接触点（中间指节背面，手掌局部系）
  function knuckle(pose) {
    const c = pose.curl;
    const wrist = new THREE.Matrix4().makeRotationX(-(pose.wrist || 0));
    const m = new THREE.Matrix4().compose(pose.pos, pose.quat, V(pose.scale, pose.scale, pose.scale)).multiply(wrist);
    // 拳面：食指、中指最靠前的指节（沿"原来指尖方向、略偏掌心"量最远的那个点）
    const d = V(0, .75, -.66).normalize();
    let best = null, bd = -1e9;
    for (const i of [0, 1]) { const j = fk(i, c, pose.spread ?? (1 - c), [V(), V(), V(), V()]); for (const q of j) { const v = q.dot(d); if (v > bd) { bd = v; best = q.clone(); } } }
    best.addScaledVector(d, .1);
    return best.applyMatrix4(m);
  }
  return { count: pts.length, write, knuckle };
}

// ── 火柴：细木杆 + 火柴头（局部 x 轴，头在 +x）──
export function makeMatch(n) {
  const pts = [];
  const nh = Math.round(n * .32);
  for (let i = 0; i < n; i++) {
    if (i < nh) { // 头：椭球
      const d = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      pts.push({ p: V(1 + d.x * .075, d.y * .05, d.z * .05), n: d.clone(), head: 1, g: .8 + rnd() * .2 });
    } else { // 杆：方截面
      const t = rnd(), f = (rnd() * 4) | 0, u = rnd() * 2 - 1, h = .022;
      const p = V(t, 0, 0), nn = V();
      if (f === 0) { p.y = h; p.z = u * h; nn.set(0, 1, 0); } else if (f === 1) { p.y = -h; p.z = u * h; nn.set(0, -1, 0); } else if (f === 2) { p.z = h; p.y = u * h; nn.set(0, 0, 1); } else { p.z = -h; p.y = u * h; nn.set(0, 0, -1); }
      pts.push({ p, n: nn, head: 0, g: t * .8 });
    }
  }
  pts.sort((a, b) => a.g - b.g);
  const P = V(), Nn = V(), M = new THREE.Matrix4(), MR = new THREE.Matrix3();
  function write(pose, outP, outN, off = 0) {
    M.compose(pose.pos, pose.quat, V(pose.scale, pose.scale, pose.scale)); MR.setFromMatrix4(M);
    pts.forEach((q, k) => {
      const i = off + k;
      P.copy(q.p).applyMatrix4(M); Nn.copy(q.n).applyMatrix3(MR).normalize();
      outP.set([P.x, P.y, P.z, q.head ? 1.4 : 1], i * 4); outN.set([Nn.x, Nn.y, Nn.z, q.head ? 2 : 1], i * 4);
    });
    return pts.length;
  }
  const head = pose => V(1.02, 0, 0).applyMatrix4(new THREE.Matrix4().compose(pose.pos, pose.quat, V(pose.scale, pose.scale, pose.scale)));
  return { count: n, write, head };
}

// ── 从 GLB 模型表面按面积取点（带法线、贴图颜色）──
async function sampleGLB(name, n) {
  const g = await loadGLB(name);
  const tris = []; let total = 0;
  const box = new THREE.Box3().setFromObject(g.scene);
  g.scene.traverse(m => {
    if (!m.isMesh) return;
    const geo = m.geometry, pos = geo.attributes.position, uv = geo.attributes.uv, idx = geo.index;
    let px = null;
    const img = m.material && m.material.map && m.material.map.image;
    if (img) { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 256, 256); px = x.getImageData(0, 0, 256, 256).data; }
    const cnt = idx ? idx.count / 3 : pos.count / 3;
    const a = V(), b = V(), c = V();
    for (let t = 0; t < cnt; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      const ar = V().subVectors(b, a).cross(V().subVectors(c, a)).length() / 2;
      total += ar; tris.push({ a: a.clone(), b: b.clone(), c: c.clone(), cum: total, uv, i0, i1, i2, px });
    }
  });
  const ctr = box.getCenter(V()), sz = box.getSize(V()), s = 1 / Math.max(sz.x, sz.y, sz.z);
  const out = [];
  for (let k = 0; k < n; k++) {
    const r = rnd() * total; let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid].cum < r) lo = mid + 1; else hi = mid; }
    const T = tris[lo]; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const p = V().addScaledVector(T.a, 1 - u - v).addScaledVector(T.b, u).addScaledVector(T.c, v);
    const nn = V().subVectors(T.b, T.a).cross(V().subVectors(T.c, T.a)).normalize();
    let lum = 1;
    if (T.px && T.uv) {
      const tu = T.uv.getX(T.i0) * (1 - u - v) + T.uv.getX(T.i1) * u + T.uv.getX(T.i2) * v;
      const tv = T.uv.getY(T.i0) * (1 - u - v) + T.uv.getY(T.i1) * u + T.uv.getY(T.i2) * v;
      const x = Math.min(255, Math.max(0, (tu % 1 + 1) % 1 * 255 | 0)), y = Math.min(255, Math.max(0, (tv % 1 + 1) % 1 * 255 | 0));
      const o = (y * 256 + x) * 4; lum = (T.px[o] * .3 + T.px[o + 1] * .59 + T.px[o + 2] * .11) / 255;
    }
    p.sub(ctr).multiplyScalar(s);
    out.push({ p, n: nn, lum, g: (p.y + .5) * .9 + rnd() * .1 });
  }
  return { out, sz, s };
}
export async function modelPoints(name, n) {
  const { out, sz, s } = await sampleGLB(name, n);
  out.sort((a, b) => a.g - b.g); // 从底往上长
  const P = V(), Nn = V(), M = new THREE.Matrix4(), MR = new THREE.Matrix3();
  function write(pose, outP, outN, off = 0) {
    M.compose(pose.pos, pose.quat, V(pose.scale, pose.scale, pose.scale)); MR.setFromMatrix4(M);
    out.forEach((q, k) => {
      const i = off + k;
      P.copy(q.p).applyMatrix4(M); Nn.copy(q.n).applyMatrix3(MR).normalize();
      outP.set([P.x, P.y, P.z, .5 + q.lum * .9], i * 4); outN.set([Nn.x, Nn.y, Nn.z, 1], i * 4);
    });
    return out.length;
  }
  return { count: n, write, size: sz.clone().multiplyScalar(s) };
}

// ── 真手：Hi3D 握拳模型表面取点。模型里拳头朝 -z（朝门）、前臂伸向 +z 下方（朝镜头），手背朝 +z 偏上 ──
// pose: { pos, quat, scale, wrist（绕腕部横轴，正值=拳头往门上磕）, armFade, mirror }
export async function handModel(n) {
  const { out: all } = await sampleGLB('hand', Math.round(n * 1.6));
  let z0 = 1e9, z1 = -1e9; all.forEach(q => { z0 = Math.min(z0, q.p.z); z1 = Math.max(z1, q.p.z); });
  const out = all.filter(q => (q.p.z - z0) / (z1 - z0) < .72).slice(0, n); // 只要拳头和手腕，前臂截掉
  // 腕关节：拳头和前臂之间；前臂越往后越淡
  let zmin = 1e9, zmax = -1e9; out.forEach(q => { zmin = Math.min(zmin, q.p.z); zmax = Math.max(zmax, q.p.z); });
  const fistZ = zmin + (zmax - zmin) * .45;
  const pivot = V(0, -.08, fistZ + .08);
  // 拳面：最朝门（z 最小）的一圈点的平均
  const front = out.slice().sort((a, b) => a.p.z - b.p.z).slice(0, 40);
  const kn = front.reduce((a, q) => a.add(q.p), V()).multiplyScalar(1 / front.length);
  out.forEach(q => { const t = (q.p.z - zmin) / (zmax - zmin); q.t = t; q.g = t * -.9 + 1 + rnd() * .1; q.fist = q.p.z < fistZ ? 1 : 0; });
  out.sort((a, b) => a.g - b.g); // 从手腕往拳头长
  const P = V(), Nn = V(), M = new THREE.Matrix4(), Mw = new THREE.Matrix4(), MR = new THREE.Matrix3(), MRw = new THREE.Matrix3();
  const T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), R = new THREE.Matrix4();
  function mats(pose) {
    const sx = pose.scale * (pose.mirror ? -1 : 1);
    M.compose(pose.pos, pose.quat, V(sx, pose.scale, pose.scale));
    // 腕部弯：绕 pivot 的 x 轴转
    T1.makeTranslation(-pivot.x, -pivot.y, -pivot.z); R.makeRotationX(-(pose.wrist || 0)); T2.makeTranslation(pivot.x, pivot.y, pivot.z);
    Mw.copy(M).multiply(T2).multiply(R).multiply(T1);
    MR.setFromMatrix4(M); MRw.setFromMatrix4(Mw);
  }
  function write(pose, outP, outN, off = 0) {
    mats(pose); const af = pose.armFade ?? 1;
    out.forEach((q, k) => {
      const i = off + k, bend = q.fist || q.t < .52;
      P.copy(q.p).applyMatrix4(bend ? Mw : M); Nn.copy(q.n).applyMatrix3(bend ? MRw : MR).normalize();
      let w = .45 + q.lum * .8; if (q.t > .42) w *= Math.max(.001, 1 - (q.t - .42) / .58) ** (2.5 - af);
      outP.set([P.x, P.y, P.z, w], i * 4); outN.set([Nn.x, Nn.y, Nn.z, 1], i * 4);
    });
    return out.length;
  }
  function knuckle(pose) { mats(pose); return kn.clone().applyMatrix4(Mw); }
  return { count: out.length, write, knuckle };
}
