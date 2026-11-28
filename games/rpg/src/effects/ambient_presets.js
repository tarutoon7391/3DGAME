// エリアの空気の演出の中身（W4。effects/ambient.js が読む。three を import しない純粋なデータ）
//
// field：漂う粒の箱 { box＝カメラのまわりの箱の幅（m）, ahead＝箱の中心を視線の先へ何 m 出すか, refY, near, maxPx }
// species：漂う粒の種類。layer 'add'（加算＝光る粒）/ 'norm'（通常＝葉・灰・雪など）。1 層＝1 回の描画
//   { layer, shape, n＝数（high）, c:[色,色]（2色の間でばらつく）, size:[m,m], y:[下,上]（高さの範囲。上下は巻き戻す）,
//     v:[x,y,z]＝流れの速さ（m/s）, vj＝そのばらつき, sway:[m,m]＝揺れ幅, tw＝またたき（0〜1）, a:[不透明度,不透明度] }
//   shape：glow 光の粒 / disk 柔らかい円 / flake 舞う薄片（葉・灰）/ streak 筋 / fluff 綿毛 / bubble 泡 / glint きらめき
// emit：光る物（world.extra.glows）の kind ごとに、そこから昇る粒（加算・1 回の描画にまとめる）
//   { n＝1か所あたりの数（circle は魔法陣1つあたり）, shape, c, hot（'glow'＝光る物の色、'glow+'＝それを白へ寄せた色）,
//     size, rise:[m/s], life:[秒], turb:[m/s]＝横の乱れ, a, flick＝ちらつき, wind＝風の効き, spread・grav＝飛び散る火花, show＝出る確率,
//     spacing・ext（lava の柱の間隔と太さ）, rim（circle の縁から出る割合） }
// wind：出どころの粒を流す風（m/s）
// 画質 high だけ：shafts＝光の筋（加算。太陽の向き＝def.sun.offset に沿う。dir で向きを上書き）、
//   mist＝床の霧・煙（通常。y・w・squash＝縦のつぶれ）、plumes＝光る物から昇る煙・熱気（layer で加算/通常）
// lowMul：画質 low の数の倍率（既定 0.4）

export const AMBIENT_PRESETS = {
  // 1-1 迷いの森：日なたの花粉と塵、生け垣の蛍、舞う葉、斜めの光の筋
  forest: {
    field: { box: 30, ahead: [3, 12], patch: 0.6 },
    species: [
      { layer: 'add', shape: 'glow', n: 1500, box: 28, c: [0xffe9a8, 0xe8f7a0], size: [0.06, 0.12], y: [0.15, 6], v: [0.12, 0.03, -0.05], vj: [0.08, 0.05, 0.08], sway: [0.15, 0.4], tw: 0.25, a: [0.55, 0.95], lit: 1 },
      { layer: 'add', shape: 'ember', n: 70, box: 26, c: [0xc6ff4a, 0xffe066], size: [0.18, 0.28], y: [0.3, 2.4], v: [0, 0.02, 0], vj: [0.15, 0.05, 0.15], sway: [0.6, 1.2], tw: 0.9, a: [0.75, 1] },
      { layer: 'norm', shape: 'flake', n: 160, box: 28, c: [0x7cb342, 0x8d6e63], size: [0.09, 0.15], y: [0.1, 7], v: [0.25, -0.45, 0.1], vj: [0.15, 0.15, 0.15], sway: [0.4, 0.8], a: [0.9, 1] },
    ],
    emit: {
      portal: { n: 18, shape: 'glint', c: 'glow', hot: 0xffffff, size: [0.1, 0.16], rise: [0.3, 0.7], life: [1.6, 3], turb: [0.05, 0.15], a: [0.6, 1], flick: 0.5 },
    },
    shafts: { n: 22, len: [16, 24], w: [1.4, 3.2], a: [0.1, 0.17], c: [0xfff1c4, 0xf4ffd0], box: 36, ahead: [3, 12], gain: [0.3, 1.9] },
  },

  // 1-2 岩の迷宮：風に飛ぶ砂と塵、小さなきらめき、砂の霞
  canyon: {
    field: { box: 36, ahead: [3, 12] },
    species: [
      { layer: 'norm', shape: 'disk', n: 380, c: [0xd7a86e, 0xe7c49a], size: [0.02, 0.04], y: [0.05, 3.5], v: [2.2, 0.05, 0.4], vj: [0.7, 0.2, 0.3], sway: [0.2, 0.4], a: [0.45, 0.75] },
      { layer: 'add', shape: 'glow', n: 200, c: [0xffe0b2, 0xfff3e0], size: [0.025, 0.05], y: [0.2, 6], v: [0.6, 0.03, 0.1], vj: [0.2, 0.05, 0.1], sway: [0.2, 0.4], tw: 0.4, a: [0.2, 0.45] },
      { layer: 'add', shape: 'glint', n: 70, c: [0xfff3e0, 0xffffff], size: [0.05, 0.08], y: [0.1, 3], v: [0.3, 0, 0.05], vj: [0.1, 0.02, 0.1], sway: [0.1, 0.2], tw: 1, a: [0.6, 1] },
    ],
    emit: {
      portal: { n: 18, shape: 'glint', c: 'glow', hot: 0xffffff, size: [0.05, 0.09], rise: [0.3, 0.7], life: [1.6, 3], turb: [0.05, 0.15], a: [0.6, 1], flick: 0.5 },
    },
    mist: { n: 16, y: [0.4, 1.4], w: [6, 10], squash: 0.45, a: [0.07, 0.11], c: [0xd9b38c, 0xc8a27a], v: [1.2, 0, 0.2] },
  },

  // 1-3 魔窟：暖かい塵、松明から昇る火の粉、薄い床の霧
  dungeon: {
    field: { box: 34, ahead: [3, 12] },
    species: [
      { layer: 'add', shape: 'glow', n: 320, c: [0xffcc80, 0xffe0b2], size: [0.025, 0.05], y: [0.2, 5.5], v: [0.03, 0.02, 0], vj: [0.05, 0.04, 0.05], sway: [0.15, 0.35], tw: 0.6, a: [0.3, 0.6] },
    ],
    emit: {
      torch: { n: 16, shape: 'glow', c: 'glow', hot: 0xffe0b2, size: [0.03, 0.055], rise: [0.6, 1.4], life: [1.2, 2.4], turb: [0.12, 0.3], a: [0.75, 1], flick: 0.7 },
      circle: { n: 60, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.04, 0.07], rise: [0.3, 0.8], life: [2.4, 4], turb: [0.1, 0.25], a: [0.5, 0.85], flick: 0.4 },
    },
    mist: { n: 18, y: [0.3, 1.0], w: [5, 9], squash: 0.45, a: [0.06, 0.09], c: [0x6d5a4c, 0x5d4f45], v: [0.12, 0, 0.04] },
  },

  // ステージ2 冥王の城：淡い紫の塵、松明の紫の火の粉、魔法陣の火の粉、高い所の魂、低い紫の霧
  castle: {
    field: { box: 30, ahead: [3, 12] },
    species: [
      { layer: 'add', shape: 'glow', n: 700, box: 26, c: [0xd1c4e9, 0xb39ddb], size: [0.05, 0.09], y: [0.2, 6.5], v: [0.03, 0.02, 0], vj: [0.05, 0.04, 0.05], sway: [0.15, 0.35], tw: 0.5, a: [0.35, 0.7], lit: 0.7 },
      { layer: 'add', shape: 'ember', n: 16, box: 34, c: [0xb388ff, 0xea80fc], size: [0.4, 0.65], y: [3.5, 6.8], v: [0, 0, 0], vj: [0.12, 0.04, 0.12], sway: [0.8, 1.5], tw: 0.5, a: [0.35, 0.55] },
    ],
    emit: {
      torch: { n: 16, shape: 'ember', c: 'glow', hot: 0xf3c6ff, size: [0.12, 0.2], rise: [0.6, 1.3], life: [1.2, 2.4], turb: [0.12, 0.3], a: [0.75, 1], flick: 0.7 },
      circle: { n: 140, shape: 'ember', c: 'glow', hot: 'glow+', size: [0.16, 0.3], rise: [0.5, 1.5], life: [2, 4.2], turb: [0.12, 0.3], a: [0.8, 1], flick: 0.6 },
    },
    shafts: { n: 8, len: [14, 20], w: [1.6, 3], a: [0.05, 0.09], c: [0x9575cd, 0xb39ddb], box: 40, ahead: [3, 12], gain: [0.6, 1.8] },
    mist: { n: 30, y: [0.3, 1.0], w: [5, 9], squash: 0.45, a: [0.16, 0.24], c: [0x7e57c2, 0x5e35b1], v: [0.12, 0, 0.04] },
    plumes: [
      { on: 'circle', layer: 'add', n: 6, rim: 0.3, rise: [0.25, 0.5], life: [7, 11], w: [5, 8], squash: 0.6, a: [0.1, 0.16], c: 'glow', jit: 1 },
    ],
  },

  // ステージ3 深淵の回廊：赤い火の粉、黒赤の灰、低い暗い煙
  abyss: {
    field: { box: 34, ahead: [3, 12] },
    species: [
      { layer: 'add', shape: 'glow', n: 160, c: [0xff5252, 0xff1744], size: [0.03, 0.06], y: [0.2, 7], v: [0.05, 0.25, 0], vj: [0.1, 0.12, 0.1], sway: [0.2, 0.5], tw: 0.8, a: [0.5, 0.9] },
      { layer: 'add', shape: 'glow', n: 200, c: [0xff8a80, 0xffab91], size: [0.02, 0.04], y: [0.2, 6], v: [0.02, 0.02, 0], vj: [0.04, 0.03, 0.04], sway: [0.15, 0.3], tw: 0.5, a: [0.2, 0.4] },
      { layer: 'norm', shape: 'flake', n: 150, c: [0x1a0a0a, 0x3e1515], size: [0.04, 0.08], y: [0.2, 8], v: [0.1, -0.3, 0.05], vj: [0.1, 0.1, 0.1], sway: [0.3, 0.6], a: [0.7, 0.9] },
    ],
    emit: {
      torch: { n: 14, shape: 'glow', c: 'glow', hot: 0xff8a80, size: [0.03, 0.055], rise: [0.6, 1.3], life: [1.2, 2.4], turb: [0.12, 0.3], a: [0.7, 1], flick: 0.7 },
      circle: { n: 60, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.035, 0.065], rise: [0.4, 1.1], life: [2, 3.6], turb: [0.1, 0.25], a: [0.6, 0.95], flick: 0.5 },
    },
    mist: { n: 18, y: [0.3, 1.0], w: [5, 9], squash: 0.45, a: [0.1, 0.15], c: [0x1a0808, 0x2a0e10], v: [0.1, 0, 0.05] },
  },

  // ステージ4 竜の高原：綿毛と花粉、飛ぶ草、日なたの塵、魔法陣の光の粒、暖かい光の筋
  wilds: {
    field: { box: 34, ahead: [4, 14] },
    species: [
      { layer: 'norm', shape: 'fluff', n: 420, box: 34, c: [0xfffde7, 0xfff3c4], size: [0.09, 0.15], y: [0.3, 8], v: [0.9, 0.12, -0.2], vj: [0.3, 0.12, 0.2], sway: [0.4, 0.8], a: [0.8, 0.95] },
      { layer: 'norm', shape: 'flake', n: 220, box: 26, c: [0x9ccc65, 0x7cb342], size: [0.06, 0.1], y: [0.05, 2.2], v: [1.6, 0.05, -0.3], vj: [0.5, 0.2, 0.3], sway: [0.3, 0.6], a: [0.9, 1] },
      { layer: 'add', shape: 'glow', n: 900, box: 28, c: [0xfff3d0, 0xffffff], size: [0.05, 0.1], y: [0.2, 6], v: [0.3, 0.02, -0.05], vj: [0.1, 0.03, 0.08], sway: [0.15, 0.35], tw: 0.4, a: [0.4, 0.7], lit: 1 },
    ],
    emit: {
      circle: { n: 90, shape: 'ember', c: 'glow', hot: 0xfff3e0, size: [0.16, 0.26], rise: [0.4, 0.9], life: [2.5, 4], turb: [0.1, 0.2], a: [0.5, 0.75], flick: 0.3 },
    },
    wind: [0.6, 0, -0.1],
    shafts: { n: 16, len: [20, 30], w: [2, 4], a: [0.09, 0.15], c: [0xfff3d6, 0xffe8b0], box: 44, ahead: [4, 14], gain: [0.35, 1.8] },
  },

  // ステージ5 黄昏の古戦場：夕日に光る金の塵、漂う火の粉、舞う灰、魔法陣の火の粉、低い夕日の光の帯
  dusk: {
    field: { box: 32, ahead: [4, 12] },
    species: [
      { layer: 'add', shape: 'glow', n: 1000, box: 30, c: [0xffcc80, 0xffe0b2], size: [0.06, 0.12], y: [0.2, 8], v: [-0.25, 0.04, 0.05], vj: [0.1, 0.05, 0.1], sway: [0.2, 0.45], tw: 0.4, a: [0.45, 0.85], lit: 1 },
      { layer: 'add', shape: 'ember', n: 260, box: 34, c: [0xff7043, 0xffab40], size: [0.12, 0.2], y: [0.2, 8], v: [-0.45, 0.35, 0.05], vj: [0.2, 0.15, 0.2], sway: [0.3, 0.6], tw: 0.85, a: [0.7, 1] },
      { layer: 'norm', shape: 'flake', n: 320, box: 30, c: [0x4e4038, 0x857266], size: [0.07, 0.12], y: [0.2, 9], v: [-0.5, -0.35, 0.1], vj: [0.2, 0.15, 0.2], sway: [0.4, 0.7], a: [0.65, 0.9] },
    ],
    emit: {
      circle: { n: 120, shape: 'ember', c: 'glow', hot: 0xffd180, size: [0.16, 0.28], rise: [0.5, 1.4], life: [1.8, 3.6], turb: [0.12, 0.3], a: [0.8, 1], flick: 0.6 },
    },
    wind: [-0.4, 0, 0.05],
    shafts: { n: 14, len: [22, 32], w: [2.5, 4.5], a: [0.08, 0.13], c: [0xffc27a, 0xffd59a], sink: -1.5, box: 44, ahead: [4, 14], gain: [0.4, 1.8] },
  },

  // ステージ6 星降る氷原：降る雪、氷のきらめき、魔法陣の氷の粒、低い吹雪
  frost: {
    field: { box: 40, ahead: [4, 14] },
    species: [
      { layer: 'norm', shape: 'disk', n: 700, c: [0xffffff, 0xe3f2fd], size: [0.035, 0.07], y: [0.1, 12], v: [0.35, -0.9, 0.1], vj: [0.15, 0.25, 0.15], sway: [0.3, 0.7], a: [0.7, 0.95] },
      { layer: 'add', shape: 'glint', n: 140, c: [0xe1f5fe, 0xb3e5fc], size: [0.04, 0.08], y: [0.1, 4], v: [0.1, 0, 0], vj: [0.05, 0.02, 0.05], sway: [0.1, 0.2], tw: 1, a: [0.6, 1] },
    ],
    emit: {
      circle: { n: 50, shape: 'glint', c: 'glow', hot: 0xffffff, size: [0.05, 0.08], rise: [0.3, 0.7], life: [2.2, 3.8], turb: [0.1, 0.2], a: [0.6, 1], flick: 0.5 },
    },
    wind: [0.5, 0, 0.1],
    mist: { n: 18, y: [0.2, 0.9], w: [5, 9], squash: 0.4, a: [0.06, 0.1], c: [0xdfe9ff, 0xb3c7ff], v: [0.8, 0, 0.15] },
  },

  // ステージ7 蒼海の神殿：昇る泡、プランクトンの光、松明の泡、上から差す揺らめく光
  sea: {
    field: { box: 36, ahead: [3, 12] },
    species: [
      { layer: 'add', shape: 'glow', n: 380, c: [0x80deea, 0xb2ebf2], size: [0.025, 0.05], y: [0.2, 7], v: [0.05, 0.04, 0.02], vj: [0.05, 0.03, 0.05], sway: [0.3, 0.6], tw: 0.5, a: [0.3, 0.6] },
      { layer: 'add', shape: 'bubble', n: 90, c: [0xe0f7fa, 0xb2ebf2], size: [0.05, 0.12], y: [0.1, 9], v: [0.02, 0.7, 0], vj: [0.05, 0.3, 0.05], sway: [0.1, 0.25], a: [0.5, 0.8] },
    ],
    emit: {
      torch: { n: 10, shape: 'bubble', c: 0xb2ebf2, hot: 0xffffff, size: [0.05, 0.1], rise: [0.8, 1.6], life: [2, 4], turb: [0.05, 0.12], a: [0.5, 0.8], flick: 0, wind: 0.2 },
      circle: { n: 50, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.035, 0.065], rise: [0.3, 0.8], life: [2.4, 4], turb: [0.1, 0.2], a: [0.5, 0.85], flick: 0.4 },
    },
    shafts: { n: 12, len: [14, 20], w: [1.2, 2.6], a: [0.04, 0.07], c: 0x80deea, dir: [0.12, -1, 0.08], box: 40, ahead: [3, 13] },
  },

  // ステージ8 灼熱の火山：舞い上がる火の粉と火花、降る灰、溶岩の川から高く昇る火の粉と煙、魔法陣の火の粉
  lava: {
    field: { box: 30, ahead: [4, 14] },
    species: [
      { layer: 'add', shape: 'ember', n: 1000, box: 26, c: [0xff6d00, 0xffab40], size: [0.1, 0.18], y: [0.1, 10], v: [0.15, 0.55, -0.05], vj: [0.25, 0.35, 0.25], sway: [0.3, 0.7], tw: 0.85, a: [0.65, 1] },
      { layer: 'add', shape: 'ember', n: 600, box: 80, c: [0xff6d00, 0xff9100], size: [0.26, 0.42], y: [0.5, 22], v: [0.15, 0.6, -0.05], vj: [0.25, 0.35, 0.25], sway: [0.3, 0.7], tw: 0.8, a: [0.55, 0.9] },
      { layer: 'add', shape: 'streak', n: 90, box: 22, c: [0xffd180, 0xffe57f], size: [0.1, 0.16], y: [0.1, 8], v: [0.3, 1.6, 0], vj: [0.4, 0.8, 0.4], sway: [0.1, 0.2], tw: 0.9, a: [0.7, 1] },
      { layer: 'norm', shape: 'flake', n: 340, box: 28, c: [0x2b2420, 0x4e423c], size: [0.06, 0.11], y: [0.2, 10], v: [0.2, -0.3, 0.05], vj: [0.15, 0.15, 0.15], sway: [0.4, 0.7], a: [0.75, 0.95] },
    ],
    emit: {
      lava: { spacing: 8, ext: 1.2, n: 22, shape: 'ember', c: 0xff5722, hot: 0xffe082, size: [0.5, 0.9], rise: [2.2, 4.2], life: [3.5, 6], turb: [0.2, 0.5], a: [0.75, 1], flick: 0.6 },
      circle: { n: 120, shape: 'ember', c: 'glow', hot: 0xffd180, size: [0.14, 0.24], rise: [0.6, 1.6], life: [1.8, 3.4], turb: [0.12, 0.3], a: [0.8, 1], flick: 0.7 },
    },
    wind: [0.2, 0, -0.05],
    plumes: [
      { on: 'lava', layer: 'add', spacing: 14, n: 2, rise: [0.6, 1.2], life: [8, 12], w: [10, 18], a: [0.12, 0.2], c: [0xff6d00, 0xff3d00], jit: 3 },
      { on: 'lava', layer: 'norm', spacing: 12, n: 2, rise: [1.6, 2.6], life: [9, 13], w: [6, 12], a: [0.18, 0.3], c: [0x2a1a14, 0x3a2820], jit: 2 },
    ],
  },

  // ステージ9 星海の果て：またたく星屑（紫・水色・桃）、結晶のまわりの光の粒
  space: {
    field: { box: 40, ahead: [4, 14] },
    species: [
      { layer: 'add', shape: 'glow', n: 300, c: [0xb388ff, 0x80deea], size: [0.025, 0.05], y: [0.2, 9], v: [0.02, 0.01, 0], vj: [0.04, 0.02, 0.04], sway: [0.2, 0.4], tw: 0.7, a: [0.4, 0.8] },
      { layer: 'add', shape: 'glow', n: 80, c: [0xff80ab, 0xf48fb1], size: [0.025, 0.05], y: [0.2, 9], v: [0, 0.01, 0], vj: [0.04, 0.02, 0.04], sway: [0.2, 0.4], tw: 0.7, a: [0.4, 0.8] },
      { layer: 'add', shape: 'glint', n: 60, c: [0xffffff, 0xe1f5fe], size: [0.06, 0.1], y: [0.5, 9], v: [0, 0, 0], vj: [0.02, 0.01, 0.02], sway: [0.1, 0.2], tw: 1, a: [0.7, 1] },
    ],
    emit: {
      crystal: { n: 5, shape: 'glint', c: 'glow+', hot: 0xffffff, size: [0.06, 0.1], rise: [0.2, 0.5], life: [2, 4], turb: [0.2, 0.4], a: [0.6, 1], flick: 0.5, wind: 0 },
      circle: { n: 50, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.035, 0.065], rise: [0.3, 0.8], life: [2.4, 4], turb: [0.1, 0.2], a: [0.5, 0.85], flick: 0.4 },
    },
  },

  // ステージ10 天空の城：風の筋、光の粒、羽根、床の高さを流れる雲
  sky: {
    field: { box: 44, ahead: [4, 15] },
    species: [
      { layer: 'add', shape: 'glow', n: 260, c: [0xffffff, 0xfff8e1], size: [0.02, 0.04], y: [0.2, 7], v: [0.6, 0.02, 0.1], vj: [0.2, 0.03, 0.1], sway: [0.15, 0.3], tw: 0.4, a: [0.3, 0.6] },
      { layer: 'add', shape: 'streak', n: 70, c: [0xffffff, 0xe3f2fd], size: [0.3, 0.55], y: [0.3, 6], v: [3.5, 0.1, 0.4], vj: [0.8, 0.1, 0.3], sway: [0, 0.1], tw: 0.3, a: [0.2, 0.4] },
      { layer: 'norm', shape: 'flake', n: 30, c: [0xffffff, 0xf5f5f5], size: [0.06, 0.1], y: [0.3, 8], v: [0.8, -0.15, 0.1], vj: [0.3, 0.1, 0.1], sway: [0.5, 0.9], a: [0.85, 1] },
    ],
    emit: {
      circle: { n: 40, shape: 'glow', c: 'glow', hot: 0xffffff, size: [0.04, 0.07], rise: [0.3, 0.8], life: [2.4, 4], turb: [0.1, 0.2], a: [0.35, 0.6], flick: 0.3 },
    },
    wind: [1.2, 0, 0.2],
    mist: { n: 16, y: [0.2, 1.2], w: [7, 12], squash: 0.4, a: [0.1, 0.16], c: [0xffffff, 0xe3f2fd], v: [1.5, 0, 0.2] },
  },

  // ステージ11 機械要塞：水色の塵、松明からときどき散る電気の火花、蒸気
  machine: {
    field: { box: 40, ahead: [4, 14] },
    species: [
      { layer: 'add', shape: 'glow', n: 300, c: [0x80deea, 0x18ffff], size: [0.02, 0.04], y: [0.2, 8], v: [0.03, 0.02, 0], vj: [0.05, 0.03, 0.05], sway: [0.15, 0.3], tw: 0.6, a: [0.25, 0.5] },
    ],
    emit: {
      torch: { n: 14, shape: 'streak', c: 'glow', hot: 0xffffff, size: [0.08, 0.14], rise: [0, 0.2], life: [0.5, 0.9], turb: [0, 0], spread: 2.8, grav: 9, show: 0.3, a: [0.8, 1], flick: 0.3, wind: 0 },
      circle: { n: 50, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.035, 0.065], rise: [0.3, 0.8], life: [2.4, 4], turb: [0.1, 0.2], a: [0.5, 0.85], flick: 0.4 },
    },
    mist: { n: 18, y: [0.3, 1.4], w: [5, 9], squash: 0.5, a: [0.06, 0.1], c: [0xb0bec5, 0xcfd8dc], v: [0.2, 0, 0.05] },
  },

  // ステージ12 冥界：松明から昇る緑の魂火、深紅の火の粉、黒い灰、ゆっくり漂う霊の玉
  hell: {
    field: { box: 40, ahead: [4, 14] },
    species: [
      { layer: 'add', shape: 'glow', n: 160, c: [0xff1744, 0xd50000], size: [0.03, 0.06], y: [0.2, 8], v: [0.05, 0.3, 0], vj: [0.1, 0.12, 0.1], sway: [0.2, 0.5], tw: 0.8, a: [0.5, 0.9] },
      { layer: 'add', shape: 'glow', n: 10, c: [0xe0f2f1, 0xccff90], size: [0.18, 0.3], y: [1.5, 6], v: [0, 0, 0], vj: [0.15, 0.05, 0.15], sway: [1, 2], tw: 0.5, a: [0.2, 0.35] },
      { layer: 'norm', shape: 'flake', n: 160, c: [0x120808, 0x2a1014], size: [0.04, 0.08], y: [0.2, 9], v: [0.1, -0.3, 0.05], vj: [0.1, 0.1, 0.1], sway: [0.3, 0.6], a: [0.75, 0.95] },
    ],
    emit: {
      torch: { n: 12, shape: 'glow', c: 'glow', hot: 0xccff90, size: [0.06, 0.12], rise: [0.5, 1.1], life: [1.5, 3], turb: [0.15, 0.35], a: [0.6, 0.95], flick: 0.6 },
      circle: { n: 60, shape: 'glow', c: 'glow', hot: 'glow+', size: [0.035, 0.065], rise: [0.4, 1.1], life: [2, 3.6], turb: [0.1, 0.25], a: [0.6, 0.95], flick: 0.5 },
    },
    mist: { n: 16, y: [0.3, 1.0], w: [5, 9], squash: 0.45, a: [0.08, 0.12], c: [0x2a0a12, 0x1a060c], v: [0.1, 0, 0.04] },
  },
};
