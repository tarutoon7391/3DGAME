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
import { fbm, worley, smoothstep } from './noise.js';
import { PARS, FRAG_PARS, VERT_POS, FRAG_COLOR, FRAG_ROUGH, FRAG_METAL, FRAG_NBEGIN, FRAG_NORMAL, FRAG_EMIS, FRAG_AO } from './surface_glsl.js';

const KINDS = new Map(); // kind → { size, gen, defaults }
const TEX = new Map(); // kind → { a: DataTexture, n: DataTexture }
const GEN_MS = new Map(); // kind → 作るのにかかった時間（ms。確認用）
let MACRO = null; // 全部の材質で共有する「大きなむら」のテクスチャ（画質 high だけ読む）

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
 * 大きなむらのテクスチャ（256×256、周期つき。1回だけ作って全部の材質で使い回す）
 *   R：明るさのむら（なだらか）、G：2つ目の色を広く混ぜる所（まだらの斑）、B：もう1つのむら（予備）
 * 種類ごとの A テクスチャを大きく引き伸ばして読むと模様（石の目地など）が透けるので、専用のなめらかなノイズにしてある
 */
function macroTexture() {
  if (MACRO) return MACRO;
  const n = 256;
  const r = fbm(n, 4, 5, 9001, 0.55);
  const g = fbm(n, 3, 5, 9002, 0.6);
  const b = worley(n, 6, 9003, 1);
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = Math.round(255 * r[i]);
    data[i * 4 + 1] = Math.round(255 * smoothstep(0.3, 0.75, g[i]));
    data[i * 4 + 2] = Math.round(255 * Math.min(1, b.f1[i]));
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  MACRO = tex;
  return tex;
}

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

/** 作ったテクスチャと、作るのにかかった時間（ms）の一覧（確認用） */
export const surfaceStats = () => Object.fromEntries(GEN_MS);

/** 登録した種類のテクスチャ（初めて使うときに作る） */
export function surfaceTextures(kind) {
  let t = TEX.get(kind);
  if (t) return t;
  const def = KINDS.get(kind);
  if (!def) throw new Error(`質感 ${kind} は登録されていない`);
  const n = def.size;
  const t0 = performance.now();
  const L = def.gen(n) || {};
  const a = new Uint8Array(n * n * 4);
  const nm = new Uint8Array(n * n * 4);
  const h = L.height;
  const s = (L.normal ?? 2) * (n / 256);
  // 0〜1 → 0〜255（Uint8Array への代入で切り捨てなので +0.5 で四捨五入。範囲外は先に切る）
  const put = (arr, o, src, mul, def) => {
    if (!src) {
      const v = Math.max(0, Math.min(255, Math.round(def * mul * 255)));
      for (let i = 0; i < n * n; i++) arr[i * 4 + o] = v;
      return;
    }
    const k = mul * 255;
    for (let i = 0; i < n * n; i++) {
      const v = src[i] * k + 0.5;
      arr[i * 4 + o] = v <= 0 ? 0 : v >= 255 ? 255 : v;
    }
  };
  put(a, 0, L.lum, 0.5, 1);
  put(a, 1, L.mask, 1, 0);
  put(a, 2, L.rough, 0.5, 1);
  put(a, 3, L.cav, 1, 1);
  const s2 = s * 0.5 * 255;
  for (let y = 0; y < n; y++) {
    const row = y * n;
    const yu = ((y + 1) % n) * n;
    const yd = ((y - 1 + n) % n) * n;
    for (let x = 0; x < n; x++) {
      const o = (row + x) * 4;
      let gx = 127.5;
      let gy = 127.5;
      if (h) {
        const xr = x === n - 1 ? 0 : x + 1;
        const xl = x === 0 ? n - 1 : x - 1;
        gx = 127.5 - (h[row + xr] - h[row + xl]) * s2 + 0.5;
        gy = 127.5 - (h[yu + x] - h[yd + x]) * s2 + 0.5;
      }
      nm[o] = gx <= 0 ? 0 : gx >= 255 ? 255 : gx;
      nm[o + 1] = gy <= 0 ? 0 : gy >= 255 ? 255 : gy;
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
  GEN_MS.set(kind, Math.round(performance.now() - t0));
  return t;
}

// シェーダの差し込み（GLSL の断片）は surface_glsl.js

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
  macroScale: 0.1373, // 大きなむらの細かさ（テクスチャ1枚に対する倍率。小さいほど大きな斑）
  macroTint: 0, // 2つ目の色（tint）を大きな斑で混ぜる量（画質 high だけ。草地の枯れた所・土の湿った所など）
  maskMetal: null, // [量, metalness]：マスク（G）の所だけ金属にする（扉の鉄の帯など）
  emis: false, // true：マスク（G）の所だけ発光させる（材質の emissive が発光の色）
  emisFloor: 0, // マスクの外の発光の残り（0〜1）
  emisMacro: 0, // 発光を大きなむらで強弱させる量（画質 high だけ。広い岩の光る割れ目の繰り返しを消す）
  flow: null, // [u, v]：1秒あたりの模様の流れ（溶岩）
  baseAO: null, // [下端の明るさ, 高さ m]：地面との境目を暗くする（world のみ）
  top: null, // [色, 量]：上を向いた面に混ぜる色（壁の上の雪・苔など）
  cells: 0, // 2 以上：テクスチャを cells×cells の別々の絵（セル）として扱い、ワールドのセルごとに絵と向きを選ぶ（床石の繰り返し防止）。
  //            セル1つの大きさ＝1/(scale×cells) m。絵の縁はセルの縁でつながるように作ること（flow とはいっしょに使わない）
  // ---- Round 2 で足した指定（使わなければ前と同じ絵） ----
  vnormal: false, // true：投影の面・上向きの判定になめらかな頂点の法線を使う（材質を flatShading: false にしたときだけ効く）
  tri: false, // true：画質 high は3方向から読んで面の向きで混ぜる（斜めの面で模様が伸びない。読む回数は3倍。cells・flow とは使わない。
  //             材質を作った時の画質で決まる。low で作った材質は1方向）
  sphere: false, // true：インスタンスの丸い塊（茂み・葉の房）を中心から外へ向く法線でなめらかに陰をつける（インスタンスでない物は今まで通り）
  foot: null, // [色, 量, 高さ m]：地面（y=0）から高さ m までに混ぜる色（生け垣の根元の暗い青緑・岩壁の根元の土。world のみ）
  upAO: 0, // 0〜1：下・横を向いた面ほど暗く（茂みの塊の陰）
  emisUp: 1, // 上を向いた面の発光の倍率（見下ろしたときに光る模様で埋まらないように）
  emisHigh: null, // [倍率, 高さ0, 高さ1]：高い所の発光を弱める（高さ0 m から 高さ1 m で 倍率 に。world のみ）
  cover: null, // { kind, color, scale, y, band, amount }：高さ y（±band/2）の上向きの面を別の種類の質感で覆う（高台の上の草・雪）。world のみ
};

/** top の指定 [色, 量] → vec4（rgb＝リニアの色、a＝量） */
function topVec(top) {
  if (!top) return new THREE.Vector4(0, 0, 0, 0);
  const c = new THREE.Color(top[0]);
  return new THREE.Vector4(c.r, c.g, c.b, top[1] ?? 0.6);
}

/** [色, 量] → vec4（rgb＝リニアの色、a＝量）。null は量 0 */
function colVec(c, amt) {
  if (c == null) return new THREE.Vector4(0, 0, 0, 0);
  const k = new THREE.Color(c);
  return new THREE.Vector4(k.r, k.g, k.b, amt);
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
    // 画質 low は模様を貼らない（普通の MeshStandardMaterial と同じ重さ。docs/visual-plan.md §5「low は今の重さを超えない」。
    // 模様を読むシェーダは low でも画面の大部分にかかり、fps が予算（before の 92%）を下回ったため）。
    // 材質を作った時の画質で決まる（途中で画質を変えたときは、次のエリア読み込み・次に作るキャラから反映）。
    // 模様が無いと色の意味が変わる材質（ボスの頂点色の詰め方など）は、クラスに static keepLow = true を付けて low でも貼る
    if (!isHigh() && !this.constructor.keepLow) surface = null;
    if (!surface || !surface.kind || !KINDS.has(surface.kind)) {
      this.surface = null;
      this.surfUniforms = null;
      delete this.defines.SURF;
      delete this.defines.SURF_WORLD;
      delete this.defines.SURF_EMIS;
      delete this.defines.SURF_FLOW;
      delete this.defines.SURF_CELL;
      for (const d of ['SURF_VN', 'SURF_TRI', 'SURF_SPHERE', 'SURF_COVER']) delete this.defines[d];
      return this;
    }
    const s = { ...BASE, ...KINDS.get(surface.kind).defaults, ...surface };
    this.surface = s;
    const tex = surfaceTextures(s.kind);
    const cov = s.cover && KINDS.has(s.cover.kind) ? s.cover : null;
    const covTex = cov ? surfaceTextures(cov.kind) : tex;
    this.surfUniforms = {
      uSurfA: { value: tex.a },
      uSurfN: { value: tex.n },
      uSurfM: { value: macroTexture() },
      uSurfMacroScale: { value: s.macroScale },
      uSurfMacroTint: { value: s.tint == null ? 0 : s.macroTint },
      uSurfMaskMetal: { value: new THREE.Vector2(...(s.maskMetal || [0, 0])) },
      uSurfEmisMacro: { value: s.emisMacro },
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
      uSurfFoot: { value: colVec(s.foot ? s.foot[0] : null, s.foot ? s.foot[1] ?? 0.5 : 0) },
      uSurfFootH: { value: new THREE.Vector2(s.foot ? s.foot[2] ?? 1 : 1, s.upAO || 0) },
      uSurfEmisShape: { value: new THREE.Vector4(s.emisUp ?? 1, s.emisHigh ? s.emisHigh[0] : 1, s.emisHigh ? s.emisHigh[1] : 0, s.emisHigh ? s.emisHigh[2] : 0) },
      uSurfCA: { value: covTex.a },
      uSurfCover: { value: colVec(cov ? cov.color ?? 0xffffff : null, cov ? cov.amount ?? 1 : 0) },
      uSurfCoverP: { value: new THREE.Vector3(cov ? cov.scale ?? KINDS.get(cov.kind).defaults.scale ?? 0.3 : 0.3, cov ? cov.y ?? 0 : 0, cov ? cov.band ?? 0 : 0) },
    };
    this.defines.SURF = '';
    // 3方向の投影は、材質を作った時の画質が high のときだけシェーダに入れる（画質 low の重さを増やさないため。
    // 途中で画質を変えたときは、次のエリア読み込みから反映）
    const tri = s.tri && !(s.cells > 1) && !s.flow && isHigh();
    if (s.cells > 1 && !s.flow) this.defines.SURF_CELL = '';
    else delete this.defines.SURF_CELL;
    if (s.vnormal || s.tri) this.defines.SURF_VN = '';
    else delete this.defines.SURF_VN;
    if (tri) this.defines.SURF_TRI = '';
    else delete this.defines.SURF_TRI;
    if (s.sphere && s.space === 'world') this.defines.SURF_SPHERE = '';
    else delete this.defines.SURF_SPHERE;
    if (cov && s.space === 'world') this.defines.SURF_COVER = '';
    else delete this.defines.SURF_COVER;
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
    // フラグメントには USE_INSTANCING が来ないので、インスタンスの物だけ SURF_INST を足す（丸い塊の陰に使う）
    const inst = shader.instancing === true ? '#define SURF_INST\n' : '';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${inst}#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FRAG_METAL}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${FRAG_NBEGIN}`)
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
