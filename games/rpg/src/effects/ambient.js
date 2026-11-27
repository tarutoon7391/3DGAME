// エリアの空気の演出（W4 エフェクト担当）：舞う塵・火の粉・蛍・雪・泡・光の粒など、エリアにずっと漂うもの
//
// 呼ばれる所（どれも凍結のファイルにもう置いてある。中身はここだけで書ける）：
//   createAmbientFx(game)：初期化で1回（game.js）
//   area(id, def)：エリアの読み込みの最後（area.js の loadArea。プレイヤーの配置・カメラの向きが決まった後）
//   clear()：エリアを捨てる前（area.js の loadArea。world.dispose の前）
//   update(dt, time)：毎フレーム（game.js。遊んでいる間、エフェクトの更新と同じ条件。カメラの位置が決まった後）
// 見た目専用の乱数は自前の種つき乱数を使うこと（Math.random を使うと、その後の敵の動きなどの乱数の列がずれる）
// 今は何もしない（今の絵のまま）

export function createAmbientFx(game) { // eslint-disable-line no-unused-vars
  return {
    area(id, def) {}, // eslint-disable-line no-unused-vars
    update(dt, time) {}, // eslint-disable-line no-unused-vars
    clear() {},
  };
}
