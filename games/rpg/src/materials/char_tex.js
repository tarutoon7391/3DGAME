// キャラ・武器の質感の種類（W2 キャラ担当）。部品のローカル座標で貼る（space: 'object'）
// 1 = 1m。人型は身長 2.2 くらい、ボスは group の拡大で大きくなる（模様もいっしょに大きくなる）
// defaults の scale は「1m あたりの繰り返し回数」。テクスチャの y はモデルの上下（+Y）に当たる（横向きの面は xy・zy で貼る）
// 見える大きさの目安：評価の場面ではキャラの 1cm が画面の約 1px。2cm より細かい模様はほぼ見えないので、
// 3〜15cm の「色むら・ひだ・しわ・擦れ・傷」を主にして、細かい模様は凹凸（画質 high）に少しだけ入れる
import { defineSurface } from './surface.js';
import { fbm, perlin, perlin2, worley, field, blur, smoothstep, stretchFbm, rng, sample, ridge, warp } from './noise.js';

const tri = (v) => 1 - Math.abs(2 * v - 1); // 0〜1 → 山形（0.5 で 1）

// 布：大きな色むら・ゆるいうねり・曲がったやわらかいしわ・汚れ。
// まっすぐな細い筋は木目に見えるので入れない（筋の向きをゆがめ、明るさの差は小さく、凹凸を主にする）
defineSurface('cloth', {
  size: 256,
  defaults: { space: 'object', scale: 2.5, normal: 1, rough: 0.6 },
  gen(n) {
    const mott = fbm(n, 3, 3, 51);
    const wx = fbm(n, 2, 2, 56);
    const wy = fbm(n, 2, 2, 57);
    const soft = warp(fbm(n, 2, 3, 53), n, wx, wy, n * 0.25); // ゆるい布のうねり
    const crease = ridge(warp(stretchFbm(n, 2, 4, 2, 54), n, wx, wy, n * 0.22), 0.05); // 曲がったしわ（横向き寄り）
    const dirt = fbm(n, 4, 3, 55);
    const fine = perlin(n, 48, 58); // 細かい織りむら（凹凸だけ）
    const lum = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const d = smoothstep(0.62, 0.9, dirt[i]);
      lum[i] = 0.95 + 0.1 * (mott[i] - 0.5) + 0.05 * (soft[i] - 0.5) - 0.035 * crease[i] - 0.04 * d;
      cav[i] = 0.93 + 0.07 * soft[i] - 0.07 * crease[i];
      height[i] = soft[i] * 0.5 - crease[i] * 0.12 + fine[i] * 0.012;
    }
    // マスクは入れない（W の旗 banner が tint を指定しているので、意味を変えない）
    return { lum, cav, height: blur(height, n, 1), normal: 3 };
  },
});

// 厚い布（マント・ローブのすそ）：ゆるく波打つ縦のひだ（形のひだを助ける程度）と、曲がったしわ・色むら
defineSurface('drape', {
  size: 256,
  defaults: { space: 'object', scale: 1.6, normal: 1, rough: 0.5 },
  gen(n) {
    const wx = fbm(n, 2, 2, 155);
    const wy = fbm(n, 2, 2, 156);
    const fold = warp(stretchFbm(n, 3, 1, 2, 151), n, wx, wy, n * 0.14);
    const crease = ridge(warp(stretchFbm(n, 2, 5, 2, 152), n, wx, wy, n * 0.2), 0.045);
    const mott = fbm(n, 3, 4, 153);
    const hem = fbm(n, 5, 3, 154);
    const lum = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const f = tri(fold[i]) ** 1.2;
      lum[i] = 0.95 + 0.06 * (f - 0.5) + 0.08 * (mott[i] - 0.5) - 0.025 * crease[i] - 0.03 * smoothstep(0.65, 0.9, hem[i]);
      cav[i] = 0.92 + 0.08 * f - 0.05 * crease[i];
      height[i] = f * 0.7 - crease[i] * 0.1;
    }
    return { lum, cav, height: blur(height, n, 1), normal: 3.5 };
  },
});

// 革：色むら・擦れて明るい所（マスク）・横のしわ・しぼ
defineSurface('leather', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 1 },
  gen(n) {
    const w = worley(n, 40, 61, 1);
    const mott = fbm(n, 4, 4, 62);
    const scuff = stretchFbm(n, 10, 4, 3, 63);
    const crease = stretchFbm(n, 3, 7, 2, 64);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const grain = smoothstep(0.02, 0.2, w.f2[i] - w.f1[i]);
      const sc = smoothstep(0.6, 0.85, scuff[i]);
      const cr = smoothstep(0.62, 0.8, crease[i]) * (1 - smoothstep(0.8, 0.96, crease[i]));
      mask[i] = sc;
      lum[i] = 0.84 + 0.26 * (mott[i] - 0.5) + 0.2 * sc + 0.05 * grain - 0.07 * cr;
      cav[i] = 0.8 + 0.14 * grain - 0.1 * cr;
      rough[i] = 1.05 - 0.35 * sc + 0.1 * (mott[i] - 0.5);
      height[i] = grain * 0.05 - cr * 0.15 + mott[i] * 0.12;
    }
    return { lum, mask, cav, rough, height: blur(height, n, 1), normal: 5 };
  },
});

// 金属：くすみ（粗さのむら）・ひっかき傷・打ち出しの浅いへこみ。マスク＝くすんだ所（錆などの2つ目の色）
defineSurface('metal', {
  size: 256,
  defaults: { space: 'object', scale: 2, normal: 1, rough: 1 },
  gen(n) {
    const brush = stretchFbm(n, 2, 48, 2, 71);
    const mott = fbm(n, 3, 4, 72);
    const smudge = fbm(n, 6, 3, 74);
    const dent = worley(n, 9, 73, 0.9);
    const scratch = new Float32Array(n * n);
    const r = rng(77);
    for (let k = 0; k < 90; k++) {
      const x0 = r() * n;
      const y0 = r() * n;
      const a = r() * Math.PI;
      const len = 8 + r() * 46;
      const v = 0.5 + 0.5 * r();
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      for (let t = 0; t < len; t++) {
        const x = Math.floor(x0 + dx * t + n) % n;
        const y = Math.floor(y0 + dy * t + n) % n;
        scratch[y * n + x] = Math.max(scratch[y * n + x], v);
      }
    }
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const sm = smoothstep(0.45, 0.85, smudge[i]);
      const dn = smoothstep(0.0, 0.5, dent.f1[i]);
      mask[i] = smoothstep(0.62, 0.88, mott[i]);
      lum[i] = 0.93 + 0.1 * (mott[i] - 0.5) + 0.04 * (brush[i] - 0.5) + 0.12 * scratch[i] - 0.05 * sm;
      rough[i] = 0.85 + 0.35 * sm + 0.15 * (brush[i] - 0.5) - 0.35 * scratch[i];
      cav[i] = 0.97 + 0.03 * dn;
      height[i] = dn * 0.035 + brush[i] * 0.02 - scratch[i] * 0.08;
    }
    return { lum, mask, rough, cav, height: blur(height, n, 1), normal: 2.5 };
  },
});

// 鎖かたびら：互い違いに並んだ小さな輪（1枚に 16 列）。輪のすき間は暗い（マスク＝すき間）
defineSurface('chain', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 1, rough: 0.8 },
  gen(n) {
    const rows = 16;
    const cs = n / rows;
    const mott = fbm(n, 4, 3, 161);
    const prof = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let best = 0;
        const ry = Math.floor(y / cs);
        for (let oy = -1; oy <= 1; oy++) {
          const rr = ry + oy;
          const off = (rr & 1) * 0.5;
          const cy = (rr + 0.5) * cs;
          const rx = Math.floor(x / cs - off);
          for (let ox = -1; ox <= 1; ox++) {
            const cx = (rx + ox + 0.5 + off) * cs;
            const dx = (x - cx) / cs;
            const dy = (y - cy) / cs;
            const d = Math.hypot(dx, dy * 1.15);
            const p = 1 - smoothstep(0.0, 0.12, Math.abs(d - 0.36));
            if (p > best) best = p;
          }
        }
        prof[y * n + x] = best;
      }
    }
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      lum[i] = 0.55 + 0.6 * prof[i] + 0.12 * (mott[i] - 0.5);
      mask[i] = 1 - prof[i];
      cav[i] = 0.35 + 0.65 * prof[i];
      rough[i] = 1.2 - 0.45 * prof[i];
    }
    return { lum, mask, cav, rough, height: prof, normal: 2.5 };
  },
});

// 肌：ほんのわずかな色むら（近くで見ても平らすぎないように）。マスク＝赤み
defineSurface('skin', {
  size: 128,
  defaults: { space: 'object', scale: 3, normal: 1, rough: 0.5 },
  gen(n) {
    const mott = fbm(n, 4, 4, 81);
    const pore = perlin(n, 48, 82);
    const lum = field(n, (x, y, i) => 0.95 + 0.1 * (mott[i] - 0.5) + 0.03 * (pore[i] - 0.5));
    const mask = field(n, (x, y, i) => smoothstep(0.55, 0.85, mott[i]) * 0.7);
    const height = field(n, (x, y, i) => pore[i] * 0.02 + mott[i] * 0.1);
    return { lum, mask, height, normal: 2 };
  },
});

// 木：縦（+Y）方向の木目と節
defineSurface('wood', {
  size: 256,
  defaults: { space: 'object', scale: 2.5, normal: 1 },
  gen(n) {
    const grain = stretchFbm(n, 24, 2, 4, 91);
    const ring = perlin2(n, 6, 1, 92);
    const knot = worley(n, 3, 93, 1);
    const lum = field(n, (x, y, i) => {
      const g = Math.sin(grain[i] * 28 + ring[i] * 6) * 0.5 + 0.5;
      const k = 1 - smoothstep(0.0, 0.12, knot.f1[i]);
      return (0.8 + 0.3 * g) * (1 - 0.35 * k);
    });
    const cav = field(n, (x, y, i) => 0.78 + 0.22 * smoothstep(0.2, 0.6, grain[i]));
    const height = field(n, (x, y, i) => grain[i] * 0.3);
    return { lum, cav, height, normal: 4 };
  },
});

// 髪：ゆるく波打つ太い毛束（木目に見えないように、まっすぐな細い筋は弱く）。マスク＝つや
defineSurface('hair', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 1, rough: 0.8 },
  gen(n) {
    const clump = stretchFbm(n, 5, 1, 3, 102);
    const fine = stretchFbm(n, 24, 2, 2, 101);
    const warp = fbm(n, 2, 2, 104);
    const tone = fbm(n, 3, 3, 103);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const wx = x + (warp[i] - 0.5) * n * 0.16; // 毛束をゆるく横に波打たせる
        const c = tri(sample(clump, n, wx, y)) ** 1.6;
        const f = sample(fine, n, wx, y);
        mask[i] = smoothstep(0.55, 0.9, c);
        lum[i] = 0.88 + 0.15 * c + 0.03 * (f - 0.5) + 0.07 * (tone[i] - 0.5);
        cav[i] = 0.86 + 0.14 * c;
        rough[i] = 1.05 - 0.3 * mask[i];
        height[i] = c;
      }
    }
    return { lum, mask, cav, rough, height: blur(height, n, 2), normal: 1.3 };
  },
});

// 毛皮（獣）：太い毛束・毛先が明るい（マスク＝毛先）
defineSurface('fur', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 1, rough: 0.5 },
  gen(n) {
    const clump = stretchFbm(n, 12, 3, 3, 171);
    const strand = stretchFbm(n, 48, 4, 2, 172);
    const mott = fbm(n, 3, 4, 173);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const c = tri(clump[i]) ** 1.4;
      mask[i] = smoothstep(0.5, 0.95, c * 0.6 + strand[i] * 0.4);
      lum[i] = 0.62 + 0.45 * c + 0.18 * (strand[i] - 0.5) + 0.16 * (mott[i] - 0.5);
      cav[i] = 0.5 + 0.5 * c;
      height[i] = c * 0.8 + strand[i] * 0.1;
    }
    return { lum, mask, cav, height: blur(height, n, 1), normal: 8 };
  },
});

// 獣・竜の皮：小さなうろこ（セル）としわ。セルのふちは暗い。マスク＝明るいうろこ
defineSurface('hide', {
  size: 256,
  defaults: { space: 'object', scale: 2, normal: 1, rough: 0.6 },
  gen(n) {
    const w = worley(n, 22, 181, 0.85);
    const mott = fbm(n, 3, 4, 182);
    const wr = stretchFbm(n, 3, 10, 2, 183);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const edge = smoothstep(0.0, 0.16, w.f2[i] - w.f1[i]);
      const dome = 1 - smoothstep(0.0, 0.55, w.f1[i]);
      const wrk = smoothstep(0.68, 0.82, wr[i]) * (1 - smoothstep(0.82, 0.94, wr[i]));
      mask[i] = smoothstep(0.7, 0.95, w.id[i]) * edge;
      lum[i] = 0.84 + 0.22 * (mott[i] - 0.5) + 0.1 * edge + 0.06 * (w.id[i] - 0.5) - 0.1 * wrk;
      cav[i] = 0.62 + 0.38 * edge - 0.15 * wrk;
      height[i] = edge * 0.35 + dome * 0.25 - wrk * 0.2;
    }
    return { lum, mask, cav, height: blur(height, n, 1), normal: 5 };
  },
});

// 岩（ゴーレム）：ごつごつした面と深い割れ目。マスク＝割れ目（emis にすると割れ目が光る）
defineSurface('stone', {
  size: 256,
  defaults: { space: 'object', scale: 1.5, normal: 1, rough: 0.5 },
  gen(n) {
    const w = worley(n, 6, 191, 1);
    const rock = fbm(n, 5, 5, 192);
    const mott = fbm(n, 2, 3, 193);
    const sparse = fbm(n, 3, 3, 194);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const gap = w.f2[i] - w.f1[i];
      const crack = (1 - smoothstep(0.0, 0.05, gap)) * smoothstep(0.35, 0.6, sparse[i]);
      const face = smoothstep(0.0, 0.3, gap);
      mask[i] = crack;
      lum[i] = 0.82 + 0.32 * (rock[i] - 0.5) + 0.2 * (mott[i] - 0.5) + 0.08 * (w.id[i] - 0.5) - 0.3 * crack;
      cav[i] = 0.5 + 0.5 * (1 - crack) * (0.85 + 0.15 * face);
      height[i] = face * 0.06 + rock[i] * 0.7 - crack * 0.3;
    }
    return { lum, mask, cav, height: blur(height, n, 1), normal: 6 };
  },
});

// 骨：細かい穴・黄ばみ（マスク）・細いひび
defineSurface('bone', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 1, rough: 0.5 },
  gen(n) {
    const pore = worley(n, 30, 201, 1);
    const mott = fbm(n, 3, 4, 202);
    const crack = worley(n, 5, 203, 1);
    const streak = stretchFbm(n, 6, 1, 3, 204);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const hole = 1 - smoothstep(0.05, 0.16, pore.f1[i]);
      const cr = (1 - smoothstep(0.0, 0.02, crack.f2[i] - crack.f1[i])) * smoothstep(0.55, 0.75, mott[i]);
      mask[i] = smoothstep(0.45, 0.85, mott[i] * 0.7 + streak[i] * 0.3);
      lum[i] = 0.94 + 0.12 * (mott[i] - 0.5) + 0.06 * (streak[i] - 0.5) - 0.12 * hole - 0.18 * cr;
      cav[i] = 0.85 - 0.3 * hole - 0.4 * cr + 0.15 * smoothstep(0.3, 0.8, streak[i]);
      height[i] = -hole * 0.12 - cr * 0.25 + streak[i] * 0.15;
    }
    return { lum, mask, cav, height: blur(height, n, 1), normal: 4 };
  },
});

// ねばねば（スライム）：中に浮かぶ泡と色むら。つやつや（粗さは低め）。マスク＝泡
defineSurface('gel', {
  size: 256,
  defaults: { space: 'object', scale: 2, normal: 1, rough: 0.4 },
  gen(n) {
    const w = worley(n, 10, 211, 1);
    const mott = fbm(n, 3, 4, 212);
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const bub = smoothstep(0.1, 0.22, w.f1[i]) * (1 - smoothstep(0.22, 0.3, w.f1[i])) * smoothstep(0.5, 0.9, w.id[i]);
      mask[i] = bub;
      lum[i] = 0.9 + 0.26 * (mott[i] - 0.5) + 0.25 * bub;
      height[i] = mott[i] * 0.4 + bub * 0.15;
    }
    return { lum, mask, height: blur(height, n, 2), normal: 3 };
  },
});

export const CHAR_KINDS = ['cloth', 'drape', 'leather', 'metal', 'chain', 'skin', 'wood', 'hair', 'fur', 'hide', 'stone', 'bone', 'gel'];
