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
  forest: { ground: 0x5b8538, wall: 0x2c5a26, wallTop: 0x36672c },
  canyon: { ground: 0xa8875f, wall: 0x9a7458, wallTop: 0xa88468 },
  dungeon: { ground: 0x34303a },
  castle: { ground: 0x29242f },
  abyss: {
    ground: 0x1f1416,
    palette: { wall: 0x3e2729, trim: 0x74403a, rock: 0x2d1c1d, pillar: 0x4a2c2f, tileA: 0x30211f, tileB: 0x2a1c1b, flame: 0xff5252, flameGlow: 0xd50000, carpet: 0x2e2270 },
  },
  wilds: {
    ground: 0x7a9244,
    palette: { wall: 0x8c877a, trim: 0x9e998b, rock: 0x7e786c, pillar: 0x8c877a, tileA: 0x7a9244, tileB: 0x7e9548, flame: 0xffeb3b, flameGlow: 0xffc107, carpet: 0x8d6e63 },
  },
  dusk: {
    ground: 0x85704f,
    palette: { wall: 0x70604f, trim: 0x877360, rock: 0x625143, pillar: 0x70604f, tileA: 0x8c7a66, tileB: 0x84735f, flame: 0xffab40, flameGlow: 0xff6d00, carpet: 0x8d6e63 },
  },
  frost: {
    ground: 0xdde6ee,
    palette: { wall: 0x8e9ba7, trim: 0xa9b5bf, rock: 0x7b8997, pillar: 0x8e9ba7, tileA: 0xcfdeea, tileB: 0xc5d3de, flame: 0x80d8ff, flameGlow: 0x40c4ff, carpet: 0x55609a },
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
    ground: 0xe4e9ee,
    palette: { wall: 0xe6e2da, trim: 0xd6b15c, rock: 0xd4d0c8, pillar: 0xeeeae3, tileA: 0xe8e4dc, tileB: 0xdee1e6, flame: 0xfff59d, flameGlow: 0xffd54f, carpet: 0x7fa6cf },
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
