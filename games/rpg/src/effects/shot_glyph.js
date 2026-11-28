// 弾の記号の粒（音符・十字・雪の結晶・ハート・花・羽根・魔法陣・お札の文字…）：系統ごとの目印。絵は effects/shot_glyphtex.js
//   emit()   ：寿命のある粒（CPU で動かす。浮かぶ・落ちる・ゆれる・床で止まる）
//   sprite() ：このフレームだけ、弾の芯に重ねる記号（聖のきらめき・氷の結晶・魔法陣）
//   全部で描画は1回（粒も記号も無いフレームは描かない）。毎フレーム new しない
//   重ね方は乗算済みアルファ：色を足して光らせつつ、occl の分だけ下を隠す（昼の明るい地面でも形が読める）
import * as THREE from 'three';
import { quietly } from './core_rng.js';
import { glyphAtlas } from './shot_glyphtex.js';

const MAX = 448; // 描く数の上限（粒＋記号）
const MAXP = 384; // 粒の上限
const MAXS = MAX - MAXP; // 1フレームの記号の上限
const STRIDE = 12; // 描く1つの float の数（vec4 x 3）
const NV = 24; // 粒1つの値の数

const VERT = /* glsl */ `
attribute vec4 aP; // 位置・大きさ（直径 m）
attribute vec4 aC; // 色（線形）・濃さ
attribute vec4 aT; // 回転・絵の番号・下を隠す強さ・明るさ
varying vec2 vUv;
varying vec4 vC;
varying float vOcc;
varying float vI;
varying float vFogD;
void main() {
  vec4 mv = modelViewMatrix * vec4(aP.xyz, 1.0);
  float cs = cos(aT.x);
  float sn = sin(aT.x);
  vec2 c = position.xy;
  mv.xy += vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * aP.w;
  // 体や床にめり込んで欠けないよう、少しカメラ側へ寄せる（長さ 0 の向きは使わない）
  float L = length(mv.xyz);
  if (L > 1e-4) mv.xyz -= (mv.xyz / L) * min(aP.w * 0.35, L * 0.5);
  gl_Position = projectionMatrix * mv;
  float t = floor(aT.y + 0.5);
  float col = mod(t, 4.0);
  float row = floor(t / 4.0 + 0.01);
  vec2 uv = clamp(c + 0.5, 0.02, 0.98);
  vUv = vec2((col + uv.x) * 0.25, 1.0 - (row + 1.0 - uv.y) * 0.25);
  vC = aC;
  vOcc = aT.z;
  vI = aT.w;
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
varying vec4 vC;
varying float vOcc;
varying float vI;
varying float vFogD;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float A = clamp(vC.a, 0.0, 1.0);
  float body = t.r * A; // くっきりした形
  float halo = max(t.a - t.r, 0.0) * A; // まわりのぼかした光
  float occ = clamp(vOcc, 0.0, 1.0);
  float rim = t.g * A * occ * 0.55; // 形の縁：下を少し暗くする（明るい昼の地面でも形が読める）
  if (body + halo + rim < 0.004) discard;
  // 形は色の芯を少し白く、まわりは色の光
  vec3 add = (mix(vC.rgb, vec3(1.0), 0.25) * body + vC.rgb * halo * 0.6) * max(vI, 0.0);
  float al = clamp(body * occ + rim, 0.0, 1.0);
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogD * vFogD);
    #else
      fogF = smoothstep(fogNear, fogFar, vFogD);
    #endif
  #endif
  add *= 1.0 - fogF;
  al *= 1.0 - fogF;
  #ifdef TONE_MAPPING
    add = toneMapping(add);
  #endif
  add = linearToOutputTexel(vec4(add, 1.0)).rgb;
  gl_FragColor = vec4(add, al);
}`;

/** 使い回しの設定（emit に渡す）。reset してから値を入れる */
export function glyphOpt() {
  const o = {};
  o.reset = () => {
    o.rot = undefined; // 最初の回転（省略でばらばら）
    o.spin = 0; // 回る速さ（rad/秒）
    o.drag = 0; // 空気抵抗
    o.grav = 0; // 落ちる強さ（負で昇る）
    o.sway = 0; // 左右のゆれ（m）
    o.occl = 0.45; // 下を隠す強さ
    o.I = 1.3; // 明るさ
    o.fadeIn = 0.06; // 現れるまでの秒数
    o.floor = 0.06; // 床の高さ（ここで止まる）
    return o;
  };
  return o.reset();
}
const DEF = glyphOpt();

const systems = new WeakMap();
/** scene ごとに1つ（無ければ作る）。進めるのはプレイヤーの弾の描き係（effects/shot_fx.js の begin・end） */
export function shotGlyphs(scene) {
  let s = systems.get(scene);
  if (!s) {
    s = createGlyphs(scene);
    systems.set(scene, s);
  }
  return s;
}

function createGlyphs(scene) {
  const data = new Float32Array(MAX * STRIDE);
  const { mesh, mat, buf, geo } = quietly(() => {
    const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
    buf.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    ['aP', 'aC', 'aT'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    geo.instanceCount = 0;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    uniforms.uMap = { value: glyphAtlas() };
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7; // 技の粒（6）より後。一人称の手（10000）より前
    mesh.name = 'shotGlyphs';
    return { mesh, mat, buf, geo };
  });
  // 最初の1回だけ0個で描いてシェーダを用意しておく（初めて記号が出た瞬間のカクつき防止）
  let warm = true;
  mesh.onAfterRender = () => {
    if (warm) {
      warm = false;
      if (geo.instanceCount === 0) mesh.visible = false;
    }
  };
  scene.add(mesh);

  const pv = new Float32Array(MAXP * NV); // 粒の値
  let np = 0;
  const sp = new Float32Array(MAXS * STRIDE); // このフレームの記号
  let ns = 0;
  const range = { start: 0, count: 0 };

  /**
   * 寿命のある粒を1つ。tile：絵の番号（GT）、col：線形の [r,g,b]、alpha：濃さ、o：glyphOpt の設定
   * いっぱいなら一番古いもの（先頭）を上書きする
   */
  function emit(tile, x, y, z, vx, vy, vz, life, s0, s1, col, alpha, o = DEF) {
    if (!(life > 0)) return;
    let i = np;
    if (i >= MAXP) i = (Math.random() * MAXP) | 0;
    else np++;
    const b = i * NV;
    pv[b] = x;
    pv[b + 1] = y;
    pv[b + 2] = z;
    pv[b + 3] = vx;
    pv[b + 4] = vy;
    pv[b + 5] = vz;
    pv[b + 6] = 0;
    pv[b + 7] = life;
    pv[b + 8] = s0;
    pv[b + 9] = s1;
    pv[b + 10] = o.rot ?? Math.random() * 6.283;
    pv[b + 11] = o.spin;
    pv[b + 12] = col[0];
    pv[b + 13] = col[1];
    pv[b + 14] = col[2];
    pv[b + 15] = alpha;
    pv[b + 16] = tile;
    pv[b + 17] = o.occl;
    pv[b + 18] = o.drag;
    pv[b + 19] = o.grav;
    pv[b + 20] = o.sway;
    pv[b + 21] = Math.random() * 6.283;
    pv[b + 22] = o.I;
    pv[b + 23] = Math.max(0.001, o.fadeIn);
    if (pv[b + 1] < o.floor) pv[b + 1] = o.floor;
  }

  /** このフレームだけの記号（弾の芯に重ねる）。size：直径 m */
  function sprite(tile, x, y, z, size, rot, col, alpha, occl = 0.3, I = 1.4) {
    if (ns >= MAXS) return;
    const o = ns * STRIDE;
    sp[o] = x;
    sp[o + 1] = y;
    sp[o + 2] = z;
    sp[o + 3] = size;
    sp[o + 4] = col[0];
    sp[o + 5] = col[1];
    sp[o + 6] = col[2];
    sp[o + 7] = alpha;
    sp[o + 8] = rot;
    sp[o + 9] = tile;
    sp[o + 10] = occl;
    sp[o + 11] = I;
    ns++;
  }

  /** 粒を進めて、粒と記号を描く配列に書き、GPU へ送る（フレームの最後に1回） */
  function update(dt) {
    let n = 0;
    for (let i = 0; i < np; i++) {
      const b = i * NV;
      pv[b + 6] += dt;
      const age = pv[b + 6];
      const life = pv[b + 7];
      if (age >= life) {
        // 最後のものと入れ替えて詰める
        np--;
        if (i < np) pv.copyWithin(b, np * NV, np * NV + NV);
        i--;
        continue;
      }
      if (dt > 0) {
        const k = pv[b + 18] > 0 ? Math.exp(-pv[b + 18] * dt) : 1;
        pv[b + 3] *= k;
        pv[b + 5] *= k;
        pv[b + 4] = pv[b + 4] * k - pv[b + 19] * dt;
        pv[b] += pv[b + 3] * dt;
        pv[b + 1] += pv[b + 4] * dt;
        pv[b + 2] += pv[b + 5] * dt;
        pv[b + 10] += pv[b + 11] * dt;
        if (pv[b + 1] < 0.06) {
          // 床で止まる（横の勢いも消す）
          pv[b + 1] = 0.06;
          pv[b + 3] = 0;
          pv[b + 4] = 0;
          pv[b + 5] = 0;
          pv[b + 11] *= 0.2;
        }
      }
      const k = age / life;
      const grow = 1 - (1 - k) * (1 - k);
      const fade = Math.min(1, age / pv[b + 23]) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
      // 左右のゆれ（積分しないで位置にだけ足す）
      const sw = pv[b + 20] * Math.sin(pv[b + 21] + age * 2.6);
      const o = n * STRIDE;
      data[o] = pv[b] + sw * Math.cos(pv[b + 21]);
      data[o + 1] = pv[b + 1];
      data[o + 2] = pv[b + 2] + sw * Math.sin(pv[b + 21]);
      data[o + 3] = pv[b + 8] + (pv[b + 9] - pv[b + 8]) * grow;
      data[o + 4] = pv[b + 12];
      data[o + 5] = pv[b + 13];
      data[o + 6] = pv[b + 14];
      data[o + 7] = pv[b + 15] * fade;
      data[o + 8] = pv[b + 10] + 0.35 * Math.sin(pv[b + 21] + age * 2.6) * (pv[b + 20] > 0 ? 1 : 0);
      data[o + 9] = pv[b + 16];
      data[o + 10] = pv[b + 17];
      data[o + 11] = pv[b + 22];
      n++;
    }
    if (ns) {
      data.set(sp.subarray(0, ns * STRIDE), n * STRIDE);
      n += ns;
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
  }

  return {
    emit,
    sprite,
    /** フレームの最初：このフレームの記号を空にする */
    begin() {
      ns = 0;
    },
    update,
    /** 全部消す（エリアの切り替え） */
    clear() {
      np = 0;
      ns = 0;
      geo.instanceCount = 0;
      if (!warm) mesh.visible = false;
    },
    /** 生きている粒の数（確認用） */
    count() {
      return np;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
