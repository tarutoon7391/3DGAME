// 城系と魔窟の表面の色の既定（W2 材質担当）
// 城系（world/castle.js）はエリアの palette（materials/area_surface.js）で上書きする。魔窟（world/dungeon.js）は上書きなし
// 色は「物の色そのもの」。石の模様・目地・汚れ・木目・鉄の帯は質感（materials/world_mats.js）が足す

/** 城系の既定（ステージ2 冥王の城の色）：紫がかった暗い石 */
export const CASTLE_SURFACE = {
  wall: 0x45404a, trim: 0x5a5062, rock: 0x3a3540, pillar: 0x4c4654, tileA: 0x48434e, tileB: 0x403b46,
  flame: 0xe040fb, flameGlow: 0xaa00ff, carpet: 0x3e1117, // 絨毯は暗いえんじ（金の線は質感の tint）
  door: 0x4c3628, // 扉（屋内。鉄の帯つきの板の扉）
  doorOutdoor: 0x6a5038, // 扉（屋外のエリア。木の門）
  torchPost: 0x3c2d22, // 松明の柱（木）
};

/** 魔窟（1-3）の色 */
export const DUNGEON_SURFACE = {
  wall: 0x4a4551, // 外壁・仕切り・梁
  rock: 0x3a3540, // 入口通路の岩盤
  pillar: 0x58535f,
  trim: 0x67626f, // 柱の根元の帯
  circle: 0x6a1b9a, circleGlow: 0x4a148c, // ボス部屋の魔法陣
  tile: 0x45404b, // 床のタイル
  door: 0x5a4030,
  torchPost: 0x4a3426,
  flame: 0xffab40, flameGlow: 0xff6d00,
};
