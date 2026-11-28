// 撃った瞬間の演出（系統ごと）：銃口の火（星形の閃光＋前へ噴く炎＋煙＋火花＋薬莢）・光の銃口・魔法の光・弦の風・後ろへ噴く煙
//   launch(kind, x, y, z, fx, fz, color, fs, shell, P)：(x,y,z)＝銃口、(fx,fz)＝撃つ向き、fs＝大きさ、shell＝薬莢の大きさ（0 で出さない）
//   low は閃光（粒1〜2個）と炎の筋1本だけ。煙・火花・薬莢は high だけ
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';
import { shotRibbons, linCol } from './shot_ribbon.js';
import { shotDebris } from './shot_debris.js';
import { glowHex } from './shot_family.js';

const o = scratchOpt();
const rnd = Math.random;
const SMOKE = makePalette(0xfff2d8, 0xd8d0c4, 0x8a8680, 0xb4aea6); // 銃口の煙（火に照らされて明るく始まる）
const BRASS = 0xd9a441;
const flashPals = new Map();
/** 銃口の火の色：暖かい白〜橙に、弾の色を少し混ぜる */
function flashPal(color) {
  let p = flashPals.get(color);
  if (!p) {
    const st = fxStyle(glowHex(color, 0.65));
    p = makePalette(0xffffff, 0xffe2a0, st.hex);
    flashPals.set(color, p);
  }
  return p;
}

export function createLaunch(scene) {
  const P = () => skillParticles(scene);

  function glow(tile, x, y, z, life, s0, s1, pal, alpha = 1, pull = 0.5) {
    o.reset();
    o.tile = tile;
    o.alpha = alpha;
    o.pull = pull;
    P().emit(KIND.GLOW, x, y, z, 0, 0, 0, life, s0, s1, pal, o);
  }

  /** 銃口の火。fs＝大きさ */
  function gun(x, y, z, fx, fz, color, fs, shell, hi) {
    const pal = flashPal(color);
    const R = shotRibbons(scene);
    glow(GLOW_TILE.star, x, y, z, 0.07, 0.6 * fs, 1.4 * fs, pal, 1.8, 0.5);
    glow(GLOW_TILE.soft, x + fx * 0.25 * fs, y, z + fz * 0.25 * fs, 0.1, 0.8 * fs, 1.9 * fs, pal, 0.7, 0.5);
    // 白く熱い芯の玉、前へ噴く炎（太い根元 → 細い先）と、斜め前の小さな2本
    const L = 0.9 * fs;
    const col = linCol(glowHex(color, 0.6));
    R.timed(x, y, z, x, y, z, 0.24 * fs, 0.24 * fs, col, 2.6, 1, 1, 0.6, 0, 0.05, 0.4, 0, 1.2);
    R.timed(x, y, z, x + fx * L, y, z + fz * L, 0.2 * fs, 0.04 * fs, col, 2.6, 1, 0.6, 0.55, 0, 0.06, 0.5, 0, 1.4);
    if (fs > 1.3 || hi) {
      const s = 0.42 * fs;
      R.timed(x, y, z, x + (fx * 0.6 - fz * 0.8) * s, y + 0.05, z + (fz * 0.6 + fx * 0.8) * s, 0.09 * fs, 0.02, col, 1.6, 0.9, 0.3, 0.4, 0, 0.05, 0.3, 0, 1.4);
      R.timed(x, y, z, x + (fx * 0.6 + fz * 0.8) * s, y + 0.05, z + (fz * 0.6 - fx * 0.8) * s, 0.09 * fs, 0.02, col, 1.6, 0.9, 0.3, 0.4, 0, 0.05, 0.3, 0, 1.4);
    }
    if (!hi) return;
    // 煙：前へ押し出されて、ふわっと広がって昇る
    const nSmoke = fs >= 1.8 ? 6 : fs >= 1.3 ? 3 : 1;
    for (let i = 0; i < nSmoke; i++) {
      o.reset();
      o.drag = 2.6;
      o.acc = 0.55;
      o.alpha = Math.min(0.4, 0.36 + 0.1 * Math.min(1, fs - 1));
      o.lit = 0.7;
      o.fadeIn = 0.05;
      // 前へ押し出される煙と、横へ広がる煙
      const v = 1.0 + rnd() * 1.8 + i * 0.5;
      const side = (rnd() - 0.5) * (fs > 1.3 ? 2.2 : 0.6);
      P().emit(KIND.SMOKE, x + fx * 0.2, y, z + fz * 0.2, fx * v - fz * side, 0.25 + rnd() * 0.4, fz * v + fx * side,
        0.8 + 0.3 * fs + rnd() * 0.4, 0.16 * fs, Math.min(1.5, (0.6 + rnd() * 0.35) * fs), SMOKE, o);
    }
    // 火花
    const nSp = fs >= 1.8 ? 5 : 2;
    for (let i = 0; i < nSp; i++) {
      o.reset();
      o.drag = 3.5;
      o.acc = -6;
      o.stretch = 0.03;
      o.flicker = 0.6;
      const v = 6 + rnd() * 6;
      P().emit(KIND.SPARK, x, y, z, fx * v + (rnd() - 0.5) * 3, (rnd() - 0.2) * 2.5, fz * v + (rnd() - 0.5) * 3, 0.12 + rnd() * 0.12, 0.035 * fs, 0.02, pal, o);
    }
    // 薬莢：右上へはじき出されて、回りながら落ちて跳ねる
    if (shell > 0) {
      const rx = -fz;
      const rz = fx;
      const side = 2.0 + rnd() * 1.4;
      const up = 2.4 + rnd() * 1.4;
      const back = 0.4 + rnd() * 0.8;
      shotDebris(scene).spawn('casing', x - fx * 0.4 + rx * 0.08, y + 0.04, z - fz * 0.4 + rz * 0.08,
        rx * side - fx * back + (rnd() - 0.5) * 0.6, up, rz * side - fz * back + (rnd() - 0.5) * 0.6, 0.026 * shell, 1.6 + rnd() * 0.8, BRASS);
    }
  }

  /** 光の銃口（光線術士）：色の輪と閃光 */
  function energy(x, y, z, fx, fz, color, fs, hi) {
    const st = fxStyle(color);
    glow(GLOW_TILE.ring, x, y, z, 0.14, 0.2 * fs, 1.2 * fs, st.pal, 0.9, 0.5);
    glow(GLOW_TILE.star, x, y, z, 0.08, 0.5 * fs, 1.3 * fs, st.pal, 1, 0.5);
    const col = linCol(glowHex(color));
    shotRibbons(scene).timed(x, y, z, x + fx * 0.9 * fs, y, z + fz * 0.9 * fs, 0.16 * fs, 0.03, col, 2.2, 1, 0.5, 0.5, 0, 0.08, 0.4, 0, 1.4);
    if (hi) glow(GLOW_TILE.soft, x, y, z, 0.16, 0.6 * fs, 1.6 * fs, st.pal, 0.5, 0.5);
  }

  /** 魔法：手元に色の光がふくらんで、きらめきが散る */
  function cast(x, y, z, fx, fz, color, fs, hi) {
    const st = fxStyle(color);
    glow(GLOW_TILE.soft, x, y, z, 0.16, 0.3 * fs, 1.1 * fs, st.pal, 0.75, 0.5);
    glow(GLOW_TILE.ring, x, y, z, 0.16, 0.2 * fs, 0.9 * fs, st.pal, 0.55, 0.5);
    if (!hi) return;
    for (let i = 0; i < 4; i++) {
      o.reset();
      o.drag = 3;
      o.stretch = 0.015;
      o.flicker = 1;
      const v = 2 + rnd() * 2;
      P().emit(KIND.SPARK, x, y, z, fx * v + (rnd() - 0.5) * 2.5, (rnd() - 0.3) * 2, fz * v + (rnd() - 0.5) * 2.5, 0.25 + rnd() * 0.15, 0.04, 0.02, st.pal, o);
    }
  }

  /** 稲妻：手元で火花がはじける */
  function zap(x, y, z, fx, fz, color, fs, hi) {
    const st = fxStyle(color);
    glow(GLOW_TILE.star, x, y, z, 0.08, 0.5 * fs, 1.4 * fs, st.pal, 1, 0.5);
    if (!hi) return;
    for (let i = 0; i < 6; i++) {
      o.reset();
      o.drag = 4;
      o.stretch = 0.05;
      o.flicker = 1;
      const v = 5 + rnd() * 5;
      P().emit(KIND.SPARK, x, y, z, fx * v * 0.6 + (rnd() - 0.5) * v, (rnd() - 0.5) * v, fz * v * 0.6 + (rnd() - 0.5) * v, 0.1 + rnd() * 0.08, 0.04, 0.02, st.pal, o);
    }
  }

  /** 弓：弦がはじく空気の輪（うっすら） */
  function bow(x, y, z, fx, fz, color, fs) {
    glow(GLOW_TILE.ring, x, y, z, 0.14, 0.15 * fs, 0.7 * fs, fxStyle(0xffffff).pal, 0.4, 0.5);
  }

  /** ロケット：後ろへ噴く煙と火 */
  function blast(x, y, z, fx, fz, color, fs, hi) {
    const pal = flashPal(color);
    glow(GLOW_TILE.star, x - fx * 0.3, y, z - fz * 0.3, 0.08, 0.5 * fs, 1.3 * fs, pal, 1, 0.5);
    if (!hi) return;
    for (let i = 0; i < 4; i++) {
      o.reset();
      o.drag = 2.4;
      o.acc = 0.5;
      o.alpha = 0.38;
      o.lit = 0.6;
      const v = 2 + rnd() * 2.5;
      P().emit(KIND.SMOKE, x - fx * 0.5, y, z - fz * 0.5, -fx * v + (rnd() - 0.5), 0.3 + rnd() * 0.4, -fz * v + (rnd() - 0.5), 0.8 + rnd() * 0.4, 0.2 * fs, 0.9 * fs, SMOKE, o);
    }
  }

  /** 吹き矢・注射器：小さな空気の煙 */
  function puff(x, y, z, fx, fz, color, fs, hi) {
    glow(GLOW_TILE.soft, x, y, z, 0.08, 0.2 * fs, 0.6 * fs, fxStyle(color).pal, 0.5, 0.5);
    if (!hi) return;
    o.reset();
    o.drag = 3;
    o.acc = 0.3;
    o.alpha = 0.3;
    o.lit = 0;
    P().emit(KIND.SMOKE, x, y, z, fx * 1.5, 0.2, fz * 1.5, 0.5, 0.08 * fs, 0.4 * fs, SMOKE, o);
  }

  /** 撃った瞬間。kind は shot_family.js の fire */
  function launch(kind, x, y, z, fx, fz, color, fs = 1, shell = 0) {
    const hi = isHigh();
    if (kind === 'gun') gun(x, y, z, fx, fz, color, fs, shell, hi);
    else if (kind === 'energy') energy(x, y, z, fx, fz, color, fs, hi);
    else if (kind === 'cast') cast(x, y, z, fx, fz, color, fs, hi);
    else if (kind === 'zap') zap(x, y, z, fx, fz, color, fs, hi);
    else if (kind === 'bow') bow(x, y, z, fx, fz, color, fs);
    else if (kind === 'blast') blast(x, y, z, fx, fz, color, fs, hi);
    else if (kind === 'puff') puff(x, y, z, fx, fz, color, fs, hi);
  }

  return { launch };
}
