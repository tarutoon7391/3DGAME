// 武器と一人称の腕の質感の種類（W2・一人称の手と武器の担当）。部品のローカル座標で貼る（space: 'object'）
// キャラ用の cloth・leather・metal・wood・hair・skin（char_tex.js）とは別の名前で登録する（頭に g を付ける）
//
// 大きさ：武器は 1 = 1m（一人称の剣の刃が 0.5m くらい）。三人称では体に持たせるとき 1.45 倍になり、模様もいっしょに大きくなる
// 向き：横を向いた面では部品のローカルの +Y がテクスチャの縦（v）になる。刃・柄・腕の筒は「長い向き＝+Y」で作ってあるので、
//       へアライン・木目・巻きの帯は「縦（v）に長い筋」「横の帯（v だけで決まる模様）」として作る
// 近くで見ても破綻しないように：凹凸は弱め（ギラつかない）、模様は細かめ（1 枚＝数 cm〜50cm）
import { defineSurface } from './surface.js';
import { fbm, perlin, perlin2, stretchFbm, worley, field, blur, smoothstep, hash, rng } from './noise.js';
import { isHigh, onQualityChange } from '../quality.js';

// ---------------- 金属感と画質 ----------------
// 画質 high は環境マップ（W1）の映り込みで金属が明るく見える。low は環境マップが無い（半球ライトの拡散だけ）ので、
// 金属感をそのままにすると武器が黒く沈む。low では金属感を下げて、映り込みの分を拡散の色で少し補う
const LOW_METAL = 0.6;
const LIVE = new Set(); // 切り替える材質（WeakRef。捨てた材質は自然に消える）
onQualityChange(() => {
  const hi = isHigh();
  for (const ref of LIVE) {
    const m = ref.deref();
    if (!m) LIVE.delete(ref);
    else m.metalness = hi ? m.userData.metalHi : m.userData.metalHi * LOW_METAL;
  }
});
/** 画質に合わせた金属感（材質を作るとき） */
export const gearMetal = (v) => (v > 0.3 && !isHigh() ? v * LOW_METAL : v);
/** 作った材質を画質の切り替えに追従させる（hi：画質 high の金属感）。材質を返す */
export function trackMetal(m, hi) {
  if (!m || !(hi > 0.3) || m.metalness === undefined) return m;
  m.userData.metalHi = hi;
  const ref = new WeakRef(m);
  LIVE.add(ref);
  m.addEventListener('dispose', () => LIVE.delete(ref));
  return m;
}

/** 細い傷を描く。angle を渡すとその向き（±spread/2）にそろえる。値は 0〜1 */
function scratches(n, count, seed, { angle = null, spread = Math.PI, minLen = 6, maxLen = 40 } = {}) {
  const out = new Float32Array(n * n);
  const r = rng(seed);
  for (let k = 0; k < count; k++) {
    const x0 = r() * n;
    const y0 = r() * n;
    const a = angle == null ? r() * Math.PI : angle + (r() - 0.5) * spread;
    const len = minLen + r() * (maxLen - minLen);
    const s = 0.35 + 0.65 * r();
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let t = 0; t < len; t += 0.7) {
      const x = ((Math.floor(x0 + dx * t) % n) + n) % n;
      const y = ((Math.floor(y0 + dy * t) % n) + n) % n;
      const i = y * n + x;
      const v = s * Math.sin((t / len) * Math.PI); // 両端は薄く
      if (v > out[i]) out[i] = v;
    }
  }
  return out;
}

// ---------------- 刃の鋼：刃に沿ったヘアライン・研ぎむら・細い傷 ----------------
// 1 枚＝0.5m。ヘアラインは 4mm 間隔くらい（一人称の距離で 3〜4 ピクセル）
// 平らな刃は環境の映り込みが一色になりやすいので、研ぎむら（刃に沿った太い筋）と研ぎの波（なだらかなうねり）で
// 明るさ・粗さ・面の向きを少しずつ変え、映り込みに筋とむらを出す。細かいヘアラインは凹凸を弱くしてギラつかせない
defineSurface('gsteel', {
  size: 256,
  defaults: { space: 'object', scale: 2, normal: 0.85, rough: 1, cav: 0.6 },
  gen(n) {
    const brush = stretchFbm(n, 128, 4, 2, 201); // 細かいヘアライン（縦に長い筋）
    const sheen = stretchFbm(n, 20, 1, 2, 202); // 研ぎむらの太い筋（幅 2cm くらい）
    const wave = stretchFbm(n, 6, 2, 2, 206); // 研ぎの波（幅 8cm・長さ 25cm くらいのうねり）
    const mott = fbm(n, 4, 3, 203); // 大きな曇り
    const scr = scratches(n, 90, 204, { angle: Math.PI / 2, spread: 0.45, minLen: 10, maxLen: 70 }); // 刃に沿った細い傷
    const nick = scratches(n, 26, 205, { minLen: 3, maxLen: 12 }); // 向きのばらばらな小傷
    // 明るさのむら（金属では映り込みの強さのむら）：研ぎむらの筋が刃に沿って見える程度に
    const lum = field(n, (x, y, i) => 0.92 + 0.12 * (brush[i] - 0.5) + 0.22 * (sheen[i] - 0.5) + 0.16 * (wave[i] - 0.5) + 0.1 * (mott[i] - 0.5) + 0.06 * scr[i] + 0.03 * nick[i]);
    const rough = field(n, (x, y, i) => 1 + 0.5 * (brush[i] - 0.5) + 0.45 * (sheen[i] - 0.5) + 0.4 * (mott[i] - 0.5) - 0.3 * scr[i]);
    const mask = field(n, (x, y, i) => smoothstep(0.6, 0.88, mott[i]) * 0.8); // 薄い曇り（tint の色）
    const cav = field(n, (x, y, i) => 1 - 0.3 * nick[i]);
    const height = blur(field(n, (x, y, i) => brush[i] * 0.05 + sheen[i] * 0.45 + wave[i] * 0.9 - scr[i] * 0.08 - nick[i] * 0.12), n, 1);
    return { lum, mask, rough, cav, height, normal: 1.2 };
  },
});

// ---------------- 黒鉄（鍛えた鉄）：鎚の跡・まだらの黒皮・小さな錆の穴 ----------------
defineSurface('giron', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.45, rough: 0.8 },
  gen(n) {
    const dent = worley(n, 9, 211, 1); // 鎚の跡（浅いくぼみの面）
    const mott = fbm(n, 5, 4, 212);
    const fine = fbm(n, 32, 2, 213);
    const pit = worley(n, 40, 214, 1);
    const pits = field(n, (x, y, i) => (pit.id[i] > 0.7 ? 1 - smoothstep(0.04, 0.15, pit.f1[i]) : 0));
    const edge = field(n, (x, y, i) => 1 - smoothstep(0.0, 0.1, dent.f2[i] - dent.f1[i])); // 鎚の跡の境目
    const lum = field(n, (x, y, i) => 0.84 + 0.26 * mott[i] + 0.1 * (dent.id[i] - 0.5) + 0.06 * (fine[i] - 0.5) + 0.05 * edge[i]);
    const cav = field(n, (x, y, i) => 1 - 0.5 * pits[i]);
    const rough = field(n, (x, y, i) => 1 + 0.35 * (mott[i] - 0.5) + 0.2 * (fine[i] - 0.5) + 0.25 * pits[i] - 0.15 * edge[i]);
    const mask = field(n, (x, y, i) => smoothstep(0.62, 0.88, mott[i]) * (0.5 + 0.5 * fine[i])); // 赤茶の錆
    const height = blur(field(n, (x, y, i) => dent.f1[i] * 0.55 + fine[i] * 0.15 - pits[i] * 0.3), n, 1);
    return { lum, mask, rough, cav, height, normal: 1.4 };
  },
});

// ---------------- 金・真鍮の飾り：磨いた面と、くすみ（くぼみ側の暗い色）・細かい傷 ----------------
defineSurface('ggold', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.25, rough: 0.8 },
  gen(n) {
    const mott = fbm(n, 5, 4, 221);
    const fine = perlin(n, 64, 222);
    const scr = scratches(n, 50, 223, { minLen: 5, maxLen: 25 });
    // くすみ（tint の暗い色）は細かく薄く（大きな斑にするとチーズのような水玉に見える）
    const spot = fbm(n, 12, 3, 224);
    const mask = field(n, (x, y, i) => smoothstep(0.6, 0.85, mott[i] * 0.55 + spot[i] * 0.45) * 0.7);
    const lum = field(n, (x, y, i) => 0.97 + 0.06 * (mott[i] - 0.5) + 0.04 * (fine[i] - 0.5) + 0.06 * scr[i]);
    const rough = field(n, (x, y, i) => 0.9 + 0.45 * mask[i] + 0.1 * (fine[i] - 0.5) - 0.2 * scr[i]);
    const cav = field(n, (x, y, i) => 1 - 0.2 * mask[i]);
    const height = blur(field(n, (x, y, i) => fine[i] * 0.3 - scr[i] * 0.4), n, 1);
    return { lum, mask, rough, cav, height, normal: 1 };
  },
});

// ---------------- 握りの革巻き：横の帯（v だけで決まるので筒の継ぎ目が出ない）＋しぼ＋手擦れ ----------------
// 1 枚＝16cm に 16 段（1 段 1cm）
defineSurface('ggrip', {
  size: 256,
  defaults: { space: 'object', scale: 6.25, normal: 0.7, cav: 1 },
  gen(n) {
    const B = 16;
    const grain = worley(n, 56, 231, 1);
    const mott = fbm(n, 4, 3, 232);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      const t = (y / n) * B;
      const k = Math.floor(t);
      const f = t - k;
      const bump = Math.pow(Math.sin(Math.PI * f), 0.7); // 帯の中央が高い
      const groove = 1 - smoothstep(0.0, 0.14, Math.min(f, 1 - f)); // 帯の境目の溝
      const shade = 0.92 + 0.16 * hash(k, 0, 233); // 帯ごとの色の違い
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const g = smoothstep(0.02, 0.2, grain.f2[i] - grain.f1[i]);
        lum[i] = (0.76 + 0.24 * bump) * (0.92 + 0.1 * g) * shade * (0.9 + 0.2 * mott[i]);
        mask[i] = smoothstep(0.75, 1, bump) * smoothstep(0.35, 0.8, mott[i]); // 手擦れで明るい所
        cav[i] = 1 - 0.65 * groove;
        rough[i] = 1.05 - 0.25 * bump * mott[i];
        height[i] = bump * 0.7 + g * 0.12;
      }
    }
    return { lum, mask, rough, cav, height, normal: 1.6 };
  },
});

// ---------------- 柄の木：+Y にまっすぐ通った細い木目と導管 ----------------
defineSurface('gwood', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.45 },
  gen(n) {
    const grain = stretchFbm(n, 24, 1, 3, 241);
    const fine = stretchFbm(n, 160, 6, 2, 242);
    const ring = perlin2(n, 5, 1, 243);
    const late = field(n, (x, y, i) => smoothstep(0.55, 0.92, Math.sin(grain[i] * 26 + ring[i] * 6) * 0.5 + 0.5)); // 濃い年輪の筋
    const lum = field(n, (x, y, i) => (0.86 + 0.2 * grain[i] + 0.08 * (fine[i] - 0.5)) * (1 - 0.14 * late[i]));
    const mask = field(n, (x, y, i) => late[i] * 0.6); // 年輪の筋は tint（濃い茶）を薄く混ぜる（濃いと縞模様に見える）
    const cav = field(n, (x, y, i) => 1 - 0.3 * smoothstep(0.72, 1, fine[i]));
    const rough = field(n, (x, y, i) => 1 + 0.18 * late[i] + 0.1 * (fine[i] - 0.5));
    const height = field(n, (x, y, i) => grain[i] * 0.3 + late[i] * 0.35 - smoothstep(0.72, 1, fine[i]) * 0.3);
    return { lum, mask, cav, rough, height, normal: 1.0 };
  },
});

// ---------------- 塗り・布・骨などの小物：うっすらしたむらだけ ----------------
defineSurface('gplain', {
  size: 128,
  defaults: { space: 'object', scale: 4, normal: 0.15, rough: 0.6, cav: 0.6 },
  gen(n) {
    const mott = fbm(n, 4, 4, 251);
    const fine = perlin(n, 32, 252);
    const lum = field(n, (x, y, i) => 0.95 + 0.09 * (mott[i] - 0.5) + 0.05 * (fine[i] - 0.5));
    const rough = field(n, (x, y, i) => 1 + 0.3 * (mott[i] - 0.5));
    const cav = field(n, (x, y, i) => 0.9 + 0.1 * mott[i]);
    return { lum, rough, cav, height: fine, normal: 0.8 };
  },
});

// ---------------- 鎧の板金（腕当て・籠手）：鎚の跡・薄いヘアライン・傷・汚れ ----------------
defineSurface('gplate', {
  size: 256,
  defaults: { space: 'object', scale: 4, normal: 0.3, rough: 0.8 },
  gen(n) {
    const dent = worley(n, 7, 261, 1);
    const brush = stretchFbm(n, 96, 3, 2, 262);
    const mott = fbm(n, 4, 4, 263);
    const scr = scratches(n, 70, 264, { minLen: 6, maxLen: 34 });
    const grime = fbm(n, 8, 3, 265);
    const dirt = field(n, (x, y, i) => smoothstep(0.6, 0.86, grime[i]));
    const lum = field(n, (x, y, i) => 0.95 + 0.09 * (mott[i] - 0.5) + 0.05 * (brush[i] - 0.5) + 0.08 * scr[i] - 0.05 * dirt[i]);
    const mask = dirt;
    const rough = field(n, (x, y, i) => 1 + 0.3 * (mott[i] - 0.5) + 0.15 * (brush[i] - 0.5) - 0.3 * scr[i] + 0.3 * dirt[i]);
    const cav = field(n, (x, y, i) => 1 - 0.25 * dirt[i]);
    const height = blur(field(n, (x, y, i) => dent.f1[i] * 0.5 + brush[i] * 0.12 - scr[i] * 0.35), n, 2);
    return { lum, mask, rough, cav, height, normal: 1.2 };
  },
});

// ---------------- 手袋・ベルトの革：細かいしぼ・横じわ・擦れて明るい所 ----------------
defineSurface('gglove', {
  size: 256,
  defaults: { space: 'object', scale: 5, normal: 0.35 },
  gen(n) {
    const w = worley(n, 110, 271, 1); // しぼ（1mm くらいの細かい粒。近くで見ても粒が目立ちすぎないように弱め）
    const mott = fbm(n, 4, 4, 272);
    const crease = stretchFbm(n, 5, 36, 3, 273); // 横じわ（縦方向に細かく変わる）
    const wear = fbm(n, 8, 3, 274);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const g = smoothstep(0.02, 0.2, w.f2[i] - w.f1[i]);
      const cr = smoothstep(0.64, 0.9, crease[i]);
      lum[i] = (0.88 + 0.2 * mott[i] + 0.03 * g) * (1 - 0.14 * cr);
      mask[i] = smoothstep(0.58, 0.85, wear[i]) * (0.7 + 0.3 * g);
      cav[i] = 0.92 + 0.08 * g - 0.2 * cr;
      rough[i] = 1 - 0.22 * mask[i] + 0.12 * (mott[i] - 0.5);
      height[i] = g * 0.2 - cr * 0.45 + mott[i] * 0.15;
    }
    return { lum, mask, cav, rough, height, normal: 1.0 };
  },
});

// ---------------- 袖の布：綾織りの細い畝＋キルトの横の縫い目（v だけで決まるので筒の継ぎ目が出ない） ----------------
defineSurface('gcloth', {
  size: 256,
  defaults: { space: 'object', scale: 5, normal: 0.45, rough: 0.5 },
  gen(n) {
    const mott = fbm(n, 4, 4, 281);
    const fuzz = perlin(n, 64, 282);
    const Q = 8; // 1 枚に縫い目が 8 本（2.5cm 間隔）
    const lum = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      const t = (y / n) * Q;
      const f = t - Math.floor(t);
      const puff = Math.pow(Math.sin(Math.PI * f), 0.5); // 縫い目の間のふくらみ
      const seam = 1 - smoothstep(0, 0.07, Math.min(f, 1 - f));
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const tw = Math.sin(((x + y) / n) * Math.PI * 2 * 96) * 0.5 + 0.5; // 綾織りの斜めの畝
        lum[i] = (0.88 + 0.1 * puff + 0.06 * (tw - 0.5)) * (0.92 + 0.14 * mott[i]) * (1 - 0.14 * seam) + 0.03 * (fuzz[i] - 0.5);
        cav[i] = 1 - 0.28 * seam - 0.08 * (1 - puff);
        height[i] = puff * 0.6 + tw * 0.12;
      }
    }
    return { lum, cav, height, normal: 1.0 };
  },
});

// ---------------- 向きの無い木（弓の曲がった枝・玉など、木目の向きを決められない曲がった部品） ----------------
// 輪や球に木目（まっすぐな筋）を貼ると、投影する面が変わる所で筋が折れてジグザグになるので、まだらと細かい導管だけにする
defineSurface('gwoodn', {
  size: 256,
  defaults: { space: 'object', scale: 4, normal: 0.35 },
  gen(n) {
    const mott = fbm(n, 6, 4, 291);
    const fine = fbm(n, 48, 2, 292);
    const pore = worley(n, 64, 293, 1);
    const pores = field(n, (x, y, i) => 1 - smoothstep(0.0, 0.12, pore.f1[i]));
    const lum = field(n, (x, y, i) => (0.88 + 0.2 * mott[i] + 0.06 * (fine[i] - 0.5)) * (1 - 0.12 * pores[i]));
    const mask = field(n, (x, y, i) => smoothstep(0.6, 0.85, mott[i]) * 0.5);
    const cav = field(n, (x, y, i) => 1 - 0.25 * pores[i]);
    const rough = field(n, (x, y, i) => 1 + 0.12 * (fine[i] - 0.5) + 0.1 * pores[i]);
    const height = field(n, (x, y, i) => mott[i] * 0.3 + fine[i] * 0.2 - pores[i] * 0.3);
    return { lum, mask, cav, rough, height, normal: 1.0 };
  },
});

// ---------------- 向きの無い磨いた金属（刃以外の曲がった金具：輪・玉など） ----------------
defineSurface('gpolish', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.25, rough: 0.9, cav: 0.6 },
  gen(n) {
    const mott = fbm(n, 5, 4, 295);
    const fine = perlin(n, 48, 296);
    const scr = scratches(n, 60, 297, { minLen: 5, maxLen: 26 });
    const lum = field(n, (x, y, i) => 0.95 + 0.08 * (mott[i] - 0.5) + 0.04 * (fine[i] - 0.5) + 0.06 * scr[i]);
    const rough = field(n, (x, y, i) => 1 + 0.4 * (mott[i] - 0.5) + 0.1 * (fine[i] - 0.5) - 0.3 * scr[i]);
    const mask = field(n, (x, y, i) => smoothstep(0.62, 0.88, mott[i]) * 0.7);
    const height = blur(field(n, (x, y, i) => fine[i] * 0.3 + mott[i] * 0.3 - scr[i] * 0.3), n, 1);
    return { lum, mask, rough, height, normal: 1 };
  },
});

// ---------------- 刀の柄巻き：黒い絹の組紐を斜めに巻き、すき間に白い鮫皮が菱形にのぞく ----------------
// 1 枚＝4.8cm に菱形が 2×2（菱形 1 つ 2.4cm）。mask＝鮫皮の窓（tint の白を混ぜる）。紐は斜めの細い撚りの筋
defineSurface('gtsuka', {
  size: 128,
  defaults: { space: 'object', scale: 20.8, normal: 0.6, rough: 1 },
  gen(n) {
    const grain = worley(n, 40, 301, 1); // 鮫皮の粒
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const u = (x + 0.5) / n;
        const v = (y + 0.5) / n;
        const fu = (u * 2) % 1;
        const fv = (v * 2) % 1;
        const d = Math.abs(fu - 0.5) + Math.abs(fv - 0.5); // 菱形の中心で 0、角で 1
        const win = 1 - smoothstep(0.26, 0.34, d); // 鮫皮の窓
        // 紐の撚り：上を通る紐の向き（交差ごとに入れ替わる）に沿った細い筋
        const cell = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
        const tw = Math.sin(((cell ? u + v : u - v) * n * 0.5) * Math.PI) * 0.5 + 0.5;
        const g = smoothstep(0.02, 0.18, grain.f2[i] - grain.f1[i]);
        lum[i] = win > 0.5 ? 0.85 + 0.15 * g : 0.8 + 0.4 * tw;
        mask[i] = win;
        cav[i] = 1 - 0.55 * smoothstep(0.24, 0.32, d) * (1 - smoothstep(0.32, 0.42, d)); // 窓の縁（紐の陰）
        rough[i] = win > 0.5 ? 1.1 : 0.75 + 0.3 * (1 - tw);
        height[i] = (1 - win) * (0.6 + 0.2 * tw) + win * g * 0.15;
      }
    }
    return { lum, mask, cav, rough, height, normal: 1.4 };
  },
});

export const GEAR_KINDS = ['gsteel', 'giron', 'ggold', 'ggrip', 'gwood', 'gplain', 'gplate', 'gglove', 'gcloth', 'gwoodn', 'gpolish', 'gtsuka'];
