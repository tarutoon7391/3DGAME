// ボス・大型モンスターの質感の種類（W2 材質担当 M）。部品のローカル座標で貼る（space: 'object'）
// surface.js の defineSurface で登録する。gen(n) の各層の意味は surface.js の説明どおり
//   lum：明るさの倍率（1＝そのまま）、mask：2つ目の色（tint）を混ぜる所、rough：粗さの倍率、cav：くぼみ（1＝なし）、height：凹凸の元
// 模様の向き：投影面の v（テクスチャの縦）は、横の面では +Y（上）、上の面では +Z（頭の向き）になる。
// だから「うろこの自由縁は -v（下・しっぽ側）」「毛の流れは v に沿う」で作ると、胴の横でも背中でも自然な向きになる
// 名前は m_ で始める（キャラ用の char_tex.js の種類と重ならないように）
import { defineSurface } from './surface.js';
import { fbm, perlin, perlin2, worley, smoothstep, stretchFbm, sample, hash, cracks, blur } from './noise.js';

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

/**
 * 毛束（房）を屋根瓦のように並べた毛並み。房は根元（+v）が上の房の下にもぐり、先（-v）がとがる涙の形。
 * 房の中の毛の筋は先へ向かって集まるので、まっすぐな縞（木目）にならない
 *   C・R：横・縦の房の数（R は偶数）、len：房の長さ（行の何倍か）、wid：房の幅（列の何倍か・半分）、bend：毛先の曲がり、strands：房の中の筋の数
 */
function furClumps(n, seed, { C = 9, R = 12, len = 2.4, wid = 0.62, bend = 0.6, strands = 3.5 } = {}) {
  const cw = n / C;
  const ch = n / R;
  const L = len * ch;
  const wc = (c) => ((c % C) + C) % C;
  const wr = (r) => ((r % R) + R) % R;
  const mott = fbm(n, 4, 4, seed + 1);
  const fine = perlin(n, 40, seed + 2);
  const lum = new Float32Array(n * n);
  const mask = new Float32Array(n * n);
  const rough = new Float32Array(n * n);
  const cav = new Float32Array(n * n);
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const rHi = Math.floor((y + L * 1.2) / ch);
    const rLo = Math.floor(y / ch) - 2;
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let hit = false;
      // 上の行（大きい r）から探す：最初に当たった房がいちばん上に重なっている
      for (let r = rHi; r >= rLo && !hit; r--) {
        const rr = wr(r);
        const off = rr & 1 ? cw * 0.5 : 0;
        const c0 = Math.floor((x - off) / cw);
        for (let c = c0 - 1; c <= c0 + 1; c++) {
          const cc = wc(c);
          const h1 = hash(cc, rr, seed + 3);
          const h2 = hash(cc, rr, seed + 4);
          const h3 = hash(cc, rr, seed + 5);
          const rootY = (r + 1) * ch + (h1 - 0.5) * ch * 0.35;
          const t = (rootY - y) / (L * (0.85 + 0.3 * h2));
          if (t < 0 || t > 1) continue;
          const cx = (c + 0.5) * cw + off + (h3 - 0.5) * cw * 0.3 + bend * (h1 - 0.5) * 2 * t * t * cw;
          const w = wid * cw * (0.8 + 0.4 * h2) * Math.pow(1 - t, 0.7) * (1 + 0.3 * Math.sin(Math.PI * t));
          const dx = x - cx;
          if (Math.abs(dx) >= w) continue;
          const sx = dx / w;
          const e = 1 - Math.abs(sx);
          const q = 0.5 + 0.5 * Math.cos(Math.PI * (sx * strands + h1 * 7));
          // 毛先はすき間のある筋に分かれる（下の房が透けて見える）。輪郭がうろこのように硬くならないように
          if (t > 0.5 && q < smoothstep(0.5, 1.0, t) * 0.85) continue;
          const hb = (0.3 + 0.7 * smoothstep(0, 0.25, t)) * (1 - 0.45 * t);
          height[i] = hb * Math.sqrt(Math.max(0, 1 - sx * sx)) * (0.82 + 0.18 * q) + 0.03 * (fine[i] - 0.5);
          lum[i] = (0.68 + 0.32 * Math.pow(t, 0.7)) * (0.82 + 0.18 * q) * (0.86 + 0.28 * h3) * (0.9 + 0.2 * mott[i]);
          cav[i] = (0.62 + 0.38 * smoothstep(0, 0.5, e)) * (0.58 + 0.42 * smoothstep(0, 0.3, t));
          mask[i] = smoothstep(0.55, 0.95, t) * smoothstep(0.1, 0.6, e);
          rough[i] = 1.06 - 0.16 * t;
          hit = true;
          break;
        }
      }
      if (!hit) {
        lum[i] = 0.4;
        cav[i] = 0.35;
        rough[i] = 1.1;
      }
    }
  }
  return { lum, mask, rough, cav, height };
}

// 獣の毛（毛束の並んだ毛並み）。房の先がとがって下（-v）を向く：胴の横では下へ垂れ、背中では頭からしっぽへ流れる
defineSurface('m_fur', {
  size: 256,
  defaults: { space: 'object', scale: 1.3, normal: 0.9, rough: 1 },
  gen(n) {
    const f = furClumps(n, 311, { C: 10, R: 12, len: 2.9, wid: 0.56, bend: 0.7, strands: 5 });
    return { lum: meanOne(f.lum), mask: f.mask, rough: f.rough, cav: f.cav, height: f.height, normal: 2.4 };
  },
});

// 焦げた毛と割れ目（溶岩の獣）：暗い毛束に、細い割れ目の筋が走る。マスク＝割れ目（差し色と発光の所）
defineSurface('m_ember', {
  size: 256,
  defaults: { space: 'object', scale: 1.1, normal: 1, rough: 1 },
  gen(n) {
    const f = furClumps(n, 391, { C: 9, R: 10, len: 2.7, wid: 0.58, bend: 0.5, strands: 4.5 });
    const ck = blur(cracks(n, 392, { count: 7, len: [90, 220], width: 1.7, wiggle: 0.2, kink: 0.05, branch: 0.025 }), n, 1);
    const glow = fbm(n, 3, 3, 393);
    const mask = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const c = smoothstep(0.18, 0.75, ck[i]) * (0.55 + 0.45 * smoothstep(0.3, 0.6, glow[i]));
      mask[i] = c;
      f.height[i] = f.height[i] * (1 - 0.8 * c) - 0.15 * c;
      f.cav[i] = Math.min(f.cav[i], 1 - 0.35 * smoothstep(0.0, 0.3, ck[i]) * (1 - c));
      f.lum[i] *= 1 - 0.25 * smoothstep(0.05, 0.3, ck[i]);
      f.rough[i] = f.rough[i] * (1 - 0.3 * c);
    }
    return { lum: meanOne(f.lum), mask, rough: f.rough, cav: f.cav, height: f.height, normal: 2.6 };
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

// 厚い皮膚（鬼・怪獣・大ダコ）：なだらかな色むら・まばらな深いしわ・細い血管（マスク＝血管：差し色と、溜めのときに光る所）。
// 細かい点々は入れない（遠目で毛羽立ったじゅうたんに見えるため）
defineSurface('m_hide', {
  size: 256,
  defaults: { space: 'object', scale: 1.4, normal: 0.8, rough: 1 },
  gen(n) {
    const big = fbm(n, 3, 4, 331);
    const warp = fbm(n, 3, 3, 332);
    const w1 = perlin(n, 5, 333);
    const w2 = perlin(n, 9, 334);
    const pore = perlin(n, 20, 336);
    const vein = blur(cracks(n, 337, { count: 8, len: [90, 220], width: 1.3, wiggle: 0.2, kink: 0.03, branch: 0.06 }), n, 1);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const wx = x + (warp[i] - 0.5) * 40;
        const wy = y + (warp[i] - 0.5) * 24;
        const cr = Math.min(1, ridged(sample(w1, n, wx, wy)) ** 16 * 0.8 + ridged(sample(w2, n, wx, wy)) ** 22 * 0.4);
        const v = smoothstep(0.15, 0.8, vein[i]);
        height[i] = 0.55 + 0.3 * (big[i] - 0.5) - 0.2 * cr + 0.025 * (pore[i] - 0.5) + 0.16 * v;
        lum[i] = 0.93 + 0.24 * (big[i] - 0.5) + 0.02 * (pore[i] - 0.5) - 0.06 * cr;
        cav[i] = 1 - 0.22 * cr;
        mask[i] = v;
        rough[i] = 0.95 + 0.18 * cr - 0.1 * (big[i] - 0.5);
      }
    }
    return { lum: meanOne(lum), mask, rough, cav, height, normal: 1.5 };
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

// 翼の膜：薄い皮に細い血管（枝分かれする線。網目のセルは使わない）・細かいしわ・透けたような色むら。マスク＝血管
defineSurface('m_membrane', {
  size: 256,
  defaults: { space: 'object', scale: 0.4, normal: 0.7, rough: 1 },
  gen(n) {
    const mott = fbm(n, 3, 4, 363);
    const wr = stretchFbm(n, 5, 30, 2, 364);
    const vein = blur(cracks(n, 365, { count: 7, len: [110, 240], width: 1.2, wiggle: 0.14, kink: 0.02, branch: 0.06 }), n, 1);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const v = smoothstep(0.12, 0.75, vein[i]);
      lum[i] = 0.92 + 0.24 * (mott[i] - 0.5) + 0.06 * (wr[i] - 0.5) - 0.1 * v;
      mask[i] = v;
      height[i] = 0.5 + 0.35 * v + 0.06 * (mott[i] - 0.5) + 0.05 * (wr[i] - 0.5);
      cav[i] = 1 - 0.12 * v;
    }
    return { lum: meanOne(lum), mask, cav, height, normal: 1.4 };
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

export const MONSTER_KINDS = ['m_scale', 'm_fur', 'm_ember', 'm_mane', 'm_hide', 'm_plate', 'm_bone', 'm_membrane', 'm_shell', 'm_rock'];
