// 技の演出レシピの上乗せ（W4 KIT の手直し）。data/skillvis.js が SKILL_VIS に混ぜる（three・DOM は読み込まない：データだけ）
//   すでにレシピのある技は、cast・land・landing・tick の後ろに足す（前の演出は消さない）。無い技は新しく作る
//   書き方は data/skillvis.js と同じ。銃の部品：muzzle 銃口の火 / gunsmoke 硝煙 / glint 照準の光 / tracers 弾の雨 / tracer 弾道
//   粒の部品：shock 地面の光の輪 / glow 地面の光 / motes 昇る光の粒 / sparks 火花 / smoke 煙
//
// 系統ごとの方針（どの職業にもまとめて効くのは部品の方。ここは目立つ技の手直し）
//   系統         | 職業                                  | 撃つ・使う瞬間                               | 残るもの
//   拳銃・速射    | 拳銃使い・ガンブレード・賞金稼ぎ・双子  | 銃口の炎の舌と十字の星（連射はその時刻ごと）   | 薬莢・細い硝煙
//   連射         | マシンガンナー・分裂射手               | 少し小さな銃口の火を連射、何発かごとに煙        | 漂う硝煙
//   狙撃         | 狙撃手                                | 照準のきらめき → 大きな銃口の火               | 弾道の光の線と弾道の煙
//   大砲・砲撃    | 砲術士・要塞兵・ロケット兵             | 空気の輪がはじける大きな銃口の火・揺れ          | 足元の土ぼこり・重い硝煙
//   火炎         | 火炎放射兵                            | 炎の色の銃口の火                              | （燃える床は zone の炎）
//   光線         | 光線術士                              | 手元の照準の光・昇る文字の印                   | —
//   癒し         | 僧侶・衛生兵                          | やわらかい光の柱・地面の光                     | 昇る光の粒
//   盾・守り      | 重騎士・結界師                        | 衝撃の輪・膜                                  | 火の粉・膜の網目
//   雷・氷       | 雷術士・氷結術士                      | 手元のはぜ／氷のかけら・冷気                    | 地面の輪
const shake = (amt, at = 0) => ['shake', { amt, at }];
const GUNFIRE = 0xffb74d;

/** 連射の銃口の火（n 発を every 秒ごと） */
const burstFire = (n, every, o = {}) => ['muzzle', { n, every, size: 1.2, smoke: 1, smokeEvery: 3, ...o }];

export const KIT_RECIPES = {
  // ---- 砲術士（大砲） ----
  cannon: { cast: [['muzzle', { size: 2.8, smoke: 3, casing: false }], ['gunsmoke', { n: 5, size: 1.2, life: 1.6, at: 0.06 }], ['shock', { r: 2.4, color: GUNFIRE, dur: 0.4, alpha: 0.5 }], shake(0.45)] },
  mine: { cast: [['shock', { r: 1.6, color: 0xff7043, dur: 0.45 }], ['sparks', { where: 'self', y: 0.3, n: 8, speed: 4, up: 1, fwd: 0 }]] },
  hanabi: { cast: [['muzzle', { size: 3, smoke: 4, casing: false, color: 0xffd180 }], ['gunsmoke', { n: 7, size: 1.4, life: 1.8, at: 0.06 }], ['sparks', { n: 18, speed: 11, up: 1.2, fwd: 0.5, color: 0xffd180 }], ['shock', { r: 2.8, color: 0xffd180 }], shake(0.6)] },
  c_gunner: { cast: [['muzzle', { size: 2.6, smoke: 3, casing: false }], ['gunsmoke', { n: 5, size: 1.2 }]] },
  // ---- 拳銃使い ----
  fanning: { cast: [burstFire(6, 0.1, { size: 1.45, smokeEvery: 2 }), ['gunsmoke', { n: 3, size: 0.9, at: 0.62 }]] },
  roll: { cast: [['smoke', { gray: true, n: 6, size: 0.9, y: 0.2, alpha: 0.3, speed: 2, vy: 0.2 }], ['motes', { tile: 'spark', n: 10, r: 0.8, rise: 1.2, life: 0.6, spread: 0.3, color: 0xffcc80 }]] },
  deadeye: { cast: [['glint', { color: 0xff1744, size: 1.8, dur: 0.6 }], ['glow', { r: 1.4, color: 0xff1744, dur: 0.8, alpha: 0.35 }]] },
  c_gunslinger: { cast: [burstFire(3, 0.06, { size: 1.45, smokeEvery: 3 })] },
  // ---- マシンガンナー ----
  suppress: { cast: [burstFire(24, 0.08, { size: 1.15, smokeEvery: 4 }), ['gunsmoke', { n: 3, size: 1, at: 1 }], ['gunsmoke', { n: 4, size: 1.1, at: 1.95 }]] },
  reloadroll: { cast: [['smoke', { gray: true, n: 6, size: 0.9, y: 0.2, alpha: 0.3, speed: 2, vy: 0.2 }], ['gunsmoke', { n: 3, size: 0.8 }]] },
  gatling: { cast: [burstFire(50, 0.08, { dual: true, size: 1.25, smokeEvery: 5 }), ...[1, 2, 3, 4].map((t) => ['gunsmoke', { n: 3, size: 1.2, at: t }])] },
  // ---- 狙撃手（弾道の光の線は data/skillvis.js の tracer） ----
  headshot: { cast: [['glint', { color: 0xe8f5e9, size: 1.6, dur: 0.35 }], ['muzzle', { size: 2.1, smoke: 2 }], ['gunsmoke', { n: 3, size: 0.9, life: 1.6, at: 0.06 }]] },
  camo: { cast: [['smoke', { n: 7, size: 1.2, y: 0.3, alpha: 0.35, speed: 1.6, vy: 0.3, color: 0x558b2f }]] },
  railgun: { cast: [['glint', { color: 0x76ff03, size: 2.2, dur: 0.5 }], ['muzzle', { n: 3, every: 0.3, size: 2.2, color: 0x76ff03, casing: false, smoke: 0 }], ['gunsmoke', { n: 4, size: 1, at: 0.65 }]] },
  // ---- 双子 ----
  twinshot: { cast: [['muzzle', { size: 1.3, color: 0xf48fb1, casing: false }], ['muzzle', { size: 1.3, color: 0x90caf9, casing: false, side: 0.3, at: 0.04 }]] },
  twinstorm: { cast: [burstFire(20, 0.05, { dual: true, size: 1.05, color: 0xff1744, casing: false, smoke: 0 })] },
  // ---- 火炎放射兵 ----
  napalm: { cast: [['muzzle', { size: 2, color: 0xff5722, casing: false, smoke: 2 }], shake(0.25)] },
  inferno: { cast: [['muzzle', { size: 2.4, color: 0xff3d00, casing: false, smoke: 2 }]] },
  // ---- ロケット兵 ----
  multirocket: { cast: [['muzzle', { size: 2.2, casing: false, smoke: 3 }], ['smoke', { gray: true, where: 'front', dist: -1.4, n: 6, size: 1.3, y: 1.2, alpha: 0.32, speed: 1.4, vy: 0.4 }], ['flash', { where: 'front', dist: -1, y: 1.3, color: 0xffb74d, size: 2.2, dur: 0.18 }]] },
  airstrike: { cast: [['glint', { where: 'target', color: 0xff1744, size: 2.6, dur: 0.6 }], ['shock', { where: 'target', r: 3, color: 0xff1744, dur: 0.6, alpha: 0.45 }]] },
  // ---- 要塞兵 ----
  cannonshot: { cast: [['muzzle', { size: 2.5, smoke: 3, casing: false }], ['gunsmoke', { n: 5, size: 1.3, life: 1.7, at: 0.06 }], ['shock', { r: 2, color: GUNFIRE, dur: 0.35, alpha: 0.4 }]] },
  entrench: { cast: [['smoke', { gray: true, n: 8, size: 1.2, y: 0.25, alpha: 0.3, speed: 2.4, vy: 0.15 }], ['shock', { r: 2.4, color: 0x90a4ae }]] },
  fortbarrage: { cast: [['muzzle', { size: 2.8, smoke: 4, casing: false, y: 1.6 }], ['gunsmoke', { n: 6, size: 1.4, life: 2, at: 0.06 }], shake(0.5)] },
  // ---- 分裂射手 ----
  clusterbolt: { cast: [['muzzle', { size: 1.6, color: 0xff4081, casing: false, smoke: 0 }]] },
  fanburst: { cast: [['muzzle', { size: 1.7, color: 0xff80ab, casing: false, smoke: 0 }]] },
  fractal: { cast: [burstFire(12, 0.1, { size: 1.35, color: 0xf50057, casing: false, smoke: 0 })] },
  // ---- ガンブレード ----
  gunslash: { cast: [['muzzle', { size: 1.5, smoke: 1, reach: 1.25 }]] },
  triggercut: { cast: [['muzzle', { size: 1.9, smoke: 2, reach: 1.25, at: 0.08 }]] },
  fullburst: { cast: [burstFire(12, 0.06, { size: 1.25, smokeEvery: 3 }), ['gunsmoke', { n: 4, size: 1.1, at: 0.75 }]] },
  // ---- 光線術士 ----
  ray: { cast: [['glint', { color: 0xe1f5fe, size: 1.4, dur: 0.3 }]] },
  megaray: { cast: [['glint', { color: 0x40c4ff, size: 2.6, dur: 0.6 }], ['motes', { tile: 'rune', n: 14, r: 1.4, rise: 1.6, life: 0.9, spread: 1.2, color: 0x40c4ff }]] },
  // ---- 賞金稼ぎ ----
  wanted: { cast: [['glint', { where: 'target', color: 0xff7043, size: 3, dur: 0.6 }]] },
  deadoralive: { cast: [burstFire(6, 0.07, { size: 1.25, smokeEvery: 2 })], land: [['tracers', { where: 'self', r: 1.4, n: 4, dur: 0.12 }]] },
  c_bounty: { cast: [['muzzle', { size: 2, smoke: 2 }], ['gunsmoke', { n: 4, size: 1 }]] },
  // ---- 衛生兵（癒し） ----
  firstaid: { cast: [['glow', { r: 3, color: 0x69f0ae, dur: 0.9, alpha: 0.35 }], ['motes', { tile: 'soft', n: 18, r: 3.5, rise: 1.6, life: 1, spread: 0.6, color: 0x69f0ae }]] },
  stimpack: { cast: [['motes', { tile: 'spark', n: 16, r: 2.5, rise: 2.2, life: 0.8, spread: 0.5, color: 0xef9a9a }]] },

  // ---- 前からの職業の目立つ技（部品の上乗せ） ----
  // 僧侶：癒しの光（柱・昇る光・地面の光）
  heal: { cast: [['column', { r: 1.1, h: 4.5, dur: 0.9, opacity: 0.45, color: 0xfff59d }], ['glow', { r: 4, color: 0xfff59d, dur: 1, alpha: 0.3 }], ['motes', { tile: 'soft', n: 22, r: 4.5, rise: 1.8, life: 1.1, spread: 0.7, color: 0xfff59d }]] },
  prayer: { cast: [['motes', { tile: 'rune', n: 24, r: 3, rise: 3, life: 1.3, spread: 1, color: 0xfff59d }]] },
  // 重騎士：挑発の叫び（衝撃の輪と赤い火の粉）
  taunt: { cast: [['shock', { r: 4.5, color: 0xff7043, dur: 0.55 }], ['shock', { r: 3, color: 0xffab91, dur: 0.45, at: 0.12 }], ['glow', { r: 2.2, color: 0xff5722, dur: 1.1, alpha: 0.4 }], ['motes', { tile: 'spark', n: 22, r: 1.5, rise: 2.4, life: 0.9, spread: 0.8, color: 0xff7043 }]] },
  // 結界師：守りの膜
  ward: { cast: [['dome', { r: 2.6, dur: 1.1, color: 0x80d8ff }], ['shock', { r: 3.5, color: 0x80d8ff }]] },
  greatward: { cast: [['dome', { r: 4, dur: 1.4, color: 0x40c4ff }], ['shock', { r: 6, color: 0x40c4ff, dur: 0.6 }]] },
  // 雷術士：手元のはぜと地面の雷の輪
  thunder: { cast: [['castfx', { color: 0xfff176, sigil: false }], ['shock', { where: 'aim', r: 3.2, color: 0xfff176, dur: 0.5 }]] },
  // 氷結術士：凍てつく波（1回ごとに氷のかけら・冷気・地面の輪）
  frostnova: { tick: () => [['shock', { r: 5, color: 0xb3e5fc, dur: 0.5 }], ['motes', { tile: 'shard', n: 16, r: 4, rise: 1.4, life: 0.7, spread: 0.2, color: 0xe1f5fe }], ['smoke', { n: 6, size: 1.6, y: 0.3, alpha: 0.35, speed: 3, vy: 0.2, color: 0xe1f5fe }]] },
  // 弓使い：毒矢（弓のきらめき）
  poisonarrow: { cast: [['glint', { color: 0x76ff03, size: 1.2, dur: 0.3, reach: 0.7 }], ['sparks', { n: 8, speed: 6, color: 0x76ff03 }]] },
  // ナイフ投げ：毒のナイフ（手元の毒のしぶき）
  poisonknife: { cast: [['sparks', { n: 10, speed: 7, up: 0.4, color: 0x9ccc65, at: 0.1 }]] },
};

/**
 * レシピ表に上乗せを混ぜる。すでにある技は cast・land・landing を後ろに足し、tick は前の1回ごとの演出に足す
 * @param table SKILL_VIS（書きかえる）
 */
export function mergeKitRecipes(table) {
  for (const [id, add] of Object.entries(KIT_RECIPES)) {
    const R = table[id];
    if (!R) {
      table[id] = add;
      continue;
    }
    const next = { ...R };
    for (const k of ['cast', 'land', 'landing']) if (add[k]) next[k] = [...(R[k] || []), ...add[k]];
    if (add.tick) {
      const a = R.tick;
      const b = add.tick;
      next.tick = (n, t) => [...(a ? (typeof a === 'function' ? a(n, t) : a) : []), ...(typeof b === 'function' ? b(n, t) : b)];
    }
    table[id] = next;
  }
}
