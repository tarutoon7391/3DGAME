// エリアごとの表面の色（W2 材質担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].ground などで読める
//   ground：地面（world/build.js）
//   wall・wallTop：迷路の壁と笠石（world/maze.js。1-1・1-2 だけ）
//   palette：城系（world/castle.js）の表面の色。省略したキーは materials/palettes.js の CASTLE_SURFACE
//            wall＝外壁・仕切り・梁、trim＝柱の上下の帯、rock＝入口通路の岩盤、pillar＝柱、tileA・tileB＝床の市松、
//            carpet＝絨毯、flame・flameGlow＝松明の炎の色と光り方（松明の「光」の色は lighting/area_light.js の torchLight）

export const AREA_SURFACE = {
  forest: { ground: 0x6aa84f, wall: 0x2e7d32, wallTop: 0x43a047 },
  canyon: { ground: 0xb08d63, wall: 0x8d6e63, wallTop: 0xa1887f },
  dungeon: { ground: 0x3b3640 },
  castle: { ground: 0x2a2233 },
  abyss: {
    ground: 0x1f1216,
    palette: { wall: 0x3b1f24, trim: 0x8d3b3b, rock: 0x2a1418, pillar: 0x4a2228, tileA: 0x2e1a1e, tileB: 0x221215, flame: 0xff5252, flameGlow: 0xd50000, carpet: 0x311b92 },
  },
  wilds: {
    ground: 0x7cb342,
    palette: { wall: 0x8d8d80, trim: 0xa1a191, rock: 0x7d7d70, pillar: 0x8d8d80, tileA: 0x7cb342, tileB: 0x8bc34a, flame: 0xffeb3b, flameGlow: 0xffc107, carpet: 0x8d6e63 },
  },
  dusk: {
    ground: 0x8d6e3f,
    palette: { wall: 0x6d4c41, trim: 0x8d6e63, rock: 0x5d4037, pillar: 0x6d4c41, tileA: 0xa1887f, tileB: 0x8d7a4f, flame: 0xffab40, flameGlow: 0xff6d00, carpet: 0x8d6e63 },
  },
  frost: {
    ground: 0xdfe9f3,
    palette: { wall: 0x90a4ae, trim: 0xb0bec5, rock: 0x78909c, pillar: 0x90a4ae, tileA: 0xe3f2fd, tileB: 0xcfd8dc, flame: 0x80d8ff, flameGlow: 0x40c4ff, carpet: 0x5c6bc0 },
  },
  sea: {
    ground: 0x0d3b4f,
    palette: { wall: 0x1c4f63, trim: 0x4dd0e1, rock: 0x123847, pillar: 0x1f5c70, tileA: 0x15495b, tileB: 0x0f3a4a, flame: 0x84ffff, flameGlow: 0x00e5ff, carpet: 0x006064 },
  },
  lava: {
    ground: 0x3e2723,
    palette: { wall: 0x4e342e, trim: 0xff6d00, rock: 0x3e2723, pillar: 0x4e342e, tileA: 0x4e342e, tileB: 0x3e2723, flame: 0xff9100, flameGlow: 0xff3d00, carpet: 0x8d6e63 },
  },
  space: {
    ground: 0x1a1433,
    palette: { wall: 0x311b92, trim: 0x7c4dff, rock: 0x1a1240, pillar: 0x311b92, tileA: 0x221a44, tileB: 0x16112e, flame: 0xb388ff, flameGlow: 0x7c4dff, carpet: 0x4527a0 },
  },
  sky: {
    ground: 0xeceff1,
    palette: { wall: 0xf5f5f5, trim: 0xffd54f, rock: 0xe0e0e0, pillar: 0xfafafa, tileA: 0xf5f5f5, tileB: 0xe3f2fd, flame: 0xfff59d, flameGlow: 0xffd54f, carpet: 0x90caf9 },
  },
  machine: {
    ground: 0x263238,
    palette: { wall: 0x37474f, trim: 0x18ffff, rock: 0x263238, pillar: 0x455a64, tileA: 0x37474f, tileB: 0x2b373d, flame: 0x18ffff, flameGlow: 0x00b8d4, carpet: 0xff6f00 },
  },
  hell: {
    ground: 0x1a0a10,
    palette: { wall: 0x2a1018, trim: 0x76ff03, rock: 0x1a0a10, pillar: 0x3e1a24, tileA: 0x2a1018, tileB: 0x1e0a12, flame: 0x76ff03, flameGlow: 0x64dd17, carpet: 0x4a0000 },
  },
};
