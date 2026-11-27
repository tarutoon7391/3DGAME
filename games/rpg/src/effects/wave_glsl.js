// 衝撃波・ボス技のシェーダーの共通部品（霧・色の段階・材質の作り方）と、地面の輪・立ち上がる筒の材質
// 混ぜ方はどれも「プリマルチプライド」：rgb を足し、alpha の分だけ下を暗くする（alpha 0 なら加算と同じ）
// 霧は three の霧の値（線形 Fog と FogExp2 の両方）で、加算の光は霧の色ではなく黒へ消す
import * as THREE from 'three';
import { waveNoise } from './wave_tex.js';

/** 霧の濃さから「どれだけ残すか」（1＝そのまま、0＝霧に消えた） */
export const FOG_F = /* glsl */ `
#include <fog_pars_fragment>
float fxFog() {
#ifdef USE_FOG
  #ifdef FOG_EXP2
  float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
  float ff = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  return 1.0 - ff;
#else
  return 1.0;
#endif
}`;

/** 温度 0..1 → 色（暗い色 → 技の色 → 熱い色） */
export const RAMP_F = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform vec3 uDeep;
vec3 fxRamp(float t) {
  vec3 c = uDeep * smoothstep(0.0, 0.35, t);
  c = mix(c, uColor, smoothstep(0.3, 0.68, t));
  return mix(c, uHot, smoothstep(0.68, 1.0, t));
}`;

/** 最後の仕上げ（トーンマッピング・出力の色空間）。gl_FragColor を書いたあとに置く */
export const END_F = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

/** 材質を作る。uniforms は自分で new した値だけを渡す（霧の分はここで足す） */
export function fxMaterial({ uniforms, vertexShader, fragmentShader, side = THREE.FrontSide, depthTest = true }) {
  const fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  return new THREE.ShaderMaterial({
    uniforms: Object.assign(fog, uniforms),
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest,
    side,
    fog: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/** 色の3つ組（技の色・熱い色・暗い色）を uniforms に入れる */
export function colorUniforms() {
  return { uColor: { value: new THREE.Color() }, uHot: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() } };
}

// ---------------- 形（共有。捨てない） ----------------
const geos = {};
/** 輪・筒の帯：aRing.x＝周（0..1）、aRing.y＝横（0..1）。位置はシェーダーで決める */
function ringStrip(seg, rows) {
  const g = new THREE.BufferGeometry();
  const n = (seg + 1) * (rows + 1);
  const uv = new Float32Array(n * 2);
  const pos = new Float32Array(n * 3);
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= seg; i++) {
      const k = j * (seg + 1) + i;
      uv[k * 2] = i / seg;
      uv[k * 2 + 1] = j / rows;
    }
  }
  const idx = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i;
      const b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRing', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}
export const ringGeo = () => (geos.ring ||= ringStrip(192, 1));
export const tubeGeo = () => (geos.tube ||= ringStrip(96, 6));

// ---------------- 地面の輪（衝撃波の本体） ----------------
const RING_V = /* glsl */ `
attribute vec2 aRing;
uniform float uR;
uniform float uW;
uniform float uAfter;
uniform float uLead;
varying float vRad;
varying float vU;
varying vec2 vXZ;
#include <fog_pars_vertex>
void main() {
  float rIn = max(0.0, uR - uW - uAfter);
  float rOut = uR + uW + uLead;
  float rad = mix(rIn, rOut, aRing.y);
  float a = aRing.x * 6.28318530718;
  vec4 wp = modelMatrix * vec4(cos(a) * rad, 0.0, -sin(a) * rad, 1.0);
  vRad = rad;
  vU = aRing.x;
  vXZ = wp.xz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const RING_F = /* glsl */ `
uniform float uR;
uniform float uW;
uniform float uAfter;
uniform float uLead;
uniform float uAlpha;
uniform float uTime;
uniform vec4 uStyle; // x 燃える地面のむら, y 放射の筋, z 焦げ（下を暗く）, w 火の粉の点
uniform vec4 uGain;  // x 芯, y 帯, z 残り火, w 前に漏れる光
uniform sampler2D uNoise;
varying float vRad;
varying float vU;
varying vec2 vXZ;
${FOG_F}
${RAMP_F}
void main() {
  float d = vRad - uR;
  float w = max(uW, 0.05);
  float behind = max(0.0, -d - w * 0.3);
  float ahead = max(0.0, d - w * 0.3);
  vec4 nA = texture2D(uNoise, vXZ * 0.085 + vec2(uTime * 0.021, -uTime * 0.016));
  vec4 nB = texture2D(uNoise, vXZ * 0.29 + vec2(-uTime * 0.09, uTime * 0.06));
  // 芯：いちばん熱い線。燃える地面ではむらで途切れる
  float core = exp(-d * d / (w * w * 0.18));
  core *= mix(1.0, 0.35 + 0.9 * smoothstep(0.2, 0.7, nB.r), uStyle.x);
  // 帯：芯から前後へ広がる光
  float band = exp(-behind / (w * 1.5)) * exp(-ahead / (w * 0.45 + uLead * 0.4));
  band *= mix(1.0, 0.35 + 0.9 * smoothstep(0.25, 0.75, nA.g * 0.7 + nB.r * 0.5), uStyle.x);
  // 残り火：内側に尾を引き、内側の端で 0 になる
  float tk = clamp(1.0 - behind / max(0.1, uAfter), 0.0, 1.0);
  float tail = tk * tk * (1.0 - smoothstep(-w * 0.3, w * 0.8, d)); // 逆向きの smoothstep は仕様上未定義なので 1-smoothstep で書く
  float burn = smoothstep(0.3, 0.8, nA.r * 0.62 + nB.g * 0.55 - (1.0 - tk) * 0.22);
  // 放射の筋：周に約 48 本。外へ流れる（衝撃の勢い）
  float streak = texture2D(uNoise, vec2(vU * 12.0, vRad * 0.06 - uTime * 0.6)).r;
  streak = smoothstep(0.35, 0.85, streak);
  float tmask = mix(1.0, burn, uStyle.x) * mix(1.0, 0.15 + 1.3 * streak, uStyle.y);
  // 火の粉の点：細かい尾根の頂上だけ
  float sp = smoothstep(0.84, 0.97, texture2D(uNoise, vXZ * 0.37 + vec2(0.0, uTime * 0.03)).b) * tail * uStyle.w * (0.6 + 0.8 * nB.g);
  float T = core * uGain.x + band * uGain.y * (0.65 + 0.6 * nA.g) + tail * tmask * uGain.z + sp;
  float lead = clamp(1.0 - ahead / max(0.05, uLead + w * 0.7), 0.0, 1.0);
  lead = lead * lead * step(0.0, d) * uGain.w;
  // 外側の端で 0（帯の切れ目を見せない）
  float outer = 1.0 - smoothstep(w * 0.8 + uLead * 0.5, w + uLead, d);
  vec3 col = (fxRamp(clamp(T, 0.0, 1.0)) * min(T, 1.2) + uColor * lead * 0.45) * outer;
  float dark = uStyle.z * tail * burn * (1.0 - min(1.0, core * 2.0)) * 0.5;
  float f = fxFog() * uAlpha;
  gl_FragColor = vec4(col * f, dark * f);
  ${END_F}
}`;

/** 衝撃波の地面の輪の材質（波ごとに1つ。使い回す） */
export function ringMaterial() {
  return fxMaterial({
    uniforms: {
      uR: { value: 1 }, uW: { value: 0.5 }, uAfter: { value: 1.6 }, uLead: { value: 0.5 }, uAlpha: { value: 1 }, uTime: { value: 0 },
      uStyle: { value: new THREE.Vector4() }, uGain: { value: new THREE.Vector4(1, 0.5, 0.4, 0.5) }, uNoise: { value: waveNoise() },
      ...colorUniforms(),
    },
    vertexShader: RING_V,
    fragmentShader: RING_F,
  });
}

// ---------------- 立ち上がる筒（衝撃波の波頭・火柱・ブレス・隕石の尾） ----------------
const TUBE_V = /* glsl */ `
attribute vec2 aRing;
uniform float uR0;
uniform float uR1;
uniform float uH;
varying vec2 vUv;
varying float vFace;
#include <fog_pars_vertex>
void main() {
  float a = aRing.x * 6.28318530718;
  float rad = mix(uR0, uR1, aRing.y);
  vUv = aRing;
  vec4 mvPosition = modelViewMatrix * vec4(cos(a) * rad, aRing.y * uH, -sin(a) * rad, 1.0);
  // 面がこちらを向いている度合い（横から見た縁は薄くする：重なりで白く飛ばないように）
  vec3 nrm = normalize(normalMatrix * vec3(cos(a), 0.0, -sin(a)));
  vFace = abs(dot(nrm, normalize(-mvPosition.xyz)));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const TUBE_F = /* glsl */ `
uniform float uAlpha;
uniform float uTime;
uniform float uCirc; // 周の長さ（m）。模様の大きさをそろえる
uniform float uTile; // 模様1つの幅（m）
uniform vec4 uLook;  // x 炎(1)/光(0), y 流れる速さ, z 明るさ, w 縦の模様の詰まり
uniform vec4 uShape; // x 根元の明るさ, y 先の消え方, z 炎の量, w 先を閉じる（0..1）
uniform float uSmoke; // 炎の先の煙（下を暗くする量）
uniform sampler2D uNoise;
varying vec2 vUv;
varying float vFace;
${FOG_F}
${RAMP_F}
float tubeNoise(float u, float v, float t) {
  float a = texture2D(uNoise, vec2(u, v * 0.5 - t)).r;
  float b = texture2D(uNoise, vec2(u * 2.0 + 0.37, v * 1.15 - t * 1.6)).g;
  return a * 0.62 + b * 0.38;
}
void main() {
  // 周の模様の数を 2 のべき乗で切り替えて混ぜる（広がっても模様の大きさがほぼ同じ・継ぎ目なし）
  float lv = log2(max(uCirc / uTile, 1.0));
  float l0 = floor(lv);
  float fr = lv - l0;
  float n0 = exp2(l0);
  // 補間で 1 をわずかに超えると pow(負, n) が NaN になり、光のにじみ（W1）で四角く広がるので 0..1 に抑える
  float y = clamp(vUv.y, 0.0, 1.0);
  float v = y * uLook.w;
  float t = uTime * uLook.y;
  vec3 col;
  float smoke = 0.0;
  float occ = 0.0;
  if (uLook.x > 0.5) {
    float n = mix(tubeNoise(vUv.x * n0, v, t), tubeNoise(vUv.x * n0 * 2.0, v, t), fr);
    float shape = n * 1.3 - y * 1.2 + uShape.z;
    float close = 1.0 - smoothstep(1.0 - uShape.w * 0.6, 1.0, y);
    float face = mix(0.3, 1.0, smoothstep(0.08, 0.5, vFace));
    float fl = smoothstep(0.0, 0.42, shape) * close;
    float heat = fl * (0.9 - y * 0.75);
    col = (fxRamp(clamp(heat, 0.0, 1.0)) * fl + fxRamp(0.82) * pow(1.0 - y, 9.0) * uShape.x) * face;
    smoke = smoothstep(-0.3, 0.02, shape) * (1.0 - fl) * smoothstep(0.15, 0.6, y) * close * uSmoke * face;
    occ = fl * 0.35 * face;
  } else {
    float s0 = texture2D(uNoise, vec2(vUv.x * n0 * 3.0, v * 0.2 - t * 0.35)).b;
    float s1 = texture2D(uNoise, vec2(vUv.x * n0 * 6.0, v * 0.2 - t * 0.35)).b;
    float s = mix(s0, s1, fr);
    float k = pow(1.0 - y, uShape.y) * (0.25 + 1.2 * s * s);
    col = mix(uColor, uHot, pow(1.0 - y, 5.0)) * k + uHot * pow(1.0 - y, 14.0) * uShape.x;
  }
  float f = fxFog() * uAlpha;
  gl_FragColor = vec4(col * f * uLook.z, (smoke * 0.4 + occ) * f);
  ${END_F}
}`;

/** 炎・光の筒の材質。uR0（根元の半径）→ uR1（先の半径）、高さ uH */
export function tubeMaterial() {
  return fxMaterial({
    uniforms: {
      uR0: { value: 1 }, uR1: { value: 1 }, uH: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uCirc: { value: 6 }, uTile: { value: 2 },
      uLook: { value: new THREE.Vector4(1, 1, 1, 1) }, uShape: { value: new THREE.Vector4(0.5, 2, 0.15, 0) }, uSmoke: { value: 0 }, uNoise: { value: waveNoise() },
      ...colorUniforms(),
    },
    vertexShader: TUBE_V,
    fragmentShader: TUBE_F,
    side: THREE.DoubleSide,
  });
}

/** テーマの色の3つ組を作る：hot へ k だけ寄せた熱い色、deep（暗い色） */
export function setColors(u, color, hot, hotK, deep, deepK = 0.35) {
  u.uColor.value.setHex(color);
  u.uHot.value.setHex(color).lerp(TMP.setHex(hot), hotK);
  u.uDeep.value.setHex(deep ?? color).multiplyScalar(deep === null || deep === undefined ? deepK : 1);
}
const TMP = new THREE.Color();
