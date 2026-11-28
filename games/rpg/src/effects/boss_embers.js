// 火の粉・光の粒（ボス技・衝撃波の専用。画質 high のときだけ出す）
// 1つの Points を輪のように使い回す。動きは出した時の値と経過時間からシェーダーが計算する（毎フレームの書き換えなし）
// ミラー（協力プレイの中継）はしない：見た目だけで、ホストも参加者もそれぞれ自分で出す
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { FOG_F, END_F, fxMaterial } from './wave_glsl.js';

const MAX = 900;

const EMBER_V = /* glsl */ `
attribute vec4 aVel;  // 速度 xyz、重力（上向き＋）
attribute vec4 aLife; // 出た時刻、寿命、大きさ（m）、種
attribute vec3 aCol;
uniform float uTime;
uniform float uKill;
uniform float uViewH;
varying vec3 vCol;
varying float vA;
#include <fog_pars_vertex>
void main() {
  float age = uTime - aLife.x;
  float k = age / max(aLife.y, 1e-3);
  if (aLife.y <= 0.0 || k < 0.0 || k >= 1.0 || aLife.x < uKill) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vA = 0.0;
    vCol = vec3(0.0);
    return;
  }
  // 空気の抵抗で横の速さが落ち、上昇気流でゆらぐ
  float drag = (1.0 - exp(-1.6 * age)) / 1.6;
  vec3 p = position + vec3(aVel.x * drag, aVel.y * age + 0.5 * aVel.w * age * age, aVel.z * drag);
  p.x += sin(age * 4.7 + aLife.w * 31.0) * 0.22 * age;
  p.z += cos(age * 4.1 + aLife.w * 17.0) * 0.22 * age;
  p.y = max(p.y, 0.03);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float s = aLife.z * (1.0 - k * k);
  gl_PointSize = clamp(s * projectionMatrix[1][1] * uViewH * 0.5 / max(0.2, -mvPosition.z), 1.0, 64.0);
  float fl = 0.75 + 0.35 * sin(age * 26.0 + aLife.w * 60.0);
  // 冷えると赤く暗く
  vCol = aCol * fl * mix(1.0, 0.45, k);
  vA = (1.0 - k) * smoothstep(0.0, 0.06, age);
  #include <fog_vertex>
}`;

const EMBER_F = /* glsl */ `
varying vec3 vCol;
varying float vA;
${FOG_F}
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  float a = max(0.0, 1.0 - r);
  a = a * a * (0.6 + 0.4 * a);
  gl_FragColor = vec4(vCol * a * vA * 1.6 * fxFog(), 0.0);
  ${END_F}
}`;

/** 火の粉の入れ物。emit(...) で出し、update(dt) で時間を進める。high でなければ何もしない */
export function createEmbers(game) {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  const vel = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
  const life = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
  const col = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  const ATTRS = [pos, vel, life, col];
  for (const a of ATTRS) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('aVel', vel);
  geo.setAttribute('aLife', life);
  geo.setAttribute('aCol', col);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const mat = fxMaterial({
    uniforms: { uTime: { value: 0 }, uKill: { value: -1 }, uViewH: { value: 1080 } },
    vertexShader: EMBER_V,
    fragmentShader: EMBER_F,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.visible = false;
  game.scene.add(points);
  let next = 0;
  let time = 0;
  let lastEmit = -1e9;
  let lo = MAX;
  let hi = -1;
  const c = new THREE.Color();

  /** 1粒出す。color は 16進数。grav は上向きを＋（落ちる粒は負） */
  function emit(x, y, z, vx, vy, vz, lifeS, size, color, grav = 0) {
    if (!isHigh()) return;
    const i = next;
    next = (next + 1) % MAX;
    pos.array[i * 3] = x;
    pos.array[i * 3 + 1] = y;
    pos.array[i * 3 + 2] = z;
    const V = vel.array;
    V[i * 4] = vx;
    V[i * 4 + 1] = vy;
    V[i * 4 + 2] = vz;
    V[i * 4 + 3] = grav;
    const L = life.array;
    L[i * 4] = time;
    L[i * 4 + 1] = lifeS;
    L[i * 4 + 2] = size;
    L[i * 4 + 3] = Math.random();
    c.setHex(color);
    col.array[i * 3] = c.r;
    col.array[i * 3 + 1] = c.g;
    col.array[i * 3 + 2] = c.b;
    if (i < lo) lo = i;
    if (i > hi) hi = i;
    lastEmit = time;
    points.visible = true;
  }

  /** (x, y, z) のまわりから上へ舞う火の粉を n 粒（火の色の範囲でばらす） */
  function rise(x, y, z, n, { spread = 0.4, up = 2.5, out = 0, life: L = 0.9, size = 0.09, color = 0xffa040, hot = 0xffe0a0, grav = 1.2 } = {}) {
    if (!isHigh()) return;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const sp = out * (0.4 + Math.random() * 0.8);
      emit(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * sp, up * (0.5 + Math.random() * 0.8), Math.sin(a) * sp,
        L * (0.6 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.9), Math.random() < 0.3 ? hot : color, grav);
    }
  }

  function update(dt) {
    time += dt;
    mat.uniforms.uTime.value = time;
    const el = game.renderer?.domElement;
    if (el) mat.uniforms.uViewH.value = el.height || 1080;
    if (hi >= lo) {
      for (const a of ATTRS) {
        a.clearUpdateRanges();
        a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize);
        a.needsUpdate = true;
      }
      lo = MAX;
      hi = -1;
    }
    // しばらく何も出していなければ描かない（2.5 秒より長く生きる粒はない）
    if (points.visible && time - lastEmit > 2.5) points.visible = false;
  }

  /** 今出ている粒を全部消す（エリアが変わったとき） */
  function clear() {
    mat.uniforms.uKill.value = time + 1e-4;
    points.visible = false;
  }

  return { emit, rise, update, clear };
}
