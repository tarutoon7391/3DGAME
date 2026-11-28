// 弾の「系統」と、系統ごとの演出の指定（全職業の通常弾・弾を撃つ技に一度に効く）
//   形の名前（data/shots_a.js・shots_b.js）と弾の色から「演出の型（profile）」を決める。職業ごとには書かない
//   系統：銃（gun）・弓（bow）・魔法（属性ごと）・投げ物（thrown）・爆発物（bomb）・遊び心（fun）
//   知らない形は色の属性で決める（data/shots_map.js の orb・lance・blast も同じ）
import * as THREE from 'three';
import { themeOfColor } from './skill_style.js';
import { JOB_SHOTS } from '../data/shots_map.js';

/**
 * 演出の型。数値は弾の大きさに関係なく m・秒
 *   fam   系統（hit の既定と、撃った瞬間の出し方）
 *   tr    光の筋 [長さ, 太さ（半径）, 芯の太さ（割合。0 で芯なし）, 明るさ, 濃さ]（low でも出す）
 *   tail  色の尾（魔法）[長さ, 太さ, 濃さ]（low でも出す）
 *   halo  まわりのやわらかい光 [半径, 濃さ]（low でも出す）
 *   fire  撃った瞬間：'gun' 銃口の火・'energy' 光の銃口・'cast' 魔法の光・'bow' 弦の風・'throw' なし・'blast' 後ろへ噴く煙・'puff' 空気の音
 *   fs    撃った瞬間の大きさ
 *   shell 薬莢の大きさ（0 で出さない。high だけ）
 *   smoke 残る煙の筋 [何 m ごと, 寿命, 太さ, 濃さ]（high だけ）
 *   trail 飛んでいる間の粒の出し方（effects/shot_styles.js の名前。high だけ）
 *   ghost 残像の数（投げ物。high だけ）
 *   glint きらめきの数（1秒あたり。high だけ）
 *   arcs  まわりを走る稲妻の数
 *   flake 飛んでいる間に舞い落ちる物（'petal' 花びら・'feather' 羽根）と1秒あたりの数（high だけ）
 *   hit   当たったときの出し方（effects/shot_impact.js）
 *   end   届かずに消えたとき（'fade' 尾が消えるだけ・'fizz' 小さく弾ける）
 *   gl・fl・hg  記号の目印（音符・十字・雪の結晶・ハート・羽根…）。書き方は effects/shot_marks.js
 *         gl 飛んでいる間に残す記号／fl 弾の芯に重ねる記号／hg 当たったときに散る記号（low は数を減らす）
 */
export const PROFILES = {
  // ---- 銃 ----
  // 曳光は fx の撮影の距離（約14m）でも線として読める太さに（2026-11-28 調整：拳銃が「小さな球」に見えない）
  gun: { fam: 'gun', tr: [3.0, 0.18, 0.3, 2.4, 1], fire: 'gun', fs: 1.3, shell: 1, hit: 'metal', end: 'fade' },
  heavy: { fam: 'gun', tr: [4.6, 0.26, 0.3, 2.5, 1], fire: 'gun', fs: 2.2, shell: 1.9, smoke: [1.3, 1.1, 0.16, 0.36], hit: 'heavy', end: 'fade' },
  sniper: { fam: 'gun', tr: [9.5, 0.16, 0.3, 2.6, 1], fire: 'gun', fs: 1.7, shell: 1.5, smoke: [1.8, 1.5, 0.1, 0.34], hit: 'pierce', end: 'fade' },
  pellet: { fam: 'gun', tr: [2.0, 0.18, 0.3, 2.1, 1], fire: 'gun', fs: 1.4, shell: 1.3, hit: 'metal', end: 'fade' },
  laser: { fam: 'gun', tr: [5.5, 0.17, 0.4, 2.2, 1], fire: 'energy', fs: 1.1, hit: 'energy', end: 'fade' },
  dart: { fam: 'gun', tr: [2.0, 0.08, 0.3, 1.3, 0.7], fire: 'puff', fs: 0.8, hit: 'pierce', end: 'fade' },
  flamer: { fam: 'magic', fire: 'none', hit: 'fire', end: 'none' },
  // ---- 爆発物（爆発そのものは skillFx.explosion） ----
  cannon: { fam: 'bomb', tr: [2.4, 0.22, 0.2, 1.0, 0.55], fire: 'gun', fs: 2.4, smoke: [0.9, 1.3, 0.28, 0.42], trail: 'smoke', hit: 'none', end: 'none' },
  rocket: { fam: 'bomb', tr: [2.6, 0.16, 0.3, 1.8, 0.9], fire: 'blast', fs: 1.4, smoke: [0.8, 1.1, 0.22, 0.38], trail: 'smoke', hit: 'none', end: 'none' },
  bomb: { fam: 'bomb', tr: [1.4, 0.14, 0, 0.8, 0.4], fire: 'throw', trail: 'fuse', hit: 'none', end: 'none' },
  // 吸着爆弾（爆発しない通常弾もある）：べたっとはねる
  goo: { fam: 'bomb', tr: [1.4, 0.14, 0, 0.8, 0.4], fire: 'throw', trail: 'drip', hit: 'splash', end: 'none', gl: ['drop', 5, 0.36, 'drip'], hg: ['drop', 6, 0.38, 'splash'] },
  flask: { fam: 'bomb', tr: [1.6, 0.14, 0.2, 1.2, 0.5], fire: 'throw', ghost: 2, trail: 'drip', hit: 'splash', end: 'none' },
  // ---- 弓 ----
  arrow: { fam: 'bow', tr: [3.4, 0.1, 0.32, 1.5, 0.85], fire: 'bow', fs: 1, hit: 'splinter', end: 'fade' },
  javelin: { fam: 'bow', tr: [4.2, 0.14, 0.32, 1.5, 0.85], fire: 'bow', fs: 1.4, hit: 'splinterHeavy', end: 'fade' },
  // ---- 投げ物 ----
  blade: { fam: 'thrown', tr: [2.4, 0.12, 0.3, 1.5, 0.8], fire: 'throw', ghost: 3, glint: 8, hit: 'metal', end: 'fade', fl: ['whirl', 0.85, -16, 0.55, 1.4, 'pale'] },
  heavyThrown: { fam: 'thrown', tr: [2.6, 0.18, 0.26, 1.5, 0.8], fire: 'throw', ghost: 3, glint: 6, hit: 'clang', end: 'fade', fl: ['whirl', 1.05, -14, 0.7, 1.4, 'pale'] },
  card: { fam: 'thrown', tr: [2.0, 0.12, 0.25, 1.3, 0.7], fire: 'throw', ghost: 3, glint: 6, hit: 'card', end: 'fizz', gl: ['diamond', 8, 0.46, 'float'], hg: ['diamond', 6, 0.46, 'burst'] },
  dice: { fam: 'thrown', tr: [1.8, 0.14, 0.25, 1.2, 0.65], fire: 'throw', ghost: 3, glint: 6, hit: 'lucky', end: 'fizz', gl: ['star', 9, 0.46, 'still', 'gold'], hg: ['star', 7, 0.48, 'burst', 'gold'] },
  // お手玉（人形使いの通常弾・道化師のジャグリング爆弾。爆発する弾は爆発の演出も出る）
  toy: { fam: 'fun', tail: [1.8, 0.22, 0.6, 0, 1.5, 0.2], fire: 'throw', ghost: 2, trail: 'sparkle', hit: 'pop', end: 'fizz', gl: ['star', 7, 0.44, 'still'], hg: ['star', 6, 0.48, 'burst'] },
  // ---- 魔法（属性ごと）。tail：[長さ, 太さ, 濃さ, 種類（0 光／1 暗い煙＋内側の光）, 明るさ, 芯] ----
  fire: { fam: 'magic', fire: 'cast', fs: 1, hit: 'fire', end: 'fizz' },
  ice: { fam: 'magic', tail: [3.0, 0.3, 0.75, 0, 1.7, 0.25], trail: 'frost', glint: 14, fire: 'cast', fs: 1, hit: 'shatter', end: 'fizz',
    fl: ['snow', 1.0, 1.2, 0.75, 1.5, 'pale'], gl: ['snow', 6, 0.42, 'fall', 'pale'], hg: ['snow', 7, 0.46, 'burst'] },
  bolt: { fam: 'magic', tail: [2.4, 0.24, 0.8, 0, 2.0, 0.3], arcs: 3, trail: 'spark', fire: 'zap', fs: 1.2, hit: 'zap', end: 'fizz' },
  holy: { fam: 'magic', halo: [1.0, 0.6], tail: [2.6, 0.3, 0.7, 0, 1.6, 0.25], trail: 'holy', fire: 'cast', fs: 1.1, hit: 'holy', end: 'fizz',
    fl: ['sparkle', 1.5, 0.8, 0.9, 1.6, 'pale'], gl: ['cross', 6, 0.46, 'rise'], hg: ['cross', 6, 0.5, 'rise'] },
  poison: { fam: 'magic', tail: [2.8, 0.3, 0.75, 0, 1.6, 0.22], trail: 'poison', fire: 'cast', fs: 1, hit: 'splash', end: 'fizz',
    gl: ['bubble', 6, 0.32, 'float'], hg: ['drop', 7, 0.38, 'splash'] },
  dark: { fam: 'magic', tail: [3.0, 0.4, 0.6, 1, 1.6, 0.2], trail: 'dark', fire: 'cast', fs: 1, hit: 'implode', end: 'fizz' },
  arcane: { fam: 'magic', tail: [2.8, 0.28, 0.72, 0, 1.7, 0.25], trail: 'magic', glint: 8, fire: 'cast', fs: 1, hit: 'arcane', end: 'fizz',
    gl: ['sparkle', 7, 0.42, 'still', 'pale'], hg: ['sparkle', 6, 0.46, 'burst', 'pale'] },
  // ---- 遊び心 ----
  music: { fam: 'fun', tail: [2.4, 0.24, 0.65, 0, 1.6, 0.2], trail: 'music', fire: 'cast', fs: 1, hit: 'music', end: 'fizz',
    gl: ['note', 5, 0.62, 'float'], hg: ['note', 6, 0.6, 'burst'] },
  heart: { fam: 'fun', halo: [0.8, 0.5], tail: [2.2, 0.24, 0.65, 0, 1.6, 0.2], trail: 'sparkle', fire: 'cast', fs: 1, hit: 'heart', end: 'fizz',
    gl: ['heart', 6, 0.5, 'float'], hg: ['heart', 7, 0.52, 'burst'] },
  petal: { fam: 'fun', tail: [2.0, 0.22, 0.6, 0, 1.5, 0.2], flake: ['petal', 10], trail: 'sparkle', fire: 'cast', fs: 0.9, hit: 'petal', end: 'fizz',
    gl: ['flower', 4, 0.5, 'fall'], hg: ['flower', 6, 0.5, 'burst'] },
  bubble: { fam: 'fun', tail: [1.6, 0.26, 0.45, 0, 1.3, 0.15], trail: 'bubble', fire: 'cast', fs: 0.9, hit: 'pop', end: 'fizz',
    gl: ['bubble', 7, 0.46, 'float', 'pale'], hg: ['bubble', 8, 0.46, 'burst'] },
  water: { fam: 'fun', tail: [2.2, 0.22, 0.7, 0, 1.6, 0.22], trail: 'drip', fire: 'cast', fs: 0.9, hit: 'splash', end: 'fizz',
    gl: ['drop', 7, 0.36, 'drip'], hg: ['drop', 8, 0.38, 'splash'] },
  feather: { fam: 'fun', tail: [2.0, 0.2, 0.6, 0, 1.5, 0.2], flake: ['feather', 8], trail: 'sparkle', fire: 'cast', fs: 0.9, hit: 'feather', end: 'fizz',
    gl: ['feather', 4, 0.62, 'fall', 'pale'], hg: ['feather', 6, 0.6, 'fall', 'pale'] },
  food: { fam: 'fun', tr: [1.6, 0.14, 0, 0.9, 0.45], trail: 'steam', fire: 'throw', ghost: 2, hit: 'food', end: 'fizz' },
  spirit: { fam: 'magic', halo: [0.85, 0.45], tail: [2.6, 0.3, 0.65, 0, 1.5, 0.2], trail: 'spirit', fire: 'cast', fs: 1, hit: 'spirit', end: 'fizz',
    gl: ['sparkle', 4, 0.3, 'still', 'pale'] },
  paper: { fam: 'magic', tail: [2.2, 0.22, 0.7, 0, 1.6, 0.22], trail: 'paper', glint: 6, fire: 'cast', fs: 1, hit: 'paper', end: 'fizz',
    gl: ['rune2', 8, 0.52, 'still'], hg: ['rune2', 5, 0.52, 'burst'] },
};

/** 形の名前 → 型（文字列）。'el' は色の属性で魔法の型を決める（炎の色は arcane＝暖色の光の玉にする） */
const LOOK = {
  // 銃
  bullet: 'gun', shell: 'heavy', slug: 'heavy', tracer: 'sniper', pellets: 'pellet', beam: 'laser', syringe: 'dart',
  flame: 'flamer',
  // 爆発物
  cannonball: 'cannon', rocket: 'rocket', bomb: 'bomb', sticky: 'goo', juggle: 'toy',
  flask: 'flask', corrode: 'flask', redflask: 'flask', bigflask: 'flask',
  // 弓
  arrow: 'arrow', bolt: 'arrow', dart: 'arrow', javelin: 'javelin',
  // 投げ物
  knife: 'blade', shuriken: 'blade', scythe: 'blade', shield: 'heavyThrown', boomerang: 'heavyThrown', nut: 'heavyThrown', net: 'heavyThrown',
  card: 'card', dice: 'dice',
  // 魔法
  fireball: 'fire', ice: 'ice', shard: 'ice', lightning: 'bolt', light: 'holy', cross: 'holy',
  skull: 'dark', hexskull: 'dark', portal: 'dark', blackhole: 'dark', vortex: 'dark',
  ghost: 'spirit', wisp: 'spirit', talisman: 'paper',
  magic: 'arcane', star: 'arcane', rune: 'arcane', clock: 'arcane', prism: 'arcane', elemental: 'arcane', swirl: 'arcane',
  crescent: 'arcane', mask: 'arcane', eye: 'el', hex: 'el', orb: 'el', lance: 'el', blast: 'fire',
  // 遊び心
  note: 'music', note2: 'music', soundring: 'music', heart: 'heart', petal: 'petal', bubble: 'bubble', raindrop: 'water', drop: 'water',
  feather: 'feather', bird: 'feather', onigiri: 'food',
};

/** 形ごとの上書き（同じ型でも形に合わせて記号を変える）。null はその記号を出さない */
const LOOK_X = {
  star: { gl: ['star', 10, 0.48, 'still'], hg: ['star', 7, 0.48, 'burst'] },
  rune: { fl: ['rune', 1.4, 1.6, 0.65, 1.4], hg: ['rune', 1, 2.4, 'ring'] },
  shard: { fl: null, gl: ['sparkle', 9, 0.42, 'still', 'white'], hg: ['sparkle', 7, 0.46, 'burst', 'white'] },
  prism: { gl: ['sparkle', 8, 0.42, 'still', 'white'] },
  eye: { fl: null, gl: ['sparkle', 6, 0.42, 'still', 'pale'], hg: ['sparkle', 6, 0.46, 'burst', 'pale'] },
};
/** 緑の植物（薬草師の葉・ドルイドの木の実）は葉っぱ */
const LEAF = { gl: ['leaf', 4, 0.5, 'fall'], hg: ['leaf', 6, 0.5, 'burst'] };

/** 色の属性 → 魔法の型 */
const EL = { fire: 'arcane', ice: 'ice', holy: 'holy', poison: 'poison', arcane: 'arcane', dust: 'arcane' };
/** 魔法以外の形でも、毒の色なら毒の尾を足す（毒矢・毒ナイフ・腐食の瓶） */
const POISON_OK = { arrow: 1, javelin: 1, blade: 1, flask: 1 };

const cache = new Map(); // 形 → (色 → 結果)。文字列のキーを毎回作らない
/** (形, 色) → { name, p（PROFILES の中身）, el（色の属性）, poison（毒の色か） } */
export function shotProfile(look, color) {
  let byCol = cache.get(look);
  if (!byCol) {
    byCol = new Map();
    cache.set(look, byCol);
  }
  let r = byCol.get(color);
  if (r) return r;
  const el = themeOfColor(color);
  let name = LOOK[look] || 'el';
  if (name === 'el') {
    // 紫の呪い（呪術師の六角・予言者の目など）は闇、それ以外は色の属性
    const h = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 });
    name = h.h > 0.72 && h.h < 0.86 && h.s > 0.25 ? 'dark' : EL[el] || 'arcane';
  }
  if (look === 'hex' && name === 'ice') name = 'arcane'; // 結界の六角は氷ではなく光の板
  const poison = el === 'poison' && !!POISON_OK[name];
  let p = PROFILES[name] || PROFILES.arcane;
  const x = LOOK_X[look] || ((look === 'petal' || look === 'nut') && el === 'poison' ? LEAF : null);
  if (x) p = { ...p, ...x }; // 形ごとの上書き（(形, 色) ごとに1回だけ作る）
  r = { name, p, el, poison };
  byCol.set(color, r);
  return r;
}

/** 職業 → その職業の通常弾の型（弾の記録が見つからない当たり。近接の職業は null） */
export function jobProfile(job, jobId) {
  const b = job?.basic;
  if (!b || b.type !== 'shot') return null;
  const look = JOB_SHOTS[jobId]?.basic || (b.explode ? 'blast' : b.pierce ? 'lance' : 'orb');
  return shotProfile(look, b.color >>> 0);
}

/** 光る色（加算の筋に使う）：色相はそのままで、くすんだ色は明るく・少し鮮やかに。銃は暖かい白に寄せる */
const glowCache = new Map();
const tmpC = new THREE.Color();
const hsl = { h: 0, s: 0, l: 0 };
export function glowHex(hex, warm = 0) {
  const key = hex * 4 + warm;
  let g = glowCache.get(key);
  if (g !== undefined) return g;
  tmpC.setHex(hex).getHSL(hsl);
  const s = hsl.s < 0.12 ? hsl.s : Math.max(hsl.s, 0.75);
  tmpC.setHSL(hsl.h, s, Math.min(0.68, Math.max(0.55, hsl.l)));
  if (warm) tmpC.lerp(new THREE.Color(0xffd27a), warm);
  g = tmpC.getHex();
  glowCache.set(key, g);
  return g;
}
