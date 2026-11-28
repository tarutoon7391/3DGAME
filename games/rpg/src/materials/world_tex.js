// ワールドの質感の種類（W2 材質担当）その1：地面と植物（草地・草原・葉の茂み・土・樹皮）
// surface.js の defineSurface で登録する。各種類の gen(n) は n×n の層（lum・mask・rough・cav・height）を返す（説明は surface.js）
// defaults の scale は「1m あたりの繰り返し回数」（テクスチャ1枚の大きさ＝1/scale m）
// 石・岩・溶岩などは world_tex_b.js、木の板・布・氷・金属などは world_tex_c.js、
// 地層の岩壁・風化した石・森の小道・火山の床・踏み固めた土は world_tex_d.js、溶岩の滝は world_tex_e.js
import { defineSurface } from './surface.js';
import { fbm, worley, field, blur, smoothstep, clamp01, rng, stamp, sample, stretchFbm, cracks, normalize } from './noise.js';

/** 平均が 1 になるように明るさをそろえる（材質の色がそのまま平均の色になる） */
function meanOne(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const k = a.length / Math.max(1e-6, s);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

/**
 * 草：細い葉（線）を何万本も「はんこ」で押して重ねる。上に重なった葉ほど高く明るい。葉の少ない所は暗い土がのぞく
 * o.len：葉の長さ（ピクセル、512 のとき）、o.lean：葉の向きのそろい（null でばらばら＝真上から見た芝）、o.dry：枯れ葉の割合
 * o.bare：踏まれて土が出た所の多さ（0〜1）、o.tall：背の高い枯れ草の房の多さ、o.flowers：小さな花の数（512 のとき）
 */
function grassGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  const dens = fbm(n, 6, 4, o.seed + 1); // 茂り具合（数十 cm の斑）
  const dry = fbm(n, 4, 4, o.seed + 2); // 枯れやすい所
  const soil = fbm(n, 24, 3, o.seed + 3);
  const bareF = fbm(n, 3, 4, o.seed + 4); // 踏まれた所（大きな斑）
  const tallF = fbm(n, 5, 3, o.seed + 5); // 背の高い草の房
  const H = new Float32Array(n * n);
  const L = new Float32Array(n * n);
  const M = new Float32Array(n * n);
  const bare = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    H[i] = -0.2;
    L[i] = 0.3 + 0.16 * soil[i];
    M[i] = 0.75; // 土は枯れ色（tint）に寄せる
    bare[i] = (o.bare || 0) * smoothstep(0.55, 0.75, bareF[i]);
    L[i] += 0.42 * bare[i]; // 踏まれた所は乾いた明るい土
    M[i] += 0.2 * bare[i];
  }
  // 踏まれて土が出た所の小石
  if (o.bare) {
    for (let p = 0; p < Math.round(500 * k * k); p++) {
      const x = R() * n;
      const y = R() * n;
      if (R() > bare[(y | 0) * n + (x | 0)] * 1.4) continue;
      const r = (1 + R() * R() * 3.5) * k;
      const br = 0.9 + 0.5 * R();
      stamp(n, x, y, r, r * (0.6 + 0.35 * R()), R() * Math.PI, (i, u, v, d) => {
        const h = -0.1 + 0.15 * Math.sqrt(1 - d);
        if (h > H[i]) {
          H[i] = h;
          L[i] = 0.5 * br * (0.85 + 0.2 * -v);
          M[i] = 0.3;
        }
      });
    }
  }
  const count = Math.round(n * n * o.blades);
  for (let b = 0; b < count; b++) {
    const x = R() * n;
    const y = R() * n;
    const i0 = (y | 0) * n + (x | 0);
    const d = dens[i0];
    if (R() > (0.3 + 0.85 * d) * (1 - bare[i0])) continue; // まばらな所・踏まれた所は土が見える
    const tall = o.tall ? smoothstep(0.62, 0.8, tallF[i0]) * o.tall : 0;
    const len = (o.len[0] + R() * (o.len[1] - o.len[0])) * k * (1 + 0.9 * tall);
    const wid = (0.75 + R() * 0.7) * k;
    const ang = o.lean == null ? R() * Math.PI * 2 : o.lean + (R() - 0.5) * o.leanVar;
    const h0 = R() * 0.45 + d * 0.35 + tall * 0.3;
    const isDry = R() < 0.04 + o.dry * smoothstep(0.42, 0.78, dry[i0]) + tall * 0.6 ? 1 : 0;
    const br = 0.72 + 0.56 * R();
    stamp(n, x, y, len * 0.5, wid * 0.5, ang, (i, u, v) => {
      const t = (u + 1) * 0.5; // 0＝根元 → 1＝葉先
      const h = h0 + t * 0.55;
      if (h > H[i]) {
        H[i] = h;
        L[i] = br * (0.5 + 0.7 * t) * (1 - 0.3 * Math.abs(v));
        M[i] = isDry * (0.55 + 0.45 * t);
      }
    });
  }
  // 小さな花（白・黄の点。明るく、tint の枯れ色に寄せて黄みに）
  for (let f = 0; f < Math.round((o.flowers || 0) * k * k); f++) {
    const x = R() * n;
    const y = R() * n;
    const r = (1.1 + R() * 0.8) * k;
    const yellow = R() < 0.5;
    stamp(n, x, y, r, r, 0, (i, u, v, d) => {
      if (H[i] < 1.2) {
        H[i] = 1.2;
        L[i] = 1.7 - 0.4 * d;
        M[i] = yellow ? 0.8 : 0.15;
      }
    });
  }
  const lum = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const e = Math.max(smoothstep(-0.2, 0.8, H[i]), bare[i] * 0.8); // 踏まれた土は影にしない
    lum[i] = L[i] * (0.55 + 0.6 * e);
    cav[i] = 0.5 + 0.5 * e;
    rough[i] = 1.08 - 0.16 * e;
  }
  return { lum: meanOne(lum), mask: M, cav, rough, height: blur(H, n, 1), normal: o.normal };
}

// ---------------- 草地（森の地面）：短い葉がばらばらの向きに茂る ----------------
defineSurface('grass', {
  size: 512,
  defaults: { scale: 0.25, macro: 0.55, macroScale: 0.16, normal: 0.8 },
  gen: (n) => grassGen(n, { seed: 300, blades: 0.2, len: [6, 13], lean: null, dry: 0.3, normal: 2.2 }),
});

// ---------------- 草原（高原の地面）：長めの葉が風で同じ向きに寝る。枯れた葉が多い ----------------
defineSurface('meadow', {
  size: 512,
  defaults: { scale: 0.22, macro: 0.65, macroScale: 0.14, normal: 0.8 },
  gen: (n) => grassGen(n, { seed: 310, blades: 0.17, len: [10, 22], lean: 0.5, leanVar: 1.4, dry: 0.65, bare: 0.7, tall: 1, flowers: 90, normal: 2.0 }),
});

/**
 * 葉の茂み：ゆがんだ丸い房（ドーム）を並べ、その表面に小さな葉の楕円を何万枚も重ねて押す。
 * 房と房の間は奥まって暗く、房の上側（+v＝壁では上）は光が当たって明るい（画質 low でも丸みが見えるように光を焼き込む）。
 * 葉1枚ずつの明暗は控えめにして（細かいちらつきを抑える）、房の単位の明暗を大きくする
 * o.leaf：葉の半分の長さ（ピクセル、512 のとき）、o.big：大きなうねりの数、o.mid：房の数、o.young：明るい若葉（tint）の割合
 */
function foliageGen(n, o) {
  const R = rng(o.seed);
  const k = n / 512;
  const hills = fbm(n, o.big, 4, o.seed + 1);
  const wx = fbm(n, 5, 3, o.seed + 6);
  const wy = fbm(n, 5, 3, o.seed + 7);
  const cl = worley(n, o.mid, o.seed + 2, 1, false, wx, wy, n * 0.13); // 房（ゆがんだ丸）
  const cl2 = worley(n, Math.round(o.mid * 1.8), o.seed + 8, 1, false, wy, wx, n * 0.08); // 小さな房
  const gate = fbm(n, 6, 3, o.seed + 9); // 房の境目の影がはっきりする所
  const tone = fbm(n, 4, 4, o.seed + 3);
  const fine = fbm(n, 14, 3, o.seed + 4);
  const surf = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const q = cl.f1[i] / Math.max(1e-4, cl.f2[i]); // 0＝房の中心、1＝隣の房との境目
    const q2 = cl2.f1[i] / Math.max(1e-4, cl2.f2[i]);
    const g = 0.45 + 0.55 * smoothstep(0.35, 0.7, gate[i]); // 境目が溶け合う所と深い所
    const dome = 1 - g * (1 - Math.sqrt(Math.max(0, 1 - q * q * q)));
    const dome2 = Math.sqrt(Math.max(0, 1 - q2 * q2));
    surf[i] = 0.42 * dome + 0.16 * dome2 + 0.3 * hills[i] + 0.1 * fine[i] + 0.1 * cl.id[i];
  }
  normalize(surf);
  const H = new Float32Array(n * n);
  const L = new Float32Array(n * n);
  const M = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    H[i] = surf[i] - 0.5;
    L[i] = 0.3 + 0.1 * tone[i];
  }
  const leaf = o.leaf * k;
  const count = Math.round((n * n * o.density) / (Math.PI * leaf * leaf * 0.5));
  for (let b = 0; b < count; b++) {
    const x = R() * n;
    const y = R() * n;
    const s = sample(surf, n, x, y);
    const depth = s + (R() - 0.72) * 0.3; // 多くは房の表面のすぐ内側
    const len = leaf * (0.7 + 0.6 * R());
    const wid = len * (0.45 + 0.2 * R());
    const ang = R() * Math.PI * 2;
    const g = R() * Math.PI * 2;
    const gc = Math.cos(g);
    const gs = Math.sin(g);
    const br = 0.86 + 0.28 * R();
    const young = R() < o.young * (0.2 + 1.6 * smoothstep(0.35, 0.8, tone[(y | 0) * n + (x | 0)])) ? 0.6 + 0.4 * R() : 0; // 若葉は斑に固まる
    stamp(n, x, y, len, wid, ang, (i, u, v, d) => {
      const h = depth + (1 - d) * 0.05;
      if (h > H[i]) {
        H[i] = h;
        L[i] = br * (0.9 + 0.16 * (u * gc + v * gs)) * (1 - 0.15 * d) * (Math.abs(v) < 0.12 ? 0.93 : 1); // 葉脈
        M[i] = young;
      }
    });
  }
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  // 房の上側（+v）ほど明るく、下側は暗く（光の焼き込み）。房の間は深い影
  const sb = blur(surf, n, 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const e = smoothstep(0.1, 0.92, H[i]); // 外側ほど 1
      const up = (sb[((y + 4) % n) * n + x] - sb[((y - 4 + n) % n) * n + x]) * 5.5;
      const light = Math.max(0.5, Math.min(1.35, 0.92 + up));
      const deep = o.deep ?? 0.26; // 奥の暗さの下限（大きいほど細かい葉の明暗がおだやか）
      lum[i] = L[i] * (deep + (1.16 - deep) * e) * light * (0.88 + 0.24 * tone[i]);
      mask[i] = clamp01(M[i] * (0.3 + 0.9 * e) * (0.6 + 0.4 * clamp01(up + 0.5)) + 0.3 * smoothstep(0.62, 0.9, tone[i]) * e);
      cav[i] = deep * 0.75 + (1 - deep * 0.75) * smoothstep(0.05, 0.75, H[i]);
      rough[i] = 0.84 + 0.28 * (1 - e);
    }
  }
  return { lum: meanOne(lum), mask, cav, rough, height: blur(H, n, 1), normal: o.normal };
}

// ---------------- 生け垣（迷路の壁と笠石）：細かい葉がびっしり詰まった刈り込み ----------------
defineSurface('hedge', {
  size: 512,
  defaults: { scale: 0.26, normal: 1.0, macro: 0.6, macroScale: 0.22 },
  gen: (n) => foliageGen(n, { seed: 400, leaf: 4.6, big: 3, mid: 8, density: 2.6, young: 0.3, deep: 0.42, normal: 3.0 }),
});

// ---------------- 木の葉（遠くの木・茂み・シダ）：葉が大きめで房がはっきりした茂み ----------------
defineSurface('foliage', {
  size: 512,
  defaults: { scale: 0.5, normal: 1.0, macro: 0.3 },
  gen: (n) => foliageGen(n, { seed: 410, leaf: 6.5, big: 3, mid: 6, density: 2.2, young: 0.2, normal: 3.0 }),
});

// ---------------- 土（道・古戦場や峡谷の地面）：踏み固めた土に小石と乾いたひび ----------------
defineSurface('dirt', {
  size: 512,
  defaults: { scale: 0.3, normal: 1.0, macro: 0.5, macroScale: 0.15 },
  gen(n) {
    const R = rng(600);
    const k = n / 512;
    const base = fbm(n, 6, 5, 601);
    const fine = fbm(n, 48, 2, 602);
    const damp = fbm(n, 3, 4, 603);
    const crack = blur(cracks(n, 606, { count: 10, len: [30, 110], width: 0.9, wiggle: 0.35, kink: 0.08, branch: 0.02 }), n, 1);
    const crackSel = fbm(n, 3, 3, 607);
    const gravel = fbm(n, 5, 4, 608); // 小石が多い所と少ない所
    const H = field(n, (x, y, i) => base[i] * 0.35 + fine[i] * 0.12);
    const L = field(n, (x, y, i) => 0.82 + 0.3 * base[i] + 0.16 * (fine[i] - 0.5));
    const M = field(n, (x, y, i) => 0.6 * smoothstep(0.55, 0.8, damp[i]));
    const C = new Float32Array(n * n).fill(1);
    // 小石：少し盛り上がった明るい粒と、半分埋まった暗い粒
    const peb = Math.round(1100 * k * k);
    for (let p = 0; p < peb; p++) {
      const x = R() * n;
      const y = R() * n;
      if (R() > smoothstep(0.45, 0.8, gravel[(y | 0) * n + (x | 0)]) * 1.3) continue; // 小石は寄り集まる（まばらな所は無い）
      const r = (0.9 + R() * R() * R() * 7) * k;
      const br = R() < 0.6 ? 1.0 + 0.25 * R() : 0.7 + 0.2 * R();
      const tilt = R() * Math.PI * 2;
      const tc = Math.cos(tilt);
      const ts = Math.sin(tilt);
      const sink = R() * 0.2; // 埋まり具合
      stamp(n, x, y, r, r * (0.5 + 0.45 * R()), R() * Math.PI, (i, u, v, d) => {
        const h = 0.38 - sink + 0.25 * Math.sqrt(1 - d);
        if (h > H[i]) {
          H[i] = h;
          L[i] = br * (0.85 + 0.25 * (u * tc + v * ts));
          M[i] *= 0.3;
          C[i] = d > 0.75 ? 0.6 : 1; // 小石の縁の影
        }
      });
    }
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const c = crack[i] * smoothstep(0.55, 0.7, crackSel[i]) * (1 - M[i]); // 乾いた所だけひび
      lum[i] = L[i] * (1 - 0.4 * c);
      mask[i] = M[i];
      cav[i] = C[i] * (1 - 0.55 * c) * (0.8 + 0.2 * base[i]);
      rough[i] = 1.05 - 0.2 * M[i];
      height[i] = H[i] - 0.15 * c;
    }
    return { lum: meanOne(lum), mask, cav, rough, height: blur(height, n, 1), normal: 2.4 };
  },
});

// ---------------- 樹皮（木の幹）：縦の深い割れ目と、その間の板状の皮。苔・地衣類の斑 ----------------
defineSurface('bark', {
  size: 256,
  defaults: { scale: 1.2, normal: 1.0 },
  gen(n) {
    const fis = stretchFbm(n, 10, 2, 4, 701); // 縦に長い割れ目
    const wob = stretchFbm(n, 3, 6, 3, 702);
    const plate = fbm(n, 12, 3, 703);
    const lich = fbm(n, 6, 4, 704);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const f = Math.abs(fis[i] * 0.8 + wob[i] * 0.2 - 0.5) * 2; // 0＝割れ目の底
      const ridgeH = smoothstep(0.05, 0.45, f);
      lum[i] = (0.45 + 0.75 * ridgeH) * (0.85 + 0.3 * plate[i]);
      mask[i] = smoothstep(0.58, 0.8, lich[i]) * ridgeH;
      cav[i] = 0.35 + 0.65 * ridgeH;
      height[i] = ridgeH * 0.8 + plate[i] * 0.2;
    }
    return { lum: meanOne(lum), mask, cav, height, normal: 2.6 };
  },
});

export const WORLD_KINDS_A = ['grass', 'meadow', 'hedge', 'foliage', 'dirt', 'bark'];
