// ワールドの質感の種類（W2 材質担当）その3：木の板・布・氷・雪・大理石・雲・金属・結晶・惑星・汎用のざらつき
// 説明は surface.js の defineSurface。scale は「1m あたりの繰り返し回数」
import { defineSurface } from './surface.js';
import { fbm, worley, field, blur, smoothstep, clamp01, rng, stretchFbm, ridge, warp, hash, cracks, pits } from './noise.js';

function meanOne(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const k = a.length / Math.max(1e-6, s);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

/** 層をまとめて転置する（縦の板 → 横の板） */
function transpose(L, n) {
  for (const key of Object.keys(L)) {
    const a = L[key];
    if (!(a instanceof Float32Array)) continue;
    const b = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) b[x * n + y] = a[y * n + x];
    L[key] = b;
  }
  return L;
}

/**
 * 木の板：縦に並ぶ板（幅 o.w ピクセル）、板ごとに色・木目のずれ・節。o.bands：鉄の帯の位置（0〜1 の高さの組）と鋲。
 * mask＝鉄の帯と鋲（材質の tint を鉄の色に、maskMetal で金属に）。o.gap：板の継ぎ目の幅（0 で一本の木）
 */
function plankGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  const grain = stretchFbm(n, 7, 1, 4, o.seed + 1); // 横にゆっくり変わり、縦に長い（年輪の縞の元）
  const fiber = stretchFbm(n, 96, 3, 2, o.seed + 2); // 細い繊維
  const mott = fbm(n, 6, 4, o.seed + 3);
  const scuff = fbm(n, 24, 3, o.seed + 4);
  const knots = worley(n, 4, o.seed + 5, 1);
  const cuts = o.gap > 0 ? (() => { const off = R() * n; return [0, ...splitCuts(R, n, o.w[0] * k, o.w[1] * k)].map((c) => c + off); })() : null;
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  // 段ごとの鉄の帯（0〜1）と、その帯の中心の高さ（鋲の位置）
  const bandOf = new Float32Array(n);
  const bandMid = new Float32Array(n);
  for (let y = 0; y < n; y++) {
    for (const [a, b] of o.bands || []) {
      const v = y / n;
      if (v >= a && v <= b) {
        bandOf[y] = Math.max(bandOf[y], smoothstep(0, 2.5 * k, Math.min(v - a, b - v) * n));
        bandMid[y] = ((a + b) / 2) * n;
      }
    }
  }
  // 列ごとの板（縦の板なので x だけで決まる）：板の乱数・色・継ぎ目までの距離
  const colId = new Float32Array(n).fill(0.5);
  const colTone = new Float32Array(n).fill(1);
  const colGap = new Float32Array(n).fill(1);
  if (cuts) {
    for (let x = 0; x < n; x++) {
      let xx = x;
      while (xx < cuts[0]) xx += n;
      while (xx >= cuts[0] + n) xx -= n;
      let b = 0;
      while (b < cuts.length - 2 && xx >= cuts[b + 1]) b++;
      colId[x] = hash(b, 3, o.seed);
      colTone[x] = o.tone[0] + (o.tone[1] - o.tone[0]) * colId[x];
      colGap[x] = smoothstep(o.gap * k, o.gap * k + 1.6 * k, Math.min(xx - cuts[b], cuts[b + 1] - xx));
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const id = colId[x];
      const tone = colTone[x];
      const gap = colGap[x];
      // 木目：板ごとにずらした年輪の縞（早材は明るく広く、晩材は暗く細い）。節のまわりは縞がゆがむ
      const kd = knots.f1[i];
      const isKnot = knots.id[i] < o.knots;
      const g = grain[y * n + ((x + Math.floor(id * 197)) % n)] + (isKnot ? Math.max(0, 0.16 - kd) * 3 : 0);
      const t = g * o.rings + id * 5.3;
      const fr = t - Math.floor(t);
      const late = smoothstep(0.62, 0.8, fr) * (1 - smoothstep(0.9, 1.0, fr)); // 晩材（暗い細い筋）
      const stripe = 1 - 0.55 * late;
      const knot = isKnot ? 1 - smoothstep(0.03, 0.07, kd) : 0;
      const band = bandOf[y];
      // 鋲：帯の上に等間隔
      let rivet = 0;
      if (band > 0.5) {
        const px = (x % (40 * k)) - 20 * k;
        const py = y - bandMid[y];
        const d = Math.hypot(px, py) / (4.2 * k);
        rivet = d < 1 ? Math.sqrt(1 - d * d) : 0;
      }
      const wood = tone * (0.62 + 0.42 * stripe + 0.14 * (fiber[i] - 0.5) + 0.16 * (mott[i] - 0.5)) * (1 - 0.55 * knot) * (1 - 0.14 * smoothstep(0.6, 0.9, scuff[i]));
      const iron = 0.55 + 0.25 * mott[i] + 0.35 * rivet;
      lum[i] = (band > 0 ? wood + (iron - wood) * band : wood) * (0.35 + 0.65 * gap);
      mask[i] = band;
      cav[i] = (0.3 + 0.7 * gap) * (1 - 0.25 * knot) * (band > 0 ? 1 - 0.3 * (1 - band) : 1);
      rough[i] = band > 0 ? 1 - 0.35 * band + 0.1 * scuff[i] : 0.96 + 0.1 * late;
      height[i] = gap * (0.6 - 0.1 * late + 0.06 * fiber[i] - 0.1 * knot) + band * 0.25 + rivet * 0.2;
    }
  }
  const L = { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: o.normal };
  return o.horizontal ? transpose(L, n) : L;
}

/** splitSpan と同じ（0 は含まず、最後に n を含む区切り） */
function splitCuts(R, n, min, max) {
  const cuts = [];
  let at = 0;
  while (n - at > max) {
    const w = min + R() * (max - min);
    if (n - at - w < min) break;
    at += w;
    cuts.push(at);
  }
  cuts.push(n);
  return cuts;
}

// ---------------- 板の扉（縦の板＋鉄の帯2本と鋲）。扉は動くので材質は object（部品の座標）で貼る。1枚＝2.4m ----------------
defineSurface('planks', {
  size: 512,
  defaults: { scale: 1 / 2.4, normal: 1.0, maskMetal: [1, 0.85] },
  gen: (n) => plankGen(n, { seed: 1400, w: [44, 70], gap: 1.2, tone: [0.72, 1.18], rings: 9, knots: 0.35, bands: [[0.18, 0.27], [0.7, 0.79]], normal: 2.6 }),
});

// ---------------- 横の板（看板）：1枚＝1.2m ----------------
defineSurface('boards', {
  size: 256,
  defaults: { scale: 1 / 1.2, normal: 1.0 },
  gen: (n) => plankGen(n, { seed: 1410, w: [60, 90], gap: 1.0, tone: [0.8, 1.15], rings: 7, knots: 0.3, bands: [], horizontal: true, normal: 2.2 }),
});

// ---------------- 木（柱・杭・松明の柱）：縦の木目だけ ----------------
defineSurface('timber', {
  size: 256,
  defaults: { scale: 1.0, normal: 0.8 },
  gen: (n) => plankGen(n, { seed: 1420, w: [n, n], gap: 0, tone: [1, 1], rings: 11, knots: 0.3, bands: [], normal: 2.4 }),
});

/**
 * 絨毯：テクスチャ1枚＝4m（scale 0.25）。幅 4m の絨毯（x＝-2〜2）は u＝-0.5〜0.5 なので、テクスチャの左右の中央（x＝n/2）が
 * 絨毯の縁、テクスチャの左右の端（x＝0）が絨毯の中央になる。縁取りの帯・菱形の連続模様・中央のメダリオン・毛足・すり減り
 * mask＝模様の糸（tint の色）
 */
defineSurface('carpet', {
  size: 512,
  defaults: { scale: 0.25, normal: 0.6, rough: 0.5 },
  gen(n) {
    const pile = fbm(n, 96, 2, 1501);
    const mott = fbm(n, 6, 4, 1502);
    const wear = stretchFbm(n, 3, 1, 3, 1503);
    const fray = fbm(n, 40, 3, 1504);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    const W = n / 4; // 1m のピクセル数
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const fromEdge = Math.abs(x - n / 2) / W; // 絨毯の縁からの距離（m）
        const fromMid = Math.min(x, n - x) / W; // 絨毯の中央からの距離（m）
        const v = y / W; // 長さ方向（m）
        let pat = 0;
        if (fromEdge < 0.04) pat = 0; // いちばん外の暗い縁
        else if (fromEdge < 0.08) pat = 1; // 外の線
        else if (fromEdge < 0.34) {
          // 縁取りの帯：菱形の連続模様
          const t = (fromEdge - 0.08) / 0.26;
          const dz = Math.abs(((v / 0.3) % 1) - 0.5) * 2;
          const dd = Math.abs(t - 0.5) * 2 + dz;
          pat = dd < 0.75 && dd > 0.55 ? 1 : dd < 0.3 ? 0.8 : 0;
        } else if (fromEdge < 0.38) pat = 1; // 内の線
        else {
          // 中の地：大きな菱形の格子と、中央のメダリオン
          const gz = Math.abs(((v / 2) % 1) - 0.5) * 2; // 2m ごと
          const gx = fromMid / 1.6;
          const dia = gx + gz;
          pat = Math.abs(dia - 0.85) < 0.035 ? 0.9 : 0;
          if (dia < 0.32 && dia > 0.27) pat = 1;
          if (dia < 0.14) pat = 0.7;
        }
        const edgeDark = fromEdge < 0.04 ? 0.55 : 1;
        const worn = smoothstep(0.55, 0.85, wear[i]) * (1 - smoothstep(0.4, 1.2, fromMid)); // 歩く真ん中がすり減る
        lum[i] = (0.84 + 0.22 * pile[i] + 0.14 * (mott[i] - 0.5)) * edgeDark * (1 + 0.18 * worn) * (fromEdge < 0.02 ? 0.8 + 0.2 * fray[i] : 1);
        mask[i] = pat * (0.85 + 0.15 * pile[i]) * (1 - 0.35 * worn);
        cav[i] = 0.8 + 0.2 * pile[i];
        height[i] = pile[i] * 0.6 + pat * 0.15;
      }
    }
    return { lum: meanOne(lum), mask, cav, height, normal: 1.4 };
  },
});

// ---------------- 氷：なめらかな面に白いひびと気泡、すりガラスのむら ----------------
defineSurface('ice', {
  size: 512,
  defaults: { scale: 0.25, normal: 0.6, macro: 0.3 },
  gen(n) {
    const frost = fbm(n, 6, 5, 1601);
    const crk = cracks(n, 1602, { count: 26, len: [60, 220], width: 1.0, wiggle: 0.18, kink: 0.1, branch: 0.02 });
    const bub = pits(n, 44, 1603, 0.3, 0.18);
    const lum = field(n, (x, y, i) => (0.9 + 0.2 * frost[i]) * (1 + 0.45 * crk[i] + 0.25 * bub[i]));
    const mask = field(n, (x, y, i) => clamp01(crk[i] * 0.9 + smoothstep(0.6, 0.85, frost[i]) * 0.5));
    const rough = field(n, (x, y, i) => 0.35 + 0.5 * smoothstep(0.4, 0.9, frost[i]) + 0.5 * crk[i]);
    const height = field(n, (x, y, i) => frost[i] * 0.3 - crk[i] * 0.3 + bub[i] * 0.1);
    return { lum: meanOne(lum), mask, rough, height: blur(height, n, 1), normal: 1.6 };
  },
});

// ---------------- 雪：やわらかいうねりと、ところどころきらめく粒（粗さの低い点） ----------------
defineSurface('snow', {
  size: 256,
  defaults: { scale: 0.35, normal: 0.8, macro: 0.4 },
  gen(n) {
    const R = rng(1700);
    const soft = fbm(n, 5, 5, 1701);
    const fine = fbm(n, 32, 3, 1702);
    const rough = field(n, () => 1);
    const lum = field(n, (x, y, i) => 0.92 + 0.12 * soft[i] + 0.06 * (fine[i] - 0.5));
    for (let s = 0; s < 900; s++) {
      const i = Math.floor(R() * n) * n + Math.floor(R() * n);
      rough[i] = 0.25;
      lum[i] = 1.15;
    }
    const height = field(n, (x, y, i) => soft[i] * 0.7 + fine[i] * 0.3);
    return { lum: meanOne(lum), rough, height, normal: 1.6 };
  },
});

// ---------------- 大理石（天空の城）：うねる筋（tint の色）とみがかれた面 ----------------
defineSurface('marble', {
  size: 512,
  defaults: { scale: 0.22, normal: 0.4, macro: 0.25 },
  gen(n) {
    const wx = fbm(n, 4, 5, 1801);
    const wy = fbm(n, 4, 5, 1802);
    const vein = ridge(warp(fbm(n, 3, 5, 1803), n, wx, wy, 90), 0.02);
    const vein2 = ridge(warp(fbm(n, 6, 4, 1804), n, wy, wx, 50), 0.012);
    const cloud = fbm(n, 5, 5, 1805);
    const lum = field(n, (x, y, i) => (0.92 + 0.12 * cloud[i]) * (1 - 0.25 * vein[i] - 0.12 * vein2[i]));
    const mask = field(n, (x, y, i) => clamp01(vein[i] * 0.9 + vein2[i] * 0.5 + smoothstep(0.65, 0.9, cloud[i]) * 0.25));
    const rough = field(n, (x, y, i) => 0.45 + 0.2 * cloud[i] + 0.3 * vein[i]);
    const height = field(n, (x, y, i) => cloud[i] * 0.2 - vein[i] * 0.15);
    return { lum: meanOne(lum), mask, rough, height, normal: 1.0 };
  },
});

// ---------------- 雲：やわらかな明暗のむら ----------------
defineSurface('cloud', {
  size: 256,
  defaults: { scale: 0.12, normal: 0.5, rough: 0.3 },
  gen(n) {
    const a = fbm(n, 4, 5, 1901);
    const b = fbm(n, 9, 3, 1902);
    const lum = field(n, (x, y, i) => 0.8 + 0.35 * a[i] + 0.1 * b[i]);
    const cav = field(n, (x, y, i) => 0.75 + 0.25 * a[i]);
    return { lum: meanOne(lum), cav, height: a, normal: 1.0 };
  },
});

// ---------------- 金属の板（機械要塞）：大きさのそろわない板・継ぎ目・角の鋲・すじ傷・汚れ。mask＝鋲（maskMetal でより金属に） ----------------
defineSurface('metalpanel', {
  size: 512,
  defaults: { scale: 0.25, normal: 1.0, macro: 0.3, maskMetal: [1, 1] },
  gen(n) {
    const R = rng(2000);
    const k = n / 512;
    const rowsC = [0, ...splitCuts(R, n, 64 * k, 192 * k)];
    const colsC = [0, ...splitCuts(R, n, 64 * k, 256 * k)];
    const brush = stretchFbm(n, 64, 2, 3, 2001);
    const grime = fbm(n, 6, 4, 2002);
    const scr = cracks(n, 2003, { count: 60, len: [8, 40], width: 0.45, wiggle: 0.05, kink: 0.02, branch: 0 });
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    const find = (cuts, v) => { let b = 0; while (b < cuts.length - 2 && v >= cuts[b + 1]) b++; return b; };
    for (let y = 0; y < n; y++) {
      const r = find(rowsC, y);
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const c = find(colsC, x);
        const dx = Math.min(x - colsC[c], colsC[c + 1] - x);
        const dy = Math.min(y - rowsC[r], rowsC[r + 1] - y);
        const e = Math.min(dx, dy);
        const seam = smoothstep(1 * k, 2.6 * k, e);
        const id = hash(r, c, 2004);
        // 角の鋲（板の四隅から 8px 内側）
        const rx = Math.min(x - colsC[c], colsC[c + 1] - x) - 8 * k;
        const ry = Math.min(y - rowsC[r], rowsC[r + 1] - y) - 8 * k;
        const d = Math.hypot(rx, ry) / (3 * k);
        const rivet = d < 1 ? Math.sqrt(1 - d * d) : 0;
        const g = smoothstep(0.55, 0.85, grime[i]);
        lum[i] = ((0.8 + 0.3 * id) * (0.92 + 0.12 * brush[i]) * (1 - 0.3 * g) + 0.25 * scr[i] + 0.2 * rivet) * (0.4 + 0.6 * seam);
        mask[i] = rivet > 0 ? 1 : 0;
        cav[i] = (0.35 + 0.65 * seam) * (1 - 0.2 * g);
        rough[i] = 0.95 + 0.3 * g + 0.12 * (id - 0.5) - 0.25 * scr[i]; // 粗さの倍率（材質の roughness に掛かる）
        height[i] = seam * 0.6 + rivet * 0.3 + (id - 0.5) * 0.05;
      }
    }
    return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: 2.0 };
  },
});

// ---------------- 結晶（宇宙）：面ごとに明るさの違うきらめき、中の光の筋（emis のマスク） ----------------
defineSurface('crystal', {
  size: 256,
  defaults: { scale: 0.7, normal: 0.6, emis: true, emisFloor: 0.45 },
  gen(n) {
    const w = worley(n, 7, 2101, 1);
    const veins = cracks(n, 2102, { count: 14, len: [30, 100], width: 1.0, wiggle: 0.12, kink: 0.15, branch: 0.02 });
    const lum = field(n, (x, y, i) => 0.7 + 0.6 * w.id[i] + 0.3 * veins[i]);
    const mask = field(n, (x, y, i) => clamp01(0.35 + 0.4 * w.id[i] + veins[i]));
    const rough = field(n, (x, y, i) => 0.3 + 0.3 * (1 - w.id[i]));
    const height = field(n, (x, y, i) => w.f1[i] * 0.6);
    return { lum: meanOne(lum), mask, rough, height, normal: 1.2 };
  },
});

// ---------------- 惑星：うねる横じまの帯と渦 ----------------
defineSurface('gas', {
  size: 256,
  defaults: { scale: 0.02, normal: 0, space: 'object' },
  gen(n) {
    const wx = fbm(n, 4, 4, 2201);
    const wy = fbm(n, 4, 4, 2202);
    const bands = warp(stretchFbm(n, 1, 10, 4, 2203), n, wx, wy, 40);
    const storm = pits(n, 5, 2204, 0.25, 0.3);
    const lum = field(n, (x, y, i) => 0.7 + 0.6 * bands[i] - 0.25 * storm[i]);
    const mask = field(n, (x, y, i) => clamp01(smoothstep(0.55, 0.8, bands[i]) + storm[i] * 0.8));
    return { lum: meanOne(lum), mask };
  },
});

// ---------------- 汎用のざらつき（知らない role・小物）：なだらかなむら＋細かい粒＋浅いくぼみ ----------------
defineSurface('grime', {
  size: 256,
  defaults: { scale: 0.6, normal: 0.6, macro: 0.25 },
  gen(n) {
    const a = fbm(n, 5, 5, 2301);
    const b = fbm(n, 32, 3, 2302);
    const p = pits(n, 24, 2303, 0.3, 0.2);
    const lum = field(n, (x, y, i) => (0.84 + 0.25 * a[i] + 0.12 * (b[i] - 0.5)) * (1 - 0.2 * p[i]));
    const mask = field(n, (x, y, i) => smoothstep(0.62, 0.85, a[i]) * 0.6);
    const cav = field(n, (x, y, i) => (0.8 + 0.2 * a[i]) * (1 - 0.3 * p[i]));
    const height = field(n, (x, y, i) => a[i] * 0.5 + b[i] * 0.3 - p[i] * 0.2);
    return { lum: meanOne(lum), mask, cav, height, normal: 1.6 };
  },
});

export const WORLD_KINDS_C = ['planks', 'boards', 'timber', 'carpet', 'ice', 'snow', 'marble', 'cloud', 'metalpanel', 'crystal', 'gas', 'grime'];
