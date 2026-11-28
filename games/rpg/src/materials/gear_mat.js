// 一人称の手と武器の材質（W2・一人称の手と武器の担当）。viewmodel.js の vmMat が使う
//
// 一人称の手と武器はカメラのすぐ前にあって画面の大きな面積を占める。エリアの環境マップ（空を焼いたもの）だけを映すと、
// 刃の平らな面が空や地面の一色（溶岩の橙・森の緑）に染まった板になり、金属に見えない（プラスチックの板に見える）。
// そこで「手元の照り返し」を足す：カメラから見た向きで決まる弱いスタジオの光（冷たい白の空、明るい地平、暗い床、
// 左右の後ろに縦長の光の帯、左上に柔らかい光の箱）を映り込みに足し、エリアの環境マップの映り込みは少し弱める（エリアの色は残す）。
//   ・刃の平らな面・樋・刃の縁・鍔・籠手の板は向きが少しずつ違うので、映る所が変わって明暗の筋になる（金属に見える）
//   ・刃の縁の細い面は横を向くので、左右の光の帯を映して細い明るい線になる
//   ・カメラの向きで決まるので、振ったときだけ照りが刃の上を流れる（構えているときは安定して見える）
// 光の計算（ライト・影）はそのまま。足すのは映り込み（間接の鏡面反射）だけなので、金属の部品ほどよく効き、革や布にはほとんど効かない。
// 画質 low（環境マップなし）でも効く（low は金属が黒く沈みやすいので、ちょうど補いになる）。計算は手と武器の画素だけで軽い
// clone しても同じ（設定はすべて共有の uniform。onBeforeCompile はクラスのメソッド）
import * as THREE from 'three';
import { SurfaceMaterial } from './surface.js';

/**
 * 手元の照り返しの設定（全部の一人称の材質で共有）
 *   uGearStudio  x：強さ、y：左右の光の帯の強さ、z：空（真上）の明るさ、w：床（真下）の明るさ
 *   uGearStudio2 x：光の帯の位置（映り込む向きの横の成分）、y：左上の光の箱の強さ、z：エリアの環境マップの映り込みの倍率、w：地平の明るさ
 *   uGearTint    照り返しの色（少し青い白＝冷たい鋼に見せる）
 */
export const GEAR_LIGHT = {
  uGearStudio: { value: new THREE.Vector4(0.8, 3.0, 0.4, 0.04) },
  uGearStudio2: { value: new THREE.Vector4(0.85, 1.0, 0.4, 0.25) },
  uGearTint: { value: new THREE.Color(0xd6e8ff) },
};

// 映り込む向き r（ビュー空間：+Y 上、+Z はカメラの後ろ）→ 照り返しの明るさ。粗い面ほど光の帯をぼかして弱める
//   空と床：地平がいちばん明るく、真上・真下へ暗くなる（構えた刃の平らな面は下の後ろを映すので、根元が暗く先が明るい筋になる）
//   左右の縦長の光の帯：刃の縁の細い面（横を向く）が映して細い明るい線になる
//   左上の光の箱：上を向いた面（鍔・籠手の甲）の照り
const PARS = /* glsl */ `
uniform vec4 uGearStudio;
uniform vec4 uGearStudio2;
uniform vec3 uGearTint;
vec3 gearStudio( vec3 viewDir, vec3 n, float rough ) {
  vec3 r = reflect( - viewDir, n );
  float w = 0.05 + rough * 0.6;
  float k = 1.0 / ( 1.0 + rough * 4.0 );
  float sky = r.y >= 0.0
    ? mix( uGearStudio2.w, uGearStudio.z, smoothstep( - w, 0.9 + w, r.y ) )
    : mix( uGearStudio2.w, uGearStudio.w, smoothstep( - w, 0.95 + w, - r.y ) );
  float strip = ( 1.0 - smoothstep( 0.0, 0.08 + w, abs( abs( r.x ) - uGearStudio2.x ) - 0.05 ) ) * smoothstep( -0.75 - w, -0.2, r.y );
  float box = 1.0 - smoothstep( 0.0, 0.25 + w, length( vec2( r.x + 0.2, r.y - 0.75 ) ) - 0.12 );
  return uGearTint * ( sky + ( strip * uGearStudio.y + box * uGearStudio2.y ) * k ) * uGearStudio.x;
}
`;
const APPLY = /* glsl */ `
#if defined( RE_IndirectSpecular )
  radiance = radiance * uGearStudio2.z + gearStudio( geometryViewDir, geometryNormal, material.roughness );
#endif
`;

/** 一人称の手と武器の材質（SurfaceMaterial と同じ引数） */
export class GearMaterial extends SurfaceMaterial {
  constructor(params = {}) {
    super(params);
    this.isGearMaterial = true;
  }

  onBeforeCompile(shader) {
    super.onBeforeCompile(shader);
    Object.assign(shader.uniforms, GEAR_LIGHT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${APPLY}`);
  }

  customProgramCacheKey() {
    return `${super.customProgramCacheKey()}|gear`;
  }
}
