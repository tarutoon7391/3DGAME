// エリアごとの光と空気（W1 ライティング担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].sky などで読める（lighting/lights.js・sky.js・pipeline.js・torch.js）
// three や DOM を import しない（tools/rpg-balance が Node で読む）。色は 0xRRGGBB（sRGB）
//   sky：地平線と霧の色（空の下の方。遠くの物はこの色に溶ける）
//   fog：霧の濃さ（THREE.FogExp2 の density）。地面は囲いの外 40m で終わるので、その端が見えない濃さにする
//   sun：太陽 color・intensity、shadow＝影の濃さ（0〜1。省略時 1）、
//        hemi＝半球ライトの強さ、sky・ground＝半球ライトの上下の色、offset＝太陽の向き（プレイヤーから見た太陽の位置）
//   env：環境マップ（空を映した光）の強さ。画質 low は環境マップの代わりに半球ライトを強くする（lights.js）
//   exposure：露出（ACES トーンマッピングの明るさ。省略時 1）
//   dome：空 top＝天頂の色、glow＝太陽のまわりの光、disk＝太陽の円盤の明るさ（0 で無し）、sunColor＝空の太陽の色（省略時 sun.color）、
//         clouds＝[量 0〜1, 模様の大きさ（小さいほど大きな雲）, 流れる速さ]、cloud・shade＝雲の明るい側と影の色、stars＝星の明るさ、
//         glowDir＝空の光の向き {x,y,z}（省略時は太陽の向き。太陽とは別の所を光らせたいとき）
//   bloom：光のにじみ [強さ, 広がり 0〜1, しきい値（露出をかけた後の明るさ）]（画質 high だけ）
//   grade：色調補正 lift＝暗部に足す色、gain＝明部にかける色、sat＝彩度、con＝コントラスト、vig＝周辺減光（画質 high だけ）
//   gobo：太陽の影に入れる模様 { kind: 'leaves'＝木漏れ日 | 'clouds'＝雲の影, cover＝影になる割合 0〜1, height＝模様の板の高さ m }（lighting/gobo.js）
//   lantern：暗いエリア（dark）の手元のランタン { intensity, range, color }（省略時は lights.js の既定）
//   torchLight：城系の松明の光の色（省略時は lighting/torch.js の既定）
// 暗いエリアかどうか（dark）は data/areas.js 側のフラグ（材質・UI も読む）

export const AREA_LIGHT = {
  // 1-1 迷いの森（昼）：密林の小道（target-04）。青緑の霞・暖かい日差し・濃い影
  forest: {
    sky: 0x9ccbbc, fog: 0.02,
    sun: { color: 0xffd9a0, intensity: 3.6, hemi: 0.55, sky: 0xa8dcff, ground: 0x2f4f2c, offset: { x: -20, y: 30, z: -24 } },
    env: 0.7, exposure: 1.0,
    dome: { top: 0x4f9bd6, glow: 1.2, disk: 6, clouds: [0.35, 0.9, 0.006], cloud: 0xffffff, shade: 0x9cb3b8 },
    bloom: [0.8, 0.6, 1.7],
    grade: { lift: 0x0c221e, gain: 0xfff0d6, sat: 1.02, con: 1.1, vig: 0.4 },
    gobo: { kind: 'leaves', cover: 0.55, height: 12 },
  },
  // 1-2 岩の迷宮（昼・乾いた岩場）
  canyon: {
    sky: 0xe6c6a0, fog: 0.012,
    sun: { color: 0xffd9a8, intensity: 3.4, hemi: 0.5, sky: 0xc9dcf2, ground: 0x7a5a3c, offset: { x: 26, y: 30, z: -10 } },
    env: 0.7, exposure: 1.0,
    dome: { top: 0x6e9fd4, glow: 1.3, disk: 6, clouds: [0.22, 0.8, 0.005], cloud: 0xfff6ea, shade: 0xb9a594 },
    bloom: [0.7, 0.6, 1.8],
    grade: { lift: 0x140c08, gain: 0xfff0d8, sat: 1.05, con: 1.08, vig: 0.35 },
  },
  // 1-3 魔窟（暗い洞窟・橙の松明）
  dungeon: {
    sky: 0x0d0b12, fog: 0.016,
    sun: { color: 0x8f86c8, intensity: 0.8, hemi: 0.9, sky: 0x8a80b8, ground: 0x2c2633, offset: { x: 14, y: 34, z: 10 } },
    env: 0.5, exposure: 1.3,
    dome: { top: 0x040306, glow: 0, clouds: [0.4, 0.7, 0.004], cloud: 0x1c1626, shade: 0x07060a },
    bloom: [0.5, 0.2, 1.15],
    grade: { lift: 0x0c0810, gain: 0xffe9d6, sat: 1.0, con: 1.1, vig: 0.5 },
  },
  // ステージ2 冥王の城（屋内・暗い）：廃城（target-05）。紫を抑えた石の暗さ・赤黒い雲・松明と魔法陣の明かり
  castle: {
    sky: 0x22101a, fog: 0.02,
    sun: { color: 0x9a90c8, intensity: 1.0, hemi: 0.75, sky: 0x6a6480, ground: 0x2a2028, offset: { x: 16, y: 30, z: -12 } },
    env: 0.5, exposure: 1.15, lantern: { intensity: 18 },
    dome: { top: 0x06030b, glow: 1.2, sunColor: 0xff2a3a, clouds: [0.55, 0.75, 0.008], cloud: 0x7a1a2a, shade: 0x12060f },
    bloom: [0.55, 0.25, 1.1],
    grade: { lift: 0x0e0a12, gain: 0xffe6ee, sat: 0.95, con: 1.16, vig: 0.5 },
  },
  // ステージ3 深淵の回廊（暗い・赤）
  abyss: {
    sky: 0x1c0a0e, fog: 0.011,
    sun: { color: 0xffa090, intensity: 0.9, hemi: 0.85, sky: 0x76606a, ground: 0x2a1418, offset: { x: 16, y: 30, z: -12 } },
    env: 0.5, exposure: 1.3,
    dome: { top: 0x070103, glow: 0.8, sunColor: 0xff3020, clouds: [0.5, 0.75, 0.008], cloud: 0x5a1018, shade: 0x100306 },
    bloom: [0.5, 0.2, 1.15],
    grade: { lift: 0x0e0608, gain: 0xffe8e0, sat: 0.92, con: 1.12, vig: 0.5 },
    torchLight: 0xff6e6e,
  },
  // ステージ4 竜の高原（昼・いちばん明るい）：草原（target-01）。霞んだ青空と大きな雲・金色の日差し
  wilds: {
    sky: 0xd2e0ea, fog: 0.0075,
    sun: { color: 0xffd08a, intensity: 3.8, hemi: 0.5, sky: 0xb4d2f2, ground: 0x6b6a3a, offset: { x: 34, y: 22, z: -20 } },
    env: 0.8, exposure: 1.0,
    dome: { top: 0x2a68c4, glow: 1.2, disk: 8, clouds: [0.34, 0.55, 0.006], cloud: 0xffffff, shade: 0xc8d0da },
    bloom: [0.7, 0.6, 1.8],
    grade: { lift: 0x0a0e18, gain: 0xffecd0, sat: 1.12, con: 1.06, vig: 0.32 },
    torchLight: 0xfff59d,
  },
  // ステージ5 黄昏の古戦場（夕方）：夕暮れの古戦場（target-06）。紫〜桃色の空・低い太陽・長い影
  dusk: {
    sky: 0xa98aae, fog: 0.008,
    sun: { color: 0xffb468, intensity: 3.3, hemi: 0.5, sky: 0x6f7fd0, ground: 0x45322a, offset: { x: -40, y: 12, z: -4 } },
    env: 0.7, exposure: 1.05,
    dome: { top: 0x2a1a55, glow: 2.2, disk: 10, sunColor: 0xffd29a, clouds: [0.42, 0.8, 0.006], cloud: 0xffa882, shade: 0x4a2c66 },
    bloom: [0.6, 0.6, 1.3],
    grade: { lift: 0x0e0a24, gain: 0xffe6c8, sat: 1.06, con: 1.08, vig: 0.45 },
    torchLight: 0xffcc80,
  },
  // ステージ6 星降る氷原（夜）：青い月明かり・星空
  frost: {
    sky: 0x223560, fog: 0.007,
    sun: { color: 0xb8caff, intensity: 2.4, hemi: 0.6, sky: 0x9fb4ff, ground: 0x3d4f6b, offset: { x: -20, y: 30, z: 10 } },
    env: 0.7, exposure: 1.1,
    dome: { top: 0x050a1e, glow: 0.7, disk: 3, sunColor: 0xdfe8ff, clouds: [0.18, 0.7, 0.004], cloud: 0x6a7ab0, shade: 0x1a2240, stars: 1.2 },
    bloom: [0.8, 0.6, 1.2],
    grade: { lift: 0x081024, gain: 0xeaf2ff, sat: 1.02, con: 1.08, vig: 0.42 },
    torchLight: 0xb3e5fc,
  },
  // ステージ7 蒼海の神殿（暗い・水の底の青）
  sea: {
    sky: 0x07344a, fog: 0.02,
    sun: { color: 0x80deea, intensity: 1.2, hemi: 0.9, sky: 0x4dd0e1, ground: 0x0d2b3a, offset: { x: 10, y: 36, z: -8 } },
    env: 0.55, exposure: 1.25,
    dome: { top: 0x02111a, glow: 0.6, clouds: [0.3, 0.6, 0.01], cloud: 0x1c6a80, shade: 0x041a26 },
    bloom: [0.5, 0.2, 1.15],
    grade: { lift: 0x021418, gain: 0xe6fbff, sat: 0.95, con: 1.08, vig: 0.5 },
    lantern: { color: 0xb8f4ff },
    torchLight: 0x80deea,
  },
  // ステージ8 灼熱の火山：溶岩洞（target-07・08）。下からの橙の照り返し・煙った赤い空・溶岩のにじみ
  lava: {
    sky: 0x5a2212, fog: 0.011,
    sun: { color: 0xffa060, intensity: 2.0, hemi: 1.5, sky: 0x8a6058, ground: 0xff6a28, offset: { x: 18, y: 34, z: -30 } },
    env: 0.8, exposure: 1.25,
    dome: { top: 0x080303, glow: 0.9, glowDir: { x: 0, y: 8, z: -60 }, sunColor: 0xff7424, clouds: [0.55, 0.7, 0.009], cloud: 0x4a2418, shade: 0x0e0606 },
    bloom: [1.0, 0.6, 1.0],
    grade: { lift: 0x140a0a, gain: 0xffe6c8, sat: 1.04, con: 1.16, vig: 0.5 },
    torchLight: 0xffab40,
  },
  // ステージ9 星海の果て（宇宙）：星と紫の星雲
  space: {
    sky: 0x150c30, fog: 0.004,
    sun: { color: 0xd8ccf0, intensity: 2.4, hemi: 0.6, sky: 0x9575cd, ground: 0x1a1433, offset: { x: -15, y: 35, z: 10 } },
    env: 0.6, exposure: 1.05,
    dome: { top: 0x03020a, glow: 0.8, disk: 4, sunColor: 0xe6dcff, clouds: [0.35, 0.45, 0.003], cloud: 0x7a3aa8, shade: 0x170a3a, stars: 1.4 },
    bloom: [0.85, 0.65, 1.0],
    grade: { lift: 0x0c0620, gain: 0xf2eaff, sat: 1.06, con: 1.08, vig: 0.45 },
    torchLight: 0xb388ff,
  },
  // ステージ10 天空の城（明るい・雲の上）
  sky: {
    sky: 0xd4e9fb, fog: 0.0035,
    sun: { color: 0xfff6e8, intensity: 3.6, hemi: 0.55, sky: 0xb3e5fc, ground: 0x9fc4e8, offset: { x: 30, y: 45, z: 20 } },
    env: 0.7, exposure: 0.8,
    dome: { top: 0x3f86de, glow: 1.2, disk: 8, clouds: [0.32, 0.6, 0.005], cloud: 0xffffff, shade: 0xa9bed6 },
    bloom: [0.5, 0.6, 2.2],
    grade: { lift: 0x081020, gain: 0xfff8ee, sat: 1.12, con: 1.12, vig: 0.3 },
    torchLight: 0xfff8e1,
  },
  // ステージ11 機械要塞（暗い・青緑）
  machine: {
    sky: 0x0f1a20, fog: 0.008,
    sun: { color: 0xb3e5fc, intensity: 1.2, hemi: 0.85, sky: 0x80deea, ground: 0x263238, offset: { x: 16, y: 32, z: -10 } },
    env: 0.55, exposure: 1.2,
    dome: { top: 0x04080b, glow: 0.5, clouds: [0.4, 0.7, 0.006], cloud: 0x2a4450, shade: 0x070c10 },
    bloom: [0.5, 0.2, 1.15],
    grade: { lift: 0x061014, gain: 0xeefcff, sat: 1.02, con: 1.1, vig: 0.45 },
    torchLight: 0x80deea,
  },
  // ステージ12 冥界（暗い・赤黒い空と緑の鬼火）
  hell: {
    sky: 0x200509, fog: 0.008,
    sun: { color: 0xff8a80, intensity: 1.1, hemi: 0.8, sky: 0x880e4f, ground: 0x1a0a10, offset: { x: 16, y: 30, z: -12 } },
    env: 0.55, exposure: 1.2,
    dome: { top: 0x060003, glow: 0.8, sunColor: 0xff2a20, clouds: [0.55, 0.7, 0.008], cloud: 0x5a0a18, shade: 0x0e0205 },
    bloom: [0.5, 0.2, 1.15],
    grade: { lift: 0x140308, gain: 0xffe6e0, sat: 1.04, con: 1.12, vig: 0.5 },
    torchLight: 0xccff90,
  },
};
