// 職業 97〜114（data/jobs_e.js）の見た目のデータ（W4 エフェクト担当）：弾の形・銃口の光る職・技の演出レシピ・C 技の演出・バフ中の画面の縁の色
// 職業そのもの（技・数値・ロール）は data/jobs_e.js（ロジック・凍結）。ここは data/shots_map.js と data/skillvis.js が読む

/** 弾の見た目（data/shots_map.js の JOB_SHOTS に足す） */
export const SHOTS_E = {
  rampart: {},
  turtle: {},
  sohei: {},
  warden: { skill: { 0x90a4ae: 'javelin' } },
  herbalist: { basic: 'petal' },
  shrine: { basic: 'drop' },
  angel: { basic: 'feather' },
  druid: { basic: 'nut', skill: { 0x7cb342: 'petal' } },
  tactician: { basic: 'card' },
  smith: {},
  cheer: { basic: 'star' },
  geomancer: { basic: 'talisman' },
  hexer: { basic: 'hex', skill: { 0xab47bc: 'hexskull' } },
  poisoner: { basic: 'flask' },
  binder: { basic: 'knife', skill: { 0x607d8b: 'knife' } },
  puppeteer: { basic: 'juggle' },
  contrarian: {},
  bounty: { basic: 'bullet', skill: { 0xbcaaa4: 'net' } },
};

/** 銃を構える職（一人称の銃口の光） */
export const GUN_JOBS_E = ['bounty'];

// ---------------- 技の演出（data/skillvis.js と同じ書き方） ----------------
const V = Math.PI / 2;
const vm = (kind, dur, extra) => ['vm', { kind, dur, extra }];
const shake = (amt) => ['shake', { amt }];
const ring = (glyph, color, r = 4, o = {}) => ['ring', { glyph, color, r, n: 10, ...o }];
const flashAt = (where, color, size = 4, o = {}) => ['flash', { where, color, size, ...o }];
const aura = (color, o = {}) => ['orbit', { tex: 'smoke', color, n: 12, r: 1, h: 2.4, rise: 0.6, size: 1.1, opacity: 0.7, dur: 3, ...o }];
const dome = (color, r = 2, dur = 1.2) => ['dome', { color, r, dur }];
const side = (toRight, o = {}) => ['slash', { roll: 0, sweep: toRight ? -1.8 : 1.8, arc: 2.6, ...o }];
const vert = (o = {}) => ['slash', { roll: V, sweep: 1.1, arc: 1.4, y: 1.4, ...o }];

export const SKILLVIS_E = {
  // 城壁騎士
  rampbash: { cast: [vm('bigchop', 0.4), vert({ r: 4, color: 0xbcaaa4, at: 0.1 }), ['slam', { where: 'front', dist: 2.5, r: 3, color: 0xa1887f, at: 0.12 }], shake(0.45)] },
  rampwall: { cast: [vm('plant', 0.6, { hit: 0.3 }), ['shieldwall', { color: 0xbcaaa4, dur: 1.5 }], ring('▦', 0xbcaaa4, 4.5, { n: 12 }), shake(0.4)] },
  rampfort: { cast: [vm('raise', 0.8), ['whiteout', { css: '#8d6e63', max: 0.3 }], dome(0x8d6e63, 2.4, 1.2), ['scatter', { glyph: ['!', '⛨'], css: '#d7ccc8', n: 10 }], shake(0.6)] },
  // 甲羅闘士
  shellguard: { cast: [vm('raise', 0.5), dome(0x66bb6a, 1.8, 1.4), ring('⬢', 0x81c784, 2.5, { n: 8 })] },
  shellspin: { tick: () => [side(true, { r: 4, color: 0x81c784, dur: 0.2 }), ['burst', { color: 0xa5d6a7, n: 10, speed: 7 }], shake(0.15)], noSpin: true },
  shellmirror: { cast: [vm('raise', 0.6), dome(0x43a047, 3, 1), ring('↩', 0x66bb6a, 9, { n: 14 }), ['whiteout', { css: '#66bb6a', max: 0.25 }]] },
  // 僧兵
  naginatadash: { cast: [['streak', { where: 'front', dist: 6, color: 0xffb74d, w: 0.4 }], ['flash', { where: 'front', dist: 6, color: 0xffcc80, size: 4, at: 0.15 }], shake(0.3)] },
  fudo: { cast: [vm('raise', 0.7), aura(0xff9800), ring('卍', 0xffb74d, 2.5, { n: 8 }), ['column', { color: 0xffcc80, r: 1, h: 5, dur: 0.6 }]] },
  kongojin: { cast: [vm('cheer', 1), ring('◇', 0xffa726, 12, { n: 14, dur: 1.4 }), dome(0xffa726, 3, 1.2), shake(0.4)] },
  // 鎖の番人
  chainhook: { cast: [vm('throwdown', 0.4), ['streak', { where: 'front', dist: 10, color: 0x90a4ae, w: 0.2 }]] },
  chainoath: { cast: [vm('raise', 0.6), ['orbit', { glyph: '⛓', color: 0x90a4ae, n: 8, r: 1.4, h: 2, dur: 1.2, spin: 3, size: 0.5 }], dome(0x78909c, 2, 1)] },
  chainprison: { cast: [vm('chainswing', 0.6), ['bind', { color: 0x90a4ae }], shake(0.5)] },
  // 薬草師
  herbtoss: { cast: [vm('throwdown', 0.4), ['lob', { color: 0x9ccc65 }]], zone: { loop: { type: 'rise', tex: 'petal', color: 0x9ccc65, every: 0.12, h: 2, size: 0.4, life: 1.2, spin: 3 } } },
  herbtea: { cast: [vm('raise', 0.6), ring('✚', 0xc5e1a5, 8, { n: 12, rise: 1 }), ['burst', { color: 0xc5e1a5, n: 24, speed: 3, up: 3 }]] },
  panacea: { cast: [vm('cheer', 1), ['whiteout', { css: '#aed581', max: 0.35 }], ['scatter', { glyph: ['✚', '❀'], css: '#9ccc65', n: 16 }], ['column', { color: 0x9ccc65, r: 2, h: 10, dur: 1 }]] },
  // 泉の巫女
  purestream: { cast: [vm('raise', 0.5), ['suck', { color: 0x4fc3f7 }], ring('〜', 0x4fc3f7, 6, { n: 14 })] },
  springheal: { cast: [vm('raise', 0.6), ['column', { color: 0x81d4fa, r: 1.2, h: 6, dur: 0.6 }], ring('✚', 0x81d4fa, 8, { n: 12, rise: 1 })] },
  holyspring: { cast: [vm('plant', 0.6, { hit: 0.3 }), ['flash', { color: 0x29b6f6, size: 5, at: 0.3 }]], zone: { loop: [{ type: 'rise', glyph: '✚', every: 0.25, h: 2.5, size: 0.5, life: 1.2 }, { type: 'swirl', tex: 'smoke', every: 0.12, out: true, lift: 1.5, size: 0.7, opacity: 0.4 }] } },
  // 天使
  halo: { cast: [vm('raise', 0.7), ['ring', { glyph: '◯', color: 0xfff59d, r: 10, n: 14, rise: 1.2 }], ['column', { color: 0xfffde7, r: 1.5, h: 8, dur: 0.7 }]] },
  wingguard: { cast: [vm('cheer', 0.8), ['orbit', { tex: 'petal', color: 0xffffff, n: 14, r: 1.6, h: 2.4, dur: 1.2, spin: 2, size: 0.5 }], dome(0xfffde7, 3, 1)] },
  resurrection: { cast: [vm('cheer', 1.2), ['whiteout', { css: '#ffffff', max: 0.75, dur: 0.6 }], ['column', { color: 0xffffff, r: 3, h: 16, dur: 1.4 }], ['scatter', { glyph: ['✦', '✚'], css: '#fff59d', n: 18 }]] },
  // ドルイド
  thornseed: { cast: [vm('kiblast', 0.35), ['burst', { where: 'front', dist: 1, color: 0x7cb342, n: 14 }]] },
  groveTotem: { cast: [vm('plant', 0.6, { hit: 0.3 }), ['flash', { color: 0x8bc34a, size: 4, at: 0.3 }]], zone: { loop: { type: 'rise', tex: 'petal', color: 0x8bc34a, every: 0.2, h: 2.5, size: 0.45, life: 1.4, spin: 2 } } },
  wildgrowth: { cast: [vm('plant', 0.7, { hit: 0.35 }), ['slam', { r: 7, color: 0x558b2f, at: 0.35 }], shake(0.5)], zone: { loop: [{ type: 'rise', tex: 'petal', color: 0x7cb342, every: 0.06, h: 3, size: 0.45, life: 1.3, spin: 4 }, { type: 'rise', glyph: '✿', color: 0xc5e1a5, every: 0.2, h: 0.6, size: 0.6, life: 1.4 }] } },
  // 軍師
  formation: { cast: [vm('raise', 0.7), ring('⚑', 0x7986cb, 10, { n: 12 }), ['scatter', { glyph: ['⚑', '↗'], css: '#9fa8da', n: 10 }]] },
  stratagem: { cast: [vm('raise', 0.6), ['ring', { glyph: '✎', color: 0x5c6bc0, r: 10, n: 12, rise: 1.2 }]] },
  allout: { cast: [vm('cheer', 1), ['whiteout', { css: '#3949ab', max: 0.35 }], ['ring', { glyph: '⚔', color: 0x3949ab, r: 12, n: 14, dur: 1.4 }], ['scatter', { glyph: ['!', '⚔'], css: '#7986cb', n: 14 }], shake(0.6)] },
  // 鍛冶師
  sharpen: { cast: [vm('bigchop', 0.4), ['burst', { color: 0xffab40, n: 30, speed: 8, up: 3 }], ring('⚒', 0xff8a65, 8, { n: 12 })] },
  anvilstrike: { tick: () => [vm('bigchop', 0.3), ['slam', { r: 4, color: 0xff7043, at: 0.08 }], ['burst', { color: 0xffd180, n: 18, speed: 9, up: 4, at: 0.08 }], shake(0.4)], noSpin: true },
  reforge: { cast: [vm('cheer', 1), ['whiteout', { css: '#ff5722', max: 0.3 }], ['ring', { glyph: '⛨', color: 0xff7043, r: 12, n: 14 }], ['burst', { color: 0xffab40, n: 40, speed: 6, up: 4 }]] },
  // 応援団
  fightsong: { cast: [vm('cheer', 0.9), ['song', { r: 10, mood: 'hype' }], ring('!', 0xffca28, 10, { n: 12 })] },
  megaphone: { cast: [vm('cheer', 0.9), ['ring', { glyph: '📣', color: 0xffb300, r: 12, n: 10, rise: 1 }], shake(0.3)] },
  bigcheer: { cast: [vm('cheer', 1.2), ['confetti', { n: 80 }], ['whiteout', { css: '#ffca28', max: 0.3 }], ['scatter', { glyph: ['♪', '!', '★'], css: '#ffca28', n: 18 }]] },
  // 風水師
  leyline: { cast: [vm('plant', 0.6, { hit: 0.3 }), ['flash', { color: 0x26a69a, size: 4, at: 0.3 }]], zone: { loop: { type: 'rise', glyph: '☯', every: 0.3, h: 2.5, size: 0.5, life: 1.3 } } },
  compass: { cast: [vm('raise', 0.4)], land: [['column', { color: 0x4db6ac, r: 2, h: 8, dur: 0.6 }], shake(0.4)] },
  dragonvein: { cast: [vm('cheer', 1), ['whiteout', { css: '#00897b', max: 0.3 }], ['orbit', { glyph: '龍', color: 0x26a69a, n: 8, r: 2, h: 3, dur: 1.4, spin: 2, size: 0.6 }], ring('☯', 0x00897b, 12, { n: 12 })] },
  // 呪術師
  curseweak: { cast: [vm('raise', 0.5), ['skulls', { color: 0x8e24aa }]] },
  hexbolt: { cast: [vm('kiblast', 0.35), ['flash', { where: 'front', dist: 1, color: 0xab47bc, size: 3 }]] },
  grandcurse: { cast: [vm('raise', 0.9), ['whiteout', { css: '#4a148c', max: 0.45 }], ['skulls', { color: 0x6a1b9a }], ['scatter', { glyph: ['☠', '呪'], css: '#ce93d8', n: 14 }], shake(0.5)] },
  // 毒使い
  poisoncloud: { cast: [vm('kiblast', 0.4), ['fire', { color: 0x76ff03 }]] },
  toxicpool: { cast: [vm('throwdown', 0.4), ['lob', { color: 0x64dd17 }]], zone: { loop: { type: 'rise', tex: 'smoke', color: 0x76ff03, every: 0.1, h: 1.5, size: 0.8, life: 1.2 } } },
  plague: { cast: [vm('raise', 0.7), ['drain', { color: 0x33691e }], ['scatter', { glyph: ['☣'], css: '#76ff03', n: 12 }]] },
  // 影縫い
  shadowpin: { cast: [vm('throwdown', 0.35), ['streak', { where: 'front', dist: 8, color: 0x607d8b, w: 0.15 }]] },
  kagemuguri: { cast: [['flash', { color: 0x37474f, size: 4 }], ['burst', { color: 0x455a64, n: 20 }]] },
  shadowprison: { cast: [vm('raise', 0.7), ['bind', { color: 0x263238 }], ['whiteout', { css: '#263238', max: 0.4 }], shake(0.4)] },
  // 人形使い
  puppet: { cast: [vm('plant', 0.5, { hit: 0.25 }), ['flash', { color: 0xf06292, size: 3, at: 0.25 }], ['confetti', { n: 20 }]] },
  stringcut: { cast: [vm('drawcut', 0.45), side(true, { r: 5, arc: 1.6, color: 0xf8bbd0, at: 0.06 }), side(false, { r: 5, arc: 1.6, color: 0xf8bbd0, at: 0.14 })] },
  bigpuppet: { cast: [vm('cheer', 1), ['column', { color: 0xec407a, r: 1.6, h: 8, dur: 0.8 }], ['confetti', { n: 50 }], shake(0.5)] },
  // 天邪鬼
  sakasa: { cast: [vm('sheathe', 0.6), ring('↺', 0xe53935, 2.5, { n: 8 })] },
  uragaeri: { cast: [['flash', { color: 0xc62828, size: 4 }], vert({ r: 4, color: 0xe53935, at: 0.1 })] },
  amanojaku: { cast: [vm('raise', 0.7), dome(0xd50000, 3, 1), ring('↩', 0xe53935, 10, { n: 14 }), ['whiteout', { css: '#d50000', max: 0.3 }]] },
  // 賞金稼ぎ
  wanted: { cast: [vm('raise', 0.4), ['scatter', { glyph: ['$', 'WANTED'], css: '#ffab40', n: 8 }]] },
  lasso: { cast: [vm('chainswing', 0.45), ['net', { color: 0xbcaaa4 }]] },
  deadoralive: { cast: [vm('raise', 0.5)], land: [['explode', { color: 0xffab40, r: 2.5 }], shake(0.4)] },
};

/** C キーの演出（キーは職業 id。data/skillvis_c.js の書き方） */
export const SKILLVIS_C_E = {
  rampart: [vm('raise', 0.4), ['shieldwall', { color: 0xbcaaa4, dur: 1 }], ring('⛨', 0xbcaaa4, 5)],
  turtle: [['streak', { where: 'front', dist: 8, color: 0x66bb6a, w: 0.6 }], ['burst', { color: 0x81c784, n: 24 }]],
  sohei: [vm('raise', 0.5), ring('✚', 0xffb74d, 6, { rise: 1 })],
  warden: [vm('chainswing', 0.4), ['bind', { color: 0x78909c }]],
  herbalist: [vm('raise', 0.4), aura(0x9ccc65, { dur: 2 })],
  shrine: [flashAt('self', 0x4fc3f7, 5), flashAt('front', 0x4fc3f7, 5, { dist: 6, at: 0.05 }), ['burst', { color: 0x81d4fa, n: 30 }]],
  angel: [['orbit', { tex: 'petal', color: 0xffffff, n: 10, r: 1.2, h: 2, dur: 0.8, spin: 3, size: 0.45 }]],
  druid: [vm('raise', 0.5), dome(0x689f38, 2.5, 1.2), ring('❧', 0x8bc34a, 7)],
  tactician: [vm('raise', 0.4), ['scatter', { glyph: ['?', '✎'], css: '#9fa8da', n: 10 }]],
  smith: [vm('bigchop', 0.35), ['burst', { color: 0xff7043, n: 30, speed: 8 }], aura(0xff7043, { dur: 2 })],
  cheer: [vm('cheer', 0.6), ['song', { r: 8, mood: 'hype' }]],
  geomancer: [vm('plant', 0.5, { hit: 0.25 }), ring('☯', 0x26a69a, 3)],
  hexer: [vm('throwdown', 0.4), ['skulls', { color: 0x8e24aa }]],
  poisoner: [['orbit', { tex: 'smoke', color: 0x76ff03, n: 14, r: 1.2, h: 2, rise: 0.4, size: 1.3, opacity: 0.6, dur: 1 }], flashAt('front', 0x76ff03, 4, { dist: 6, at: 0.05 })],
  binder: [flashAt('self', 0x37474f, 4), ['burst', { color: 0x455a64, n: 24 }]],
  puppeteer: [vm('plant', 0.4, { hit: 0.2 }), ['confetti', { n: 16 }]],
  contrarian: [vm('raise', 0.4), aura(0xe53935, { dur: 2.5 })],
  bounty: [['flash', { where: 'front', dist: 1, color: 0xffab40, size: 3 }], ['streak', { where: 'front', dist: 6, color: 0xffab40, w: 0.2 }]],
};

/** C キーのバフ中の画面の縁の色 */
export const C_FRAMES_E = {
  smellingsalt: '156,204,101', bark: '104,159,56', quench: '255,112,67', wave: '255,202,40', pdoll: '240,98,146', hirakinaori: '229,57,53',
};
