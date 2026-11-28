// 飛んでいる弾の尾の粒（画質 high だけ）：炎の尾・火の粉・煙・魔法の光の粒・冷気・稲妻の火花（＋ shot_styles.js の追加分）
//   プレイヤーの弾は effects/shot_fx.js が trailFn() で出し方を取り出して使う（さっきの位置は弾の記録から）
//   createShotTrails は「extra の形に trail を書いた」ほかの描き係用（弾に名前が無いので、前のフレームで一番近かった同じ形の弾をさっきの位置とみなす）
//   出す数は「1秒あたり何個」× 経過時間（fps が高くても低くても同じ見た目）。粒は skill_particles.js（描画は全部で1回）
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';
import { MORE_STYLES } from './shot_styles.js';

const o = scratchOpt();

/** 経過時間 dt の間に rate 個/秒 出すときの数（端数は確率で） */
const countFor = (rate, dt) => {
  const n = rate * dt;
  const f = Math.floor(n);
  return f + (Math.random() < n - f ? 1 : 0);
};

/** 尾の種類ごとの出し方。(ax..az)＝さっきの位置、(bx..bz)＝今の位置、fx・fz＝進む向き、s＝弾の大きさ（m） */
const STYLES = {
  // 炎：熱い炎のかたまりが後ろへ流れて冷め、火の粉と細い煙が残る
  fire(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(75, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 3;
      o.acc = 1.6;
      o.alpha = 0.75;
      o.heat = 0.12;
      o.occl = 0.3;
      P.emit(KIND.FIRE, ax + (bx - ax) * u + (Math.random() - 0.5) * s * 0.5, ay + (by - ay) * u + (Math.random() - 0.5) * s * 0.4, az + (bz - az) * u + (Math.random() - 0.5) * s * 0.5,
        -fx * 2 + (Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.5, -fz * 2 + (Math.random() - 0.5) * 0.8,
        0.2 + Math.random() * 0.12, s * 1.25, s * 2.3, pal, o);
    }
    n = countFor(30, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 1.6;
      o.acc = -1.2;
      o.stretch = 0.02;
      o.flicker = 1;
      const e = 0.045 + Math.random() * 0.035;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 2.4 - fx, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4 - fz,
        0.5 + Math.random() * 0.5, e, e * 0.6, pal, o);
    }
    n = countFor(16, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.delay = 0.05;
      o.drag = 1.5;
      o.acc = 0.5;
      o.alpha = 0.2;
      o.lit = 0.5;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u, ay + (by - ay) * u + 0.1, az + (bz - az) * u,
        (Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5,
        0.75 + Math.random() * 0.4, s * 1.0, s * 2.6, pal, o);
    }
  },
  // 魔法：やわらかい光の粒が残って小さくなり、きらめきが散る
  magic(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(55, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.tile = GLOW_TILE.soft;
      o.alpha = 0.55;
      o.drag = 2;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6,
        0.22 + Math.random() * 0.12, s * 1.6, s * 0.5, pal, o);
    }
    n = countFor(26, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 2.2;
      o.stretch = 0.01;
      o.flicker = 1;
      const e = 0.035 + Math.random() * 0.03;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2,
        0.35 + Math.random() * 0.3, e, e * 0.5, pal, o);
    }
  },
  // 冷気：白い冷気が尾を引いて薄れ、氷のきらめきが落ちる
  frost(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(30, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 2;
      o.acc = -0.6;
      o.alpha = 0.17;
      o.lit = 0;
      o.fadeIn = 0.05;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 0.8, (Math.random() - 0.7) * 0.4, (Math.random() - 0.5) * 0.8,
        0.4 + Math.random() * 0.25, s * 0.9, s * 2.2, pal, o);
    }
    n = countFor(34, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 1.5;
      o.acc = -3;
      o.stretch = 0.015;
      o.flicker = 1;
      const e = 0.05 + Math.random() * 0.05;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 1.4, Math.random() * 0.6, (Math.random() - 0.5) * 1.4,
        0.35 + Math.random() * 0.3, e, e * 0.6, pal, o);
    }
  },
  // 聖：金色の光の粒が昇る
  holy(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    STYLES.magic(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt);
    const n = countFor(14, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 1;
      o.acc = 1.2;
      o.stretch = 0.02;
      o.flicker = 1;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u, 0, 0.6, 0, 0.7, 0.05, 0.03, pal, o);
    }
  },
  // 稲妻：はじける火花
  spark(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    const n = countFor(45, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 4;
      o.stretch = 0.05;
      o.flicker = 1;
      const v = 4 + Math.random() * 5;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * v, (Math.random() - 0.5) * v, (Math.random() - 0.5) * v,
        0.12 + Math.random() * 0.12, 0.04, 0.025, pal, o);
    }
  },
  // 闇：暗い煙のすじと、ぼんやりした光
  dark(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(30, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.drag = 1.8;
      o.acc = 0.4;
      o.alpha = 0.35;
      o.lit = 0.4;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5,
        0.45 + Math.random() * 0.3, s * 1.1, s * 2.4, pal, o);
    }
    n = countFor(24, dt);
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      o.reset();
      o.tile = GLOW_TILE.wisp;
      o.alpha = 0.45;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u, 0, 0.3, 0, 0.25, s * 1.4, s * 0.6, pal, o);
    }
  },
};

Object.assign(STYLES, MORE_STYLES);

/** 尾の種類の名前 → 出し方（無ければ null） */
export function trailFn(name) {
  return (name && STYLES[name]) || null;
}

/**
 * 1つの弾の描き係（createShotRenderer）につき1つ。max：弾の最大数
 * begin()：フレームの最初（経過時間を測り、前のフレームの位置を覚え直す）
 * add(style, lookId, x, y, z, yaw, size, color)：弾1つごと
 */
export function createShotTrails(scene, max) {
  let prev = new Float32Array(max * 4);
  let cur = new Float32Array(max * 4);
  let nPrev = 0;
  let nCur = 0;
  let last = -1;
  let dt = 0;
  return {
    begin() {
      const now = performance.now();
      dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const t = prev;
      prev = cur;
      cur = t;
      nPrev = nCur;
      nCur = 0;
    },
    add(style, lookId, x, y, z, yaw, size, color) {
      if (nCur < max) {
        const k = nCur * 4;
        cur[k] = x;
        cur[k + 1] = y;
        cur[k + 2] = z;
        cur[k + 3] = lookId;
        nCur++;
      }
      const fn = STYLES[style];
      if (!fn || dt <= 0 || !isHigh()) return;
      // さっきの位置：同じ形で一番近かった弾（2m 以内）。無ければ今の位置だけ
      let ax = x;
      let ay = y;
      let az = z;
      let best = 4;
      for (let i = 0; i < nPrev; i++) {
        const k = i * 4;
        if (prev[k + 3] !== lookId) continue;
        const d2 = (prev[k] - x) ** 2 + (prev[k + 1] - y) ** 2 + (prev[k + 2] - z) ** 2;
        if (d2 < best) {
          best = d2;
          ax = prev[k];
          ay = prev[k + 1];
          az = prev[k + 2];
        }
      }
      fn(skillParticles(scene), fxStyle(color).pal, ax, ay, az, x, y, z, Math.sin(yaw), Math.cos(yaw), size, dt);
    },
  };
}
