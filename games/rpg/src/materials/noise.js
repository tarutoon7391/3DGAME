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
  return perlin2(n, p, p, seed);
}

/**
 * 周期つきの fBm（パーリンを細かさを変えて重ねる）。p は一番粗い格子の数。戻り値は 0〜1 に引き伸ばす
 * px・py を別々に渡すと縦横で細かさが違うノイズ（木目など）にできる → stretchFbm
 */
export function fbm(n, p, octaves = 4, seed = 0, gain = 0.5) {
  // いちばん細かい重ねでも格子1つに 4 ピクセルあれば足りるので、粗いノイズは小さく作って引き伸ばす（作る時間を減らす）
  const finest = p * (1 << (octaves - 1));
  let r = 32;
  while (r < n && r < finest * 4) r *= 2;
  r = Math.min(r, n);
  const out = new Float32Array(r * r);
  let amp = 1;
  let per = p;
  for (let o = 0; o < octaves; o++) {
    const layer = perlin(r, per, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += (layer[i] - 0.5) * amp;
    amp *= gain;
    per *= 2;
  }
  normalize(out);
  return r === n ? out : upsample(out, r, n);
}

/** r×r の周期つきの配列を n×n に線形補間で引き伸ばす */
export function upsample(a, r, n) {
  const out = new Float32Array(n * n);
  const k = r / n;
  for (let y = 0; y < n; y++) {
    const fy = y * k;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const y0 = (iy % r) * r;
    const y1 = ((iy + 1) % r) * r;
    for (let x = 0; x < n; x++) {
      const fx = x * k;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const x0 = ix % r;
      const x1 = (ix + 1) % r;
      const top = a[y0 + x0] + (a[y0 + x1] - a[y0 + x0]) * tx;
      const bot = a[y1 + x0] + (a[y1 + x1] - a[y1 + x0]) * tx;
      out[y * n + x] = top + (bot - top) * ty;
    }
  }
  return out;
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
  // 横方向の値は行によらないので先に表にしておく（速くするため）
  const X0 = new Int32Array(n);
  const X1 = new Int32Array(n);
  const TX = new Float32Array(n);
  const U = new Float32Array(n);
  for (let x = 0; x < n; x++) {
    const fx = (x / n) * px;
    const ix = Math.floor(fx);
    TX[x] = fx - ix;
    U[x] = fade(fx - ix);
    X0[x] = wrap(ix, px);
    X1[x] = wrap(ix + 1, px);
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * py;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const ty1 = ty - 1;
    const v = fade(ty);
    const y0 = wrap(iy, py) * px;
    const y1 = wrap(iy + 1, py) * px;
    const row = y * n;
    for (let x = 0; x < n; x++) {
      const tx = TX[x];
      const tx1 = tx - 1;
      const a0 = y0 + X0[x];
      const b0 = y0 + X1[x];
      const c0 = y1 + X0[x];
      const d0 = y1 + X1[x];
      const a = gx[a0] * tx + gy[a0] * ty;
      const b = gx[b0] * tx1 + gy[b0] * ty;
      const c = gx[c0] * tx + gy[c0] * ty1;
      const d = gx[d0] * tx1 + gy[d0] * ty1;
      const u = U[x];
      const ab = a + (b - a) * u;
      const cd = c + (d - c) * u;
      out[row + x] = 0.5 + (ab + (cd - ab) * v) * 0.75;
    }
  }
  return out;
}

/**
 * 周期つきのセルノイズ（ウォーリー）。横縦 p 個のセルに1つずつ点を置く
 * 戻り値 { f1, f2, id }：f1・f2＝いちばん近い点・2番目の点までの距離（セル1つ＝1）、id＝いちばん近い点のセルの乱数（0〜1。石ごとの色むらに使う）
 * jitter：点のばらつき（0＝格子どおり、1＝セルの中で自由）
 * vec：true のとき dx・dy（いちばん近い点からこのピクセルへのずれ。セル1つ＝1）も返す（岩の面の傾きなどに使う）
 * wx・wy・wk：読む位置をずらす（ドメインワープ。wx・wy は 0〜1 の配列、wk はずらす幅のピクセル数）。セルの形がゆがむ
 */
export function worley(n, p, seed = 0, jitter = 1, vec = false, wx = null, wy = null, wk = 0) {
  const px = new Float32Array(p * p);
  const py = new Float32Array(p * p);
  const ids = new Float32Array(p * p);
  for (let j = 0; j < p; j++) {
    for (let i = 0; i < p; i++) {
      px[j * p + i] = 0.5 + (hash(i, j, seed) - 0.5) * jitter;
      py[j * p + i] = 0.5 + (hash(i, j, seed + 7) - 0.5) * jitter;
      ids[j * p + i] = hash(i, j, seed + 13);
    }
  }
  const f1 = new Float32Array(n * n);
  const f2 = new Float32Array(n * n);
  const id = new Float32Array(n * n);
  const vx = vec ? new Float32Array(n * n) : null;
  const vy = vec ? new Float32Array(n * n) : null;
  const k = p / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let fx = x * k;
      let fy = y * k;
      if (wx) {
        const o = y * n + x;
        fx += (wx[o] - 0.5) * wk * k;
        fy += (wy[o] - 0.5) * wk * k;
        fx -= Math.floor(fx / p) * p;
        fy -= Math.floor(fy / p) * p;
      }
      const cx = Math.floor(fx);
      const cy = Math.floor(fy);
      let d1 = 81;
      let d2 = 81;
      let best = 0;
      let bx = 0;
      let by = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const j = cy + oy;
        const jw = (j < 0 ? j + p : j >= p ? j - p : j) * p;
        for (let ox = -1; ox <= 1; ox++) {
          const i = cx + ox;
          const kk = jw + (i < 0 ? i + p : i >= p ? i - p : i);
          const dx = i + px[kk] - fx;
          const dy = j + py[kk] - fy;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = kk;
            bx = dx;
            by = dy;
          } else if (d < d2) d2 = d;
        }
      }
      const o = y * n + x;
      f1[o] = Math.sqrt(d1);
      f2[o] = Math.sqrt(d2);
      id[o] = ids[best];
      if (vec) {
        vx[o] = -bx;
        vy[o] = -by;
      }
    }
  }
  return vec ? { f1, f2, id, dx: vx, dy: vy } : { f1, f2, id };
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
    const row = y * n;
    // 行ごとに足し続ける（端は反対側へ回り込む）
    let s = 0;
    for (let k = -r; k <= r; k++) s += a[row + wrap(k, n)];
    for (let x = 0; x < n; x++) {
      tmp[row + x] = s * w;
      s += a[row + wrap(x + r + 1, n)] - a[row + wrap(x - r, n)];
    }
  }
  const out = new Float32Array(n * n);
  for (let x = 0; x < n; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[wrap(k, n) * n + x];
    for (let y = 0; y < n; y++) {
      out[y * n + x] = s * w;
      s += tmp[wrap(y + r + 1, n) * n + x] - tmp[wrap(y - r, n) * n + x];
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

/**
 * 周期つきの「はんこ」：中心 (cx, cy)・半径 rx（長さ方向）× ry（幅方向）・向き a（ラジアン）の楕円の内側の各ピクセルに
 * fn(i, u, v, d) を呼ぶ。u＝長さ方向の位置（-1〜1）、v＝幅方向の位置（-1〜1）、d＝中心からの距離の2乗（0〜1）。
 * 端からはみ出した分は反対側に回り込む（葉・草の葉先・小石・はがれなどを散らすのに使う）
 */
export function stamp(n, cx, cy, rx, ry, a, fn) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const hx = Math.sqrt(rx * rx * c * c + ry * ry * s * s);
  const hy = Math.sqrt(rx * rx * s * s + ry * ry * c * c);
  const x0 = Math.floor(cx - hx);
  const x1 = Math.ceil(cx + hx);
  const y0 = Math.floor(cy - hy);
  const y1 = Math.ceil(cy + hy);
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = wrap(y, n) * n;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const u = (dx * c + dy * s) / rx;
      const v = (dy * c - dx * s) / ry;
      const d = u * u + v * v;
      if (d > 1) continue;
      fn(row + wrap(x, n), u, v, d);
    }
  }
}

/**
 * ひび：乱数で歩く折れ線を何本も描く（ときどき枝分かれ・先ほど細い）。戻り値は 0〜1（1＝ひびの中心）の配列
 * count：本数、len：長さ [最小, 最大]（ピクセル）、width：太さ（ピクセル）、wiggle：曲がりやすさ、branch：1歩ごとの枝分かれの確率
 * （ノイズの等高線で作るひびは輪になって不自然なので、石・岩・床のひびはこちらを使う）
 */
export function cracks(n, seed, { count = 20, len = [30, 120], width = 1.2, wiggle = 0.3, kink = 0.06, branch = 0.03 } = {}) {
  const R = rng(seed);
  const out = new Float32Array(n * n);
  const walk = (x, y, a, L, w, depth) => {
    for (let s = 0; s < L; s++) {
      a += (R() - 0.5) * wiggle;
      if (R() < kink) a += (R() - 0.5) * 1.6; // ときどき折れ曲がる
      x += Math.cos(a);
      y += Math.sin(a);
      const ww = w * (1 - (s / L) * 0.7) + 0.35;
      stamp(n, x, y, ww, ww, 0, (i, u, v, d) => {
        const val = 1 - d;
        if (val > out[i]) out[i] = val;
      });
      if (depth < 2 && R() < branch) walk(x, y, a + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.8), L * (0.25 + R() * 0.4), w * 0.7, depth + 1);
    }
  };
  for (let c = 0; c < count; c++) walk(R() * n, R() * n, R() * Math.PI * 2, len[0] + R() * (len[1] - len[0]), width, 0);
  return out;
}

/**
 * まばらな穴（気泡・すり減った小穴）：セルノイズの点のうち rate の割合だけに、半径 r（セル1つ＝1）の穴を置く。0〜1（1＝穴の中心）
 */
export function pits(n, p, seed, rate = 0.35, r = 0.2) {
  const w = worley(n, p, seed, 1);
  const out = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (w.id[i] > rate) continue;
    const rr = r * (0.5 + w.id[i] / rate);
    out[i] = 1 - smoothstep(0, rr, w.f1[i]);
  }
  return out;
}

/** 尾根のノイズ：値が 0.5 を横切る所が細い線になる（ひび・割れ目・木目の筋）。w＝線の太さ（値の幅） */
export function ridge(a, w) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = 1 - smoothstep(0, w, Math.abs(a[i] - 0.5));
  return out;
}

/**
 * ゆがませ（ドメインワープ）：配列 a を、ずらし wx・wy（ピクセル単位の配列）だけずらして読み直す。
 * まっすぐな線（ひび・目地）を自然にうねらせるのに使う
 */
export function warp(a, n, wx, wy, k = 1) {
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      out[i] = sample(a, n, x + (wx[i] - 0.5) * k, y + (wy[i] - 0.5) * k);
    }
  }
  return out;
}
