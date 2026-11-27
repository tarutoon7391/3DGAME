// エリアごとの飾りの指定（W3 ワールド担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].trees などで読める
//   trees・rocks：迷路の外に並べる木・岩の数（world/maze.js の decorate。画質 low の軽い木と岩）。seed：その並べ方の乱数の種
//   mazeStyle：迷路の壁の見た目（'hedge' 生け垣／'rock' 岩壁。world/maze_dress.js）
//   theme：城系の外壁の飾り方（world/castle_dress.js の THEME のキー。屋内は柱型・アーチ・旗、屋外は胸壁・壁ぎわの草など）
//   deco：城系の囲いの外の飾り（world/castle.js。'lava'・'space'・'sky'。'sea' はまだ飾りの処理が無い）。
//         deco が無くて屋外（outdoor）なら木と岩の飾り
//   carpet：最後の部屋への絨毯 { z, len }。false なら敷かない（ボス5連戦の回廊は既定で false、冥王の城は castle.js の既定の位置）
//   torches：松明の位置 [[x, z], ...]（見た目だけで当たり判定は無い。城系・魔窟。光は lighting/torch.js が足す）。
//            城系で書かないエリアは、ボス5連戦の回廊の既定（data/areas.js の bossHall）で無し
// 柱・入口の岩盤の位置は当たり判定があるので data/areas.js（ロジック）に残してある

/** 縦横2倍の回廊のたいまつ（壁ぞいに並べる） */
const TORCH2 = [[-4.6, 40], [4.6, 40], ...[10, -30, -70, -110, -150, -190, -230, -270, -310, -350].flatMap((z) => [[-43.5, z], [43.5, z]])];

export const AREA_DECO = {
  forest: { trees: 120, seed: 20261110, mazeStyle: 'hedge' },
  canyon: { rocks: 90, seed: 4242, mazeStyle: 'rock' },
  dungeon: {
    torches: [[-4.6, 38], [4.6, 38], [-21.5, 12], [21.5, 12], [-21.5, -10], [21.5, -10], [-4, -15.5], [4, -15.5]],
  },
  castle: {
    theme: 'keep',
    torches: [[-4.6, 40], [4.6, 40], [-19.5, 14], [19.5, 14], [-19.5, -19], [19.5, -19], [-19.5, -50], [19.5, -50], [-19.5, -68], [19.5, -68]],
  },
  abyss: {
    theme: 'abyss',
    carpet: { z: -138, len: 44 },
    torches: [[-4.6, 40], [4.6, 40], [-21.5, 13], [21.5, 13], [-21.5, -21], [21.5, -21], [-21.5, -55], [21.5, -55], [-21.5, -86], [21.5, -86], [-21.5, -102], [21.5, -102], [-21.5, -130], [21.5, -130], [-21.5, -150], [21.5, -150]],
  },
  wilds: { theme: 'wilds', carpet: false, torches: [] },
  dusk: { theme: 'dusk', carpet: false, torches: [] },
  frost: { theme: 'frost', carpet: false, torches: [] },
  sea: {
    theme: 'sea',
    deco: 'sea',
    torches: [[-4.6, 40], [4.6, 40], [-21.5, 13], [21.5, 13], [-21.5, -21], [21.5, -21], [-21.5, -55], [21.5, -55], [-21.5, -90], [21.5, -90], [-43.5, -140], [43.5, -140], [-43.5, -190], [43.5, -190]],
  },
  lava: { theme: 'lava', deco: 'lava' },
  space: { theme: 'space', deco: 'space' },
  sky: { theme: 'sky', deco: 'sky' },
  machine: { theme: 'machine', torches: TORCH2 },
  hell: { theme: 'hell', torches: TORCH2 },
};
