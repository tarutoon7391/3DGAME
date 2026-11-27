// ドーナツ型の範囲（hazards.js の donut）の飾り：赤い範囲に外へ流れる熱のゆらぎと山形の筋（赤は消さない弱い加算）、
// 外の縁の熱い線（炎のテーマは high で炎の舌）、安全な内側の縁の明るい緑の線ときらめき
// 赤い板（entry.mesh）の子にするので、範囲が消えると同じフレームで消える。片付けは entry.mesh.parent で見る
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { THEMES, WAVE_LOOK } from '../data/enemyfx.js';
import { fxMaterial, colorUniforms, setColors, ringGeo, FOG_F, RAMP_F, END_F } from './wave_glsl.js';
import { waveNoise } from './wave_tex.js';
import { flameMaterial, flameGeo } from './wave_sprites.js';

const DONUT_V = /* glsl */ `
attribute vec2 aRing;
uniform float uRin;
uniform float uRout;
varying float vRad;
varying float vU;
#include <fog_pars_vertex>
void main() {
  float rIn = max(0.0, uRin - 0.9);
  float rOut = uRout + 1.1;
  float rad = mix(rIn, rOut, aRing.y);
  float a = aRing.x * 6.28318530718;
  vRad = rad;
  vU = aRing.x;
  vec4 mvPosition = modelViewMatrix * vec4(cos(a) * rad, 0.0, -sin(a) * rad, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const DONUT_F = /* glsl */ `
uniform float uRin;
uniform float uRout;
uniform float uTime;
uniform float uK;
uniform float uProg;
uniform float uN;
uniform vec3 uSafe;
uniform vec3 uSafeHot;
uniform sampler2D uNoise;
varying float vRad;
varying float vU;
${FOG_F}
${RAMP_F}
void main() {
  float d0 = vRad - uRin;
  float d1 = vRad - uRout;
  float inside = smoothstep(0.0, 0.4, d0) * (1.0 - smoothstep(-0.4, 0.0, d1));
  // 赤い範囲：外へ流れる熱のゆらぎと山形の筋
  float fr = (vRad - uTime * 2.4) * 0.17;
  float n = texture2D(uNoise, vec2(vU * uN, fr)).r * 0.6 + texture2D(uNoise, vec2(vU * uN * 2.0 + 0.3, fr * 2.1)).g * 0.4;
  float flow = smoothstep(0.5, 0.88, n) * inside;
  float ch = fract((vRad - uTime * 2.4) / 2.0 - abs(fract(vU * uN * 3.0) - 0.5) * 1.1);
  float chev = smoothstep(0.0, 0.06, ch) * (1.0 - smoothstep(0.08, 0.26, ch)) * inside * (0.5 + 0.5 * n);
  vec3 col = fxRamp(0.45 + 0.45 * n) * (flow * 0.24 + chev * 0.16) * (0.55 + 0.6 * uProg);
  // 外の縁：熱い線と、外へ少し漏れる光
  float nb = texture2D(uNoise, vec2(vU * uN * 2.0, uTime * 0.4)).g;
  float rim = exp(-d1 * d1 / 0.04) * (0.6 + 0.6 * nb) + exp(-abs(d1) / 0.5) * 0.18;
  col += fxRamp(0.7 + 0.3 * nb) * rim * 0.85;
  // 安全な内側の縁：明るい緑の線、内側へ少しにじむ光、きらめき
  float se = exp(-d0 * d0 / 0.03);
  float halo = exp(-abs(d0) / 0.45) * 0.22;
  float gl = smoothstep(0.86, 0.98, texture2D(uNoise, vec2(vU * uN * 3.0, uTime * 0.3)).b) * exp(-d0 * d0 / 0.15);
  col += uSafe * (se * 0.55 + halo) + uSafeHot * (se * 0.45 + gl * 1.1);
  gl_FragColor = vec4(col * uK * fxFog(), 0.0);
  ${END_F}
}`;

const SAFE = 0x69f0ae;

export function createDonutFx(game, embers) {
  const list = new Set();

  /** entry：hazards.js のドーナツ。theme・color：近くのボスのテーマと技の色 */
  function dress(entry, theme, color) {
    const T = THEMES[theme] || THEMES.default;
    const look = WAVE_LOOK[T.look] || WAVE_LOOK.shock;
    const mat = fxMaterial({
      uniforms: {
        uRin: { value: entry.rIn }, uRout: { value: entry.rOut }, uTime: { value: 0 }, uK: { value: 1 }, uProg: { value: 0 },
        uN: { value: Math.max(4, Math.round((Math.PI * (entry.rIn + entry.rOut)) / 3.2)) },
        uSafe: { value: new THREE.Color(SAFE) }, uSafeHot: { value: new THREE.Color(0xe8fff0) }, uNoise: { value: waveNoise() }, ...colorUniforms(),
      },
      vertexShader: DONUT_V,
      fragmentShader: DONUT_F,
    });
    setColors(mat.uniforms, color, look.hot, look.hotK, look.deep);
    const mesh = new THREE.Mesh(ringGeo(), mat);
    mesh.position.y = 0.008;
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    entry.mesh.add(mesh);
    const e = { entry, mesh, mat, fl: null, flM: null, t: 0, acc: 0, fire: look.sprite === 'flame', color };
    // 炎のテーマ：外の縁に低い炎の舌を並べる（high）
    if (e.fire && isHigh()) {
      e.flM = flameMaterial();
      setColors(e.flM.uniforms, color, look.hot, look.hotK, look.deep);
      const u = e.flM.uniforms;
      u.uR.value = entry.rOut;
      u.uCount.value = Math.min(96, Math.round((Math.PI * 2 * entry.rOut) / 0.85));
      u.uSize.value = 0.95;
      u.uLean.value = 0.15;
      u.uAlpha.value = 0.8;
      e.fl = new THREE.Mesh(flameGeo(), e.flM);
      e.fl.frustumCulled = false;
      e.fl.renderOrder = 4;
      e.fl.position.y = -0.05;
      entry.mesh.add(e.fl);
    }
    list.add(e);
  }

  function drop(e) {
    e.entry.mesh.remove(e.mesh);
    e.mat.dispose();
    if (e.fl) {
      e.entry.mesh.remove(e.fl);
      e.flM.dispose();
    }
    list.delete(e);
  }

  function update(dt) {
    for (const e of list) {
      const en = e.entry;
      if (!en.mesh.parent) {
        drop(e);
        continue;
      }
      e.t += dt;
      const u = e.mat.uniforms;
      u.uTime.value = e.t;
      const total = Math.max(0.01, en.age + en.t);
      u.uProg.value = Math.min(1, en.age / total);
      // hazards.js が赤の濃さを脈打たせているので、それに合わせて少しだけ明るさを揺らす
      u.uK.value = 0.8 + 0.5 * Math.max(0, Math.min(1, (en.mat.opacity - 0.25) / 0.2));
      if (e.fl) {
        const f = e.flM.uniforms;
        f.uTime.value = e.t;
        f.uGrow.value = Math.min(1, e.t / 0.25) * (0.75 + 0.35 * u.uProg.value);
      }
      // 火の粉：外の縁から（high）
      if (e.fire && isHigh()) {
        e.acc += Math.min(60, en.rOut * 3) * dt;
        while (e.acc >= 1) {
          e.acc -= 1;
          const a = Math.random() * Math.PI * 2;
          const r = en.rOut + (Math.random() - 0.5) * 0.6;
          embers.emit(en.x + Math.cos(a) * r, 0.2, en.z + Math.sin(a) * r, Math.cos(a) * 0.5, 1.2 + Math.random() * 2, Math.sin(a) * 0.5,
            0.6 + Math.random() * 0.6, 0.05 + Math.random() * 0.06, Math.random() < 0.3 ? 0xffe0a0 : e.color, 0.8);
        }
      }
    }
  }

  function clear() {
    for (const e of list) drop(e);
  }

  return { dress, update, clear };
}
