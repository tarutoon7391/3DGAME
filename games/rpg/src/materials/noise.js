// 手続きテクスチャの道具（W2 材質担当）
// どれも「周期つき」（左右・上下の端がつながる）で、種つきの乱数を使う。Math.random は使わない
// （見た目の乱数の列をずらすと、ほかの担当の飾りの配置まで変わってしまうため）
// 配列は n×n の Float32Array（添字は y * n + x）。値はおおむね 0〜1

/** 種つきの乱数（mulberry32）。() => 0〜1 */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 格子点の乱数（0〜1）。同じ (ix, iy, seed) なら同じ値 */
export function hash(ix, iy, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i, p) => ((i % p) + p) % p;

/** 周期つきのグラディエントノイズ（パーリン）。横縦 p 個の格子。戻り値 0〜1（中心 0.5） */
export function perlin(n, p, seed = 0) {
  const gx = new Float32Array(p * p);
  const gy = new Float32Array(p * p);
  for (let j = 0; j < p; j++) {
    for (let i = 0; i < p; i++) {
      const a = hash(i, j, seed) * Math.PI * 2;
      gx[j * p + i] = Math.cos(a);
      gy[j * p + i] = Math.sin(a);
    }
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * p;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const v = fade(ty);
    const y0 = wrap(iy, p) * p;
    const y1 = wrap(iy + 1, p) * p;
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * p;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const u = fade(tx);
      const x0 = wrap(ix, p);
      const x1 = wrap(ix + 1, p);
      const a = gx[y0 + x0] * tx + gy[y0 + x0] * ty;
      const b = gx[y0 + x1] * (tx - 1) + gy[y0 + x1] * ty;
      const c = gx[y1 + x0] * tx + gy[y1 + x0] * (ty - 1);
      const d = gx[y1 + x1] * (tx - 1) + gy[y1 + x1] * (ty - 1);
      const ab = a + (b - a) * u;
      const cd = c + (d - c) * u;
      out[y * n + x] = 0.5 + (ab + (cd - ab) * v) * 0.75;
    }
  }
  return out;
}

/**
 * 周期つきの fBm（パーリンを細かさを変えて重ねる）。p は一番粗い格子の数。戻り値は 0〜1 に引き伸ばす
 * px・py を別々に渡すと縦横で細かさが違うノイズ（木目など）にできる → stretchFbm
 */
export function fbm(n, p, octaves = 4, seed = 0, gain = 0.5) {
  const out = new Float32Array(n * n);
  let amp = 1;
  let per = p;
  for (let o = 0; o < octaves; o++) {
    const layer = perlin(n, per, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += (layer[i] - 0.5) * amp;
    amp *= gain;
    per *= 2;
  }
  return normalize(out);
}

/** 縦横の細かさが違う fBm（px：横の格子数、py：縦の格子数）。木目・樹皮・地層など */
export function stretchFbm(n, px, py, octaves = 4, seed = 0, gain = 0.5) {
  const out = new Float32Array(n * n);
  let amp = 1;
  for (let o = 0; o < octaves; o++) {
    const k = 1 << o;
    const layer = perlin2(n, px * k, py * k, seed + o * 131);
    for (let i = 0; i < out.length; i++) out[i] += (layer[i] - 0.5) * amp;
    amp *= gain;
  }
  return normalize(out);
}

/** 横 px・縦 py の格子のパーリン（周期つき） */
export function perlin2(n, px, py, seed = 0) {
  const gx = new Float32Array(px * py);
  const gy = new Float32Array(px * py);
  for (let j = 0; j < py; j++) {
    for (let i = 0; i < px; i++) {
      const a = hash(i, j, seed) * Math.PI * 2;
      gx[j * px + i] = Math.cos(a);
      gy[j * px + i] = Math.sin(a);
    }
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * py;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const v = fade(ty);
    const y0 = wrap(iy, py) * px;
    const y1 = wrap(iy + 1, py) * px;
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * px;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const u = fade(tx);
      const x0 = wrap(ix, px);
      const x1 = wrap(ix + 1, px);
      const a = gx[y0 + x0] * tx + gy[y0 + x0] * ty;
      const b = gx[y0 + x1] * (tx - 1) + gy[y0 + x1] * ty;
      const c = gx[y1 + x0] * tx + gy[y1 + x0] * (ty - 1);
      const d = gx[y1 + x1] * (tx - 1) + gy[y1 + x1] * (ty - 1);
      const ab = a + (b - a) * u;
      const cd = c + (d - c) * u;
      out[y * n + x] = 0.5 + (ab + (cd - ab) * v) * 0.75;
    }
  }
  return out;
}

/**
 * 周期つきのセルノイズ（ウォーリー）。横縦 p 個のセルに1つずつ点を置く
 * 戻り値 { f1, f2, id }：f1・f2＝いちばん近い点・2番目の点までの距離（セル1つ＝1）、id＝いちばん近い点のセルの乱数（0〜1。石ごとの色むらに使う）
 * jitter：点のばらつき（0＝格子どおり、1＝セルの中で自由）
 */
export function worley(n, p, seed = 0, jitter = 1) {
  const px = new Float32Array(p * p);
  const py = new Float32Array(p * p);
  for (let j = 0; j < p; j++) {
    for (let i = 0; i < p; i++) {
      px[j * p + i] = 0.5 + (hash(i, j, seed) - 0.5) * jitter;
      py[j * p + i] = 0.5 + (hash(i, j, seed + 7) - 0.5) * jitter;
    }
  }
  const f1 = new Float32Array(n * n);
  const f2 = new Float32Array(n * n);
  const id = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * p;
    const cy = Math.floor(fy);
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * p;
      const cx = Math.floor(fx);
      let d1 = 9;
      let d2 = 9;
      let best = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const i = wrap(cx + ox, p);
          const j = wrap(cy + oy, p);
          const k = j * p + i;
          const dx = cx + ox + px[k] - fx;
          const dy = cy + oy + py[k] - fy;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = k;
          } else if (d < d2) d2 = d;
        }
      }
      const o = y * n + x;
      f1[o] = d1;
      f2[o] = d2;
      id[o] = hash(best % p, Math.floor(best / p), seed + 13);
    }
  }
  return { f1, f2, id };
}

/** 0〜1 に引き伸ばす（その場で書き換えて返す） */
export function normalize(a) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < lo) lo = a[i];
    if (a[i] > hi) hi = a[i];
  }
  const k = hi > lo ? 1 / (hi - lo) : 0;
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k;
  return a;
}

/** 周期つきのぼかし（箱フィルタを横・縦に。r ピクセル） */
export function blur(a, n, r = 1) {
  if (r <= 0) return a;
  const tmp = new Float32Array(n * n);
  const w = 1 / (2 * r + 1);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[y * n + wrap(x + k, n)];
      tmp[y * n + x] = s * w;
    }
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[wrap(y + k, n) * n + x];
      out[y * n + x] = s * w;
    }
  }
  return out;
}

/** 周期つきで (x, y)（ピクセル単位・小数可）の値を線形補間で読む。ゆがませ（ドメインワープ）に使う */
export function sample(a, n, x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = x - ix;
  const ty = y - iy;
  const x0 = wrap(ix, n);
  const x1 = wrap(ix + 1, n);
  const y0 = wrap(iy, n) * n;
  const y1 = wrap(iy + 1, n) * n;
  const top = a[y0 + x0] + (a[y0 + x1] - a[y0 + x0]) * tx;
  const bot = a[y1 + x0] + (a[y1 + x1] - a[y1 + x0]) * tx;
  return top + (bot - top) * ty;
}

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;

/** 全ピクセルに fn(x, y, i) を当てた新しい配列 */
export function field(n, fn) {
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = fn(x, y, y * n + x);
  return out;
}
