// GLB 载入：模型以 base64 存在 m/名字.js 里（发布平台不直接托管 .glb）；解析一次，之后克隆
import * as THREE from 'three';
import { GLTFLoader } from '../lib/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from '../lib/jsm/loaders/DRACOLoader.js';
const draco = new DRACOLoader(); draco.setDecoderPath('./lib/draco/');
const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
// 2.0：载入失败或 30 秒没回应就报错（而不是一直等），并允许下次重试
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); const t = setTimeout(() => { s.remove(); rej(new Error('模型载入超时 ' + src)); }, 30000); s.src = src + '?v=2.0.0'; s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); s.remove(); rej(new Error('模型没载到 ' + src)); }; document.head.appendChild(s); });
const cache = {};
export function loadGLB(name) {
  if (!cache[name]) cache[name] = (async () => {
    if (!(window.GLB && window.GLB[name])) await script('m/' + name + '.js');
    const g = await new Promise((res, rej) => loader.parse(b64(window.GLB[name]), './', res, rej));
    delete window.GLB[name];
    g.scene.updateMatrixWorld(true);
    return g;
  })();
  cache[name].catch(() => { delete cache[name]; });
  return cache[name];
}
export const preload = names => names.forEach(n => loadGLB(n).catch(e => console.warn(n, e)));
// 克隆一份：居中、最长边缩到 1，返回外层 Group（userData.size 为缩放后的尺寸）
export async function model(name, { center = true } = {}) {
  const g = await loadGLB(name);
  const o = g.scene.clone(true);
  const box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = 1 / Math.max(sz.x, sz.y, sz.z);
  if (center) o.position.sub(c).multiplyScalar(s); o.scale.setScalar(s);
  o.traverse(m => { if (m.isMesh) { if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); m.castShadow = true; m.receiveShadow = true; m.material = m.material.clone(); } });
  const w = new THREE.Group(); w.add(o); w.userData.size = sz.multiplyScalar(s); w.userData.inner = o;
  return w;
}
