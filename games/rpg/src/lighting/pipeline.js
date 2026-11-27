// 描画の入口（W1 ライティング担当）：レンダラーの設定（トーンマッピング・露出・影の種類）とポストプロセス
//
// shared/engine.js（凍結）がレンダラーを作り、毎フレーム renderer.render(scene, camera) を1回だけ呼ぶ。
// 画質 high では installPipeline がその renderer.render を差し替えて、EffectComposer で
//   シーン（HDR・MSAA）→ 光のにじみ（UnrealBloomPass。足し戻しは仕上げで）→ 仕上げ（lighting/grade.js：にじみ・トーンマッピング・sRGB・色調補正・周辺減光）
// の順に描く。RenderPass が中で renderer.render を呼ぶので、差し替えた render は再入したら素の render を呼ぶ。
// 画質 low では素の render のまま（トーンマッピングは材質ごとに描くときにかかる。重さは今と同じ）。
//
// 約束（docs/visual-plan.md §4）
// - 画質 high では画面全体を最後にトーンマッピングするので、材質の toneMapped: false は効かない。光のにじみも画面の明るさで決まる
// - renderer.info は autoReset を止め、ゲームの本番の描画のときだけ一時的に戻す。three はその描画で影の地図を描いた後に
//   reset するので、1フレームに1回だけ reset され、数え方は before と同じ「本番の描画（影の分は除く）」になる。
//   画質 high はその後のポストの描画（光のにじみ 12 回・仕上げ 1 回）が足される（fps.mjs の draw 数・三角形の数）
// - 露出・光のにじみ・色調はエリアごと（lighting/area_light.js の exposure・bloom・grade）。lights.js の apply から area(def) が呼ばれる
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { isHigh, onQualityChange } from '../quality.js';
import { GradePass } from './grade.js';

/** 光のにじみの既定 [強さ, 広がり 0〜1, しきい値（露出をかけた後の明るさ）] */
const BLOOM = [0.8, 0.55, 1.6];
const KNEE = 0.5; // しきい値の前後のなめらかさ（しきい値に対する割合）
const MSAA = 4; // 画質 high の描画先のマルチサンプル数（素の描画の antialias の代わり）

// 光のにじみの元を取り出すシェーダー（UnrealBloomPass の既定と差し替え）
// 既定は「輝度がしきい値を超えた画素をまるごと」使うので、赤・紫など彩度の高い光（輝度が低い）がにじまず、
// しきい値の前後で急に変わる。ここでは「いちばん明るい色の成分」で測り、しきい値を超えた分だけを使う（ソフトニー）
const HIGH_PASS = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
varying vec2 vUv;
void main() {
  vec4 texel = texture2D(tDiffuse, vUv);
  float br = max(texel.r, max(texel.g, texel.b));
  float knee = max(smoothWidth, 1e-4);
  float soft = clamp(br - luminosityThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee);
  float k = max(soft, br - luminosityThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(texel.rgb * k, 1.0);
}`;

/**
 * UnrealBloomPass から最後の「元の絵へ加算で足し戻す」描画だけを飛ばしたもの。にじみは仕上げのパス（grade.js）が
 * renderTargetsHorizontal[0]（合成済みのにじみ）を読んで足す。MSAA の描画先への全画面の書き込みと2回目の解決を省ける
 */
class BloomPass extends UnrealBloomPass {
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const quad = this.fsQuad;
    const draw = quad.render;
    quad.render = (r) => {
      if (quad.material !== this.blendMaterial) draw.call(quad, r);
    };
    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      delete quad.render; // プロトタイプの render に戻す
    }
  }
}

/**
 * レンダラーを作るときのオプション（game.js が createApp に渡す）。antialias はここでしか決められない。
 * 画質（quality.js の QUALITY.level）はこの時点で決まっている（URL の ?q= とセーブの設定）
 */
export function renderOptions() {
  return { antialias: true };
}

/**
 * 初期化時に1回（game.js。ライトを作った直後）。game.renderer・game.scene・game.camera が使える。
 * 戻り値は game.pipeline（lights.js が area(def) を呼ぶ）
 */
export function installPipeline(game) {
  const { renderer, scene, camera } = game;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  let composer = null;
  let bloom = null;
  let grade = null;
  let look = { exposure: 1, bloom: BLOOM, grade: null };
  const size = new THREE.Vector2();

  /** ポストプロセスを作る（画質 high に初めてなったとき） */
  function build() {
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    // 深度を読むパスは無いので、マルチサンプルの深度は解決しない（毎フレームの全画面のコピーを省く）
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: MSAA, resolveDepthBuffer: false });
    rt.texture.name = 'pipeline.scene';
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.setSize(size.x, size.y);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new BloomPass(new THREE.Vector2(size.x, size.y), BLOOM[0], BLOOM[1], BLOOM[2]);
    bloom.materialHighPassFilter.fragmentShader = HIGH_PASS;
    bloom.materialHighPassFilter.needsUpdate = true;
    composer.addPass(bloom);
    grade = new GradePass();
    grade.uniforms.tBloom.value = bloom.renderTargetsHorizontal[0].texture; // setSize しても同じテクスチャ
    grade.uniforms.uBloomOn.value = 1;
    composer.addPass(grade);
    setLook();
  }

  function setLook() {
    renderer.toneMappingExposure = look.exposure;
    if (!composer) return;
    const [strength, radius, threshold] = look.bloom;
    bloom.strength = strength;
    bloom.radius = radius;
    bloom.threshold = threshold;
    bloom.highPassUniforms.smoothWidth.value = threshold * KNEE;
    grade.set(look.grade);
  }

  // 描画の差し替え：ゲームの描画（画面へ・game.scene・game.camera）だけを横取りする。
  // 環境マップを焼くとき（PMREM）や RenderPass の中からの呼び出しは素の render へ
  const rawRender = renderer.render.bind(renderer);
  /** 本番の描画：このときだけ autoReset を戻す（影の地図の後で three が reset する＝before と同じ数え方） */
  const mainRender = (s, c) => {
    renderer.info.autoReset = true;
    try {
      rawRender(s, c);
    } finally {
      renderer.info.autoReset = false;
    }
  };
  let inside = false;
  renderer.render = (s, c) => {
    const main = s === scene && c === camera;
    if (inside || !main || renderer.getRenderTarget() !== null) {
      if (inside && main) mainRender(s, c); // RenderPass の中の本番の描画
      else rawRender(s, c);
      return;
    }
    if (!isHigh()) {
      mainRender(s, c);
      return;
    }
    if (!composer) build();
    inside = true;
    try {
      composer.render(0);
    } finally {
      inside = false;
    }
  };

  // engine.js の resize の後に呼ばれる（先に登録されているため）。サイズと pixelRatio を合わせる
  window.addEventListener('resize', () => {
    if (!composer) return;
    renderer.getSize(size);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(size.x, size.y);
  });

  // 画質 low に戻したら描画先のメモリを返す（high に戻ったら作り直す）
  onQualityChange((level) => {
    if (level === 'high' || !composer) return;
    composer.dispose(); // 描画先2枚とコピー用のパス
    bloom.materialHighPassFilter.dispose(); // 差し替えた材質は UnrealBloomPass.dispose() では捨てられない
    bloom.dispose();
    grade.dispose();
    composer = bloom = grade = null;
  });

  return {
    /** エリアの露出・光のにじみ・色調（lights.js の apply から） */
    area(def) {
      const exposure = def.exposure ?? 1;
      const b = def.bloom || BLOOM;
      // しきい値は「露出をかけた後の明るさ」で書いてあるので、露出をかける前の値に直す
      look = { exposure, bloom: [b[0], b[1], b[2] / exposure], grade: def.grade || null };
      setLook();
    },
    /** ポストプロセスが動いているか（画質 high） */
    get active() { return isHigh(); },
  };
}
