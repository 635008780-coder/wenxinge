// 3D 道具：显形（溶解光边）、桌面平面、刚体（落地、弹跳、翻滚、摇晃）
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ── 调色：道具降饱和 + 染上场景的光色，免得像贴上去的（所有道具共用）──
export const GRADE = { uSat: { value: .74 }, uTint: { value: new THREE.Color(1, 1, 1) } };
const GRADES = { dadian: [.7, '#f4f2ff'], xiang: [.74, '#fff2dc'], mazu: [.72, '#ffe8d4'], xing: [.62, '#dde8ff'], hall: [.72, '#fff0e0'] };
export function setGrade(k) { const g = GRADES[k] || GRADES.hall; GRADE.uSat.value = g[0]; GRADE.uTint.value.set(g[1]); }
// ── 显形：噪声溶解 + 发光边缘（patch 标准材质）──
export function dissolvable(obj, color = '#ffd27a', o = {}) {
  const U = { uDis: { value: 0 }, uEdge: { value: new THREE.Color(color) }, uGlow: { value: 0 }, ...GRADE };
  obj.traverse(m => {
    if (!m.isMesh) return;
    const mat = m.material;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vLN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vLN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uDis, uGlow, uSat; uniform vec3 uEdge, uTint; varying vec3 vWP; varying vec3 vLN;
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float dn = vn(vWP*38.)*.6 + vn(vWP*90.)*.4;
if (dn > uDis*1.15) discard;
float edge = 1. - smoothstep(0., .09, uDis*1.15 - dn);`)
        .replace('#include <map_fragment>', o.twoFace ? `#include <map_fragment>
float flatF = smoothstep(-.25, -.75, normalize(vLN).y); // 筊杯平面（-Y）：本色木面；凸面：红漆
float lumC = dot(diffuseColor.rgb, vec3(.3,.59,.11));
diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.12, .82, .78), vec3(.62, .43, .26) * (.55 + lumC * 1.1), flatF);` : '#include <map_fragment>')
        .replace('#include <roughnessmap_fragment>', o.twoFace ? '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * .55, max(roughnessFactor, .82), flatF);' : '#include <roughnessmap_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uEdge*(edge*3.*step(uDis,.999) + uGlow);')
        .replace('#include <opaque_fragment>', `{ vec3 gB = outgoingLight - totalEmissiveRadiance; float gL = dot(gB, vec3(.2126,.7152,.0722)); outgoingLight = mix(vec3(gL), gB, uSat) * uTint + totalEmissiveRadiance; }
#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => o.twoFace ? 'dis2' : 'dis';
    mat.needsUpdate = true;
    // 影子也跟着溶解显形（第十一轮：原来影子用默认深度材质，模型还没显出来影子就先到了）
    const shPatch = sh => {
      sh.uniforms.uDis = U.uDis;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uDis; varying vec3 vWP;
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vn(vWP*38.)*.6 + vn(vWP*90.)*.4 > uDis*1.15) discard;`);
    };
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = shPatch; dm.customProgramCacheKey = () => 'disD';
    const ds = new THREE.MeshDistanceMaterial(); ds.onBeforeCompile = shPatch; ds.customProgramCacheKey = () => 'disS';
    m.customDepthMaterial = dm; m.customDistanceMaterial = ds;
  });
  return U;
}

// ── 用一片图上区域的浮雕深度拟合桌面平面（最小二乘）──
export function fitPlane(E, u0, v0, u1, v1, n = 7) {
  const pts = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pts.push(E.at(u0 + (u1 - u0) * i / (n - 1), v0 + (v1 - v0) * j / (n - 1)));
  const c = pts.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / pts.length);
  // 协方差最小特征向量 = 法线（幂迭代求逆）
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  pts.forEach(p => { const d = V().subVectors(p, c); xx += d.x * d.x; xy += d.x * d.y; xz += d.x * d.z; yy += d.y * d.y; yz += d.y * d.z; zz += d.z * d.z; });
  const M = new THREE.Matrix3().set(xx, xy, xz, xy, yy, yz, xz, yz, zz);
  const inv = M.clone().invert(); let nrm = V(0, 1, 0);
  for (let k = 0; k < 30; k++) nrm.applyMatrix3(inv).normalize();
  if (nrm.y < 0) nrm.negate();
  return { c, n: nrm };
}
// 平面局部坐标系：x 沿画面横向，y 为法线，z 朝镜头
export function planeFrame(pl) {
  const y = pl.n.clone(), x = V(1, 0, 0).addScaledVector(y, -y.x).normalize(), z = V().crossVectors(x, y).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return { o: pl.c.clone(), x, y, z, q };
}

// ── 主成分对齐：最长轴→x，最薄轴→y（用于把扫描模型摆正）──
export function pcaAlign(obj) {
  const pts = []; obj.updateMatrixWorld(true);
  obj.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, st = Math.max(1, p.count / 4000 | 0); for (let i = 0; i < p.count; i += st) pts.push(V().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });
  const c = pts.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / pts.length);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  pts.forEach(p => { const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; });
  // 雅可比特征分解
  const A = C.map(r => r.slice()), Vm = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 50; it++) {
    let p = 0, q = 1; for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (Math.abs(A[i][j]) > Math.abs(A[p][q])) { p = i; q = j; }
    if (Math.abs(A[p][q]) < 1e-12) break;
    const th = .5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), cs = Math.cos(th), sn = Math.sin(th);
    for (let k = 0; k < 3; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = cs * a - sn * b; A[k][q] = sn * a + cs * b; }
    for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = cs * a - sn * b; A[q][k] = sn * a + cs * b; }
    for (let k = 0; k < 3; k++) { const a = Vm[k][p], b = Vm[k][q]; Vm[k][p] = cs * a - sn * b; Vm[k][q] = sn * a + cs * b; }
  }
  const ev = [0, 1, 2].map(i => ({ l: A[i][i], v: V(Vm[0][i], Vm[1][i], Vm[2][i]) })).sort((a, b) => b.l - a.l);
  const ax = ev[0].v, ay = ev[2].v, az = V().crossVectors(ax, ay);
  const R = new THREE.Matrix4().makeBasis(ax, ay, az).invert();
  return { R, c };
}

// ── 刚体：凸体用一组表面接触点近似，对一个平面求冲量（含摩擦、滚动阻尼）──
export function contactPoints(obj, n = 90) {
  // 取模型表面的点（相对物体原点，物体局部坐标），挑外凸的那些
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), all = [];
  obj.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, st = Math.max(1, p.count / 3000 | 0); for (let i = 0; i < p.count; i += st) all.push(V().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); });
  // 均匀方向上的支撑点（凸包近似）
  const out = [], dirs = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y); dirs.push(V(Math.cos(g * i) * r, y, Math.sin(g * i) * r)); }
  dirs.forEach(d => { let best = null, bd = -1e9; for (const p of all) { const s = p.dot(d); if (s > bd) { bd = s; best = p; } } if (!out.some(q => q.distanceToSquared(best) < 1e-6)) out.push(best.clone()); });
  return out;
}

export class Body {
  constructor(obj, pts, { mass = 1, size = V(1, 1, 1), e = .32, mu = .45, roll = .6 } = {}) {
    this.o = obj; this.pts = pts; this.m = mass; this.e = e; this.mu = mu; this.roll = roll;
    this.v = V(); this.w = V(); this.asleep = false; this.still = 0;
    const [a, b, c] = [size.x, size.y, size.z];
    this.Ib = V((b * b + c * c), (a * a + c * c), (a * a + b * b)).multiplyScalar(mass / 12);
    this.hits = [];
  }
  invI(vec) { // 世界系下的 I^-1 * vec
    const q = this.o.quaternion, qi = q.clone().invert();
    const l = vec.clone().applyQuaternion(qi);
    l.set(l.x / this.Ib.x, l.y / this.Ib.y, l.z / this.Ib.z);
    return l.applyQuaternion(q);
  }
  // 平面：n·p = d ；g 世界重力
  step(dt, plane, g, onHit) {
    if (this.asleep) return;
    const o = this.o;
    this.v.addScaledVector(g, dt);
    o.position.addScaledVector(this.v, dt);
    const wl = this.w.length();
    if (wl > 1e-6) { const dq = new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt); o.quaternion.premultiply(dq).normalize(); }
    o.updateMatrixWorld();
    const n = plane.n; let maxPen = 0, touching = 0;
    const cps = [];
    for (const p of this.pts) {
      const wp = p.clone().applyMatrix4(o.matrixWorld);
      const pen = plane.d - n.dot(wp);
      if (pen > 0) { cps.push({ wp, pen }); if (pen > maxPen) maxPen = pen; }
    }
    if (cps.length) {
      touching = cps.length;
      // 合并为一个代表接触点（加权平均），避免多点同时冲量导致抖动
      for (let pass = 0; pass < 2; pass++) for (const cp of cps) {
        const r = V().subVectors(cp.wp, o.position);
        const vp = V().crossVectors(this.w, r).add(this.v);
        const vn = vp.dot(n);
        if (vn >= 0) continue;
        const rn = V().crossVectors(r, n);
        const k = 1 / this.m + n.dot(V().crossVectors(this.invI(rn), r));
        const e = Math.abs(vn) > .35 ? this.e : 0;
        const j = -(1 + e) * vn / k / cps.length * (pass ? .5 : 1);
        const J = n.clone().multiplyScalar(j);
        // 摩擦
        const vt = vp.clone().addScaledVector(n, -vn), vtl = vt.length();
        if (vtl > 1e-5) {
          const t = vt.divideScalar(vtl), rt = V().crossVectors(r, t);
          const kt = 1 / this.m + t.dot(V().crossVectors(this.invI(rt), r));
          const jt = Math.min(vtl / kt / cps.length, this.mu * Math.abs(j));
          J.addScaledVector(t, -jt);
        }
        this.v.addScaledVector(J, 1 / this.m);
        this.w.add(this.invI(V().crossVectors(r, J)));
        if (pass === 0 && -vn > .25 && onHit) this.hits.push(-vn);
      }
      o.position.addScaledVector(n, maxPen * .8);
      // 滚动阻尼
      this.w.multiplyScalar(Math.exp(-this.roll * dt * 4));
      this.v.multiplyScalar(Math.exp(-.8 * dt));
    }
    if (this.hits.length && onHit) { onHit(Math.max(...this.hits), this); this.hits.length = 0; }
    // 休眠判断
    if (touching && this.v.length() < .02 && this.w.length() < .12) { this.still += dt; if (this.still > .35) { this.asleep = true; this.v.set(0, 0, 0); this.w.set(0, 0, 0); } }
    else this.still = 0;
  }
}
// 一个世界：子步积分
export function world(plane, g = 22) {
  const bodies = [], P = { n: plane.n.clone(), d: plane.n.dot(plane.c) }, G = plane.n.clone().multiplyScalar(-g);
  return {
    bodies, plane: P,
    add(b) { bodies.push(b); return b; },
    step(dt, onHit) { const N = Math.ceil(dt / (1 / 240)); for (let i = 0; i < N; i++) bodies.forEach(b => b.step(dt / N, P, G, onHit)); },
    get asleep() { return bodies.every(b => b.asleep); },
  };
}
