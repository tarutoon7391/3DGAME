// 粒（fx.burst）の材質（W4 CORE）。core_particles.js が使う
//
// どちらも「四角1枚 × 粒の数」をインスタンスで1回で描く。粒ごとの値は3つの vec4：
//   aA = 位置 xyz・経過 k（0..1。負なら消えている）
//   aB = 火花：速度 xyz・大きさ ／ 土煙：回転・0・0・大きさ
//   aC = 色 rgb（リニア）・種類＋種（整数部＝種類、小数部＝0..1 の種）
// 火花（明るい色）：カメラを向く光の粒。速いものは速度の向きに伸びて尾を引く。白い芯 → 色 → 冷めた色。
//   前乗算アルファ：色は足し算で光り、芯だけ少し背景を隠す（明るい床でも見える）
// 土煙・破片（暗い色）：ライトで陰が付く板（球のような法線）。ふわっと広がる煙と、跳ねる破片
import * as THREE from 'three';

/** 火花の種類（aC の整数部） */
export const SPARK = 0;
export const FLASH = 2; // はじけた瞬間の丸い光

const SPARK_VERT = /* glsl */`
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aC;
uniform float uStretch;
varying vec2 vM;      // 粒の中心からの位置（m）。y は進む向き（+が前）
varying vec3 vShape;  // x 幅、y 半径、z 尾の長さ（m）
varying vec4 vCol;    // rgb 色、a 経過
varying vec2 vKS;     // 種類・種
#include <fog_pars_vertex>
void main() {
  float k = aA.w;
  float alive = step(0.0, k);
  float kind = floor(aC.a);
  vec4 mvPosition = viewMatrix * vec4(aA.xyz, 1.0);
  vec3 vv = mat3(viewMatrix) * aB.xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 0.001 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 side = vec2(dir.y, -dir.x); // (side, dir) を (x, y) と同じ向きにする（裏向きで消えないように）
  float size;
  float len;
  if (kind > 1.5) {
    size = aB.w * (0.6 + 0.9 * k);
    len = 0.0;
  } else {
    size = aB.w * (1.0 - 0.35 * k * k);
    len = min(sp * uStretch, size * 6.0);
  }
  size *= alive;
  float w = size;
  float along = position.y > 0.0 ? size : -(size + len);
  vM = vec2(position.x * w, along);
  mvPosition.xy += side * vM.x + dir * vM.y;
  gl_Position = projectionMatrix * mvPosition;
  vShape = vec3(w, size, len);
  vCol = vec4(aC.rgb, k);
  vKS = vec2(kind, fract(aC.a));
  #include <fog_vertex>
}
`;

const SPARK_FRAG = /* glsl */`
uniform float uGain;
varying vec2 vM;
varying vec3 vShape;
varying vec4 vCol;
varying vec2 vKS;
#include <fog_pars_fragment>
void main() {
  // 頭（0）から尾（-len）までの線分からの距離で描く（光のにじみは同じ幅のカプセル、芯だけ尾へ細くなる）
  float len = vShape.z;
  float dy = clamp(vM.y, -len, 0.0);
  float tailK = len > 1e-4 ? -dy / len : 0.0;
  vec2 q = vec2(vM.x, vM.y - dy) / max(vShape.y, 1e-4);
  float d2 = dot(q, q);
  if (d2 >= 1.0) discard;
  float cw = mix(1.0, 0.3, tailK);
  float k = vCol.a;
  vec3 c = vCol.rgb;
  float seed = vKS.y;
  vec3 E;
  float O;
  if (vKS.x > 1.5) {
    // はじけた瞬間の光：やわらかい丸が広がりながら消える
    float f = exp(-d2 * 3.5) * (1.0 - d2) * (1.0 - k) * (1.0 - k);
    E = mix(c, vec3(1.0, 0.95, 0.86), 0.2) * f * 0.25;
    O = 0.0;
  } else {
    float core = exp(-d2 * 30.0 / (cw * cw));
    float halo = exp(-d2 * 9.0) * 0.13 * (1.0 - 0.6 * tailK);
    float body = (core + halo) * (1.0 - smoothstep(0.6, 1.0, d2)) * mix(1.0, 0.15, tailK);
    float life = smoothstep(0.0, 0.04, k) * (1.0 - smoothstep(0.45, 1.0, k));
    float flick = 0.82 + 0.18 * sin(k * (22.0 + seed * 34.0) + seed * 40.0);
    vec3 hot = mix(c, vec3(1.0, 0.94, 0.8), 0.3);
    vec3 cool = c * (0.5 + 0.5 * c);
    vec3 cc = mix(hot, cool, smoothstep(0.08, 0.75, k));
    cc = mix(cc, vec3(1.0, 0.97, 0.9), core * 0.35 * (1.0 - k));
    float I = body * life * flick;
    E = cc * I * uGain;
    O = core * life * 0.4 * (1.0 - tailK);
  }
  gl_FragColor = vec4(E, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(gl_FragColor.rgb * (1.0 - fogF), O * (1.0 - fogF));
}
`;

/** 火花の材質（ShaderMaterial・前乗算アルファ） */
export function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uStretch: { value: 0.035 }, // 速さ（m/秒）× これ ＝ 尾の長さ（m）
      uGain: { value: 1.3 },
    },
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    fog: true,
  });
}

/**
 * 土煙・破片の材質（MeshStandardMaterial を書き換えて、カメラを向く板にする）。
 * 法線は板の中心から外へ傾けた「球の向き」にして、上が明るく下が暗い丸みを出す。シーンのライト（太陽・松明・ランタン）と
 * 環境光（W1 が scene.environment を使えばそれも）で、まわりの物と同じように照らされる
 * aC の整数部：0・1 = 煙（広がって消える）、2・3 = 破片（硬い形。最後に小さくなって消える）
 */
export function dustMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aC;
varying vec3 vDCol;
varying vec2 vDUv;
varying float vDA;`)
      .replace('#include <normal_vertex>', 'vNormal = normalize(vec3(position.xy * 0.9, 1.0));')
      .replace('#include <project_vertex>', `
float dk = aA.w;
float dAlive = step(0.0, dk);
float cell = floor(aC.a);
float chunk = step(1.5, cell);
float grow = mix(0.75 + 1.7 * sqrt(max(dk, 0.0)), 1.0 - 0.6 * smoothstep(0.7, 1.0, dk), chunk);
float ds = aB.w * dAlive * grow;
vec2 cs = vec2(cos(aB.x), sin(aB.x));
vec2 rc = vec2(cs.x * position.x - cs.y * position.y, cs.y * position.x + cs.x * position.y);
vec4 mvPosition = viewMatrix * vec4(aA.xyz, 1.0);
mvPosition.xy += rc * ds;
gl_Position = projectionMatrix * mvPosition;
vDUv = (vec2(mod(cell, 2.0), floor(cell * 0.5)) + vec2(position.x, -position.y) * 0.5 + 0.5) * 0.5;
vDCol = aC.rgb;
vDA = dAlive * mix(smoothstep(0.0, 0.07, dk) * pow(max(1.0 - dk, 0.0), 1.5) * 0.8, 1.0 - smoothstep(0.82, 1.0, dk), chunk);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uAtlas;
varying vec3 vDCol;
varying vec2 vDUv;
varying float vDA;`)
      .replace('#include <map_fragment>', `
vec4 dTex = texture2D(uAtlas, vDUv);
diffuseColor.rgb *= vDCol * (0.72 + 0.56 * dTex.r);
diffuseColor.a *= dTex.a * vDA;
if (diffuseColor.a < 0.004) discard;`);
  };
  m.customProgramCacheKey = () => 'rpg-core-dust';
  return m;
}

/**
 * 土煙・破片の形（2×2 のアトラス。左上・右上＝煙、左下・右下＝破片）。
 * 起動時に作るので、乱数は種つきの rng（Math.random は使わない）
 */
export function dustAtlas(rng) {
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * 2;
  const c = cv.getContext('2d');
  // 煙：やわらかい丸をいくつも重ねた塊
  for (let cell = 0; cell < 2; cell++) {
    const ox = cell * S + S / 2;
    const oy = S / 2;
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * S * 0.16;
      const x = ox + Math.cos(a) * r;
      const y = oy + Math.sin(a) * r;
      const rad = S * (0.14 + rng() * 0.16);
      const v = Math.round(170 + rng() * 85);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${v},${v},${v},0.55)`);
      g.addColorStop(0.6, `rgba(${v},${v},${v},0.25)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g;
      c.fillRect(ox - S / 2, 0, S, S);
    }
  }
  // 破片：ごつごつした多角形（上が少し明るい）
  for (let cell = 0; cell < 2; cell++) {
    const ox = cell * S + S / 2;
    const oy = S + S / 2;
    const n = 5 + Math.floor(rng() * 3);
    const stretch = cell ? 0.62 : 1;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.5;
      const r = S * (0.26 + rng() * 0.16);
      const x = ox + Math.cos(a) * r;
      const y = oy + Math.sin(a) * r * stretch;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.closePath();
    const g = c.createLinearGradient(ox, oy - S * 0.35, ox, oy + S * 0.35);
    g.addColorStop(0, 'rgb(255,255,255)');
    g.addColorStop(1, 'rgb(150,150,150)');
    c.fillStyle = g;
    c.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false; // キャンバスの上＝uv の 0（行0＝煙、行1＝破片）
  return tex;
}
