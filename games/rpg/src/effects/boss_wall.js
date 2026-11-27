// 炎の壁（hazards.js の wall）の見た目：壁の箱は隠して、流れる炎の幕（前後2枚）と足元の帯を1回の描画で出す
// 炎でないテーマ（氷・毒・鉄…）は光の筋の幕と、上の縁・足元に形のある飾り
// 幕は wl.group の子なので、壁が消えると一緒に消える（消えたかは wl.group.parent で分かる）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { THEMES, WAVE_LOOK, WALL } from '../data/enemyfx.js';
import { fxMaterial, colorUniforms, setColors, FOG_F, RAMP_F, END_F } from './wave_glsl.js';
import { waveNoise } from './wave_tex.js';
import { DECOR, getDecorGeo, decorMat } from './wave_decor.js';

const L = 40; // 片側の長さ（hazards.js と同じ）
const H = 3.6; // 幕の高さ（当たりの箱は 3m。炎の先がその上へ揺れる）

const CURTAIN_V = /* glsl */ `
attribute vec4 aW; // x 壁に沿った位置（m）, y 高さ 0..1（足元の帯は横 0..1）, z 種, w 0 幕 / 1 足元
varying vec4 vW;
#include <fog_pars_vertex>
void main() {
  vW = aW;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const CURTAIN_F = /* glsl */ `
uniform float uTime;
uniform float uK;
uniform float uFlame;
uniform vec2 uGap;
uniform sampler2D uNoise;
varying vec4 vW;
${FOG_F}
${RAMP_F}
void main() {
  float x = vW.x;
  float dg = min(abs(x - uGap.x), abs(x - uGap.y));
  float far = 1.0 - smoothstep(${(L - 8).toFixed(1)}, ${L.toFixed(1)}, dg);
  float post = exp(-dg * 0.9);
  vec3 col;
  if (vW.w < 0.5) {
    float y = clamp(vW.y, 0.0, 1.0); // 補間で範囲を超えると pow(負, n) が NaN になるので抑える
    float u = x / 2.4 + vW.z * 7.3;
    float t = uTime * 1.15 + vW.z * 3.0;
    if (uFlame > 0.5) {
      float n = texture2D(uNoise, vec2(u, y * 0.6 - t)).r * 0.62 + texture2D(uNoise, vec2(u * 2.0 + 0.37, y * 1.3 - t * 1.6)).g * 0.38;
      float shape = n * 1.3 - y * 1.12 + 0.2 + post * 0.28;
      float fl = smoothstep(0.0, 0.42, shape);
      float heat = fl * (1.05 - y * 0.7);
      col = fxRamp(clamp(heat, 0.0, 1.0)) * fl * 1.05 + fxRamp(0.85) * pow(1.0 - y, 10.0) * 0.45;
    } else {
      float s = texture2D(uNoise, vec2(u * 2.5, y * 0.25 - t * 0.3)).b;
      float k = pow(1.0 - y, 1.8) * (0.25 + 1.1 * s * s) * (1.0 + post * 0.6);
      col = mix(uColor, uHot, pow(1.0 - y, 5.0)) * k * 0.75;
    }
  } else {
    float a = abs(vW.y - 0.5) * 2.0;
    float g = (1.0 - a) * (1.0 - a);
    float n = texture2D(uNoise, vec2(x * 0.21 - uTime * 0.07, vW.y * 0.5 + uTime * 0.03)).r;
    col = fxRamp(0.45 + 0.45 * n) * g * 0.6;
  }
  gl_FragColor = vec4(col * uK * far * fxFog(), 0.0);
  ${END_F}
}`;

/** 壁1枚分の形：すき間の左右に、前後2枚の幕と足元の帯（6枚の板） */
function curtainGeo(gapC, gapW, thick) {
  const pos = [];
  const w = [];
  const idx = [];
  const quad = (p, a) => {
    const b = pos.length / 3;
    pos.push(...p);
    w.push(...a);
    idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  };
  const zs = [thick * 0.32, -thick * 0.32];
  for (const s of [-1, 1]) {
    const x0 = gapC + s * (gapW / 2);
    const x1 = gapC + s * (gapW / 2 + L);
    zs.forEach((z, k) => {
      const sd = k * 0.37 + (s > 0 ? 0.11 : 0.73);
      quad([x0, 0, z, x1, 0, z, x0, H, z, x1, H, z], [x0, 0, sd, 0, x1, 0, sd, 0, x0, 1, sd, 0, x1, 1, sd, 0]);
    });
    const hw = thick / 2 + 0.9;
    quad([x0, 0.045, hw, x1, 0.045, hw, x0, 0.045, -hw, x1, 0.045, -hw], [x0, 0, 0, 1, x1, 0, 0, 1, x0, 1, 0, 1, x1, 1, 0, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const tmpO = new THREE.Object3D();

/** themeFor(color)：壁の色 → テーマ（色の系統の上書きつき。enemyfx.js） */
export function createWallFx(game, embers, themeFor) {
  const walls = new Set();

  function dress(wl) {
    const theme = themeFor(wl.color);
    const T = THEMES[theme] || THEMES.default;
    const look = WAVE_LOOK[T.look] || WAVE_LOOK.light;
    const flame = look.wall === 'flame';
    wl.mat.visible = false; // 箱は隠す（当たり判定は hazards.js の数値で、見た目と別）
    const geo = curtainGeo(wl.gapC, wl.gapW, wl.thick);
    const mat = fxMaterial({
      uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uFlame: { value: flame ? 1 : 0 }, uGap: { value: new THREE.Vector2(wl.gapC - wl.gapW / 2, wl.gapC + wl.gapW / 2) }, uNoise: { value: waveNoise() }, ...colorUniforms() },
      vertexShader: CURTAIN_V,
      fragmentShader: CURTAIN_F,
      side: THREE.DoubleSide,
    });
    setColors(mat.uniforms, wl.color, look.hot, look.hotK, look.deep);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    wl.group.add(mesh);
    const e = { wl, mesh, geo, mat, flame, t: 0, acc: 0, top: null, topMat: null, xs: null, seeds: null, D: null };
    // 炎でないテーマは、上の縁と足元に形のある飾り（今までの見た目）
    if (!flame) {
      const D = DECOR[T.decor] ? T.decor : 'spark';
      const xs = [];
      for (const s of [1, -1]) for (let d = 0; d < L; d += WALL.every) xs.push(wl.gapC + s * (wl.gapW / 2 + 0.3 + d));
      e.D = D;
      e.xs = xs;
      e.seeds = xs.map(() => Math.random());
      e.topMat = decorMat(D, wl.color);
      e.top = new THREE.InstancedMesh(getDecorGeo(D), e.topMat, xs.length * 2);
      e.top.frustumCulled = false;
      wl.group.add(e.top);
    }
    walls.add(e);
  }

  function drop(e) {
    e.wl.group.remove(e.mesh);
    if (e.top) e.wl.group.remove(e.top);
    e.geo.dispose();
    e.mat.dispose();
    if (e.top) {
      e.topMat.dispose();
      e.top.dispose();
    }
    walls.delete(e);
  }

  function update(dt, time) {
    for (const e of walls) {
      const wl = e.wl;
      if (!wl.group.parent) {
        drop(e);
        continue;
      }
      e.t += dt;
      const u = e.mat.uniforms;
      u.uTime.value = e.t;
      u.uK.value = Math.min(1.2, wl.mat.opacity / 0.75); // 動き出す前の点滅（hazards.js）をそのまま使う
      // 火の粉：壁の長さに沿って時間あたりの数で
      if (e.flame && isHigh()) {
        e.acc += 70 * dt * u.uK.value;
        const yaw = wl.yaw;
        const cs = Math.cos(yaw);
        const sn = Math.sin(yaw);
        const gp = wl.group.position;
        while (e.acc >= 1) {
          e.acc -= 1;
          const s = Math.random() < 0.5 ? -1 : 1;
          const lx = wl.gapC + s * (wl.gapW / 2 + Math.random() * Math.random() * L * 0.6);
          const lz = (Math.random() - 0.5) * wl.thick;
          embers.emit(gp.x + cs * lx + sn * lz, 0.3 + Math.random() * 2.2, gp.z - sn * lx + cs * lz, sn * wl.speed * 0.3, 1.5 + Math.random() * 2.5, cs * wl.speed * 0.3,
            0.6 + Math.random() * 0.8, 0.06 + Math.random() * 0.08, Math.random() < 0.3 ? 0xffe0a0 : wl.color, 1);
        }
      }
      if (e.top) {
        const DD = DECOR[e.D];
        const n = e.xs.length;
        for (let i = 0; i < n; i++) {
          const sd = e.seeds[i];
          let s = WALL.decorSize * (0.7 + sd * 0.6);
          if (DD.flicker) s *= 0.75 + 0.35 * Math.sin(time * 16 * DD.flicker + sd * 20);
          for (let k = 0; k < 2; k++) {
            tmpO.position.set(e.xs[i] + (k ? 0.5 : 0), k ? 0 : 3, (k ? -1 : 1) * (wl.thick / 2 + 0.05));
            tmpO.rotation.set((DD.tilt || 0) * (k ? -1 : 1) * 0.5 + (DD.tumble ? sd * 6 : 0), 0, 0);
            tmpO.scale.setScalar(s * (k ? 0.8 : 1.1));
            tmpO.updateMatrix();
            e.top.setMatrixAt(i * 2 + k, tmpO.matrix);
          }
        }
        e.top.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function clear() {
    for (const e of walls) drop(e);
  }

  return { dress, update, clear };
}
