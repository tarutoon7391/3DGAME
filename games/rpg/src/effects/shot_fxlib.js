// 弾の演出（effects/shot_fx.js）の下ごしらえ：筋の色・撃った人と当たった相手の探し方・弾のまわりを走る稲妻
//   どれも毎フレーム呼ばれるので new しない（色は Map で使い回す）
import { shotCtx, S } from './shot_track.js';
import { glowHex } from './shot_family.js';
import { linCol } from './shot_ribbon.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 乱数の代わりの決まった値（n → 0..1）。毎フレーム同じ値になるので稲妻の形を時刻で切り替えられる */
export const hash = (n) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** 暗い色（闇の尾）：色相はそのままで暗く */
const darkCache = new Map();
export function darkCol(hex) {
  let c = darkCache.get(hex);
  if (!c) {
    const g = linCol(hex);
    c = [g[0] * 0.18 + 0.02, g[1] * 0.12 + 0.01, g[2] * 0.22 + 0.03];
    darkCache.set(hex, c);
  }
  return c;
}

/** 筋の色：0 光る色・1 銃（暖かい白）・2 うすい（矢・投げ物の空気の筋） */
const tintCache = new Map();
export function tracerCol(hex, tint) {
  const key = hex * 4 + tint;
  let c = tintCache.get(key);
  if (!c) {
    if (tint === 2) {
      const g = linCol(glowHex(hex));
      c = [0.55 + g[0] * 0.45, 0.55 + g[1] * 0.45, 0.55 + g[2] * 0.45];
    } else c = linCol(glowHex(hex, tint === 1 ? 0.4 : 0));
    tintCache.set(key, c);
  }
  return c;
}

/** 筋の色の種類（型の tr[5]。省略時は系統から） */
export const tintOf = (P) => P.tr[5] ?? (P.fam === 'gun' ? 1 : P.fam === 'magic' ? 0 : 2);

/** 撃った人を探す：弾の後ろ（0.4〜5m）で、進む線のすぐ横にいるプレイヤー */
export function findOwner(x, z, fx, fz) {
  const ps = shotCtx.game?.players;
  if (!ps) return null;
  let best = null;
  let bd = 0.7;
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    if (!p?.pos) continue;
    const dx = x - p.pos.x;
    const dz = z - p.pos.z;
    const along = dx * fx + dz * fz;
    if (along < 0.4 || along > 5) continue;
    const lat = Math.abs(dx * fz - dz * fx);
    if (lat < bd) {
      bd = lat;
      best = p;
    }
  }
  return best;
}

/** (x,z) の r 以内の攻撃対象（雑魚・戦っているボス）。いなければ null */
export function nearTarget(x, z, r) {
  const g = shotCtx.game;
  const es = g?.enemies?.list;
  if (es) {
    for (let k = 0; k < es.length; k++) {
      const e = es[k];
      if (e.alive && (e.pos.x - x) ** 2 + (e.pos.z - z) ** 2 < (e.radius + r) ** 2) return e;
    }
  }
  const bs = g?.bosses;
  if (bs) {
    for (let k = 0; k < bs.length; k++) {
      const e = bs[k];
      if (e.active && e.alive && !e.hidden && (e.pos.x - x) ** 2 + (e.pos.z - z) ** 2 < (e.radius + r) ** 2) return e;
    }
  }
  return null;
}

/** 稲妻の弾：まわりに n 本のぎざぎざ、後ろに1本の本体（形は毎秒 22 回切り替わる）。R：帯の仕組み（shot_ribbon.js） */
export function drawArcs(R, f, b, x, y, z, fx, fz, age, color, sm, n) {
  const q = Math.floor(age * 22);
  const seed = f[b + S.SEED] * 977 + q * 7.31;
  const col = linCol(glowHex(color));
  for (let k = 0; k < n; k++) {
    let dx = hash(seed + k * 3.1) - 0.5;
    let dy = hash(seed + k * 5.7) - 0.5;
    let dz = hash(seed + k * 9.3) - 0.5;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const len = (0.9 + hash(seed + k * 1.7) * 0.8) * sm;
    let px = x + dx * 0.12;
    let py = y + dy * 0.12;
    let pz = z + dz * 0.12;
    for (let s = 1; s <= 3; s++) {
      const t = (s / 3) * len;
      const j = 0.3 * (s < 3 ? 1 : 0.5);
      const qx = x + dx * t + (hash(seed + k * 11 + s) - 0.5) * j;
      const qy = y + dy * t + (hash(seed + k * 13 + s) - 0.5) * j;
      const qz = z + dz * t + (hash(seed + k * 17 + s) - 0.5) * j;
      R.line(px, py, pz, qx, qy, qz, 0.075, 0.05, col, 2.6, 1, 0.8 - s * 0.15, 0.55, 0);
      px = qx;
      py = qy;
      pz = qz;
    }
  }
  // 本体：後ろへ伸びるぎざぎざ（飛んだ距離まで）
  const L = Math.min(2.8 * Math.sqrt(sm), f[b + S.DIST]);
  let px = x;
  let py = y;
  let pz = z;
  const rx = -fz;
  const rz = fx;
  for (let s = 1; s <= 4; s++) {
    const t = (s / 4) * L;
    const side = (hash(seed + 31 + s) - 0.5) * 0.55;
    const up = (hash(seed + 37 + s) - 0.5) * 0.4;
    const qx = x - fx * t + rx * side;
    const qy = y + up;
    const qz = z - fz * t + rz * side;
    R.line(px, py, pz, qx, qy, qz, 0.1, 0.06, col, 2.6, 1 - (s - 1) * 0.22, 0.85 - s * 0.2, 0.5, 0);
    px = qx;
    py = qy;
    pz = qz;
  }
}
