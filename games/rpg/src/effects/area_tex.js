// エリア・盾の見た目に使う手続き生成テクスチャ（外部画像なし。どれも自前の種つき乱数で作り、Math.random の列を使わない）
//   areaNoise() … 128x128 RGBA のつながる（タイルできる）ノイズ。R＝なめらかな fbm／G＝別の fbm／B＝尾根（ひびの線）／A＝セル（泡・結晶）
//   runeAtlas() … 縁の内側を回る模様の表。512x768（64px の升目が 8 列 x 12 行）。行＝種類、列＝模様の違い。白で描いて色で塗る
// どちらも最初に使うときに1回だけ作る（three のテクスチャの UUID 分の乱数は quietly の中で作って全体の列を進めない）
import * as THREE from 'three';
import { seeded } from '../util.js';
import { quietly } from './core_rng.js';

/** 模様の表の行（data/auras.js の rune から引く） */
export const RUNE_ROW = { heal: 0, buff: 1, ward: 2, hazard: 3, tempo: 4, frost: 5, storm: 6, arcane: 7, fire: 8, nature: 9, water: 10, trap: 11 };
export const RUNE_ROWS = 12;
export const RUNE_COLS = 8;

// ---------------- つながるノイズ ----------------
/** 周期 n の値ノイズ（格子の端どうしがつながる） */
function tileValue(rnd, n) {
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
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

let noiseTex = null;
/** 128x128 のつながるノイズ（RepeatWrapping で貼る） */
export function areaNoise() {
  if (noiseTex) return noiseTex;
  const W = 128;
  const rnd = seeded(0xa2ea71);
  const octA = [4, 8, 16, 32].map((n) => tileValue(rnd, n));
  const octB = [8, 16, 32, 64].map((n) => tileValue(rnd, n));
  const octC = [4, 8, 16].map((n) => tileValue(rnd, n));
  // セル：8x8 の格子に1点ずつ
  const C = 8;
  const pts = new Float32Array(C * C * 2);
  for (let i = 0; i < C * C; i++) {
    pts[i * 2] = rnd();
    pts[i * 2 + 1] = rnd();
  }
  const data = new Uint8Array(W * W * 4);
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const u = i / W;
      const v = j / W;
      // 各ノイズは自分の周期（格子の数）の座標で引く＝0..1 で1周してつながる
      const a = fbmPeriodic(octA, [4, 8, 16, 32], u, v);
      const b = fbmPeriodic(octB, [8, 16, 32, 64], u + 0.37, v + 0.11);
      const c = fbmPeriodic(octC, [4, 8, 16], u + 0.71, v + 0.53);
      const ridge = 1 - Math.abs(c * 2 - 1);
      // セル（端でつながるように、まわりの升目は折り返して見る）
      const cx = u * C;
      const cy = v * C;
      const gx = Math.floor(cx);
      const gy = Math.floor(cy);
      let best = 9;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const qx = gx + ox;
          const qy = gy + oy;
          const k = (((qy % C) + C) % C) * C + (((qx % C) + C) % C);
          const dx = qx + pts[k * 2] - cx;
          const dy = qy + pts[k * 2 + 1] - cy;
          const dd = dx * dx + dy * dy;
          if (dd < best) best = dd;
        }
      }
      const cell = clamp01(Math.sqrt(best) / 0.85);
      const o = (j * W + i) * 4;
      data[o] = Math.round(clamp01((a - 0.5) * 1.8 + 0.5) * 255);
      data[o + 1] = Math.round(clamp01((b - 0.5) * 1.8 + 0.5) * 255);
      data[o + 2] = Math.round(clamp01(ridge) * 255);
      data[o + 3] = Math.round(cell * 255);
    }
  }
  noiseTex = quietly(() => new THREE.DataTexture(data, W, W, THREE.RGBAFormat));
  noiseTex.colorSpace = THREE.NoColorSpace;
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}
/** 各ノイズを自分の周期の座標で引いて重ねる（どれも 0..1 の u,v で1周する） */
function fbmPeriodic(noises, periods, u, v) {
  let s = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < noises.length; i++) {
    s += amp * noises[i](u * periods[i], v * periods[i]);
    norm += amp;
    amp *= 0.55;
  }
  return s / norm;
}

// ---------------- 縁の模様の表 ----------------
// 1つの升目は 64x64。中心 (0,0)、上（-y）が外側を向く。s は大きさの目安（半径 px）
const P = Math.PI;
function poly(c, pts, fill = true) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) c.fill();
  else c.stroke();
}
function line(c, pts) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function dot(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, P * 2);
  c.fill();
}
function ring(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, P * 2);
  c.stroke();
}
function cross(c, s, w) {
  c.fillRect(-w / 2, -s, w, s * 2);
  c.fillRect(-s, -w / 2, s * 2, w);
}
function hexPts(r, rot = P / 6) {
  return Array.from({ length: 6 }, (_, i) => [Math.cos(rot + (i * P) / 3) * r, Math.sin(rot + (i * P) / 3) * r]);
}
function chevron(c, s, y = 0) {
  poly(c, [[-s, y + s * 0.55], [0, y - s * 0.45], [s, y + s * 0.55], [s, y + s * 0.95], [0, y], [-s, y + s * 0.95]]);
}
function leaf(c, s, rot = 0) {
  c.save();
  c.rotate(rot);
  c.beginPath();
  c.moveTo(0, -s);
  c.quadraticCurveTo(s * 0.75, -s * 0.1, 0, s);
  c.quadraticCurveTo(-s * 0.75, -s * 0.1, 0, -s);
  c.fill();
  c.restore();
}
function flame(c, s, x = 0, lean = 0) {
  c.beginPath();
  c.moveTo(x - s * 0.5, s * 0.7);
  c.quadraticCurveTo(x - s * 0.7, -s * 0.1, x + lean, -s);
  c.quadraticCurveTo(x + s * 0.2, -s * 0.2, x + s * 0.55, s * 0.05);
  c.quadraticCurveTo(x + s * 0.65, s * 0.55, x + s * 0.1, s * 0.75);
  c.closePath();
  c.fill();
}
function bolt(c, s) {
  poly(c, [[s * 0.15, -s], [-s * 0.45, s * 0.1], [-s * 0.02, s * 0.1], [-s * 0.2, s], [s * 0.45, -s * 0.15], [s * 0.02, -s * 0.15]]);
}
function note(c, s, beam = false) {
  c.save();
  c.rotate(-0.35);
  c.beginPath();
  c.ellipse(-s * 0.3, s * 0.55, s * 0.32, s * 0.22, 0, 0, P * 2);
  c.fill();
  c.restore();
  c.fillRect(s * 0.0, -s * 0.85, s * 0.13, s * 1.4);
  if (beam) {
    c.fillRect(s * 0.0, -s * 0.85, s * 0.85, s * 0.18);
    c.fillRect(s * 0.72, -s * 0.85, s * 0.13, s * 1.25);
    c.save();
    c.rotate(-0.35);
    c.beginPath();
    c.ellipse(s * 0.65, s * 0.62, s * 0.3, s * 0.2, 0, 0, P * 2);
    c.fill();
    c.restore();
  } else {
    c.beginPath();
    c.moveTo(s * 0.13, -s * 0.85);
    c.quadraticCurveTo(s * 0.7, -s * 0.5, s * 0.45, s * 0.05);
    c.lineWidth = s * 0.14;
    c.stroke();
  }
}
function snow(c, s, arms = 6) {
  for (let i = 0; i < arms; i++) {
    c.save();
    c.rotate((i / arms) * P * 2);
    line(c, [[0, 0], [0, -s]]);
    line(c, [[0, -s * 0.55], [s * 0.28, -s * 0.8]]);
    line(c, [[0, -s * 0.55], [-s * 0.28, -s * 0.8]]);
    c.restore();
  }
}

/** 行ごとの 8 個の模様（c は升目の中心へ移してある。塗り・線は白） */
const ROW_DRAW = [
  // 0 回復：十字・ひし形・丸の十字・葉・点
  [(c) => cross(c, 15, 8), (c) => poly(c, [[0, -12], [9, 0], [0, 12], [-9, 0]]), (c) => { ring(c, 0, 0, 15); cross(c, 9, 5); },
    (c) => leaf(c, 14), (c) => { cross(c, 13, 4); dot(c, 0, 0, 5); }, (c) => { dot(c, -8, 0, 4); dot(c, 8, 0, 4); dot(c, 0, -8, 4); dot(c, 0, 8, 4); },
    (c) => cross(c, 9, 6), (c) => { leaf(c, 11, 0.5); dot(c, 0, 0, 3); }],
  // 1 強化：山形・二重の山形・矢印・ルーン
  [(c) => chevron(c, 14, -2), (c) => { chevron(c, 12, -10); chevron(c, 12, 4); }, (c) => { poly(c, [[0, -15], [11, -3], [4, -3], [4, 14], [-4, 14], [-4, -3], [-11, -3]]); },
    (c) => { line(c, [[0, 15], [0, -15]]); line(c, [[-10, -5], [0, -15], [10, -5]]); }, (c) => { line(c, [[0, 15], [0, -14]]); line(c, [[0, -2], [-11, -13]]); line(c, [[0, -2], [11, -13]]); },
    (c) => poly(c, [[0, -15], [12, 11], [-12, 11]], false), (c) => { c.fillRect(-12, -10, 24, 4); c.fillRect(-9, -2, 18, 4); c.fillRect(-6, 6, 12, 4); },
    (c) => { poly(c, [[0, -14], [9, 0], [0, 14], [-9, 0]], false); line(c, [[0, -14], [0, 14]]); }],
  // 2 守り：六角・盾・オセル
  [(c) => poly(c, hexPts(13), false), (c) => { poly(c, hexPts(13), false); dot(c, 0, 0, 4); }, (c) => { c.beginPath(); c.moveTo(0, -14); c.lineTo(12, -9); c.quadraticCurveTo(12, 7, 0, 15); c.quadraticCurveTo(-12, 7, -12, -9); c.closePath(); c.stroke(); },
    (c) => { poly(c, [[0, -14], [9, -5], [0, 4], [-9, -5]], false); line(c, [[-6, 1], [-12, 14]]); line(c, [[6, 1], [12, 14]]); }, (c) => poly(c, hexPts(8), true),
    (c) => { poly(c, hexPts(13), false); poly(c, hexPts(7), false); }, (c) => poly(c, [[0, -14], [10, 0], [0, 14], [-10, 0]], false), (c) => { poly(c, hexPts(12, 0), false); line(c, [[-12, 0], [12, 0]]); }],
  // 3 危険：とげ・×・注意・ぎざぎざ
  [(c) => poly(c, [[0, -16], [8, 12], [-8, 12]]), (c) => { line(c, [[-11, -11], [11, 11]]); line(c, [[11, -11], [-11, 11]]); }, (c) => { poly(c, [[0, -14], [13, 11], [-13, 11]], false); c.fillRect(-2, -5, 4, 9); dot(c, 0, 7, 2.2); },
    (c) => line(c, [[-14, 6], [-7, -6], [0, 6], [7, -6], [14, 6]]), (c) => { poly(c, [[-6, -14], [-1, 10], [-11, 10]]); poly(c, [[6, -14], [11, 10], [1, 10]]); },
    (c) => { line(c, [[-10, 10], [2, -12]]); line(c, [[-2, 12], [10, -10]]); }, (c) => poly(c, [[0, -15], [10, 10], [-10, 10]], false), (c) => poly(c, [[-10, -8], [0, 14], [10, -8], [0, -2]])],
  // 4 音：音符・連桁・シャープ
  [(c) => note(c, 15), (c) => note(c, 13, true), (c) => { c.beginPath(); c.ellipse(0, 4, 9, 6.5, -0.3, 0, P * 2); c.stroke(); },
    (c) => { line(c, [[-4, -14], [-4, 14]]); line(c, [[4, -14], [4, 14]]); line(c, [[-11, -4], [11, -7]]); line(c, [[-11, 6], [11, 3]]); }, (c) => note(c, 11),
    (c) => { line(c, [[-5, -15], [-5, 12]]); c.beginPath(); c.moveTo(-5, 1); c.quadraticCurveTo(10, -6, 8, 4); c.quadraticCurveTo(4, 12, -5, 12); c.stroke(); }, (c) => note(c, 15, true), (c) => dot(c, 0, 0, 4)],
  // 5 氷：雪の結晶・ひし形の結晶・かけら
  [(c) => snow(c, 14), (c) => { poly(c, [[0, -15], [7, 0], [0, 15], [-7, 0]]); }, (c) => { poly(c, hexPts(12), false); snow(c, 7); },
    (c) => poly(c, [[0, -16], [5, -2], [2, 14], [-4, 3]]), (c) => snow(c, 10, 4), (c) => { poly(c, [[0, -15], [4, 0], [0, 15], [-4, 0]]); poly(c, [[-12, 0], [0, -3], [12, 0], [0, 3]]); },
    (c) => snow(c, 12), (c) => dot(c, 0, 0, 3.5)],
  // 6 雷：イナヅマ・ぎざぎざ・火花
  [(c) => bolt(c, 15), (c) => line(c, [[-13, -10], [-3, -2], [-9, 2], [3, 10], [0, 3], [13, 12]]), (c) => { poly(c, [[0, -14], [3, -3], [14, 0], [3, 3], [0, 14], [-3, 3], [-14, 0], [-3, -3]]); },
    (c) => { bolt(c, 10); }, (c) => line(c, [[-14, 0], [-7, -8], [-2, 4], [5, -6], [9, 5], [14, -2]]), (c) => { line(c, [[0, -14], [-5, -3], [4, 2], [-1, 14]]); }, (c) => bolt(c, 12), (c) => dot(c, 0, 0, 3.5)],
  // 7 魔（重力・影）：目・三日月・渦・ルーン
  [(c) => { ring(c, 0, 0, 12); dot(c, 0, 0, 4.5); }, (c) => { c.beginPath(); c.arc(0, 0, 13, P * 0.25, P * 1.75); c.arc(5, 0, 10, P * 1.6, P * 0.4, true); c.fill(); },
    (c) => { c.beginPath(); c.ellipse(0, 0, 14, 7, 0, 0, P * 2); c.stroke(); dot(c, 0, 0, 4); }, (c) => { c.beginPath(); for (let t = 0; t < 18; t++) { const a = t * 0.55; const r = 1.5 + t * 0.75; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); },
    (c) => { line(c, [[-8, -13], [-8, 13]]); line(c, [[-8, -4], [8, -13]]); line(c, [[-8, 4], [8, 13]]); }, (c) => { ring(c, 0, 0, 13); poly(c, [[0, -11], [9.5, 5.5], [-9.5, 5.5]], false); },
    (c) => { line(c, [[0, -14], [0, 14]]); line(c, [[-9, -6], [9, 6]]); ring(c, 0, 0, 5); }, (c) => dot(c, 0, 0, 3.5)],
  // 8 炎：炎の舌
  [(c) => flame(c, 15), (c) => { flame(c, 11, -5, -2); flame(c, 13, 5, 2); }, (c) => { flame(c, 9, 0, 1); dot(c, 0, 12, 3); }, (c) => flame(c, 13, 0, 4),
    (c) => flame(c, 10, 0, -3), (c) => { flame(c, 15, 0, -2); }, (c) => { dot(c, -6, 4, 3); dot(c, 5, -4, 2.5); dot(c, 2, 9, 2); }, (c) => flame(c, 12, 0, 2)],
  // 9 草木：葉・芽・花
  [(c) => leaf(c, 15, 0.3), (c) => { leaf(c, 10, -0.7); leaf(c, 10, 0.7); line(c, [[0, 14], [0, 0]]); }, (c) => { for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * P * 2); c.beginPath(); c.ellipse(0, -7, 4.5, 7, 0, 0, P * 2); c.fill(); c.restore(); } },
    (c) => leaf(c, 13, -0.4), (c) => { dot(c, 0, -6, 5); dot(c, -6, 4, 5); dot(c, 6, 4, 5); }, (c) => { c.beginPath(); c.arc(-4, 0, 9, -P / 2, P / 2); c.stroke(); leaf(c, 7, 1); }, (c) => leaf(c, 11, 0), (c) => dot(c, 0, 0, 3.5)],
  // 10 水：波・しずく・泡
  [(c) => { c.beginPath(); c.moveTo(-14, 2); c.bezierCurveTo(-7, -9, -2, 9, 5, -2); c.bezierCurveTo(9, -7, 12, -2, 14, 2); c.stroke(); },
    (c) => { c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(10, 2, 0, 12); c.quadraticCurveTo(-10, 2, 0, -14); c.fill(); }, (c) => ring(c, 0, 0, 9), (c) => { ring(c, -5, 3, 5); ring(c, 6, -4, 3.5); },
    (c) => { for (const y of [-5, 5]) { c.beginPath(); c.moveTo(-13, y); c.bezierCurveTo(-6, y - 7, 0, y + 7, 13, y); c.stroke(); } }, (c) => { c.beginPath(); c.arc(0, 8, 13, P * 1.2, P * 1.8); c.stroke(); c.beginPath(); c.arc(0, 8, 7, P * 1.2, P * 1.8); c.stroke(); },
    (c) => { c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(7, 1, 0, 9); c.quadraticCurveTo(-7, 1, 0, -10); c.fill(); }, (c) => dot(c, 0, 0, 3.5)],
  // 11 罠：危険の斜線の板・ねらい・注意
  [(c) => { c.save(); c.beginPath(); c.rect(-15, -9, 30, 18); c.clip(); for (let x = -30; x < 30; x += 10) poly(c, [[x, 9], [x + 5, 9], [x + 15, -9], [x + 10, -9]]); c.restore(); },
    (c) => { ring(c, 0, 0, 10); line(c, [[0, -15], [0, -6]]); line(c, [[0, 6], [0, 15]]); line(c, [[-15, 0], [-6, 0]]); line(c, [[6, 0], [15, 0]]); },
    (c) => { poly(c, [[0, -14], [13, 11], [-13, 11]], false); c.fillRect(-2, -5, 4, 9); dot(c, 0, 7, 2.2); }, (c) => { line(c, [[-6, -13], [-12, -13], [-12, 13], [-6, 13]]); line(c, [[6, -13], [12, -13], [12, 13], [6, 13]]); },
    (c) => { chevron(c, 11, -4); }, (c) => { c.fillRect(-14, -4, 9, 8); c.fillRect(-3, -4, 6, 8); c.fillRect(5, -4, 9, 8); }, (c) => poly(c, [[0, 12], [-11, -6], [-4, -6], [-4, -14], [4, -14], [4, -6], [11, -6]]), (c) => dot(c, 0, 0, 3.5)],
];

let runeTex = null;
/** 縁の模様の表（CanvasTexture）。行は RUNE_ROW、列は 0..7 */
export function runeAtlas() {
  if (runeTex) return runeTex;
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = S * RUNE_COLS;
  cv.height = S * RUNE_ROWS;
  const c = cv.getContext('2d');
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let row = 0; row < RUNE_ROWS; row++) {
    for (let col = 0; col < RUNE_COLS; col++) {
      c.save();
      c.translate(col * S + S / 2, row * S + S / 2);
      c.fillStyle = '#fff';
      c.strokeStyle = '#fff';
      c.scale(1.32, 1.32); // 升目いっぱいに大きく（遠くからでも形が読める）
      c.lineWidth = 3.6;
      // にじんだ光と、くっきりした本体を重ねる
      c.shadowColor = 'rgba(255,255,255,0.85)';
      c.shadowBlur = 4;
      ROW_DRAW[row][col](c);
      c.shadowBlur = 0;
      ROW_DRAW[row][col](c);
      c.restore();
    }
  }
  runeTex = quietly(() => new THREE.CanvasTexture(cv));
  runeTex.colorSpace = THREE.NoColorSpace; // 濃さとして使う（色は材質）
  runeTex.anisotropy = 4;
  runeTex.minFilter = THREE.LinearMipmapLinearFilter;
  runeTex.generateMipmaps = true;
  return runeTex;
}
