// 系統の目印の出し方（記号の粒 effects/shot_glyph.js を使う）
//   trailMark ：飛んでいる弾の後ろに記号を残す（音符が浮かぶ・十字が昇る・羽根や花が舞い落ちる・きらめきが残る・しずくが垂れる）
//   flareMark ：弾の芯に重ねる記号（聖のきらめき・氷の結晶・魔法陣）。毎フレーム
//   burstMarks：当たったところから記号が散る（音符・ハート・雪の結晶・十字・花・羽根・しずく）
//   型の書き方（effects/shot_family.js）：gl [絵, 1秒あたりの数, 大きさ m, 動き, 色] ／ fl [絵, 大きさ m, 回る速さ, 濃さ, 明るさ, 色] ／ hg [絵, 数, 大きさ m, 動き, 色]
//   動き：'float' 浮かぶ・'rise' 昇る・'fall' 舞い落ちる・'still' その場できらめく・'drip' 垂れる・'burst' 散る・'splash' はねる・'ring' 広がる
//   色：'glow' 弾の色で光る（既定）・'pale' 白っぽく・'white' 白・'gold' 金
import { isHigh } from '../quality.js';
import { shotGlyphs, glyphOpt } from './shot_glyph.js';
import { GT } from './shot_glyphtex.js';
import { linCol } from './shot_ribbon.js';
import { glowHex } from './shot_family.js';

const go = glyphOpt();
const rnd = Math.random;
const WHITE = [0.95, 0.97, 1.0];
const GOLD = linCol(0xffd54f);
const paleCache = new Map();

/** 記号の色（線形の [r,g,b]。同じ色は使い回す） */
export function markCol(color, mode) {
  if (mode === 'white') return WHITE;
  if (mode === 'gold') return GOLD;
  const g = linCol(glowHex(color));
  if (mode !== 'pale') return g;
  let c = paleCache.get(color);
  if (!c) {
    c = [g[0] * 0.45 + 0.55, g[1] * 0.45 + 0.55, g[2] * 0.45 + 0.55];
    paleCache.set(color, c);
  }
  return c;
}

/** 飛んでいる弾の後ろに記号を1つ。gl：型の gl、(fx,fz)：進む向き、sm：大きさの倍率、alt：交互に絵を変える（音符） */
export function trailMark(scene, gl, x, y, z, fx, fz, sm, color, alt) {
  const G = shotGlyphs(scene);
  let tile = GT[gl[0]] ?? GT.sparkle;
  if (gl[0] === 'note' && alt) tile = GT.note2;
  const s = gl[2] * sm;
  const col = markCol(color, gl[4]);
  const rx = -fz;
  const rz = fx;
  const side = (rnd() - 0.5) * 2;
  go.reset();
  switch (gl[3]) {
    case 'float': {
      // 後ろへ流れながら、ゆれて浮かぶ（音符・ハート・泡）
      go.drag = 1.6;
      go.grav = -0.35;
      go.sway = 0.14;
      go.rot = (rnd() - 0.5) * 0.6;
      go.spin = (rnd() - 0.5) * 0.8;
      go.occl = 0.5;
      G.emit(tile, x + rx * side * 0.25, y + 0.05, z + rz * side * 0.25, -fx * 0.8 + rx * side * 0.5, 0.45 + rnd() * 0.4, -fz * 0.8 + rz * side * 0.5,
        0.9 + rnd() * 0.35, s * 0.7, s * 1.1, col, 1, go);
      break;
    }
    case 'rise': {
      // まっすぐ昇って小さくなる（十字）
      go.drag = 1.2;
      go.rot = 0;
      go.occl = 0.55;
      go.I = 1.5;
      G.emit(tile, x + rx * side * 0.3, y + (rnd() - 0.5) * 0.2, z + rz * side * 0.3, rx * side * 0.2, 0.9 + rnd() * 0.5, rz * side * 0.2,
        0.75 + rnd() * 0.25, s, s * 0.55, col, 1, go);
      break;
    }
    case 'fall': {
      // 後ろへ流れて、回りながら舞い落ちる（羽根・花・葉・雪）
      go.drag = 2.2;
      go.grav = 1.1;
      go.sway = 0.22;
      go.spin = (rnd() - 0.5) * 3;
      go.occl = 0.55;
      G.emit(tile, x + rx * side * 0.2, y, z + rz * side * 0.2, -fx * 1.0 + rx * side * 0.7, 0.35 + rnd() * 0.4, -fz * 1.0 + rz * side * 0.7,
        1.3 + rnd() * 0.4, s * 0.9, s, col, 1, go);
      break;
    }
    case 'drip': {
      // 下へ垂れる（しずく）
      go.drag = 0.4;
      go.grav = 7;
      go.rot = 0;
      go.occl = 0.55;
      G.emit(tile, x + rx * side * 0.12, y - sm * 0.12, z + rz * side * 0.12, -fx * 0.6, -0.3, -fz * 0.6, 0.55 + rnd() * 0.2, s, s * 0.85, col, 1, go);
      break;
    }
    default: {
      // その場できらめいて小さくなる（きらめき・星・魔法陣・お札の文字・ダイヤ）
      go.spin = (rnd() - 0.5) * 4;
      go.occl = 0.6;
      go.I = 1.6;
      go.fadeIn = 0.03;
      const j = sm * 0.45;
      G.emit(tile, x + (rnd() - 0.5) * j - fx * 0.2, y + (rnd() - 0.5) * j, z + (rnd() - 0.5) * j - fz * 0.2, 0, 0.1, 0,
        0.55 + rnd() * 0.3, s * 1.1, s * 0.55, col, 1, go);
    }
  }
}

/** 弾の芯に重ねる記号（毎フレーム）。fl：型の fl、age：飛んでいる秒数、seed：弾ごとの 0..1、a：濃さの倍率 */
export function flareMark(scene, fl, x, y, z, age, seed, sm, color, a = 1) {
  if (a <= 0.01) return;
  const tile = GT[fl[0]] ?? GT.sparkle;
  const s = fl[1] * sm * (0.92 + 0.08 * Math.sin(age * 9 + seed * 6.28));
  const rot = seed * 6.283 + age * fl[2];
  // low は光のにじみ（ブルーム）が無く、明るい記号が白く飛びやすいので少し暗く
  shotGlyphs(scene).sprite(tile, x, y, z, s, rot, markCol(color, fl[5]), fl[3] * a, 0.2, isHigh() ? fl[4] : fl[4] * 0.75);
}

/** 当たったところから記号が散る。hg：型の hg、(nx,nz)：撃った人の側、k：大きさの倍率 */
export function burstMarks(scene, hg, x, y, z, nx, nz, color, k, hi) {
  const G = shotGlyphs(scene);
  const tile = GT[hg[0]] ?? GT.sparkle;
  const col = markCol(color, hg[4]);
  const s = hg[2] * k * 1.2; // 大きな相手の体の白い光に負けないよう少し大きく
  const n = hi ? hg[1] : Math.max(2, Math.round(hg[1] * 0.4));
  const mode = hg[3];
  if (mode === 'ring') {
    // 大きな記号が1つ広がって消える（魔法陣）
    go.reset();
    go.spin = 1.5;
    go.occl = 0.25;
    go.I = 1.7;
    go.fadeIn = 0.02;
    G.emit(tile, x, y, z, 0, 0, 0, 0.42, s * 0.3, s, col, 1, go);
    return;
  }
  for (let i = 0; i < n; i++) {
    const t = tile === GT.note && i % 2 ? GT.note2 : tile; // 音符は2種類を交互に
    const a = (i / n) * 6.283 + rnd() * 0.8;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    go.reset();
    go.occl = 0.6;
    go.I = 1.5;
    go.fadeIn = 0.02;
    if (mode === 'rise') {
      // 輪の上から昇る（十字）
      go.drag = 1.5;
      go.rot = 0;
      const r = 0.55 * k;
      G.emit(t, x + ca * r, y - 0.3 + rnd() * 0.3, z + sa * r, ca * 0.3, 1.6 + rnd() * 0.8, sa * 0.3, 0.8 + rnd() * 0.3, s, s * 0.5, col, 1, go);
    } else if (mode === 'fall') {
      // ふわっと広がって、ゆれながら落ちる（羽根）
      go.drag = 2.6;
      go.grav = 1.0;
      go.sway = 0.3;
      go.spin = (rnd() - 0.5) * 3;
      const v = 2 + rnd() * 1.5;
      G.emit(t, x, y, z, ca * v + nx, 1.2 + rnd(), sa * v + nz, 1.5 + rnd() * 0.5, s * 0.6, s, col, 1, go);
    } else if (mode === 'splash') {
      // 上へはねて落ちる（しずく）
      go.drag = 0.8;
      go.grav = 9;
      go.rot = 0;
      const v = 2 + rnd() * 2;
      G.emit(t, x, y, z, ca * v + nx * 1.5, 2.5 + rnd() * 2, sa * v + nz * 1.5, 0.6 + rnd() * 0.2, s * 0.8, s * 0.6, col, 1, go);
    } else {
      // 散って、少し漂う（音符・ハート・花・雪・きらめき）
      go.drag = 3;
      go.grav = tile === GT.note || tile === GT.heart || tile === GT.bubble ? -0.8 : 0.9;
      go.spin = (rnd() - 0.5) * 4;
      go.sway = 0.1;
      const v = 2.6 + rnd() * 1.8;
      G.emit(t, x, y, z, ca * v + nx * 1.2, 1.0 + rnd() * 1.6, sa * v + nz * 1.2, 0.7 + rnd() * 0.3, s * 0.55, s, col, 1, go);
    }
  }
}
