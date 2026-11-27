// 城系と魔窟の表面の色の既定（W2 材質担当）
// 城系（world/castle.js）はエリアの palette（materials/area_surface.js）で上書きする。魔窟（world/dungeon.js）は上書きなし

/** 城系の既定（ステージ2 冥王の城の色） */
export const CASTLE_SURFACE = {
  wall: 0x3a2d48, trim: 0x6a4f80, rock: 0x2b2236, pillar: 0x4a3b5a, tileA: 0x352a40, tileB: 0x2a2233,
  flame: 0xe040fb, flameGlow: 0xaa00ff, carpet: 0x6d0f1f,
  door: 0x4e342e, // 扉（屋内）
  doorOutdoor: 0x6d4c41, // 扉（屋外のエリア）
  torchPost: 0x37273f, // 松明の柱
};

/** 魔窟（1-3）の色 */
export const DUNGEON_SURFACE = {
  wall: 0x4a4452, // 外壁・仕切り・梁
  rock: 0x3a3540, // 入口通路の岩盤
  pillar: 0x5d5866,
  trim: 0x6d6878, // 柱の根元の帯
  circle: 0x6a1b9a, circleGlow: 0x4a148c, // ボス部屋の魔法陣
  tile: 0x45404c, // 床のタイル
  door: 0x6d4c41,
  torchPost: 0x5d4037,
  flame: 0xffab40, flameGlow: 0xff6d00,
};
