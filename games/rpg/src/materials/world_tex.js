// ワールドの質感の種類（W2 材質担当）。surface.js の defineSurface で登録する
// 各種類の gen(n) は n×n の層（lum・mask・rough・cav・height）を返す。説明は surface.js の defineSurface
// defaults の scale は「1m あたりの繰り返し回数」（テクスチャ1枚の大きさ＝1/scale m）
import { defineSurface } from './surface.js';
import { fbm, perlin, worley, field, blur, smoothstep, clamp01, hash } from './noise.js';

// ---------------- 草地（森・高原の地面） ----------------
defineSurface('grass', {
  size: 512,
  defaults: { scale: 0.25, macro: 0.6, normal: 0.9 },
  gen(n) {
    const clump = fbm(n, 8, 5, 11);
    const blade = perlin(n, 128, 12);
    const fine = perlin(n, 64, 13);
    const dry = fbm(n, 4, 3, 14);
    const lum = field(n, (x, y, i) => 0.72 + 0.42 * clump[i] + 0.34 * (blade[i] - 0.5) + 0.18 * (fine[i] - 0.5));
    const mask = field(n, (x, y, i) => smoothstep(0.55, 0.78, dry[i]) * (0.6 + 0.4 * blade[i]));
    const cav = field(n, (x, y, i) => 0.62 + 0.38 * smoothstep(0.15, 0.7, clump[i] * 0.7 + blade[i] * 0.3));
    const height = field(n, (x, y, i) => clump[i] * 0.45 + blade[i] * 0.55);
    return { lum, mask, cav, height, normal: 2.2 };
  },
});

// ---------------- 生け垣（迷路の壁・木の葉） ----------------
defineSurface('hedge', {
  size: 512,
  defaults: { scale: 0.34, normal: 1.2 },
  gen(n) {
    const small = worley(n, 28, 21, 0.9);
    const big = worley(n, 9, 22, 1);
    const tone = fbm(n, 6, 4, 23);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const leaf = 1 - clamp01(small.f1[i] / 0.75); // 葉の房のふくらみ（中心ほど 1）
      const gap = smoothstep(0.0, 0.18, small.f2[i] - small.f1[i]); // 房どうしの境目は暗い
      const deep = smoothstep(0.05, 0.35, big.f2[i] - big.f1[i]); // 大きな房の間の奥まった所
      const shade = 0.78 + 0.5 * small.id[i] * 0.5 + 0.25 * tone[i];
      lum[i] = (0.5 + 0.62 * leaf) * shade * (0.55 + 0.45 * deep);
      mask[i] = clamp01(leaf * 1.4 - 0.55) * (0.4 + 0.6 * small.id[i]); // 日の当たる葉先を明るい色へ
      cav[i] = (0.35 + 0.65 * gap) * (0.45 + 0.55 * deep);
      height[i] = leaf * 0.7 + deep * 0.3;
    }
    return { lum, mask, cav, height, normal: 2.6 };
  },
});

// ---------------- 石積み（城の壁など）：0.8m×0.4m の石を半分ずつずらして積む。テクスチャ1枚＝3.2m ----------------
defineSurface('brick', {
  size: 512,
  defaults: { scale: 1 / 3.2, normal: 1.1, baseAO: [0.55, 1.4] },
  gen(n) {
    const COLS = 4;
    const ROWS = 8;
    const surf = fbm(n, 16, 4, 31);
    const chip = fbm(n, 32, 3, 32);
    const stain = fbm(n, 4, 4, 33);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    const mortar = 0.035; // 目地の幅（石の高さに対する割合ではなく、テクスチャ全体に対する割合）
    for (let y = 0; y < n; y++) {
      const v = (y / n) * ROWS;
      const row = Math.floor(v);
      const fv = v - row;
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const u = (x / n) * COLS + (row % 2) * 0.5;
        const col = Math.floor(u);
        const fu = u - col;
        // 石の縁までの距離（テクスチャ全体に対する割合）。欠けを noise で足す
        const du = Math.min(fu, 1 - fu) / COLS;
        const dv = Math.min(fv, 1 - fv) / ROWS;
        const edge = Math.min(du, dv) - (chip[i] - 0.5) * 0.012;
        const stone = smoothstep(mortar * 0.5, mortar * 0.5 + 0.012, edge);
        const tone = 0.78 + 0.4 * hash(col % COLS, row, 34);
        lum[i] = stone > 0 ? tone * (0.82 + 0.36 * surf[i]) * (0.55 + 0.45 * stone) : 0.5;
        mask[i] = smoothstep(0.6, 0.85, stain[i]) * (0.5 + 0.5 * surf[i]); // 汚れ・苔
        cav[i] = 0.38 + 0.62 * stone;
        rough[i] = 1.05 - 0.15 * stone * surf[i];
        height[i] = stone * (0.75 + 0.25 * surf[i]) + (chip[i] - 0.5) * 0.08;
      }
    }
    return { lum, mask, cav, rough, height: blur(height, n, 1), normal: 3.0 };
  },
});

// ---------------- 敷石（城の床）：2m 角の石板を 2×2。テクスチャ1枚＝4m ----------------
defineSurface('flagstone', {
  size: 512,
  defaults: { scale: 0.25, normal: 1.0, macro: 0.35 },
  gen(n) {
    const surf = fbm(n, 12, 5, 41);
    const wear = fbm(n, 6, 3, 42);
    const cr = worley(n, 10, 43, 1);
    const crackSel = fbm(n, 3, 2, 44);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    const S = 2; // 1枚に 2×2 の石板
    for (let y = 0; y < n; y++) {
      const v = (y / n) * S;
      const row = Math.floor(v);
      const fv = v - row;
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const u = (x / n) * S;
        const col = Math.floor(u);
        const fu = u - col;
        const edge = Math.min(fu, 1 - fu, fv, 1 - fv) / S - (wear[i] - 0.5) * 0.01;
        const slab = smoothstep(0.008, 0.022, edge); // 石板の縁は丸く欠けている
        // ひび：セルの境目の一部だけ
        const crack = (1 - smoothstep(0.0, 0.03, cr.f2[i] - cr.f1[i])) * smoothstep(0.55, 0.7, crackSel[i]);
        const tone = 0.82 + 0.3 * hash(col, row, 45);
        lum[i] = slab > 0 ? tone * (0.8 + 0.4 * surf[i]) * (1 - 0.45 * crack) * (0.6 + 0.4 * slab) : 0.55;
        mask[i] = smoothstep(0.62, 0.9, wear[i]) * slab; // すり減って色が変わった所
        cav[i] = (0.4 + 0.6 * slab) * (1 - 0.5 * crack);
        rough[i] = 1.0 - 0.25 * wear[i] * slab;
        height[i] = slab * (0.8 + 0.2 * surf[i]) - crack * 0.3;
      }
    }
    return { lum, mask, cav, rough, height: blur(height, n, 1), normal: 3.2 };
  },
});

