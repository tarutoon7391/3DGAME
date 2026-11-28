// 飛んでいる弾の粒の出し方（追加分。元の炎・魔法・冷気・聖・稲妻・闇は skill_trails.js）
//   どれも「1秒あたり何個」× 経過時間で出す（fps が違っても同じ見た目）。画質 high だけ（呼ぶ側で判定）
//   引数は skill_trails.js の STYLES と同じ：(P, pal, ax..az＝さっきの位置, bx..bz＝今の位置, fx・fz＝進む向き, s＝弾の大きさ, dt)
import { KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { scratchOpt } from './skill_style.js';

const o = scratchOpt();
const rnd = Math.random;
/** 爆発物の煙（弾の色に関係なく灰色。生まれたては火に照らされて少し暖かい） */
const SMOKE = makePalette(0xffe6c4, 0xcfc8bc, 0x8c8780, 0xb2aca4);

/** 経過時間 dt の間に rate 個/秒 出すときの数（端数は確率で） */
export const countFor = (rate, dt) => {
  const n = rate * dt;
  const f = Math.floor(n);
  return f + (rnd() < n - f ? 1 : 0);
};

export const MORE_STYLES = {
  // 毒：緑のしずくが垂れ、泡がはじけ、毒気がにじむ
  poison(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(20, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 0.6;
      o.acc = -9;
      o.stretch = 0.03;
      const e = 0.08 + rnd() * 0.06;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u - s * 0.3, az + (bz - az) * u,
        (rnd() - 0.5) * 0.8 - fx * 0.6, -0.3 - rnd() * 0.6, (rnd() - 0.5) * 0.8 - fz * 0.6, 0.5 + rnd() * 0.3, e, e * 0.7, pal, o);
    }
    n = countFor(10, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.ring;
      o.alpha = 1.1;
      o.drag = 1.5;
      o.acc = 0.8;
      P.emit(KIND.GLOW, ax + (bx - ax) * u + (rnd() - 0.5) * s, ay + (by - ay) * u + (rnd() - 0.3) * s, az + (bz - az) * u + (rnd() - 0.5) * s,
        (rnd() - 0.5) * 0.4, 0.3 + rnd() * 0.4, (rnd() - 0.5) * 0.4, 0.45 + rnd() * 0.3, s * 0.45, s * 1.1, pal, o);
    }
    n = countFor(16, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.wisp;
      o.alpha = 0.55;
      o.drag = 2;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (rnd() - 0.5) * 0.5, 0.15 + rnd() * 0.3, (rnd() - 0.5) * 0.5, 0.55 + rnd() * 0.3, s * 1.5, s * 3.0, pal, o);
    }
  },
  // 爆発物：灰色の煙が太く残る
  smoke(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    const n = countFor(30, dt);
    const k = Math.min(s, 0.45); // 大きな砲弾でも煙は太くしすぎない（自分や敵を隠さない）
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 1.8;
      o.acc = 0.5;
      o.alpha = 0.38;
      o.lit = 0.35;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u - fx * s * 0.6, ay + (by - ay) * u, az + (bz - az) * u - fz * s * 0.6,
        (rnd() - 0.5) * 0.6 - fx * 0.5, 0.3 + rnd() * 0.4, (rnd() - 0.5) * 0.6 - fz * 0.5, 0.8 + rnd() * 0.5, k * 0.6, k * 2.0, SMOKE, o);
    }
  },
  // 導火線：火花がはじけ、細い煙
  fuse(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(36, dt);
    for (let i = 0; i < n; i++) {
      o.reset();
      o.drag = 3;
      o.acc = -4;
      o.stretch = 0.04;
      o.flicker = 1;
      const v = 2 + rnd() * 3;
      P.emit(KIND.SPARK, bx, by + s * 1.3, bz, (rnd() - 0.5) * v, rnd() * v, (rnd() - 0.5) * v, 0.15 + rnd() * 0.15, 0.045, 0.02, pal, o);
    }
    n = countFor(12, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 1.5;
      o.acc = 0.6;
      o.alpha = 0.3;
      o.lit = 0.4;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u, ay + (by - ay) * u + s * 1.2, az + (bz - az) * u, 0, 0.5, 0, 0.6 + rnd() * 0.3, s * 0.4, s * 1.4, pal, o);
    }
  },
  // 水・薬：しずくが落ちて、細かい霧
  drip(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(22, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 0.4;
      o.acc = -11;
      o.stretch = 0.035;
      const e = 0.045 + rnd() * 0.03;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (rnd() - 0.5) * 1.2 - fx, rnd() * 0.6, (rnd() - 0.5) * 1.2 - fz, 0.4 + rnd() * 0.2, e, e * 0.8, pal, o);
    }
    n = countFor(14, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.soft;
      o.alpha = 0.35;
      o.drag = 2;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u, (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4, 0.3 + rnd() * 0.2, s * 1.1, s * 0.3, pal, o);
    }
  },
  // 音：音の輪が広がって消え、きらめきが散る
  music(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(7, dt);
    for (let i = 0; i < n; i++) {
      o.reset();
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.75;
      o.rot = 0;
      o.spin = 0;
      P.emit(KIND.GLOW, ax, ay, az, -fx * 0.6, 0, -fz * 0.6, 0.42, s * 1.0, s * 4.0, pal, o);
    }
    n = countFor(22, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 2;
      o.stretch = 0.01;
      o.flicker = 1;
      o.acc = 0.8;
      const e = 0.04 + rnd() * 0.03;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (rnd() - 0.5) * 1.6, rnd() * 1.2, (rnd() - 0.5) * 1.6, 0.45 + rnd() * 0.3, e, e * 0.4, pal, o);
    }
  },
  // きらめき（ハート・花・羽根）：小さな星がまたたいて残る
  sparkle(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    const n = countFor(18, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.star;
      o.alpha = 1.2;
      o.drag = 1.5;
      o.acc = -0.4;
      P.emit(KIND.GLOW, ax + (bx - ax) * u + (rnd() - 0.5) * s, ay + (by - ay) * u + (rnd() - 0.5) * s, az + (bz - az) * u + (rnd() - 0.5) * s,
        (rnd() - 0.5) * 0.6, (rnd() - 0.3) * 0.6, (rnd() - 0.5) * 0.6, 0.4 + rnd() * 0.3, s * 1.1, s * 0.2, pal, o);
    }
  },
  // 泡：小さな泡が浮かんでいく
  bubble(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    const n = countFor(16, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.85;
      o.drag = 1.2;
      o.acc = 0.9;
      const e = s * (0.3 + rnd() * 0.45);
      P.emit(KIND.GLOW, ax + (bx - ax) * u + (rnd() - 0.5) * s * 1.5, ay + (by - ay) * u + (rnd() - 0.5) * s, az + (bz - az) * u + (rnd() - 0.5) * s * 1.5,
        (rnd() - 0.5) * 0.5, 0.2 + rnd() * 0.4, (rnd() - 0.5) * 0.5, 0.6 + rnd() * 0.5, e, e * 1.15, pal, o);
    }
  },
  // 湯気（おにぎり）：白い湯気が昇り、米つぶがこぼれる
  steam(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(14, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 1.5;
      o.acc = 1.2;
      o.alpha = 0.3;
      o.lit = 0;
      P.emit(KIND.SMOKE, ax + (bx - ax) * u, ay + (by - ay) * u + s * 0.5, az + (bz - az) * u, (rnd() - 0.5) * 0.3, 0.5, (rnd() - 0.5) * 0.3, 0.6 + rnd() * 0.3, s * 0.4, s * 1.6, pal, o);
    }
    n = countFor(6, dt);
    for (let i = 0; i < n; i++) {
      o.reset();
      o.drag = 0.5;
      o.acc = -9;
      o.stretch = 0.01;
      P.emit(KIND.SPARK, bx, by, bz, (rnd() - 0.5) * 1.5, rnd(), (rnd() - 0.5) * 1.5, 0.4, 0.04, 0.035, pal, o);
    }
  },
  // 霊：ゆらぐ光がたなびく
  spirit(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    const n = countFor(26, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.wisp;
      o.alpha = 0.5;
      o.drag = 1.6;
      o.acc = 0.6;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u,
        (rnd() - 0.5) * 0.5 - fx * 0.4, 0.2 + rnd() * 0.3, (rnd() - 0.5) * 0.5 - fz * 0.4, 0.45 + rnd() * 0.25, s * 1.5, s * 0.6, pal, o);
    }
  },
  // お札：光る文字のかけら（小さな星）と温かい火の粉
  paper(P, pal, ax, ay, az, bx, by, bz, fx, fz, s, dt) {
    let n = countFor(14, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.tile = GLOW_TILE.star;
      o.alpha = 0.8;
      o.drag = 2;
      P.emit(KIND.GLOW, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u, (rnd() - 0.5) * 0.8, rnd() * 0.5, (rnd() - 0.5) * 0.8, 0.3 + rnd() * 0.2, s * 0.55, s * 0.1, pal, o);
    }
    n = countFor(12, dt);
    for (let i = 0; i < n; i++) {
      const u = rnd();
      o.reset();
      o.drag = 2.4;
      o.acc = 1;
      o.stretch = 0.015;
      o.flicker = 1;
      P.emit(KIND.SPARK, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u, (rnd() - 0.5) * 1.2, rnd() * 0.8, (rnd() - 0.5) * 1.2, 0.4, 0.035, 0.02, pal, o);
    }
  },
};
