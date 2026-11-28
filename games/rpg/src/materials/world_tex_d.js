// ワールドの質感の種類（W2 材質担当）その4：地層の岩壁・風化した石・森の小道・火山の床・踏み固めた土
// 説明は surface.js の defineSurface。scale は「1m あたりの繰り返し回数」
import { defineSurface } from './surface.js';
import { fbm, worley, blur, smoothstep, clamp01, rng, stretchFbm, cracks, pits, stamp, sample } from './noise.js';

function meanOne(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const k = a.length / Math.max(1e-6, s);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

/** 長さ n を min〜max の幅の区間に分ける（0 と n を含む境目の配列） */
function splitSpan(R, n, min, max) {
  const cuts = [0];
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

/**
 * 地層の岩壁：厚さのそろわない横の層（層ごとに出っ張り・明るさが違う）。層の上の縁は明るく苔がのり、下の縁は影。
 * 層の中に縦の節理（割れ目）、出っ張りの下から垂れる雨じみ。mask＝苔・地衣類（tint）
 * o.band：層の厚さ [最小, 最大]（ピクセル、512 のとき）、o.joint：節理の間隔 [最小, 最大]
 */
function cliffGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  const cuts = splitSpan(R, n, o.band[0] * k, o.band[1] * k);
  const nb = cuts.length - 1;
  const bandP = []; // 出っ張り（0〜1）
  const bandT = []; // 明るさ
  const joints = []; // 層ごとの節理の x
  for (let b = 0; b < nb; b++) {
    bandP.push(R());
    bandT.push(o.tone[0] + (o.tone[1] - o.tone[0]) * R());
    const js = [];
    for (let x = R() * o.joint[1] * k; x < n; x += (o.joint[0] + R() * (o.joint[1] - o.joint[0])) * k) js.push(x);
    joints.push(js);
  }
  const wob = stretchFbm(n, 5, 1, 3, o.seed + 1); // 層の境目の上下のうねり
  const wob2 = stretchFbm(n, 16, 2, 2, o.seed + 8); // 細かいうねり（欠けた縁）
  const edgeK = fbm(n, 5, 3, o.seed + 9); // 境目の段のはっきりさ（場所でちがう）
  const jgate = stretchFbm(n, 7, 3, 3, o.seed + 10); // 節理が見える所
  const bump = fbm(n, 16, 3, o.seed + 11);
  // 割れた面（ファセット）：層の中の石の面が少しずつ違う向きを向く（板や木目に見えないように）
  const fwx = fbm(n, 4, 3, o.seed + 12);
  const fwy = fbm(n, 4, 3, o.seed + 13);
  const fac = worley(n, 9, o.seed + 14, 1, true, fwx, fwy, n * 0.1);
  const blot = fbm(n, 3, 4, o.seed + 15); // 大きな明暗の斑（風化・しみ）
  const grain = fbm(n, 40, 3, o.seed + 2);
  const surf = fbm(n, 9, 4, o.seed + 3);
  const moss = fbm(n, 6, 4, o.seed + 4);
  const jw = stretchFbm(n, 3, 8, 3, o.seed + 5); // 節理の左右のゆれ
  const frac = blur(cracks(n, o.seed + 6, { count: Math.round(10 * k * k), len: [14 * k, 40 * k], width: 0.7 * k, wiggle: 0.5, kink: 0.1, branch: 0.01 }), n, 1);
  const pit = pits(n, 26, o.seed + 7, 0.06, 0.18);
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  const W = o.wob * k;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let ys = y + (wob[i] - 0.5) * W + (wob2[i] - 0.5) * W * 0.8;
      ys = ((ys % n) + n) % n;
      let b = 0;
      while (b < nb - 1 && ys >= cuts[b + 1]) b++;
      const top = cuts[b + 1]; // +v が上（壁では上の縁）
      const bot = cuts[b];
      const th = top - bot;
      const fromTop = (top - ys) / th; // 0＝層の上の縁
      const fromBot = (ys - bot) / th;
      // 層の境目：上の縁は丸く、下の縁はえぐれて影になる
      const ek = 0.35 + 0.65 * smoothstep(0.3, 0.7, edgeK[i]); // 段のはっきりさ（弱い所は層が溶け合う）
      const edgeTop = 1 - ek * (1 - smoothstep(0, 0.16, fromTop));
      const edgeBot = 1 - ek * (1 - smoothstep(0, 0.1, fromBot));
      const p = bandP[b];
      // 節理（縦の割れ目）：層の中だけ
      let dj = 1e9;
      for (const jx of joints[b]) {
        let d = Math.abs(x - (jx + (jw[i] - 0.5) * 14 * k));
        if (d > n / 2) d = n - d;
        if (d < dj) dj = d;
      }
      const joint = (1 - smoothstep(0.6 * k, 2.2 * k, dj)) * smoothstep(0.4, 0.62, jgate[i]);
      // 出っ張りの下の雨じみ：層の上の縁から下へ、ところどころ
      const drip = smoothstep(0.55, 0.85, sample(surf, n, x * 3.1, 0)) * Math.exp(-fromTop * 2.2) * 0.5;
      const ledge = (1 - edgeTop) * 0.25; // 上の縁の明るい面
      const shade = (1 - edgeBot) * 0.45; // 下の縁の影
      const f = frac[i];
      const fa = fac.id[i] * 6.2832;
      const tilt = (fac.dx[i] * Math.cos(fa) + fac.dy[i] * Math.sin(fa)) * (0.4 + 0.6 * fac.id[i]);
      const fup = -Math.sin(fa) * 0.5 * (0.5 + 0.5 * fac.id[i]); // 上を向いた面ほど明るい（光の焼き込み）
      const soft = smoothstep(0.0, 0.12, fac.f2[i] - fac.f1[i]); // 面の境目ではなだらかに
      lum[i] = bandT[b] * (0.8 + 0.2 * surf[i] + 0.2 * (bump[i] - 0.5) + 0.22 * (grain[i] - 0.5) + 0.12 * fup * soft + 0.3 * (blot[i] - 0.5)) * (1 + ledge) * (1 - shade) * (1 - 0.5 * joint) * (1 - 0.35 * f) * (1 - drip) * (1 - 0.25 * pit[i]);
      // 苔・地衣：層の上側（棚）と節理にたまる。大きな斑で出る所・出ない所
      const mg = smoothstep(0.42, 0.72, moss[i]);
      mask[i] = clamp01(mg * (smoothstep(0.65, 0.98, 1 - fromTop) * 0.2 + (1 - smoothstep(0.0, 0.3, fromTop)) * 0.85 + joint * 0.5) + smoothstep(0.62, 0.88, surf[i]) * 0.35 * (0.5 + grain[i]));
      // 面の境目は線にしない（ひび割れの網に見えるので）。面ごとの明るさと向きの違いだけ
      cav[i] = (1 - 0.55 * (1 - edgeBot)) * (1 - 0.6 * joint) * (1 - 0.4 * f) * (1 - 0.35 * pit[i]);
      rough[i] = 1.02 + 0.06 * (grain[i] - 0.5) - 0.06 * mask[i];
      height[i] = (0.35 + 0.4 * p) * edgeBot * (0.85 + 0.15 * edgeTop) + 0.12 * surf[i] + 0.14 * bump[i] + 0.12 * grain[i] + 0.14 * tilt * soft - 0.18 * joint - 0.1 * f - 0.06 * pit[i];
    }
  }
  return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: o.normal };
}

// ---------------- 地層の岩壁（高原・古戦場・氷原の入口の岩壁）：テクスチャ1枚＝6m ----------------
defineSurface('cliff', {
  size: 512,
  defaults: { scale: 1 / 6, normal: 1.0, macro: 0.45, macroScale: 0.2 },
  gen: (n) => cliffGen(n, { seed: 2500, band: [22, 120], joint: [150, 420], wob: 12, tone: [0.74, 1.2], normal: 2.6 }),
});

/**
 * 風化した石（門柱・台座・石像）：目地の無い1つの石。なだらかな色むら・細かい粒・まばらな小穴・細いひび・地衣類（mask）
 */
defineSurface('stone', {
  size: 256,
  defaults: { scale: 0.9, normal: 0.9, macro: 0.25 },
  gen(n) {
    const a = fbm(n, 3, 4, 2601);
    const b = fbm(n, 9, 3, 2602);
    const g = fbm(n, 40, 2, 2603);
    const lich = fbm(n, 7, 4, 2604);
    const p = pits(n, 20, 2605, 0.05, 0.16);
    const c = blur(cracks(n, 2606, { count: 4, len: [20, 60], width: 0.6, wiggle: 0.35, kink: 0.1, branch: 0.02 }), n, 1);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const l = smoothstep(0.58, 0.8, lich[i]) * (0.6 + 0.4 * g[i]);
      lum[i] = (0.8 + 0.22 * a[i] + 0.1 * (b[i] - 0.5) + 0.08 * (g[i] - 0.5)) * (1 - 0.35 * p[i]) * (1 - 0.35 * c[i]);
      mask[i] = clamp01(l);
      cav[i] = (0.85 + 0.15 * a[i]) * (1 - 0.4 * p[i]) * (1 - 0.4 * c[i]);
      height[i] = a[i] * 0.3 + b[i] * 0.2 + g[i] * 0.08 - p[i] * 0.12 - c[i] * 0.1 + l * 0.05;
    }
    return { lum: meanOne(lum), mask, cav, height: blur(height, n, 1), normal: 1.8 };
  },
});

/**
 * 森の小道：湿った土に、落ち葉（色と向きのばらばらな小さな葉）・小枝・小石・露出した根。mask＝苔（tint）。
 * o.moss：苔の多さ（0〜1）
 */
function forestFloorGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  const soil = fbm(n, 6, 4, o.seed + 1);
  const fine = fbm(n, 48, 2, o.seed + 2);
  const pile = fbm(n, 4, 4, o.seed + 3); // 落ち葉のたまる所
  const mossF = fbm(n, 5, 4, o.seed + 4);
  const H = new Float32Array(n * n);
  const L = new Float32Array(n * n);
  const M = new Float32Array(n * n);
  const C = new Float32Array(n * n).fill(1);
  for (let i = 0; i < n * n; i++) {
    H[i] = soil[i] * 0.25 + fine[i] * 0.06;
    L[i] = 0.58 + 0.36 * soil[i] + 0.12 * (fine[i] - 0.5);
    M[i] = smoothstep(0.6 - o.moss * 0.3, 0.78 - o.moss * 0.3, mossF[i]) * (0.75 + 0.25 * fine[i]);
  }
  // 根：太い折れ線を土から少し盛り上げる
  const roots = blur(cracks(n, o.seed + 5, { count: o.roots, len: [140 * k, 320 * k], width: 4.6 * k, wiggle: 0.12, kink: 0.04, branch: 0.01 }), n, 1);
  for (let i = 0; i < n * n; i++) {
    const r = roots[i];
    if (r <= 0.08) continue;
    const h = 0.3 + 0.34 * Math.sqrt(r);
    if (h > H[i]) {
      H[i] = h;
      L[i] = 0.62 + 0.5 * r * r;
      M[i] *= 0.4;
    }
  }
  // 小石（少なめ・寄り集まる）
  const peb = Math.round(260 * k * k);
  for (let p = 0; p < peb; p++) {
    const x = R() * n;
    const y = R() * n;
    if (R() > 0.15 + 0.85 * soil[(y | 0) * n + (x | 0)]) continue;
    const r = (1.4 + R() * R() * 4.5) * k;
    const br = 1.05 + 0.3 * R();
    stamp(n, x, y, r, r * (0.6 + 0.35 * R()), R() * Math.PI, (i, u, v, d) => {
      const h = 0.42 + 0.2 * Math.sqrt(1 - d);
      if (h > H[i]) {
        H[i] = h;
        L[i] = br * (0.85 + 0.2 * (-v));
        M[i] = 0;
        C[i] = d > 0.7 ? 0.7 : 1;
      }
    });
  }
  // 小枝
  for (let t = 0; t < Math.round(36 * k * k); t++) {
    const x = R() * n;
    const y = R() * n;
    const len = (14 + R() * 30) * k;
    const a = R() * Math.PI * 2;
    stamp(n, x, y, len, 0.9 * k, a, (i) => {
      if (0.5 > H[i]) {
        H[i] = 0.5;
        L[i] = 0.5;
        M[i] = 0;
      }
    });
  }
  // 落ち葉：たまる所に多く。上に重なった葉ほど明るい。葉脈と反り
  const count = Math.round(n * n * 0.016 * o.leaves);
  for (let b = 0; b < count; b++) {
    const x = R() * n;
    const y = R() * n;
    const pd = pile[(y | 0) * n + (x | 0)];
    if (R() > 0.04 + 1.2 * smoothstep(0.45, 0.8, pd)) continue;
    const len = (4.5 + R() * 6.5) * k;
    const wid = len * (0.42 + 0.2 * R());
    const ang = R() * Math.PI * 2;
    const h0 = 0.34 + R() * 0.2;
    const br = 0.55 + 0.75 * R() * R() + 0.15;
    const g = R() * Math.PI * 2;
    const gc = Math.cos(g);
    const gs = Math.sin(g);
    stamp(n, x, y, len, wid, ang, (i, u, v, d) => {
      const h = h0 + (1 - d) * 0.04;
      if (h > H[i]) {
        H[i] = h;
        L[i] = br * (0.86 + 0.16 * (u * gc + v * gs)) * (Math.abs(v) < 0.1 ? 0.82 : 1);
        M[i] = 0;
        C[i] = 1;
      }
    });
  }
  const lum = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const e = smoothstep(0.1, 0.5, H[i]);
    lum[i] = L[i] * (0.7 + 0.35 * e);
    cav[i] = C[i] * (0.6 + 0.4 * e);
    rough[i] = 1.02 - 0.1 * (1 - e); // 低い所（湿った土）は少しつやがある
  }
  return { lum: meanOne(lum), mask: M, cav, rough, height: blur(H, n, 1), normal: 2.2 };
}

// ---------------- 森の小道：落ち葉・小枝・小石・根。苔は tint。テクスチャ1枚＝2.6m ----------------
defineSurface('forestfloor', {
  size: 512,
  defaults: { scale: 1 / 2.6, normal: 1.0, macro: 0.4, macroScale: 0.18 },
  gen: (n) => forestFloorGen(n, { seed: 2700, moss: 0.35, roots: 3, leaves: 1 }),
});

// ---------------- 苔の多い土（小道の縁・生け垣の根元）：苔の斑が広く、落ち葉は少なめ ----------------
defineSurface('mossfloor', {
  size: 512,
  defaults: { scale: 1 / 2.6, normal: 1.0, macro: 0.45, macroScale: 0.18 },
  gen: (n) => forestFloorGen(n, { seed: 2710, moss: 0.9, roots: 1, leaves: 0.45 }),
});

/**
 * 火山の床：黒い砂利（つやのある粒）と、風で筋になった灰のたまり（mask＝灰の色 tint）、細いひび、黒曜石のつやのある斑
 */
defineSurface('cinder', {
  size: 512,
  defaults: { scale: 0.28, normal: 1.0, macro: 0.5, macroScale: 0.14 },
  gen(n) {
    const R = rng(2800);
    const k = n / 512;
    const base = fbm(n, 5, 5, 2801);
    const fine = fbm(n, 56, 2, 2802);
    const ash = stretchFbm(n, 3, 7, 4, 2803); // 筋になった灰
    const glass = fbm(n, 4, 4, 2804);
    const crk = blur(cracks(n, 2805, { count: 7, len: [40, 140], width: 0.9, wiggle: 0.3, kink: 0.08, branch: 0.01 }), n, 1);
    const H = new Float32Array(n * n);
    const L = new Float32Array(n * n);
    const G = new Float32Array(n * n); // つや（0〜1）
    for (let i = 0; i < n * n; i++) {
      H[i] = base[i] * 0.3 + fine[i] * 0.1;
      L[i] = 0.78 + 0.3 * base[i] + 0.14 * (fine[i] - 0.5);
      G[i] = smoothstep(0.58, 0.8, glass[i]) * 0.9;
    }
    // 砂利（黒くつやのある粒・少し明るい軽石）
    const peb = Math.round(800 * k * k);
    for (let p = 0; p < peb; p++) {
      const x = R() * n;
      const y = R() * n;
      if (R() > 0.2 + 0.9 * base[(y | 0) * n + (x | 0)]) continue;
      const r = (0.9 + R() * R() * 4) * k;
      const pumice = R() < 0.25;
      const br = pumice ? 1.08 + 0.2 * R() : 0.7 + 0.25 * R();
      stamp(n, x, y, r, r * (0.6 + 0.35 * R()), R() * Math.PI, (i, u, v, d) => {
        const h = 0.4 + 0.18 * Math.sqrt(1 - d);
        if (h > H[i]) {
          H[i] = h;
          L[i] = br * (0.85 + 0.25 * (-v));
          G[i] = pumice ? 0 : 0.7;
        }
      });
    }
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const a = smoothstep(0.6, 0.86, ash[i]) * (1 - smoothstep(0.38, 0.5, H[i])) * (0.6 + 0.4 * fine[i]);
      const c = crk[i] * (1 - a);
      lum[i] = L[i] * (1 - 0.45 * c) * (1 + 0.25 * a);
      mask[i] = clamp01(a * (0.75 + 0.25 * fine[i]));
      cav[i] = (0.75 + 0.25 * smoothstep(0.1, 0.5, H[i])) * (1 - 0.5 * c);
      rough[i] = 1.08 - 0.55 * G[i] * (1 - a) + 0.05 * a;
      height[i] = H[i] - 0.12 * c + 0.05 * a;
    }
    return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: 2.2 };
  },
});

/**
 * 踏み固めた土（古戦場の地面）：大きな明暗のむら・湿った暗い斑（mask＝tint）・まばらな砂利の寄り集まり・
 * 土に半分うまった石のかけら（大中小）・乾いた草のくず
 */
defineSurface('earth', {
  size: 512,
  defaults: { scale: 0.22, normal: 1.0, macro: 0.55, macroScale: 0.14 },
  gen(n) {
    const R = rng(2900);
    const k = n / 512;
    const base = fbm(n, 4, 5, 2901);
    const mid = fbm(n, 12, 3, 2902);
    const fine = fbm(n, 56, 2, 2903);
    const damp = fbm(n, 3, 4, 2904);
    const grav = fbm(n, 6, 3, 2905);
    const H = new Float32Array(n * n);
    const L = new Float32Array(n * n);
    const M = new Float32Array(n * n);
    const C = new Float32Array(n * n).fill(1);
    for (let i = 0; i < n * n; i++) {
      H[i] = base[i] * 0.25 + mid[i] * 0.12 + fine[i] * 0.05;
      L[i] = 0.74 + 0.3 * base[i] + 0.12 * (mid[i] - 0.5) + 0.08 * (fine[i] - 0.5);
      M[i] = smoothstep(0.56, 0.8, damp[i]) * (0.75 + 0.25 * mid[i]);
    }
    // 石のかけら：大きさは大中小（小さいほど多い）。土に半分うまって縁が欠ける
    const frag = Math.round(170 * k * k);
    for (let p = 0; p < frag; p++) {
      const x = R() * n;
      const y = R() * n;
      if (R() > 0.25 + 0.9 * grav[(y | 0) * n + (x | 0)]) continue;
      const big = R();
      const r = (big < 0.08 ? 14 + R() * 12 : big < 0.3 ? 6 + R() * 6 : 1.5 + R() * 3.5) * k;
      const br = 0.95 + 0.3 * R();
      const ang = R() * Math.PI;
      const sq = 0.55 + 0.4 * R();
      const sink = 0.1 + R() * 0.15;
      stamp(n, x, y, r, r * sq, ang, (i, u, v, d) => {
        // 角ばった形（ひし形ぎみの距離）
        const dd = Math.max(d, (Math.abs(u) + Math.abs(v)) * 0.75);
        if (dd > 1) return;
        const h = 0.42 - sink + 0.2 * Math.sqrt(1 - dd);
        if (h > H[i]) {
          H[i] = h;
          L[i] = br * (0.86 + 0.2 * (-v) + 0.1 * (fine[i] - 0.5));
          M[i] *= 0.25;
          C[i] = dd > 0.8 ? 0.65 : 1;
        }
      });
    }
    // 乾いた草のくず（細い線・少しだけ）
    for (let t = 0; t < Math.round(420 * k * k); t++) {
      const x = R() * n;
      const y = R() * n;
      if (R() > grav[(y | 0) * n + (x | 0)]) continue;
      const len = (3 + R() * 6) * k;
      stamp(n, x, y, len, 0.6 * k, R() * Math.PI, (i) => {
        if (0.36 > H[i]) {
          H[i] = 0.36;
          L[i] = 1.2;
          M[i] = 0;
        }
      });
    }
    const lum = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      lum[i] = L[i] * (1 - 0.18 * M[i]);
      cav[i] = C[i] * (0.8 + 0.2 * smoothstep(0.1, 0.45, H[i]));
      rough[i] = 1.04 - 0.12 * M[i];
    }
    return { lum: meanOne(lum), mask: M, cav, rough, height: blur(H, n, 1), normal: 2.2 };
  },
});

export const WORLD_KINDS_D = ['cliff', 'stone', 'forestfloor', 'mossfloor', 'cinder', 'earth'];
