// ワールドの質感の種類（W2 材質担当）その2：石と岩（石積み・敷石・自然の岩・砂岩・玄武岩・溶岩）
// 説明は surface.js の defineSurface。scale は「1m あたりの繰り返し回数」
import { defineSurface } from './surface.js';
import { fbm, worley, blur, smoothstep, clamp01, rng, stretchFbm, warp, hash, cracks, pits } from './noise.js';

function meanOne(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const k = a.length / Math.max(1e-6, s);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

/** 長さ n を、min〜max の幅の区間に乱数で分ける（合計がちょうど n）。区間の境目の位置の配列を返す（0 と n を含む） */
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
 * 石積み：高さのそろわない段に、幅のそろわない石を目地をずらして積む。ところどころ石を上下・左右に割って小さな石をまぜる。
 * 石の縁はノイズでゆがめ、角は丸く欠けさせ、石ごとに明るさ・色（tint）・面の傾きを変える。
 * 雨だれ・すすの縦の筋、湿った大きなしみ、まばらな小穴、目地の苔（mask）
 * o.rows：段の高さ [最小, 最大]（ピクセル、512 のとき）、o.cols：石の幅 [最小, 最大]、o.joint：目地の半分の幅、o.rough：縁のゆがみの強さ、
 * o.split：石を割る割合、o.corner：角の欠けの大きさ、o.pits：小穴の割合
 */
function masonryGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  // o.course：この高さ（0〜1）にも必ず段の境目を入れる（その上は1段だけ）
  const rows = o.course ? [...splitSpan(R, Math.round(n * o.course), o.rows[0] * k, o.rows[1] * k), n] : splitSpan(R, n, o.rows[0] * k, o.rows[1] * k);
  const rowOf = new Int16Array(n);
  for (let r = 0; r < rows.length - 1; r++) for (let y = Math.floor(rows[r]); y < Math.min(n, Math.ceil(rows[r + 1])); y++) rowOf[y] = r;
  // 段ごとの石の区切り（開始位置をずらして、上下の目地がそろわないように）
  const rowCuts = [];
  for (let r = 0; r < rows.length - 1; r++) {
    const off = R() * n;
    rowCuts.push(splitSpan(R, n, o.cols[0] * k, o.cols[1] * k).map((c) => c + off));
  }
  const wx = fbm(n, 6, 3, o.seed + 1);
  const wy = fbm(n, 6, 3, o.seed + 2);
  const chip = fbm(n, 20, 3, o.seed + 3);
  const surf = fbm(n, 14, 5, o.seed + 4);
  const fine = fbm(n, 48, 2, o.seed + 5);
  const pit = pits(n, 22, o.seed + 6, o.pits ?? 0.05, 0.18);
  const streak = stretchFbm(n, 9, 2, 3, o.seed + 7); // 雨だれ・すすの縦の汚れ（太め）
  const crk = blur(cracks(n, o.seed + 8, { count: Math.round(6 * k * k), len: [20 * k, 70 * k], width: 0.8 * k, wiggle: 0.3, branch: 0.008 }), n, 1);
  const spall = fbm(n, 8, 3, o.seed + 9);
  const mort = fbm(n, 30, 3, o.seed + 10);
  const damp = fbm(n, 3, 4, o.seed + 11); // 湿った大きなしみ
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  const BEV = 5 * k;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      // 縁をゆがめた座標で、どの石の中か・縁までの距離を求める
      const xs = x + (wx[i] - 0.5) * o.rough * k;
      let ys = y + (wy[i] - 0.5) * o.rough * k;
      ys = ((ys % n) + n) % n;
      const r = rowOf[Math.min(n - 1, Math.floor(ys))];
      let top = rows[r];
      let bot = rows[r + 1];
      const cuts = rowCuts[r];
      let xx = xs;
      while (xx < cuts[0]) xx += n;
      while (xx >= cuts[0] + n) xx -= n;
      let b = 0;
      while (b < cuts.length - 2 && xx >= cuts[b + 1]) b++;
      let left = cuts[b];
      let right = cuts[b + 1];
      // 石を割る（小さな石をまぜる）：上下に割る石・左右に割る石
      let sub = 0;
      const sp0 = hash(r + 7, b + 3, o.seed + 5);
      if (sp0 < o.split && bot - top > o.rows[1] * k * 0.6) {
        const t = top + (bot - top) * (0.38 + 0.24 * hash(r, b + 9, o.seed + 6));
        if (ys < t) bot = t;
        else { top = t; sub = 1; }
      } else if (sp0 < o.split * 1.5 && right - left > o.cols[0] * k * 1.6) {
        const t = left + (right - left) * (0.35 + 0.3 * hash(r + 2, b, o.seed + 7));
        if (xx < t) right = t;
        else { left = t; sub = 2; }
      }
      const dTop = bot - ys; // 石の上の縁まで（+v が上）
      const dBot = ys - top;
      const ex = Math.min(xx - left, right - xx);
      const ey = Math.min(dBot, dTop);
      const id = hash(r * 3 + sub, b, o.seed);
      const id2 = hash(b, r * 3 + sub, o.seed + 1);
      const id3 = hash(r + 31, b * 3 + sub + 17, o.seed + 2);
      // 角は丸く欠ける（石ごとに大きさがちがう）。縁の欠けは角の近くほど大きい
      const rc = (o.corner * (0.4 + 1.2 * id3)) * k;
      let e = ex < rc && ey < rc ? rc - Math.hypot(rc - ex, rc - ey) : Math.min(ex, ey);
      const cornerness = 1 - smoothstep(0, rc * 2.5, Math.hypot(ex, ey));
      e -= (chip[i] - 0.5) * 9 * k * (1 + 2 * cornerness);
      const J = o.joint * k * (0.6 + 0.9 * id3);
      const st = smoothstep(J, J + BEV, e); // 石の面（1）〜目地（0）
      const pillow = Math.sqrt(smoothstep(J, J + o.pillow * k, e)); // 石のふくらみ（縁ほど低い。凹凸の光で丸く見える）
      // 目地：モルタルが詰まって平らな所（明るい）と、抜けて深い所（暗い）がある
      const deep = smoothstep(0.35, 0.65, mort[i]);
      // 石の面の傾き（石ごとに少しずつ違う向き → 凹凸の光で1つずつ見分けられる）
      const cx = (left + right) / 2;
      const cy = (top + bot) / 2;
      const tilt = ((id - 0.5) * (xx - cx)) / (right - left) + ((id2 - 0.5) * (ys - cy)) / (bot - top);
      const tone = o.tone[0] + (o.tone[1] - o.tone[0]) * id * id;
      const c = crk[i] * st * (id3 < 0.35 ? 0.8 : 0);
      const sp = smoothstep(0.6, 0.82, spall[i]) * st; // 表面がはがれた所（なだらかに）
      const pt = pit[i] * st;
      const grime = smoothstep(0.55, 0.9, streak[i]) * o.grime;
      const wet = smoothstep(0.58, 0.85, damp[i]) * o.damp;
      const mortarLum = o.mortar * (0.85 + 0.35 * fine[i]) * (1 - 0.45 * deep);
      lum[i] = (st * tone * (0.8 + 0.3 * surf[i] + 0.12 * (fine[i] - 0.5)) * (1 - 0.35 * pt) * (1 - 0.15 * sp) * (0.84 + 0.16 * pillow) + (1 - st) * mortarLum) * (1 - grime) * (1 - wet) * (1 - 0.5 * c);
      mask[i] = clamp01(st * (id2 < o.tintBlocks ? 0.5 + 0.5 * surf[i] : smoothstep(0.62, 0.85, surf[i]) * 0.5) + (1 - st) * (0.55 + 0.35 * deep) + grime * 0.5 + wet * 0.4);
      cav[i] = (1 - (1 - st) * (0.35 + 0.4 * deep)) * (1 - 0.45 * pt) * (1 - 0.5 * c) * (1 - 0.15 * sp);
      rough[i] = 1.02 + 0.08 * (1 - st) - 0.12 * st * surf[i] - 0.1 * wet;
      height[i] = pillow * (0.62 + 0.16 * surf[i] + 0.06 * fine[i] + tilt * 0.22 - 0.07 * sp) - (1 - st) * 0.12 * deep - 0.08 * pt - 0.12 * c;
    }
  }
  return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: o.normal };
}

// ---------------- 石積み（城・遺跡の壁）：荒く削った不ぞろいの石。テクスチャ1枚＝3.2m ----------------
defineSurface('masonry', {
  size: 512,
  defaults: { scale: 1 / 3.2, normal: 1.0, macro: 0.35, macroScale: 0.17, baseAO: [0.5, 1.5] },
  gen: (n) => masonryGen(n, { seed: 800, rows: [36, 110], cols: [56, 240], joint: 1.6, pillow: 12, rough: 18, tone: [0.55, 1.25], mortar: 0.46, tintBlocks: 0.3, grime: 0.4, damp: 0.3, split: 0.35, corner: 14, pits: 0.05, course: 2.9 / 3.2, normal: 2.0 }),
});

// ---------------- 切り石（柱・柱の帯・ゲート・門柱）：大きめでそろった石。目地は細い ----------------
defineSurface('ashlar', {
  size: 512,
  defaults: { scale: 1 / 2.4, normal: 1.0, macro: 0.3 },
  gen: (n) => masonryGen(n, { seed: 820, rows: [84, 150], cols: [120, 260], joint: 1.4, pillow: 12, rough: 9, tone: [0.6, 1.22], mortar: 0.62, tintBlocks: 0.3, grime: 0.32, damp: 0.25, split: 0.25, corner: 12, pits: 0.025, normal: 2.4 }),
});

/**
 * 敷石（cells=2 の図鑑）：テクスチャを 2×2 のセル（1つ＝2m 角）に分け、セルごとに石の割り方を変える
 * （1枚石・2枚・3枚・4枚）。セルの縁は必ず目地にする（隣のセルとつながる）。ワールドのセルごとに絵と向きが選ばれる
 */
function flagstoneGen(n, o) {
  const R = rng(900);
  const k = n / 512;
  const C = n / 2; // セル1つのピクセル数
  const surf = fbm(n, 10, 5, 901);
  const fine = fbm(n, 40, 2, 902);
  const wear = fbm(n, 5, 3, 903);
  const wx = fbm(n, 6, 3, 904);
  const wy = fbm(n, 6, 3, 905);
  const crk = blur(cracks(n, 906, { count: Math.round(16 * k * k), len: [40 * k, 140 * k], width: 1.0 * k, wiggle: 0.25, kink: 0.05, branch: 0.01 }), n, 1);
  const crkSel = fbm(n, 3, 3, 907);
  const chip = fbm(n, 24, 3, 908);
  const pit = pits(n, 26, 909, 0.07, 0.18);
  const stain = fbm(n, 7, 4, 911);
  // セルごとの割り方（セルの中の座標 0〜C の長方形の並び）
  const plans = [
    [[0, 0, 1, 1]],
    (() => { const a = 0.5 + (R() - 0.5) * 0.2; return [[0, 0, 1, a], [0, a, 1, 1]]; })(),
    (() => { const a = 0.42 + R() * 0.16; const b = 0.4 + R() * 0.2; return [[0, 0, a, 1], [a, 0, 1, b], [a, b, 1, 1]]; })(),
    (() => { const a = 0.45 + R() * 0.1; const b = 0.4 + R() * 0.2; const c = 0.4 + R() * 0.2; return [[0, 0, a, b], [a, 0, 1, c], [0, b, a, 1], [a, c, 1, 1]]; })(),
  ];
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  const J = 2.0 * k;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const cell = (y >= C ? 2 : 0) + (x >= C ? 1 : 0);
      const lx = x % C;
      const ly = y % C;
      // セルの縁（まっすぐ）までの距離
      const eb = Math.min(lx, C - 1 - lx, ly, C - 1 - ly);
      // セルの中の目地（ゆがめる）
      const gx = (lx + (wx[i] - 0.5) * 6 * k) / C;
      const gy = (ly + (wy[i] - 0.5) * 6 * k) / C;
      let ei = 1e9;
      let sid = 0;
      const plan = plans[cell];
      for (let si = 0; si < plan.length; si++) {
        const p = plan[si];
        if (gx >= p[0] && gx < p[2] && gy >= p[1] && gy < p[3]) {
          sid = si;
          const d = Math.min(p[0] > 0 ? gx - p[0] : 9, p[2] < 1 ? p[2] - gx : 9, p[1] > 0 ? gy - p[1] : 9, p[3] < 1 ? p[3] - gy : 9) * C;
          if (d < ei) ei = d;
        }
      }
      const e = Math.min(eb, ei) - (chip[i] - 0.5) * 4 * k;
      const st = smoothstep(J, J + 3.5 * k, e);
      const id = hash(cell, sid, 910);
      const tone = 0.62 + 0.6 * id * id;
      const broken = hash(sid + 3, cell, 912) < 0.3 ? 1 : 0; // 割れた石（ひびが通る）
      const c = crk[i] * Math.max(broken, smoothstep(0.45, 0.62, crkSel[i])) * st;
      const pt = pit[i] * st;
      const worn = smoothstep(0.35, 0.8, wear[i]) * st;
      const dirt = smoothstep(0.55, 0.85, stain[i]);
      lum[i] = (st * tone * (0.84 + 0.26 * surf[i] + 0.1 * (fine[i] - 0.5)) * (1 - 0.3 * pt) * (1 - 0.18 * dirt) + (1 - st) * (0.38 + 0.2 * fine[i])) * (1 - 0.5 * c);
      mask[i] = o.hot
        ? clamp01(crk[i] * 1.4 * st * smoothstep(0.4, 0.7, wear[i]) + (1 - st) * 0.35 * smoothstep(0.7, 0.85, wear[i])) // 熱い所の割れ目（と、ごく一部の目地）だけ光る
        : clamp01((1 - st) * 0.7 + st * (smoothstep(0.6, 0.85, surf[i]) * 0.3 + dirt * 0.45) + c * 0.4);
      cav[i] = (0.35 + 0.65 * st) * (1 - 0.4 * pt) * (1 - 0.5 * c);
      rough[i] = 1.04 - 0.22 * worn + 0.06 * (1 - st);
      height[i] = st * (0.72 + 0.16 * surf[i] + 0.06 * fine[i] + (id - 0.5) * 0.16) - 0.08 * pt - 0.16 * c;
    }
  }
  return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: 3.0 };
}

defineSurface('flagstone', {
  size: 512,
  defaults: { scale: 0.25, cells: 2, normal: 1.0, macro: 0.3, macroScale: 0.11 },
  gen: (n) => flagstoneGen(n, {}),
});

// ---------------- 焼けた敷石（火山の床）：割れ目と目地が熱い所だけほのかに光る（emis） ----------------
defineSurface('hotstone', {
  size: 512,
  defaults: { scale: 0.25, cells: 2, normal: 1.0, macro: 0.3, macroScale: 0.11, emis: true, emisFloor: 0 },
  gen: (n) => flagstoneGen(n, { hot: true }),
});

/**
 * 自然の岩：大きなうねり・とがった尾根（リッジ）・細かいざらつき・うねるひび・地衣類や苔の斑（tint）
 * o.strata：横じまの地層の強さ（砂岩）
 */
function rockGen(n, o) {
  const base = fbm(n, 5, 6, o.seed + 1);
  const fine = fbm(n, 36, 3, o.seed + 3);
  const crk = blur(cracks(n, o.seed + 6, { count: o.cracks ?? 3, len: [60, 180], width: 1.1, wiggle: 0.2, kink: 0.05, branch: 0.004 }), n, 1);
  const speck = fbm(n, 96, 2, o.seed + 16); // 石肌の細かい粒
  const lich = fbm(n, 9, 4, o.seed + 9);
  const strata = o.strata ? stretchFbm(n, 2, 7, 5, o.seed + 10, 0.6) : null; // 厚さのそろわない地層の帯
  // 割れた面（ファセット）：大きな塊と小さな面。面ごとに傾き・明るさが違い、境目は浅い溝になる
  // 多角形の形がそのまま見えないように、ゆがませてから使う
  const wx = fbm(n, 4, 4, o.seed + 13);
  const wy = fbm(n, 4, 4, o.seed + 14);
  const big = worley(n, o.facets[0], o.seed + 11, 1, true, wx, wy, n * 0.12);
  const small = worley(n, o.facets[1], o.seed + 12, 1, true, wx, wy, n * 0.08);
  const seamSel = fbm(n, 4, 3, o.seed + 15); // 境目が溝として見える所（ほかは面の向きの違いだけ）
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const a1 = big.id[i] * 6.2832;
    const a2 = small.id[i] * 6.2832;
    const s1 = 0.35 + 0.65 * hash(Math.floor(big.id[i] * 9973), 1, o.seed); // 傾きの強さ
    const t1 = (big.dx[i] * Math.cos(a1) + big.dy[i] * Math.sin(a1)) * s1;
    const t2 = small.dx[i] * Math.cos(a2) + small.dy[i] * Math.sin(a2);
    const seam1 = (1 - smoothstep(0.0, 0.06, big.f2[i] - big.f1[i])) * smoothstep(0.35, 0.6, seamSel[i]);
    const up = -Math.sin(a1) * s1 * 0.5 - Math.sin(a2) * 0.2; // 上（+v）を向いた面ほど明るい（光の焼き込み）
    const c = crk[i];
    const st = strata ? strata[i] : 0.5;
    // 面の境目は細い線にしない（ひび割れの網＝乾いた泥に見えるので）：明るさの差と浅いくぼみだけ
    lum[i] = (0.7 + 0.3 * base[i] + 0.18 * (fine[i] - 0.5) + 0.12 * (speck[i] - 0.5) + 0.16 * (big.id[i] - 0.5) + 0.06 * (small.id[i] - 0.5) + 0.2 * up + (st - 0.5) * 0.5 * (o.strata || 0)) * (1 - 0.12 * seam1) * (1 - 0.35 * c);
    mask[i] = clamp01(smoothstep(0.56, 0.76, lich[i]) * (0.55 + 0.45 * fine[i]) * (1 - c) + seam1 * 0.3 * smoothstep(0.45, 0.7, lich[i]));
    cav[i] = (1 - 0.22 * seam1) * (1 - 0.45 * c) * (0.8 + 0.2 * base[i]);
    rough[i] = 1.0 + 0.08 * (fine[i] - 0.5);
    // 面の傾きは境目で 0 に戻す（高さが境目で段にならない＝細い線が出ない）
    const soft1 = smoothstep(0.0, 0.14, big.f2[i] - big.f1[i]);
    const soft2 = smoothstep(0.0, 0.1, small.f2[i] - small.f1[i]);
    height[i] = base[i] * 0.25 + t1 * 0.5 * soft1 + t2 * 0.06 * soft2 + fine[i] * 0.08 + speck[i] * 0.03 + (st - 0.5) * 0.3 * (o.strata || 0) - seam1 * 0.06 - c * 0.14;
  }
  return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: o.normal };
}

// ---------------- 岩（岩盤・飾りの岩・崖・浮き島） ----------------
defineSurface('rock', {
  size: 512,
  defaults: { scale: 0.3, normal: 1.0, macro: 0.4, macroScale: 0.15 },
  gen: (n) => rockGen(n, { seed: 1000, facets: [5, 13], normal: 3.0 }),
});

// ---------------- 砂岩（岩の迷宮の壁）：横じまの地層 ----------------
defineSurface('sandstone', {
  size: 512,
  defaults: { scale: 0.28, normal: 1.0, macro: 0.4, macroScale: 0.15 },
  gen: (n) => rockGen(n, { seed: 1100, facets: [3, 8], strata: 1.1, cracks: 3, normal: 2.6 }),
});

// ---------------- 玄武岩（火山）：黒くざらついた岩。光るのは少数の大きな割れ目の芯と、その近くの細い割れ目だけ ----------------
// （同じ太さ・同じ密度の光る線が全面に走ると落書きに見えるので、光る所は長さの途中で熱い区間だけ・大きな黒い面を残す。
//   さらに材質の emisUp・emisHigh で、上を向いた面と高い所の光を弱める）
defineSurface('basalt', {
  size: 512,
  defaults: { scale: 0.14, normal: 1.0, macro: 0.35 },
  gen(n) {
    // 土台は自然の岩（割れた面・浅い溝）。そこに黒い割れ目と、熱い区間だけ光る割れ目・気泡の穴を足す
    const r = rockGen(n, { seed: 1200, facets: [4, 11], normal: 3.2 });
    const main = cracks(n, 1205, { count: 5, len: [200, 420], width: 2.6, wiggle: 0.09, kink: 0.012, branch: 0.008 });
    const mainB = blur(main, n, 3); // 大きな割れ目のまわりの熱のにじみ
    const near = blur(main, n, 16); // 大きな割れ目の近さ
    const sub = blur(cracks(n, 1206, { count: 22, len: [16, 56], width: 0.8, wiggle: 0.28, kink: 0.03, branch: 0 }), n, 1);
    const hot = fbm(n, 2, 3, 1207); // 熱い区間（割れ目の長さの途中で光ったり消えたり）
    const hot2 = fbm(n, 9, 3, 1209); // 光の強さのむら（太さ・明るさに差をつける）
    const vp = pits(n, 30, 1208, 0.12, 0.2); // 気泡の穴
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const h = smoothstep(0.5, 0.7, hot[i]) * (0.4 + 0.6 * hot2[i]);
      const nearK = smoothstep(0.015, 0.1, near[i]);
      const dark = clamp01(main[i] + mainB[i] * 0.4 + sub[i] * 0.6);
      const v = vp[i];
      lum[i] = r.lum[i] * (1 - 0.6 * dark) * (1 - 0.3 * v);
      mask[i] = clamp01(main[i] * h * 1.1 + mainB[i] * 0.3 * h + sub[i] * nearK * h * 0.5);
      cav[i] = r.cav[i] * (1 - 0.55 * dark) * (1 - 0.35 * v);
      height[i] = r.height[i] - dark * 0.25 - v * 0.1;
    }
    return { lum: meanOne(lum), mask, cav, rough: r.rough, height, normal: 3.2 };
  },
});

// ---------------- 溶岩（川）：黒く冷えた皮の板と、その割れ目から光る溶けた岩。flow で流す ----------------
defineSurface('lava', {
  size: 512,
  defaults: { scale: 0.16, normal: 0.8, emis: true, emisFloor: 0.04 },
  gen(n) {
    const plates = worley(n, 8, 1301, 1);
    const hot = fbm(n, 4, 5, 1303);
    const swirl = fbm(n, 12, 4, 1304);
    const wx = fbm(n, 4, 4, 1305);
    const wy = fbm(n, 4, 4, 1306);
    // 板の境目をうねらせる（ゆがませた座標で境目の距離を読む）
    const gapF = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) gapF[i] = plates.f2[i] - plates.f1[i];
    const gapW = warp(gapF, n, wx, wy, 40);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const gap = 1 - smoothstep(0.0, 0.08 + 0.3 * hot[i], gapW[i]);
      const melt = smoothstep(0.52, 0.8, hot[i]); // 皮が溶けて広く光る所
      const m = clamp01(Math.max(gap, melt * (0.65 + 0.35 * swirl[i])));
      mask[i] = m;
      lum[i] = 0.16 + 0.2 * swirl[i] + 1.25 * m;
      cav[i] = 0.7 + 0.3 * m;
      rough[i] = 1.08 - 0.6 * m;
      height[i] = (1 - m) * (0.55 + 0.25 * (1 - plates.f1[i]) + 0.2 * swirl[i]);
    }
    return { lum, mask, cav, rough, height: blur(height, n, 2), normal: 2.2 };
  },
});

export const WORLD_KINDS_B = ['masonry', 'ashlar', 'flagstone', 'rock', 'sandstone', 'basalt', 'lava'];
