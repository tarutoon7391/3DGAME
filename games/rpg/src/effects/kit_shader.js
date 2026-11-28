// 技の部品の光る材質（シェーダ）。どれも足し算の光（深度は書かない）で、霧の中では足さなくなる（霧の色は足さない）
//   columnMat … 光の柱：流れ上がる筋・ふちほど明るい（視線とのなす角）・根元が熱い。core で中の芯（一様に明るい）
//   arcMat    … 斬撃の弧：鋭く熱い刃先（外のふち）と、後ろへ尾を引くやわらかいにじみ。uHead が刃の先頭（0→1 で弧を進む）
//   ribbonMat … 光の筋（帯）：尾は細く、先端ほど太く明るい。uTailK で尾を先端へ縮める
//   shellMat  … 膜（半球）：ふちが光り、六角の網目と上へ走る走査線。uReveal で下から張られていく
// 色（uColor・uHot）は線形。uHot は gain を掛けて 1 を超えてよい（画質 high の光のにじみは明るさ 1.7 前後から）
// NaN を出さない：varying は clamp してから使い、0 になりうるベクトルは長さで割る前に max を取る。pow は使わない
import * as THREE from 'three';
import { noiseTexture } from './kit_tex.js';

const FOG = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
float kitFog(float d) {
  float f = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      f = 1.0 - exp(-fogDensity * fogDensity * d * d);
    #else
      f = smoothstep(fogNear, max(fogFar, fogNear + 0.01), d);
    #endif
  #endif
  return clamp(f, 0.0, 1.0);
}`;

const END = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const VERT_UV = /* glsl */ `
varying vec2 vUv;
varying float vFogD;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const VERT_N = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vPos;
varying float vFogD;
void main() {
  vUv = uv;
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const COLUMN = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uOpacity;
uniform float uScroll;
uniform float uCore;
uniform float uTop;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vPos;
varying float vFogD;
${FOG}
void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);
  vec3 n = vN / max(length(vN), 1e-4);
  vec3 v = vV / max(length(vV), 1e-4);
  float fr = clamp(1.0 - abs(dot(n, v)), 0.0, 1.0);
  float y = uv.y;
  float s1 = texture2D(uNoise, vec2(uv.x * 3.0, y * 0.8 - uTime * uScroll)).r;
  float s2 = texture2D(uNoise, vec2(uv.x * 6.0 + 0.37, y * 1.6 - uTime * uScroll * 1.7)).r;
  float cl = texture2D(uNoise, vec2(uv.x * 2.0 - uTime * 0.05, y * 0.6 - uTime * uScroll * 0.5)).g;
  float streak = s1 * 0.6 + s2 * 0.5 + cl * 0.3;
  float lines = smoothstep(0.45, 1.05, streak); // くっきりした縦の筋（すき間を空けて「光の流れ」に見せる）
  float top = 1.0 - smoothstep(uTop * 0.2, max(uTop, 0.02), y);
  float bottom = smoothstep(0.0, 0.025, y);
  float base = exp(-y * 9.0);
  float rim = mix(0.12 + 0.88 * fr * fr, 0.7, uCore);
  float a = (rim * (0.12 + 1.3 * lines) * top + base * 0.45) * bottom * uOpacity;
  vec3 col = mix(uColor, uHot, clamp(base * 0.8 + lines * fr * 0.35 + uCore * 0.55, 0.0, 1.0));
  float fogF = kitFog(vFogD);
  gl_FragColor = vec4(col * (1.0 - fogF), clamp(a, 0.0, 1.0));
  ${END}
}`;

const ARC = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uHead;
uniform float uTail;
uniform float uFade;
uniform float uEdge;
uniform float uSeed;
uniform float uBody;
uniform sampler2D uNoise;
varying vec2 vUv;
varying float vFogD;
${FOG}
void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);
  float d = uHead - uv.x; // 正：刃の先頭より後ろ
  float dp = max(d, 0.0);
  float lead = 1.0 - smoothstep(0.0, 0.035, -d);
  float trail = exp(-dp / max(uTail, 1e-3));
  float ends = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.86, 1.0, uv.x));
  // 三日月：刃先のすぐ後ろは細く、少し後ろで太く、両端でとがる
  float thick = (0.16 + 0.58 * smoothstep(0.0, 0.32, dp)) * ends;
  float vIn = uEdge - max(thick, 0.015); // smoothstep の両端が同じにならないように
  // 刃の体：内側はやわらかく立ち上がり、刃先の近くは平らに濃い（刃先へ向けて少し明るく）
  float band = smoothstep(vIn, mix(vIn, uEdge, 0.7), uv.y) * (1.0 - smoothstep(uEdge, uEdge + 0.05, uv.y));
  float body = band * (0.55 + 0.45 * smoothstep(vIn, uEdge, uv.y));
  // 弧に沿って流れる筋（振りの速さに見せる）
  float st = texture2D(uNoise, vec2(uv.y * 2.4 + uSeed, uv.x * 0.35 - uHead * 0.4)).r;
  // 熱い刃先：細いふち＋外のにじみ
  float q = (uv.y - uEdge) / 0.032;
  float rim = exp(-q * q);
  float qo = (uv.y - uEdge - 0.015) / 0.1;
  float halo = exp(-qo * qo);
  // 内側へ広がるやわらかい残り（刃より少し遅れて消える）
  float smear = smoothstep(uEdge - 0.75, uEdge - 0.05, uv.y) * (1.0 - smoothstep(uEdge - 0.05, uEdge + 0.02, uv.y));
  smear *= exp(-dp / max(uTail * 1.6, 1e-3)) * smoothstep(0.02, 0.2, dp);
  float headK = exp(-dp / 0.09) * lead;
  float m = lead * trail * uFade;
  vec3 add = uHot * (rim * (0.9 + 1.4 * headK) + halo * 0.45) * ends
    + uColor * (body * (0.6 + 0.8 * st) * 0.9 + smear * 0.3 * (0.6 + 0.6 * st))
    + uHot * body * headK * 0.5;
  // 色の付いた刃の体は下の色を少し隠す（明るい地面の上でも形が読める。暗い色の斬撃は影のように見える）
  float a = clamp((body * (0.45 + 0.25 * st) + smear * 0.15) * ends, 0.0, 0.72) * uBody;
  float fogF = kitFog(vFogD);
  gl_FragColor = vec4((add + uColor * a * 0.5) * m * (1.0 - fogF), a * m);
  ${END}
}`;

const RIBBON = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTailK;
uniform float uFade;
uniform float uTime;
uniform float uFlow;
uniform float uTaper;
uniform float uEven;
uniform float uLen;
uniform sampler2D uNoise;
varying vec2 vUv;
varying float vFogD;
${FOG}
void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);
  float span = max(1.0 - uTailK, 1e-3);
  float t = clamp((uv.x - uTailK) / span, 0.0, 1.0); // 0 尾 → 1 先端
  float w = mix(mix(1.0, 0.1, uTaper), 1.0, sqrt(t));
  float ay = abs(uv.y * 2.0 - 1.0) / max(w, 1e-3);
  float core = exp(-ay * ay * 22.0);
  float halo = exp(-ay * ay * 1.6) * (1.0 - smoothstep(0.8, 1.0, ay));
  float vis = smoothstep(uTailK, uTailK + 0.05, uv.x) * (1.0 - smoothstep(0.985, 1.0, uv.x));
  float n = texture2D(uNoise, vec2(uv.y * 0.8, uv.x * uLen - uTime * uFlow)).r;
  float headK = smoothstep(0.75, 1.0, t);
  float bright = mix(0.25 + 0.5 * t + 0.45 * headK, 0.85, uEven);
  vec3 add = uHot * core * bright + uColor * halo * (0.6 + 0.85 * n) * mix(0.35 + 0.65 * t, 1.0, uEven);
  float fogF = kitFog(vFogD);
  gl_FragColor = vec4(add * vis * uFade * (1.0 - fogF), 1.0);
  ${END}
}`;

const SHELL = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uReveal;
uniform float uFade;
uniform float uTime;
uniform float uHexU;
uniform float uHexV;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vPos;
varying float vFogD;
${FOG}
float hexDist(vec2 p) {
  p.x *= 1.1547;
  p.y += mod(floor(p.x), 2.0) * 0.5;
  p = abs(fract(p) - 0.5);
  return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0);
}
void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);
  vec3 n = vN / max(length(vN), 1e-4);
  vec3 v = vV / max(length(vV), 1e-4);
  float fr = clamp(1.0 - abs(dot(n, v)), 0.0, 1.0);
  float hgt = clamp(vPos.y, 0.0, 1.0);
  float shown = 1.0 - smoothstep(uReveal - 0.06, uReveal, hgt);
  float fq = (hgt - uReveal) / 0.05;
  float front = exp(-fq * fq) * (1.0 - step(1.02, uReveal));
  float hx = hexDist(vec2(uv.x * uHexU, hgt * uHexV));
  float line = 1.0 - smoothstep(0.02, 0.09, hx);
  float sq = (hgt - fract(uTime * 0.45)) / 0.07;
  float scan = exp(-sq * sq);
  float base = exp(-hgt * 12.0);
  float rim = fr * fr * fr;
  float a = (0.04 + rim * 0.85 + line * (0.1 + 0.5 * rim + 0.45 * scan) + base * 0.6) * shown + front * 0.8;
  vec3 col = mix(uColor, uHot, clamp(rim * 0.6 + base + front, 0.0, 1.0));
  float fogF = kitFog(vFogD);
  gl_FragColor = vec4(col * (1.0 - fogF), clamp(a * uFade, 0.0, 1.0));
  ${END}
}`;

const WHITE = new THREE.Color(1, 1, 1);
/** 色（0xRRGGBB）を材質の uColor・uHot に入れる（使い回しの材質の色を替えるときも） */
export function setKitColor(mat, color, hot = 0.55, gain = 1) {
  const u = mat.uniforms;
  u.uColor.value.setHex(color);
  u.uHot.value.setHex(color).lerp(WHITE, hot).multiplyScalar(gain);
}

/** premul：乗算済みアルファで重ねる（光は足し算、アルファの分だけ下を隠す）。省略で足し算だけ */
function make(vert, frag, extra, color, hot, gain, premul = false) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  uniforms.uColor = { value: new THREE.Color() };
  uniforms.uHot = { value: new THREE.Color() };
  uniforms.uNoise = { value: noiseTexture() };
  for (const k in extra) uniforms[k] = { value: extra[k] };
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    ...(premul
      ? { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }
      : { blending: THREE.AdditiveBlending }),
  });
  setKitColor(m, color, hot, gain);
  return m;
}

/** 光の柱（columnGeo：半径1・高さ0..1 の筒）。uTime を進め、uOpacity・uTop（1＝上まで）で出し入れ */
export function columnMat(color, { hot = 0.4, gain = 1.1, scroll = 0.7, core = 0, opacity = 1 } = {}) {
  return make(VERT_N, COLUMN, { uTime: 0, uOpacity: opacity, uScroll: scroll, uCore: core, uTop: 1 }, color, hot, gain);
}
/** 斬撃の弧（fxkit.js の arcGeo）。uHead：刃の先頭（0→1.1）、uTail：尾の長さ、uFade：全体の濃さ、uBody：刃の体が下を隠す強さ（0〜1） */
export function arcMat(color, { hot = 0.45, gain = 1.35, edge = 0.84, body = 1 } = {}) {
  return make(VERT_UV, ARC, { uHead: 0, uTail: 0.35, uFade: 1, uEdge: edge, uSeed: Math.random(), uBody: body }, color, hot, gain, true);
}
/**
 * 光の筋（ribbonGeo：+X へ 0..1 の板）。uTailK：尾の位置（0→1 で先端へ縮む）、uFade、uTime・uFlow：模様の流れ
 * taper：尾を細くする（1）／しない（0：光線）、even：明るさを先端に寄せない（光線は 1）、len：模様の繰り返し（長い光線は大きく）
 */
export function ribbonMat(color, { hot = 0.45, gain = 1.3, flow = 2.5, taper = 1, even = 0, len = 1.5 } = {}) {
  return make(VERT_UV, RIBBON, { uTailK: 0, uFade: 1, uTime: 0, uFlow: flow, uTaper: taper, uEven: even, uLen: len }, color, hot, gain);
}
/** 膜（半球：fxkit.js の hemiGeo）。uReveal：下から張られる高さ（0→1.05）、uFade、uTime */
export function shellMat(color, { hot = 0.5, gain = 1.1, hexU = 20.78, hexV = 6 } = {}) {
  return make(VERT_N, SHELL, { uReveal: 0, uFade: 1, uTime: 0, uHexU: hexU, uHexV: hexV }, color, hot, gain);
}
