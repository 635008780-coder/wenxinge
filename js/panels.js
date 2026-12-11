// 四套面板：大殿·佛光莲台 / 相馆·罗盘八卦 / 妈祖庙·海潮灯语 / 星殿·星轨法阵
// 边框全部按实际像素尺寸用矢量现画（花纹按整数个重复，不拉伸），任何屏幕都不变形
const f1 = n => +n.toFixed(1);
function glowDefs(id) {
  return `<defs>
  <filter id="g${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`;
}
const ringPath = (id, cx, cy, r) => `<path id="${id}" d="M${cx},${cy} m-${r},0 a${r},${r} 0 1,1 ${2 * r},0 a${r},${r} 0 1,1 -${2 * r},0" fill="none"/>`;
const motes = (w, h, n, cls = 'mote') => { let s = ''; for (let i = 0; i < n; i++) s += `<circle class="${cls}" style="animation-delay:${-(i * 1.37) % 6}s;animation-duration:${4 + (i * 0.73) % 3}s" cx="${f1(20 + ((i * 97) % 100) / 100 * (w - 40))}" cy="${f1(h * .45 + ((i * 53) % 100) / 100 * h * .5)}" r="${1 + (i % 3) * .35}" fill="var(--c2)"/>`; return s; };

// ───────── 大殿 · 佛光莲台 ─────────
function petal(x, y, pw, ph, dir) {
  const t = y + dir * ph;
  return `M${f1(x)},${y} C${f1(x + pw * .08)},${f1(y + dir * ph * .65)} ${f1(x + pw * .32)},${f1(t)} ${f1(x + pw / 2)},${f1(t)} C${f1(x + pw * .68)},${f1(t)} ${f1(x + pw * .92)},${f1(y + dir * ph * .65)} ${f1(x + pw)},${y} M${f1(x + pw / 2)},${f1(y + dir * 1.5)} V${f1(y + dir * ph * .55)}`;
}
function petalBand(x0, x1, y, pw, ph, dir, cx) {
  const n = Math.floor((x1 - x0) / pw), off = x0 + ((x1 - x0) - n * pw) / 2; let s = '';
  for (let i = 0; i < n; i++) { const x = off + i * pw, d = Math.abs(x + pw / 2 - cx) / 140; s += `<path class="pet" style="animation-delay:${f1(d)}s" d="${petal(x, y, pw, ph, dir)}"/>`; }
  return s;
}
function rosette(x, y, r) {
  let s = `<g transform="translate(${f1(x)},${f1(y)})"><g class="rot" style="animation-duration:40s">`;
  for (let i = 0; i < 8; i++) s += `<path transform="rotate(${i * 45})" d="M0,${-r * .3} C${r * .28},${-r * .45} ${r * .28},${-r * .9} 0,${-r} C${-r * .28},${-r * .9} ${-r * .28},${-r * .45} 0,${-r * .3}Z" fill="var(--c)" fill-opacity=".12" stroke="var(--c2)" stroke-opacity=".75" stroke-width=".7"/>`;
  return s + `</g><circle r="${r * .28}" fill="none" stroke="var(--c2)" stroke-width=".8"/><circle r="1.4" fill="var(--c2)" class="pulse"/></g>`;
}
function swag(xa, xb, y, sag, n) {
  let s = ''; const mx = (xa + xb) / 2;
  for (let i = 1; i < n; i++) { const t = i / n, x = (1 - t) * (1 - t) * xa + 2 * (1 - t) * t * mx + t * t * xb, yy = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + sag * 2) + t * t * y; s += `<circle class="bead" style="animation-delay:${f1(i * .12)}s" cx="${f1(x)}" cy="${f1(yy)}" r="${i % 3 === 0 ? 1.9 : 1.2}" fill="var(--c2)"/>`; }
  const py = y + sag;
  s += `<g class="sway" style="transform-origin:${f1(mx)}px ${f1(py)}px"><path d="M${f1(mx)},${f1(py)} v8" stroke="var(--c2)" stroke-width=".6"/><path d="M${f1(mx)},${f1(py + 8)} c3,3 3,8 0,10 c-3,-2 -3,-7 0,-10z" fill="var(--c)" fill-opacity=".35" stroke="var(--c2)" stroke-width=".7"/></g>`;
  return s;
}
function lotus(w, h) {
  const cx = w / 2;
  let s = glowDefs('L');
  s += `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width="1"/>`;
  s += `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="10" fill="none" stroke="var(--c2)" stroke-opacity=".22" stroke-width=".6" stroke-dasharray="1 3"/>`;
  s += `<g fill="none" stroke="var(--c2)" stroke-width=".8" filter="url(#gL)">${petalBand(30, cx - 56, 1, 15, 8, -1, cx)}${petalBand(cx + 56, w - 30, 1, 15, 8, -1, cx)}</g>`;
  s += `<g fill="none" stroke="var(--c)" stroke-opacity=".8" stroke-width=".8">${petalBand(34, w - 34, h - 1, 21, 7, 1, cx)}</g>`;
  s += rosette(13, 13, 12) + rosette(w - 13, 13, 12) + rosette(13, h - 13, 12) + rosette(w - 13, h - 13, 12);
  // 璎珞
  s += `<g>${swag(34, cx - 26, h + 7, 9, 13)}${swag(cx + 26, w - 34, h + 7, 9, 13)}</g>`;
  s += `<g class="sway" style="transform-origin:${cx}px ${h + 7}px;animation-duration:4.4s"><path d="M${cx},${h + 7} v16" stroke="var(--c2)" stroke-width=".6" stroke-dasharray="1.5 1.5"/><path d="${petal(cx - 5, h + 30, 10, 8, -1)}" fill="var(--c)" fill-opacity=".3" stroke="var(--c2)" stroke-width=".8"/><circle cx="${cx}" cy="${h + 33}" r="1.6" fill="var(--c2)" class="pulse"/></g>`;
  // 佛光：火焰纹背光 + 光芒 + 心经字环 + 法轮
  const cy = 2;
  let fl = '';
  for (let i = 0; i <= 144; i++) { const a = i / 144 * Math.PI * 2, r = 47 + 3.5 * Math.pow(Math.abs(Math.sin(a * 9)), 3); fl += (i ? 'L' : 'M') + f1(cx + Math.cos(a) * r) + ',' + f1(cy + Math.sin(a) * r); }
  s += `<circle cx="${cx}" cy="${cy}" r="48" fill="rgba(24,14,4,.6)"/>`;
  s += `<g class="breath" style="transform-origin:${cx}px ${cy}px"><path d="${fl}Z" fill="none" stroke="var(--c)" stroke-opacity=".55" stroke-width=".8" filter="url(#gL)"/>`;
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r0 = 38, r1 = i % 2 ? 42 : 45; s += `<path d="M${f1(cx + Math.cos(a) * r0)},${f1(cy + Math.sin(a) * r0)} L${f1(cx + Math.cos(a) * r1)},${f1(cy + Math.sin(a) * r1)}" stroke="var(--c2)" stroke-opacity=".6" stroke-width=".6"/>`; }
  s += `</g>`;
  s += `<circle cx="${cx}" cy="${cy}" r="36.5" fill="none" stroke="var(--c2)" stroke-opacity=".55" stroke-width=".7"/><circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width=".7"/>`;
  s += `<defs>${ringPath('ringL', cx, cy, 29)}</defs>`;
  s += `<g class="spinv" style="transform-origin:${cx}px ${cy}px;animation-duration:110s;animation-direction:reverse"><text font-size="7.2" fill="var(--c2)" fill-opacity=".85"><textPath href="#ringL" textLength="180" lengthAdjust="spacing">色不异空空不异色色即是空空即是色受想行识亦复如是</textPath></text></g>`;
  s += `<g transform="translate(${cx},${cy})"><g class="rot" style="animation-duration:26s"><circle r="15" fill="none" stroke="var(--c2)" stroke-width="1.2" filter="url(#gL)"/><circle r="4" fill="none" stroke="var(--c2)" stroke-width="1"/>`;
  for (let i = 0; i < 8; i++) s += `<g transform="rotate(${i * 45})"><path d="M0,-4 V-15" stroke="var(--c2)" stroke-width="1"/><circle cy="-18" r="1.6" fill="var(--c2)"/></g>`;
  s += `</g><circle r="1.8" fill="#fff" class="pulse" filter="url(#gL)"/></g>`;
  // 名字旁的小莲花
  s += `<g transform="translate(24,24)" fill="var(--c)" fill-opacity=".35" stroke="var(--c2)" stroke-width=".8"><path d="M0,0 C-2,-3 -1,-8 0,-10 C1,-8 2,-3 0,0Z"/><path d="M0,0 C-3,-1 -7,-4 -8,-7 C-5,-7 -2,-4 0,0Z"/><path d="M0,0 C3,-1 7,-4 8,-7 C5,-7 2,-4 0,0Z"/></g>`;
  s += motes(w, h, 12);
  return s;
}

// ───────── 相馆 · 罗盘八卦 ─────────
const SHAN = '壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥';
const GUA = ['111', '011', '101', '001', '110', '010', '100', '000']; // 乾兑离震巽坎艮坤，自下而上
function fret(x, y, sx, sy) {
  return `<path transform="translate(${x},${y}) scale(${sx},${sy})" d="M0,30 V0 H30 M5,30 V5 H25 M5,13 H17 V21 H11 V17" fill="none" stroke="var(--c2)" stroke-width="1.1"/>`;
}
function luopan(w, h) {
  const cx = w / 2, cy = 2;
  let s = glowDefs('P');
  const c = 10;
  s += `<path d="M${c},1 H${cx - 54} M${cx + 54},1 H${w - c} L${w - 1},${c} V${h - c} L${w - c},${h - 1} H${c} L1,${h - c} V${c} Z" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width="1"/>`;
  s += `<path d="M${c},1 L1,${c}" stroke="var(--c)" stroke-opacity=".6"/>`;
  s += `<rect x="7" y="7" width="${w - 14}" height="${h - 14}" fill="none" stroke="var(--c2)" stroke-opacity=".2" stroke-width=".6" stroke-dasharray="1 3"/>`;
  s += `<g filter="url(#gP)" opacity=".9">${fret(-4, -4, 1, 1)}${fret(w + 4, -4, -1, 1)}${fret(-4, h + 4, 1, -1)}${fret(w + 4, h + 4, -1, -1)}</g>`;
  for (const [x, y, d] of [[1, h * .36, 0], [1, h * .66, 1.5], [w - 1, h * .36, 3], [w - 1, h * .66, 4.5]]) s += `<g transform="translate(${f1(x)},${f1(y)})"><g class="flip" style="animation-delay:${d}s"><circle r="6" fill="rgba(20,10,4,.8)" stroke="var(--c2)" stroke-width="1"/><circle r="4.4" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width=".5"/><rect x="-1.8" y="-1.8" width="3.6" height="3.6" fill="none" stroke="var(--c2)" stroke-width=".9"/></g></g>`;
  // 罗盘
  s += `<circle cx="${cx}" cy="${cy}" r="52" fill="rgba(22,10,3,.62)"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="51" fill="none" stroke="var(--c)" stroke-opacity=".75" stroke-width="1" filter="url(#gP)"/><circle cx="${cx}" cy="${cy}" r="47.5" fill="none" stroke="var(--c2)" stroke-opacity=".35" stroke-width=".5"/>`;
  s += `<defs>${ringPath('ringP', cx, cy, 40.5)}</defs>`;
  s += `<g class="spinv" style="transform-origin:${cx}px ${cy}px;animation-duration:160s"><text font-size="8" fill="var(--c2)" fill-opacity=".9"><textPath href="#ringP" textLength="252" lengthAdjust="spacing">${SHAN}</textPath></text>`;
  for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * Math.PI * 2; s += `<path d="M${f1(cx + Math.cos(a) * 36)},${f1(cy + Math.sin(a) * 36)} L${f1(cx + Math.cos(a) * 47.5)},${f1(cy + Math.sin(a) * 47.5)}" stroke="var(--c)" stroke-opacity=".45" stroke-width=".5"/>`; }
  s += `</g><circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="var(--c2)" stroke-opacity=".5" stroke-width=".7"/>`;
  s += `<g transform="translate(${cx},${cy})"><g class="rot" style="animation-duration:70s;animation-direction:reverse">`;
  GUA.forEach((g, i) => {
    s += `<g transform="rotate(${i * 45}) translate(0,-29)">`;
    [...g].forEach((b, k) => { const y = 4 - k * 3.2; s += b === '1' ? `<path d="M-6,${y} H6" stroke="var(--c2)" stroke-width="1.5"/>` : `<path d="M-6,${y} H-1.2 M1.2,${y} H6" stroke="var(--c2)" stroke-width="1.5"/>`; });
    s += `</g>`;
  });
  s += `</g><circle r="21" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width=".7"/>`;
  for (let i = 0; i < 72; i++) s += `<path transform="rotate(${i * 5})" d="M0,-21 v${i % 9 ? 2 : 4}" stroke="var(--c2)" stroke-opacity=".7" stroke-width=".5"/>`;
  s += `<circle r="14" fill="var(--c3)" fill-opacity=".55" stroke="var(--c2)" stroke-width=".8"/>`;
  s += `<g class="rot" style="animation-duration:22s"><path d="M0,-9 A4.5,4.5 0 0 1 0,0 A4.5,4.5 0 0 0 0,9 A9,9 0 0 1 0,-9" fill="var(--c2)" fill-opacity=".55"/><circle r="9" fill="none" stroke="var(--c2)" stroke-opacity=".5" stroke-width=".5"/></g>`;
  s += `<g class="needle"><path d="M0,-17 L2.2,0 L0,17 L-2.2,0Z" fill="var(--c2)" fill-opacity=".85"/><path d="M0,-17 L2.2,0 L-2.2,0Z" fill="#e8483a"/><circle r="1.6" fill="#fff"/></g></g>`;
  // 底部飞白 + 印
  s += `<path d="M${w * .1},${h - 9} Q${w * .4},${h - 13} ${w * .62},${h - 9} Q${w * .4},${h - 7} ${w * .1},${h - 9}Z" fill="var(--c2)" fill-opacity=".45" class="ink"/>`;
  s += `<g transform="translate(${w - 34},${h - 30})"><rect width="18" height="18" rx="1.5" fill="#c8352a" fill-opacity=".22" stroke="#ff6a50" stroke-width="1" filter="url(#gP)"/><text x="9" y="8.2" font-size="6.6" text-anchor="middle" fill="#ffb3a0">观</text><text x="9" y="15.4" font-size="6.6" text-anchor="middle" fill="#ffb3a0">心</text></g>`;
  s += motes(w, h, 8);
  return s;
}

// ───────── 妈祖庙 · 海潮灯语 ─────────
function spiral(cx, cy, r, turns, sgn, a0) {
  let d = ''; for (let i = 0; i <= 40; i++) { const t = i / 40, a = a0 + sgn * t * turns * Math.PI * 2, rr = r * (1 - t * .85); d += (i ? 'L' : 'M') + f1(cx + Math.cos(a) * rr) + ',' + f1(cy + Math.sin(a) * rr); } return d;
}
function cloud(x, y, s, flip) {
  const k = flip ? -1 : 1;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${k * s},${s})"><path d="${spiral(0, 0, 9, 1.5, 1, Math.PI)}"/><path d="${spiral(14, -4, 6, 1.4, -1, 0)}"/><path d="${spiral(-12, -3, 5, 1.3, 1, 0)}"/><path d="M-22,4 C-14,8 14,8 26,3"/></g>`;
}
function lantern(x, y) {
  return `<g class="sway lan" style="transform-origin:${x}px ${y - 14}px">
  <path d="M${x},${y - 14} V${y - 4}" stroke="var(--c2)" stroke-width=".7"/>
  <rect x="${x - 4}" y="${y - 4}" width="8" height="3" rx="1" fill="var(--c2)" fill-opacity=".6"/>
  <ellipse class="lanb" cx="${x}" cy="${y + 8}" rx="9" ry="10.5" fill="url(#lanG)" stroke="#ffcf9a" stroke-width=".8" filter="url(#gW)"/>
  <path d="M${x - 4.5},${y - .6} Q${x - 7},${y + 8} ${x - 4.5},${y + 16.6} M${x},${y - 2} V${y + 18} M${x + 4.5},${y - .6} Q${x + 7},${y + 8} ${x + 4.5},${y + 16.6}" fill="none" stroke="#ffd9b0" stroke-opacity=".55" stroke-width=".6"/>
  <rect x="${x - 4}" y="${y + 17.5}" width="8" height="2.6" rx="1" fill="var(--c2)" fill-opacity=".6"/>
  <path d="M${x},${y + 20} v8 M${x - 1.5},${y + 21} v6 M${x + 1.5},${y + 21} v6" stroke="#ff8a60" stroke-width=".7"/></g>`;
}
function wave(w, h) {
  const cx = w / 2;
  let s = glowDefs('W');
  s += `<defs>
  <radialGradient id="lanG" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#ffd27a" stop-opacity=".95"/><stop offset=".5" stop-color="#ff5a2e" stop-opacity=".7"/><stop offset="1" stop-color="#a0150c" stop-opacity=".6"/></radialGradient>
  <pattern id="wv1" width="18" height="9" patternUnits="userSpaceOnUse"><path d="M0,9 A9,9 0 0,1 18,9 M4.5,9 A4.5,4.5 0 0,1 13.5,9" fill="none" stroke="var(--c)" stroke-width=".8"/><animateTransform attributeName="patternTransform" type="translate" from="0 0" to="18 0" dur="3.2s" repeatCount="indefinite"/></pattern>
  <pattern id="wv2" width="24" height="12" patternUnits="userSpaceOnUse"><path d="M0,12 A12,12 0 0,1 24,12 M6,12 A6,6 0 0,1 18,12" fill="none" stroke="var(--c2)" stroke-width=".7"/><animateTransform attributeName="patternTransform" type="translate" from="0 3" to="-24 3" dur="5.5s" repeatCount="indefinite"/></pattern>
  <linearGradient id="wvF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
  <mask id="wvM"><rect x="0" y="${h - 34}" width="${w}" height="34" fill="url(#wvF)"/></mask>
  <clipPath id="wvC"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12"/></clipPath></defs>`;
  s += `<g clip-path="url(#wvC)" mask="url(#wvM)"><rect x="0" y="${h - 34}" width="${w}" height="34" fill="url(#wv2)" opacity=".35"/><rect x="0" y="${h - 26}" width="${w}" height="26" fill="url(#wv1)" opacity=".55"/></g>`;
  s += `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width="1"/>`;
  s += `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="8" fill="none" stroke="var(--c2)" stroke-opacity=".2" stroke-width=".6" stroke-dasharray="1 3"/>`;
  // 江崖
  const rock = (x, k) => `<g transform="translate(${x},${h}) scale(${k},1)" fill="rgba(40,8,4,.6)" stroke="var(--c2)" stroke-width=".8"><path d="M0,0 L6,-22 L11,-12 L16,-30 L22,-14 L27,-20 L34,0Z"/><path d="M6,-18 V-2 M16,-25 V-2 M27,-16 V-2" stroke-opacity=".5" stroke-width=".5"/></g>`;
  s += rock(-6, 1) + rock(w + 6, -1);
  // 祥云
  s += `<g class="drift" fill="none" stroke="var(--c2)" stroke-width="1" stroke-opacity=".8" filter="url(#gW)">${cloud(56, 2, .9, false)}${cloud(w - 56, 2, .9, true)}${cloud(cx - 62, 3, .6, true)}${cloud(cx + 62, 3, .6, false)}</g>`;
  // 灯笼
  s += lantern(20, 4) + lantern(w - 20, 4);
  // 如意云头 + 一对筊杯
  s += `<g transform="translate(${cx},4) scale(1.2)"><path d="M0,-20 C10,-30 26,-20 20,-8 C30,-4 26,12 14,10 C10,18 -10,18 -14,10 C-26,12 -30,-4 -20,-8 C-26,-20 -10,-30 0,-20Z" fill="rgba(70,12,6,.55)" stroke="var(--c2)" stroke-opacity=".85" stroke-width=".9" filter="url(#gW)"/>`;
  s += `<path d="M0,-14 C6,-20 16,-14 13,-6 C19,-3 17,7 9,6 C6,11 -6,11 -9,6 C-17,7 -19,-3 -13,-6 C-16,-14 -6,-20 0,-14Z" fill="none" stroke="var(--c)" stroke-opacity=".6" stroke-width=".6"/>`;
  s += `<g transform="translate(-8.5,1)"><g class="rockL"><path d="M-5.5,-1.5 A5.5,5.5 0 0,0 5.5,-1.5 A7.5,7.5 0 0,1 -5.5,-1.5Z" fill="#ff6a3a" fill-opacity=".9" stroke="#ffd8b0" stroke-width=".6"/></g></g>`;
  s += `<g transform="translate(8.5,-1)"><g class="rockR"><path d="M-5.5,1.5 A5.5,5.5 0 0,1 5.5,1.5 A7.5,7.5 0 0,0 -5.5,1.5Z" fill="#ffb070" fill-opacity=".6" stroke="#ffd8b0" stroke-width=".6"/></g></g></g>`;
  for (let i = 0; i < 9; i++) s += `<circle class="tw" style="animation-delay:${-i * .53}s" cx="${f1(24 + i * (w - 48) / 8)}" cy="${f1(h - 18 + (i % 3) * 4)}" r="1.1" fill="#fff"/>`;
  return s;
}

// ───────── 星殿 · 星轨法阵 ─────────
const XIU = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸';
function star(w, h) {
  let s = glowDefs('D');
  const cx = w / 2, cy = 2;
  s += `<g fill="none">`;
  s += `<path d="M${cx - 64},1 H14 L1,14 V${h - 14} L14,${h - 1} H${w - 14} L${w - 1},${h - 14} V14 L${w - 14},1 H${cx + 64}" stroke="var(--c)" stroke-opacity=".6" stroke-width="1"/>`;
  s += `<path d="M10,8 H${cx - 70} M${cx + 70},8 H${w - 10} M8,${h - 8} H${w - 8}" stroke="var(--c2)" stroke-opacity=".22" stroke-width=".6" stroke-dasharray="1 3"/>`;
  for (const [x, y] of [[1, h * .33], [1, h * .66], [w - 1, h * .33], [w - 1, h * .66], [w * .25, h - 1], [w * .75, h - 1]]) s += `<path d="M${x},${y - 4} l4,4 -4,4 -4,-4 Z" fill="var(--c2)" fill-opacity=".9" filter="url(#gD)"/>`;
  for (const [x, y, d] of [[16, 16, 1], [w - 16, 16, -1], [16, h - 16, -1], [w - 16, h - 16, 1]]) {
    s += `<g transform="translate(${x},${y})"><g class="rot" style="animation-duration:${14 + d * 3}s;animation-direction:${d > 0 ? 'normal' : 'reverse'}"><circle r="9" stroke="var(--c)" stroke-opacity=".6" stroke-width=".8" stroke-dasharray="10 4.1"/><path d="M0,-12 v4 M0,12 v-4 M-12,0 h4 M12,0 h-4" stroke="var(--c2)" stroke-width="1"/></g><circle r="2" fill="var(--c2)"/></g>`;
  }
  s += `<defs>${ringPath('ringD', cx, cy, 38)}</defs>`;
  s += `<g transform="translate(${cx},${cy})"><circle r="48" fill="rgba(4,8,20,.55)" stroke="none"/>`;
  s += `<circle r="47" stroke="var(--c)" stroke-opacity=".7" stroke-width=".9" filter="url(#gD)"/><circle r="31" stroke="var(--c2)" stroke-opacity=".5" stroke-width=".6"/>`;
  s += `<g class="rot" style="animation-duration:60s">`;
  for (let i = 0; i < 72; i++) s += `<path transform="rotate(${i * 5})" d="M0,-47 v${i % 6 ? 2.5 : 5}" stroke="var(--c2)" stroke-opacity=".8" stroke-width=".7"/>`;
  s += `</g></g>`;
  s += `<g class="spinv" style="transform-origin:${cx}px ${cy}px;animation-duration:90s;animation-direction:reverse"><text font-size="8.4" fill="var(--c2)" fill-opacity=".85"><textPath href="#ringD" textLength="236" lengthAdjust="spacing">${XIU}</textPath></text></g>`;
  const tri = (r, a) => { let d = ''; for (let i = 0; i < 3; i++) { const t = a + i * 2.0944; d += (i ? 'L' : 'M') + f1(Math.sin(t) * r) + ',' + f1(-Math.cos(t) * r); } return d + 'Z'; };
  s += `<g transform="translate(${cx},${cy})"><g class="rot" style="animation-duration:24s"><path d="${tri(25, 0)}${tri(25, Math.PI)}" stroke="var(--c)" stroke-opacity=".75" stroke-width=".8"/></g><circle r="9" stroke="var(--c2)" stroke-width="1" filter="url(#gD)"/><circle r="2.5" fill="#fff" filter="url(#gD)" class="pulse"/></g>`;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = Array.from({ length: 9 }, () => [24 + rnd() * (w - 48), 26 + rnd() * (h - 52)]);
  s += `<path d="M${pts.slice(0, 5).map(p => p.map(f1).join(',')).join(' L')} M${pts.slice(5).map(p => p.map(f1).join(',')).join(' L')}" stroke="var(--c2)" stroke-opacity=".1" stroke-width=".6"/>`;
  pts.forEach((p, i) => s += `<circle class="tw" style="animation-delay:${-i * .7}s" cx="${f1(p[0])}" cy="${f1(p[1])}" r="1.3" fill="var(--c2)"/>`);
  s += `</g>`;
  s += `<circle r="2.2" fill="#fff" filter="url(#gD)"><animate attributeName="cx" values="16;${w - 16};16" dur="6s" repeatCount="indefinite"/><animate attributeName="cy" values="${h - 1};${h - 1};${h - 1}" dur="6s" repeatCount="indefinite"/></circle>`;
  return s;
}

const BUILD = { lotus, luopan, wave, D: star };
const CLS = { lotus: 'pLo', luopan: 'pLu', wave: 'pWa', D: 'pD' };
export function renderPanel(el, scheme) {
  el.className = 'pnl ' + CLS[scheme];
  const svg = el.querySelector('svg.deco');
  const draw = () => { const w = el.clientWidth, h = el.clientHeight; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h); svg.innerHTML = BUILD[scheme](w, h); };
  draw();
  if (!el._ro) { el._ro = new ResizeObserver(() => el._draw && el._draw()); el._ro.observe(el); }
  el._draw = draw;
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
}
