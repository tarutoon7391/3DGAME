// 質感の土台（W2 材質担当）：手続きテクスチャを「UV ではなく座標」で貼る MeshStandardMaterial
//
// ・テクスチャは canvas を使わず JS で作る（noise.js）。種類（kind）ごとに1回だけ作って全体で使い回す（dispose しない）
// ・貼り方は2つ
//     space 'world'  … ワールド座標で貼る（地面・壁・床など。箱の大きさに関係なく模様の大きさがそろい、隣の箱とつながる）
//     space 'object' … 部品のローカル座標で貼る（キャラ・武器。動いても模様が滑らない）
//   面の向き（x・y・z のどれに近いか）で投影する平面を選ぶ。三平面の混ぜ合わせはしない（1回だけ読むので軽い）
// ・テクスチャは2枚
//     A（RGBA）：R＝明るさの倍率（0.5 で等倍）、G＝マスク（2つ目の色を混ぜる所／発光させる所）、B＝粗さの倍率（0.5 で等倍）、A＝くぼみ（1＝なし）
//     N（RGBA）：RG＝凹凸の傾き（法線。0.5 で平ら）
// ・画質 low は A を1回読むだけ（色むら・粗さ・くぼみ）。high は N の凹凸と大きなむら（macro）も足す
//   画質は uniform で切り替えるので、切り替えてもシェーダの作り直しは起きない
// ・clone しても同じ見た目（onBeforeCompile をクラスのメソッドにしてあり、copy で設定も写す）。
//   W4 の時間停止がボスの材質を clone して色を書くので、この性質は保つこと
import * as THREE from 'three';
import { isHigh, onQualityChange } from '../quality.js';

const KINDS = new Map(); // kind → { size, gen, defaults }
const TEX = new Map(); // kind → { a: DataTexture, n: DataTexture }

/** 全部の材質で共有する uniform（画質・時刻） */
const SURF_Q = { value: isHigh() ? 1 : 0 };
const SURF_TIME = { value: 0 };
const ANISO = () => (isHigh() ? 8 : 2);

onQualityChange(() => {
  SURF_Q.value = isHigh() ? 1 : 0;
  for (const t of TEX.values()) {
    t.a.anisotropy = ANISO();
    t.n.anisotropy = ANISO();
    t.a.needsUpdate = true;
    t.n.needsUpdate = true;
  }
});

/**
 * 質感の種類を登録する
 * @param {string} kind 名前
 * @param {{ size?: number, gen: (n:number)=>object, defaults?: object }} def
 *   gen(n) は { lum, mask, rough, cav, height, normal } を返す（どれも n×n の Float32Array。省略可）
 *     lum：明るさの倍率（1＝そのまま。0〜2）、mask：0〜1、rough：粗さの倍率（1＝そのまま。0〜2）、cav：くぼみ（1＝なし、0＝真っ暗）、
 *     height：高さ（0〜1。凹凸の法線を作る）、normal：凹凸の強さ（既定 2）
 *   defaults：この種類を使う材質の surface の既定値（scale など。下の SurfaceMaterial の説明）
 */
export function defineSurface(kind, def) {
  KINDS.set(kind, { size: 256, defaults: {}, ...def });
}

export const hasSurface = (kind) => KINDS.has(kind);

/** 登録した種類のテクスチャ（初めて使うときに作る） */
export function surfaceTextures(kind) {
  let t = TEX.get(kind);
  if (t) return t;
  const def = KINDS.get(kind);
  if (!def) throw new Error(`質感 ${kind} は登録されていない`);
  const n = def.size;
  const L = def.gen(n) || {};
  const a = new Uint8Array(n * n * 4);
  const nm = new Uint8Array(n * n * 4);
  const h = L.height;
  const s = (L.normal ?? 2) * (n / 256);
  const q = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  for (let y = 0; y < n; y++) {
    const yu = ((y + 1) % n) * n;
    const yd = ((y - 1 + n) % n) * n;
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const o = i * 4;
      a[o] = q((L.lum ? L.lum[i] : 1) * 0.5);
      a[o + 1] = q(L.mask ? L.mask[i] : 0);
      a[o + 2] = q((L.rough ? L.rough[i] : 1) * 0.5);
      a[o + 3] = q(L.cav ? L.cav[i] : 1);
      let gx = 0;
      let gy = 0;
      if (h) {
        const xr = (x + 1) % n;
        const xl = (x - 1 + n) % n;
        gx = -(h[y * n + xr] - h[y * n + xl]) * s;
        gy = -(h[yu + x] - h[yd + x]) * s;
      }
      nm[o] = q(gx * 0.5 + 0.5);
      nm[o + 1] = q(gy * 0.5 + 0.5);
      nm[o + 2] = 255;
      nm[o + 3] = 255;
    }
  }
  const mk = (data) => {
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = ANISO();
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  t = { a: mk(a), n: mk(nm) };
  TEX.set(kind, t);
  return t;
}

// ---------------- シェーダの差し込み ----------------
const PARS = /* glsl */ `
#ifdef SURF
varying vec3 vSurfPos;
#endif
`;
const FRAG_PARS = /* glsl */ `
#ifdef SURF
varying vec3 vSurfPos;
uniform sampler2D uSurfA;
uniform sampler2D uSurfN;
uniform float uSurfQ;
uniform float uSurfTime;
uniform float uSurfScale;
uniform float uSurfLum;
uniform vec3 uSurfTint;
uniform float uSurfTintAmt;
uniform float uSurfRough;
uniform float uSurfCav;
uniform float uSurfNormal;
uniform float uSurfMacro;
uniform float uSurfEmisFloor;
uniform vec2 uSurfFlow;
uniform vec2 uSurfBaseAO;
uniform vec4 uSurfTop;
uniform float uSurfCells;
#ifndef SURF_WORLD
uniform mat3 normalMatrix;
#endif
#endif
`;
const VERT_POS = /* glsl */ `
#ifdef SURF
  #ifdef SURF_WORLD
    vec4 sWP = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      sWP = instanceMatrix * sWP;
    #endif
    vSurfPos = ( modelMatrix * sWP ).xyz;
  #else
    vSurfPos = transformed;
  #endif
#endif
`;
// 色：面の向きで投影する平面を選び、A を読んで色むら・2つ目の色・くぼみを掛ける
const FRAG_COLOR = /* glsl */ `
#ifdef SURF
  vec3 sFN = normalize( cross( dFdx( vSurfPos ), dFdy( vSurfPos ) ) );
  vec3 sAN = abs( sFN );
  vec2 sUV;
  vec3 sT;
  vec3 sB;
  if ( sAN.y > sAN.x && sAN.y > sAN.z ) { sUV = vSurfPos.xz; sT = vec3( 1.0, 0.0, 0.0 ); sB = vec3( 0.0, 0.0, 1.0 ); }
  else if ( sAN.x > sAN.z ) { sUV = vSurfPos.zy; sT = vec3( 0.0, 0.0, 1.0 ); sB = vec3( 0.0, 1.0, 0.0 ); }
  else { sUV = vSurfPos.xy; sT = vec3( 1.0, 0.0, 0.0 ); sB = vec3( 0.0, 1.0, 0.0 ); }
  sUV *= uSurfScale;
  #ifdef SURF_FLOW
    sUV += uSurfFlow * uSurfTime;
  #endif
  #ifdef SURF_CELL
    // セル（床石など）：テクスチャは uSurfCells×uSurfCells の別々の絵の図鑑。ワールドをセルに分け、
    // セルごとに絵を1つ選び、向き（入れ替え・左右・上下の8通り）も変えて、同じ並びが繰り返さないようにする
    vec2 sCP = sUV * uSurfCells;
    vec2 sCId = floor( sCP );
    vec2 sCL = sCP - sCId;
    uvec2 sCQ = uvec2( ivec2( sCId ) + ivec2( 32768 ) );
    uint sCH = sCQ.x * 1597334677u ^ sCQ.y * 3812015801u;
    sCH = ( sCH ^ ( sCH >> 15 ) ) * 2246822519u;
    sCH = ( sCH ^ ( sCH >> 13 ) ) * 3266489917u;
    sCH ^= sCH >> 16;
    uint sCN = uint( uSurfCells );
    vec2 sCV = vec2( float( sCH % sCN ), float( ( sCH >> 8 ) % sCN ) );
    uint sCO = ( sCH >> 20 ) & 7u;
    vec2 sCDx = dFdx( sCP );
    vec2 sCDy = dFdy( sCP );
    if ( ( sCO & 1u ) != 0u ) { sCL = sCL.yx; sCDx = sCDx.yx; sCDy = sCDy.yx; }
    if ( ( sCO & 2u ) != 0u ) { sCL.x = 1.0 - sCL.x; sCDx.x = - sCDx.x; sCDy.x = - sCDy.x; }
    if ( ( sCO & 4u ) != 0u ) { sCL.y = 1.0 - sCL.y; sCDx.y = - sCDx.y; sCDy.y = - sCDy.y; }
    vec2 sCUV = ( sCV + sCL ) / uSurfCells;
    sCDx /= uSurfCells;
    sCDy /= uSurfCells;
    vec4 sA = textureGrad( uSurfA, sCUV, sCDx, sCDy );
  #else
    vec4 sA = texture2D( uSurfA, sUV );
  #endif
  float sLum = sA.r * 2.0;
  if ( uSurfQ > 0.5 && uSurfMacro > 0.0 ) {
    float sM = texture2D( uSurfA, sUV * 0.1373 + vec2( 0.31, 0.57 ) ).r * 2.0;
    sLum *= mix( 1.0, sM, uSurfMacro );
  }
  float sCav = mix( 1.0, sA.a, uSurfCav );
  #ifdef SURF_WORLD
    if ( uSurfBaseAO.y > 0.0 ) sCav *= mix( uSurfBaseAO.x, 1.0, smoothstep( 0.0, uSurfBaseAO.y, vSurfPos.y ) );
  #endif
  #ifndef SURF_EMIS
    diffuseColor.rgb = mix( diffuseColor.rgb, uSurfTint, sA.g * uSurfTintAmt );
  #endif
  // 上を向いた面だけ別の色を混ぜる（壁や岩の上の雪・苔・砂ぼこり）。くぼみ（A の a）ほど多くたまる
  if ( uSurfTop.a > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, uSurfTop.rgb, uSurfTop.a * smoothstep( 0.55, 0.85, sFN.y ) * ( 0.75 + 0.25 * ( 1.0 - sA.a ) ) );
  diffuseColor.rgb *= mix( 1.0, sLum, uSurfLum ) * mix( 1.0, sCav, 0.55 );
#endif
`;
const FRAG_ROUGH = /* glsl */ `
#ifdef SURF
  roughnessFactor = clamp( roughnessFactor * mix( 1.0, sA.b * 2.0, uSurfRough ), 0.04, 1.0 );
#endif
`;
// 凹凸（画質 high だけ）：N の傾きを投影面の2軸に沿って足す。元の法線（なめらか・平ら）を基準にする
const FRAG_NORMAL = /* glsl */ `
#ifdef SURF
  if ( uSurfQ > 0.5 && uSurfNormal > 0.0 ) {
    #ifdef SURF_CELL
      // セルの向きを変えた分、傾きの向きも元へ戻す（上下・左右の裏返し → 入れ替え の順）
      vec2 sG = ( textureGrad( uSurfN, sCUV, sCDx, sCDy ).rg * 2.0 - 1.0 ) * uSurfNormal;
      if ( ( sCO & 2u ) != 0u ) sG.x = - sG.x;
      if ( ( sCO & 4u ) != 0u ) sG.y = - sG.y;
      if ( ( sCO & 1u ) != 0u ) sG = sG.yx;
    #else
      vec2 sG = ( texture2D( uSurfN, sUV ).rg * 2.0 - 1.0 ) * uSurfNormal;
    #endif
    #ifdef SURF_WORLD
      vec3 sBase = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
    #else
      vec3 sBase = normalize( transpose( normalMatrix ) * normal );
    #endif
    vec3 sTT = normalize( sT - sBase * dot( sT, sBase ) );
    vec3 sBB = normalize( sB - sBase * dot( sB, sBase ) );
    vec3 sNp = normalize( sBase + sG.x * sTT + sG.y * sBB );
    #ifdef SURF_WORLD
      normal = normalize( ( viewMatrix * vec4( sNp, 0.0 ) ).xyz );
    #else
      normal = normalize( normalMatrix * sNp );
    #endif
  }
#endif
`;
const FRAG_EMIS = /* glsl */ `
#ifdef SURF_EMIS
  totalEmissiveRadiance *= mix( uSurfEmisFloor, 1.0, sA.g ) * ( 0.55 + 0.45 * sLum );
#endif
`;
const FRAG_AO = /* glsl */ `
#ifdef SURF
  reflectedLight.indirectDiffuse *= sCav;
  reflectedLight.indirectSpecular *= mix( 1.0, sCav, 0.7 );
#endif
`;

/** surface の既定値（種類の defaults・材質ごとの指定で上書き） */
const BASE = {
  kind: null,
  space: 'world',
  scale: 0.5, // 1m あたりの繰り返し回数（テクスチャ1枚の大きさ＝1/scale m）
  lum: 1, // 明るさむらの強さ（0＝なし）
  tint: null, // マスクの所に混ぜる2つ目の色
  tintAmt: 0.5,
  rough: 1, // 粗さむらの強さ
  cav: 1, // くぼみの暗さ
  normal: 1, // 凹凸の強さ（画質 high のときだけ）
  macro: 0, // 大きなむら（画質 high のときだけ。地面など広い面）
  emis: false, // true：マスク（G）の所だけ発光させる（材質の emissive が発光の色）
  emisFloor: 0, // マスクの外の発光の残り（0〜1）
  flow: null, // [u, v]：1秒あたりの模様の流れ（溶岩）
  baseAO: null, // [下端の明るさ, 高さ m]：地面との境目を暗くする（world のみ）
  top: null, // [色, 量]：上を向いた面に混ぜる色（壁の上の雪・苔など）
  cells: 0, // 2 以上：テクスチャを cells×cells の別々の絵（セル）として扱い、ワールドのセルごとに絵と向きを選ぶ（床石の繰り返し防止）。
  //            セル1つの大きさ＝1/(scale×cells) m。絵の縁はセルの縁でつながるように作ること（flow とはいっしょに使わない）
};

/** top の指定 [色, 量] → vec4（rgb＝リニアの色、a＝量） */
function topVec(top) {
  if (!top) return new THREE.Vector4(0, 0, 0, 0);
  const c = new THREE.Color(top[0]);
  return new THREE.Vector4(c.r, c.g, c.b, top[1] ?? 0.6);
}

/**
 * 手続きテクスチャを座標で貼る材質。MeshStandardMaterial と同じ引数に surface を足す
 *   new SurfaceMaterial({ color, roughness, flatShading: true, surface: { kind: 'grass', scale: 0.25 } })
 * surface を省くと普通の MeshStandardMaterial と同じ
 */
export class SurfaceMaterial extends THREE.MeshStandardMaterial {
  constructor(params = {}) {
    const { surface = null, ...rest } = params;
    super(rest);
    this.isSurfaceMaterial = true;
    this.surface = null;
    this.surfUniforms = null;
    this.setSurface(surface);
  }

  /** 質感の指定を変える（null で外す）。種類が変わるとシェーダの作り直しになるので、作るときに1回が基本 */
  setSurface(surface) {
    if (!surface || !surface.kind || !KINDS.has(surface.kind)) {
      this.surface = null;
      this.surfUniforms = null;
      delete this.defines.SURF;
      delete this.defines.SURF_WORLD;
      delete this.defines.SURF_EMIS;
      delete this.defines.SURF_FLOW;
      delete this.defines.SURF_CELL;
      return this;
    }
    const s = { ...BASE, ...KINDS.get(surface.kind).defaults, ...surface };
    this.surface = s;
    const tex = surfaceTextures(s.kind);
    this.surfUniforms = {
      uSurfA: { value: tex.a },
      uSurfN: { value: tex.n },
      uSurfQ: SURF_Q,
      uSurfTime: SURF_TIME,
      uSurfScale: { value: s.scale },
      uSurfLum: { value: s.lum },
      uSurfTint: { value: new THREE.Color(s.tint ?? 0xffffff) },
      uSurfTintAmt: { value: s.tint == null ? 0 : s.tintAmt },
      uSurfRough: { value: s.rough },
      uSurfCav: { value: s.cav },
      uSurfNormal: { value: s.normal },
      uSurfMacro: { value: s.macro },
      uSurfEmisFloor: { value: s.emisFloor },
      uSurfFlow: { value: new THREE.Vector2(...(s.flow || [0, 0])) },
      uSurfBaseAO: { value: new THREE.Vector2(...(s.baseAO || [1, 0])) },
      uSurfTop: { value: topVec(s.top) },
      uSurfCells: { value: Math.max(1, Math.floor(s.cells || 1)) },
    };
    this.defines.SURF = '';
    if (s.cells > 1 && !s.flow) this.defines.SURF_CELL = '';
    else delete this.defines.SURF_CELL;
    if (s.space === 'world') this.defines.SURF_WORLD = '';
    else delete this.defines.SURF_WORLD;
    if (s.emis) this.defines.SURF_EMIS = '';
    else delete this.defines.SURF_EMIS;
    if (s.flow) this.defines.SURF_FLOW = '';
    else delete this.defines.SURF_FLOW;
    this.needsUpdate = true;
    return this;
  }

  copy(source) {
    super.copy(source);
    this.setSurface(source.surface ? { ...source.surface } : null);
    return this;
  }

  onBeforeCompile(shader) {
    if (!this.surfUniforms) return;
    Object.assign(shader.uniforms, this.surfUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${VERT_POS}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMIS}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${FRAG_AO}`);
  }

  customProgramCacheKey() {
    return this.surface ? 'surf1' : 'std';
  }

  onBeforeRender() {
    // 流れる模様（溶岩）の時刻。撮影では偽の時計なので毎回同じ絵になる
    if (this.surface && this.surface.flow) SURF_TIME.value = (performance.now() / 1000) % 1000;
  }
}
