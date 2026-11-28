// 銃の技の見た目（レシピの muzzle・gunsmoke・glint・tracers・tracer から。src/skillvis.js）。どれも GPU の粒だけ（tracer だけ帯の材質1つ）
//   muzzle   … 銃口の火：白熱の十字の星＋照り返しの光＋前へ吹き出す炎の舌（進む向きに伸びる粒）と横へ割れる小さな炎
//              ＋前へ飛ぶ火花＋（high）薬莢と硝煙。大きな銃（size 1.8 以上）は空気の輪がはじけ、足元の土ぼこりが舞う
//              n・every で連射（その時その時の位置と向きで出す。二丁持ちは左右交互）
//   gunsmoke … 撃ったあとの硝煙（銃口から前へ流れて昇り、ほどけて消える）
//   glint    … 照準・溜めの光（スコープがきらっと光る横長の光と十字の星、絞られていく輪）
//   tracers  … 弾の雨：空から斜めに降る曳光弾の光の線と、着弾の小さな光・土煙（時刻をずらして一度に出す）
//   tracer   … 狙撃の弾道：銃口から相手まで一瞬で走る細い光の線と、残って広がる弾道の煙（high）
// 色を渡すとその色の光（レーザー・魔法の銃）、渡さないと火薬の色
// 1発あたりの粒は high で約 16、low で約 7（描画は粒全部で1回のまま）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, fixedPal, scratchOpt, randDir } from './skill_style.js';

const o = scratchOpt();
const dir = [0, 0, 0];
const at = { x: 0, y: 0, z: 0, s: 1, fx: 0, fz: 1, rx: 1, rz: 0 };

const GUNFIRE = 0xffb74d; // 火薬の光の色（地面の照り返し）
// 銃口の場所の既定（右手の銃を前へ構えた先）。後ろからのカメラで頭に隠れないよう、少し右・少し前
const SIDE = -0.42;
const REACH = 1.15;
const firePal = () => fixedPal('gunfire2', 0xfffbe6, 0xffc65a, 0xd2560c, 0x2b2522);
const smokePal = () => fixedPal('gunsmoke3', 0xffffff, 0xe9e3da, 0x8a847c, 0xc9c3ba);
const brassPal = () => fixedPal('brass', 0xfff4c0, 0xffc659, 0x8a5a10);
const dustPal = () => fixedPal('dust', 0xfff8ee, 0xb3a593, 0x5d5248, 0x9a8e7f);

/** core：{ game, kit（kit_burst.js）, add（skillfx.js の add）, streak（kit_prims.js） } */
export function createGunKit({ game, kit, add, streak }) {
  const P = () => skillParticles(game.scene);

  /** 銃口の位置と向きを at に入れる。side：横のずれ（負で右手）、一人称の自分は目の前の少し先・小さく */
  function aimAt(p, yaw, side = -0.3, reach = 0.95, y = 1.3) {
    const fpsSelf = p === game.me?.() && p.hideBody;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const r = reach + (fpsSelf ? 0.55 : 0);
    const sd = fpsSelf ? side * 0.8 : side;
    at.fx = s;
    at.fz = c;
    at.rx = c; // 左向き（右手は負）
    at.rz = -s;
    at.x = p.pos.x + s * r + c * sd;
    at.z = p.pos.z + c * r - s * sd;
    at.y = (fpsSelf ? y - 0.12 : y) + (p.model?.root?.position.y || 0);
    at.s = fpsSelf ? 0.55 : 1;
    return at;
  }

  /** 1発分の銃口の火（at の位置・向き）。size：大きさ、color：光の色（省略で火薬）、casing：薬莢、smoke：煙の数 */
  function blast(size, color, casing, smoke, side) {
    const p = P();
    const hi = isHigh();
    const s = size * at.s;
    const pal = color != null ? fxStyle(color).pal : firePal();
    const { x, y, z, fx, fz } = at;
    const heavy = size >= 1.8;
    // 白熱の芯：十字の星（光のにじみを超える明るさ）と、まわりの照り返しの光・地面の照り返し
    // 光はカメラ側へ大きく寄せる（後ろからのカメラで、前に構えた銃口が撃った人の頭に隠れないように）
    o.reset();
    o.tile = GLOW_TILE.star;
    o.alpha = 1;
    o.pull = 0.9;
    o.rot = Math.random() * 1.5;
    o.spin = 0;
    p.emit(KIND.GLOW, x + fx * 0.2 * s, y, z + fz * 0.2 * s, 0, 0, 0, 0.07 + 0.015 * s, s * 0.5, s * 2.0, pal, o);
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.65;
    o.pull = 0.75;
    o.rot = 0;
    p.emit(KIND.GLOW, x + fx * 0.3 * s, y, z + fz * 0.3 * s, 0, 0, 0, 0.1 + 0.02 * s, s * 0.6, s * 1.6, pal, o);
    o.tile = GLOW_TILE.flare;
    o.alpha = 0.85;
    o.pull = 0.9;
    o.rot = Math.random() * 0.4 - 0.2; // 横に走る光の筋（レンズの光）
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, 0.06 + 0.015 * s, s * 0.6, s * 2.8, pal, o);
    kit.groundGlow(x + fx * 0.5 * s, z + fz * 0.5 * s, 0.9 * s, color ?? GUNFIRE, 0.14, 0.4);
    // 前へ吹き出す炎の舌：速く進む粒は画面の上で進む向きに伸びる（向きのそろった銃口の炎になる）
    const nt = hi ? 5 : 3;
    for (let i = 0; i < nt; i++) {
      randDir(dir, 0);
      const k = i === 0 ? 0 : 0.22;
      const sp = (16 + Math.random() * 10) * Math.min(1.9, 0.75 + 0.3 * s);
      o.reset();
      o.drag = 16;
      o.stretch = 0.02;
      o.flicker = 0;
      o.alpha = 1;
      p.emit(KIND.SPARK, x, y, z, (fx + dir[0] * k) * sp, dir[1] * k * sp, (fz + dir[2] * k) * sp, 0.07 + Math.random() * 0.03, s * 0.2, s * 0.12, pal, o);
    }
    // 横へ割れる小さな炎（左右）と、前に広がる熱い炎のかたまり
    if (hi) {
      for (const sd of [-1, 1]) {
        o.reset();
        o.drag = 18;
        o.stretch = 0.018;
        o.alpha = 0.9;
        const sp = 9 * Math.min(1.8, 0.7 + 0.3 * s);
        p.emit(KIND.SPARK, x + fx * 0.1, y, z + fz * 0.1, (at.rx * sd * 0.9 + fx * 0.45) * sp, 0.15 * sp, (at.rz * sd * 0.9 + fz * 0.45) * sp, 0.06, s * 0.13, s * 0.08, pal, o);
      }
    }
    const nf = hi ? (heavy ? 4 : 2) : 1;
    for (let i = 0; i < nf; i++) {
      randDir(dir, 0);
      const sp = (7 + i * 2.5 + Math.random() * 2) * Math.min(1.8, 0.7 + 0.3 * s);
      o.reset();
      o.drag = 12;
      o.acc = 1;
      o.alpha = 0.95;
      o.heat = 0.7;
      o.occl = 0;
      o.fadeIn = 0.01;
      p.emit(KIND.FIRE, x + fx * 0.25 * s, y, z + fz * 0.25 * s, (fx + dir[0] * 0.25) * sp, dir[1] * 0.25 * sp, (fz + dir[2] * 0.25) * sp, 0.08 + i * 0.02, s * 0.18, s * (0.42 + i * 0.05), pal, o);
    }
    // 前へ飛ぶ火花
    if (hi) {
      for (let i = 0; i < 4; i++) {
        randDir(dir, 0.1);
        const sp = 11 + Math.random() * 9;
        o.reset();
        o.drag = 5;
        o.acc = -5;
        o.stretch = 0.03;
        o.flicker = 0.3;
        p.emit(KIND.SPARK, x, y, z, (fx + dir[0] * 0.4) * sp, (dir[1] * 0.4 + 0.08) * sp, (fz + dir[2] * 0.4) * sp, 0.14 + Math.random() * 0.12, 0.05 * s, 0.03 * s, pal, o);
      }
    }
    // 大きな銃：空気の輪がはじけ、足元の土ぼこりが低く広がる
    if (heavy) {
      o.reset();
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.55;
      o.rot = 0;
      o.spin = 0;
      o.pull = 0.2;
      p.emit(KIND.GLOW, x + fx * 0.5 * s, y, z + fz * 0.5 * s, fx * 2, 0, fz * 2, 0.22, s * 0.35, s * 2.0, pal, o);
      kit.groundRing(x - fx * 0.6, z - fz * 0.6, 0.9 * s, 0xd7c4a8, 0.35, 0.45);
      if (hi) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
          o.reset();
          o.drag = 3;
          o.acc = 0.3;
          o.alpha = 0.3;
          o.lit = 0;
          o.fadeIn = 0.1;
          const sp = 2.2 + Math.random() * 1.6;
          p.emit(KIND.SMOKE, x - fx * 0.6 + Math.sin(a) * 0.4, 0.3, z - fz * 0.6 + Math.cos(a) * 0.4, Math.sin(a) * sp, 0.35, Math.cos(a) * sp, 0.7 + Math.random() * 0.3, 0.35 * s, 0.9 * s, dustPal(), o);
        }
      }
    }
    // 薬莢：右上へはじき出されて落ちる（光る真鍮の点）
    if (casing && hi) {
      const sd = side < 0 ? -1 : 1;
      o.reset();
      o.drag = 1;
      o.acc = -12;
      o.stretch = 0.01;
      o.flicker = 0.6;
      const sp = 2.6 + Math.random() * 1.2;
      p.emit(KIND.SPARK, x - fx * 0.3, y + 0.05, z - fz * 0.3, (at.rx * sd + fx * -0.2) * sp, 3 + Math.random(), (at.rz * sd + fz * -0.2) * sp, 0.5, 0.05, 0.04, brassPal(), o);
    }
    if (smoke > 0) smokeAt(x + fx * 0.4 * s, y, z + fz * 0.4 * s, smoke, 0.42 * at.s * Math.min(2.2, Math.max(0.8, size)), 0.3, 1.1);
  }

  /** 硝煙：銃口の前から前へ流れて昇り、ふくらみながらほどける（high だけ。low は出さない） */
  function smokeAt(x, y, z, n, size, alpha, life) {
    kit.smoke(x, y, z, smokePal(), n, size, { speed: 1.1, vx: at.fx * 1.5, vz: at.fz * 1.5, vy: 0.55, alpha, life, lit: 0.25, drag: 1.8, acc: 0.6, spread: 0.06 });
  }

  /**
   * 銃口の火。opt：{ yaw, size, color, n 連射の数, every 間隔（秒）, dual 二丁持ち（左右交互）, casing 薬莢, smoke 煙（数）, smokeEvery 何発ごとに煙, side, reach, y }
   */
  function muzzle(p, opt = {}) {
    const n = opt.n ?? 1;
    const size = opt.size ?? 1;
    const shot = (i) => {
      const side = opt.dual && i % 2 ? -(opt.side ?? SIDE) : opt.side ?? SIDE;
      // 大きな銃は銃身が長いので、火は少し先に（撃った人の体に重ならない）
      aimAt(p, opt.follow === false ? opt.yaw ?? p.yaw : n > 1 ? p.yaw : opt.yaw ?? p.yaw, side, (opt.reach ?? REACH) + (size >= 1.8 ? 0.35 : 0), opt.y ?? 1.3);
      const every = opt.smokeEvery ?? 3;
      blast(size, opt.color, opt.casing !== false, i % every === every - 1 || i === n - 1 ? opt.smoke ?? 1 : 0, side);
    };
    if (n <= 1) {
      shot(0);
      return;
    }
    // 連射：時計を持った空の演出で、決まった時刻ごとに1発（その時の位置と向き）
    const every = opt.every ?? 0.1;
    let i = 0;
    add(new THREE.Group(), n * every + 0.02, (k) => {
      const t = k * (n * every + 0.02);
      while (i < n && t >= i * every) shot(i++);
    }, []);
  }

  /** 硝煙（撃ったあと銃口から前へ流れて昇る）。n：かたまりの数 */
  function gunsmoke(p, opt = {}) {
    aimAt(p, opt.yaw ?? p.yaw, opt.side ?? SIDE, opt.reach ?? REACH + 0.1, opt.y ?? 1.3);
    smokeAt(at.x, at.y, at.z, opt.n ?? 5, (opt.size ?? 0.9) * 1.1 * at.s, opt.alpha ?? 0.36, opt.life ?? 1.5);
  }

  /** 照準・溜めの光（横長の光の筋と十字の星）。(x,y,z) に出す。size：大きさ、dur：長さ */
  function glintAt(x, y, z, color, size = 1.6, dur = 0.4) {
    const p = P();
    const pal = fxStyle(color).pal;
    o.reset();
    o.tile = GLOW_TILE.flare;
    o.alpha = 1;
    o.pull = 0.6;
    o.rot = 0;
    o.spin = 0;
    o.fadeIn = 0.25;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur, size * 0.6, size * 2.8, pal, o);
    o.tile = GLOW_TILE.star;
    o.alpha = 1;
    o.rot = 0.4;
    o.spin = 2;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * 0.9, size * 0.35, size * 1.3, pal, o);
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.5;
    o.spin = 0;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur, size * 0.5, size * 1.2, pal, o);
    o.tile = GLOW_TILE.ring;
    o.alpha = 0.6;
    o.fadeIn = 0;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * 0.7, size * 1.6, size * 0.3, pal, o); // 縮んでいく輪（狙いが絞られる）
  }
  /** 銃の照準の光（スコープのあたり） */
  function glint(p, opt = {}) {
    aimAt(p, opt.yaw ?? p.yaw, opt.side ?? -0.22, opt.reach ?? 0.55, opt.y ?? 1.5);
    glintAt(at.x, at.y, at.z, opt.color ?? 0xe8f5e9, (opt.size ?? 1.4) * at.s, opt.dur ?? 0.45);
  }

  /** 狙撃の弾道：銃口から (tx,tz) まで細い光の線が一瞬で走り、弾道に煙が残る（high） */
  function tracer(p, tx, tz, color, opt = {}) {
    aimAt(p, opt.yaw ?? p.yaw, opt.side ?? SIDE, opt.reach ?? REACH + 0.15, opt.y ?? 1.3);
    const { x, y, z } = at;
    const len = Math.hypot(tx - x, tz - z);
    if (len < 1) return;
    streak?.(x, z, tx, tz, opt.w ?? 0.28, color ?? 0xfff3d6, opt.dur ?? 0.45, y, { flash: false, even: true });
    if (!isHigh()) return;
    const pp = P();
    const pal = smokePal();
    const dx = (tx - x) / len;
    const dz = (tz - z) / len;
    // 弾道に残る煙の筋（ゆっくりふくらんで消える）
    const n = Math.min(20, Math.round(len * 1.2));
    for (let i = 0; i < n; i++) {
      const t = (i + Math.random()) / n;
      o.reset();
      o.drag = 2;
      o.acc = 0.25;
      o.alpha = 0.3;
      o.lit = 0;
      o.fadeIn = 0.12;
      o.delay = t * 0.05;
      randDir(dir, 0);
      pp.emit(KIND.SMOKE, x + dx * len * t, y, z + dz * len * t, dir[0] * 0.35, 0.12 + dir[1] * 0.15, dir[2] * 0.35, 1.0 + Math.random() * 0.5, 0.2, 0.65, pal, o);
    }
  }

  /**
   * 弾の雨：(x,z) の半径 r に、dur 秒のあいだに n 発。空から斜めに降る光の線（曳光弾）と着弾の光・土煙
   * opt：{ h 降り始める高さ, speed, size, tilt 斜め（m／m）, from 降ってくる向き（ラジアン） }
   */
  function tracers(x, z, r, color, n, dur, opt = {}) {
    const p = P();
    const hi = isHigh();
    const pal = color != null ? fxStyle(color).pal : firePal();
    const h = opt.h ?? 9;
    const sp = opt.speed ?? 70;
    const from = opt.from ?? Math.random() * Math.PI * 2;
    const tilt = opt.tilt ?? 0.45;
    const cnt = hi ? n : Math.ceil(n * 0.5);
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r * Math.sqrt(Math.random());
      const tx = x + Math.sin(a) * rr;
      const tz = z + Math.cos(a) * rr;
      const fa = from + (Math.random() - 0.5) * 0.5;
      const sx = tx + Math.sin(fa) * h * tilt;
      const sz = tz + Math.cos(fa) * h * tilt;
      const dx = tx - sx;
      const dy = -h;
      const dz = tz - sz;
      const L = Math.hypot(dx, dy, dz);
      const T = L / sp;
      const delay = (i / cnt) * dur + Math.random() * (dur / cnt);
      o.reset();
      o.delay = delay;
      o.stretch = 0.016;
      o.flicker = 0;
      p.emit(KIND.SPARK, sx, h, sz, (dx / L) * sp, (dy / L) * sp, (dz / L) * sp, T, opt.size ?? 0.09, (opt.size ?? 0.09) * 0.8, pal, o);
      // 着弾：小さな光と火花、（high）土煙
      o.reset();
      o.delay = delay + T;
      o.tile = GLOW_TILE.star;
      o.alpha = 0.95;
      o.pull = 0.3;
      p.emit(KIND.GLOW, tx, 0.25, tz, 0, 0, 0, 0.14, 0.4, 1.2, pal, o);
      if (hi) {
        for (let k = 0; k < 2; k++) {
          randDir(dir, 0.7);
          o.reset();
          o.delay = delay + T;
          o.drag = 3;
          o.acc = -10;
          o.stretch = 0.03;
          const s2 = 4 + Math.random() * 4;
          p.emit(KIND.SPARK, tx, 0.15, tz, dir[0] * s2, Math.abs(dir[1]) * s2, dir[2] * s2, 0.2 + Math.random() * 0.15, 0.05, 0.03, pal, o);
        }
        o.reset();
        o.delay = delay + T;
        o.drag = 2.5;
        o.acc = 0.4;
        o.alpha = 0.35;
        o.lit = 0;
        o.fadeIn = 0.1;
        p.emit(KIND.SMOKE, tx, 0.25, tz, (Math.random() - 0.5) * 0.8, 0.6, (Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 0.3, 0.25, 0.8, dustPal(), o);
      }
    }
  }

  return { muzzle, gunsmoke, glint, glintAt, tracers, tracer, aimAt };
}
