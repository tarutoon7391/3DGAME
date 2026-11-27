// エリアごとの空・霧・太陽・松明の光の色（W1 ライティング担当）
// data/areas.js がエリア定義に合流させるので、読む側は AREAS[id].sky などで読める（lighting/lights.js の apply、lighting/torch.js）
//   sky：背景と霧の色
//   fog：[霧が始まる距離, 霧で見えなくなる距離]（暗いエリアは lights.js の DARK_BOOST で遠くへずらす）
//   sun：color・intensity＝太陽、hemi＝半球ライトの強さ、sky・ground＝半球ライトの上下の色（省略時は lights.js の既定）、
//        offset＝太陽の位置（プレイヤーからのずれ。省略時は lights.js の既定）
//   torchLight：城系の松明の光の色（省略時は lighting/torch.js の既定）
// 暗いエリアかどうか（dark）は data/areas.js 側のフラグ（材質・UI も読む）

export const AREA_LIGHT = {
  forest: {
    sky: 0x9fd3f0, fog: [40, 110],
    sun: { color: 0xfff1d6, intensity: 2.2, hemi: 0.9 },
  },
  canyon: {
    sky: 0xe7b98a, fog: [35, 100],
    sun: { color: 0xffd9b0, intensity: 2.0, hemi: 0.8 },
  },
  dungeon: {
    sky: 0x07060a, fog: [8, 46],
    sun: { color: 0x8f7fd0, intensity: 0.5, hemi: 0.35 },
  },
  castle: {
    sky: 0x0b0614, fog: [12, 60],
    sun: { color: 0xb388ff, intensity: 0.45, hemi: 0.35 },
  },
  abyss: {
    sky: 0x0a0306, fog: [12, 64],
    sun: { color: 0xff8a80, intensity: 0.4, hemi: 0.32 },
    torchLight: 0xff6e6e,
  },
  wilds: {
    sky: 0x8fd3ff, fog: [70, 200],
    sun: { color: 0xfff8e1, intensity: 3.0, hemi: 1.3 }, // いちばん明るい（屋外の昼）
    torchLight: 0xfff59d,
  },
  dusk: {
    sky: 0xff8a50, fog: [60, 190],
    sun: { color: 0xffa040, intensity: 2.6, hemi: 0.95, sky: 0xffcc99, ground: 0x5d4037, offset: { x: 40, y: 9, z: 18 } },
    torchLight: 0xffcc80,
  },
  frost: {
    sky: 0x0d1838, fog: [55, 180],
    sun: { color: 0xb3c7ff, intensity: 2.2, hemi: 1.0, sky: 0x9fb4ff, ground: 0x3d4f6b, offset: { x: -20, y: 30, z: 10 } },
    torchLight: 0xb3e5fc,
  },
  sea: {
    sky: 0x04223a, fog: [14, 70],
    sun: { color: 0x80deea, intensity: 0.7, hemi: 0.55, sky: 0x4dd0e1, ground: 0x0d2b3a },
    torchLight: 0x80deea,
  },
  lava: {
    sky: 0x3e1c14, fog: [45, 160],
    sun: { color: 0xff8a50, intensity: 2.2, hemi: 0.8, sky: 0xff7043, ground: 0x3e2723, offset: { x: 25, y: 22, z: 15 } },
    torchLight: 0xffab40,
  },
  space: {
    sky: 0x05030f, fog: [80, 320],
    sun: { color: 0xd1c4e9, intensity: 2.0, hemi: 0.9, sky: 0x9575cd, ground: 0x1a1433, offset: { x: -15, y: 35, z: 10 } },
    torchLight: 0xb388ff,
  },
  sky: {
    sky: 0x8fd3ff, fog: [90, 380],
    sun: { color: 0xffffff, intensity: 2.6, hemi: 1.1, sky: 0xb3e5fc, ground: 0xffffff, offset: { x: 30, y: 45, z: 20 } },
    torchLight: 0xfff8e1,
  },
  machine: {
    sky: 0x0b1015, fog: [40, 220],
    sun: { color: 0xb3e5fc, intensity: 0.9, hemi: 0.7, sky: 0x80deea, ground: 0x263238 },
    torchLight: 0x80deea,
  },
  hell: {
    sky: 0x0a0004, fog: [30, 200],
    sun: { color: 0xff8a80, intensity: 0.7, hemi: 0.55, sky: 0x880e4f, ground: 0x1a0a10 },
    torchLight: 0xccff90,
  },
};
