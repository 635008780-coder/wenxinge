// 测字：手写汉字识别（自写的笔画匹配，模板见 hz_data.js）+ 笔迹分析（柔/刚）
// 识别只给一个结果：不让用户在候选字里挑
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const NP = 5;
let TPL = null;
async function load() {
  if (TPL) return TPL;
  const { HZ } = await import('./hz_data.js');
  TPL = HZ.split('\n').map(l => {
    const ch = l[0], s = l.slice(1), n = s.length / (NP * 2), st = [];
    for (let i = 0; i < n; i++) { const p = []; for (let k = 0; k < NP; k++) { const o = (i * NP + k) * 2; p.push([B64.indexOf(s[o]) / 63, B64.indexOf(s[o + 1]) / 63]); } st.push(p); }
    return { ch, st: norm(st) };
  });
  return TPL;
}
export const preload = () => load();
// 按整体外框归一（保持长宽比，居中到 0..1）
function norm(strokes) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  strokes.forEach(s => s.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
  const w = x1 - x0, h = y1 - y0, sc = 1 / Math.max(w, h, 1e-6), ox = (1 - w * sc) / 2, oy = (1 - h * sc) / 2;
  return strokes.map(s => s.map(([x, y]) => [(x - x0) * sc + ox, (y - y0) * sc + oy]));
}
function resample(pts, n) {
  if (pts.length < 2) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const T = L[L.length - 1] || 1, out = []; let i = 0;
  for (let k = 0; k < n; k++) {
    const t = T * k / (n - 1); while (i < L.length - 2 && L[i + 1] < t) i++;
    const u = (t - L[i]) / ((L[i + 1] - L[i]) || 1), a = pts[i], b = pts[i + 1];
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return out;
}
// 两笔之间的距离：逐点平均；写反方向也算，但加一点罚分
function sd(a, b) {
  let f = 0, r = 0; for (let k = 0; k < NP; k++) { f += Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]); r += Math.hypot(a[k][0] - b[NP - 1 - k][0], a[k][1] - b[NP - 1 - k][1]); }
  return Math.min(f, r + .25) / NP;
}
const slen = s => { let L = 0; for (let k = 1; k < NP; k++) L += Math.hypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]); return L; };
// 匈牙利算法（方阵，最小代价）
function hungarian(C) {
  const n = C.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) { const cur = C[i0 - 1][j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < d) { d = minv[j]; j1 = j; } }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  let cost = 0; for (let j = 1; j <= n; j++) cost += C[p[j] - 1][j - 1]; return cost;
}
function score(U, T) {
  const n = U.length, m = T.length, N = Math.max(n, m), C = [];
  for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j < N; j++) row.push(i < n && j < m ? sd(U[i], T[j]) : i < n ? .35 + slen(U[i]) * .4 : .35 + slen(T[j]) * .4); C.push(row); }
  let ord = 0; for (let i = 0; i < Math.min(n, m); i++) ord += sd(U[i], T[i]); ord += Math.abs(n - m) * .5; // 按笔顺对齐
  const best = Math.min(hungarian(C), ord * 1.05);
  return best / N;
}
// strokes: [[[x,y,t],...],...]（屏幕坐标，y 向下）→ { ch, conf }
export async function recognize(strokes) {
  const T = await load();
  const U = norm(strokes.filter(s => s.length).map(s => resample(s.map(p => [p[0], p[1]]), NP)));
  // 一个点（点画）也要占一笔：把长度过短的笔画保留
  const n = U.length; let best = null, bs = 1e9, second = 1e9;
  for (const t of T) {
    const m = t.st.length; if (Math.abs(m - n) > Math.max(2, Math.round(n * .25))) continue;
    const s = score(U, t.st) + Math.abs(m - n) * .012;
    if (s < bs) { second = bs; bs = s; best = t.ch; } else if (s < second) second = s;
  }
  return { ch: best, conf: best ? Math.max(0, Math.min(1, (second - bs) * 8 + (.18 - bs) * 3)) : 0, dist: bs };
}

// ── 笔迹：速度、转折、抖动、大小、偏斜 → 柔 / 刚 ──
export function analyze(strokes, box) {
  const pts = strokes.flat(); if (pts.length < 4) return null;
  const W = box || 300;
  let len = 0, time = 0, turnsSharp = 0, turnsSoft = 0, jitter = 0, jn = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const slants = [];
  for (const s of strokes) {
    if (s.length < 2) continue;
    for (let i = 1; i < s.length; i++) { len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); }
    time += Math.max(16, s[s.length - 1][2] - s[0][2]);
    s.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    // 等距重采样后看方向变化：一处急转＝方折，连续小转＝圆转
    const r = resample(s, Math.max(6, Math.min(40, Math.round(len / 6))));
    const ang = []; for (let i = 1; i < r.length; i++) ang.push(Math.atan2(r[i][1] - r[i - 1][1], r[i][0] - r[i - 1][0]));
    for (let i = 1; i < ang.length; i++) {
      let d = Math.abs(ang[i] - ang[i - 1]); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 1.0) turnsSharp++; else if (d > .25) turnsSoft++;
    }
    // 抖动：点到前后中点的偏离（原始采样）
    for (let i = 1; i < s.length - 1; i++) { const mx = (s[i - 1][0] + s[i + 1][0]) / 2, my = (s[i - 1][1] + s[i + 1][1]) / 2; jitter += Math.hypot(s[i][0] - mx, s[i][1] - my); jn++; }
    // 偏斜：近似横画的倾角
    const dx = s[s.length - 1][0] - s[0][0], dy = s[s.length - 1][1] - s[0][1];
    if (Math.abs(dx) > Math.abs(dy) * 2.5 && Math.abs(dx) > W * .08) slants.push(Math.atan2(-dy, dx));
  }
  const speed = len / time * 1000 / W;            // 每秒写过几个"格宽"
  const size = Math.max(x1 - x0, y1 - y0) / W;     // 占格子的比例
  const sharp = turnsSharp / Math.max(1, turnsSharp + turnsSoft * .35);
  const shake = jn ? jitter / jn / W * 100 : 0;
  const slant = slants.length ? slants.reduce((a, b) => a + b, 0) / slants.length * 180 / Math.PI : 0;
  // 刚：快、方折多、字大、横画上扬；柔：慢、圆转多、字小
  let hard = 0;
  hard += Math.max(-1, Math.min(1, (speed - 1.6) / 1.2)) * .9;
  hard += (sharp - .45) * 1.6;
  hard += Math.max(-1, Math.min(1, (size - .62) / .25)) * .5;
  hard += Math.max(-1, Math.min(1, slant / 8)) * .3;
  return { speed, size, sharp, shake, slant, hard: Math.max(-1, Math.min(1, hard)) };
}
