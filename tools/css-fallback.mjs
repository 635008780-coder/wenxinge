// 给 CSS 加旧浏览器兜底（2.0 加）：node tools/css-fallback.mjs css/main.css css/panels.css
// 只在原声明前面插一条"老写法"，新浏览器照旧用后面的新写法；已经加过的不会重复加（看 /*fb*/ 标记）。
// 处理：dvh/svh/lvh → vh；cqw/cqh → 按舞台尺寸估算的 vw/vh；color-mix() → 取第一个颜色；inset → top/right/bottom/left；
//      backdrop-filter → 补 -webkit-backdrop-filter（iOS 18 以前只认带前缀的）
import fs from 'node:fs';

const CQW = 'min(1vw,.5625vh)', CQH = 'min(1vh,1.7778vw)';

// 找匹配的右括号
function close(s, i) { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')') { d--; if (!d) return j; } } return -1; }
// 按顶层逗号/空格切分
function splitTop(s, sep) { const out = []; let d = 0, q = null, cur = ''; for (const ch of s) { if (q) { cur += ch; if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === '(') d++; if (ch === ')') d--; if (d === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; } cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }

function legacyValue(v) {
  let out = v;
  // color-mix(in srgb, A p%, B q%) → A
  for (let i = out.indexOf('color-mix('); i >= 0; i = out.indexOf('color-mix(', i)) {
    const j = close(out, i + 9); if (j < 0) break;
    const args = splitTop(out.slice(i + 10, j), ',');
    const first = (args[1] || 'transparent').replace(/\s+[\d.]+%$/, '');
    out = out.slice(0, i) + legacyValue(first) + out.slice(j + 1);
  }
  out = out.replace(/(-?[\d.]+)(d|s|l)vh\b/g, '$1vh');
  out = out.replace(/(-?[\d.]+)cqw\b/g, (_, n) => `calc(${n}*${CQW})`).replace(/(-?[\d.]+)cqh\b/g, (_, n) => `calc(${n}*${CQH})`);
  return out;
}

function fixBlock(body) {
  // 切声明（尊重括号、引号，url(data:…;…) 里的分号不算）
  const decls = []; let d = 0, q = null, cur = '';
  for (const ch of body) { if (q) { cur += ch; if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === '(') d++; if (ch === ')') d--; if (ch === ';' && d === 0) { decls.push(cur); cur = ''; continue; } cur += ch; }
  if (cur.trim()) decls.push(cur);
  if (decls.some(x => x.includes('/*fb*/'))) return null; // 已处理过
  const has = p => decls.some(x => x.trim().startsWith(p + ':'));
  const res = []; let changed = false;
  for (const raw of decls) {
    const c = raw.indexOf(':'); if (c < 0) { res.push(raw); continue; }
    const prop = raw.slice(0, c).trim(), val = raw.slice(c + 1).trim();
    if (prop.startsWith('--')) { // 自定义属性：值里如果有新写法，老浏览器整条失效，没法兜，原样保留
      res.push(raw); continue;
    }
    const fb = [];
    const lv = legacyValue(val);
    if (prop === 'inset') {
      const p = splitTop(lv, ' '); const [t, r = t, b = t, l = r] = p;
      fb.push(`top:${t}`, `right:${r}`, `bottom:${b}`, `left:${l}`);
    } else if (lv !== val) fb.push(`${prop}:${lv}`);
    if (prop === 'backdrop-filter' && !has('-webkit-backdrop-filter')) fb.push(`-webkit-backdrop-filter:${lv}`);
    if (fb.length) { changed = true; res.push('/*fb*/' + fb.join(';'), raw); } else res.push(raw);
  }
  return changed ? res.join(';') : null;
}

function fixCss(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const o = css.indexOf('{', i); if (o < 0) { out += css.slice(i); break; }
    const pre = css.slice(i, o + 1);
    // 找这一块的结束（块里没有嵌套的才是声明块）
    let j = o + 1, d = 0, q = null;
    for (; j < css.length; j++) { const ch = css[j]; if (q) { if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") { q = ch; continue; } if (ch === '(') d++; else if (ch === ')') d--; else if (d === 0 && (ch === '{' || ch === '}')) break; }
    if (css[j] === '{') { out += pre; i = o + 1; continue; } // @media 等外层块：往里走
    const body = css.slice(o + 1, j); const fixed = fixBlock(body);
    out += pre + (fixed ?? body) + '}'; i = j + 1;
  }
  return out;
}

for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, 'utf8'); const out = fixCss(src);
  fs.writeFileSync(f, out);
  console.log(f, src.length, '→', out.length, 'fallbacks:', (out.match(/\/\*fb\*\//g) || []).length);
}
