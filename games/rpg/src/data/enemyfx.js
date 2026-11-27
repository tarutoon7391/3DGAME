// 敵の攻撃の見た目（テーマ）。処理は src/enemyfx.js と src/effects/wave_*.js
// ボスごとにテーマを決め、そのボスの技の色の弾・衝撃波・壁はテーマの形で描く（色は技の color のまま）
// 赤い予兆（地面の警告）は見やすさ優先で全テーマ共通のまま

/** ボス → テーマ */
export const BOSS_THEME = {
  galdra: 'demon', ignis: 'fire', frosga: 'ice', zarvan: 'dark', golgoth: 'iron', sylpha: 'wind', vexis: 'poison',
  kain: 'blood', abel: 'arrow', nezal: 'dark', lilith: 'dark', wyvern: 'fire', behemoth: 'earth', hydra: 'water',
  griffon: 'feather', manticore: 'poison', eldragon: 'arcane', cerberus: 'fire', basilisk: 'poison', firebird: 'fire',
  minotaur: 'earth', harpy: 'feather', ragna: 'fire',
  fenrir: 'ice', celsia: 'ice', volt: 'arcane', jotun: 'ice', nox: 'dark', astral: 'arcane',
  siren: 'water', kingcrab: 'water', leviath: 'water', triton: 'water', gazer: 'dark', kraken: 'water',
  salamander: 'fire', lavaworm: 'fire', ifrit: 'fire', vulcan: 'earth', blaze: 'fire', muspel: 'fire',
  gale: 'feather', vortex: 'arcane', seraph: 'arcane', azure: 'arrow', nimbus: 'ice', sylph: 'wind', pegasus: 'feather', thor: 'arcane', michael: 'fire', gabriel: 'feather', bahamut: 'arcane',
  turret: 'iron', hornet: 'iron', cerbmk: 'fire', rivet: 'iron', driller: 'earth', aegis: 'arcane', gearknight: 'iron', buster: 'iron', juggernaut: 'arcane', omega: 'arcane', mechadragon: 'ice',
  hellhound: 'fire', necro: 'dark', thanatos: 'dark', dullahan: 'dark', bonedragon: 'dark', gehenna: 'blood', souleater: 'dark', hecate: 'arcane', hades: 'demon', persephone: 'poison', nidhogg: 'poison',
  xeno: 'arcane', oculus: 'arcane', orion: 'arcane', luna: 'arcane', sol: 'fire', nova: 'arcane', galactos: 'arcane',
};

/** 雑魚の弾 → テーマ（ENEMIES の shotColor） */
export const ENEMY_THEME = { goblin: 'arrow', wraith: 'dark' };

/**
 * テーマごとの見た目
 *   shot      … 弾の形（src/data/shots_*.js か src/data/enemyshots.js の名前）
 *   shotScale … 弾の大きさの倍率（当たり判定は変わらない）
 *   decor     … 衝撃波・着地の衝撃・壁に並ぶ形のある飾り（src/effects/wave_decor.js の DECOR）。look の sprite があればそちら
 *   crest     … 衝撃波の立ち上がる光の高さの倍率
 *   look      … 衝撃波の材質の組（下の WAVE_LOOK）
 */
export const THEMES = {
  demon: { shot: 'demonorb', shotScale: 1, decor: 'spike', crest: 1, look: 'hellfire' },
  fire: { shot: 'fireball', shotScale: 0.9, decor: 'flame', crest: 1.2, look: 'fire' },
  ice: { shot: 'ice', shotScale: 1, decor: 'icespike', crest: 0.9, look: 'frost' },
  dark: { shot: 'darkorb', shotScale: 1, decor: 'wisp', crest: 1.1, look: 'wisp' },
  iron: { shot: 'ironshard', shotScale: 1, decor: 'shard', crest: 0.8, look: 'light' },
  earth: { shot: 'rock', shotScale: 1, decor: 'rock', crest: 0.7, look: 'dust' },
  wind: { shot: 'windblade', shotScale: 1, decor: 'streak', crest: 1.3, look: 'light' },
  poison: { shot: 'poison', shotScale: 1, decor: 'bubble', crest: 0.8, look: 'murk' },
  water: { shot: 'drop', shotScale: 1, decor: 'splash', crest: 1, look: 'light' },
  feather: { shot: 'feather', shotScale: 1.1, decor: 'feather', crest: 1, look: 'light' },
  arcane: { shot: 'magic', shotScale: 1, decor: 'spark', crest: 1, look: 'arcane' },
  blood: { shot: 'crescent', shotScale: 0.8, decor: 'spike', crest: 1, look: 'hellfire' },
  arrow: { shot: 'arrow', shotScale: 0.9, decor: 'spark', crest: 1, look: 'arcane' },
  default: { shot: 'orb', shotScale: 1, decor: 'spark', crest: 1, look: 'shock' },
};

/**
 * 衝撃波の材質の組（src/effects/wave_ring.js）
 *   ground … 地面の輪：[燃える地面のむら, 放射の筋, 焦げ（下を暗く）, 火の粉の点]
 *   gain   … 明るさ：[芯の線, 帯, 内側の残り火, 前に漏れる光]
 *   hot    … 熱い色（技の色をこの色へ hotK だけ寄せる）／deep … 暗い色（null なら技の色を暗くしたもの）
 *   wall   … 立ち上がる波頭：'flame'（炎）か 'light'（光の筋）。wallH はその高さ（m。テーマの crest を掛ける）
 *   sprite … 画質 high で輪に並べる板：'flame'（炎の舌）・'spark'（飛ぶ火花）・null（形のある飾り decor を使う）
 *   after  … 内側に残る光の幅（m）／embers … high で上がる火の粉の量（1 = 標準）
 */
export const WAVE_LOOK = {
  fire: { ground: [1, 0, 0.55, 1], gain: [0.95, 0.32, 0.5, 0.45], hot: 0xfff0c0, hotK: 0.6, deep: 0x6a1000, wall: 'flame', wallH: 0.95, sprite: 'flame', after: 2.6, embers: 1 },
  hellfire: { ground: [1, 0, 0.6, 0.6], gain: [0.9, 0.5, 0.5, 0.4], hot: 0xffc4b0, hotK: 0.45, deep: 0x2a0008, wall: 'flame', wallH: 0.9, sprite: 'flame', after: 2.2, embers: 0.6 },
  wisp: { ground: [1, 0, 0.5, 0.3], gain: [0.85, 0.5, 0.45, 0.35], hot: 0xf0e0ff, hotK: 0.45, deep: 0x12001c, wall: 'flame', wallH: 1.0, sprite: 'flame', after: 2.0, embers: 0.4 },
  shock: { ground: [0, 1, 0, 0.3], gain: [0.95, 0.45, 0.42, 0.6], hot: 0xffffff, hotK: 0.42, deep: null, wall: 'light', wallH: 0.75, sprite: 'spark', after: 1.7, embers: 0 },
  arcane: { ground: [0, 1, 0, 0.5], gain: [0.95, 0.5, 0.45, 0.55], hot: 0xffffff, hotK: 0.5, deep: null, wall: 'light', wallH: 0.9, sprite: 'spark', after: 1.8, embers: 0 },
  light: { ground: [0, 0.6, 0, 0.2], gain: [0.9, 0.45, 0.35, 0.5], hot: 0xffffff, hotK: 0.45, deep: null, wall: 'light', wallH: 0.9, sprite: null, after: 1.6, embers: 0 },
  frost: { ground: [0.4, 0.5, 0, 0.6], gain: [0.9, 0.45, 0.45, 0.45], hot: 0xf4ffff, hotK: 0.55, deep: null, wall: 'light', wallH: 0.8, sprite: null, after: 2.0, embers: 0 },
  dust: { ground: [0.6, 0.4, 0.45, 0], gain: [0.7, 0.4, 0.3, 0.3], hot: 0xffe6c8, hotK: 0.4, deep: 0x1c1208, wall: 'light', wallH: 0.8, sprite: null, after: 1.8, embers: 0 },
  murk: { ground: [0.7, 0, 0.3, 0.2], gain: [0.85, 0.5, 0.45, 0.4], hot: 0xf6ffd8, hotK: 0.4, deep: 0x0c1400, wall: 'light', wallH: 0.8, sprite: null, after: 2.0, embers: 0 },
};

/** 弾の大きさの基準（今までの敵弾の半径 0.28 に合わせる） */
export const ENEMY_SHOT_SIZE = 0.3;

/** 衝撃波（ノヴァ） */
export const NOVA = {
  crest: 1.1, // 立ち上がる光の高さ（m）。THEMES の crest を掛ける
  afterglow: 1.6, // 輪の内側に残る光の幅（m）。WAVE_LOOK の after が優先
  decorCount: 40, // 形のある飾りの数（輪1つあたり）
  decorSize: 0.75, // 飾りの大きさ（m）
  flames: 64, // 画質 high の炎の舌の数（輪1つあたり）
  flameSize: 1.7, // 炎の舌の高さ（m）
  fade: 0.28, // 消えるとき（remove のあと）に薄れていく秒数。そのあいだも広がり続ける
};

/** 着地・地割れ・火柱の衝撃（見た目だけ。当たり判定は今まで通り） */
export const IMPACT = { time: 0.32, fade: 0.35, over: 1.15 };

/** 壁の飾り（炎の壁・氷壁など） */
export const WALL = { every: 1.1, decorSize: 0.8 };
