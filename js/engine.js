// 灵粒引擎：一只"活的"光灵（头—身—尾、呼吸、心跳、会等人），能化成任意形状，带火焰/烟/火星发射器
import * as THREE from 'three';
THREE.ColorManagement.enabled = false; // 颜色按原值进着色器，画面保持原图亮度

export const SIM = 128, N = SIM * SIM, BODY_ROWS = 96, FX_ROWS = 120, NB = SIM * BODY_ROWS, NE = 6, H = 256;
const FOV = 38, PH = 2, DZ = .55;
const LX = .2, LY = .13, OVER = 1.075; // 视差幅度（镜头平移）和为它留的画面余量
const CAMD = (PH / 2) / Math.tan(FOV / 2 * Math.PI / 180) * .965;
const TS = +new URLSearchParams(location.search).get('ts') || 1; // 仅测试用

export const PERSONA = {
  gold: { pal: ['#fff1c8', '#ffcf6e', '#fff3da'], bodyR: .05, len: .5, spin: .7, twist: 10, curlA: .25, curlF: 6, k: 55, damp: .5, twinkle: .3, wander: .035, wf: .55, swim: 0 },
  amber: { pal: ['#ffc27a', '#ff9a3c', '#fff0d0'], bodyR: .045, len: .7, spin: .35, twist: 6, curlA: .35, curlF: 4, k: 40, damp: .6, twinkle: .12, wander: .03, wf: .4, swim: 0 },
  vermilion: { pal: ['#ff6a3a', '#ffb066', '#ffe6c0'], bodyR: .048, len: .55, spin: 1.1, twist: 12, curlA: .22, curlF: 7, k: 70, damp: .45, twinkle: .25, wander: .03, wf: .9, swim: .05 },
  star: { pal: ['#a8c8ff', '#eef3ff', '#8e8cff'], bodyR: .055, len: .42, spin: .45, twist: 7, curlA: .2, curlF: 5, k: 45, damp: .55, twinkle: .85, wander: .04, wf: .35, swim: 0 },
};

const NOISE = /* glsl */`
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+2.0*C.xxx;vec3 x3=x0-1.0+3.0*C.xxx;
  i=mod(i,289.0);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=1.0/7.0;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
vec3 snoise3(vec3 x){return vec3(snoise(x),snoise(vec3(x.y-19.1,x.z+33.4,x.x+47.2)),snoise(vec3(x.z+74.2,x.x-124.5,x.y+99.4)));}
vec3 curl(vec3 p){
  const float e=.1;vec3 dx=vec3(e,0,0),dy=vec3(0,e,0),dz=vec3(0,0,e);
  vec3 px0=snoise3(p-dx),px1=snoise3(p+dx),py0=snoise3(p-dy),py1=snoise3(p+dy),pz0=snoise3(p-dz),pz1=snoise3(p+dz);
  return vec3(py1.z-py0.z-pz1.y+pz0.y,pz1.x-pz0.x-px1.z+px0.z,px1.y-px0.y-py1.x+py0.x)/(2.0*e);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
`;
const COMMON = /* glsl */`
precision highp float;
uniform sampler2D uPos, uVel, uTrail, uShape;
uniform float uTime, uDt, uForm, uStag, uBodyR, uBreath, uSpin, uTwist, uLen, uCurlA, uCurlF, uK, uDamp, uLock, uIdle;
uniform vec4 uEm[${NE}]; uniform vec4 uEmP[${NE}]; uniform vec3 uEmV[${NE}];
varying vec2 vUv;
${NOISE}
const float SIMf = ${SIM}.;
vec4 emOf(float e){ ${Array.from({ length: NE }, (_, i) => `if(e<${i}.5) return uEm[${i}];`).join(' ')} return uEm[0]; }
vec4 empOf(float e){ ${Array.from({ length: NE }, (_, i) => `if(e<${i}.5) return uEmP[${i}];`).join(' ')} return uEmP[0]; }
vec3 emvOf(float e){ ${Array.from({ length: NE }, (_, i) => `if(e<${i}.5) return uEmV[${i}];`).join(' ')} return uEmV[0]; }
float lifeOf(float t, float s){ return t<1.5 ? .28+.3*s : t<2.5 ? 2.6+2.2*s : t<3.5 ? .35+.55*s : t<4.5 ? .2+.25*s : .9+.9*s; }
// 身体目标：沿头部轨迹，螺旋丝带 + 体积核心；头停下不动时（uIdle→1）身体绕头盘成一圈慢转的螺旋，不缩成一个点
vec3 cenT(float tu){ return texture2D(uTrail, vec2((clamp(tu,0.,1.)*${H - 1}.+.5)/${H}.,.5)).xyz; }
vec3 cenI(float u){
  vec3 hd = texture2D(uTrail, vec2(.5/${H}.,.5)).xyz;
  float ang = u*8.8 + uTime*.55, R = (.016 + .09*u)*(1. + .12*sin(uTime*.9 + u*7.));
  return hd + vec3(cos(ang)*R, sin(ang)*R*.72 - u*.018, sin(ang)*R*.55);
}
vec3 cen(float u){ return uIdle > .001 ? mix(cenT(u*uLen), cenI(u), uIdle) : cenT(u*uLen); }
vec3 bodyTarget(float u, float s, float s2, float s3){
  vec3 c0 = cen(u);
  vec3 c1 = cen(min(u+.012, 1.));
  vec3 tg = c0-c1; float tl = length(tg); tg = tl>1e-5 ? tg/tl : vec3(0.,1.,0.);
  vec3 rf = abs(tg.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
  vec3 e1 = normalize(cross(tg,rf)), e2 = cross(tg,e1);
  float prof = smoothstep(0.,.05,u)*pow(1.-u,1.3)*1.25 + .55*exp(-((u-.04)/.05)*((u-.04)/.05));
  float r = uBodyR*prof*(1.+uBreath)*(1.+.35*uIdle);
  float a, rr;
  if (s3 < .62) { a = floor(s*5.)*1.2566 + (s-.5)*.3 + u*uTwist + uTime*uSpin; rr = r*(.7+.3*s2); }
  else { a = s*6.2832 - uTime*uSpin*.4; rr = r*sqrt(s2)*.85; }
  return c0 + (e1*cos(a)+e2*sin(a))*rr;
}
`;
const VEL_FRAG = COMMON + /* glsl */`
uniform float uReset;
void main(){
  vec4 P = texture2D(uPos, vUv), V = texture2D(uVel, vUv);
  vec3 p = P.xyz, v = V.xyz; float w = mod(V.w, 10.);
  float row = floor(vUv.y*SIMf), idx = row*SIMf + floor(vUv.x*SIMf);
  float s = hash(vUv*91.7), s2 = hash(vUv*37.3+.5), s3 = hash(vUv*13.1+.2);
  if (row < ${BODY_ROWS}.) {
    float u = idx/${NB}.;
    vec3 T = bodyTarget(u, s, s2, s3);
    vec4 S = texture2D(uShape, vUv);
    float f = S.w>0. ? clamp(uForm*(1.+uStag) - u*uStag, 0., 1.) : 0.; f = f*f*(3.-2.*f);
    vec3 tgt = mix(T, S.xyz, f);
    float k = mix(uK*(.5+1.*s3), 240., f);
    float c = 2.*sqrt(k)*mix(uDamp, 1.05, f);
    vec3 acc = (tgt-p)*k - v*c + curl(p*uCurlF + vec3(0., uTime*.15, s*.3))*uCurlA*(1.-f*.92);
    v += acc*uDt;
    float lk = f*f*f*uLock;
    v = mix(v, (tgt-p)/max(uDt,1e-4), lk);
  } else if (row < ${FX_ROWS}.) {
    float e = mod(idx, ${NE}.); vec4 E = emOf(e), EP = empOf(e);
    float life = lifeOf(w, s); bool dead = P.w > life;
    float sp = hash(vUv*17.3 + fract(uTime*7.31));
    bool spn = dead && E.w > .5 && sp < EP.x*uDt;
    if (spn) {
      w = E.w; vec3 r3 = vec3(s,s2,s3)-.5;
      if (w < 1.5) v = vec3(r3.x*.04, .1+.08*s2, r3.z*.04) + emvOf(e);
      else if (w < 2.5) v = vec3(r3.x*.015, .035, r3.z*.015);
      else if (w < 3.5) v = normalize(r3+vec3(0.,.25,0.)+1e-4)*EP.z*(.35+.9*s2) + emvOf(e);
      else if (w < 4.5) v = vec3(0.);
      else v = r3*.06 + vec3(0.,.02,0.);
      w += 10.;
    } else if (!dead) {
      if (w < 1.5) { v += (vec3(0.,.75,0.) - v*2.2)*uDt + curl(p*18.+vec3(0.,uTime*2.,0.))*.35*uDt; }
      else if (w < 2.5) { v += (vec3(0.,.1,0.) - v*1.1)*uDt + curl(p*5.+vec3(0.,uTime*.3,s*.1))*.11*uDt; }
      else if (w < 3.5) { v += vec3(0.,-.55,0.)*uDt; v *= 1.-1.1*uDt; }
      else if (w < 4.5) { v *= .8; }
      else { v += (vec3(0.,.035,0.) + curl(p*3.+uTime*.1)*.05)*uDt; v *= 1.-.6*uDt; }
    }
  } else {
    v = curl(p*1.3 + vec3(0.,0.,uTime*.03))*.03 + vec3(0.,.005,0.);
  }
  if (!(abs(v.x) + abs(v.y) + abs(v.z) < 60.)) v = vec3(0.); // 防 NaN/爆掉：一旦出现就会永远看不见
  if (uReset > .5 && row < ${BODY_ROWS}.) v = vec3(0.);
  gl_FragColor = vec4(v, w);
}`;
const POS_FRAG = COMMON + /* glsl */`
uniform vec3 uBMin, uBMax; uniform float uReset;
void main(){
  vec4 P = texture2D(uPos, vUv), V = texture2D(uVel, vUv);
  vec3 p = P.xyz; float age = P.w;
  float row = floor(vUv.y*SIMf), idx = row*SIMf + floor(vUv.x*SIMf);
  float s = hash(vUv*91.7), s2 = hash(vUv*37.3+.5), s3 = hash(vUv*13.1+.2);
  if (row < ${BODY_ROWS}.) {
    if (uReset > .5) { p = texture2D(uTrail, vec2(.5/${H}.,.5)).xyz + (vec3(s,s2,s3)-.5)*.05; }
    else p += V.xyz*uDt;
    if (!(abs(p.x) + abs(p.y) + abs(p.z) < 400.)) p = texture2D(uTrail, vec2(.5/${H}.,.5)).xyz + (vec3(s,s2,s3)-.5)*.05;
  } else if (row < ${FX_ROWS}.) {
    float e = mod(idx, ${NE}.); vec4 E = emOf(e), EP = empOf(e);
    bool spawned = V.w > 9.5; float ty = mod(V.w, 10.);
    if (uReset > .5) { p = vec3(0.,0.,-50.); age = 99.; }
    else if (spawned) { p = E.xyz + (vec3(s,s2,s3)-.5)*2.*EP.y; age = 0.; }
    else if (age > lifeOf(ty, s)) { p = vec3(0.,0.,-50.); age = 99.; }
    else { p += V.xyz*uDt; age += uDt; }
  } else {
    p += V.xyz*uDt;
    if (p.y > uBMax.y) p.y = uBMin.y; if (p.y < uBMin.y) p.y = uBMax.y;
    if (p.x > uBMax.x) p.x = uBMin.x; if (p.x < uBMin.x) p.x = uBMax.x;
    p.z = clamp(p.z, uBMin.z, uBMax.z);
  }
  gl_FragColor = vec4(p, age);
}`;

const PT_VERT = /* glsl */`
uniform sampler2D uPos, uVel, uShape, uShapeN;
uniform float uPx, uFocus, uForm, uStag, uTime, uPulse, uGlowK, uTwinkle, uBodyA, uFxA, uIdle, uDensK;
uniform vec3 uC0, uC1, uC2;
attribute vec2 ref;
varying vec3 vCol; varying float vA, vCoc, vSoft;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float lifeOf(float t, float s){ return t<1.5 ? .28+.3*s : t<2.5 ? 2.6+2.2*s : t<3.5 ? .35+.55*s : t<4.5 ? .2+.25*s : .9+.9*s; }
void main(){
  vec4 P = texture2D(uPos, ref), Vv = texture2D(uVel, ref);
  float row = floor(ref.y*${SIM}.), idx = row*${SIM}. + floor(ref.x*${SIM}.);
  float s = hash(ref*91.7), s2 = hash(ref*37.3+.5), s3 = hash(ref*13.1+.2);
  vec4 mv = modelViewMatrix*vec4(P.xyz,1.); float dist = -mv.z;
  float coc = clamp(abs(dist-uFocus)*5.5, 0., 1.);
  vec3 pc = s2<.5 ? mix(uC0,uC1,s2*2.) : mix(uC1,uC2,s2*2.-1.);
  float size, a; vec3 col; vSoft = 0.;
  if (row < ${BODY_ROWS}.) {
    float u = idx/${NB}.;
    vec4 S = texture2D(uShape, ref);
    float f = S.w>0. ? clamp(uForm*(1.+uStag) - u*uStag, 0., 1.) : 0.; f = f*f*(3.-2.*f);
    coc *= 1. - .75*f;
    float head = exp(-u*7.);
    float tw = 1.-uTwinkle + uTwinkle*pow(.5+.5*sin(uTime*(2.5+s*6.)+s2*60.), 3.)*1.6;
    float bc = (.46 + .75*head)*tw*(1.+uPulse)*(1. - .3*uIdle);
    vec4 Nn = texture2D(uShapeN, ref);
    vec3 n = normalize(Nn.xyz + 1e-5);
    float nd = dot(n, normalize(cameraPosition - P.xyz));
    float rim = pow(1.-abs(nd), 2.2);
    float bs = (.5 + 1.3*rim) * (nd > 0. ? 1. : .22) * S.w * (1.+uPulse*.7) * uGlowK;
    bs *= .8 + .7*pow(.5+.5*sin(uTime*3.2 - u*16.), 6.);
    if (Nn.w > 1.5) bs = 1.1*S.w; // 火柴头等不需要轮廓光的部分
    col = mix(pc*bc, mix(pc, vec3(1.,.97,.9), .3)*bs, f);
    size = mix(1.3 + 2.4*s*s*(1.-u*.6), 1.35 + .6*s, f);
    a = uBodyA*(1.+.1*f)*mix(uDensK, 1., f);
  } else if (row < ${FX_ROWS}.) {
    float t = mod(Vv.w, 10.), life = lifeOf(t, s), k = clamp(P.w/life, 0., 1.);
    if (P.w > 50.) { gl_Position = vec4(0.,0.,-2.,1.); gl_PointSize = 0.; vA = 0.; return; }
    if (t < 1.5) { col = mix(vec3(1.,.95,.8), mix(vec3(1.,.6,.16), vec3(.85,.22,.04), smoothstep(.4,1.,k)), smoothstep(.0,.45,k)); size = mix(2.8, .9, k); a = (1.-k)*.8; }
    else if (t < 2.5) { col = vec3(.62,.6,.58); size = mix(3., 16., k); a = .055*sin(k*3.1416)*(1.-k*.4); vSoft = 1.; }
    else if (t < 3.5) { col = mix(vec3(1.,.95,.75), vec3(1.,.5,.15), k); size = mix(2.6, .8, k); a = 1.2*(1.-k); }
    else if (t < 4.5) { col = vec3(1.,.45,.12); size = 2.2; a = .9*(1.-k); }
    else { col = pc; size = mix(2.4, .6, k); a = .8*(1.-k); }
    a *= uFxA;
  } else {
    col = pc*.8; size = .7 + 1.4*s2; a = .2*(.6+.4*sin(uTime*(1.+s)+s2*20.));
  }
  float sz = size + coc*coc*(row >= ${FX_ROWS}. ? 20. : 14.);
  gl_PointSize = sz*uPx/dist;
  float mg = sz/max(size, .3);
  vA = a/(mg*mg)*(1. + .6*coc); // 散焦时总亮度不变（原来越虚越亮，远处/虚焦的灵粒会糊成一团白光）
  vCoc = max(coc, vSoft);
  vCol = col;
  gl_Position = projectionMatrix*mv;
}`;
const PT_FRAG = /* glsl */`
varying vec3 vCol; varying float vA, vCoc, vSoft;
void main(){
  vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q);
  if (r > 1.) discard;
  float core = exp(-r*5.5) + .22*exp(-r*1.8);
  float disc = smoothstep(1.,.78,r)*(.5 + .5*smoothstep(.25,.95,r));
  float soft = exp(-r*2.5);
  float a = mix(mix(core, disc*.55, vCoc), soft, vSoft);
  gl_FragColor = vec4(vCol*a*vA, 1.);
}`;

const RELIEF_VERT = /* glsl */`
uniform sampler2D uDepth; uniform float uDZ, uCamD, uPW, uPH;
varying vec2 vUv;
void main(){
  vUv = uv;
  float d = texture2D(uDepth, uv).r;
  float z = (d-.5)*uDZ; float k = (uCamD - z)/uCamD;
  gl_Position = projectionMatrix * modelViewMatrix * vec4((uv.x-.5)*uPW*k, (uv.y-.5)*uPH*k, z, 1.);
}`;
const RELIEF_FRAG = /* glsl */`
uniform sampler2D uImg, uImg2; uniform vec4 uL[4]; uniform vec3 uLC[4]; uniform float uAsp, uMix, uAlpha, uBlur, uDim;
varying vec2 vUv;
void main(){
  vec3 c = mix(texture2D(uImg, vUv, uBlur).rgb, texture2D(uImg2, vUv, uBlur).rgb, uMix);
  vec2 im = vec2(vUv.x, 1.-vUv.y);
  vec3 add = vec3(0.);
  for (int i=0;i<4;i++){
    vec2 d = (im - uL[i].xy)*vec2(uAsp,1.);
    float g = exp(-dot(d,d)/(uL[i].z*uL[i].z+1e-6))*uL[i].w;
    add += uLC[i]*g;
  }
  c = c*(1.+add*1.3) + add*.06;
  gl_FragColor = vec4(c*(1.-uDim), uAlpha);
}`;
const SPR_VERT = /* glsl */`
uniform vec3 uCenter; uniform vec2 uSize; varying vec2 vUv;
void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(uCenter,1.); mv.xy += position.xy*uSize; gl_Position = projectionMatrix*mv; }`;
const SPR_FRAG = /* glsl */`
uniform float uI, uT, uKind, uSeed; uniform vec3 uColor; varying vec2 vUv;
void main(){
  vec2 q = vUv*2.-1.;
  if (uKind < .5) {
    float y = q.y*.5+.5;
    float wob = (sin(uT*9.+y*5.+uSeed)*.09 + sin(uT*15.3+y*9.+uSeed*2.)*.05)*y;
    float wid = .38*(1.-y*.8)*(.75+.25*sin(y*3.1416)) + .02;
    float x = (q.x - wob)/wid;
    float body = smoothstep(1.,.15,abs(x)) * smoothstep(1.,.62,y) * smoothstep(0.,.14,y);
    float core = smoothstep(1.,.0,abs(x))*smoothstep(.75,.2,y)*smoothstep(0.,.18,y);
    vec3 c = mix(vec3(1.,.5,.12), vec3(1.,.92,.7), core);
    float halo = exp(-dot(q*vec2(1.,.8),q*vec2(1.,.8))*3.)*.25;
    gl_FragColor = vec4((c*body + uColor*halo)*uI, 1.);
  } else {
    float r = dot(q,q); gl_FragColor = vec4(uColor*(exp(-r*4.)+.25*exp(-r*1.2))*uI, 1.);
  }
}`;

// ── 中堂门名：原图里抠出的光字/雾/烟丝三层，贴在浮雕上动起来（加法混合） ──
const GLOW_FRAG = /* glsl */`
uniform sampler2D uG; uniform float uT, uA, uV0, uV1, uDim;
uniform vec4 uC[4]; uniform float uE[4];
varying vec2 vUv;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }
vec2 flow(vec2 p, float t){ return vec2(vn(p+vec2(t*.21,t*.07))-.5, vn(p*1.37+vec2(4.1,-t*.17))-.5); }
vec3 lay(float k, vec2 im){
  float y = (im.y-uV0)/(uV1-uV0);
  if (y < .004 || y > .996 || im.x < 0. || im.x > 1.) return vec3(0.);
  return max(texture2D(uG, vec2(im.x, 1.-(k+y)/3.)).rgb - .004, 0.);
}
float lum(vec3 c){ return dot(c, vec3(.3,.5,.2)); }
void main(){
  vec2 im = vec2(vUv.x, 1.-vUv.y);
  vec3 sum = vec3(0.); float ws = 0.;
  for (int i = 0; i < 4; i++){
    vec4 C = uC[i]; vec2 c = C.xy; float ph = C.z;
    float dw = (im.x-c.x)/.085; float w = exp(-dw*dw);
    if (w < .003) continue;
    float e = uE[i];
    // 字：四扇门同一个节奏、小幅度上下浮；字本身亮度不变，不闪
    vec2 off = vec2(sin(uT*.42)*.0007, sin(uT*.62)*.0026);
    vec3 T = lay(0., c + (im-c-off)) * 1.08;
    // 雾：两层流动、缓慢胀缩，交替（云可以虚实变化）
    float sM = 1. + .055*sin(uT*.37+ph);
    vec2 g = im*vec2(7.,12.);
    vec2 q1 = c + (im-c)/sM + flow(g+ph, uT)*vec2(.03,.016);
    vec2 q2 = c + (im-c)/(sM*1.05) + flow(g*.7+ph*3.1+9., uT*.8)*vec2(.042,.022) + vec2(sin(uT*.23+ph)*.008, 0.);
    float mx = .5 + .5*sin(uT*.29+ph*1.9);
    vec3 M0 = lay(1., im);
    vec3 M = mix(lay(1., q1), lay(1., q2), mx) * (1.06 + .16*sin(uT*.61+ph*1.3));
    // 烟丝、格子受光：位置不动，亮度跟着雾走，再加一层流动的明暗
    float rr = clamp((lum(M)+.004)/(lum(M0)+.004), .35, 2.2);
    float fl = .55 + .9*vn(im*vec2(46.,80.) + vec2(uT*.35, -uT*.9) + ph);
    vec3 D = lay(2., im) * mix(1., rr, .7) * fl;
    // 光点：在雾里慢慢往上飘、闪
    vec2 sp = im*vec2(110.,190.) + vec2(ph*7., uT*1.1);
    vec2 cell = floor(sp); vec2 fc = fract(sp);
    float rnd = h21(cell + ph);
    vec2 sc = vec2(h21(cell+3.1), h21(cell+7.7))*.6 + .2;
    float tw = pow(.5+.5*sin(uT*(1.2+rnd*2.6) + rnd*40.), 6.);
    float star = step(.86, rnd) * tw * exp(-dot(fc-sc, fc-sc)*90.);
    vec3 mc = M0/(lum(M0)+.02);
    vec3 S = star * smoothstep(.015, .12, lum(M0)) * (mc*.6 + .55) * (.9 + C.w*.8);
    sum += (T*e + (M + D)*mix(1., e, .7) + S*e) * w; ws += w;
  }
  sum /= max(ws, 1e-4);
  gl_FragColor = vec4(sum*uA*(1.-uDim), 1.);
}`;
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const pix = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// 2.0：测试用开关（网址加 ?sim=nofloat / nohalf / nowebgl / nofont，可以用逗号连写），用来在任何手机上看降级效果
const SIM_FLAGS = (window.__wxgSim) || {};
// 能力检测结果（自检面板、交接说明里用）
export const CAPS = { webgl2: false, sim: 'off', floatLinear: false, gpu: '', maxTex: 0, notes: [] };
window.__wxgCaps = CAPS;

export async function createSpirit(host) {
  // 2.0：WebGL2 不可用时给出明确原因，而不是让整页卡在“载入中”
  if (SIM_FLAGS.nowebgl) throw Object.assign(new Error('（测试开关）模拟这台手机没有 WebGL2'), { code: 'nowebgl' });
  let R;
  try { R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }); }
  catch (e) { throw Object.assign(new Error('这台手机的浏览器打不开 3D 画面（WebGL2）：' + (e && e.message || e)), { code: 'nowebgl' }); }
  const gl = R.getContext();
  CAPS.webgl2 = true; CAPS.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  try { const di = gl.getExtension('WEBGL_debug_renderer_info'); CAPS.gpu = String(di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 80); } catch (e) { }
  CAPS.floatLinear = !!gl.getExtension('OES_texture_float_linear');
  // 粒子模拟要往浮点纹理里写：能用 32 位就用，不行退 16 位（苹果、部分华为 Mali 只支持这个），都不行就关掉 GPU 粒子
  const rtOK = type => { const rt = new THREE.WebGLRenderTarget(4, 4, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    let ok = false; try { R.setRenderTarget(rt); R.clear(); ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; } catch (e) { } R.setRenderTarget(null); rt.dispose(); return ok; };
  const SIMT = !SIM_FLAGS.nofloat && gl.getExtension('EXT_color_buffer_float') && rtOK(THREE.FloatType) ? THREE.FloatType
    : !SIM_FLAGS.nohalf && (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')) && rtOK(THREE.HalfFloatType) ? THREE.HalfFloatType : null;
  CAPS.sim = SIMT === THREE.FloatType ? 'float32' : SIMT === THREE.HalfFloatType ? 'half16' : 'off';
  let gpuOn = !!SIMT;
  R.setPixelRatio(Math.min(2, devicePixelRatio));
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1; // 只作用于 3D 道具（标准材质），场景浮雕和粒子是自定义着色器、不受影响
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(R.domElement);
  const S = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, .5625, .02, 30);
  cam.position.set(0, 0, CAMD);

  // ── 模拟 ──
  const mkRT = () => new THREE.WebGLRenderTarget(gpuOn ? SIM : 1, gpuOn ? SIM : 1, { type: SIMT || THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  let pA = mkRT(), pB = mkRT(), vA = mkRT(), vB = mkRT();
  const dTex = (arr, w, h) => { const t = new THREE.DataTexture(arr, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  // 2.0：尾巴轨迹要线性插值采样。32 位浮点纹理线性过滤要 OES_texture_float_linear，苹果手机没有 → 采到全黑、灵粒散架/频闪。
  // 没有这个扩展时改用 16 位浮点（WebGL2 里 16 位线性过滤是标配）
  const trailArr = new Float32Array(H * 4), trailH = CAPS.floatLinear ? null : new Uint16Array(H * 4);
  const trailTex = trailH ? (() => { const t = new THREE.DataTexture(trailH, H, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; })() : dTex(trailArr, H, 1);
  trailTex.magFilter = trailTex.minFilter = THREE.LinearFilter;
  const trailSync = () => { if (trailH) for (let i = 0; i < trailArr.length; i++) trailH[i] = THREE.DataUtils.toHalfFloat(trailArr[i]); trailTex.needsUpdate = true; };
  const shapeP = new Float32Array(N * 4), shapeN = new Float32Array(N * 4);
  const shapePT = dTex(shapeP, SIM, SIM), shapeNT = dTex(shapeN, SIM, SIM);
  const em = Array.from({ length: NE }, () => new THREE.Vector4()), emP = Array.from({ length: NE }, () => new THREE.Vector4()), emV = Array.from({ length: NE }, () => V3());
  const U = {
    uPos: { value: null }, uVel: { value: null }, uTrail: { value: trailTex }, uShape: { value: shapePT },
    uTime: { value: 0 }, uDt: { value: .016 }, uForm: { value: 0 }, uStag: { value: .7 }, uBodyR: { value: .05 }, uBreath: { value: 0 },
    uSpin: { value: .6 }, uTwist: { value: 9 }, uLen: { value: .5 }, uCurlA: { value: .25 }, uCurlF: { value: 6 }, uK: { value: 55 }, uDamp: { value: .5 }, uLock: { value: .45 }, uIdle: { value: 0 },
    uEm: { value: em }, uEmP: { value: emP }, uEmV: { value: emV }, uBMin: { value: V3(-.7, -1.15, -.2) }, uBMax: { value: V3(.7, 1.15, 1.3) }, uReset: { value: 1 },
  };
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const velMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: VEL_FRAG });
  const posMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: POS_FRAG });
  const simScene = new THREE.Scene(), simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), velMat); simScene.add(quad);
  // 初值：全部粒子位置 0，特效粒子"已死"
  {
    const p0 = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const row = Math.floor(i / SIM);
      if (row >= FX_ROWS) p0.set([(Math.random() - .5) * 1.3, (Math.random() - .5) * 2.2, Math.random() * 1.4 - .2, 0], i * 4);
      else if (row >= BODY_ROWS) p0.set([0, 0, -50, 99], i * 4);
    }
    const t = dTex(p0, SIM, SIM), z = dTex(new Float32Array(N * 4), SIM, SIM);
    const cp = new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
    quad.material = cp;
    if (gpuOn) { for (const rt of [pA, pB]) { R.setRenderTarget(rt); R.render(simScene, simCam); }
    cp.uniforms.t.value = z; for (const rt of [vA, vB]) { R.setRenderTarget(rt); R.render(simScene, simCam); } }
    R.setRenderTarget(null); quad.material = velMat; cp.dispose(); t.dispose(); z.dispose();
  }

  // ── 粒子渲染 ──
  const ref = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { ref[i * 2] = (i % SIM + .5) / SIM; ref[i * 2 + 1] = (Math.floor(i / SIM) + .5) / SIM; }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  pg.setAttribute('ref', new THREE.BufferAttribute(ref, 2));
  const PU = {
    uPos: { value: null }, uVel: { value: null }, uShape: { value: shapePT }, uShapeN: { value: shapeNT }, uPx: { value: 1 }, uFocus: { value: CAMD }, uForm: U.uForm, uStag: U.uStag, uTime: U.uTime,
    uIdle: U.uIdle, uDensK: { value: 1 }, uPulse: { value: 0 }, uGlowK: { value: 1 }, uTwinkle: { value: .3 }, uBodyA: { value: .6 }, uFxA: { value: 1 }, uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() },
  };
  const points = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: PU, vertexShader: PT_VERT, fragmentShader: PT_FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false; points.renderOrder = 3; S.add(points);
  // 2.0：GPU 粒子不可用时的替身：一团跟着灵粒头部走的柔光（DOM），引导作用还在
  const fbGlow = document.createElement('div'); fbGlow.className = 'spiritFb'; host.appendChild(fbGlow);
  function gpuOff(why) { if (!gpuOn && points.visible === false) return; gpuOn = false; points.visible = false; fbGlow.classList.add('on'); CAPS.sim = 'off'; CAPS.notes.push(why); console.warn('[问心阁] 关掉 GPU 粒子：' + why); }
  if (!gpuOn) gpuOff('这台手机不支持往浮点纹理里写');

  // ── 浮雕场景 ──
  const LT = { uL: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, .1, 0)) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Color(1, .7, .4)) } };
  const RG = new THREE.PlaneGeometry(1, 1, 220, 392);
  const mkRelief = top => {
    const U2 = { uImg: { value: null }, uImg2: { value: null }, uMix: { value: 0 }, uAlpha: { value: 1 }, uBlur: { value: 0 }, uDim: RD, uDepth: { value: null }, uDZ: { value: DZ }, uCamD: { value: CAMD }, uPW: { value: 1 }, uPH: { value: PH }, uAsp: { value: .56 }, uL: LT.uL, uLC: LT.uLC };
    const m = new THREE.Mesh(RG, new THREE.ShaderMaterial({ uniforms: U2, vertexShader: RELIEF_VERT, fragmentShader: RELIEF_FRAG, transparent: top, depthTest: !top }));
    m.frustumCulled = false; m.renderOrder = top ? 1 : -1; m.visible = !top; S.add(m); return { m, U: U2 };
  };
  const RD = { value: 0 }, RB = { value: 0 };
  const RA = mkRelief(false), RBm = mkRelief(true);
  const relief = RA.m, RU = RA.U; RU.uBlur = RB; RBm.U.uBlur = RB;

  // ── 3D 道具层：环境反射 + 主光（投影）+ 轮廓光 + 补光 ──
  const props = new THREE.Group(); S.add(props);
  const hemi = new THREE.HemisphereLight(0xffe8c8, 0x30200f, 1.1); S.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(-.9, 1.8, 2.4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: .2, far: 7 }); key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.radius = 4;
  S.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffc890, 1.6); rim.position.set(1.4, .9, -1.2); S.add(rim);
  const warm = new THREE.PointLight(0xffb060, 0, 2.5, 1.6); S.add(warm);
  {
    const es = new THREE.Scene();
    const sg = new THREE.SphereGeometry(5, 32, 16), col = [];
    const pa = sg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const y = pa.getY(i) / 5; const t = Math.max(0, y); const b = Math.max(0, -y); col.push(.55 + t * .9, .42 + t * .6, .28 + t * .35 - b * .2); }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pan = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    pan(-2.5, 3, 2, 2.5, 1.5, 0xfff2d8); pan(3, 1, -1, 1, 3, 0xffb070); pan(0, -1, 3.5, 3, .6, 0x8a6040);
    const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(es, .04).texture; pm.dispose();
  }
  // ── 道具光环境方案（第九轮试验）：A 现在 / B 场景取光 / C 窗边侧光 / D 烛光 / E 顶光轮廓 / F 阴天柔光 ──
  const baseEnv = S.environment;
  const spot = new THREE.SpotLight(0xfff0dc, 0, 4, .5, .7, 1.4); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0006; S.add(spot, spot.target);
  const cand = new THREE.PointLight(0xff9a48, 0, 1.6, 2); cand.castShadow = true; cand.shadow.mapSize.set(512, 512); cand.shadow.bias = -.002; S.add(cand);
  let lookFl = null, sceneEnv = null;
  function envFromScene() {
    const im = RU.uImg.value && RU.uImg.value.image; if (!im) return baseEnv;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
    g.filter = 'blur(6px)'; g.drawImage(im, 0, 0, 128, 128); g.save(); g.translate(256, 0); g.scale(-1, 1); g.drawImage(im, 0, 0, 128, 128); g.restore();
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(R); const e = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
    // 主光颜色取画面亮部的平均色
    const d = g.getImageData(0, 0, 256, 128).data; let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; if (l > 420) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } }
    e.userData = { key: n ? new THREE.Color(r / n / 255, gg / n / 255, b / n / 255) : new THREE.Color(1, .94, .86) };
    return e;
  }
  function lightLook(n, P, o2) {
    onFrame.delete(lookFl); lookFl = null; spot.intensity = 0; cand.intensity = 0; S.environment = baseEnv; key.shadow.radius = 4; key.castShadow = true;
    const at = P || V3(0, 0, .8);
    key.target.position.copy(at);
    if (n === 'B') { sceneEnv?.dispose?.(); sceneEnv = envFromScene(); S.environment = sceneEnv;
      rig({ keyI: 2.2, keyPos: [at.x - .9, at.y + 1.4, at.z + 1.6], rimI: 1.1, hemiI: .45, env: 2.4, exp: 1.08 }); key.color.copy(sceneEnv.userData?.key || key.color); rim.color.copy(key.color).lerp(new THREE.Color(1, 1, 1), .2); hemi.color.copy(key.color); }
    else if (n === 'C') rig({ key: '#fff3df', keyI: 4.4, keyPos: [at.x - 2.4, at.y + 1.1, at.z + .6], rim: '#a9bbe0', rimI: .55, hemi: '#cdd5ea', hemiI: .32, ground: '#140e07', env: .4, exp: 1.02 });
    else if (n === 'D') { rig({ keyI: .3, rim: '#ff9850', rimI: .6, hemi: '#6a4630', hemiI: .4, ground: '#0a0604', env: .3, exp: 1.18 });
      cand.position.copy(o2 || at.clone().add(V3(-.5, -.05, .1))); cand.position.z = Math.max(cand.position.z, at.z + .15); cand.distance = 3.2; cand.decay = 1.6; const t0 = clock; lookFl = () => { const t = clock - t0; cand.intensity = 5.5 + Math.sin(t * 13) * .25 + Math.sin(t * 7.3) * .35 + Math.sin(t * 23) * .12; }; onFrame.add(lookFl); }
    else if (n === 'E') { rig({ keyI: .35, rim: '#ffe0b0', rimI: 4.2, hemi: '#3a3040', hemiI: .25, ground: '#08060a', env: .35, exp: 1.08 }); rim.position.set(at.x + .6, at.y + .8, at.z - 1.6);
      spot.position.copy(at).add(V3(.05, 1.5, .25)); spot.target.position.copy(at); spot.intensity = 9; spot.angle = .32; spot.penumbra = .8; }
    else if (n === 'F') { rig({ key: '#f4f2ee', keyI: .9, keyPos: [at.x - .4, at.y + 2.2, at.z + 1.4], rim: '#e8ecf4', rimI: .35, hemi: '#f0ece6', hemiI: 1.7, ground: '#3a3026', env: 1.5, exp: 1.0 }); key.shadow.radius = 14; }
  }
  function rig(o = {}) {
    if (o.key) key.color.set(o.key); if (o.keyI != null) key.intensity = o.keyI; if (o.keyPos) key.position.set(...o.keyPos);
    if (o.rim) rim.color.set(o.rim); if (o.rimI != null) rim.intensity = o.rimI;
    if (o.hemi) hemi.color.set(o.hemi); if (o.hemiI != null) hemi.intensity = o.hemiI; if (o.ground) hemi.groundColor.set(o.ground);
    if (o.env != null) S.environmentIntensity = o.env; if (o.exp != null) R.toneMappingExposure = o.exp;
  }
  // 影子接收面：贴着桌面（图上 u,v 处），只显示影子
  function catcher(u, v, size = 1.2, op = .5) {
    const p = at(u, v), n = V3(0, 1, .25).normalize();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity: op, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.position.copy(p); m.quaternion.setFromUnitVectors(V3(0, 0, 1), n); props.add(m); return m;
  }
  // ── 火焰 / 光晕 精灵 ──
  const sprites = [];
  function sprite(kind, color = '#ffb060') {
    const u = { uCenter: { value: V3() }, uSize: { value: new THREE.Vector2(.02, .04) }, uI: { value: 0 }, uT: U.uTime, uKind: { value: kind }, uSeed: { value: Math.random() * 10 }, uColor: { value: new THREE.Color(color) } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: u, vertexShader: SPR_VERT, fragmentShader: SPR_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; m.renderOrder = 4; S.add(m);
    const o = { u, mesh: m, set pos(v) { u.uCenter.value.copy(v); }, get pos() { return u.uCenter.value; }, set i(v) { u.uI.value = v; }, get i() { return u.uI.value; }, size(w, h) { u.uSize.value.set(w, h); }, remove() { S.remove(m); } };
    sprites.push(o); return o;
  }

  // 中堂门名层：src = 三层打包图（字/雾/细节，上下叠），v0..v1 = 图上竖向范围；doors=[[u,v,相位,星光]]
  function glow(src, cfg) {
    return new Promise(ok => new THREE.TextureLoader().load(src, t => {  // 2.0：失败时见下方 onError，返回一个什么都不做的空层
      t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
      const pad = .03, a = 1 - cfg.v1 - pad, b = 1 - cfg.v0 + pad;
      const gg = new THREE.PlaneGeometry(1, 1, 200, 60); const uv = gg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, a + (b - a) * uv.getY(i));
      const E4 = [1, 1, 1, 1];
      const u = { uG: { value: t }, uT: { value: 0 }, uA: { value: 0 }, uV0: { value: cfg.v0 }, uV1: { value: cfg.v1 }, uDim: RD,
        uC: { value: cfg.doors.map(d => new THREE.Vector4(d[0], d[1], d[2] ?? 0, d[3] ? 1 : 0)) }, uE: { value: E4.slice() },
        uDepth: { value: RU.uDepth.value }, uDZ: { value: DZ }, uCamD: { value: CAMD }, uPW: { value: RU.uPW.value }, uPH: { value: PH } };
      const m = new THREE.Mesh(gg, new THREE.ShaderMaterial({ uniforms: u, vertexShader: RELIEF_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.frustumCulled = false; m.renderOrder = 0; S.add(m);
      let aim = 1, rate = 1 / 1.2, eAim = E4.slice(), t0 = Math.random() * 50;
      const f = (dt) => {
        u.uT.value = clock + t0;
        const da = aim - u.uA.value; u.uA.value += Math.sign(da) * Math.min(Math.abs(da), dt * rate);
        for (let i = 0; i < 4; i++) u.uE.value[i] += (eAim[i] - u.uE.value[i]) * Math.min(1, dt * 3);
      };
      onFrame.add(f);
      ok({
        u, mesh: m,
        set alpha(v) { aim = v; },
        emph(list) { eAim = list.slice(); },
        remove(fade = .6) { aim = 0; rate = 1 / Math.max(.05, fade); setTimeout(() => { onFrame.delete(f); S.remove(m); gg.dispose(); m.material.dispose(); t.dispose(); }, fade * 1000 / TS + 120); },
      });
    }, undefined, () => { console.warn('[问心阁] 门名层没载到', src); ok({ u: {}, mesh: null, set alpha(v) { }, emph() { }, remove() { } }); }));
  }

  // ── 场景 ──
  const tl = new THREE.TextureLoader();
  // 2.0：图片加载失败或卡住（弱网），15 秒后用一张占位图顶上，流程不会停
  const blankTex = () => { const t = new THREE.DataTexture(new Uint8Array([8, 6, 10, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
  const tex = src => new Promise(ok => { let done = false; const fin = t => { if (done) return; done = true; t.colorSpace = THREE.NoColorSpace; ok(t); };
    tl.load(src, fin, undefined, e => { console.warn('[问心阁] 图片没载到', src); fin(blankTex()); }); setTimeout(() => { if (!done) console.warn('[问心阁] 图片超时', src); fin(blankTex()); }, 15000); });
  let sc = null; // {iw, ih, PW, depth:{w,h,data}}
  const held = new Set();
  const drop = t => { if (t && !held.has(t)) t.dispose(); };
  const fill = (R2, img, dT, ns) => { R2.U.uImg.value = img; R2.U.uImg2.value = img; R2.U.uMix.value = 0; R2.U.uDepth.value = dT; R2.U.uPW.value = ns.PW; R2.U.uAsp.value = ns.w / ns.h; };
  let sceneTok = 0;
  async function setScene(cfg, o = {}) {
    const tk = ++sceneTok;
    const [img, dImg] = await Promise.all([tex(cfg.img), loadImg(cfg.depth).catch(() => { const c = document.createElement('canvas'); c.width = c.height = 4; return c; })]);
    const dT = await tex(cfg.depth);
    if (tk !== sceneTok) { img.dispose(); dT.dispose(); return; }
    const dp = pix(dImg);
    const ns = { ...cfg, PW: PH * cfg.w / cfg.h, dp };
    const old = [RU.uImg.value, RU.uImg2.value, RU.uDepth.value];
    if (!o.keepLights) LT.uL.value.forEach(l => l.w = 0);
    if (!o.keepSprites) sprites.splice(0).forEach(s => s.remove());
    sc = ns;
    U.uBMin.value.set(-sc.PW / 2, -1.15, -.2); U.uBMax.value.set(sc.PW / 2, 1.15, 1.3);
    if (o.fade && old[0]) {
      fill(RBm, img, dT, ns); RBm.U.uAlpha.value = 0; RBm.m.visible = true;
      resize();
      await tween(o.fade, k => RBm.U.uAlpha.value = k);
      if (tk !== sceneTok) return;
      fill(RA, img, dT, ns); RBm.m.visible = false;
    } else { fill(RA, img, dT, ns); resize(); }
    new Set(old).forEach(t => t !== img && t !== dT && drop(t));
  }
  // 同一构图换图（表情、开门）：深度不变，淡入
  async function setImage(src, dur = .5) {
    const t = await tex(src), prev = [RU.uImg.value, RU.uImg2.value];
    RU.uImg2.value = t; RU.uMix.value = 0;
    await tween(dur, k => RU.uMix.value = k);
    if (RU.uImg2.value !== t) return;
    RU.uImg.value = t; RU.uMix.value = 0;
    new Set(prev).forEach(x => x !== t && drop(x));
  }
  function depthAt(u, v) {
    const d = sc.dp, x = Math.min(d.width - 1, Math.max(0, Math.round(u * (d.width - 1)))), y = Math.min(d.height - 1, Math.max(0, Math.round(v * (d.height - 1))));
    return d.data[(y * d.width + x) * 4] / 255;
  }
  // 图上 (u,v) 处的表面位置，dz = 朝镜头抬出
  function at(u, v, dz = 0, dOverride) {
    const d = dOverride ?? depthAt(u, v), z = (d - .5) * DZ, k = (CAMD - z) / CAMD;
    const p = V3((u - .5) * sc.PW * k, (.5 - v) * PH * k, z);
    if (dz) { const dir = V3().subVectors(cam.position, p).normalize(); p.addScaledVector(dir, dz); }
    return p;
  }
  // 浮在半空中：给定图上位置和离镜头的距离
  function air(u, v, z) { const k = (CAMD - z) / CAMD; return V3((u - .5) * sc.PW * k, (.5 - v) * PH * k, z); }
  function uvOf(p) { const k = (CAMD - p.z) / CAMD; return [p.x / (sc.PW * k) + .5, .5 - p.y / (PH * k)]; }
  let kickV = 0;
  function light(i, u, v, r, I, color) { const l = LT.uL.value[i]; l.set(u, v, r, I); if (color) LT.uLC.value[i].set(color); }
  function lightI(i, I) { LT.uL.value[i].w = I; }

  // ── 性格 ──
  let per = PERSONA.gold;
  function persona(p) {
    per = typeof p === 'string' ? PERSONA[p] : p;
    PU.uC0.value.set(per.pal[0]); PU.uC1.value.set(per.pal[1]); PU.uC2.value.set(per.pal[2]);
    Object.assign(base, { bodyR: per.bodyR, len: per.len, spin: per.spin, twist: per.twist, curlA: per.curlA, curlF: per.curlF, k: per.k, damp: per.damp });
    PU.uTwinkle.value = per.twinkle;
  }
  const base = {};

  // ── 头部（CPU）──
  const head = { p: V3(0, -1.4, 1.1), v: V3(), goal: V3(0, -1.4, 1.1), k: 6, c: 3.2, wander: .03, wf: .5, swim: 0, maxV: 1.6 };
  const hist = Array.from({ length: H }, () => head.p.clone());
  let histAcc = 0;
  function go(p, o = {}) { head.goal.copy(p); head.k = o.k ?? 6; head.c = o.c ?? 3.2; head.wander = o.wander ?? per.wander; head.wf = o.wf ?? per.wf; head.swim = o.swim ?? per.swim; head.maxV = o.maxV ?? 1.6; }
  function place(p) { head.p.copy(p); head.v.set(0, 0, 0); head.goal.copy(p); hist.forEach(h => h.copy(p)); U.uReset.value = 1; }

  // ── 形状 ──
  let shapeFn = null, shapeDirty = false;
  function shape(fn) { // fn(P, N) → count ；null = 取消
    shapeP.fill(0); shapeN.fill(0);
    shapeFn = fn; if (fn) fn(shapeP, shapeN); shapeDirty = true;
  }
  function reshape() { if (shapeFn) { shapeFn(shapeP, shapeN); shapeDirty = true; } }

  // ── 发射器 ──
  const TYPES = { flame: 1, smoke: 2, spark: 3, ember: 4, mote: 5 };
  function emit(i, type, pos, o = {}) {
    em[i].set(pos.x, pos.y, pos.z, type ? TYPES[type] : 0);
    emP[i].set(o.rate ?? 1, o.spread ?? .005, o.speed ?? .4, 0);
    emV[i].copy(o.vel || V3());
  }
  function burst(i, type, pos, o = {}) { emit(i, type, pos, { rate: 6, ...o }); burstT[i] = o.dur ?? .06; }
  const burstT = new Array(NE).fill(0);

  // ── 补间 ──
  const tweens = new Set();
  function tween(dur, fn, ease = e => e < .5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2) {
    return new Promise(res => { tweens.add({ t: 0, dur: Math.max(.001, dur), fn, ease, res }); });
  }
  function formTo(v, dur = 1.4) { const a = U.uForm.value; return tween(dur, k => U.uForm.value = a + (v - a) * k, e => e); }
  let clock = 0;
  const waits = new Set();
  const wait = sec => new Promise(res => waits.add({ at: clock + sec, res }));

  // ── 输入 / 镜头 ──
  const look = { x: 0, y: 0, tx: 0, ty: 0 }; let drag = null;
  host.addEventListener('pointerdown', e => { if (lookLock) return; drag = { x: e.clientX, y: e.clientY, lx: look.tx, ly: look.ty, moved: 0 }; audio.resume(); });
  addEventListener('pointermove', e => { if (!drag) return; const w = host.clientWidth; look.tx = Math.max(-1, Math.min(1, drag.lx + (e.clientX - drag.x) / w * 2.4)); look.ty = Math.max(-1, Math.min(1, drag.ly + (e.clientY - drag.y) / w * 2.4)); drag.moved = Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); });
  addEventListener('pointerup', e => { if (drag && drag.moved < 8) tapListeners.forEach(f => f(e)); drag = null; });
  // 陀螺仪：相对"拿手机的姿势"算倾斜（基准慢慢跟上），所以怎么拿都有视差；iOS 要在第一次点屏幕时请求授权
  // 基准跟得很慢（约 20 秒），所以来回转手机时画面一直跟着转；换个姿势拿久了才慢慢回中
  let gBase = null, gyroOn = 0;
  // 陀螺仪自检：页面嵌在别的网页里时（比如 Claude 的预览框），iOS 只有外层网页允许才给陀螺仪数据
  const GY = { perm: typeof (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) === 'function' ? '待请求' : '不需要', n: 0, nul: 0, framed: (() => { try { return window.top !== window; } catch (e) { return true; } })(), err: '' };
  addEventListener('deviceorientation', e => {
    if (e.gamma == null) { GY.nul++; return; }
    GY.n++;
    if (drag) return;
    let g = e.gamma, b = e.beta; const o = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    if (o === 90) [g, b] = [b, -g]; else if (o === -90 || o === 270) [g, b] = [-b, g];
    if (!gBase || clock - gyroOn > 2) gBase = { g, b };
    gyroOn = clock;
    gBase.g += (g - gBase.g) * .0009; gBase.b += (b - gBase.b) * .0009;
    look.tx = Math.max(-1.25, Math.min(1.25, (g - gBase.g) / 11)); look.ty = Math.max(-1.1, Math.min(1.1, (b - gBase.b) / 13));
  });
  // 2.0：苹果要在点按里同时请求"方向"和"加速度"两项授权，掷圣杯的摇一摇靠加速度
  const askPerm = (Ev, set) => { if (Ev && typeof Ev.requestPermission === 'function') { set('请求中'); try { Ev.requestPermission().then(r => set(r === 'granted' ? '已允许' : '被拒绝（' + r + '）')).catch(e => { set('请求失败'); GY.err = String(e && e.message || e).slice(0, 80); }); } catch (e) { set('请求失败'); } } };
  const askGyro = () => { removeEventListener('touchend', askGyro); askPerm(window.DeviceOrientationEvent, v => GY.perm = v); askPerm(window.DeviceMotionEvent, v => window.__wxgMotion = v); };
  window.__wxgAskMotion = () => new Promise(res => { const D = window.DeviceMotionEvent; if (!D || typeof D.requestPermission !== 'function') return res(!!D); try { D.requestPermission().then(r => { window.__wxgMotion = r === 'granted' ? '已允许' : '被拒绝（' + r + '）'; res(r === 'granted'); }).catch(() => { window.__wxgMotion = '请求失败'; res(false); }); } catch (e) { res(false); } });
  addEventListener('touchend', askGyro);
  const tapListeners = new Set(); let lookLock = false;
  function tapOr(sec) { return new Promise(res => { let done = false; const f = () => { if (done) return; done = true; tapListeners.delete(f); res('tap'); }; tapListeners.add(f); wait(sec).then(() => { if (!done) { done = true; tapListeners.delete(f); res('auto'); } }); }); }

  // 提示圈（屏幕上的位置跟随世界坐标）
  const hintEl = document.createElement('div'); hintEl.className = 'hint'; host.appendChild(hintEl);
  let hintP = null;
  function hint(p, label = '') { hintP = p ? p.clone() : null; hintEl.innerHTML = label ? `<span>${label}</span>` : ''; hintEl.classList.toggle('on', !!p); }
  function project(p) { const v = p.clone().project(cam); return { x: (v.x * .5 + .5) * host.clientWidth, y: (-v.y * .5 + .5) * host.clientHeight }; }

  function resize() {
    if (!sc) return;
    const w = host.clientWidth, h = host.clientHeight;
    R.setSize(w, h, false); R.domElement.style.width = w + 'px'; R.domElement.style.height = h + 'px';
    cam.aspect = w / h;
    const need = Math.max(1, cam.aspect / (sc.w / sc.h)) * OVER;
    cam.fov = 2 * Math.atan(Math.tan(FOV / 2 * Math.PI / 180) / need) * 180 / Math.PI;
    cam.updateProjectionMatrix();
    pxBase = (h * R.getPixelRatio() / (2 * Math.tan(cam.fov / 2 * Math.PI / 180))) * (PH / 1088); PU.uPx.value = pxBase * view.z;
  }
  new ResizeObserver(resize).observe(host);

  const mirrors = new Set(); let mirN = 0; // 毛玻璃面板用：把画面缩小复制到 2D 画布（CSS 再模糊），不依赖 backdrop-filter
  let pxBase = 1, shakeA = 0, lookK = 1; const view = { u: .5, v: .5, z: 1 }; const onFrame = new Set();
  function viewTo(u, v, z, dur = 1.6, ease) { const a = { ...view }; return tween(dur, k => { view.u = a.u + (u - a.u) * k; view.v = a.v + (v - a.v) * k; view.z = a.z + (z - a.z) * k; }, ease); }
  // ── 主循环 ──
  let last = performance.now(), heartT = 0;
  const _a = V3(), _n = V3();
  let frameErr = 0;
  function frame(now) {
    // 2.0：先排好下一帧。原来出一次错，循环就永远停了，所有等待（补间、点击）都不再往下走 → 整个页面"卡住"
    requestAnimationFrame(frame);
    try { frameBody(now); } catch (e) {
      frameErr++; if (frameErr < 4) console.error('[问心阁] 帧循环出错', e);
      if (frameErr === 3 && gpuOn) gpuOff('帧循环连续出错：' + (e && e.message || e));
    }
  }
  function frameBody(now) {
    const rdt = Math.min(.05, (now - last) / 1000) * TS; last = now;
    let rem = rdt;
    if (sc) while (rem > 1e-5) {
      const dt = Math.min(1 / 60, rem); rem -= dt; clock += dt;
      // 补间、等待
      for (const tw of [...tweens]) { tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.ease(k)); if (k >= 1) { tweens.delete(tw); tw.res(); } }
      for (const w of [...waits]) if (clock >= w.at) { waits.delete(w); w.res(); }
      if (shapeFn && shapeFn.live) reshape();
      // 头部：带阻尼的弹簧 + 游走
      const t = clock;
      _n.set(Math.sin(t * 1.3 * head.wf + 1) + .5 * Math.sin(t * 2.9 * head.wf), Math.sin(t * 1.1 * head.wf + 2) + .5 * Math.sin(t * 2.3 * head.wf + 4), Math.sin(t * .9 * head.wf + 3)).multiplyScalar(head.wander);
      if (head.swim) { const sv = V3(-head.v.y, head.v.x, 0); if (sv.lengthSq() > 1e-6) _n.addScaledVector(sv.normalize(), Math.sin(t * 7) * head.swim); }
      _a.subVectors(head.goal, head.p).add(_n).multiplyScalar(head.k).addScaledVector(head.v, -head.c);
      head.v.addScaledVector(_a, dt); if (head.v.length() > head.maxV) head.v.setLength(head.maxV);
      head.p.addScaledVector(head.v, dt);
      histAcc += dt;
      while (histAcc >= 1 / 90) { histAcc -= 1 / 90; hist.pop(); hist.unshift(head.p.clone()); }
      if (gpuOn && rem < 1e-5) { for (let i = 0; i < H; i++) trailArr.set([hist[i].x, hist[i].y, hist[i].z, 1], i * 4); trailSync(); } // 每帧只在最后一个子步更新一次
      // 头停住了：轨迹总长很短 → 身体盘起来
      { let pl = 0; const nu = Math.min(H - 1, Math.ceil(H * U.uLen.value)); for (let i = 1; i <= nu; i++) pl += hist[i].distanceTo(hist[i - 1]);
        const it = 1 - Math.min(1, Math.max(0, (pl - .05) / .17)); U.uIdle.value += (it - U.uIdle.value) * Math.min(1, dt * 1.6); }
      // 呼吸 + 心跳（两下一组）
      heartT += dt; const hb = heartT % 1.7;
      kickV *= Math.exp(-dt * 4);
      PU.uPulse.value = .35 * Math.exp(-Math.pow((hb - .05) / .05, 2)) + .22 * Math.exp(-Math.pow((hb - .28) / .06, 2)) + kickV;
      U.uBreath.value = .14 * Math.sin(t * 1.25);
      Object.entries(base).forEach(([k, v]) => { const key = 'u' + k[0].toUpperCase() + k.slice(1); if (U[key]) U[key].value = v * (mod[k] ?? 1); });
      for (let i = 0; i < NE; i++) if (burstT[i] > 0) { burstT[i] -= dt; if (burstT[i] <= 0) emP[i].x = 0; }
      if (shapeDirty) { shapePT.needsUpdate = true; shapeNT.needsUpdate = true; shapeDirty = false; }
      // 模拟两步
      U.uTime.value = clock; U.uDt.value = dt;
      if (gpuOn) {
        U.uPos.value = pA.texture; U.uVel.value = vA.texture;
        quad.material = velMat; R.setRenderTarget(vB); R.render(simScene, simCam);
        U.uVel.value = vB.texture; quad.material = posMat; R.setRenderTarget(pB); R.render(simScene, simCam);
        R.setRenderTarget(null);
        [pA, pB] = [pB, pA]; [vA, vB] = [vB, vA];
      }
      U.uReset.value = 0;
    }
    if (sc) {
      // 镜头：轻漂 + 拖动
      const drift = clock - gyroOn < 1.5 ? .15 : 1; // 有陀螺仪时自动漂移让位给手机
      // 没有陀螺仪数据时，镜头自己缓缓环顾（幅度够大才看得出深度），手指拖动也能看
      look.x += (look.tx + (Math.sin(clock * .31) * .62 + Math.sin(clock * .13 + 2) * .18) * drift - look.x) * Math.min(1, rdt * 4);
      look.y += (look.ty + Math.sin(clock * .23 + 1) * .34 * drift - look.y) * Math.min(1, rdt * 4);
      shakeA *= Math.exp(-rdt * 7);
      const sx = (Math.random() - .5) * shakeA, sy = (Math.random() - .5) * shakeA;
      cam.position.set(look.x * LX * lookK + sx, -look.y * LY * lookK + sy, CAMD); cam.lookAt(look.x * LX * .15 * lookK + sx * .5, -look.y * LY * .15 * lookK + sy * .5, 0);
      const W = host.clientWidth, Hh = host.clientHeight, z = view.z;
      if (z > 1.0005) { const fw = W * z, fh = Hh * z; cam.setViewOffset(fw, fh, Math.min(fw - W, Math.max(0, view.u * fw - W / 2)), Math.min(fh - Hh, Math.max(0, view.v * fh - Hh / 2)), W, Hh); }
      else if (cam.view && cam.view.enabled) cam.clearViewOffset();
      PU.uPx.value = pxBase * z;
      densUpdate(rdt);
      // 灵粒自动回来：某段仪式把它淡出后，3 秒没人再管它，就慢慢亮回来（不然后面的场景里一直看不见）
      if (!Number.isFinite(head.p.x + head.p.y + head.p.z)) { head.p.copy(head.goal); head.v.set(0, 0, 0); }
      bodyT += rdt; if (bodyT > 3 && U.uForm.value < .02 && PU.uBodyA.value < .55) PU.uBodyA.value += (.6 - PU.uBodyA.value) * Math.min(1, rdt * .9);
      if (onFrame.size) onFrame.forEach(f => f(rdt, clock));
      PU.uPos.value = pA.texture; PU.uVel.value = vA.texture;
      PU.uFocus.value = cam.position.distanceTo(focusP || head.p);
      R.render(S, cam);
      if (mirrors.size && (++mirN % 3 === 0)) mirrors.forEach(c => { if (!c.isConnected) { mirrors.delete(c); return; } const g = c.getContext('2d'); g.drawImage(R.domElement, 0, 0, c.width, c.height); });
      if (hintP) { const q = project(hintP); hintEl.style.transform = `translate(${q.x}px,${q.y}px)`; }
      if (!gpuOn) { const q = project(head.p); fbGlow.style.transform = `translate(${q.x}px,${q.y}px)`; fbGlow.style.opacity = Math.min(1, PU.uBodyA.value * 1.4 * (1 - U.uForm.value * .6)).toFixed(2); fbGlow.style.setProperty('--c', '#' + PU.uC1.value.getHexString()); }
    }
  }
  requestAnimationFrame(frame);
  let focusP = null;
  const mod = {};
  // 灵粒自动曝光：按身体在屏幕上铺开的面积估算粒子叠了几层，叠得越密每颗越暗（不会聚成一团白光）
  const _pv = V3(), _pw = V3(); let ovl = 0, bodyT = 0;
  function densUpdate(dt) {
    const W = host.clientWidth, Hh = host.clientHeight; if (!W) return;
    const nu = Math.min(H - 1, Math.ceil(H * U.uLen.value));
    let L = 0, px = 0, py = 0;
    for (let i = 0; i <= nu; i += 4) { _pv.copy(hist[i]).project(cam); const x = (_pv.x * .5 + .5) * W, y = (-_pv.y * .5 + .5) * Hh; if (i) L += Math.hypot(x - px, y - py); px = x; py = y; }
    _pv.copy(head.p).project(cam); _pw.copy(head.p); _pw.x += .1; _pw.project(cam);
    const ppu = Math.abs(_pw.x - _pv.x) * .5 * W / .1; // 每单位多少像素
    const idle = U.uIdle.value, Le = L + (.55 * ppu - L) * idle;
    const r = U.uBodyR.value * 1.1 * ppu * (1 + .35 * idle);
    const A = Le * 2 * r + Math.PI * r * r + 1;
    const dist = cam.position.distanceTo(head.p) || 1, d = 1.9 * PU.uPx.value / dist;
    ovl = NB * .5 * d * d / A;
    const k = Math.min(1, Math.max(.2, 2.8 / ovl));
    if (!Number.isFinite(PU.uDensK.value)) PU.uDensK.value = 1;
    if (Number.isFinite(k)) PU.uDensK.value += (k - PU.uDensK.value) * Math.min(1, dt * 5);
  }

  // ── 声音（代码合成）──
  const audio = (() => {
    let ctx = null;
    const C = () => ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)());
    const noise = (dur) => { const c = C(), b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
    return {
      resume() { try { C().resume(); } catch (e) { } },
      knock(v = 1) { try { const c = C(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(70, t + .09); g.gain.setValueAtTime(.55 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .2); const n = noise(.06), f = c.createBiquadFilter(), g2 = c.createGain(); f.type = 'bandpass'; f.frequency.value = 900; g2.gain.setValueAtTime(.35 * v, t); g2.gain.exponentialRampToValueAtTime(.001, t + .05); n.connect(f).connect(g2).connect(c.destination); n.start(t); } catch (e) { } },
      strike() { try { const c = C(), t = c.currentTime, n = noise(.25), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(1200, t + .2); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.4, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + .22); n.connect(f).connect(g).connect(c.destination); n.start(t); } catch (e) { } },
      whoosh(d = .6) { try { const c = C(), t = c.currentTime, n = noise(d), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + d * .5); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.18, t + d * .3); g.gain.exponentialRampToValueAtTime(.001, t + d); n.connect(f).connect(g).connect(c.destination); n.start(t); } catch (e) { } },
      chime() { try { const c = C(), t = c.currentTime;[880, 1318, 1760].forEach((fq, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = fq; g.gain.setValueAtTime(.0001, t + i * .04); g.gain.linearRampToValueAtTime(.12 / (i + 1), t + i * .04 + .01); g.gain.exponentialRampToValueAtTime(.001, t + 2.2); o.connect(g).connect(c.destination); o.start(t + i * .04); o.stop(t + 2.4); }); } catch (e) { } },
    };
  })();

  persona('gold');
  return {
    THREE, cam, setScene, at, air, depthAt, light, lightI, persona, go, place, head, shape, reshape, formTo, tween, wait, tapOr, hint, project, emit, burst, sprite, glow, audio,
    get clock() { return clock; }, get form() { return U.uForm.value; }, set form(v) { U.uForm.value = v; }, set stag(v) { U.uStag.value = v; },
    set focus(p) { focusP = p; }, set glowK(v) { PU.uGlowK.value = v; }, set bodyA(v) { PU.uBodyA.value = v; bodyT = 0; },
    relief, mod, uniforms: U, pu: PU, get ovl() { return ovl; }, _uv: uvOf, kick(v) { kickV += v; },
    setImage, viewTo, view, props, rig, lightLook, catcher, key, rim, hemi, warm, renderer: R, scene: S, onFrame,
    shake(a) { shakeA = Math.max(shakeA, a); }, set dim(v) { RD.value = v; }, get dim() { return RD.value; }, set blur(v) { RB.value = v; }, get blur() { return RB.value; },
    mirror(c) { mirrors.add(c); return () => mirrors.delete(c); },
    caps: CAPS,
    _probe() { if (!gpuOn || SIMT !== THREE.FloatType) return ['sim', CAPS.sim]; const b = new Float32Array(SIM * 4 * 4); const r = []; for (const rt of [pA, vA]) { R.readRenderTargetPixels(rt, 0, 0, SIM, 4, b); let bad = 0, mx = 0; for (let i = 0; i < b.length; i += 4) { const m = Math.abs(b[i]) + Math.abs(b[i + 1]) + Math.abs(b[i + 2]); if (!(m < 1e6)) bad++; else mx = Math.max(mx, m); } r.push(bad, +mx.toFixed(2)); } return r; },
    gyroInfo() { return { ...GY, live: clock - gyroOn < 1.5 }; },
    set lookLock(v) { lookLock = v; if (v) drag = null; }, set lookK(v) { lookK = v; }, get sc() { return sc; },
    stopAll() { tweens.clear(); waits.clear(); tapListeners.clear(); hint(null); shape(null); U.uForm.value = 0; for (let i = 0; i < NE; i++) emit(i, null, V3()); Object.keys(mod).forEach(k => delete mod[k]); focusP = null; },
  };
}
