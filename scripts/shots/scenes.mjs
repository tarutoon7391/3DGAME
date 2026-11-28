// 撮影する場面（カメラ位置・場面は固定。以後のラウンドもこの定義のまま撮る）
// area：ステージ（data/areas.js のキー）／step：何番目のボスの部屋から始めるか
// player：立ち位置（x, z, yaw）／cam：カメラ（yaw = 見る向き、pitch・dist = 三人称の見下ろし角と距離、look = 一人称の上下）
// actions：撮る前の台本（at ミリ秒にプレイヤーを動かす・キーを押す）／shotAt：撮影する時刻（ミリ秒）
// seed：見た目の乱数（Math.random）の種／gameSeed：ゲーム用の乱数（util.js の grand。ボスの技選び・敵の動き）の種。省略時は seed から決める
// 時計は止めてあり 1/60 秒ずつ進めるので、同じコードなら毎回同じ絵になる。見た目の乱数とゲームの乱数は別の列なので、
// 見た目の担当が乱数の使い方を変えても、ボスや敵の動き（＝撮る場面）は変わらない
const PI = Math.PI;

export const SCENES = [
  {
    id: '01_forest',
    title: '1-1 迷いの森（屋外・昼・生け垣の迷路）三人称・迷路の標準の見下ろし角',
    area: 'forest', job: 'swordsman', view: 'tps', seed: 101,
    cam: { yaw: PI }, // 見下ろし角と距離はゲームの標準（迷路は camPitch 0.75・距離 8）
    actions: [],
    shotAt: 6000,
  },
  {
    id: '02_castle',
    title: 'ステージ2 冥王の城（屋内・暗い）ボス部屋の手前 三人称',
    area: 'castle', step: 0, job: 'knight', view: 'tps', seed: 202,
    player: { x: 0, z: 30, yaw: PI }, cam: { yaw: PI, pitch: 0.26, dist: 7 },
    actions: [],
    shotAt: 6000,
  },
  {
    id: '03_wilds',
    title: 'ステージ4 竜の高原（屋外・昼）ボスを正面に 三人称',
    area: 'wilds', step: 0, job: 'lancer', view: 'tps', seed: 303,
    player: { x: 0, z: 30, yaw: PI }, cam: { yaw: PI, pitch: 0.22, dist: 8 },
    actions: [],
    shotAt: 6000,
  },
  {
    id: '04_dusk',
    title: 'ステージ5 黄昏の古戦場（屋外・夕方）ボス戦・技エフェクト 三人称',
    area: 'dusk', step: 0, job: 'mage', view: 'tps', seed: 404,
    gameSeed: 23, // ゲーム用の乱数の種：ボスが炎の輪の技（予兆の円つき）を出す瞬間を撮るため（ほかの種だとボスがカメラに突っ込んで画面がふさがる）
    player: { x: 0, z: 30, yaw: PI }, cam: { yaw: PI, pitch: 0.55, dist: 10 }, // 高めから：手前の壁越しに自分とボスを両方入れる
    actions: [
      { at: 100, player: { x: 0, z: 22, yaw: PI } }, // 部屋に入る → ボスが起きる（名前の帯は 2.5 秒で消える）
      { at: 2900, key: 'KeyQ' },
    ],
    shotAt: 3500,
  },
  {
    id: '05_lava',
    title: 'ステージ8 灼熱の火山（溶岩）ボス部屋の手前 一人称',
    area: 'lava', step: 0, job: 'swordsman', view: 'fps', seed: 505,
    player: { x: 0, z: 28, yaw: PI }, cam: { yaw: PI, look: -0.04 },
    actions: [],
    shotAt: 6000,
  },
];

// 技と弾の見た目の確認用（評価には使わない。--set fx）：系統の違う職業が、竜の高原のボス部屋の手前で
// 通常攻撃（クリック押しっぱなし）と Q の技を出した瞬間を、斜め後ろの高めから撮る（ボスへ飛ぶ弾が見える）。z=26.5 は部屋の中でボスが起きる線（25）の手前
const FX_JOBS = [
  ['gunner', '一撃の重い射撃（拳銃）'], ['gunslinger', '速射'], ['machinegunner', '超連射'], ['sniper', '狙撃'],
  ['archer', '弓'], ['knifer', '投げナイフ'], ['ninja', '忍者'], ['storm', '雷'], ['cryo', '氷'],
  ['priest', '回復'], ['bard', 'バフ'], ['knight', '盾役'], ['barrier', 'バリア'], ['shaman', 'トーテム'],
];
export const FX_SCENES = FX_JOBS.flatMap(([job, label], i) => [
  {
    id: `f${String(i + 1).padStart(2, '0')}a_${job}_basic`, title: `${label}（${job}）の通常攻撃`,
    area: 'wilds', step: 0, job, view: 'tps', seed: 600 + i,
    player: { x: 0, z: 26.5, yaw: PI }, cam: { yaw: PI - 0.45, pitch: 0.5, dist: 10 },
    actions: [{ at: 300, mouse: 'down' }, { at: 1200, mouse: 'up' }],
    shotAt: 1000,
  },
  {
    id: `f${String(i + 1).padStart(2, '0')}b_${job}_q`, title: `${label}（${job}）の Q の技`,
    area: 'wilds', step: 0, job, view: 'tps', seed: 650 + i,
    player: { x: 0, z: 26.5, yaw: PI }, cam: { yaw: PI - 0.45, pitch: 0.5, dist: 10 },
    actions: [{ at: 300, key: 'KeyQ' }],
    shotAt: 800,
  },
]);

// 分割・統合の確認用（評価には使わない）：全エリアの入口＋一人称2つ＋タイトル・準備画面
// 「見た目を変えないはずの変更」の前後でこれを撮って compare.mjs で画素一致を確かめる
const AREAS_ALL = ['forest', 'canyon', 'dungeon', 'castle', 'abyss', 'wilds', 'dusk', 'frost', 'sea', 'lava', 'space', 'sky', 'machine', 'hell'];
export const VERIFY_SCENES = [
  ...AREAS_ALL.map((area, i) => ({
    id: `v${String(i + 1).padStart(2, '0')}_${area}`,
    title: `${area} の入口（三人称・標準カメラ）`,
    area, step: 0, job: 'swordsman', view: 'tps', seed: 900 + i,
    cam: { yaw: PI },
    actions: [],
    shotAt: 3000,
  })),
  { id: 'v15_forest_fps', title: '迷いの森 一人称（手と武器）', area: 'forest', job: 'samurai', view: 'fps', seed: 915, cam: { yaw: PI, look: -0.1 }, actions: [], shotAt: 2000 },
  { id: 'v16_castle_fps', title: '冥王の城 一人称（ランタン・松明）', area: 'castle', job: 'gunner', view: 'fps', seed: 916, player: { x: 0, z: 36, yaw: PI }, cam: { yaw: PI, look: 0 }, actions: [], shotAt: 2000 },
  { id: 'v17_title', title: 'タイトル画面', ui: 'title', seed: 917, actions: [], shotAt: 1500 },
  { id: 'v18_lobby', title: '準備画面（職業選択）', ui: 'lobby', seed: 918, actions: [], shotAt: 1500 },
  // 全エリアを高い所から見下ろす：囲いの外の飾り（木・岩・溶岩・結晶・雲・島）や床・松明まで入れて、分割・統合で変わっていないか見る
  ...AREAS_ALL.map((area, i) => ({
    id: `o${String(i + 1).padStart(2, '0')}_${area}`,
    title: `${area} を高い所から（飾り・床の確認）`,
    area, step: 0, job: 'swordsman', view: 'tps', seed: 950 + i,
    cam: { yaw: PI, pitch: 1.0, dist: 40 },
    actions: [],
    shotAt: 3000,
  })),
];
