// エリアごとの表面の色（W2 材質担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].ground などで読める
//   ground：地面（world/build.js）
//   wall・wallTop：迷路の壁と笠石（world/maze.js。1-1・1-2 だけ）
//   palette：城系（world/castle.js）の表面の色。省略したキーは materials/palettes.js の CASTLE_SURFACE
//            wall＝外壁・仕切り・梁、trim＝柱の上下の帯、rock＝入口通路の岩盤、pillar＝柱、tileA・tileB＝床の市松、
//            carpet＝絨毯、flame・flameGlow＝松明の炎の色と光り方（松明の「光」の色は lighting/area_light.js の torchLight）
// 色は「物の色そのもの」（自然な反射率）にしてある。模様・明暗・苔や土の色は質感（materials/world_mats.js）が足す。
// 市松の床（tileA・tileB）は2色を近くして、市松より石や草の模様が見えるようにしてある
// three や DOM を import しない（tools/rpg-balance が Node で読む）

export const AREA_SURFACE = {
  forest: { ground: 0x5b8538, wall: 0x2a5628, wallTop: 0x38682c },
  canyon: { ground: 0xa8875f, wall: 0x9a7458, wallTop: 0xa88468 },
  dungeon: { ground: 0x34303a },
  castle: { ground: 0x29242f },
  abyss: {
    ground: 0x1f1416,
    palette: { wall: 0x3e2729, trim: 0x74403a, rock: 0x2d1c1d, pillar: 0x4a2c2f, tileA: 0x30211f, tileB: 0x2a1c1b, flame: 0xff5252, flameGlow: 0xd50000, carpet: 0x2e2270 },
  },
  wilds: {
    ground: 0x718c42,
    palette: { wall: 0x8a867a, trim: 0x9a968a, rock: 0x86827a, pillar: 0x8a867a, tileA: 0x718c42, tileB: 0x7a8e48, flame: 0xffeb3b, flameGlow: 0xffc107, carpet: 0x8d6e63 },
  },
  dusk: {
    ground: 0x7e6c52,
    palette: { wall: 0x6a645a, trim: 0x7a7266, rock: 0x6a6052, pillar: 0x6a645a, tileA: 0x857a6c, tileB: 0x7c7064, flame: 0xffab40, flameGlow: 0xff6d00, carpet: 0x8d6e63 },
  },
  frost: {
    ground: 0xbcc7d4,
    palette: { wall: 0x8e9ba7, trim: 0xa9b5bf, rock: 0x7b8997, pillar: 0x8e9ba7, tileA: 0xc4d0dc, tileB: 0xb6c2d0, flame: 0x80d8ff, flameGlow: 0x40c4ff, carpet: 0x55609a },
  },
  sea: {
    ground: 0x143a47,
    palette: { wall: 0x2a4d58, trim: 0x4398a2, rock: 0x183843, pillar: 0x2c5663, tileA: 0x1d4553, tileB: 0x183c48, flame: 0x84ffff, flameGlow: 0x00e5ff, carpet: 0x0b5a5e },
  },
  lava: {
    ground: 0x2c221e,
    palette: { wall: 0x3a2f2a, trim: 0x4a3a32, rock: 0x2f2521, pillar: 0x3a2f2a, tileA: 0x3b312c, tileB: 0x352c27, flame: 0xff9100, flameGlow: 0xff3d00, carpet: 0x6d4c41 },
  },
  space: {
    ground: 0x1c1734,
    palette: { wall: 0x2f2466, trim: 0x6a50cc, rock: 0x1d1740, pillar: 0x2f2466, tileA: 0x251e46, tileB: 0x1d1838, flame: 0xb388ff, flameGlow: 0x7c4dff, carpet: 0x40298a },
  },
  sky: {
    ground: 0xc9c6be,
    palette: { wall: 0xd8d4cc, trim: 0xd6b15c, rock: 0xc2beb4, pillar: 0xdedad2, tileA: 0xd0ccc4, tileB: 0xc6c8cc, flame: 0xfff59d, flameGlow: 0xffd54f, carpet: 0x7fa6cf },
  },
  machine: {
    ground: 0x293338,
    palette: { wall: 0x3b474e, trim: 0x2ad6dc, rock: 0x293338, pillar: 0x46535a, tileA: 0x3b474e, tileB: 0x343f45, flame: 0x18ffff, flameGlow: 0x00b8d4, carpet: 0xc86a1a },
  },
  hell: {
    ground: 0x1d0d11,
    palette: { wall: 0x2f161c, trim: 0x2c1b1f, rock: 0x1d0d11, pillar: 0x3c1e25, tileA: 0x2d1519, tileB: 0x261114, flame: 0x76ff03, flameGlow: 0x64dd17, carpet: 0x4a0707 },
  },
};
