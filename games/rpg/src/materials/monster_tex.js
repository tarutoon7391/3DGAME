// ボス・大型モンスターの質感の種類（W2 材質担当 M）。部品のローカル座標で貼る（space: 'object'）
// surface.js の defineSurface で登録する。gen(n) の各層の意味は surface.js の説明どおり
//   lum：明るさの倍率（1＝そのまま）、mask：2つ目の色（tint）を混ぜる所、rough：粗さの倍率、cav：くぼみ（1＝なし）、height：凹凸の元
// 模様の向き：投影面の v（テクスチャの縦）は、横の面では +Y（上）、上の面では +Z（頭の向き）になる。
// だから「うろこの自由縁は -v（下・しっぽ側）」「毛の流れは v に沿う」で作ると、胴の横でも背中でも自然な向きになる
// 名前は m_ で始める（キャラ用の char_tex.js の種類と重ならないように）
import { defineSurface } from './surface.js';
import { fbm, perlin, perlin2, worley, smoothstep, stretchFbm, sample, hash } from './noise.js';

const ridged = (v) => 1 - Math.abs(v * 2 - 1); // 0.5 の所が 1 の細い線になる

/** 明るさの平均を 1 にそろえる（材質の色がそのまま平均の色になるように） */
function meanOne(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  const k = a.length / Math.max(1e-6, s);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

// うろこ：屋根瓦のように重なったうろこ。上（+v）の行が下の行の根元にかぶさり、下（-v）の縁が自由縁
defineSurface('m_scale', {
  size: 256,
  defaults: { space: 'object', scale: 0.9, normal: 1, rough: 1 },
  gen(n) {
    const C = 8; // 1枚の列の数
    const R = 12; // 行の数（偶数：半分ずらした行が上下でつながる）
    const cw = n / C;
    const ch = n / R;
    const wc = (c) => ((c % C) + C) % C;
    const wr = (r) => ((r % R) + R) % R;
    const mott = fbm(n, 4, 4, 301);
    const pit = perlin(n, 48, 302);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      const rTop = Math.floor(y / ch) + 1;
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        let bd = 9;
        let bx = 0;
        let by = 0;
        let brad = 1;
        let bid = 0;
        // 上の行から順に「この点を覆ううろこ」を探す（最初に見つかった行がいちばん上に重なっている）
        for (let r = rTop; r >= rTop - 3 && bd > 8; r--) {
          const off = wr(r) & 1 ? cw * 0.5 : 0;
          const c0 = Math.floor((x - off) / cw);
          for (let c = c0 - 1; c <= c0 + 1; c++) {
            const id = hash(wc(c), wr(r), 303);
            const rad = cw * (0.56 + 0.12 * hash(wc(c), wr(r), 304));
            const cx = (c + 0.5) * cw + off + (id - 0.5) * cw * 0.14;
            const cy = (r + 0.5) * ch + (hash(wc(c), wr(r), 305) - 0.5) * ch * 0.2;
            const dx = x - cx;
            const dy = y - cy;
            // U 字の形：中心より上は帯のまま上の行の下へもぐり、下は半円の自由縁
            const d = dy >= 0 ? Math.abs(dx) / rad : Math.sqrt(dx * dx + dy * dy) / rad;
            if (d < 1 && d < bd) {
              bd = d;
              bx = dx;
              by = dy;
              brad = rad;
              bid = id;
            }
          }
        }
        const t = -by / brad; // 0＝中心、1＝自由縁（下）。マイナス＝上のうろこの下へもぐる根元
        const edge = 1 - bd;
        let h = (0.3 + 0.5 * smoothstep(-0.9, 0.7, t)) * (1 - 0.3 * (bx / brad) ** 2);
        h += 0.1 * Math.max(0, 1 - Math.abs(bx) / (brad * 0.16)) * smoothstep(-0.6, 0.4, t); // 真ん中の稜（竜らしさ）
        h *= 0.25 + 0.75 * smoothstep(0, 0.2, edge);
        height[i] = h + 0.04 * (pit[i] - 0.5);
        cav[i] = 0.42 + 0.58 * smoothstep(0.08, 0.55, h);
        lum[i] = (0.84 + 0.32 * (bid - 0.5)) * (0.88 + 0.24 * mott[i]) * (0.82 + 0.3 * h) + 0.05 * (pit[i] - 0.5);
        mask[i] = Math.max(smoothstep(0.72, 0.97, bd) * (t > 0.1 ? 1 : 0.25), bid > 0.86 ? 0.55 : 0); // 自由縁の明るい縁・ところどころ色の違ううろこ
        rough[i] = 0.72 + 0.5 * (1 - smoothstep(0.1, 0.7, h)) + 0.12 * (pit[i] - 0.5);
      }
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 3 };
  },
});

/** 毛の共通の作り方。px・py：毛の筋の細かさ、cx・cy：毛束の細かさ、bend：毛の流れのうねり（ピクセル） */
function hairLayers(n, seed, { px, py, cx, cy, bend, tip }) {
  const warp = fbm(n, 4, 3, seed);
  const warp2 = fbm(n, 8, 2, seed + 1);
  const strand = stretchFbm(n, px, py, 3, seed + 2);
  const clump = stretchFbm(n, cx, cy, 3, seed + 3);
  const mott = fbm(n, 3, 4, seed + 4);
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const wx = x + (warp[i] - 0.5) * bend + (warp2[i] - 0.5) * bend * 0.25;
      const s = sample(strand, n, wx, y);
      const c = smoothstep(0.22, 0.78, sample(clump, n, wx, y));
      const h = 0.35 * s + 0.65 * c;
      height[i] = h;
      cav[i] = 0.5 + 0.5 * smoothstep(0.12, 0.6, h);
      lum[i] = 0.6 + 0.32 * s + 0.3 * c + 0.14 * (mott[i] - 0.5);
      mask[i] = smoothstep(tip, tip + 0.25, s * 0.4 + c * 0.6); // 毛先（明るい色を混ぜる所）
      rough[i] = 1.08 - 0.22 * mask[i];
    }
  }
  return { lum: meanOne(lum), mask, rough, cav, height };
}

// 獣の毛（短い毛並み）：細い筋と毛束。筋は v（上・頭の向き）に沿う
defineSurface('m_fur', {
  size: 256,
  defaults: { space: 'object', scale: 1.3, normal: 0.9, rough: 1 },
  gen(n) {
    return { ...hairLayers(n, 311, { px: 56, py: 5, cx: 16, cy: 3, bend: 14, tip: 0.6 }), normal: 2.2 };
  },
});

// たてがみ（長い毛の房）：太い房と深いすき間
defineSurface('m_mane', {
  size: 256,
  defaults: { space: 'object', scale: 1.1, normal: 1, rough: 1 },
  gen(n) {
    return { ...hairLayers(n, 321, { px: 40, py: 2, cx: 9, cy: 1, bend: 26, tip: 0.55 }), normal: 2.8 };
  },
});

// 厚い皮膚（鬼・怪獣・大ダコ）：しわ（細い線）・毛穴・色むら
defineSurface('m_hide', {
  size: 256,
  defaults: { space: 'object', scale: 1.4, normal: 0.8, rough: 1 },
  gen(n) {
    const big = fbm(n, 3, 4, 331);
    const warp = fbm(n, 4, 3, 332);
    const w1 = perlin(n, 6, 333);
    const w2 = perlin(n, 12, 334);
    const w3 = perlin(n, 24, 335);
    const pore = perlin(n, 64, 336);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const wx = x + (warp[i] - 0.5) * 30;
        const wy = y + (warp[i] - 0.5) * 18;
        const cr = Math.min(1, ridged(sample(w1, n, wx, wy)) ** 7 * 0.7 + ridged(sample(w2, n, wx, wy)) ** 9 * 0.5 + ridged(w3[i]) ** 12 * 0.3);
        height[i] = 0.55 + 0.25 * (big[i] - 0.5) - 0.45 * cr + 0.06 * (pore[i] - 0.5);
        lum[i] = 0.9 + 0.26 * (big[i] - 0.5) + 0.06 * (pore[i] - 0.5) - 0.2 * cr;
        cav[i] = 1 - 0.5 * cr;
        mask[i] = smoothstep(0.55, 0.82, big[i]); // まだらの斑
        rough[i] = 0.92 + 0.25 * cr - 0.12 * (pore[i] - 0.5);
      }
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 2 };
  },
});

// 腹の蛇腹（横に並ぶ板）：v に沿って帯がくり返し、帯の境目が溝になる
defineSurface('m_plate', {
  size: 256,
  defaults: { space: 'object', scale: 1.2, normal: 1, rough: 1 },
  gen(n) {
    const B = 8;
    const wob = perlin2(n, 4, 2, 341);
    const fine = stretchFbm(n, 48, 6, 3, 342);
    const mott = fbm(n, 4, 3, 343);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const v = (y / n) * B + (wob[i] - 0.5) * 0.3;
        const band = Math.floor(v);
        const t = v - band;
        const bid = hash(((band % B) + B) % B, 0, 344);
        const prof = Math.sin(Math.PI * t) ** 0.5;
        const groove = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.82, t);
        height[i] = 0.15 + 0.6 * prof * (0.8 + 0.2 * t) + 0.06 * (fine[i] - 0.5);
        lum[i] = (0.84 + 0.16 * prof + 0.14 * (bid - 0.5)) * (0.9 + 0.2 * mott[i]) + 0.04 * (fine[i] - 0.5);
        cav[i] = 0.4 + 0.6 * groove;
        mask[i] = smoothstep(0.62, 0.92, mott[i]);
        rough[i] = 0.75 + 0.45 * (1 - groove) * 0.5 + 0.2 * (1 - groove);
      }
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 2.2 };
  },
});

// 角・爪・牙・骨：年輪のような細い環と、縦の細かいひび
defineSurface('m_bone', {
  size: 256,
  defaults: { space: 'object', scale: 2.5, normal: 0.8, rough: 1 },
  gen(n) {
    const warp = fbm(n, 4, 3, 351);
    const crack = stretchFbm(n, 24, 2, 4, 352);
    const mott = fbm(n, 4, 4, 353);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const ring = Math.sin(((y / n) * 10 + (warp[i] - 0.5) * 1.6) * Math.PI * 2) * 0.5 + 0.5;
        const ck = ridged(crack[i]) ** 10;
        lum[i] = 0.88 + 0.1 * ring + 0.16 * (mott[i] - 0.5) - 0.28 * ck;
        height[i] = 0.5 + 0.18 * ring - 0.5 * ck + 0.1 * mott[i];
        cav[i] = 1 - 0.55 * ck;
        mask[i] = smoothstep(0.58, 0.86, mott[i]); // しみ
        rough[i] = 0.85 + 0.3 * ck - 0.12 * ring;
      }
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 2 };
  },
});

// 翼の膜：薄い皮に血管の網（太い枝と細い枝）と、透けたような色むら
defineSurface('m_membrane', {
  size: 256,
  defaults: { space: 'object', scale: 0.4, normal: 0.7, rough: 1 },
  gen(n) {
    const w = worley(n, 5, 361, 0.9);
    const w2 = worley(n, 13, 362, 1);
    const mott = fbm(n, 4, 4, 363);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const e1 = 1 - smoothstep(0.0, 0.07, w.f2[i] - w.f1[i]);
      const e2 = 1 - smoothstep(0.0, 0.05, w2.f2[i] - w2.f1[i]);
      const vein = Math.max(e1, e2 * 0.5);
      lum[i] = 0.82 + 0.3 * (mott[i] - 0.5) + 0.14 * (1 - Math.min(1, w.f1[i])) - 0.26 * vein;
      mask[i] = vein;
      height[i] = 0.5 + 0.4 * vein + 0.12 * (mott[i] - 0.5);
      cav[i] = 1 - 0.3 * vein;
    }
    return { lum: meanOne(lum), mask, cav, height, normal: 1.6 };
  },
});

// 甲殻（蟹・機械じみた殻・目玉のまぶた）：つやのある板と、板の境目の溝・小さなくぼみ
defineSurface('m_shell', {
  size: 256,
  defaults: { space: 'object', scale: 0.8, normal: 1, rough: 1 },
  gen(n) {
    const w = worley(n, 5, 371, 0.75);
    const pits = worley(n, 36, 372, 1);
    const mott = fbm(n, 4, 4, 373);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const e = smoothstep(0.0, 0.1, w.f2[i] - w.f1[i]);
      const pit = 1 - smoothstep(0.1, 0.22, pits.f1[i]);
      height[i] = 0.25 + 0.6 * e * (1 - 0.4 * Math.min(1, w.f1[i])) - 0.2 * pit;
      lum[i] = (0.82 + 0.3 * (w.id[i] - 0.5)) * (0.9 + 0.2 * mott[i]) * (0.75 + 0.25 * e) - 0.08 * pit;
      cav[i] = 0.45 + 0.55 * e - 0.2 * pit;
      rough[i] = 0.55 + 0.55 * (1 - e) + 0.3 * pit;
      mask[i] = smoothstep(0.78, 0.96, w.id[i]);
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 2.2 };
  },
});

// 岩の体（溶岩の巨人・雲の巨人）：塊とひび。マスク＝ひび
defineSurface('m_rock', {
  size: 256,
  defaults: { space: 'object', scale: 0.7, normal: 1, rough: 1 },
  gen(n) {
    const w = worley(n, 6, 381, 1);
    const f = fbm(n, 6, 5, 382);
    const fine = perlin(n, 40, 383);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const ck = 1 - smoothstep(0.0, 0.06, w.f2[i] - w.f1[i]);
      height[i] = 0.55 * f[i] + 0.12 * fine[i] + 0.25 * Math.min(1, w.f1[i]) - 0.5 * ck;
      lum[i] = (0.78 + 0.3 * (w.id[i] - 0.5)) * (0.85 + 0.3 * (f[i] - 0.5)) - 0.3 * ck;
      cav[i] = 1 - 0.6 * ck;
      mask[i] = ck;
    }
    return { lum: meanOne(lum), mask, cav, height, normal: 2.4 };
  },
});

export const MONSTER_KINDS = ['m_scale', 'm_fur', 'm_mane', 'm_hide', 'm_plate', 'm_bone', 'm_membrane', 'm_shell', 'm_rock'];
