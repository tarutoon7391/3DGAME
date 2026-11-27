// カメラを向く板の材質：炎の舌（立ったまま横だけ向く）・飛ぶ火花の筋・丸い光
// 形はインスタンスの属性だけで、位置と動きはシェーダーが uniforms から決める（毎フレームの行列の書き換えなし）
import * as THREE from 'three';
import { seeded } from '../util.js';
import { fxMaterial, colorUniforms, FOG_F, RAMP_F, END_F } from './wave_glsl.js';
import { waveNoise } from './wave_tex.js';

const geos = {};
/** 板（x -0.5..0.5、y 0..1）を n 枚。aI = (番号, 角度のずれ, 種, 大きさのばらつき)。種は固定（毎回同じ並び） */
function quads(n, seed) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const rnd = seeded(seed);
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([i, (rnd() - 0.5) * 0.8, rnd(), rnd()], i * 4);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}
export const FLAME_MAX = 96;
export const SPARK_MAX = 48;
export const flameGeo = () => (geos.flame ||= quads(FLAME_MAX, 0xf1a3e));
export const sparkGeo = () => (geos.spark ||= quads(SPARK_MAX, 0x5a4c));
export const glowGeo = () => (geos.glow ||= new THREE.PlaneGeometry(1, 1));

// ---------------- 炎の舌（輪に沿って並ぶ） ----------------
const FLAME_V = /* glsl */ `
attribute vec4 aI;
uniform float uR;
uniform float uCount;
uniform float uTime;
uniform float uSize;
uniform float uWidth;
uniform float uPhase;
uniform float uLean;
uniform float uGrow;
varying vec2 vUv;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  float on = step(aI.x + 0.5, uCount);
  float ang = (aI.x + 0.5 + aI.y) / max(uCount, 1.0) * 6.28318530718 + uPhase;
  vec3 dir = vec3(cos(ang), 0.0, -sin(ang));
  vec3 c = dir * (uR + (aI.w - 0.5) * 0.45);
  float h = uSize * (0.62 + 0.75 * aI.w) * (0.82 + 0.28 * sin(uTime * (6.0 + aI.z * 5.0) + aI.z * 40.0)) * uGrow * on;
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  vec3 upV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec3 outV = (viewMatrix * vec4(dir, 0.0)).xyz;
  mv.xyz += vec3(position.x * h * uWidth, 0.0, 0.0) + upV * position.y * h + outV * position.y * position.y * h * uLean;
  vUv = vec2(position.x + 0.5, position.y);
  vSeed = aI.z;
  vec4 mvPosition = mv;
  gl_Position = projectionMatrix * mv;
  #include <fog_vertex>
}`;

const FLAME_F = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uSmoke;
uniform sampler2D uNoise;
varying vec2 vUv;
varying float vSeed;
${FOG_F}
${RAMP_F}
void main() {
  float y = clamp(vUv.y, 0.0, 1.0); // 補間で範囲を超えると pow が NaN になるので抑える
  float t = uTime * 1.5 + vSeed * 13.0;
  float n = texture2D(uNoise, vec2(vUv.x * 0.5 + vSeed * 3.7, y * 0.5 - t)).r * 0.6
          + texture2D(uNoise, vec2(vUv.x * 0.95 - vSeed * 2.1, y * 1.05 - t * 1.75)).g * 0.4;
  // 涙の形：根元は太く、上ほど細くゆらぐ
  float wd = mix(0.47, 0.08, pow(y, 1.15));
  float xx = (vUv.x - 0.5) + (n - 0.5) * 0.45 * y;
  float body = 1.0 - smoothstep(wd * 0.3, wd, abs(xx));
  float shape = n * 1.25 - y * 1.1 + 0.2;
  float fl = body * smoothstep(0.0, 0.34, shape) * smoothstep(0.0, 0.08, y);
  float heat = fl * (0.9 - y * 0.7);
  vec3 col = fxRamp(clamp(heat, 0.0, 1.0)) * fl * 0.9;
  // 炎の先の薄い煙（下を少し暗く）。炎そのものも少し下を隠す（重なっても白く飛ばない）
  float smoke = body * smoothstep(-0.28, 0.0, shape) * (1.0 - fl) * smoothstep(0.3, 0.75, y) * uSmoke;
  float f = uAlpha * fxFog();
  gl_FragColor = vec4(col * f, (smoke * 0.35 + fl * 0.5) * f);
  ${END_F}
}`;

export function flameMaterial() {
  return fxMaterial({
    uniforms: {
      uR: { value: 1 }, uCount: { value: 24 }, uTime: { value: 0 }, uSize: { value: 1.5 }, uWidth: { value: 0.95 }, uPhase: { value: 0 },
      uLean: { value: 0.25 }, uGrow: { value: 1 }, uAlpha: { value: 1 }, uSmoke: { value: 0.6 }, uNoise: { value: waveNoise() }, ...colorUniforms(),
    },
    vertexShader: FLAME_V,
    fragmentShader: FLAME_F,
  });
}

// ---------------- 飛び散る火花の筋（速度の向きに伸びる） ----------------
// uRide 0：中心から一度だけ飛ぶ（着地の衝撃）。1：広がる輪に乗って出続ける（衝撃波）
const SPARK_V = /* glsl */ `
attribute vec4 aI;
uniform float uAge;
uniform float uR;
uniform float uR0;
uniform float uCount;
uniform float uSpd;
uniform float uUp;
uniform float uLife;
uniform float uLen;
uniform float uWid;
uniform float uRide;
uniform float uRingSpd;
varying float vA;
varying vec2 vUv;
#include <fog_pars_vertex>
vec3 sparkAt(float t, vec3 dir, float r0, float sp, float up) {
  float y = 0.12 + up * t - 6.0 * t * t;
  return dir * (r0 + sp * t) + vec3(0.0, max(0.04, y), 0.0);
}
void main() {
  float on = step(aI.x + 0.5, uCount);
  float ang = (aI.x + 0.5 + aI.y) / max(uCount, 1.0) * 6.28318530718;
  vec3 dir = vec3(cos(ang), 0.0, -sin(ang));
  float life = uLife * (0.55 + 0.7 * aI.z);
  float sp = uSpd * (0.5 + 0.8 * aI.w);
  float up = uUp * (0.25 + 1.0 * fract(aI.z * 7.13));
  float t = uAge;
  float r0 = uR0;
  if (uRide > 0.5) {
    t = mod(uAge + aI.z * life, life);
    r0 = max(0.0, uR - uRingSpd * t);
  }
  float k = t / life;
  vec3 head = sparkAt(t, dir, r0, sp, up);
  vec3 tail = sparkAt(max(0.0, t - uLen * (0.5 + 1.2 * fract(aI.z * 3.7))), dir, r0, sp, up);
  vec4 hv = modelViewMatrix * vec4(head, 1.0);
  vec4 tv = modelViewMatrix * vec4(tail, 1.0);
  vec2 dv = hv.xy - tv.xy;
  float L = length(dv);
  dv = L > 1e-4 ? dv / L : vec2(0.0, 1.0);
  vec4 mv = mix(tv, hv, position.y);
  mv.xy += vec2(dv.y, -dv.x) * position.x * uWid * (0.6 + 0.8 * aI.w) * mix(0.5, 1.0, position.y); // 右手系のまま（表が手前を向く）
  vA = on * step(k, 1.0) * (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(0.0, 0.03, t);
  vUv = vec2(position.x + 0.5, position.y);
  vec4 mvPosition = mv;
  gl_Position = projectionMatrix * mv;
  #include <fog_vertex>
}`;

const SPARK_F = /* glsl */ `
uniform float uAlpha;
varying float vA;
varying vec2 vUv;
${FOG_F}
${RAMP_F}
void main() {
  float ac = 1.0 - abs(vUv.x - 0.5) * 2.0;
  float a = ac * ac * mix(0.08, 1.0, vUv.y * vUv.y) * vA;
  vec3 col = mix(uColor, uHot, 0.25 + 0.75 * vUv.y) * a * 1.6;
  gl_FragColor = vec4(col * uAlpha * fxFog(), 0.0);
  ${END_F}
}`;

export function sparkMaterial() {
  return fxMaterial({
    uniforms: {
      uAge: { value: 0 }, uR: { value: 1 }, uR0: { value: 0.5 }, uCount: { value: 24 }, uSpd: { value: 10 }, uUp: { value: 5 }, uLife: { value: 0.45 },
      uLen: { value: 0.05 }, uWid: { value: 0.06 }, uRide: { value: 0 }, uRingSpd: { value: 10 }, uAlpha: { value: 1 }, ...colorUniforms(),
    },
    vertexShader: SPARK_V,
    fragmentShader: SPARK_F,
  });
}

// ---------------- 丸い光（隕石のまわり・着地の閃光・光球） ----------------
const GLOW_V = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  vUv = position.xy * 2.0;
  vec4 mvPosition = mv;
  gl_Position = projectionMatrix * mv;
  #include <fog_vertex>
}`;

const GLOW_F = /* glsl */ `
uniform float uAlpha;
uniform float uCore;
varying vec2 vUv;
${FOG_F}
${RAMP_F}
void main() {
  float r = length(vUv);
  float g = pow(max(0.0, 1.0 - r), 2.4);
  float c = pow(max(0.0, 1.0 - r * 2.2), 2.0) * uCore;
  vec3 col = uColor * g * 0.9 + uHot * c;
  gl_FragColor = vec4(col * uAlpha * fxFog(), 0.0);
  ${END_F}
}`;

export function glowMaterial() {
  return fxMaterial({
    uniforms: { uSize: { value: 1 }, uAlpha: { value: 1 }, uCore: { value: 1 }, ...colorUniforms() },
    vertexShader: GLOW_V,
    fragmentShader: GLOW_F,
  });
}
