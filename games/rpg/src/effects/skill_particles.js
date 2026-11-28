// 技エフェクトの粒（炎・煙・火の粉・光）を GPU でまとめて描く仕組み。全部の粒で描画は1回
//   粒の動きは生まれたときの値（位置・速さ・抵抗・浮力）から頂点シェーダが時刻で計算するので、毎フレームの CPU の仕事は時刻を進めるだけ
//   重ね方は「乗算済みアルファ」：光る粒は足し算、煙は下の色を隠す。同じ1回の描画で両方できる
//   霧：光る粒は霧の中で黒へ（足さなくなる）、煙は霧の色へ溶ける（THREE.Fog・FogExp2 の両方に対応）
// 使い方：const P = skillParticles(scene); P.emit(KIND.FIRE, x, y, z, vx, vy, vz, life, s0, s1, pal, opt)
//   更新は skillfx.js の update から P.update(dt)（ゲームが止まっている間は粒も止まる）
import * as THREE from 'three';
import { particleAtlas } from './skill_tex.js';

const MAX = 3072;
const STRIDE = 28; // 1粒の float の数（vec4 x 7）
const FLAT = 32; // 種類コードに足すと「地面に寝かせた板」（光の輪・地面の光など。カメラの方を向かない）

/** 粒の種類。tile：0〜3・5〜7 で模様を固定、省略（4）で毎回ばらばら */
export const KIND = { FIRE: 0, SMOKE: 1, SPARK: 2, GLOW: 3 };
/** 光の模様（GLOW の tile）。flare 横に伸びる光の筋 / shard ひし形のかけら / rune 文字の印 */
export const GLOW_TILE = { soft: 0, star: 1, ring: 2, wisp: 3, flare: 5, shard: 6, rune: 7 };

const VERT = /* glsl */ `
uniform float uTime;
attribute vec4 aP; // 位置 xyz・生まれた時刻
attribute vec4 aV; // 速さ xyz・寿命
attribute vec4 aS; // 大きさ（最初・最後）・回転・回転の速さ（火の粉は伸び）
attribute vec4 aM; // 抵抗・上向きの加速・種類コード・濃さ
attribute vec4 aC0; // 熱い色・ゆらぎ
attribute vec4 aC1; // まん中の色・隠す強さ（炎）
attribute vec4 aC2; // 冷めた色（煙の色）・現れる速さ
varying vec2 vUv;
varying vec2 vTile;
varying float vK;
varying float vKind;
varying float vA;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vC2;
varying float vY;
varying float vFogD;
float hash(vec4 p) { return fract(sin(dot(p, vec4(12.9898, 78.233, 37.719, 4.581))) * 43758.5453); }
void main() {
  float age = uTime - aP.w;
  float life = aV.w;
  if (age < 0.0 || age >= life) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float k = age / life;
  float dr = max(aM.x, 0.001);
  vec3 pos = aP.xyz + aV.xyz * ((1.0 - exp(-dr * age)) / dr);
  pos.y += 0.5 * aM.y * age * age;
  float isFlat = step(31.5, aM.z);
  float code = aM.z - isFlat * 32.0;
  float kind = floor(code / 8.0 + 0.01);
  float tsel = code - kind * 8.0;
  float tile = abs(tsel - 4.0) < 0.5 ? floor(hash(aP) * 3.999) : tsel;
  vTile = vec2(mod(tile, 4.0) * 0.25, floor(tile / 4.0 + 0.01) * 0.5);
  float grow = 1.0 - (1.0 - k) * (1.0 - k);
  float size = mix(aS.x, aS.y, grow);
  vec2 c = position.xy;
  if (isFlat > 0.5) {
    // 地面に寝かせた板：世界の XZ 平面で回す（光の輪・地面の光）。地面の近くで薄くしない
    float rot = aS.z + aS.w * age;
    float cs = cos(rot);
    float sn = sin(rot);
    vec2 o2 = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * size;
    vec4 fmv = modelViewMatrix * vec4(pos.x + o2.x, pos.y, pos.z + o2.y, 1.0);
    gl_Position = projectionMatrix * fmv;
    vY = 1.0;
    vUv = c + 0.5;
    vK = k;
    vKind = kind;
    vA = aM.w;
    vC0 = aC0;
    vC1 = aC1;
    vC2 = aC2;
    vFogD = -fmv.z;
    return;
  }
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec2 off;
  if (kind > 1.5 && kind < 2.5) {
    // 火の粉：画面の上で進む向きに伸ばす（速いほど長い筋）
    vec3 vel = aV.xyz * exp(-dr * age);
    vel.y += aM.y * age;
    vec2 sv = (modelViewMatrix * vec4(vel, 0.0)).xy;
    float L = length(sv);
    vec2 d = L > 1e-4 ? sv / L : vec2(0.0, 1.0);
    off = d * (c.y * (size + aS.w * L)) + vec2(-d.y, d.x) * (c.x * size);
  } else {
    float rot = aS.z + aS.w * age;
    float cs = cos(rot);
    float sn = sin(rot);
    off = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * size;
  }
  // 世界の高さ（地面の近くで薄くして、床との切れ目を目立たせない）。モデル行列は単位なので viewMatrix の行が右・上
  vY = pos.y + off.x * viewMatrix[1][0] + off.y * viewMatrix[1][1];
  mv.xy += off;
  // 大きな粒は少しカメラ側へ寄せる（床や体にめり込んで平らに切れるのを減らす）。光は pull（aC0.a）の分だけ寄せる（当たった光が体に隠れない）
  vec3 toCam = -mv.xyz / max(length(mv.xyz), 1e-4); // カメラの位置と重なっても NaN にしない
  if (kind < 1.5) mv.xyz += toCam * size * 0.25;
  else if (kind > 2.5) mv.xyz += toCam * size * aC0.a;
  gl_Position = projectionMatrix * mv;
  vUv = c + 0.5;
  vK = k;
  vKind = kind;
  vA = aM.w;
  vC0 = aC0;
  vC1 = aC1;
  vC2 = aC2;
  vFogD = -mv.z;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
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
varying vec2 vTile;
varying float vK;
varying float vKind;
varying float vA;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vC2;
varying float vY;
varying float vFogD;
vec3 ramp(float h) {
  return h < 0.5 ? mix(vC2.rgb, vC1.rgb, h * 2.0) : mix(vC1.rgb, vC0.rgb, h * 2.0 - 1.0);
}
void main() {
  vec4 t = texture2D(uMap, vTile + clamp(vUv, 0.0, 1.0) * vec2(0.25, 0.5));
  vec3 add = vec3(0.0);
  vec3 smk = vec3(0.0);
  float a = 0.0;
  float ground = smoothstep(0.0, 0.45, vY);
  if (vKind < 0.5) {
    // 炎：模様の濃いところほど熱い色。時間とともに芯から冷め、ふちから欠けて消える
    float erode = vK * vK * 0.75;
    float m = clamp((t.r - erode) / max(0.08, 1.0 - erode), 0.0, 1.0);
    float heat = clamp(pow(m, 1.4) * (1.12 - vK * 1.05) + vC0.a * 0.25, 0.0, 1.0);
    float fade = smoothstep(0.0, max(vC2.a, 1e-4), vK) * (1.0 - smoothstep(0.75, 1.0, vK));
    float al = smoothstep(0.0, 0.3, m) * fade * vA * ground;
    add = ramp(heat) * al;
    // 後ろを少し隠す（重なっても真っ白に飛ばない）。冷めるほど煤けて暗くなる
    a = al * clamp(vC1.a * (1.0 + vK * 0.8), 0.0, 0.95);
    smk = vC2.rgb * 0.25;
  } else if (vKind < 1.5) {
    // 煙：下の色を隠す。生まれたては下の火に照らされて明るい
    float fade = smoothstep(0.0, max(vC2.a, 1e-4), vK) * (1.0 - smoothstep(0.45, 1.0, vK));
    float d = smoothstep(0.05 + vK * 0.25, 0.75, t.g);
    a = d * fade * vA * ground;
    smk = mix(vC2.rgb, vC1.rgb, pow(max(1.0 - vK, 0.0), 5.0) * vC0.a); // 底が負だと NaN
  } else if (vKind < 2.5) {
    // 火の粉：芯は熱い色、まわりはまん中の色。最後に消える
    float fade = 1.0 - smoothstep(0.55, 1.0, vK);
    float d = t.b;
    float flick = 1.0 - vC0.a * 0.5 * (0.5 + 0.5 * sin(uTime * 37.0 + vC1.a * 50.0));
    add = mix(vC1.rgb, vC0.rgb, smoothstep(0.45, 1.0, d)) * d * fade * vA * flick;
  } else {
    // 光：すぐに明るくなって、なめらかに消える
    float d = t.a;
    float fade = (1.0 - vK) * (1.0 - vK) * smoothstep(0.0, vC2.a + 0.0001, vK);
    add = mix(vC1.rgb, vC0.rgb, d * d) * d * fade * vA;
  }
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogD * vFogD);
    #else
      fogF = smoothstep(fogNear, max(fogFar, fogNear + 0.01), vFogD); // 両端が同じだと値が決まらない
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
  gl_FragColor = vec4(add + smk * a, a);
}`;

/** 色の組（熱い・まん中・冷めた・煙）を線形の RGB で持つ。palette() で作る */
export function makePalette(hot, mid, cool, smoke = cool) {
  const lin = (h) => {
    const c = new THREE.Color(h);
    return [c.r, c.g, c.b];
  };
  return { hot: lin(hot), mid: lin(mid), cool: lin(cool), smoke: lin(smoke) };
}

const systems = new WeakMap();

/** scene ごとに1つの粒の仕組み（無ければ作る） */
export function skillParticles(scene) {
  let S = systems.get(scene);
  if (!S) {
    S = createSystem(scene);
    systems.set(scene, S);
  }
  return S;
}

const NO_OPT = {};

function createSystem(scene) {
  const data = new Float32Array(MAX * STRIDE);
  const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  buf.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const names = ['aP', 'aV', 'aS', 'aM', 'aC0', 'aC1', 'aC2'];
  names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  geo.instanceCount = MAX;
  // 寿命の切れた粒は頂点シェーダで画面の外へ出すので、最初は全部「とっくに死んでいる」にしておく
  for (let i = 0; i < MAX; i++) {
    data[i * STRIDE + 3] = -1e6;
    data[i * STRIDE + 7] = 0.001;
  }
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]);
  uniforms.uMap = { value: particleAtlas() };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, depthTest: true, fog: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6; // 地面の跡・予兆・ほかの技の光より後に描く（一人称の手 10000 より前）
  mesh.visible = false;
  mesh.name = 'skillParticles';
  scene.add(mesh);

  let time = 0;
  let next = 0;
  let aliveUntil = -1;
  // 書きかえた範囲（GPU へ送ったら onUploadCallback で空に戻す）
  let dMin = MAX;
  let dMax = -1;
  const range = { start: 0, count: 0 };
  buf.onUploadCallback = () => {
    dMin = MAX;
    dMax = -1;
  };
  function markDirty(i) {
    if (i < dMin) dMin = i;
    if (i > dMax) dMax = i;
    range.start = dMin * STRIDE;
    range.count = (dMax - dMin + 1) * STRIDE;
    buf.updateRanges.length = 0;
    buf.updateRanges.push(range);
    buf.needsUpdate = true;
  }

  /**
   * 粒を1つ出す。pal：makePalette の色の組。opt（使い回しの定数オブジェクトで渡す）：
   *   delay 何秒後に出るか / drag 空気抵抗 / acc 上向きの加速（負で落ちる） / rot・spin 回転 / stretch 火の粉の伸び（秒）
   *   alpha 濃さ / tile 模様 / heat 熱さの足し / occl 炎が後ろを隠す強さ / fadeIn 現れる速さ（寿命の割合） / lit 煙が火に照らされる強さ / flicker 火の粉のまたたき
 *   pull 光をカメラ側へ寄せる量（大きさの何倍か） / flat 地面に寝かせる（火の粉以外。y がそのまま板の高さ）
   */
  function emit(kind, x, y, z, vx, vy, vz, life, s0, s1, pal, opt = NO_OPT) {
    const i = next;
    next = (next + 1) % MAX;
    const o = i * STRIDE;
    const born = time + (opt.delay || 0);
    data[o] = x;
    data[o + 1] = y;
    data[o + 2] = z;
    data[o + 3] = born;
    data[o + 4] = vx;
    data[o + 5] = vy;
    data[o + 6] = vz;
    data[o + 7] = life;
    data[o + 8] = s0;
    data[o + 9] = s1;
    data[o + 10] = opt.rot ?? Math.random() * 6.283;
    data[o + 11] = kind === KIND.SPARK ? opt.stretch ?? 0.03 : opt.spin ?? (Math.random() - 0.5) * 2;
    data[o + 12] = opt.drag ?? 0;
    data[o + 13] = opt.acc ?? 0;
    data[o + 14] = kind * 8 + (opt.tile ?? 4) + (opt.flat && kind !== KIND.SPARK ? FLAT : 0);
    data[o + 15] = opt.alpha ?? 1;
    const h = pal.hot;
    const m = pal.mid;
    const c = kind === KIND.SMOKE ? pal.smoke : pal.cool;
    data[o + 16] = h[0];
    data[o + 17] = h[1];
    data[o + 18] = h[2];
    data[o + 19] = kind === KIND.SMOKE ? opt.lit ?? 0.6 : kind === KIND.SPARK ? opt.flicker ?? 0 : kind === KIND.GLOW ? opt.pull ?? 0 : opt.heat ?? 0;
    data[o + 20] = m[0];
    data[o + 21] = m[1];
    data[o + 22] = m[2];
    data[o + 23] = kind === KIND.SPARK ? Math.random() : opt.occl ?? 0.2;
    data[o + 24] = c[0];
    data[o + 25] = c[1];
    data[o + 26] = c[2];
    data[o + 27] = opt.fadeIn ?? (kind === KIND.SMOKE ? 0.15 : kind === KIND.FIRE ? 0.06 : 0);
    if (born + life > aliveUntil) aliveUntil = born + life;
    markDirty(i);
    mesh.visible = true;
  }

  return {
    KIND,
    emit,
    /** 今の時刻（秒）。粒の時計 */
    get time() {
      return time;
    },
    update(dt) {
      time += dt;
      mat.uniforms.uTime.value = time;
      mesh.visible = time < aliveUntil;
    },
    /** 全部消す */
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
