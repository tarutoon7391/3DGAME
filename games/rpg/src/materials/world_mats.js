// ワールド（地面・壁・柱・床・飾り）の材質（W2 材質担当）。world/build.js が ctx.mat として使う
//
// 同じ「色＋opts＋role」なら同じ材質を使い回し、エリアを捨てるときにまとめて dispose する。
// role は「何の面か」（'ground'・'wall'・'pillar'・'leaf' など。world 側の呼び出しが渡す。一覧は docs/visual-plan.md）。
// role ごと・エリアごとに質感（手続きテクスチャの種類・2つ目の色・粗さ・金属感・発光）を決める（下の LOOK）。
// W3 が足した知らない role は、色（明るさ・色相）と opts から決める既定の質感にする（autoLook）。
// テクスチャは UV ではなくワールド座標で貼る（箱・地面・迷路の壁の UV は大きさに関係なく 0〜1 のため）。
// ただし動く物（扉）は部品の座標（space: 'object'）で貼る（ワールド座標だと動いたときに模様が滑る）
// 部品の指定：{ kind, ...surface（surface.js の SurfaceMaterial）, mat: 材質の数値（opts より優先）, color: 色の差し替え,
//   smooth: true でなめらかな陰（flatShading なし。頂点の法線がなめらかな形＝生け垣・門柱の玉・幹だけ丸く見える） }
// エリアに合わせて決める値（高台の高さ・地面の色）は関数で受け取る：(色, opts, ctx{ wallH, ground }) => 部品
import * as THREE from 'three';
import { SurfaceMaterial, hasSurface } from './surface.js';
import { isHigh } from '../quality.js';
import './world_tex.js';
import './world_tex_b.js';
import './world_tex_c.js';
import './world_tex_d.js';
import './world_tex_e.js';
import './char_tex.js';

// ---------------- 質感の部品 ----------------
const S = {
  // 地面
  lawn: { kind: 'grass', tint: 0x7a6634, tintAmt: 0.6, macroTint: 0.18 },
  meadow: { kind: 'meadow', tint: 0x9c8a52, tintAmt: 0.55, macroTint: 0.3 },
  dirt: { kind: 'dirt', tint: 0x4a3a2c, tintAmt: 0.45, macroTint: 0.2 },
  earth: { kind: 'earth', tint: 0x4a3e30, tintAmt: 0.5, macroTint: 0.15 },
  sand: { kind: 'dirt', tint: 0xb59a74, tintAmt: 0.3, macroTint: 0.3, scale: 0.35 },
  cinder: { kind: 'cinder', tint: 0x5e5650, tintAmt: 0.45, macroTint: 0.12, mat: { roughness: 0.85 } },
  // 植物
  leaf: { kind: 'foliage', tint: 0x9cb04a, tintAmt: 0.45 },
  bark: { kind: 'bark', tint: 0x66703f, tintAmt: 0.5, baseAO: [0.6, 0.8], smooth: true },
  tuft: { kind: 'grime', scale: 1.4, normal: 0.3, baseAO: [0.45, 0.5], tint: 0xb3a35a, tintAmt: 0.3 },
  // 石
  masonry: { kind: 'masonry', tint: 0x4f4a3a, tintAmt: 0.4 },
  ashlar: { kind: 'ashlar', tint: 0x4f4a3a, tintAmt: 0.3 },
  stone: { kind: 'stone', tint: 0x5a6a3a, tintAmt: 0.45, baseAO: [0.55, 0.6] },
  rock: { kind: 'rock', tint: 0x59673a, tintAmt: 0.45, baseAO: [0.5, 0.9] },
  cliff: { kind: 'cliff', tint: 0x55663a, tintAmt: 0.5, baseAO: [0.5, 1.4] },
  floor: { kind: 'flagstone', tint: 0x3a3226, tintAmt: 0.5 },
  // 木・布・金属
  door: { kind: 'planks', space: 'object', tint: 0x2c2c30, tintAmt: 0.9, mat: { metalness: 0, roughness: 0.82 } },
  timber: { kind: 'timber', tint: 0x3a3a2a, tintAmt: 0.3 },
  boards: { kind: 'boards' },
  carpet: { kind: 'carpet', tint: 0x7a5c30, tintAmt: 0.55, mat: { roughness: 1 } },
  banner: { kind: 'cloth', space: 'world', scale: 2.5, tint: 0xc0973f, tintAmt: 0.3, mat: { roughness: 0.95 } },
  metal: { kind: 'metal', space: 'world', scale: 1.5 },
  // 花（白い玉の花・床の小さな花）：真っ白にしない。上が明るく下が暗い
  flower: { kind: 'stone', scale: 3, normal: 0.3, upAO: 0.6, smooth: true, color: 0x9a9284, mat: { roughness: 0.9 } },
  // 発光：光るのは大きな割れ目の熱い区間だけ。上を向いた面（見下ろし）と高い所は弱く
  lava: { kind: 'lava', flow: [0.0, -0.035], mat: { emissiveIntensity: 2.4, roughness: 0.6 } },
  basaltHot: { kind: 'basalt', emis: true, emisFloor: 0, emisMacro: 0.85, emisUp: 0.15, emisHigh: [0, 0.5, 3.4], mat: { emissive: 0xff4a12, emissiveIntensity: 2.4 } },
};

/** 色を少しだけ変えた部品（エリアごとの土汚れ・苔の色など） */
const v = (base, over) => ({ ...base, ...over });

/** 生け垣（森の迷路の壁・笠石）：3方向から貼って斜めの面で伸びない。上は明るい若葉、根元は暗い青緑 */
const HEDGE = { kind: 'hedge', tint: 0x94b44a, tintAmt: 0.5, tri: true, smooth: true, macroTint: 0.12, foot: [0x16302a, 0.6, 1.4], baseAO: [0.5, 1.2], upAO: 0.3, top: [0x7a9e40, 0.25] };

/**
 * 高台（屋外の入口通路の両脇の岩盤）の岩：横の面は地層の岩壁、上の面（高さ wallH）は地面と同じ質感で覆う。
 * その上にのる岩は高さが違うので覆われず、岩のまま（地面のこぶに見えないように）
 */
const plateau = (rock, coverKind, coverScale, color = null) => (c, o, a) => ({ ...rock, cover: { kind: coverKind, color: color ?? a.ground, scale: coverScale, y: a.wallH, band: 0.5, amount: 0.95 } });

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
    gatePost: (c) => (isWoody(c) ? S.timber : v(S.stone, { smooth: true, tri: true })),
    signPost: S.timber,
    signBoard: S.boards,
    trunk: S.bark,
    leaf: S.leaf,
    lavaRock: S.basaltHot,
    lava: S.lava,
    volcano: v(S.basaltHot, { scale: 0.05, emisUp: 1, emisHigh: null, mat: { emissive: 0xff3a0a, emissiveIntensity: 0.9 } }),
    volcanoGlow: v(S.lava, { scale: 0.12, flow: [0, 0.03] }),
    crystal: { kind: 'crystal', mat: { roughness: 0.25, metalness: 0.1 } },
    planet: { kind: 'gas', tint: 0xb39ddb, tintAmt: 0.45 },
    cloud: { kind: 'cloud', mat: { roughness: 1 } },
    isleRock: v(S.rock, { scale: 0.07, top: [0x6f8a3a, 0.7] }),
    isleTop: v(S.lawn, { scale: 0.12 }),
    circle: null,
    flame: null,
    lavaCrack: null,
    // 溶岩の滝（W3 が ctx.mat で作るようになったら効く。今の滝は W3 の専用の材質）
    lavaFall: { kind: 'lavafall', mat: { emissive: 0xff5a10, emissiveIntensity: 2.6, roughness: 0.7 } },
    // W3 が Round 1 で足した role
    path: S.dirt,
    grass: S.tuft,
    groundPatch: S.dirt,
    banner: S.banner,
    metal: S.metal,
    snow: { kind: 'snow', tint: 0x8a9ab8, tintAmt: 0.35 },
    ice: { kind: 'ice', mat: { roughness: 0.3, metalness: 0 } },
    scorch: v(S.cinder, { tintAmt: 0.3 }),
    flower: S.flower,
    ruin: v(S.masonry, { tint: 0x5a5648, tintAmt: 0.45 }),
    coral: v(S.stone, { scale: 2.2, tintAmt: 0.25, baseAO: [0.5, 0.5] }),
    bone: v(S.stone, { scale: 2.5, tint: 0x6a5e48, tintAmt: 0.35, mat: { roughness: 0.7 } }),
  },
  forest: {
    ground: S.lawn,
    groundPatch: S.lawn,
    wall: HEDGE,
    wallTop: v(HEDGE, { sphere: true, foot: null, baseAO: null, upAO: 0.4, top: [0x9cc050, 0.35] }),
    rock: v(S.rock, { tint: 0x4f6a2e, tintAmt: 0.6, top: [0x4d6e2a, 0.55] }),
    // 小道：芯は落ち葉と根の土、縁（緑がかった色）は苔の多い土
    path: (c) => (isGreenish(c) ? { kind: 'mossfloor', tint: 0x3f5a22, tintAmt: 0.75, color: 0x5f6040 } : { kind: 'forestfloor', tint: 0x445e24, tintAmt: 0.7, color: 0x806648 }),
    gatePost: v(S.stone, { smooth: true, tri: true, tint: 0x4e6a2c, tintAmt: 0.55, top: [0x50702c, 0.45], foot: [0x3a3426, 0.5, 0.8] }),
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
    wall: v(S.masonry, { tint: 0x353a2c, tintAmt: 0.5, foot: [0x262a22, 0.4, 1.4] }),
    rock: v(S.masonry, { tint: 0x353a2c, tintAmt: 0.5, scale: 1 / 3.6, foot: [0x262a22, 0.4, 1.4] }), // 屋内の入口通路の壁も石積み
    // 柱・扉の枠も同じ荒い石積み（切り石のそろった段だとレンガに見えるため）
    pillar: v(S.masonry, { tint: 0x353a2c, tintAmt: 0.45, scale: 1 / 2.6, baseAO: [0.55, 1.2] }),
    trim: v(S.masonry, { tint: 0x353a2c, tintAmt: 0.45, scale: 1 / 2.6, baseAO: null }),
    tileA: v(S.floor, { tint: 0x2a2420, tintAmt: 0.5, macroTint: 0.2 }),
    tileB: v(S.floor, { tint: 0x2a2420, tintAmt: 0.5, macroTint: 0.2 }),
  },
  abyss: {
    ground: v(S.dirt, { tint: 0x1c1012, tintAmt: 0.5 }),
    wall: v(S.masonry, { tint: 0x2a1a18, tintAmt: 0.5 }),
    rock: v(S.masonry, { tint: 0x2a1a18, tintAmt: 0.5, scale: 1 / 3.6 }),
    carpet: v(S.carpet, { tint: 0x8a7440 }),
  },
  wilds: {
    ground: S.meadow,
    groundPatch: v(S.meadow, { lum: 1.1, macroTint: 0.45 }),
    tileA: S.meadow,
    tileB: S.meadow,
    tile: S.meadow,
    wall: v(S.masonry, { tint: 0x56633a, tintAmt: 0.5, top: [0x6f8a3a, 0.6], foot: [0x4a4430, 0.35, 0.8] }),
    rock: plateau(v(S.cliff, { tint: 0x5a6a38, foot: [0x5a5236, 0.45, 1.0] }), 'meadow', 0.22),
    pillar: v(S.ashlar, { tint: 0x56633a, tintAmt: 0.45, foot: [0x4a4430, 0.35, 0.8] }),
    trim: v(S.ashlar, { tint: 0x56633a, tintAmt: 0.45 }),
    path: S.earth,
  },
  dusk: {
    ground: S.earth,
    // 屋外の床のまだら：崩れた石畳の残り
    groundPatch: v(S.floor, { tint: 0x4a4030, tintAmt: 0.55, lum: 0.9, macro: 0.5 }),
    tileA: v(S.floor, { tint: 0x5a5638, tintAmt: 0.6, lum: 0.85 }),
    tileB: v(S.floor, { tint: 0x5a5638, tintAmt: 0.6, lum: 0.85 }),
    wall: v(S.masonry, { tint: 0x3e3a32, tintAmt: 0.5, top: [0x7a6e58, 0.4], foot: [0x3a3228, 0.45, 1.2] }),
    rock: plateau(v(S.cliff, { tint: 0x5a5040, tintAmt: 0.45 }), 'earth', 0.22),
    pillar: v(S.ashlar, { tint: 0x3e3a32, tintAmt: 0.45 }),
    trim: v(S.ashlar, { tint: 0x3e3a32, tintAmt: 0.45 }),
    ruin: v(S.masonry, { tint: 0x3e3a32, tintAmt: 0.5 }),
    path: S.earth,
  },
  frost: {
    // 雪：白飛びしないよう地色は青灰（area_surface.js）。風紋の谷・固まった所・吹きだまりの縁は青い影（tint）
    ground: { kind: 'snow', tint: 0x7e8eac, tintAmt: 0.5, macroTint: 0.3 },
    groundPatch: { kind: 'snow', tint: 0x7e8eac, tintAmt: 0.4, macroTint: 0.2, lum: 1.2 },
    tileA: { kind: 'ice', tint: 0xffffff, tintAmt: 0.5, mat: { roughness: 0.4, metalness: 0 } },
    tileB: { kind: 'ice', tint: 0xffffff, tintAmt: 0.5, mat: { roughness: 0.4, metalness: 0 } },
    wall: v(S.masonry, { tint: 0x5a6674, tintAmt: 0.4, top: [0xe4ebf2, 0.85] }),
    rock: plateau(v(S.cliff, { tint: 0x6a7684, tintAmt: 0.4, top: [0xe4ebf2, 0.7] }), 'snow', 0.35),
    pillar: v(S.ashlar, { top: [0xe4ebf2, 0.85] }),
    trim: v(S.ashlar, { top: [0xe4ebf2, 0.85] }),
    trunk: v(S.bark, { top: [0xe4ebf2, 0.8] }),
    leaf: v(S.leaf, { tint: 0x5a7a5a, top: [0xe4ebf2, 0.85] }),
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
    ground: S.cinder,
    groundPatch: v(S.cinder, { lum: 1.1, tintAmt: 0.7 }),
    // 床の板（画質 low だけで見える）も high の地面と同じ黒い砂利（光る割れ目の床は予兆の円と紛れるため使わない）
    tileA: S.cinder,
    tileB: v(S.cinder, { lum: 0.95 }),
    wall: v(S.basaltHot, { baseAO: [0.6, 1.2] }),
    rock: S.basaltHot,
    pillar: S.basaltHot,
    trim: v(S.ashlar, { tint: 0x1e1612, tintAmt: 0.5 }),
    path: S.cinder,
    scorch: v(S.cinder, { tintAmt: 0.2, lum: 0.8 }),
  },
  space: {
    ground: v(S.rock, { tint: 0x4a3a7a, tintAmt: 0.35, scale: 0.15 }),
    groundPatch: v(S.rock, { tint: 0x5a5aa0, tintAmt: 0.3, scale: 0.15, lum: 1.1 }), // 地面と同じ岩肌で、少し明るい寒色のまだら
    wall: v(S.masonry, { tint: 0x5a4aa0, tintAmt: 0.3 }),
    rock: v(S.rock, { tint: 0x4a3a7a, tintAmt: 0.35 }),
    tileA: { kind: 'marble', tint: 0x6a5ab0, tintAmt: 0.6, mat: { roughness: 0.5 } },
    tileB: { kind: 'marble', tint: 0x6a5ab0, tintAmt: 0.6, mat: { roughness: 0.5 } },
  },
  sky: {
    // 雲の上の白い石畳（まだらも同じ石畳で、色だけ少しちがう）
    // 目地は浅く（白い床で目地の黒い線が強いと、予兆の円より目立つため）
    ground: v(S.floor, { tint: 0x9a968c, tintAmt: 0.4, macroTint: 0.25, lum: 0.65, cav: 0.6 }),
    groundPatch: v(S.floor, { tint: 0x9a968c, tintAmt: 0.45, lum: 0.7, cav: 0.6 }),
    wall: { kind: 'ashlar', tint: 0xb8b2a6, tintAmt: 0.3 },
    rock: plateau(v(S.rock, { tint: 0x8a9478, tintAmt: 0.4 }), 'grass', 0.3, 0x86a85a), // 入口の両脇の高台：白い岩の上に草（浮き島のように）
    pillar: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.5 },
    trim: { kind: 'metal', space: 'world', scale: 1.2, mat: { metalness: 0.85, roughness: 0.38 } },
    tileA: v(S.floor, { tint: 0x9a968c, tintAmt: 0.45, lum: 0.65, cav: 0.6 }),
    tileB: v(S.floor, { tint: 0x9a968c, tintAmt: 0.45, lum: 0.65, cav: 0.6 }),
    gateStone: { kind: 'marble', tint: 0x9a9aa2, tintAmt: 0.5 },
  },
  machine: {
    ground: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, mat: { metalness: 0.35, roughness: 0.62 } },
    // 塗装した鉄板：金属感は控えめ（鏡のように光らない）。鋲だけ maskMetal で金属に
    wall: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.2, mat: { metalness: 0.3, roughness: 0.62 } },
    rock: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.2, mat: { metalness: 0.3, roughness: 0.66 } },
    pillar: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, scale: 0.4, mat: { metalness: 0.45, roughness: 0.5 } },
    trim: { kind: 'metalpanel', scale: 0.5, mat: { metalness: 0.3, roughness: 0.4, emissive: 0x16c8d0, emissiveIntensity: 0.7 } },
    tileA: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, cells: 2, macro: 0.6, mat: { metalness: 0.35, roughness: 0.6 } },
    tileB: { kind: 'metalpanel', tint: 0x9aa0a6, tintAmt: 0.6, cells: 2, macro: 0.6, mat: { metalness: 0.35, roughness: 0.6 } },
    carpet: { kind: 'metalpanel', scale: 0.5, mat: { metalness: 0.4, roughness: 0.5 } },
    door: v(S.door, { kind: 'metalpanel', scale: 0.4, mat: { metalness: 0.7, roughness: 0.45 } }),
  },
  hell: {
    ground: v(S.cinder, { tint: 0x3a2224, tintAmt: 0.4 }),
    groundPatch: v(S.cinder, { tint: 0x3a2224, tintAmt: 0.5 }),
    wall: v(S.masonry, { tint: 0x1a0a0c, tintAmt: 0.5 }),
    rock: v(S.basaltHot, { mat: { emissive: 0xff2a12, emissiveIntensity: 1.6 } }), // 冥界は赤く光る割れ目の岩盤
    tileA: v(S.floor, { tint: 0x140808, tintAmt: 0.6 }),
    tileB: v(S.floor, { tint: 0x140808, tintAmt: 0.6 }),
    trim: v(S.basaltHot, { emisUp: 1, emisHigh: null, mat: { emissive: 0x5ad01a, emissiveIntensity: 1.3 } }),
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

/** 緑がかった色か（小道の縁など） */
function isGreenish(color) {
  _c.set(color).getHSL(_hsl);
  return _hsl.h > 0.17 && _hsl.h < 0.45 && _hsl.s > 0.12;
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

function lookFor(areaId, role, color, opts, actx) {
  const a = LOOK[areaId];
  let l;
  if (role && a && role in a) l = a[role];
  else if (role && role in LOOK['*']) l = LOOK['*'][role];
  else l = autoLook(color, opts);
  if (typeof l === 'function') l = l(color, opts, actx);
  if (!l || !hasSurface(l.kind)) return null;
  return l;
}

/**
 * @param area { id, def }：作っているエリア（id は data/areas.js のキー、def はエリア定義）
 */
export function createWorldMats(area) {
  const cache = new Map();
  const areaId = area && area.id;
  const def = (area && area.def) || {};
  const actx = { wallH: def.wallH ?? 3.2, ground: def.ground ?? 0x808080 };
  return {
    /** エリア内で使い回す material（dispose はエリア破棄時にまとめて） */
    mat(color, opts = null, role = null) {
      const key = `${color}|${opts ? JSON.stringify(opts) : ''}|${role || ''}`;
      let m = cache.get(key);
      if (!m) {
        const look = lookFor(areaId, role, color, opts, actx);
        const { mat: over = null, color: col = null, smooth = false, ...surface } = look || {};
        // 画質 low は模様を貼らない（surface.js）。模様の割れ目だけを光らせる質感（emis）は、模様が無いと面全体が光るので発光を消す
        const lowOver = !isHigh() && look && look.emis ? { emissiveIntensity: 0 } : null;
        m = new SurfaceMaterial({
          color: col ?? color, roughness: 0.9, flatShading: !smooth, ...(opts || {}), ...(over || {}), ...(lowOver || {}),
          surface: look ? (smooth ? { vnormal: true, ...surface } : surface) : null,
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
