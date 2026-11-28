// ボス・大型モンスターの材質（W2 材質担当 M）。monster_parts.js から再 export している
// ・体（bodyMaterial）は個体ごと：ロジックが毎フレーム emissive を書き（被弾の白・溜めの赤）、ボスを消すときに dispose される
// ・角・腹・膜・たてがみ・鎧などは色ごとに共有（skinMat。dispose しない）
// ・どれも SurfaceMaterial（BossMaterial もその子）なので clone しても同じ見た目（W4 の時間停止が clone して色を書く）
//
// 体の塗り分け（BossMaterial）：データの色（look・color。凍結）はそのまま材質の color に入れ、シェーダの中で
//   地色＝データの色を暗く・少しくすませた色、差し色＝データの色（模様のマスク・頂点色で指定した所）に分ける。
//   どちらも材質の color からの倍率なので、時間停止が clone して color を灰色にすると全部が灰色になる
// 頂点色の詰め方（vpack）：R＝明るさ（陰）、G＝差し色の量（筋肉の盛り上がり・毛先）、B＝光る所（毛先・膜の薄い所）
import * as THREE from 'three';
import { SurfaceMaterial } from './surface.js';
import './monster_tex.js';
import './char_tex.js';

// ---------------- 色 ----------------
const _c = new THREE.Color();
const _d = new THREE.Color();
/** 色を混ぜる（a→b を t） */
export function mixHex(a, b, t) {
  _c.setHex(a);
  _d.setHex(b);
  return _c.lerp(_d, t).getHex();
}
/** 明るさを掛ける */
export function scaleHex(a, k) {
  _c.setHex(a).multiplyScalar(k);
  return _c.getHex();
}
/** 炎のような色か（赤〜橙で鮮やか）。たてがみを毛先だけ光らせるのに使う */
export function fiery(hex) {
  _c.setHex(hex);
  const hsl = {};
  _c.getHSL(hsl, THREE.SRGBColorSpace); // 見た目の明るさ・彩度（リニアの値で測ると暗い色の判定がずれる）
  return hsl.s > 0.6 && (hsl.h < 0.12 || hsl.h > 0.97) && hsl.l > 0.25;
}
/** 色の明るさ（sRGB の HSL の l） */
export function lightness(hex) {
  _c.setHex(hex);
  const hsl = {};
  _c.getHSL(hsl, THREE.SRGBColorSpace); // 見た目の明るさ・彩度（リニアの値で測ると暗い色の判定がずれる）
  return hsl.l;
}

/** 鮮やかさ（0〜1）：彩度が高く、ほどほどに明るい色ほど 1（光って見えやすい赤・橙・水色など） */
export function vividOf(hex) {
  _c.setHex(hex);
  const hsl = {};
  _c.getHSL(hsl, THREE.SRGBColorSpace); // 見た目の明るさ・彩度（リニアの値で測ると暗い色の判定がずれる）
  const t = Math.min(1, Math.max(0, (hsl.l - 0.25) / 0.3));
  return hsl.s * t * t * (3 - 2 * t);
}

/**
 * 体の地色の暗さ（BossMaterial の baseK・baseSat・accK）：鮮やかで明るい色ほど地色を暗くする（光って見える赤一色を避ける）。
 * 暗い色・白っぽい色はほぼそのまま。k：暗くする強さ
 */
export function tone(hex, k = 0.5) {
  const v = vividOf(hex);
  return { baseK: Math.max(0.3, 1 - k * v), baseSat: 1 - 0.25 * v, accK: 1 + 0.15 * v };
}

// ---------------- 材質 ----------------
const MATS = new Map();
function shared(key, make) {
  let m = MATS.get(key);
  if (!m) {
    m = make();
    MATS.set(key, m);
  }
  return m;
}

/** surface の指定（undefined の項目は入れない：既定値を消さないように） */
const SURF_KEYS = ['scale', 'normal', 'rough', 'cav', 'lum', 'macro', 'macroScale', 'baseK', 'baseSat', 'accAmt', 'accMacro', 'accK', 'texGlow', 'glowPow', 'emisK', 'bFloor', 'selfGlow', 'trans', 'vpack'];
function surf(kind, o) {
  const s = { kind, space: 'object' };
  for (const k of SURF_KEYS) if (o[k] !== undefined) s[k] = o[k];
  return s;
}

// シェーダの差し込み（BossMaterial）
const PARS = /* glsl */ `
uniform vec4 uBoss;
uniform vec4 uBossAcc;
uniform vec4 uBoss2;
`;
// 頂点色：vpack のときは R だけを明るさに使い、G・B は差し色と光る所として取っておく
const COLOR = /* glsl */ `
float bVAcc = 0.0;
float bVGlow = 0.0;
#if defined( USE_COLOR ) && defined( BOSS_VPACK )
  diffuseColor.rgb *= vColor.r;
  bVAcc = vColor.g;
  bVGlow = vColor.b;
#else
  #include <color_fragment>
#endif
`;
// 地色と差し色（質感の明るさむら・くぼみを掛けた後。どちらも色の倍率なので順番を入れ替えても同じ）
const ACCENT = /* glsl */ `
#ifdef SURF
  {
    float bAcc = clamp( sA.g * uBossAcc.x + sMac.g * uBossAcc.y + bVAcc, 0.0, 1.0 );
    vec3 bC = diffuseColor.rgb;
    vec3 bBase = mix( vec3( dot( bC, vec3( 0.2126, 0.7152, 0.0722 ) ) ), bC, uBoss.y ) * uBoss.x;
    diffuseColor.rgb = mix( bBase, bC * uBossAcc.z, bAcc );
  }
#endif
`;
// 発光：ロジックが書く emissive（溜めの赤・弱体の色）は割れ目・毛先（マスク）と頂点色 B の所に集め、ほかは uBoss.z だけ残す。
// 被弾の白（彩度の無い色）は手ごたえが分かるように体全体にも半分ほど残す。uBoss2.x：発光全体の強さ、uBoss2.y：マスクのとがり（大きいほど細い所だけ）
// uBoss.w：自分で光る割れ目（溶岩の獣）。材質の色×彩度に比例するので、時間停止の灰色の複製では光らない
const EMIS = /* glsl */ `
#ifdef SURF
  {
    float bGM = clamp( pow( sA.g, uBoss2.y ) * uBossAcc.w + bVGlow, 0.0, 1.0 );
    vec3 bE = totalEmissiveRadiance;
    float bEx = max( bE.r, max( bE.g, bE.b ) );
    float bWhite = bEx > 1e-4 ? min( bE.r, min( bE.g, bE.b ) ) / bEx : 0.0;
    totalEmissiveRadiance *= mix( mix( uBoss.z, 0.55, bWhite ), 1.0, bGM ) * uBoss2.x;
    if ( uBoss.w > 0.0 ) {
      float bMx = max( diffuse.r, max( diffuse.g, diffuse.b ) );
      float bSat = ( bMx - min( diffuse.r, min( diffuse.g, diffuse.b ) ) ) / max( bMx, 1e-4 );
      totalEmissiveRadiance += diffuse * ( uBoss.w * bGM * bSat );
    }
  }
#endif
// 透ける膜（翼）：向こう側から日が当たると、膜の色で明るく透ける（薄い所＝頂点色 B ほど強く）。uBoss2.z＝透ける強さ
#if defined( SURF ) && defined( BOSS_TRANS ) && NUM_DIR_LIGHTS > 0
  {
    vec3 bTr = vec3( 0.0 );
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      float bT = max( 0.0, - dot( normal, directionalLights[ i ].direction ) );
      bTr += directionalLights[ i ].color * ( bT * bT );
    }
    totalEmissiveRadiance += diffuseColor.rgb * bTr * ( uBoss2.z * ( 0.3 + 0.7 * bVGlow ) );
  }
#endif
`;

/**
 * ボスの材質のクラス：SurfaceMaterial に「地色と差し色の塗り分け」「発光をマスクの所に集める」「頂点色の詰め方」を足したもの。
 * 設定は surface の中（baseK・baseSat・accAmt・accMacro・accK・texGlow・glowPow・emisK・bFloor・selfGlow・trans・vpack）なので clone・copy で写る
 *   baseK：地色の明るさ（データの色への倍率）、baseSat：地色の彩度（1＝そのまま、0＝灰色）
 *   accAmt：質感のマスクの所を差し色にする量、accMacro：大きな斑を差し色にする量（high）、accK：差し色の明るさ（データの色への倍率）
 *   texGlow：質感のマスクの所を光らせる量、glowPow：マスクのとがり（大きいほど細い所だけ光る）、emisK：発光全体の強さ
 *   bFloor：マスクの外に残す発光（0〜1）、selfGlow：自分で光る強さ（溶岩の割れ目）、trans：向こうからの日が透ける強さ（翼の膜）
 *   vpack：頂点色を R＝明るさ・G＝差し色・B＝光る所 として読む
 */
export class BossMaterial extends SurfaceMaterial {
  // 画質 low でも模様を貼る（頂点色に「明るさ・差し色・光る所」を詰めているので、普通の材質に戻すと色が狂う。surface.js）
  static keepLow = true;

  setSurface(surface) {
    super.setSurface(surface);
    const s = this.surface;
    if (s && this.surfUniforms) {
      this.surfUniforms.uBoss = { value: new THREE.Vector4(s.baseK ?? 1, s.baseSat ?? 1, s.bFloor ?? 0.35, s.selfGlow ?? 0) };
      this.surfUniforms.uBossAcc = { value: new THREE.Vector4(s.accAmt ?? 0, s.accMacro ?? 0, s.accK ?? 1, s.texGlow ?? 1) };
      this.surfUniforms.uBoss2 = { value: new THREE.Vector4(s.emisK ?? 1, s.glowPow ?? 1, s.trans ?? 0, 0) };
      if (s.vpack) this.defines.BOSS_VPACK = '';
      else delete this.defines.BOSS_VPACK;
      if (s.trans > 0) this.defines.BOSS_TRANS = '';
      else delete this.defines.BOSS_TRANS;
    } else if (this.defines) {
      delete this.defines.BOSS_VPACK;
      delete this.defines.BOSS_TRANS;
    }
    return this;
  }

  onBeforeCompile(shader) {
    super.onBeforeCompile(shader);
    if (!this.surfUniforms) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <alphamap_fragment>', `${ACCENT}\n#include <alphamap_fragment>`)
      .replace('#include <lights_physical_fragment>', `${EMIS}\n#include <lights_physical_fragment>`);
  }

  customProgramCacheKey() {
    return this.surface ? 'bossSurf2' : 'std';
  }
}

/** 材質を作る（体・共有の両方） */
function make(color, kind, o) {
  return new BossMaterial({
    color,
    roughness: o.roughness ?? 0.7,
    metalness: o.metalness ?? 0,
    flatShading: o.flat ?? false,
    vertexColors: !!(o.vcol || o.vpack),
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    emissive: o.emissive ?? 0x000000,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    surface: surf(kind, o),
  });
}

/**
 * 体の材質（個体ごと）。ロジックが毎フレーム emissive を書き（被弾の白・溜めの赤）、ボスを消すときに dispose する
 * kind：m_fur・m_ember・m_scale・m_hide・m_shell・m_rock・metal など。o：粗さ・金属感・surface の指定（上の BossMaterial の説明）
 */
export function bodyMaterial(color, kind, o = {}) {
  const m = make(color, kind, o);
  m.userData.own = true;
  return m;
}

/** 共有の質感つき材質（角・腹・膜・たてがみ・鎧など）。dispose しない */
export function skinMat(color, kind, o = {}) {
  return shared(`${kind}|${color}|${JSON.stringify(o)}`, () => make(color, kind, { bFloor: 1, ...o }));
}

/** 角・爪・牙（頂点色で根元→先の明るさ。形には color 属性が要る） */
export const boneMat = (color, o = {}) => skinMat(color, 'm_bone', { roughness: 0.45, flat: true, vcol: true, scale: 2.5, ...o });

/** 光る目（瞳の暗い所は別の材質で重ねる） */
export function eyeMat(color, k = 1.8) {
  return shared(`eye|${color}|${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.25 }));
}

/** 口の中（暗い肉の色。つやは控えめ：明るい空を映して白く光らないように） */
export function mouthMat(color = 0x3a0c0c) {
  return shared(`mouth|${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
}

/** 透ける光る殻（円盤の窓など） */
export function glassMat(color, k = 0.5, opacity = 0.85) {
  return shared(`glass|${color}|${k}|${opacity}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.15, metalness: 0.1, transparent: true, opacity }));
}

/** 光る物（魔法の杖の玉・結晶・ひび・炎の口の中） */
export function glowMat(color, k = 1.2) {
  return shared(`glow|${color}|${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4, flatShading: true }));
}
