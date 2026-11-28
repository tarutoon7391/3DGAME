// 衝撃波・ボス技の模様（手続き生成。外部画像は使わない）
// 種つきの乱数で作るので、起動時の Math.random の列は使わない（ほかの演出の位相を変えない）
import * as THREE from 'three';
import { seeded } from '../util.js';

let noiseTex = null;

/** 周期 P の勾配ノイズ（Perlin）を1つ作る。戻り値 (x, y) → -1..1（x, y は 0..P で1周） */
function periodicNoise(P, rnd) {
  const gx = new Float32Array(P * P);
  const gy = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) {
    const a = rnd() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const x0 = ((xi % P) + P) % P;
    const y0 = ((yi % P) + P) % P;
    const x1 = (x0 + 1) % P;
    const y1 = (y0 + 1) % P;
    const dot = (ix, iy, dx, dy) => gx[iy * P + ix] * dx + gy[iy * P + ix] * dy;
    const u = fade(fx);
    const v = fade(fy);
    const a = dot(x0, y0, fx, fy) + (dot(x1, y0, fx - 1, fy) - dot(x0, y0, fx, fy)) * u;
    const b = dot(x0, y1, fx, fy - 1) + (dot(x1, y1, fx - 1, fy - 1) - dot(x0, y1, fx, fy - 1)) * u;
    return (a + (b - a) * v) * 1.4;
  };
}

/** 1チャンネル分の fbm（0..1 に正規化）。ridged は尾根の形（火の粉・ひびの模様） */
function fbmChannel(N, P0, octaves, rnd, ridged = false) {
  const layers = [];
  for (let o = 0; o < octaves; o++) layers.push(periodicNoise(P0 << o, rnd));
  const out = new Float32Array(N * N);
  let mn = Infinity;
  let mx = -Infinity;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let s = 0;
      let amp = 1;
      for (let o = 0; o < octaves; o++) {
        const p = P0 << o;
        let n = layers[o]((x / N) * p, (y / N) * p);
        if (ridged) n = 1 - Math.abs(n);
        s += n * amp;
        amp *= 0.5;
      }
      out[y * N + x] = s;
      if (s < mn) mn = s;
      if (s > mx) mx = s;
    }
  }
  const k = 1 / Math.max(1e-6, mx - mn);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) * k;
  return out;
}

/**
 * 継ぎ目なしのノイズ（128x128）。R＝大きなゆらぎ、G＝中くらい、B＝細かい尾根（火の粉・ひび）、A＝とても大きなむら
 * ミップマップなし（輪の継ぎ目でミップが飛んで線が出ないように）。色空間なし（数値としてそのまま読む）
 */
export function waveNoise() {
  if (noiseTex) return noiseTex;
  const N = 128;
  const rnd = seeded(0x5eed1e);
  const ch = [fbmChannel(N, 4, 4, rnd), fbmChannel(N, 8, 3, rnd), fbmChannel(N, 16, 3, rnd, true), fbmChannel(N, 2, 3, rnd)];
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round(Math.min(1, Math.max(0, ch[c][i])) * 255);
  }
  noiseTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearFilter;
  noiseTex.generateMipmaps = false;
  noiseTex.needsUpdate = true;
  return noiseTex;
}
