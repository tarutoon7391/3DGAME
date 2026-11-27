// エリアごとの飾りの指定（W3 ワールド担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].trees などで読める
//   trees・rocks：迷路の外に並べる木・岩の数（world/maze.js の decorate）。seed：その並べ方の乱数の種
//   deco：城系の囲いの外の飾り（world/castle.js。'lava'・'space'・'sky'。'sea' はまだ飾りの処理が無い）。
//         deco が無くて屋外（outdoor）なら木と岩の飾り
//   carpet：最後の部屋への絨毯 { z, len }。false なら敷かない（ボス5連戦の回廊は既定で false、冥王の城は castle.js の既定の位置）
// 松明・柱・入口の岩盤の位置は当たり判定があるので data/areas.js（ロジック）に残してある

export const AREA_DECO = {
  forest: { trees: 120, seed: 20261110 },
  canyon: { rocks: 90, seed: 4242 },
  abyss: { carpet: { z: -138, len: 44 } },
  wilds: { carpet: false },
  dusk: { carpet: false },
  frost: { carpet: false },
  sea: { deco: 'sea' },
  lava: { deco: 'lava' },
  space: { deco: 'space' },
  sky: { deco: 'sky' },
};
