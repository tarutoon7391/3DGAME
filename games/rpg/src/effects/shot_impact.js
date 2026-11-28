// 弾が当たったときの出し方（系統ごと）。skill_hit.js（敵に当たった）と shot_fx.js（壁に当たった・ほかの人の弾）から呼ぶ
//   impact(kind, x, y, z, nx, nz, color, crit, k)：(nx,nz)＝撃った人の側（跳ね返る向き）、k＝大きさの倍率
//   粒は skill_particles.js、筋は shot_ribbon.js、かけら・薬莢は shot_debris.js（high だけ）。low は閃光と少しの火花だけ
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';
import { shotRibbons, linCol } from './shot_ribbon.js';
import { shotDebris } from './shot_debris.js';
import { glowHex } from './shot_family.js';
import { burstMarks } from './shot_marks.js';

const o = scratchOpt();
const dir = [0, 0, 0];
const rnd = Math.random;
/** 金属の火花（どの職業でも熱い金属の色。少しだけ弾の色を混ぜる） */
const METAL = makePalette(0xffffff, 0xffd27a, 0xff6a10, 0x5a5048);
const DUST = makePalette(0xd8cfc0, 0xa89a88, 0x6e6458, 0x9a8f80);
const WOOD = 0x8d6e4a;
const BRASS_HOT = makePalette(0xffffff, 0xfff0b0, 0xffb040);

/** 当たりの演出の大きさ（弾の大きさから） */
export const impactScale = (size) => Math.min(1.6, Math.max(0.8, 0.7 + size * 1.2));

export function createImpacts(game) {
  const P = () => skillParticles(game.scene);
  const R = () => shotRibbons(game.scene);
  const D = () => shotDebris(game.scene);

  /** 光（GLOW）を1つ */
  function glow(tile, x, y, z, life, s0, s1, pal, alpha = 1, pull = 0.6, delay = 0) {
    o.reset();
    o.tile = tile;
    o.alpha = alpha;
    o.pull = pull;
    o.delay = delay;
    P().emit(KIND.GLOW, x, y, z, 0, 0, 0, life, s0, s1, pal, o);
  }
  /** 火花を n 個。bias：撃った人の側へ寄せる強さ、up：上向き、grav：落ちる強さ */
  function sparks(n, x, y, z, nx, nz, sp, life, size, pal, bias = 0.8, up = 0.35, grav = 8, stretch = 0.04) {
    for (let i = 0; i < n; i++) {
      randDir(dir, up);
      const v = sp * (0.5 + rnd() * 0.8);
      o.reset();
      o.drag = 2.5;
      o.acc = -grav;
      o.stretch = stretch;
      o.flicker = 0.5;
      const e = size * (0.7 + rnd() * 0.6);
      P().emit(KIND.SPARK, x, y, z, (dir[0] + nx * bias) * v, dir[1] * v, (dir[2] + nz * bias) * v, life * (0.6 + rnd() * 0.7), e, e * 0.5, pal, o);
    }
  }
  /** 煙（土ぼこり・霧）を n 個 */
  function puff(n, x, y, z, nx, nz, pal, s0, s1, life, alpha = 0.4, lit = 0.3, rise = 0.6) {
    for (let i = 0; i < n; i++) {
      o.reset();
      o.drag = 2.2;
      o.acc = rise;
      o.alpha = alpha;
      o.lit = lit;
      P().emit(KIND.SMOKE, x + (rnd() - 0.5) * 0.3, y + (rnd() - 0.5) * 0.3, z + (rnd() - 0.5) * 0.3,
        nx * (0.8 + rnd()) + (rnd() - 0.5) * 1.2, 0.3 + rnd() * 0.6, nz * (0.8 + rnd()) + (rnd() - 0.5) * 1.2, life * (0.8 + rnd() * 0.4), s0, s1, pal, o);
    }
  }
  /** 小さな物を飛ばす（high だけ） */
  function bits(kind, n, x, y, z, nx, nz, color, size, sp, life, up = 0.6) {
    const d = D();
    for (let i = 0; i < n; i++) {
      randDir(dir, up);
      const v = sp * (0.5 + rnd() * 0.7);
      d.spawn(kind, x, y, z, (dir[0] + nx * 0.9) * v, Math.abs(dir[1]) * v + 1.5, (dir[2] + nz * 0.9) * v, size * (0.7 + rnd() * 0.6), life * (0.8 + rnd() * 0.4), color);
    }
  }
  /** ぎざぎざの稲妻を n 本（寿命つきの筋） */
  function arcs(n, x, y, z, len, color, life = 0.12) {
    const r = R();
    const col = linCol(glowHex(color));
    for (let i = 0; i < n; i++) {
      randDir(dir, 0.2);
      let px = x;
      let py = y;
      let pz = z;
      const seg = 3;
      for (let k = 1; k <= seg; k++) {
        const t = (k / seg) * len * (0.6 + rnd() * 0.5);
        const qx = x + dir[0] * t + (rnd() - 0.5) * 0.35;
        const qy = y + dir[1] * t + (rnd() - 0.5) * 0.35;
        const qz = z + dir[2] * t + (rnd() - 0.5) * 0.35;
        r.timed(px, py, pz, qx, qy, qz, 0.05, 0.03, col, 2.2, 1, 0.8, 0.6, 0, life, 0, 0, 1.2);
        px = qx;
        py = qy;
        pz = qz;
      }
    }
  }

  const KINDS = {
    // 銃弾：熱い金属の火花・小さな閃光・土ぼこり
    metal(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.11, 0.6 * k, 1.8 * k, METAL, 1.8, 0.8);
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.7 * k, 1.7 * k, METAL, 0.75, 0.8);
      sparks(hi ? 12 : 4, x, y, z, nx, nz, 10 * k, 0.34, 0.06 * k, METAL, 1.0, 0.35, 10, 0.05);
      if (hi) puff(2, x, y, z, nx, nz, DUST, 0.25 * k, 1.1 * k, 0.7, 0.38);
    },
    // 重い弾：大きな閃光・火花・衝撃の輪・土ぼこり
    heavy(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.8 * k, 2.4 * k, METAL, 1.7, 0.8);
      glow(GLOW_TILE.soft, x, y, z, 0.16, 1.0 * k, 2.4 * k, METAL, 0.6, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.22, 0.4 * k, 2.8 * k, METAL, 0.7, 0.8);
      sparks(hi ? 16 : 5, x, y, z, nx, nz, 11 * k, 0.4, 0.06 * k, METAL, 0.9, 0.4, 10, 0.05);
      if (hi) {
        puff(4, x, y, z, nx, nz, DUST, 0.3 * k, 1.4 * k, 0.8, 0.4);
        bits('chip', 4, x, y, z, nx, nz, 0x6d6258, 0.05, 6, 1.2);
      }
    },
    // 狙撃：貫く閃光（進む向きへ抜ける火花）と輪
    pierce(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.1, 0.6 * k, 2.0 * k, METAL, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.18, 0.3 * k, 1.8 * k, st.pal, 0.75, 0.8);
      sparks(hi ? 10 : 3, x, y, z, -nx, -nz, 12 * k, 0.28, 0.045 * k, METAL, 1.4, 0.15, 6, 0.06);
      sparks(hi ? 5 : 2, x, y, z, nx, nz, 7 * k, 0.25, 0.045 * k, METAL, 0.8, 0.3, 8, 0.05);
      if (hi) puff(2, x, y, z, nx, nz, DUST, 0.2 * k, 1.0 * k, 0.7, 0.3);
    },
    // 光線：色の閃光と輪
    energy(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.7 * k, 2.0 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.2, 0.3 * k, 2.0 * k, st.pal, 0.8, 0.8);
      sparks(hi ? 10 : 3, x, y, z, nx, nz, 8 * k, 0.3, 0.05 * k, st.pal, 0.8, 0.3, 4, 0.04);
    },
    // 矢：木片と羽根が散り、土ぼこり
    splinter(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.1, 0.4 * k, 1.1 * k, st.pal, 0.5, 0.8);
      glow(GLOW_TILE.star, x, y, z, 0.07, 0.3 * k, 0.9 * k, DUST, 0.8, 0.8);
      sparks(hi ? 5 : 2, x, y, z, nx, nz, 5 * k, 0.3, 0.04 * k, DUST, 1, 0.4, 9, 0.02);
      if (hi) {
        bits('chip', 5, x, y, z, nx, nz, WOOD, 0.045 * k, 5, 1.1);
        bits('flake', 3, x, y + 0.2, z, nx, nz, glowHex(st.hex), 0.11 * k, 2.5, 1.4, 0.9);
        puff(2, x, y, z, nx, nz, DUST, 0.2 * k, 0.9 * k, 0.6, 0.35);
      }
    },
    splinterHeavy(x, y, z, nx, nz, st, crit, k, hi) {
      KINDS.splinter(x, y, z, nx, nz, st, crit, k * 1.4, hi);
      glow(GLOW_TILE.ring, x, y, z, 0.2, 0.3 * k, 2.2 * k, DUST, 0.5, 0.8);
    },
    // 重い投げ物：金属のぶつかる音の火花と輪
    clang(x, y, z, nx, nz, st, crit, k, hi) {
      KINDS.metal(x, y, z, nx, nz, st, crit, k * 1.2, hi);
      glow(GLOW_TILE.ring, x, y, z, 0.18, 0.3 * k, 2.0 * k, st.pal, 0.6, 0.8);
    },
    // トランプ：色のきらめきと紙片
    card(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.1, 0.5 * k, 1.6 * k, st.pal, 1.7, 0.8);
      sparks(hi ? 8 : 3, x, y, z, nx, nz, 6 * k, 0.4, 0.045 * k, st.pal, 0.6, 0.5, 3, 0.02);
      if (hi) bits('flake', 4, x, y, z, nx, nz, 0xfafafa, 0.1 * k, 3, 1.3, 0.8);
    },
    // サイコロ：金色の星が広がる（幸運）
    lucky(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.6 * k, 1.8 * k, BRASS_HOT, 1, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.24, 0.3 * k, 2.2 * k, BRASS_HOT, 0.7, 0.8);
      for (let i = 0; i < (hi ? 6 : 2); i++) {
        randDir(dir, 0.5);
        o.reset();
        o.tile = GLOW_TILE.star;
        o.drag = 3;
        o.acc = -2;
        P().emit(KIND.GLOW, x, y, z, dir[0] * 4, dir[1] * 4, dir[2] * 4, 0.4, 0.4 * k, 0.1, BRASS_HOT, o);
      }
    },
    // 炎：炎のかたまりと火の粉
    fire(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.8 * k, 1.8 * k, st.pal, 0.7, 0.8);
      for (let i = 0; i < (hi ? 4 : 1); i++) {
        randDir(dir, 0.6);
        o.reset();
        o.drag = 3;
        o.acc = 2;
        o.alpha = 0.8;
        o.occl = 0.3;
        P().emit(KIND.FIRE, x, y, z, dir[0] * 2 + nx, dir[1] * 2, dir[2] * 2 + nz, 0.3 + rnd() * 0.15, 0.3 * k, 0.9 * k, st.pal, o);
      }
      sparks(hi ? 8 : 3, x, y, z, nx, nz, 6 * k, 0.5, 0.045 * k, st.pal, 0.6, 0.7, -1, 0.03);
    },
    // 氷：砕けて氷のかけらが飛び、冷気が残る
    shatter(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.6 * k, 1.9 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.2, 0.3 * k, 1.8 * k, st.pal, 0.6, 0.8);
      sparks(hi ? 12 : 4, x, y, z, nx, nz, 8 * k, 0.35, 0.05 * k, st.pal, 0.7, 0.4, 9, 0.03);
      if (hi) {
        bits('chip', 7, x, y, z, nx, nz, glowHex(st.hex), 0.06 * k, 6, 0.9);
        puff(3, x, y, z, nx, nz, st.pal, 0.3 * k, 1.4 * k, 0.6, 0.3, 0, -0.2);
      }
    },
    // 稲妻：火花がはじけ、短い稲妻が走る
    zap(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.1, 0.8 * k, 2.2 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.8 * k, 1.8 * k, st.pal, 0.6, 0.8);
      sparks(hi ? 14 : 5, x, y, z, nx, nz, 12 * k, 0.18, 0.045 * k, st.pal, 0.3, 0.2, 2, 0.06);
      arcs(hi ? 4 : 2, x, y, z, 1.3 * k, st.hex, 0.14);
    },
    // 聖：やわらかい光の輪が広がり、光の粒が昇る
    holy(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.2, 0.8 * k, 2.2 * k, st.pal, 0.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.35, 0.4 * k, 2.6 * k, st.pal, 0.8, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.35, 0.2 * k, 1.7 * k, st.pal, 0.5, 0.8, 0.08);
      for (let i = 0; i < (hi ? 8 : 3); i++) {
        o.reset();
        o.drag = 1;
        o.acc = 2;
        o.stretch = 0.03;
        o.flicker = 1;
        P().emit(KIND.SPARK, x + (rnd() - 0.5) * 1.2 * k, y + (rnd() - 0.5) * 0.6, z + (rnd() - 0.5) * 1.2 * k, 0, 0.8 + rnd(), 0, 0.7 + rnd() * 0.4, 0.06, 0.03, st.pal, o);
      }
    },
    // 毒・水：しずくがはね、霧が広がる
    splash(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.6 * k, 1.6 * k, st.pal, 0.6, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.24, 0.3 * k, 2.0 * k, st.pal, 0.6, 0.8);
      sparks(hi ? 14 : 5, x, y, z, nx, nz, 6 * k, 0.5, 0.06 * k, st.pal, 0.5, 0.8, 12, 0.03);
      if (hi) {
        for (let i = 0; i < 4; i++) {
          o.reset();
          o.tile = GLOW_TILE.wisp;
          o.alpha = 0.45;
          o.drag = 2;
          P().emit(KIND.GLOW, x + (rnd() - 0.5) * 0.6, y, z + (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 1.5, 0.3, (rnd() - 0.5) * 1.5, 0.7, 0.4 * k, 1.6 * k, st.pal, o);
        }
      }
    },
    // 闇：まわりが吸い込まれて縮む輪と、暗い煙
    implode(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.ring, x, y, z, 0.28, 2.6 * k, 0.2 * k, st.pal, 0.9, 0.8);
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.3 * k, 1.6 * k, st.pal, 0.9, 0.8, 0.24);
      const n = hi ? 10 : 4;
      for (let i = 0; i < n; i++) {
        randDir(dir, 0);
        const r = 1.6 * k;
        o.reset();
        o.tile = GLOW_TILE.wisp;
        o.alpha = 0.7;
        o.drag = 0.5;
        // 外から中心へ（寿命の間にちょうど中心に着く速さ）
        P().emit(KIND.GLOW, x + dir[0] * r, y + dir[1] * r * 0.6, z + dir[2] * r, -dir[0] * r / 0.3, -dir[1] * r * 0.6 / 0.3, -dir[2] * r / 0.3, 0.3, 0.5 * k, 0.15 * k, st.pal, o);
      }
      if (hi) puff(3, x, y, z, nx, nz, st.pal, 0.3 * k, 1.3 * k, 0.8, 0.45, 0.2, 0.4);
    },
    // 魔法：星の閃光ときらめき、輪
    arcane(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.6 * k, 1.9 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.24, 0.3 * k, 2.0 * k, st.pal, 0.7, 0.8);
      sparks(hi ? 10 : 4, x, y, z, nx, nz, 6 * k, 0.4, 0.045 * k, st.pal, 0.5, 0.4, 1, 0.02);
    },
    // 音：音の輪が2重に広がる
    music(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.ring, x, y, z, 0.3, 0.3 * k, 2.4 * k, st.pal, 0.9, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.3, 0.2 * k, 1.8 * k, st.pal, 0.7, 0.8, 0.1);
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.5 * k, 1.4 * k, st.pal, 0.5, 0.8);
      sparks(hi ? 8 : 3, x, y, z, nx, nz, 5 * k, 0.5, 0.045 * k, st.pal, 0.4, 0.7, -0.5, 0.02);
    },
    // ハート：桃色の星と輪、昇るきらめき
    heart(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.5 * k, 1.7 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.3, 0.3 * k, 2.0 * k, st.pal, 0.7, 0.8);
      sparks(hi ? 9 : 3, x, y, z, nx, nz, 4 * k, 0.6, 0.05 * k, st.pal, 0.3, 0.9, -1.5, 0.02);
    },
    // 花びら：花びらが舞い散る
    petal(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.16, 0.5 * k, 1.6 * k, st.pal, 0.6, 0.8);
      glow(GLOW_TILE.star, x, y, z, 0.1, 0.4 * k, 1.3 * k, st.pal, 0.8, 0.8);
      if (hi) bits('flake', 8, x, y, z, nx, nz, st.hex, 0.11 * k, 3.5, 1.6, 0.9);
      else sparks(3, x, y, z, nx, nz, 4 * k, 0.5, 0.05 * k, st.pal, 0.4, 0.6, 2, 0.02);
    },
    // 泡：はじける輪と細かいしずく
    pop(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.ring, x, y, z, 0.16, 0.6 * k, 2.2 * k, st.pal, 1, 0.8);
      glow(GLOW_TILE.star, x, y, z, 0.08, 0.3 * k, 1.0 * k, st.pal, 0.8, 0.8);
      sparks(hi ? 10 : 4, x, y, z, nx, nz, 5 * k, 0.35, 0.04 * k, st.pal, 0.3, 0.5, 9, 0.02);
    },
    // 羽根：羽根が舞う
    feather(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.16, 0.5 * k, 1.5 * k, st.pal, 0.6, 0.8);
      glow(GLOW_TILE.star, x, y, z, 0.1, 0.4 * k, 1.2 * k, st.pal, 0.8, 0.8);
      if (hi) bits('flake', 6, x, y + 0.2, z, nx, nz, glowHex(st.hex), 0.14 * k, 3, 1.8, 1);
      else sparks(3, x, y, z, nx, nz, 4 * k, 0.5, 0.05 * k, st.pal, 0.4, 0.6, 2, 0.02);
    },
    // おにぎり：米つぶが飛び、湯気
    food(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.14, 0.5 * k, 1.4 * k, st.pal, 0.5, 0.8);
      if (hi) {
        bits('chip', 8, x, y, z, nx, nz, 0xfafafa, 0.035, 4, 1.0);
        puff(3, x, y, z, nx, nz, DUST, 0.2, 1.0, 0.7, 0.25, 0, 1.2);
      } else sparks(3, x, y, z, nx, nz, 4, 0.4, 0.04, DUST, 0.5, 0.6, 9, 0.01);
    },
    // 霊：ゆらぐ光が散り、輪
    spirit(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.soft, x, y, z, 0.2, 0.6 * k, 2.0 * k, st.pal, 0.6, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.3, 0.3 * k, 2.0 * k, st.pal, 0.6, 0.8);
      for (let i = 0; i < (hi ? 7 : 3); i++) {
        randDir(dir, 0.4);
        o.reset();
        o.tile = GLOW_TILE.wisp;
        o.alpha = 0.6;
        o.drag = 2;
        o.acc = 1;
        P().emit(KIND.GLOW, x, y, z, dir[0] * 3, dir[1] * 3, dir[2] * 3, 0.5, 0.5 * k, 0.9 * k, st.pal, o);
      }
    },
    // お札：光る文字が散り、紙片
    paper(x, y, z, nx, nz, st, crit, k, hi) {
      glow(GLOW_TILE.star, x, y, z, 0.12, 0.5 * k, 1.7 * k, st.pal, 1.7, 0.8);
      glow(GLOW_TILE.ring, x, y, z, 0.26, 0.3 * k, 2.0 * k, st.pal, 0.7, 0.8);
      sparks(hi ? 8 : 3, x, y, z, nx, nz, 5 * k, 0.45, 0.045 * k, st.pal, 0.5, 0.5, 1, 0.02);
      if (hi) bits('flake', 4, x, y, z, nx, nz, 0xfff8e1, 0.1 * k, 3, 1.3, 0.8);
    },
    none() {},
  };

  /** 当たったところの演出。kind：shot_family.js の hit、hg：散る記号（型の hg。無ければ出さない） */
  function impact(kind, x, y, z, nx, nz, color, crit, k = 1, hg = null) {
    const fn = KINDS[kind] || KINDS.arcane;
    const st = fxStyle(color >>> 0);
    const kk = k * 1.3 * (crit ? 1.35 : 1);
    const hi = isHigh();
    fn(x, y, z, nx, nz, st, crit, kk, hi);
    if (hg) burstMarks(game.scene, hg, x, y, z, nx, nz, color >>> 0, k * (crit ? 1.25 : 1), hi);
  }

  /** 届かずに消えた弾（魔法などが小さく弾ける） */
  function fizzle(x, y, z, color, k = 1) {
    const st = fxStyle(color >>> 0);
    glow(GLOW_TILE.soft, x, y, z, 0.16, 0.5 * k, 1.1 * k, st.pal, 0.55, 0.3);
    if (isHigh()) sparks(4, x, y, z, 0, 0, 3 * k, 0.35, 0.04, st.pal, 0, 0.3, 1, 0.02);
  }

  return { impact, fizzle, arcs, KINDS };
}
