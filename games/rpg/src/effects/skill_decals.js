// 地面の跡（焦げ跡・ひび割れ・照り返しの光・霜）を GPU でまとめて描く。全部で描画は1回
//   予兆（赤い円・renderOrder 2〜3、高さ 0.04〜0.05）より先に描く（renderOrder 1、高さ 0.03）ので、予兆の上にはかぶらない
//   焦げ・ひびは下の色を暗くし（乗算済みアルファ）、残り火・照り返しは足し算で光る
import * as THREE from 'three';
import { decalAtlas } from './skill_tex.js';

const MAX = 96;
const STRIDE = 20;

/** 跡の種類 */
export const DECAL = { SCORCH: 0, CRACK: 1, LIGHT: 2, FROST: 3 };

const VERT = /* glsl */ `
uniform float uTime;
attribute vec4 aP; // 位置・生まれた時刻
attribute vec4 aQ; // 寿命・大きさ（半径）・回転・種類
attribute vec4 aC0; // 熱い色・明るさ
attribute vec4 aC1; // まん中の色・暗くする強さ
attribute vec4 aC2; // 暗い色（焦げ・霜）・照り返しの長さ（秒）
varying vec2 vUv;
varying float vAge;
varying float vK;
varying float vKind;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vC2;
varying float vFogD;
void main() {
  float age = uTime - aP.w;
  if (age < 0.0 || age >= aQ.x) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec2 c = position.xy;
  float cs = cos(aQ.z);
  float sn = sin(aQ.z);
  vec3 wp = vec3(aP.x + (c.x * cs - c.y * sn) * aQ.y, aP.y, aP.z + (c.x * sn + c.y * cs) * aQ.y);
  vec4 mv = modelViewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = c * 0.5 + 0.5;
  vAge = age;
  vK = age / aQ.x;
  vKind = aQ.w;
  vC0 = aC0;
  vC1 = aC1;
  vC2 = aC2;
  vFogD = -mv.z;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
varying vec2 vUv;
varying float vAge;
varying float vK;
varying float vKind;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vC2;
varying float vFogD;
vec3 ramp(float h) {
  return h < 0.5 ? mix(vC2.rgb * 0.0, vC1.rgb, h * 2.0) : mix(vC1.rgb, vC0.rgb, h * 2.0 - 1.0);
}
void main() {
  vec4 t = texture2D(uMap, vUv);
  vec3 add = vec3(0.0);
  float a = 0.0;
  float show = smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.55, 1.0, vK));
  float light = t.a * exp(-vAge / max(0.01, vC2.a));
  if (vKind < 0.5) {
    // 焦げ跡：黒く焼けた地面と、ひびに残る火（熱い色 → 冷めて赤 → 消える）
    a = t.r * vC1.a * show;
    float heat = clamp((t.g * 0.8 + t.b * 0.55 + t.r * 0.1) * (1.05 - vK * 1.3), 0.0, 1.0);
    add = ramp(heat) * smoothstep(0.03, 0.3, heat) * vC0.a * (1.0 - smoothstep(0.5, 0.9, vK));
    add += mix(vC1.rgb, vC0.rgb, 0.5) * light * 0.55 * vC0.a;
  } else if (vKind < 1.5) {
    // ひび割れ：暗い割れ目と、割れ目から漏れる光（すぐ冷める）
    a = clamp(t.g * 0.9 + t.r * 0.22, 0.0, 1.0) * vC1.a * show;
    float glowK = (1.0 - vK) * (1.0 - vK);
    float heat = clamp((t.g * 0.85 + t.b * 0.6) * glowK * 1.3, 0.0, 1.0);
    add = ramp(heat) * smoothstep(0.02, 0.25, heat) * vC0.a;
    add += vC1.rgb * light * 0.4 * vC0.a;
  } else if (vKind < 2.5) {
    // 照り返し：地面を照らす丸い光だけ
    add = mix(vC1.rgb, vC0.rgb, t.a) * light * vC0.a;
  } else {
    // 霜：白く凍った地面と、ひびに沿った氷の光
    a = t.r * vC1.a * show * 0.85;
    add = vC0.rgb * (t.g * 0.7 + t.b * 0.35) * (1.0 - vK) * vC0.a + vC1.rgb * light * 0.5 * vC0.a;
  }
  vec3 dark = vC2.rgb;
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogD * vFogD);
    #else
      fogF = smoothstep(fogNear, fogFar, vFogD);
    #endif
    dark = mix(dark, fogColor, fogF);
  #endif
  add *= 1.0 - fogF;
  #ifdef TONE_MAPPING
    add = toneMapping(add);
    dark = toneMapping(dark);
  #endif
  add = linearToOutputTexel(vec4(add, 1.0)).rgb;
  dark = linearToOutputTexel(vec4(dark, 1.0)).rgb;
  gl_FragColor = vec4(add + dark * a, a);
}`;

const systems = new WeakMap();

/** scene ごとに1つの地面の跡の仕組み */
export function skillDecals(scene) {
  let S = systems.get(scene);
  if (!S) {
    S = createDecals(scene);
    systems.set(scene, S);
  }
  return S;
}

function createDecals(scene) {
  const data = new Float32Array(MAX * STRIDE);
  for (let i = 0; i < MAX; i++) {
    data[i * STRIDE + 3] = -1e6;
    data[i * STRIDE + 4] = 0.001;
  }
  const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  buf.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  ['aP', 'aQ', 'aC0', 'aC1', 'aC2'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  geo.instanceCount = MAX;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]);
  uniforms.uMap = { value: decalAtlas() };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.visible = false;
  mesh.name = 'skillDecals';
  scene.add(mesh);

  let time = 0;
  let next = 0;
  let aliveUntil = -1;
  let dMin = MAX;
  let dMax = -1;
  const range = { start: 0, count: 0 };
  buf.onUploadCallback = () => {
    dMin = MAX;
    dMax = -1;
  };

  /**
   * 跡を1つ置く。r：半径（m）、life：秒。pal：makePalette の色の組
   * o：{ glow 光の強さ, dark 暗くする強さ, light 照り返しの長さ（秒）, rot 回転 }
   */
  function place(kind, x, z, r, life, pal, o = {}) {
    const i = next;
    next = (next + 1) % MAX;
    const p = i * STRIDE;
    const h = pal.hot;
    const m = pal.mid;
    const d = kind === DECAL.FROST ? pal.smoke : pal.cool;
    data[p] = x;
    data[p + 1] = o.y ?? 0.03;
    data[p + 2] = z;
    data[p + 3] = time + (o.delay || 0);
    data[p + 4] = life;
    data[p + 5] = r;
    data[p + 6] = o.rot ?? Math.random() * 6.283;
    data[p + 7] = kind;
    data[p + 8] = h[0];
    data[p + 9] = h[1];
    data[p + 10] = h[2];
    data[p + 11] = o.glow ?? 1;
    data[p + 12] = m[0];
    data[p + 13] = m[1];
    data[p + 14] = m[2];
    data[p + 15] = o.dark ?? 0.7;
    data[p + 16] = kind === DECAL.SCORCH || kind === DECAL.CRACK ? o.char?.[0] ?? 0.02 : d[0];
    data[p + 17] = kind === DECAL.SCORCH || kind === DECAL.CRACK ? o.char?.[1] ?? 0.016 : d[1];
    data[p + 18] = kind === DECAL.SCORCH || kind === DECAL.CRACK ? o.char?.[2] ?? 0.013 : d[2];
    data[p + 19] = o.light ?? 0.25;
    if (time + (o.delay || 0) + life > aliveUntil) aliveUntil = time + (o.delay || 0) + life;
    if (i < dMin) dMin = i;
    if (i > dMax) dMax = i;
    range.start = dMin * STRIDE;
    range.count = (dMax - dMin + 1) * STRIDE;
    buf.updateRanges.length = 0;
    buf.updateRanges.push(range);
    buf.needsUpdate = true;
    mesh.visible = true;
  }

  return {
    place,
    update(dt) {
      time += dt;
      mat.uniforms.uTime.value = time;
      mesh.visible = time < aliveUntil;
    },
    clear() {
      for (let i = 0; i < MAX; i++) data[i * STRIDE + 3] = -1e6;
      buf.updateRanges.length = 0;
      buf.needsUpdate = true;
      aliveUntil = -1;
      mesh.visible = false;
    },
    mesh,
  };
}
