// ワールドの質感の種類（W2 材質担当）その5：溶岩の滝
// 説明は surface.js の defineSurface。scale は「1m あたりの繰り返し回数」
import { defineSurface } from './surface.js';
import { fbm, blur, smoothstep, clamp01, stretchFbm, warp } from './noise.js';

/**
 * 溶岩の滝（role 'lavaFall'。flow で下へ流す）：縦に長い流れの筋（明るさに濃淡）と、固まりかけた暗い皮の帯・斑。
 * mask＝光る所（emis）。皮の所は暗く光らない。筋は横にうねる
 */
defineSurface('lavafall', {
  size: 512,
  defaults: { scale: 0.18, normal: 0.6, emis: true, emisFloor: 0.03, flow: [0, 0.22] },
  gen(n) {
    const wx = fbm(n, 3, 3, 3001);
    const wy = fbm(n, 3, 3, 3002);
    const streak = warp(stretchFbm(n, 12, 1, 4, 3003), n, wx, wy, 60); // 縦の流れの筋
    const fine = warp(stretchFbm(n, 40, 3, 2, 3004), n, wx, wy, 30);
    const crustA = stretchFbm(n, 4, 6, 4, 3005); // 皮の帯（横に長い）
    const crustB = fbm(n, 8, 3, 3006); // 皮の斑
    const lum = new Float32Array(n * n);
    const mask = new Float32Array(n * n);
    const cav = new Float32Array(n * n);
    const rough = new Float32Array(n * n);
    const height = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const crust = clamp01(smoothstep(0.58, 0.72, crustA[i]) * 0.8 + smoothstep(0.66, 0.8, crustB[i]) * 0.7);
      const hot = 0.45 + 0.55 * smoothstep(0.3, 0.75, streak[i]) + 0.15 * (fine[i] - 0.5);
      const m = clamp01(hot * (1 - crust));
      mask[i] = m;
      lum[i] = 0.18 + 0.12 * crustB[i] + 1.3 * m;
      cav[i] = 0.75 + 0.25 * m;
      rough[i] = 1.05 - 0.5 * m;
      height[i] = crust * (0.6 + 0.3 * crustB[i]) + 0.15 * streak[i];
    }
    return { lum, mask, cav, rough, height: blur(height, n, 2), normal: 1.8 };
  },
});

export const WORLD_KINDS_E = ['lavafall'];
