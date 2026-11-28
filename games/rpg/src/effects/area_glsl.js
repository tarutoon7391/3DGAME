// エリア・盾・つながる光のシェーダで共通の GLSL（霧・トーンマッピング・出力・六角の網）
// 出力は「乗算済みアルファ」：add は足す光、dark は下を隠す色、a は隠す強さ（blend：One, OneMinusSrcAlpha）
// 霧は three の Fog / FogExp2 のどちらにも合わせる（光は霧の中で黒へ＝足さなくなる、暗くする色は霧の色へ）
// NaN を出さない：pow の底は max(x, 0.0)、割り算の分母は max(…, 小さい値)、normalize は長さを確かめてから
import * as THREE from 'three';

/** 頂点シェーダ：霧の距離 */
export const FOG_VARY = /* glsl */ `varying float vFogD;`;

/** フラグメントシェーダの頭（霧の uniform と出力の関数） */
export const OUT_PARS = /* glsl */ `
varying float vFogD;
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
vec4 areaOut(vec3 add, vec3 dark, float a) {
  float fogF = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fogF = 1.0 - exp(-fogDensity * fogDensity * vFogD * vFogD);
    #else
      fogF = smoothstep(fogNear, fogFar, vFogD);
    #endif
    dark = mix(dark, fogColor, fogF);
  #endif
  add = max(add, vec3(0.0)) * (1.0 - fogF);
  a = clamp(a, 0.0, 1.0);
  #ifdef TONE_MAPPING
    // 画面へ直接描くとき（画質 low）は、足す光だけを先にトーンマッピングしてから下の色に足すので、high（足してから全体を
    // トーンマッピング）より明るく飛びやすい。光を少し弱めて high の見え方に近づける
    add = toneMapping(add * 0.7);
    dark = toneMapping(dark);
  #endif
  add = linearToOutputTexel(vec4(add, 1.0)).rgb;
  dark = linearToOutputTexel(vec4(dark, 1.0)).rgb;
  return vec4(add + dark * a, a);
}
`;

/** 六角の網：p（升目の単位）→ x：升目の辺までの距離（0＝辺、0.5＝中心）、yz：升目の番号 */
export const HEX_FN = /* glsl */ `
vec3 hexCell(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  bool first = dot(h.xy, h.xy) < dot(h.zw, h.zw);
  vec2 g = first ? h.xy : h.zw;
  vec2 id = first ? hC.xy : hC.zw + 0.5;
  vec2 q = abs(g);
  float hd = max(dot(q, s * 0.5), q.x);
  return vec3(0.5 - hd, id);
}
`;

/** 乗算済みアルファの重ね方（光は足し、暗い色は下を隠す） */
export const PREMUL_BLEND = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

/** 全部のエリアの材質が共有する uniform（時刻・画質）。auras.js の update が進める */
export const AREA_SHARED = {
  uTime: { value: 0 },
  uHigh: { value: 1 },
};

/** three の霧の uniform と、自分の uniform を合わせる */
export function withFog(u) {
  return Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), u);
}
