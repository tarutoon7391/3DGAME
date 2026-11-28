// 地面に描く炎の模様（ボス技）：外へ流れる炎（扇・円）、焦げ跡（冷めていくひび）、ブレスの下の帯
// 形は単位の大きさ（半径 1・長さ 1）で作って mesh.scale で広げる。uLen は実際の大きさ（m。模様の細かさをそろえる）
import * as THREE from 'three';
import { fxMaterial, colorUniforms, FOG_F, RAMP_F, END_F } from './wave_glsl.js';
import { waveNoise } from './wave_tex.js';

const GROUND_V = /* glsl */ `
varying vec3 vL;
varying vec2 vXZ;
#include <fog_pars_vertex>
void main() {
  vL = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vXZ = wp.xz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const GROUND_F = /* glsl */ `
uniform float uMode;  // 0 外へ流れる炎（扇・円）, 1 焦げ跡, 2 ブレスの下の帯
uniform float uTime;
uniform float uAlpha;
uniform float uHeat;  // 焦げ跡の熱さ（1 → 0 で冷める）
uniform float uLen;   // 実際の半径・長さ（m）
uniform float uArc;   // 扇の角度（0 なら円）
uniform sampler2D uNoise;
varying vec3 vL;
varying vec2 vXZ;
${FOG_F}
${RAMP_F}
void main() {
  vec3 col = vec3(0.0);
  float dark = 0.0;
  if (uMode < 0.5) {
    float k = length(vL.xz);
    float ang = atan(vL.x, vL.z);
    float edgeA = uArc > 0.0 ? 1.0 - smoothstep(uArc * 0.5 - 0.1, uArc * 0.5, abs(ang)) : 1.0;
    float rm = k * uLen;
    float n = texture2D(uNoise, vec2(ang * 1.6, rm * 0.09 - uTime * 0.9)).r * 0.55 + texture2D(uNoise, vXZ * 0.21 + vec2(0.0, -uTime * 0.4)).g * 0.45;
    float body = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.8, 1.0, k)) * edgeA;
    float heat = body * (0.3 + 0.85 * n) * (1.0 - 0.4 * k);
    col = fxRamp(clamp(heat, 0.0, 1.0)) * heat;
    float rim = uArc > 0.0 ? (1.0 - smoothstep(0.0, 0.12, abs(abs(ang) - uArc * 0.5 + 0.05))) * body : 0.0;
    col += fxRamp(0.78) * rim * 0.35;
    dark = body * 0.22;
  } else if (uMode < 1.5) {
    float r = length(vL.xz);
    float n = texture2D(uNoise, vXZ * 0.16).r;
    float edge = 1.0 - smoothstep(0.45 + n * 0.35, 1.0, r);
    float cr = texture2D(uNoise, vXZ * 0.3).b;
    float crack = smoothstep(0.74, 0.93, cr) * edge * (1.0 - r * 0.4);
    float h = uHeat;
    col = fxRamp(clamp(h * (0.55 + 0.5 * crack), 0.0, 1.0)) * crack * h * 1.3 + fxRamp(0.55) * h * h * (1.0 - r) * 0.45 * edge;
    dark = edge * (0.5 + 0.2 * n);
  } else {
    float k = vL.z;
    float lat = abs(vL.x) * 2.0 / (0.35 + 0.65 * k);
    float n = texture2D(uNoise, vec2(vL.x * 1.5, k * uLen * 0.12 - uTime * 1.4)).r * 0.6 + texture2D(uNoise, vXZ * 0.27).g * 0.4;
    float body = (1.0 - smoothstep(0.55, 1.0, lat)) * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.82, 1.0, k));
    float heat = body * (0.35 + 0.8 * n);
    col = fxRamp(clamp(heat, 0.0, 1.0)) * heat * 0.85;
    dark = body * 0.2;
  }
  float f = fxFog() * uAlpha;
  gl_FragColor = vec4(col * f, dark * f);
  ${END_F}
}`;

/** 地面の模様の材質。mode：'flow'（扇・円）・'scorch'（焦げ跡）・'strip'（ブレスの下） */
export function groundMaterial(mode, len, arc = 0) {
  const m = fxMaterial({
    uniforms: {
      uMode: { value: mode === 'scorch' ? 1 : mode === 'strip' ? 2 : 0 }, uTime: { value: 0 }, uAlpha: { value: 1 }, uHeat: { value: 1 },
      uLen: { value: len }, uArc: { value: arc }, uNoise: { value: waveNoise() }, ...colorUniforms(),
    },
    vertexShader: GROUND_V,
    fragmentShader: GROUND_F,
    side: THREE.DoubleSide,
  });
  return m;
}

const geos = {};
/** 単位の円（半径 1、XZ 平面） */
export const unitDisc = () => (geos.disc ||= new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
/** ブレスの下の帯：x -0.5..0.5、z 0..1（+Z へ伸びる） */
export const unitStrip = () => (geos.strip ||= new THREE.PlaneGeometry(1, 1, 1, 4).rotateX(-Math.PI / 2).translate(0, 0, 0.5));
