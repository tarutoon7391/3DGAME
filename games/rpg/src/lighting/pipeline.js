// 描画の入口（W1 ライティング担当）：レンダラーの設定（トーンマッピング・露出・影の種類・解像度）とポストプロセス
//
// shared/engine.js（凍結）がレンダラーを作り、毎フレーム renderer.render(scene, camera) を1回だけ呼ぶ。
// ポストプロセスを入れるなら installPipeline の中で renderer.render を差し替える（EffectComposer の RenderPass が
// 中で renderer.render を呼ぶので、再入しても安全な形にすること）。q=low（画質 low）では素の render のままにする。
// engine.js の resize は毎回 pixelRatio を min(devicePixelRatio, 2) に戻すので、変えるなら自分の resize で後からかけ直す。

/**
 * レンダラーを作るときのオプション（game.js が createApp に渡す）。antialias はここでしか決められない。
 * 画質（quality.js の QUALITY.level）はこの時点で決まっている（URL の ?q= とセーブの設定）
 */
export function renderOptions() {
  return { antialias: true };
}

/**
 * 初期化時に1回（game.js。ライトを作った直後）。game.renderer・game.scene・game.camera が使える。
 * 戻り値は game.pipeline に入る（lights.js などから使いたいときの受け口）。今は何もしない＝今の絵のまま
 */
export function installPipeline(game) { // eslint-disable-line no-unused-vars
  return {};
}
