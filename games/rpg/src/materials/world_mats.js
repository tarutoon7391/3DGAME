// ワールド（地面・壁・柱・床・飾り）の材質（W2 材質担当）。world/build.js が ctx.mat として使う
//
// 同じ「色＋opts＋role」なら同じ材質を使い回し、エリアを捨てるときにまとめて dispose する。
// role は「何の面か」（'ground'・'wall'・'pillar'・'leaf' など。world 側の呼び出しが渡す。一覧は docs/visual-plan.md）。
// role ごと・エリアごとに質感（手続きテクスチャの種類・2つ目の色・粗さ・金属感・発光）を決める（下の LOOK）。
// W3 が足した知らない role は、色（明るさ・色相）と opts から決める既定の質感にする（autoLook）。
// テクスチャは UV ではなくワールド座標で貼る（箱・地面・迷路の壁の UV は大きさに関係なく 0〜1 のため）。
// ただし動く物（扉）は部品の座標（space: 'object'）で貼る（ワールド座標だと動いたときに模様が滑る）
import * as THREE from 'three';
import { SurfaceMaterial, hasSurface } from './surface.js';
import './world_tex.js';
import './world_tex_b.js';
import './world_tex_c.js';
import './char_tex.js';

// ---------------- 質感の部品 ----------------
// { kind, ...surface の指定（surface.js の SurfaceMaterial）, mat: 材質の数値（opts より優先）, color: 色の差し替え }
const S = {
  // 地面
  lawn: { kind: 'grass', tint: 0x7a6634, tintAmt: 0.6, macroTint: 0.18 },
  meadow: { kind: 'meadow', tint: 0x9c9258, tintAmt: 0.5, macroTint: 0.22 },
  dirt: { kind: 'dirt', tint: 0x4a3a2c, tintAmt: 0.5, macroTint: 0.2 },
  dust: { kind: 'dirt', tint: 0x9a8f86, tintAmt: 0.35, macroTint: 0.3, scale: 0.26 },
  sand: { kind: 'dirt', tint: 0xb59a74, tintAmt: 0.3, macroTint: 0.3, scale: 0.35 },
  ash: { kind: 'basalt', scale: 0.22, emis: false, tint: 0x4a403a, tintAmt: 0.3, macro: 0.5 },
  // 植物
  hedge: { kind: 'hedge', tint: 0x8fae40, tintAmt: 0.5, baseAO: [0.42, 1.9] },
  hedgeTop: { kind: 'hedge', tint: 0xa0bc4c, tintAmt: 0.55 },
  leaf: { kind: 'foliage', tint: 0x9cb04a, tintAmt: 0.45 },
  bark: { kind: 'bark', tint: 0x66703f, tintAmt: 0.5, baseAO: [0.6, 0.8] },
  tuft: { kind: 'grime', scale: 1.4, normal: 0.3, baseAO: [0.45, 0.5], tint: 0xb3a35a, tintAmt: 0.3 },
  // 石
  masonry: { kind: 'masonry', tint: 0x4f4a3a, tintAmt: 0.4 },
  ashlar: { kind: 'ashlar', tint: 0x4f4a3a, tintAmt: 0.3 },
  rock: { kind: 'rock', tint: 0x59673a, tintAmt: 0.45, baseAO: [0.6, 1.0] },
  floor: { kind: 'flagstone', tint: 0x3a3226, tintAmt: 0.55 },
  // 木・布・金属
  door: { kind: 'planks', space: 'object', tint: 0x2c2c30, tintAmt: 0.9, mat: { metalness: 0, roughness: 0.82 } },
  timber: { kind: 'timber', tint: 0x3a3a2a, tintAmt: 0.3 },
  boards: { kind: 'boards' },
  carpet: { kind: 'carpet', tint: 0xc0973f, tintAmt: 0.85, mat: { roughness: 1 } },
  banner: { kind: 'cloth', space: 'world', scale: 2.5, tint: 0xc0973f, tintAmt: 0.3, mat: { roughness: 0.95 } },
  metal: { kind: 'metal', space: 'world', scale: 1.5 },
  // 発光
  lava: { kind: 'lava', flow: [0.0, -0.035], mat: { emissiveIntensity: 2.4, roughness: 0.6 } },
  basaltHot: { kind: 'basalt', emis: true, emisFloor: 0, emisMacro: 0.9, mat: { emissive: 0xff4a12, emissiveIntensity: 1.6 } },
};

/** 色を少しだけ変えた部品（エリアごとの土汚れ・苔の色など） */
const v = (base, over) => ({ ...base, ...over });

/**
 * エリア × role → 質感。'*' はどのエリアにも効く既定。null は「質感なし（普通の材質）」。
 * 値は部品（上の S）か、色を受け取って部品を返す関数（同じ role で石と木の両方に使われるものなど）
 */
const LOOK = {
  '*': {
    ground: S.dirt,
    wall: S.masonry,
    wallTop: S.masonry,
    rock: S.rock,
    pillar: S.ashlar,
    trim: S.ashlar,
    tile: S.floor,
    tileA: S.floor,
    tileB: S.floor,
    carpet: S.carpet,
    door: S.door,
    torchPost: S.timber,
    gateStone: S.ashlar,
    gatePost: (c) => (isWoody(c) ? S.timber : S.ashlar),
    signPost: S.timber,
    signBoard: S.boards,
    trunk: S.bark,
    leaf: S.leaf,
    lavaRock: S.basaltHot,
    lava: S.lava,
    volcano: v(S.basaltHot, { scale: 0.05, mat: { emissive: 0xff3a0a, emissiveIntensity: 1.2 } }),
    volcanoGlow: v(S.lava, { scale: 0.12, flow: [0, 0.03] }),
    crystal: { kind: 'crystal', mat: { roughness: 0.25, metalness: 0.1 } },
    planet: { kind: 'gas', tint: 0xb39ddb, tintAmt: 0.45 },
    cloud: { kind: 'cloud', mat: { roughness: 1 } },
    isleRock: v(S.rock, { scale: 0.07, top: [0x6f8a3a, 0.7] }),
    isleTop: v(S.lawn, { scale: 0.12 }),
    circle: null,
    flame: null,
    // W3 が足す予定の role（統合前に用意しておく）
    path: S.dirt,
    grass: S.tuft,
    groundPatch: S.dirt,
    banner: S.banner,
    metal: S.metal,
    snow: { kind: 'snow' },
  },
  forest: {
    ground: S.lawn,
    groundPatch: S.lawn,
    wall: S.hedge,
    wallTop: S.hedgeTop,
    rock: v(S.rock, { tint: 0x4f6a2e, tintAmt: 0.6, top: [0x4d6e2a, 0.55] }),
    path: v(S.dirt, { tint: 0x3a2e20, tintAmt: 0.55 }),
  },
  canyon: {
    ground: S.sand,
    groundPatch: S.sand,
    wall: { kind: 'sandstone', tint: 0x7a5a40, tintAmt: 0.35, baseAO: [0.55, 1.4] },
    wallTop: { kind: 'sandstone', tint: 0x7a5a40, tintAmt: 0.35 },
    rock: { kind: 'sandstone', tint: 0x7a5a40, tintAmt: 0.35 },
    path: v(S.dirt, { tint: 0x6a4a30, tintAmt: 0.4 }),
  },
  dungeon: {
    ground: v(S.dirt, { tint: 0x2a2630, tintAmt: 0.5 }),
    wall: v(S.masonry, { tint: 0x3d4038, tintAmt: 0.45 }),
    rock: v(S.rock, { tint: 0x3a3d34, tintAmt: 0.4 }),
  },
  castle: {
    ground: v(S.dirt, { tint: 0x221d26, tintAmt: 0.5 }),
    wall: v(S.masonry, { tint: 0x3b3a30, tintAmt: 0.45 }),
    rock: v(S.masonry, { tint: 0x35302c, tintAmt: 0.5, scale: 1 / 3.6 }), // 屋内の入口通路の壁も石積み
    tileA: v(S.floor, { tint: 0x2a2420, tintAmt: 0.6 }),
    tileB: v(S.floor, { tint: 0x2a2420, tintAmt: 0.6 }),
  },
  abyss: {
    ground: v(S.dirt, { tint: 0x1c1012, tintAmt: 0.5 }),
    wall: v(S.masonry, { tint: 0x2a1a18, tintAmt: 0.5 }),
    rock: v(S.masonry, { tint: 0x2a1a18, tintAmt: 0.5, scale: 1 / 3.6 }),
    carpet: v(S.carpet, { tint: 0xa0823e }),
  },
  wilds: {
    ground: S.meadow,
    groundPatch: S.meadow,
    tileA: S.meadow,
    tileB: S.meadow,
    tile: S.meadow,
    wall: v(S.masonry, { tint: 0x5f6a3a, tintAmt: 0.5, top: [0x6f8a3a, 0.75] }),
    rock: v(S.rock, { tint: 0x6a7440, tintAmt: 0.5, top: [0x748f3c, 0.8] }),
    pillar: v(S.ashlar, { tint: 0x5f6a3a, tintAmt: 0.4 }),
    trim: v(S.ashlar, { tint: 0x5f6a3a, tintAmt: 0.4 }),
    path: v(S.dirt, { tint: 0x6a5a3a, tintAmt: 0.45 }),
  },
  dusk: {
    ground: S.dust,
    groundPatch: S.dust,
    tileA: v(S.floor, { tint: 0x5a5638, tintAmt: 0.6, lum: 0.85 }), // 目地と汚れに土と苔の色
    tileB: v(S.floor, { tint: 0x5a5638, tintAmt: 0.6, lum: 0.85 }),
    wall: v(S.masonry, { tint: 0x5a5446, tintAmt: 0.45, top: [0x8a7a5a, 0.5] }),
    rock: v(S.rock, { tint: 0x7a6a4a, tintAmt: 0.45, top: [0x8a7a52, 0.6] }),
    path: S.dust,
  },
  frost: {
    ground: { kind: 'snow' },
    groundPatch: { kind: 'snow' },
    tileA: { kind: 'ice', tint: 0xffffff, tintAmt: 0.5, mat: { roughness: 0.4, metalness: 0 } },
    tileB: { kind: 'ice', tint: 0xffffff, tintAmt: 0.5, mat: { roughness: 0.4, metalness: 0 } },
    wall: v(S.masonry, { tint: 0x6a7684, tintAmt: 0.4, top: [0xf2f6fa, 0.9] }),
    rock: v(S.rock, { tint: 0x8a98a6, tintAmt: 0.4, top: [0xf2f6fa, 0.9] }),
    pillar: v(S.ashlar, { top: [0xf2f6fa, 0.9] }),
    trim: v(S.ashlar, { top: [0xf2f6fa, 0.9] }),
    trunk: v(S.bark, { top: [0xf2f6fa, 0.8] }),
    leaf: v(S.leaf, { tint: 0x5a7a5a, top: [0xf2f6fa, 0.85] }),
  },
  sea: {
    ground: v(S.rock, { tint: 0x2f5a3a, tintAmt: 0.5, scale: 0.2 }),
    wall: v(S.masonry, { tint: 0x2e5a40, tintAmt: 0.55, mat: { roughness: 0.7 } }),
    rock: v(S.masonry, { tint: 0x2e5a40, tintAmt: 0.55, scale: 1 / 3.6, mat: { roughness: 0.7 } }),
    pillar: v(S.ashlar, { tint: 0x2e5a40, tintAmt: 0.45 }),
    tileA: v(S.floor, { tint: 0x2a4a3a, tintAmt: 0.5, mat: { roughness: 0.6 } }),
    tileB: v(S.floor, { tint: 0x2a4a3a, tintAmt: 0.5, mat: { roughness: 0.6 } }),
    carpet: v(S.carpet, { tint: 0x7ac0b8 }),
  },
  lava: {
    ground: S.ash,
    groundPatch: S.ash,
    tileA: { kind: 'hotstone', lum: 0.9, emisMacro: 1, mat: { emissive: 0xff4a12, emissiveIntensity: 0.7 } }, // 光る割れ目は控えめに（予兆の円と紛れないように）
    tileB: { kind: 'hotstone', lum: 0.9, emisMacro: 1, mat: { emissive: 0xff4a12, emissiveIntensity: 0.7 } },
    wall: v(S.basaltHot, { mat: { emissive: 0xff4a12, emissiveIntensity: 1.3 }, baseAO: [0.6, 1.2] }),
    rock: v(S.basaltHot, { mat: { emissive: 0xff4a12, emissiveIntensity: 1.3 } }),
    pillar: v(S.basaltHot, { mat: { emissive: 0xff4a12, emissiveIntensity: 1.0 } }),
    trim: v(S.ashlar, { tint: 0x1e1612, tintAmt: 0.5 }),
    path: S.ash,
  },
  space: {
    ground: v(S.rock, { tint: 0x4a3a7a, tintAmt: 0.35, scale: 0.15 }),
    wall: v(S.masonry, { tint: 0x5a4aa0, tintAmt: 0.3 }),
    rock: v(S.rock, { tint: 0x4a3a7a, tintAmt: 0.35 }),
    tileA: { kind: 'marble', tint: 0x6a5ab0, tintAmt: 0.6, mat: { roughness: 0.5 } },
    tileB: { kind: 'marble', tint: 0x6a5ab0, tintAmt: 0.6, mat: { roughness: 0.5 } },
  },
  sky: {
    ground: { kind: 'cloud', scale: 0.05, mat: { roughness: 1 } },
    wall: { kind: 'ashlar', tint: 0xb8b2a6, tintAmt: 0.3 },
    rock: { kind: 'ashlar', tint: 0xb8b2a6, tintAmt: 0.3 }, // 入口の両脇も白い切り石
    pillar: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.5 },
    trim: { kind: 'metal', space: 'world', scale: 1.2, mat: { metalness: 0.85, roughness: 0.38 } },
    tileA: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.55 },
    tileB: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.55 },
    gateStone: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.5 },
  },
  machine: {
    ground: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, mat: { metalness: 0.35, roughness: 0.62 } },
    // 塗装した鉄板：金属感は控えめ（鏡のように光らない）。鋲だけ maskMetal で金属に
    wall: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.2, mat: { metalness: 0.3, roughness: 0.62 } },
    rock: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.2, mat: { metalness: 0.3, roughness: 0.66 } },
    pillar: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.4, mat: { metalness: 0.45, roughness: 0.5 } },
    trim: { kind: 'metalpanel', scale: 0.5, mat: { metalness: 0.3, roughness: 0.4, emissive: 0x16c8d0, emissiveIntensity: 0.7 } },
    tileA: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, mat: { metalness: 0.35, roughness: 0.6 } },
    tileB: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, mat: { metalness: 0.35, roughness: 0.6 } },
    carpet: { kind: 'metalpanel', scale: 0.5, mat: { metalness: 0.4, roughness: 0.5 } },
    door: v(S.door, { kind: 'metalpanel', scale: 0.4, mat: { metalness: 0.7, roughness: 0.45 } }),
  },
  hell: {
    ground: S.ash,
    wall: v(S.masonry, { tint: 0x1a0a0c, tintAmt: 0.5 }),
    rock: v(S.basaltHot, { mat: { emissive: 0xff2a12, emissiveIntensity: 1.2 } }), // 冥界は赤く光る割れ目の岩盤
    tileA: v(S.floor, { tint: 0x140808, tintAmt: 0.6 }),
    tileB: v(S.floor, { tint: 0x140808, tintAmt: 0.6 }),
    trim: v(S.basaltHot, { mat: { emissive: 0x5ad01a, emissiveIntensity: 1.3 } }),
  },
};

// ---------------- 色から決める既定の質感（知らない role） ----------------
const _c = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

/** 茶色っぽい（木の色）か */
function isWoody(color) {
  _c.set(color).getHSL(_hsl);
  return _hsl.h > 0.03 && _hsl.h < 0.13 && _hsl.s > 0.18 && _hsl.l < 0.5;
}

/**
 * 知らない role：opts と色から決める。光る物・透ける物は質感なし。金属は金属。緑は葉。それ以外はざらつき
 */
function autoLook(color, opts) {
  if (opts && (opts.emissive || opts.transparent || opts.map)) return null;
  if (opts && opts.metalness >= 0.5) return S.metal;
  _c.set(color).getHSL(_hsl);
  if (_hsl.h > 0.17 && _hsl.h < 0.45 && _hsl.s > 0.2 && _hsl.l < 0.6) return S.leaf;
  if (_hsl.l > 0.85 && _hsl.s < 0.2) return { kind: 'snow' };
  return { kind: 'grime', tint: 0x3a3428, tintAmt: 0.35 };
}

function lookFor(areaId, role, color, opts) {
  const a = LOOK[areaId];
  let l;
  if (role && a && role in a) l = a[role];
  else if (role && role in LOOK['*']) l = LOOK['*'][role];
  else l = autoLook(color, opts);
  if (typeof l === 'function') l = l(color, opts);
  if (!l || !hasSurface(l.kind)) return null;
  return l;
}

/**
 * @param area { id, def }：作っているエリア（id は data/areas.js のキー、def はエリア定義）
 */
export function createWorldMats(area) {
  const cache = new Map();
  const areaId = area && area.id;
  return {
    /** エリア内で使い回す material（dispose はエリア破棄時にまとめて） */
    mat(color, opts = null, role = null) {
      const key = `${color}|${opts ? JSON.stringify(opts) : ''}|${role || ''}`;
      let m = cache.get(key);
      if (!m) {
        const look = lookFor(areaId, role, color, opts);
        const { mat: over = null, color: col = null, ...surface } = look || {};
        m = new SurfaceMaterial({
          color: col ?? color, roughness: 0.9, flatShading: true, ...(opts || {}), ...(over || {}),
          surface: look ? surface : null,
        });
        cache.set(key, m);
      }
      return m;
    },
    /** エリアを捨てるとき（world/build.js の dispose から） */
    dispose() {
      cache.forEach((m) => m.dispose());
    },
  };
}
