// ボス・大型モンスターの材質（W2 材質担当 M）。monster_parts.js から再 export している
// ・体（bodyMaterial）は個体ごと：ロジックが毎フレーム emissive を書き（被弾の白・溜めの赤）、ボスを消すときに dispose される
// ・角・腹・膜・たてがみ・鎧などは色ごとに共有（skinMat。dispose しない）
// ・どれも SurfaceMaterial（BossMaterial もその子）なので clone しても同じ見た目（W4 の時間停止が clone して色を書く）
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
  _c.getHSL(hsl);
  return hsl.s > 0.6 && (hsl.h < 0.12 || hsl.h > 0.97) && hsl.l > 0.25;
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

/**
 * surface の指定（undefined の項目は入れない：既定値を消さないように）
 * tintK：2つ目の色を「材質の色 × tintK」にする（明るさの倍率。tint の代わり）。材質の色についていくので、
 * W4 の時間停止が clone して色を灰色にしたときも、模様の所だけ色が残ることがない
 */
function surf(kind, o) {
  const s = { kind, space: 'object' };
  for (const k of ['scale', 'tint', 'tintAmt', 'normal', 'rough', 'cav', 'lum', 'macro', 'macroScale', 'macroTint', 'emis', 'emisFloor', 'maskMetal']) if (o[k] !== undefined) s[k] = o[k];
  if (o.tintK != null) {
    s.tint = new THREE.Color(o.tintK, o.tintK, o.tintK);
    s.tintRel = true;
  }
  return s;
}

/**
 * 体の材質のクラス：SurfaceMaterial に「発光（被弾の白・溜めの赤）にも模様を残す」を足したもの。
 * 発光を模様の明るさ・くぼみで少し弱めるので、光っている間もうろこや毛が見える。onBeforeCompile はクラスのメソッドなので clone しても同じ
 */
export class BossMaterial extends SurfaceMaterial {
  onBeforeCompile(shader) {
    super.onBeforeCompile(shader);
    if (!this.surfUniforms) return;
    let f = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef SURF
  totalEmissiveRadiance *= mix( 1.0, clamp( sLum * sCav, 0.0, 1.5 ), 0.65 );
#endif`);
    // tintK：2つ目の色を材質の色からの倍率にする。surface の混ぜ方の式が変わって見つからないときの保険は「色×倍率」の普通の tint
    if (this.surface.tintRel) {
      const t = 'mix( diffuseColor.rgb, uSurfTint,';
      if (f.includes(t)) f = f.replace(t, 'mix( diffuseColor.rgb, diffuseColor.rgb * uSurfTint,');
      else this.surfUniforms.uSurfTint.value.copy(this.color).multiply(this.surface.tint);
    }
    shader.fragmentShader = f;
  }

  customProgramCacheKey() {
    return this.surface ? `bossSurf1${this.surface.tintRel ? 'r' : ''}` : 'std';
  }
}

/**
 * 体の材質（個体ごと）。ロジックが毎フレーム emissive を書き（被弾の白・溜めの赤）、ボスを消すときに dispose する
 * kind：m_scale・m_fur・m_hide・m_shell・m_rock・metal など。o：粗さ・金属感・surface の指定
 */
export function bodyMaterial(color, kind, o = {}) {
  const m = new BossMaterial({
    color,
    roughness: o.roughness ?? 0.7,
    metalness: o.metalness ?? 0,
    flatShading: o.flat ?? false,
    vertexColors: !!o.vcol,
    emissive: 0x000000,
    surface: surf(kind, o),
  });
  m.userData.own = true;
  return m;
}

/** 共有の質感つき材質（角・腹・膜・たてがみ・鎧など）。dispose しない */
export function skinMat(color, kind, o = {}) {
  const key = `${kind}|${color}|${JSON.stringify(o)}`;
  return shared(key, () => new BossMaterial({
    color,
    roughness: o.roughness ?? 0.7,
    metalness: o.metalness ?? 0,
    flatShading: o.flat ?? false,
    vertexColors: !!o.vcol,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    emissive: o.emissive ?? 0x000000,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    surface: surf(kind, o),
  }));
}

/** 角・爪・牙（頂点色で根元→先の明るさ。形には color 属性が要る） */
export const boneMat = (color, o = {}) => skinMat(color, 'm_bone', { roughness: 0.45, flat: true, vcol: true, scale: 2.5, ...o });

/** 光る目（瞳の暗い所は別の材質で重ねる） */
export function eyeMat(color, k = 1.8) {
  return shared(`eye|${color}|${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.25 }));
}

/** 口の中（暗い肉の色） */
export function mouthMat(color = 0x3a0c0c) {
  return shared(`mouth|${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
}

/** 透ける光る殻（円盤の窓など） */
export function glassMat(color, k = 0.5, opacity = 0.85) {
  return shared(`glass|${color}|${k}|${opacity}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.15, metalness: 0.1, transparent: true, opacity }));
}

/** 光る物（武器の刃・結晶・ひび） */
export function glowMat(color, k = 1.2) {
  return shared(`glow|${color}|${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4, flatShading: true }));
}
