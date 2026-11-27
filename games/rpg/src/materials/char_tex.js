// キャラ・武器の質感の種類（W2 材質担当）。部品のローカル座標で貼る（space: 'object'）
// 1 = 1m。人型は身長 2.2 くらい、ボスは group の拡大で大きくなる（模様もいっしょに大きくなる）
// defaults の scale は「1m あたりの繰り返し回数」
import { defineSurface } from './surface.js';
import { fbm, perlin, perlin2, worley, field, blur, smoothstep, stretchFbm } from './noise.js';

// 布：細かい織り目と色むら
defineSurface('cloth', {
  size: 256,
  defaults: { space: 'object', scale: 2.5, normal: 0.6, rough: 0.6 },
  gen(n) {
    const mott = fbm(n, 4, 4, 51);
    const fine = perlin(n, 64, 52);
    const lum = field(n, (x, y, i) => {
      const wu = Math.sin((x / n) * Math.PI * 2 * 64) * 0.5 + 0.5;
      const wv = Math.sin((y / n) * Math.PI * 2 * 64) * 0.5 + 0.5;
      const weave = (x + y) % 4 < 2 ? wu : wv;
      return 0.86 + 0.2 * mott[i] + 0.1 * (weave - 0.5) + 0.06 * (fine[i] - 0.5);
    });
    const cav = field(n, (x, y, i) => 0.85 + 0.15 * mott[i]);
    const height = field(n, (x, y, i) => {
      const weave = Math.sin((x / n) * Math.PI * 2 * 64) * Math.sin((y / n) * Math.PI * 2 * 64);
      return 0.5 + weave * 0.25 + (mott[i] - 0.5) * 0.3;
    });
    return { lum, cav, height, normal: 1.2 };
  },
});

// 革：しぼ（細かいセル）と擦れ
defineSurface('leather', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.8 },
  gen(n) {
    const w = worley(n, 40, 61, 1);
    const mott = fbm(n, 5, 4, 62);
    const scuff = stretchFbm(n, 24, 3, 3, 63);
    const lum = field(n, (x, y, i) => 0.82 + 0.28 * mott[i] + 0.1 * smoothstep(0.05, 0.25, w.f2[i] - w.f1[i]) + 0.12 * smoothstep(0.7, 0.95, scuff[i]));
    const mask = field(n, (x, y, i) => smoothstep(0.62, 0.9, scuff[i]));
    const cav = field(n, (x, y, i) => 0.7 + 0.3 * smoothstep(0.0, 0.2, w.f2[i] - w.f1[i]));
    const rough = field(n, (x, y, i) => 1.0 - 0.3 * mask[i]);
    const height = field(n, (x, y, i) => smoothstep(0.0, 0.3, w.f2[i] - w.f1[i]) * 0.7 + mott[i] * 0.3);
    return { lum, mask, cav, rough, height, normal: 1.5 };
  },
});

// 金属：へアライン（細い筋）・ひっかき傷・粗さのむら
defineSurface('metal', {
  size: 256,
  defaults: { space: 'object', scale: 2, normal: 0.5, rough: 1 },
  gen(n) {
    const brush = stretchFbm(n, 64, 2, 3, 71);
    const mott = fbm(n, 4, 4, 72);
    const scratch = field(n, (x, y) => 0);
    // ひっかき傷：細い直線を何本か
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 70; k++) {
      const x0 = r() * n;
      const y0 = r() * n;
      const a = r() * Math.PI;
      const len = 10 + r() * 50;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      for (let t = 0; t < len; t++) {
        const x = Math.floor(x0 + dx * t + n) % n;
        const y = Math.floor(y0 + dy * t + n) % n;
        scratch[y * n + x] = Math.max(scratch[y * n + x], 0.6 + 0.4 * r());
      }
    }
    const lum = field(n, (x, y, i) => 0.9 + 0.16 * mott[i] + 0.08 * (brush[i] - 0.5) + 0.12 * scratch[i]);
    const mask = field(n, (x, y, i) => smoothstep(0.65, 0.9, mott[i]));
    const rough = field(n, (x, y, i) => 0.75 + 0.5 * mott[i] + 0.2 * (brush[i] - 0.5) - 0.35 * scratch[i]);
    const height = blur(field(n, (x, y, i) => brush[i] * 0.3 - scratch[i] * 0.5), n, 1);
    return { lum, mask, rough, height, normal: 1.0 };
  },
});

// 肌：ほんのわずかな色むら（近くで見ても平らすぎないように）
defineSurface('skin', {
  size: 128,
  defaults: { space: 'object', scale: 3, normal: 0.25, rough: 0.5 },
  gen(n) {
    const mott = fbm(n, 4, 4, 81);
    const pore = perlin(n, 48, 82);
    const lum = field(n, (x, y, i) => 0.94 + 0.1 * mott[i] + 0.04 * (pore[i] - 0.5));
    const mask = field(n, (x, y, i) => smoothstep(0.6, 0.85, mott[i]) * 0.6); // 赤み
    const height = field(n, (x, y, i) => pore[i]);
    return { lum, mask, height, normal: 0.6 };
  },
});

// 木：縦（+Y）方向の木目
defineSurface('wood', {
  size: 256,
  defaults: { space: 'object', scale: 2.5, normal: 0.7 },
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
    const height = field(n, (x, y, i) => grain[i]);
    return { lum, cav, height, normal: 1.6 };
  },
});

// 髪：毛の流れ（+Y 方向の筋）
defineSurface('hair', {
  size: 256,
  defaults: { space: 'object', scale: 3, normal: 0.7, rough: 0.8 },
  gen(n) {
    const strand = stretchFbm(n, 48, 2, 3, 101);
    const clump = stretchFbm(n, 8, 1, 3, 102);
    const lum = field(n, (x, y, i) => 0.78 + 0.3 * strand[i] + 0.15 * (clump[i] - 0.5));
    const mask = field(n, (x, y, i) => smoothstep(0.7, 0.95, strand[i])); // つや
    const cav = field(n, (x, y, i) => 0.7 + 0.3 * clump[i]);
    const rough = field(n, (x, y, i) => 1 - 0.35 * mask[i]);
    return { lum, mask, cav, rough, height: strand, normal: 1.4 };
  },
});

export const CHAR_KINDS = ['cloth', 'leather', 'metal', 'skin', 'wood', 'hair'];
