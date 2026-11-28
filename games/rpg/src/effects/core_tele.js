// 攻撃の予兆（地面の赤い図形）の形と材質（W4 CORE）。effects.js の telegraph() が使う
//
// 1つの予兆 = 同じ板を2回（描画2回。前の外側＋内側と同じ数）：
//   1回目「染め」：床の色に掛け算して緑・青を沈める（草原・雪・夕方の床でも橙やピンクに寄らず赤く見える）。外側の細い暗い縁取りもここ
//   2回目「光」　：縁の線・縁ほど濃い面・ゆっくり流れる輪・進み具合（k）の面と先端の線・満ちる瞬間の光（前乗算アルファ＋少しの加算）
// どちらもシェーダの中で「縁までの距離（m）」から描く。線の太さは m で決めるので、大きさに関係なく同じ太さに見える。
//   円   circle(r)      ：中心からの距離
//   扇   sector(r, arc) ：中心からの距離と、左右の辺までの距離（向きは +Z が正面）
//   帯   rect(len, w)   ：横の辺と前後の端までの距離（+Z へ 0..len）
// 霧は three の霧（Fog / FogExp2 どちらも）に合わせ、加算の光は霧の中で黒へ、染めは霧の中で効かなくなる
import * as THREE from 'three';
import { isHigh } from '../quality.js';

/** 図形の外側に足す余白（m）：外の暗い縁取りと線のぼかしの分 */
const PAD = 0.22;

const VERT = /* glsl */`
attribute vec2 aGrow;
uniform vec2 uScale;
uniform float uPad;
varying vec2 vP;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  // 余白は m で足す（細い帯でも同じだけ外へ広げる）
  p.xz += aGrow * (uPad / max(uScale, vec2(0.05)));
  vP = p.xz * uScale;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** 2つのシェーダで共通：形ごとの距離と、面・進み具合の濃さ */
const COMMON = /* glsl */`
uniform float uKind;    // 0 円 / 1 扇 / 2 帯
uniform vec2 uScale;    // 円・扇：(r, r)、帯：(幅, 長さ)
uniform float uHalfArc; // 扇の半分の角度
uniform float uK;       // 進み具合 0..1
uniform float uFlash;   // 満ちる瞬間の光 0..1
uniform float uAppear;  // 出てくるときの濃さ 0..1
uniform float uSeed;
uniform float uTime;
uniform float uOuter;   // 外側の面の濃さ（一人称では濃くする）
uniform float uInner;   // 進み具合の面の濃さ
varying vec2 vP;
#include <fog_pars_fragment>

float E;      // 縁までの距離（m、内側が正）
float PM;     // 進み具合の軸の上の位置（m）
float SPAN;   // 進み具合の軸の長さ（m）
float FLOW;   // 流れる模様の座標（m）
float AA;     // 1px ぶんの距離
float INSIDE; // 内側（ぼかし付き）
float EDGE;   // 縁に近いほど 1
float INNER;  // 進み具合の面の中（ぼかし付き）
float RATIO;  // 進み具合の面の中での位置（中心 0 → 先端 1）
float BEHIND; // 先端から内側への距離（m）
float AAP;    // 進み具合の軸の 1px ぶん

void teleShape() {
  if (uKind < 0.5) {
    float d = length(vP);
    E = uScale.x - d;
    PM = d;
    SPAN = uScale.x;
    FLOW = d + uTime * 0.85;                  // 内へ流れる
  } else if (uKind < 1.5) {
    float d = length(vP);
    float ang = abs(atan(vP.x, vP.y));
    float eA = uHalfArc > 3.13 ? 1e3 : d * sin(clamp(uHalfArc - ang, -1.5707, 1.5707));
    E = min(uScale.x - d, eA);
    PM = d;
    SPAN = uScale.x;
    FLOW = d - uTime * 0.85;                  // 外へ広がる
  } else {
    E = min(uScale.x * 0.5 - abs(vP.x), min(vP.y, uScale.y - vP.y));
    PM = vP.y;
    SPAN = uScale.y;
    FLOW = vP.y - uTime * 1.2;                // 前へ進む
  }
  AA = max(fwidth(E), 1e-4);
  INSIDE = smoothstep(-AA, AA * 0.5, E);
  EDGE = exp(-max(E, 0.0) / clamp(SPAN * 0.12, 0.18, 0.6)); // 縁の帯（大きい予兆でも細めに）
  float kp = uK * SPAN;
  BEHIND = kp - PM;
  AAP = max(fwidth(PM), 1e-4);
  INNER = smoothstep(-AAP, AAP, BEHIND) * INSIDE * step(0.0005, uK);
  RATIO = clamp(PM / max(kp, 1e-3), 0.0, 1.0);
}

float teleFog() {
  float f = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      f = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      f = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  return f;
}
`;

// 1回目：床の色に掛け算する（赤は残し、緑・青を沈める）。割合は「画面の色」で決め、出力がリニア（W1 のポストの
// RenderTarget）のときはリニアの割合に直す（sRGB の画面なら OETF(EOTF(f)) = f でそのまま。どちらでも同じ見え方）
const FRAG_TINT = /* glsl */`
uniform vec3 uTint;
${COMMON}
void main() {
  teleShape();
  if (E < -0.3) discard; // 外の暗い縁取りより外は何もしない（板の角の分の重さを省く）
  // 一人称の濃さ（uOuter・uInner を上げる）は「光」に任せ、染めはほぼ同じ濃さのまま（床が赤一色にならないように）
  // Round 1 の評価（予兆が目を奪う）を受けて、染めは縁に寄せて内側はほぼ素の床に（中心 約1割・縁 約4割、上限 6割）
  // 進み具合の面は先端の帯だけ少し濃く染める（攻撃の近さは先端の線と縁の点滅で読む）
  float s = min(uOuter, 0.25) * (0.1 + 0.7 * EDGE) * INSIDE;
  s += min(uInner, 0.5) * INNER * (0.04 + 0.2 * RATIO * RATIO);
  s = min(0.45, s * (1.0 + uFlash * 1.2)) * uAppear;
  vec3 f = mix(vec3(1.0), uTint, s);
  // 外側の細い暗い縁取り（明るい床で形を締める）
  float halo = (1.0 - INSIDE) * exp(min(E, 0.0) / 0.07) * 0.55 * uAppear;
  f *= mix(vec3(1.0), vec3(0.5, 0.4, 0.4), halo);
  gl_FragColor = linearToOutputTexel(sRGBTransferEOTF(vec4(mix(f, vec3(1.0), teleFog()), 1.0)));
}
`;

// 2回目：赤い光（縁の線・面・進み具合）。色空間・トーンマップは three の材質と同じ順番（色 → トーンマップ → 出力の色空間 → 霧）
const FRAG_GLOW = /* glsl */`
uniform vec3 uColFill;
uniform vec3 uColRim;
uniform vec3 uColHot;
${COMMON}
vec4 over(vec4 acc, vec3 c, float a) {
  return vec4(c * a + acc.rgb * (1.0 - a), a + acc.a * (1.0 - a));
}
void main() {
  teleShape();
  if (E < -AA) discard; // 形の外は描かない（外の縁取りは「染め」の方）
  // 外側の面：縁ほど濃く、中ほど薄い（床の模様が透けて見える）。ゆっくり流れる細い輪を少しだけ重ねる（画質 low は省く）
  float band = 0.0;
  #ifndef TELE_LITE
    band = smoothstep(0.72, 1.0, 0.5 + 0.5 * sin((FLOW * 1.35 + uSeed) * 6.2832));
  #endif
  float fillA = uOuter * (0.02 + 0.45 * EDGE) * (1.0 + 0.45 * band * (0.3 + 0.7 * EDGE)) * INSIDE; // 縁のごく近くだけ薄く（評価：縁だけ・3割前後）
  // 縁の線（一人称の遠くでも 1.5px は残す）
  float rimW = max(0.055, AA * 1.6);
  float rim = INSIDE * (1.0 - smoothstep(rimW, rimW + AA, E));
  // 縁の少し内側の細い破線（ゆっくり回る。小さい予兆には付けない。線の近くだけ計算する）
  float ring = 0.0;
  #ifndef TELE_LITE
    float ringW = max(0.022, AA * 0.9);
    float rd = abs(E - 0.3);
    if (rd < ringW + AA && SPAN > 1.0) {
      float dashC = uKind < 0.5 ? atan(vP.x, vP.y) * SPAN : (uKind < 1.5 ? atan(vP.x, vP.y) * SPAN + length(vP) : vP.x + vP.y);
      float ph = fract(dashC * 1.6 - uTime * 0.35);
      float dash = smoothstep(0.35, 0.42, ph) * (1.0 - smoothstep(0.88, 0.95, ph));
      ring = (1.0 - smoothstep(ringW, ringW + AA, rd)) * dash * smoothstep(1.0, 1.6, SPAN);
    }
  #endif
  // 進み具合：先端ほど濃い面と、細い先端の線（満ちたら縁の線に重なるので消す）
  float innerA = uInner * (0.02 + 0.22 * RATIO * RATIO) * INNER;
  float leadW = max(0.035, AAP * 1.4);
  float lead = (1.0 - smoothstep(leadW, leadW + AAP, abs(BEHIND))) * INSIDE * step(0.0005, uK) * (1.0 - smoothstep(0.97, 1.0, uK));
  float leadGlow = exp(-max(BEHIND, 0.0) / 0.35) * INNER;

  float ap = uAppear;
  float fl = uFlash;
  vec4 acc = vec4(0.0);
  acc = over(acc, mix(uColFill, uColRim, EDGE * 0.5), min(1.0, fillA * ap * (1.0 + fl * 1.2)));
  acc = over(acc, mix(uColFill, uColRim, 0.5), min(1.0, innerA * ap * (1.0 + fl * 0.6)));
  acc = over(acc, mix(uColRim, uColHot, 0.4), lead * 0.55 * ap);
  acc = over(acc, uColRim, ring * 0.3 * ap);
  // 縁の線（三人称 約5割・一人称 約6割。満ちる直前の点滅で強くなる）
  acc = over(acc, mix(uColRim, uColHot, 0.12 + 0.55 * fl), rim * min(1.0, 0.25 + uOuter + fl * 0.4) * ap);
  // 加算の光（暗い床で光って見える分。明るい床を白っぽくしないよう控えめ）
  vec3 G = uColRim * (rim * 0.15 + EDGE * INSIDE * (0.025 + 0.04 * band)) + uColHot * (leadGlow * 0.08 + lead * 0.1);
  G *= ap * (1.0 + fl * 1.8);

  float A = acc.a;
  float fogF = teleFog();
  gl_FragColor = vec4(acc.rgb / max(A, 1e-4), A);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogF);
  #endif
  vec4 base = gl_FragColor;
  #ifdef TELE_LITE
    // 画質 low：加算の光は省く（色の変換は1回だけ）
    gl_FragColor = vec4(base.rgb * base.a, base.a);
  #else
    gl_FragColor = vec4(G, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(base.rgb * base.a + gl_FragColor.rgb * (1.0 - fogF), base.a);
  #endif
}
`;

/** 板（XZ 平面・4頂点）。aGrow は余白を足す向き */
function quad(x0, x1, z0, z1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1]), 3));
  g.setAttribute('aGrow', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  return g;
}

/**
 * 描画の順番。「染め」は半透明の物のいちばん最初（不透明な床だけを染め、前にある技やボスの光る物は染めない）、
 * 「光」は前の内側の予兆（3）のすぐ後（攻撃を消す範囲 erase.js の 4 より下）
 */
export const TELE_ORDER = { tint: -1, glow: 3.5 };

/**
 * 予兆の形と材質をまとめて作る（effects.js が1回だけ）
 * shared の uTime・uOuter・uInner は全部の予兆の材質で同じオブジェクトを使うので、値を1か所で変えれば全部に効く
 */
export function createTeleKit() {
  const shared = {
    uTime: { value: 0 },
    uOuter: { value: 0.22 },
    uInner: { value: 0.45 },
    uPad: { value: PAD },
  };
  const colors = {
    uColFill: { value: new THREE.Color(0xff0a12) },
    uColRim: { value: new THREE.Color(0xff2a1c) },
    uColHot: { value: new THREE.Color(0xff6a3a) },
  };
  const tint = { uTint: { value: new THREE.Vector3(1.0, 0.12, 0.1) } };
  const fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const geos = new Map();
  const KIND = { circle: 0, sector: 1, rect: 2 };

  /** 形ごとの板（扇は角度ごとに、扇がおさまる四角にする）。キャッシュのキーは前の実装と同じ（初めて作る回数を変えない） */
  function geometry(kind, arc) {
    const key = kind + (arc ? arc.toFixed(2) : '');
    let g = geos.get(key);
    if (g) return g;
    if (kind === 'circle') g = quad(-1, 1, -1, 1);
    else if (kind === 'sector') {
      const h = Math.min(Math.PI, arc / 2 + 0.01);
      const xr = h >= Math.PI / 2 ? 1 : Math.sin(h);
      g = quad(-xr, xr, Math.min(0, Math.cos(h)), 1);
    } else g = quad(-0.5, 0.5, 0, 1);
    geos.set(key, g);
    return g;
  }

  /** 予兆1つぶんの uniform（形の大きさ・進み具合。染めと光の2つの材質で同じものを見る） */
  function slotUniforms(kind) {
    return {
      uKind: { value: KIND[kind] ?? 2 }, // 知らない種類は当たり判定（hitsTele）と同じく帯として描く
      uScale: { value: new THREE.Vector2(1, 1) },
      uHalfArc: { value: Math.PI },
      uK: { value: 0 },
      uFlash: { value: 0 },
      uAppear: { value: 0 },
      uSeed: { value: 0 },
    };
  }

  /** 予兆1つぶんの材質2つ（プログラムは全部の予兆で「染め」1つ・「光」1つ。画質 low は「光」を軽い版にする） */
  function materials(u) {
    const base = { vertexShader: VERT, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true };
    const glow = new THREE.ShaderMaterial({ ...base, uniforms: { ...fog, ...shared, ...colors, ...u }, fragmentShader: FRAG_GLOW, premultipliedAlpha: true });
    setLite(glow, !isHigh());
    return {
      tint: new THREE.ShaderMaterial({ ...base, uniforms: { ...fog, ...shared, ...tint, ...u }, fragmentShader: FRAG_TINT, blending: THREE.MultiplyBlending }),
      glow,
    };
  }

  /** 「光」の材質を軽い版（流れる輪・破線・加算の光なし）にするか。画質を切り替えたときにも呼ぶ */
  function setLite(mat, lite) {
    if (!!mat.defines.TELE_LITE === lite) return;
    if (lite) mat.defines.TELE_LITE = 1;
    else delete mat.defines.TELE_LITE;
    mat.needsUpdate = true;
  }

  /**
   * 描かずにシェーダだけ用意する板2枚（instanceCount 0 なので描画は0回）。
   * 最初の予兆が出た瞬間にシェーダの組み立てで止まらないよう、エリアの読み込み直後に1フレームだけ表示する
   */
  function warmMeshes() {
    const src = quad(-1, 1, -1, 1); // キャッシュには入れない（最初の予兆で形を作る回数を前と同じにする）
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', src.getAttribute('position'));
    g.setAttribute('aGrow', src.getAttribute('aGrow'));
    g.setIndex(src.getIndex());
    g.instanceCount = 0;
    const m = materials(slotUniforms('circle'));
    return [m.tint, m.glow].map((mat, i) => {
      const o = new THREE.Mesh(g, mat);
      o.frustumCulled = false;
      o.renderOrder = i ? TELE_ORDER.glow : TELE_ORDER.tint;
      return o;
    });
  }

  return { shared, geometry, slotUniforms, materials, warmMeshes, setLite };
}
