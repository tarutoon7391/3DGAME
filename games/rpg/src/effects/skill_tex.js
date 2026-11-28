// 技エフェクト用の手続き生成テクスチャ（外部画像なし）。どれも自前の種つき乱数で作る（Math.random の列を使わない）
//   particleAtlas() … 粒の模様。512x256 RGBA、各チャンネルを 4x2 の8枠に分けた「4種類 x 8パターン」
//       R＝炎のかたまり（もこもこの濃淡）／G＝煙のかたまり（やわらかい）／B＝火の粉・光の点
//       A＝光（0:丸 1:十字 2:輪 3:ゆらぐ光 5:横に伸びる光の筋 6:ひし形のかけら 7:文字の印）。4 は「ばらばら」の印なので 0 の写し
//   decalAtlas() … 地面の跡。256x256 RGBA。R＝焦げ跡／G＝ひび割れの線／B＝ひびのにじんだ光／A＝地面を照らす丸い光
//   fireSigilTexture() … 火の魔法陣（詠唱の足元）。白で描いて色で塗る
import * as THREE from 'three';
import { seeded } from '../util.js';

/** n x n の格子の値ノイズ（端はつながる）。戻り値 (x, y) → 0..1 */
function valueNoise(rnd, n) {
  const g = new Float32Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % n) + n) % n;
    const y0 = ((yi % n) + n) % n;
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const a = g[y0 * n + x0];
    const b = g[y0 * n + x1];
    const c = g[y1 * n + x0];
    const d = g[y1 * n + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
function fbm(noise, x, y, oct) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * noise(x * f + i * 17.3, y * f - i * 9.1);
    norm += amp;
    amp *= 0.5;
    f *= 2.07;
  }
  return s / norm;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function dataTex(data, w, h) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace; // 濃さのデータ（色ではない）
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** 光の模様の追加3枚（A チャンネルの 5〜7）：5 横に伸びる光の筋（レンズの光）／6 細長いひし形（氷・ガラスのかけら）／7 小さな文字の印（魔法の粒） */
function extraGlowTiles(T) {
  const rune = drawMask(T, (c) => {
    const R = T / 2;
    c.translate(R, R);
    c.strokeStyle = '#fff';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const draw = (w) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, R * 0.56, 0, Math.PI * 2);
      c.stroke();
      c.beginPath(); // 中の印：上向きの矢と横棒（どの向きに回しても「文字」に見える形）
      c.moveTo(0, R * 0.38);
      c.lineTo(0, -R * 0.36);
      c.moveTo(-R * 0.22, -R * 0.12);
      c.lineTo(0, -R * 0.36);
      c.lineTo(R * 0.22, -R * 0.12);
      c.moveTo(-R * 0.26, R * 0.14);
      c.lineTo(R * 0.26, R * 0.14);
      c.stroke();
      for (let i = 0; i < 4; i++) { // 輪の外の小さな目盛り
        const a = i * Math.PI / 2 + Math.PI / 4;
        c.beginPath();
        c.moveTo(Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66);
        c.lineTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8);
        c.stroke();
      }
    };
    c.filter = 'blur(4px)';
    c.globalAlpha = 0.7;
    draw(R * 0.16);
    c.filter = 'none';
    c.globalAlpha = 1;
    draw(R * 0.07);
  });
  return (tile, i, j, u, v, r) => {
    const au = Math.abs(u);
    const av = Math.abs(v);
    if (tile === 5) return Math.exp(-av * av * 900) * Math.exp(-au * 1.5) * 0.95 + Math.exp(-av * av * 70) * Math.exp(-au * au * 5) * 0.3 + Math.exp(-r * r * 45) * 0.85;
    if (tile === 6) {
      const d = au * 3.0 + av * 1.08;
      return smooth(1.0, 0.45, d) * (0.5 + 0.5 * Math.exp(-u * u * 90)) + Math.exp(-r * r * 30) * 0.3;
    }
    return rune[j * T + i] / 255;
  };
}

let pAtlas = null;
/**
 * 粒の模様（4チャンネル x 8枠）。最初の1回だけ作る。512x256 に 128 の枠を 4 列 x 2 段（枠 t は 列 t%4・段 t/4）
 * 枠 0〜3 は前と同じ模様、4 は 0 の写し（「ばらばら」の印に使う番号）、5〜7 は R・G・B が 1〜3 の写しで A だけ新しい光の模様
 */
export function particleAtlas() {
  if (pAtlas) return pAtlas;
  const W = 512;
  const H = 256;
  const T = 128; // 1パターンの大きさ
  const data = new Uint8Array(W * H * 4);
  const rnd = seeded(0x51f7e3);
  const nA = valueNoise(rnd, 16);
  const nB = valueNoise(rnd, 16);
  const extra = extraGlowTiles(T);
  for (let tile = 0; tile < 4; tile++) {
    const ox = tile * T;
    const oy = 0;
    const sx = tile * 3.7 + 1.3;
    const sy = tile * 5.1 + 2.9;
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const u = (i + 0.5) / T * 2 - 1;
        const v = (j + 0.5) / T * 2 - 1;
        const r = Math.sqrt(u * u + v * v);
        const edge = smooth(1.0, 0.82, r); // ふちは必ず 0（隣のパターンににじまない）
        // 炎：もこもこした濃淡（ゆがめた fbm）。中ほど濃く、ふちは不規則に欠ける
        const wx = fbm(nB, u * 2.2 + sx, v * 2.2 + sy, 3) - 0.5;
        const wy = fbm(nB, u * 2.2 + sy, v * 2.2 - sx, 3) - 0.5;
        const n1 = fbm(nA, u * 3.1 + sx + wx * 1.6, v * 3.1 + sy + wy * 1.6, 4);
        const fire = clamp01(((1 - r) * 1.55 + (n1 - 0.5) * 1.7 - 0.18)) * edge;
        // 煙：大きめの模様で、ふちがやわらかい
        const n2 = fbm(nA, u * 2.0 - sy + wx, v * 2.0 + sx + wy, 4);
        const smoke = smooth(0.0, 1.0, (1 - Math.pow(r, 1.4)) * 1.35 + (n2 - 0.5) * 1.2 - 0.25) * edge;
        // 火の粉：明るい芯とうすいにじみ
        const spark = clamp01(Math.exp(-r * r * 20) + Math.exp(-r * r * 4.5) * 0.28) * edge;
        // 光：パターンごとに形が違う
        let glow;
        if (tile === 0) glow = Math.exp(-r * r * 4.2) * 0.85 + Math.exp(-r * r * 30) * 0.4;
        else if (tile === 1) {
          const au = Math.abs(u);
          const av = Math.abs(v);
          glow = Math.exp(-r * r * 26) * 0.9 + (Math.exp(-au * 34) * Math.exp(-av * 2.6) + Math.exp(-av * 34) * Math.exp(-au * 2.6)) * 0.75 + Math.exp(-r * r * 5) * 0.25;
        } else if (tile === 2) {
          const q = (r - 0.66) / 0.09;
          glow = Math.exp(-q * q) * 0.9 + Math.exp(-r * r * 5) * 0.12;
        }
        else glow = Math.exp(-r * r * 3.2) * (0.35 + 0.9 * fbm(nB, u * 2.6 + 4, v * 2.6 - 7, 3));
        glow = clamp01(glow) * edge;
        const k = ((oy + j) * W + ox + i) * 4;
        data[k] = Math.round(Math.pow(fire, 1.15) * 255);
        data[k + 1] = Math.round(smoke * 255);
        data[k + 2] = Math.round(spark * 255);
        data[k + 3] = Math.round(glow * 255);
        // 下の段（枠 4〜7）：R・G・B は上の段の写し。A は 4 が 0 の写し、5〜7 が新しい光
        const k2 = ((T + j) * W + ox + i) * 4;
        data[k2] = data[k];
        data[k2 + 1] = data[k + 1];
        data[k2 + 2] = data[k + 2];
        data[k2 + 3] = tile === 0 ? data[k + 3] : Math.round(clamp01(extra(tile + 4, i, j, u, v, r)) * edge * 255);
      }
    }
  }
  pAtlas = dataTex(data, W, H);
  return pAtlas;
}

/** canvas に線を描いて、その濃さ（アルファ）を取り出す */
function drawMask(W, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d', { willReadFrequently: true });
  draw(c);
  const img = c.getImageData(0, 0, W, W).data;
  const out = new Uint8Array(W * W);
  for (let i = 0; i < out.length; i++) out[i] = img[i * 4 + 3];
  return out;
}

/** ひび割れの線（中心から枝分かれして外へ）。同じ種なら毎回同じ形 */
function crackPaths(seed, W) {
  const rnd = seeded(seed);
  const R = W / 2;
  const paths = [];
  const branch = (x, y, a, w, len, depth) => {
    const pts = [[x, y]];
    let cx = x;
    let cy = y;
    let ca = a;
    const steps = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < steps; k++) {
      ca += (rnd() - 0.5) * 0.9;
      const st = len * (0.6 + rnd() * 0.7) / steps;
      cx += Math.cos(ca) * st;
      cy += Math.sin(ca) * st;
      if (Math.hypot(cx - R, cy - R) > R * 0.9) break;
      pts.push([cx, cy]);
      if (depth < 2 && rnd() < 0.35) branch(cx, cy, ca + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), w * 0.6, len * 0.45, depth + 1);
    }
    paths.push({ pts, w });
  };
  const n = 7 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const r0 = R * (0.04 + rnd() * 0.08);
    branch(R + Math.cos(a) * r0, R + Math.sin(a) * r0, a, R * (0.035 + rnd() * 0.02), R * (0.55 + rnd() * 0.3), 0);
  }
  return paths;
}
function strokePaths(c, paths, wMul) {
  c.strokeStyle = '#fff';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const p of paths) {
    // 先へ行くほど細く
    for (let k = 1; k < p.pts.length; k++) {
      c.lineWidth = Math.max(0.8, p.w * wMul * (1 - (k / p.pts.length) * 0.75));
      c.beginPath();
      c.moveTo(p.pts[k - 1][0], p.pts[k - 1][1]);
      c.lineTo(p.pts[k][0], p.pts[k][1]);
      c.stroke();
    }
  }
}

let dAtlas = null;
/** 地面の跡（焦げ・ひび・にじむ光・照り返し） */
export function decalAtlas() {
  if (dAtlas) return dAtlas;
  const W = 256;
  const paths = crackPaths(0xc4ac, W);
  const lines = drawMask(W, (c) => strokePaths(c, paths, 1));
  const blurred = drawMask(W, (c) => {
    c.filter = 'blur(5px)';
    strokePaths(c, paths, 2.6);
  });
  const rnd = seeded(0x2b17);
  const nA = valueNoise(rnd, 16);
  const data = new Uint8Array(W * W * 4);
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W * 2 - 1;
      const v = (j + 0.5) / W * 2 - 1;
      const r = Math.sqrt(u * u + v * v);
      const edge = smooth(1.0, 0.9, r);
      const n = fbm(nA, u * 3.3 + 5, v * 3.3 - 2, 5);
      // 焦げ跡：中ほど濃く、ふちはぎざぎざ。細かい斑点
      const burn = clamp01((1 - r) * 1.9 + (n - 0.5) * 1.6 - 0.45) * (0.75 + 0.25 * fbm(nA, u * 14, v * 14, 2)) * edge;
      const k = (j * W + i) * 4;
      const p = j * W + i;
      data[k] = Math.round(clamp01(burn) * 255);
      data[k + 1] = Math.round(lines[p] * edge);
      data[k + 2] = Math.round(blurred[p] * edge);
      data[k + 3] = Math.round(clamp01(Math.exp(-r * r * 3.2) - 0.04) * edge * 255);
    }
  }
  dAtlas = dataTex(data, W, W);
  return dAtlas;
}

let sigilTex = null;
/** 火の魔法陣：二重の輪・外へ揺れる炎の形・中の三角と文字のような印 */
export function fireSigilTexture() {
  if (sigilTex) return sigilTex;
  const W = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  const R = W / 2;
  const rnd = seeded(0xf1a3);
  c.translate(R, R);
  c.strokeStyle = '#fff';
  c.fillStyle = '#fff';
  // 外のにじんだ光
  const g = c.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(-R, -R, W, W);
  c.fillStyle = '#fff';
  c.lineWidth = R * 0.022;
  for (const rr of [0.9, 0.78, 0.4]) {
    c.beginPath();
    c.arc(0, 0, R * rr, 0, Math.PI * 2);
    c.stroke();
  }
  // 外周の炎の舌（外向き）
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const h = R * (0.06 + rnd() * 0.05);
    c.save();
    c.rotate(a);
    c.beginPath();
    c.moveTo(-R * 0.025, -R * 0.9);
    c.quadraticCurveTo(-R * 0.01, -R * 0.9 - h * 0.6, R * 0.012 * (rnd() - 0.5), -R * 0.9 - h);
    c.quadraticCurveTo(R * 0.012, -R * 0.9 - h * 0.5, R * 0.025, -R * 0.9);
    c.closePath();
    c.fill();
    c.restore();
  }
  // 輪の間の文字のような印
  c.lineWidth = R * 0.014;
  for (let i = 0; i < 16; i++) {
    c.save();
    c.rotate((i / 16) * Math.PI * 2 + 0.1);
    c.translate(0, -R * 0.84);
    c.beginPath();
    const kind = i % 4;
    if (kind === 0) {
      c.moveTo(-R * 0.03, R * 0.025);
      c.lineTo(0, -R * 0.03);
      c.lineTo(R * 0.03, R * 0.025);
    } else if (kind === 1) {
      c.arc(0, 0, R * 0.022, 0, Math.PI * 2);
    } else if (kind === 2) {
      c.moveTo(-R * 0.03, 0);
      c.lineTo(R * 0.03, 0);
      c.moveTo(0, -R * 0.03);
      c.lineTo(0, R * 0.03);
    } else {
      c.moveTo(-R * 0.025, -R * 0.025);
      c.lineTo(R * 0.025, R * 0.025);
      c.moveTo(R * 0.025, -R * 0.025);
      c.lineTo(-R * 0.025, R * 0.025);
    }
    c.stroke();
    c.restore();
  }
  // 中の二重の三角（六芒星）と芯
  c.lineWidth = R * 0.018;
  for (const off of [0, Math.PI]) {
    c.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = off + (i / 3) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(Math.cos(a) * R * 0.76, Math.sin(a) * R * 0.76);
    }
    c.stroke();
  }
  const core = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.36);
  core.addColorStop(0, 'rgba(255,255,255,0.55)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = core;
  c.beginPath();
  c.arc(0, 0, R * 0.38, 0, Math.PI * 2);
  c.fill();
  sigilTex = new THREE.CanvasTexture(cv);
  sigilTex.colorSpace = THREE.SRGBColorSpace;
  sigilTex.anisotropy = 4;
  return sigilTex;
}
