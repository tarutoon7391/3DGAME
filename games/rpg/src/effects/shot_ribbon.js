// 弾の光の筋・煙の筋（カメラの方を向く帯）。全部の帯で描画は1回（帯が無いフレームは描かない）
//   line(...)  ：このフレームだけの帯（飛んでいる弾の光の尾・稲妻・光の輪など。毎フレーム出し直す）
//   timed(...) ：寿命のある帯（銃口の炎・残る煙の筋・消えた弾の尾）。薄れながら太り、昇る
//   帯は「端が丸いカプセル」。両端の太さ・濃さを別々に持ち、芯（白く熱い細い線）を足せる。長さ0なら丸い光
//   種類 0＝光（足し算で光る）／1＝煙（下の色を隠す。灰色の筋・暗い影の筋）
//   遠くでも 1.3 ピクセルより細くしない（その分だけ薄くする）ので、遠くの弾の筋もちらつかずに見える
import * as THREE from 'three';
import { quietly } from './core_rng.js';

const MAX = 1024;
const MAX_TIMED = 384;
const STRIDE = 16; // 1本の float の数（vec4 x 4）

const VERT = /* glsl */ `
uniform float uViewH;
attribute vec4 aA; // 端A の位置・太さ（半径）
attribute vec4 aB; // 端B の位置・太さ
attribute vec4 aC; // 色（線形）・明るさ
attribute vec4 aD; // 端A の濃さ・端B の濃さ・芯の太さ（半径に対する割合。0 で芯なし）・種類
varying vec3 vCol;
varying float vI;
varying vec4 vD;
varying float vS;
varying float vT;
varying float vL;
varying float vWA;
varying float vWB;
varying float vFade;
varying float vFogD;
void main() {
  vec4 va = modelViewMatrix * vec4(aA.xyz, 1.0);
  vec4 vb = modelViewMatrix * vec4(aB.xyz, 1.0);
  // カメラの後ろへはみ出す端は、カメラの少し前で切る（割る数は 0 にならない）
  float zc = -0.05;
  if (va.z > zc && vb.z > zc) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  if (va.z > zc) va = mix(vb, va, (vb.z - zc) / (vb.z - va.z));
  if (vb.z > zc) vb = mix(va, vb, (va.z - zc) / (va.z - vb.z));
  vec2 d = vb.xy - va.xy;
  float L = length(d);
  vec2 dir = L > 1e-5 ? d / L : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  // 1ピクセルの大きさ（m）＝ 2 * 深さ / (投影の縦の倍率 * 画面の高さ)
  float px = 2.0 / max(projectionMatrix[1][1] * uViewH, 1.0);
  float pa = px * max(-va.z, 0.05) * 1.3;
  float pb = px * max(-vb.z, 0.05) * 1.3;
  float wa = max(aA.w, pa);
  float wb = max(aB.w, pb);
  float wm = max(wa, wb);
  bool atA = position.x < 0.5;
  float s = atA ? -wa : L + wb;
  vec4 p = atA ? va : vb;
  p.xy = va.xy + dir * s + nrm * (position.y * wm);
  gl_Position = projectionMatrix * p;
  vS = s;
  vT = position.y * wm;
  vL = L;
  vWA = wa;
  vWB = wb;
  vFade = atA ? aA.w / max(wa, 1e-5) : aB.w / max(wb, 1e-5);
  vCol = aC.rgb;
  vI = aC.a;
  vD = aD;
  vFogD = -p.z;
}`;

const FRAG = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
varying vec3 vCol;
varying float vI;
varying vec4 vD;
varying float vS;
varying float vT;
varying float vL;
varying float vWA;
varying float vWB;
varying float vFade;
varying float vFogD;
void main() {
  float sc = clamp(vS, 0.0, vL);
  float u = vL > 1e-4 ? sc / vL : 1.0;
  float w = max(mix(vWA, vWB, u), 1e-4);
  float q = length(vec2(vS - sc, vT)) / w; // 0＝芯、1＝ふち
  if (q >= 1.0) discard;
  float a = max(mix(vD.x, vD.y, u), 0.0) * clamp(vFade, 0.0, 1.0);
  float e = 1.0 - q;
  float g = 0.72 * e * e + 0.28 * e; // 芯のまわりは濃く、ふちへ長くうすく
  vec3 add = vec3(0.0);
  vec3 smk = vec3(0.0);
  float al = 0.0;
  if (vD.w < 0.5) {
    // 光：色のにじみ＋白く熱い芯
    float cf = vD.z;
    float core = cf > 0.001 ? pow(max(1.0 - q / cf, 0.0), 1.5) : 0.0;
    add = (vCol * g + vec3(1.0, 0.96, 0.88) * core * 1.6) * vI * a;
  } else {
    // 煙：下の色を隠す
    al = clamp(g * a, 0.0, 1.0);
    smk = vCol;
  }
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogD * vFogD);
    #else
      fogF = smoothstep(fogNear, fogFar, vFogD);
    #endif
    smk = mix(smk, fogColor, fogF);
  #endif
  add *= 1.0 - fogF;
  #ifdef TONE_MAPPING
    add = toneMapping(add);
    smk = toneMapping(smk);
  #endif
  add = linearToOutputTexel(vec4(add, 1.0)).rgb;
  smk = linearToOutputTexel(vec4(smk, 1.0)).rgb;
  gl_FragColor = vec4(add + smk * al, al);
}`;

/** 色（0xRRGGBB）→ 線形の [r,g,b]。同じ色は使い回す */
const colCache = new Map();
export function linCol(hex) {
  let c = colCache.get(hex);
  if (!c) {
    const t = new THREE.Color(hex);
    c = [t.r, t.g, t.b];
    colCache.set(hex, c);
  }
  return c;
}

const systems = new WeakMap();
/** scene ごとに1つの帯の仕組み（無ければ作る）。進めるのはプレイヤーの弾の描き係（effects/shot_fx.js の end） */
export function shotRibbons(scene) {
  let s = systems.get(scene);
  if (!s) {
    s = createRibbons(scene);
    systems.set(scene, s);
  }
  return s;
}

function createRibbons(scene) {
  const data = new Float32Array(MAX * STRIDE);
  const vp = new THREE.Vector4();
  const { mesh, mat, buf, geo } = quietly(() => {
    const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
    buf.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    ['aA', 'aB', 'aC', 'aD'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    geo.instanceCount = 0;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uViewH: { value: 1080 } }]);
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5; // 地面の跡・予兆より後、技の粒（6）より前。一人称の手（10000）より前
    mesh.name = 'shotRibbons';
    return { mesh, mat, buf, geo };
  });
  // 最初の1回だけ帯0本で描いてシェーダを用意しておく（初めて撃った瞬間のカクつき防止）
  let warm = true;
  mesh.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(vp);
    mat.uniforms.uViewH.value = Math.max(1, vp.w);
  };
  mesh.onAfterRender = () => {
    if (warm) {
      warm = false;
      if (n === 0) mesh.visible = false;
    }
  };
  scene.add(mesh);

  let n = 0;
  const range = { start: 0, count: 0 };

  /** 1本書く（中身） */
  function put(ax, ay, az, bx, by, bz, w0, w1, r, g, b, I, a0, a1, core, mode) {
    if (n >= MAX) return;
    const o = n * STRIDE;
    data[o] = ax;
    data[o + 1] = ay;
    data[o + 2] = az;
    data[o + 3] = w0;
    data[o + 4] = bx;
    data[o + 5] = by;
    data[o + 6] = bz;
    data[o + 7] = w1;
    data[o + 8] = r;
    data[o + 9] = g;
    data[o + 10] = b;
    data[o + 11] = I;
    data[o + 12] = a0;
    data[o + 13] = a1;
    data[o + 14] = core;
    data[o + 15] = mode;
    n++;
  }
  /** このフレームだけの帯。col は linCol の [r,g,b]、I は明るさ、a0・a1 は両端の濃さ、core は芯の太さ（0〜1）、mode 0 光／1 煙 */
  function line(ax, ay, az, bx, by, bz, w0, w1, col, I, a0, a1, core = 0, mode = 0) {
    put(ax, ay, az, bx, by, bz, w0, w1, col[0], col[1], col[2], I, a0, a1, core, mode);
  }

  // ---- 寿命のある帯（型つき配列。毎回 new しない） ----
  const TS = 21; // 1本の値の数
  const td = new Float32Array(MAX_TIMED * TS);
  let nt = 0;
  /**
   * 寿命のある帯。life 秒で消える。grow：最後に太さが何倍増えるか、rise：昇る速さ（m/秒）、
   * pw：薄れ方（(1-経過の割合)^pw。大きいほど早く薄れる）
   */
  function timed(ax, ay, az, bx, by, bz, w0, w1, col, I, a0, a1, core, mode, life, grow = 0, rise = 0, pw = 1) {
    if (nt >= MAX_TIMED || !(life > 0)) return;
    const o = nt * TS;
    td[o] = ax;
    td[o + 1] = ay;
    td[o + 2] = az;
    td[o + 3] = bx;
    td[o + 4] = by;
    td[o + 5] = bz;
    td[o + 6] = w0;
    td[o + 7] = w1;
    td[o + 8] = col[0];
    td[o + 9] = col[1];
    td[o + 10] = col[2];
    td[o + 11] = I;
    td[o + 12] = a0;
    td[o + 13] = a1;
    td[o + 14] = core;
    td[o + 15] = mode;
    td[o + 16] = 0; // 経過
    td[o + 17] = life;
    td[o + 18] = grow;
    td[o + 19] = rise;
    td[o + 20] = Math.max(0.2, pw);
    nt++;
  }

  return {
    line,
    timed,
    begin() {
      n = 0;
    },
    /** 寿命のある帯を進めて書き足し、GPU へ送る */
    end(dt) {
      for (let i = 0; i < nt; i++) {
        const o = i * TS;
        td[o + 16] += dt;
        if (td[o + 16] >= td[o + 17]) {
          // 最後の1本と入れ替えて詰める
          nt--;
          if (i < nt) td.copyWithin(o, nt * TS, nt * TS + TS);
          i--;
          continue;
        }
        const k = td[o + 16] / td[o + 17];
        const f = (1 - k) ** td[o + 20];
        const gw = 1 + td[o + 18] * k;
        const up = td[o + 19] * td[o + 16];
        put(td[o], td[o + 1] + up, td[o + 2], td[o + 3], td[o + 4] + up, td[o + 5], td[o + 6] * gw, td[o + 7] * gw,
          td[o + 8], td[o + 9], td[o + 10], td[o + 11], td[o + 12] * f, td[o + 13] * f, td[o + 14], td[o + 15]);
      }
      geo.instanceCount = n;
      if (n > 0) {
        range.start = 0;
        range.count = n * STRIDE;
        buf.updateRanges.length = 0;
        buf.updateRanges.push(range);
        buf.needsUpdate = true;
      }
      if (!warm) mesh.visible = n > 0;
    },
    /** 全部消す（エリアの切り替え） */
    clear() {
      n = 0;
      nt = 0;
      geo.instanceCount = 0;
      if (!warm) mesh.visible = false;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
