// 技の部品の手続き生成テクスチャ（外部画像なし。どれも自前の種つき乱数で作り、Math.random の列を使わない）
//   noiseTexture() … 流して使う、端がつながるノイズ（R：縦に伸びた筋 / G：丸いもや / B：細かいきらめき）
//       光の柱・斬撃の弧・光の筋・膜のシェーダが UV をずらして流す
//   buffRuneTexture(cat) … バフ中の足元の輪の模様（効果の種類ごと：atk 攻撃 / def 守り / speed 速さ / regen 回復 / shield バリア / crit 会心 / other）
// 作るのは最初に使ったときだけ（遊んでいる間。テクスチャの UUID のぶん Math.random を使うが、初期化では使わない）
import * as THREE from 'three';
import { seeded } from '../util.js';

/** nx x ny の格子の値ノイズ（端はつながる）。(x, y) → 0..1 */
function noise2(rnd, nx, ny) {
  const g = new Float32Array(nx * ny);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % nx) + nx) % nx;
    const y0 = ((yi % ny) + ny) % ny;
    const x1 = (x0 + 1) % nx;
    const y1 = (y0 + 1) % ny;
    const a = g[y0 * nx + x0];
    const b = g[y0 * nx + x1];
    const c = g[y1 * nx + x0];
    const d = g[y1 * nx + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
/** 端がつながる fbm：u・v（0..1）を格子の数 x 整数倍の周波数で読む */
function fbmT(noise, nx, ny, u, v, oct) {
  let s = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0, f = 1; i < oct; i++, f *= 2) {
    s += amp * noise(u * nx * f + i * 7.13, v * ny * f + i * 3.71);
    norm += amp;
    amp *= 0.5;
  }
  return s / norm;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

let noiseTex = null;
/** 流して使うノイズ（128x128、繰り返し） */
export function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 128;
  const rnd = seeded(0x6a09e667);
  const nStreak = noise2(rnd, 16, 4); // 横に細かく縦に長い＝縦の筋
  const nCloud = noise2(rnd, 6, 6);
  const nSpark = noise2(rnd, 32, 32);
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const v = j / N;
      const st = smooth(0.32, 0.78, fbmT(nStreak, 16, 4, u, v, 3));
      const cl = smooth(0.2, 0.85, fbmT(nCloud, 6, 6, u, v, 4));
      const sp = smooth(0.72, 0.95, nSpark(u * 32, v * 32));
      const k = (j * N + i) * 4;
      data[k] = Math.round(st * 255);
      data[k + 1] = Math.round(cl * 255);
      data[k + 2] = Math.round(sp * 255);
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  noiseTex = t;
  return t;
}

let discTex = null;
/** やわらかい光の円（中心が明るく、ふちへ消える）。地面の光・根元の光に */
export function softDiscTexture() {
  if (discTex) return discTex;
  const W = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, W);
  discTex = new THREE.CanvasTexture(cv);
  discTex.colorSpace = THREE.SRGBColorSpace;
  return discTex;
}

// ---------------- バフの足元の輪 ----------------
const runeCache = new Map();
/** 輪の模様（白で描いて材質の色で塗る）。中央は空ける（足元のキャラが隠れない） */
export function buffRuneTexture(cat) {
  let t = runeCache.get(cat);
  if (t) return t;
  const W = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  const R = W / 2;
  const rnd = seeded(0x51 + cat.length * 977 + cat.charCodeAt(0));
  c.translate(R, R);
  // ふちのにじんだ光の帯
  const g = c.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.13)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(-R, -R, W, W);
  c.strokeStyle = '#fff';
  c.fillStyle = '#fff';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.shadowColor = 'rgba(255,255,255,0.9)';
  c.shadowBlur = R * 0.05;
  const ring = (r, w) => {
    c.lineWidth = R * w;
    c.beginPath();
    c.arc(0, 0, R * r, 0, Math.PI * 2);
    c.stroke();
  };
  ring(0.93, 0.03);
  ring(0.84, 0.012);
  ring(0.6, 0.016);
  const around = (n, fn, off = 0) => {
    for (let i = 0; i < n; i++) {
      c.save();
      c.rotate((i / n) * Math.PI * 2 + off);
      fn(i);
      c.restore();
    }
  };
  if (cat === 'atk') {
    // 外へ向く刃（8本）と、間の小さな火の舌
    around(8, () => {
      c.beginPath();
      c.moveTo(-R * 0.045, -R * 0.62);
      c.lineTo(0, -R * 0.83);
      c.lineTo(R * 0.045, -R * 0.62);
      c.closePath();
      c.fill();
    });
    around(8, () => {
      c.beginPath();
      c.moveTo(-R * 0.02, -R * 0.93);
      c.quadraticCurveTo(-R * 0.005, -R * 1.0, R * 0.01, -R * 0.99);
      c.quadraticCurveTo(R * 0.005, -R * 0.95, R * 0.02, -R * 0.93);
      c.fill();
    }, Math.PI / 8);
  } else if (cat === 'def') {
    // 六角形を2つ重ねた盾の紋と、頂点の鋲
    c.lineWidth = R * 0.022;
    for (const off of [0, Math.PI / 6]) {
      c.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = off + (i / 6) * Math.PI * 2;
        c.lineTo(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78);
      }
      c.stroke();
    }
    around(6, () => {
      c.beginPath();
      c.arc(0, -R * 0.89, R * 0.03, 0, Math.PI * 2);
      c.fill();
    });
  } else if (cat === 'speed') {
    // 回る向きにそろえた山形（12個）
    c.lineWidth = R * 0.03;
    around(12, () => {
      c.beginPath();
      c.moveTo(-R * 0.05, -R * 0.79);
      c.lineTo(R * 0.04, -R * 0.72);
      c.lineTo(-R * 0.05, -R * 0.65);
      c.stroke();
    });
  } else if (cat === 'regen') {
    // 葉（8枚）と小さな十字
    around(8, () => {
      c.beginPath();
      c.ellipse(0, -R * 0.72, R * 0.035, R * 0.085, 0, 0, Math.PI * 2);
      c.fill();
    });
    c.lineWidth = R * 0.02;
    around(8, () => {
      c.beginPath();
      c.moveTo(0, -R * 0.69);
      c.lineTo(0, -R * 0.77);
      c.moveTo(-R * 0.04, -R * 0.73);
      c.lineTo(R * 0.04, -R * 0.73);
      c.stroke();
    }, Math.PI / 8);
  } else if (cat === 'shield') {
    // 蜂の巣の帯（小さな六角形 18 個）
    c.lineWidth = R * 0.014;
    around(18, () => {
      c.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.lineTo(Math.cos(a) * R * 0.08, -R * 0.73 + Math.sin(a) * R * 0.08);
      }
      c.stroke();
    });
  } else if (cat === 'crit') {
    // 4つ角の星（8個）と小さなひし形
    around(8, () => {
      c.beginPath();
      const y = -R * 0.73;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? R * 0.025 : R * 0.085;
        c.lineTo(Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
    });
    around(8, () => {
      c.beginPath();
      c.moveTo(0, -R * 0.9);
      c.lineTo(R * 0.02, -R * 0.88);
      c.lineTo(0, -R * 0.86);
      c.lineTo(-R * 0.02, -R * 0.88);
      c.fill();
    }, Math.PI / 8);
  } else {
    // 文字のような印（点・棒・三角を混ぜて 16 個）
    around(16, (i) => {
      const k = Math.floor(rnd() * 4);
      if (k === 0) c.fillRect(-R * 0.012, -R * 0.78, R * 0.024, R * 0.1);
      else if (k === 1) {
        c.beginPath();
        c.arc(0, -R * 0.73, R * 0.028, 0, Math.PI * 2);
        c.fill();
      } else if (k === 2) c.fillRect(-R * 0.04, -R * 0.74, R * 0.08, R * 0.022);
      else {
        c.beginPath();
        c.moveTo(0, -R * 0.78);
        c.lineTo(R * 0.035, -R * 0.69);
        c.lineTo(-R * 0.035, -R * 0.69);
        c.closePath();
        c.fill();
      }
      if (i % 4 === 0) {
        c.beginPath();
        c.arc(0, -R * 0.885, R * 0.018, 0, Math.PI * 2);
        c.fill();
      }
    });
  }
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  runeCache.set(cat, t);
  return t;
}
