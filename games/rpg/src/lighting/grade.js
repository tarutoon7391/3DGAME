// 仕上げのパス（W1 ライティング担当）：光のにじみを足す → トーンマッピング → sRGB → 色調補正（暗部・明部の色、彩度、コントラスト）→ 周辺減光 → ディザ
// にじみは UnrealBloomPass が元の絵（MSAA の描画先）へ足し戻す代わりにここで足す（全画面の書き込みと MSAA の解決を1回ずつ省く。lighting/pipeline.js）
// three の OutputPass（トーンマッピングと sRGB 変換）に色調補正を足したもの。画質 high のポストプロセスの最後（lighting/pipeline.js）
// 全体の色調は CSS の filter ではなくここで変える（filter はデッドアイ・時間停止の演出が使う。docs/visual-plan.md §4）
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform float uBloomOn;
uniform vec3 uLift;
uniform vec3 uGain;
uniform float uSat;
uniform float uCon;
uniform float uVig;
uniform vec2 uRes;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
// 8bit の段差（空や霧のグラデーションの縞）を消す細かいノイズ
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  // にじみ：UnrealBloomPass の足し戻し（加算・SRC_ALPHA, ONE）と同じ式
  vec4 b = texture2D(tBloom, vUv);
  c.rgb += b.rgb * b.a * uBloomOn;
  #if defined(ACES_FILMIC_TONE_MAPPING)
  c.rgb = ACESFilmicToneMapping(c.rgb);
  #elif defined(AGX_TONE_MAPPING)
  c.rgb = AgXToneMapping(c.rgb);
  #elif defined(NEUTRAL_TONE_MAPPING)
  c.rgb = NeutralToneMapping(c.rgb);
  #elif defined(LINEAR_TONE_MAPPING)
  c.rgb = LinearToneMapping(c.rgb);
  #endif
  c = sRGBTransferOETF(c);
  vec3 g = c.rgb;
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(l), g, uSat);
  g = (g - 0.5) * uCon + 0.5;
  g = g * uGain + uLift * (1.0 - g);
  vec2 q = (vUv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  g *= 1.0 - uVig * smoothstep(0.3, 1.1, length(q));
  g += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(g, 0.0, 1.0), 1.0);
}`;

/** 色調補正の既定（def.grade で上書き） */
export const GRADE = { lift: 0x000000, gain: 0xffffff, sat: 1, con: 1, vig: 0.3 };

const TONE_DEFINE = {
  [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC_TONE_MAPPING',
  [THREE.AgXToneMapping]: 'AGX_TONE_MAPPING',
  [THREE.NeutralToneMapping]: 'NEUTRAL_TONE_MAPPING',
  [THREE.LinearToneMapping]: 'LINEAR_TONE_MAPPING',
};

export class GradePass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null },
      tBloom: { value: null },
      uBloomOn: { value: 0 },
      toneMappingExposure: { value: 1 },
      uLift: { value: new THREE.Vector3() },
      uGain: { value: new THREE.Vector3(1, 1, 1) },
      uSat: { value: 1 },
      uCon: { value: 1 },
      uVig: { value: 0.3 },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    this.material = new THREE.RawShaderMaterial({ name: 'GradePass', uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG });
    this.fsQuad = new FullScreenQuad(this.material);
    this._tone = null;
  }

  /** エリアの色調（def.grade）。色は 0xRRGGBB で、表示の色（sRGB）のまま使う */
  set(grade) {
    const g = { ...GRADE, ...(grade || {}) };
    const rgb = (hex, v) => v.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
    rgb(g.lift, this.uniforms.uLift.value);
    rgb(g.gain, this.uniforms.uGain.value);
    this.uniforms.uSat.value = g.sat;
    this.uniforms.uCon.value = g.con;
    this.uniforms.uVig.value = g.vig;
  }

  setSize(w, h) {
    this.uniforms.uRes.value.set(w, h);
  }

  render(renderer, writeBuffer, readBuffer) {
    if (this._tone !== renderer.toneMapping) {
      this._tone = renderer.toneMapping;
      const d = TONE_DEFINE[this._tone];
      this.material.defines = d ? { [d]: '' } : {};
      this.material.needsUpdate = true;
    }
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
    // 画面へ描く最後のパスなら描画先を入れ替えない（入れ替えると MSAA の描画先が2枚とも確保される）
    this.needsSwap = !this.renderToScreen;
  }

  dispose() {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}
