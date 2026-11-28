// 弾の記号の絵（4x4 の16枚を1枚のテクスチャに描く）。canvas の線と面だけで描く（文字のフォントは使わない＝どの端末でも同じ形）
//   白で描き、まわりを少しぼかして光らせる。色は粒ごとに付ける（effects/shot_glyph.js）
//   作るのは最初に使うときに1回だけ（three のオブジェクトは quietly の中で作り、全体の Math.random の列を変えない）
import * as THREE from 'three';
import { quietly } from './core_rng.js';

/** 絵の番号 */
export const GT = {
  note: 0, note2: 1, sparkle: 2, snow: 3, cross: 4, heart: 5, flower: 6, rune: 7,
  star: 8, drop: 9, feather: 10, leaf: 11, whirl: 12, bubble: 13, rune2: 14, diamond: 15,
};

const T = 128; // 1枚の大きさ（px）
const R = 46; // 絵の半径（まわりのぼかしが隣にはみ出さないよう余白を残す）

/** 角の丸い長方形の道 */
function rrect(c, x, y, w, h, r) {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 絵ごとの描き方（原点が絵の中心、y は下向き）。fill と stroke は呼ぶ側の色のまま */
const DRAW = [
  // 0 音符 ♪
  (c) => {
    c.beginPath();
    c.ellipse(-0.14 * R, 0.5 * R, 0.32 * R, 0.23 * R, -0.45, 0, Math.PI * 2);
    c.fill();
    c.fillRect(0.06 * R, -0.85 * R, 0.14 * R, 1.33 * R);
    c.beginPath();
    c.moveTo(0.2 * R, -0.85 * R);
    c.quadraticCurveTo(0.75 * R, -0.55 * R, 0.55 * R, -0.02 * R);
    c.quadraticCurveTo(0.58 * R, -0.42 * R, 0.2 * R, -0.5 * R);
    c.closePath();
    c.fill();
  },
  // 1 つながった音符 ♫
  (c) => {
    for (const [x, y] of [[-0.45, 0.55], [0.4, 0.42]]) {
      c.beginPath();
      c.ellipse(x * R, y * R, 0.28 * R, 0.2 * R, -0.45, 0, Math.PI * 2);
      c.fill();
    }
    c.fillRect(-0.3 * R, -0.62 * R, 0.13 * R, 1.17 * R);
    c.fillRect(0.55 * R, -0.76 * R, 0.13 * R, 1.17 * R);
    c.beginPath();
    c.moveTo(-0.3 * R, -0.62 * R);
    c.lineTo(0.68 * R, -0.8 * R);
    c.lineTo(0.68 * R, -0.52 * R);
    c.lineTo(-0.3 * R, -0.34 * R);
    c.closePath();
    c.fill();
  },
  // 2 きらめき（4つの角の星）
  (c) => {
    const k = 0.1 * R;
    c.beginPath();
    c.moveTo(0, -R);
    c.quadraticCurveTo(k, -k, R, 0);
    c.quadraticCurveTo(k, k, 0, R);
    c.quadraticCurveTo(-k, k, -R, 0);
    c.quadraticCurveTo(-k, -k, 0, -R);
    c.fill();
    c.beginPath();
    c.arc(0, 0, 0.2 * R, 0, Math.PI * 2);
    c.fill();
  },
  // 3 雪の結晶
  (c) => {
    c.lineWidth = 0.13 * R;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      c.moveTo(0, 0);
      c.lineTo(ca * 0.95 * R, sa * 0.95 * R);
      for (const s of [-1, 1]) {
        const b = a + s * 0.8;
        c.moveTo(ca * 0.52 * R, sa * 0.52 * R);
        c.lineTo(ca * 0.52 * R + Math.cos(b) * 0.32 * R, sa * 0.52 * R + Math.sin(b) * 0.32 * R);
      }
    }
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.17 * R, 0, Math.PI * 2);
    c.fill();
  },
  // 4 十字（回復・聖）
  (c) => {
    const w = 0.38 * R;
    c.beginPath();
    rrect(c, -w / 2, -0.92 * R, w, 1.84 * R, w * 0.4);
    rrect(c, -0.92 * R, -w / 2, 1.84 * R, w, w * 0.4);
    c.fill();
  },
  // 5 ハート
  (c) => {
    c.beginPath();
    c.moveTo(0, -0.32 * R);
    c.bezierCurveTo(0, -0.66 * R, -0.5 * R, -0.9 * R, -0.8 * R, -0.62 * R);
    c.bezierCurveTo(-1.08 * R, -0.34 * R, -0.92 * R, 0.18 * R, 0, 0.86 * R);
    c.bezierCurveTo(0.92 * R, 0.18 * R, 1.08 * R, -0.34 * R, 0.8 * R, -0.62 * R);
    c.bezierCurveTo(0.5 * R, -0.9 * R, 0, -0.66 * R, 0, -0.32 * R);
    c.fill();
  },
  // 6 花（5枚の花びら。まん中を抜いて形をはっきりさせる）
  (c) => {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      c.beginPath();
      c.ellipse(Math.cos(a) * 0.5 * R, Math.sin(a) * 0.5 * R, 0.42 * R, 0.27 * R, a, 0, Math.PI * 2);
      c.fill();
    }
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(0, 0, 0.2 * R, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    c.beginPath();
    c.arc(0, 0, 0.11 * R, 0, Math.PI * 2);
    c.fill();
  },
  // 7 魔法陣（輪と三角と小さな輪）
  (c) => {
    c.lineWidth = 0.1 * R;
    c.beginPath();
    c.arc(0, 0, 0.88 * R, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 0.08 * R;
    c.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
      if (i === 0) c.moveTo(Math.cos(a) * 0.88 * R, Math.sin(a) * 0.88 * R);
      else c.lineTo(Math.cos(a) * 0.88 * R, Math.sin(a) * 0.88 * R);
    }
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + Math.PI / 2;
      if (i === 0) c.moveTo(Math.cos(a) * 0.88 * R, Math.sin(a) * 0.88 * R);
      else c.lineTo(Math.cos(a) * 0.88 * R, Math.sin(a) * 0.88 * R);
    }
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.3 * R, 0, Math.PI * 2);
    c.stroke();
  },
  // 8 星（5つの角）
  (c) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 ? 0.42 * R : R;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  },
  // 9 しずく
  (c) => {
    c.beginPath();
    c.moveTo(0, -0.95 * R);
    c.bezierCurveTo(0.22 * R, -0.55 * R, 0.62 * R, -0.12 * R, 0.62 * R, 0.3 * R);
    c.arc(0, 0.3 * R, 0.62 * R, 0, Math.PI);
    c.bezierCurveTo(-0.62 * R, -0.12 * R, -0.22 * R, -0.55 * R, 0, -0.95 * R);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.ellipse(-0.25 * R, 0.25 * R, 0.1 * R, 0.2 * R, 0.4, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  },
  // 10 羽根（斜め。羽枝の切れ目と軸）
  (c) => {
    c.rotate(-0.6);
    c.beginPath();
    c.moveTo(0, -0.98 * R);
    c.bezierCurveTo(0.46 * R, -0.62 * R, 0.42 * R, 0.4 * R, 0.04 * R, 0.66 * R);
    c.lineTo(-0.04 * R, 0.66 * R);
    c.bezierCurveTo(-0.42 * R, 0.4 * R, -0.46 * R, -0.62 * R, 0, -0.98 * R);
    c.fill();
    c.fillRect(-0.04 * R, 0.5 * R, 0.08 * R, 0.46 * R);
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 0.05 * R;
    c.beginPath();
    c.moveTo(0, -0.8 * R);
    c.lineTo(0, 0.6 * R);
    for (const [y, s] of [[-0.3, 1], [0.12, -1], [0.3, 1]]) {
      c.moveTo(0, y * R);
      c.lineTo(s * 0.5 * R, (y - 0.3) * R);
    }
    c.stroke();
    c.globalCompositeOperation = 'source-over';
  },
  // 11 葉っぱ（葉脈を抜く）
  (c) => {
    c.rotate(0.5);
    c.beginPath();
    c.moveTo(0, -0.95 * R);
    c.bezierCurveTo(0.72 * R, -0.5 * R, 0.62 * R, 0.5 * R, 0, 0.8 * R);
    c.bezierCurveTo(-0.62 * R, 0.5 * R, -0.72 * R, -0.5 * R, 0, -0.95 * R);
    c.fill();
    c.fillRect(-0.05 * R, 0.6 * R, 0.1 * R, 0.36 * R);
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 0.07 * R;
    c.beginPath();
    c.moveTo(0, -0.7 * R);
    c.lineTo(0, 0.65 * R);
    for (const y of [-0.3, 0.05, 0.38]) {
      c.moveTo(0, y * R);
      c.lineTo(0.35 * R, (y - 0.25) * R);
      c.moveTo(0, y * R);
      c.lineTo(-0.35 * R, (y - 0.25) * R);
    }
    c.stroke();
    c.globalCompositeOperation = 'source-over';
  },
  // 12 回転のぶれ（先が細くなる3本の弧。回る投げ物に重ねる）
  (c) => {
    c.lineCap = 'round';
    const span = 1.75;
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3;
      for (let t = 0; t < 10; t++) {
        c.lineWidth = (0.2 * (1 - t / 10) + 0.03) * R;
        c.beginPath();
        c.arc(0, 0, 0.78 * R, a0 + (t / 10) * span, a0 + ((t + 1) / 10) * span);
        c.stroke();
      }
    }
  },
  // 13 泡（細い輪と光の点）
  (c) => {
    c.lineWidth = 0.1 * R;
    c.beginPath();
    c.arc(0, 0, 0.84 * R, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 0.14 * R;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, 0.58 * R, -2.5, -1.7);
    c.stroke();
    c.beginPath();
    c.arc(0.3 * R, -0.52 * R, 0.08 * R, 0, Math.PI * 2);
    c.fill();
  },
  // 14 お札の文字（漢字のような線）
  (c) => {
    c.lineWidth = 0.14 * R;
    c.lineCap = 'square';
    c.beginPath();
    c.moveTo(0, -0.88 * R);
    c.lineTo(0, 0.88 * R);
    c.moveTo(-0.62 * R, -0.48 * R);
    c.lineTo(0.62 * R, -0.48 * R);
    c.moveTo(-0.46 * R, 0.02 * R);
    c.lineTo(0.46 * R, 0.02 * R);
    c.moveTo(-0.6 * R, 0.78 * R);
    c.lineTo(0, 0.36 * R);
    c.lineTo(0.6 * R, 0.78 * R);
    c.stroke();
  },
  // 15 ダイヤ（トランプの印）
  (c) => {
    c.beginPath();
    c.moveTo(0, -0.96 * R);
    c.quadraticCurveTo(0.3 * R, -0.35 * R, 0.66 * R, 0);
    c.quadraticCurveTo(0.3 * R, 0.35 * R, 0, 0.96 * R);
    c.quadraticCurveTo(-0.3 * R, 0.35 * R, -0.66 * R, 0);
    c.quadraticCurveTo(-0.3 * R, -0.35 * R, 0, -0.96 * R);
    c.fill();
  },
];

let atlas = null;

/** 1枚の絵を scratch の canvas に描いて、濃さ（アルファ）を読む。blur：まわりのぼかし（px） */
function alphaOf(c, draw, blur) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, T, T);
  c.save();
  c.translate(T / 2, T / 2);
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#ffffff';
  c.shadowColor = blur ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,0)';
  c.shadowBlur = blur;
  draw(c);
  c.restore();
  return c.getImageData(0, 0, T, T).data;
}

/**
 * 16枚の絵の入ったテクスチャ（最初の1回だけ作る）。チャンネルの使い方：
 *   R＝くっきりした形（体）／G＝形のまわりの細い縁（明るい地面で暗く縁どって読みやすくする）／A＝形＋ぼかした光
 */
export function glyphAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas');
  cv.width = T;
  cv.height = T;
  const c = cv.getContext('2d', { willReadFrequently: true });
  const W = T * 4;
  const px = new Uint8Array(W * W * 4);
  DRAW.forEach((draw, i) => {
    const ox = (i % 4) * T;
    const oy = Math.floor(i / 4) * T;
    const crisp = alphaOf(c, draw, 0);
    const glow = alphaOf(c, draw, 11);
    const edge = alphaOf(c, draw, 4);
    for (let y = 0; y < T; y++) {
      // テクスチャの v は下が 0：canvas の上の行を上（v＝1 側）に置く
      const row = W - 1 - (oy + y);
      for (let x = 0; x < T; x++) {
        const si = (y * T + x) * 4 + 3;
        const di = (row * W + ox + x) * 4;
        const a = crisp[si];
        const rim = Math.max(0, Math.min(255, (edge[si] - 12) * 2.4)) * (1 - a / 255);
        px[di] = a;
        px[di + 1] = rim;
        px[di + 2] = 0;
        px[di + 3] = Math.max(a, glow[si]);
      }
    }
  });
  atlas = quietly(() => {
    const t = new THREE.DataTexture(px, W, W, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.NoColorSpace; // 形（濃さ）だけを読む
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
  return atlas;
}
