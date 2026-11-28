// 光の盾・バリアの材質（シェーダ）：縁ほど明るい（フレネル）・六角の網・ゆっくりきらめく升目・張った瞬間に下から上へ走る波・地面との境目の光
//   形は3種類：dome（半球。結界・バリア）/ wall（円柱の一部。盾の壁）/ disc（平らな円。神の盾）
//   どれも足し算の光（後ろを隠さない）。ドームの裏の面は暗めに描く（中から見ても見える）。壁・円盤は薄い板なので両面とも同じ明るさ
//   壁・円盤は外枠（縁取り）が光る。high は面の中を光の流れ（ノイズ）がゆっくり昇る
//   画質 low（uHigh=0）：きらめく升目・光の流れ・虹色を省く（線・フレネル・波・縁取りは同じ）
import * as THREE from 'three';
import { FOG_VARY, OUT_PARS, HEX_FN, PREMUL_BLEND, AREA_SHARED, withFog } from './area_glsl.js';
import { areaNoise } from './area_tex.js';
import { quietly } from './core_rng.js';

const VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
varying vec2 vUv;
${FOG_VARY}
void main() {
  vL = position;
  vUv = uv;
  // 縁の明るさ（フレネル）はカメラの座標で計算する：normalMatrix は縦横の倍率が違っても正しい向きになる
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uHigh;
uniform float uAlpha;
uniform float uShape;   // 0 dome / 1 wall / 2 disc
uniform float uHex;     // 六角の数（周り）
uniform float uRipple;  // 走る波の位置 0..1（1 より大きいと出ない）
uniform float uFres;
uniform float uPrism;   // 虹色の強さ（鏡）
uniform float uFill;
uniform float uSeed;
uniform float uRad;     // 壁の半径（網の升目を縦横同じ大きさにする）
uniform float uFrame;   // 外枠の明るさ（壁・円盤）
uniform float uLine;    // 網の線の明るさ
uniform float uTint;    // 後ろを色ガラスのように少し沈める強さ（明るい地面の上でも盾の色が読める）
uniform sampler2D uNoise;
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
varying vec2 vUv;
${OUT_PARS}
${HEX_FN}
void main() {
  float vl = length(vV);
  vec3 V = vl > 1e-4 ? vV / vl : vec3(0.0, 1.0, 0.0);
  float nl = length(vN);
  vec3 N = nl > 1e-4 ? vN / nl : vec3(0.0, 1.0, 0.0);
  float ndv = abs(dot(N, V));
  float fres = pow(clamp(1.0 - ndv, 0.0, 1.0), uFres);
  // 形ごとの「網の座標」と「高さ」（波・足元の光に使う）と外枠
  vec2 hp;
  float h;
  float frame = 0.0;
  float ll = length(vL);
  if (uShape < 0.5) {
    vec3 n = ll > 1e-4 ? vL / ll : vec3(0.0, 1.0, 0.0);
    float lon = abs(n.x) + abs(n.z) > 1e-5 ? atan(n.x, n.z) * 0.15915494 : 0.0; // 頂点で atan(0,0) にしない
    float lat = asin(clamp(n.y, -1.0, 1.0)) * 0.63661977;
    hp = vec2(lon * uHex, lat * uHex * 0.25 * 1.1547);
    h = clamp(n.y, 0.0, 1.0);
  } else if (uShape < 1.5) {
    float lon = atan(vL.x, vL.z) * 0.15915494;
    hp = vec2(lon * uHex, vL.y * uHex / (6.2831853 * max(uRad, 0.1)));
    vec2 uv = clamp(vUv, 0.0, 1.0);
    h = uv.y;
    float ex = min(uv.x, 1.0 - uv.x);
    frame = (1.0 - smoothstep(0.0, 0.035, ex)) * (0.6 + 0.4 * uv.y) + (1.0 - smoothstep(0.0, 0.045, 1.0 - uv.y));
  } else {
    hp = vL.xy * uHex * 0.5;
    h = clamp(length(vL.xy), 0.0, 1.0);
    frame = smoothstep(0.84, 0.95, h) * (1.0 - smoothstep(0.97, 1.0, h));
  }
  vec3 cell = hexCell(hp);
  float aa = max(fwidth(cell.x), 0.004);
  float line = 1.0 - smoothstep(0.02, 0.02 + aa * 2.0, cell.x);
  float lit = 0.0;
  float flow = 1.0;
  if (uHigh > 0.5) {
    float cn = texture2D(uNoise, cell.yz * 0.071 + vec2(uTime * 0.07, uTime * 0.045) + uSeed).r;
    lit = smoothstep(0.6, 0.9, cn);
    // 面の中をゆっくり昇る光の流れ（升目の線にも乗る）
    flow = 0.55 + 0.9 * texture2D(uNoise, hp * vec2(0.045, 0.03) + vec2(uSeed, -uTime * 0.11)).g;
  }
  // 下から上へ走る波（張った瞬間）
  float rd = (h - uRipple) / 0.09;
  float rip = uRipple <= 1.2 ? exp(-rd * rd) : 0.0;
  // 地面との境目（ドーム・壁の足元）
  float foot = uShape < 1.5 ? exp(-h * 14.0) : 0.0;
  float body = uFill * flow + fres * 1.25 + line * (uLine + 0.6 * fres + 0.55 * lit + 1.2 * rip) * flow + lit * 0.12 + rip * 0.55 + foot * 0.9 + frame * uFrame;
  // 色は面の色が主役。白っぽい色は波・足元・光った升目・外枠だけ（明るい地面の上でも青い盾に見えるように）
  vec3 col = mix(uColor, uHot, clamp(fres * fres * 0.3 + rip * 0.8 + foot * 0.45 + line * lit * 0.4 + frame * 0.5, 0.0, 1.0));
  if (uPrism > 0.0 && uHigh > 0.5) {
    float k = fract(hp.x * 0.07 + hp.y * 0.05 + fres * 0.8 + uTime * 0.1);
    vec3 rb = clamp(abs(fract(vec3(k) + vec3(0.0, 0.333, 0.667)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    col = mix(col, rb * 1.2, uPrism * (0.35 + 0.4 * fres));
  }
  float side = gl_FrontFacing || uShape > 0.5 ? 1.0 : 0.45;
  float tint = uTint * (0.55 + 0.45 * fres) * uAlpha * side;
  gl_FragColor = areaOut(col * body * uAlpha * side, uColor * 0.12, tint);
}`;

let geos = null;
function sharedGeos() {
  if (geos) return geos;
  geos = quietly(() => ({
    dome: new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    disc: new THREE.CircleGeometry(1, 48),
  }));
  return geos;
}

/** 盾の壁の形（前の 1.9rad の円柱の一部、高さ 2.3m）。形はキャッシュ */
let wallGeo = null;
export function shieldWallGeo() {
  if (!wallGeo) wallGeo = quietly(() => new THREE.CylinderGeometry(1.8, 1.8, 2.3, 32, 6, true, -0.95, 1.9).translate(0, 1.15, 0));
  return wallGeo;
}
export function domeGeo() {
  return sharedGeos().dome;
}
export function discGeo() {
  return sharedGeos().disc;
}

/**
 * 光の盾の材質。shape：'dome' | 'wall' | 'disc'、color：色、opts：{ hex 六角の数（周り1周で）, fres フレネルの鋭さ, prism 虹色, fill 面の明るさ, alpha,
 *   hot 明るい所の色, rad 壁の半径（網の升目の縦横をそろえる）, frame 外枠の明るさ（壁・円盤）, line 網の線の明るさ, tint 後ろを沈める強さ }
 * 戻り値の uniforms.uAlpha・uRipple を書きかえて動かす（uRipple を 0→1 に進めると下から上へ波が走る）
 */
export function shieldMaterial(shape, color, { hex = 14, fres = 2.4, prism = 0, fill = 0.03, alpha = 1, hot = null, rad = 1.8, frame = null, line = 0.14, tint = 0 } = {}) {
  const c = new THREE.Color(color);
  const h = hot != null ? new THREE.Color(hot) : new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.6);
  const sh = shape === 'wall' ? 1 : shape === 'disc' ? 2 : 0;
  const u = withFog({
    uColor: { value: c },
    uHot: { value: h },
    uAlpha: { value: alpha },
    uShape: { value: sh },
    uHex: { value: hex },
    uRipple: { value: 2 },
    uFres: { value: fres },
    uPrism: { value: prism },
    uFill: { value: fill },
    uSeed: { value: Math.random() },
    uRad: { value: rad },
    uFrame: { value: frame ?? (sh === 1 ? 1.1 : sh === 2 ? 0.9 : 0) },
    uLine: { value: line },
    uTint: { value: tint },
    uNoise: { value: areaNoise() },
  });
  u.uTime = AREA_SHARED.uTime;
  u.uHigh = AREA_SHARED.uHigh;
  return quietly(() => new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERT, fragmentShader: FRAG, fog: true,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  }));
}
