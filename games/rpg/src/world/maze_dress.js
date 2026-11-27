// 迷路（1-1 迷いの森・1-2 岩の迷宮）の見た目の作り込み（W3 ワールド担当）
// 当たり判定・迷路の形・結界の位置は maze.js（ロジック）のまま。ここは「見た目だけ」を作る：
//   壁：生け垣（hedge）／岩壁（rock）のでこぼこの形。壁の箱（walls）の上に、位置で決まるノイズで面を盛り上げる
//   通路：全部の通路に土の道（正解の道だけを目立たせることはしない）。床の飾りは高さ 0.02 以下
//   壁ぎわ：草・シダ・小石（画質 high のとき）。生け垣の上の葉の塊・岩壁の上の石（画質 high のとき）
//   入口の門柱・結界の模様
import * as THREE from 'three';
import { makeRng, fbm3, noise3, displace, merge, instances, qualityGroup, tint } from './kit.js';
import { clumpGeo, rockGeo, grassTuftGeo, fernGeo, bushGeo } from './shapes_nature.js';

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const sstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 迷路の飾りの色（壁・笠石の色は W2 の area_surface.js。ここは飾りの色） */
const STYLE = {
  hedge: { path: 0x7a6a48, pathEdge: 0x5d7f3a, tuft: 0x3f7f32, fern: 0x2f6b2a, pebble: 0x8d8778, post: 0x767a70, postStone: 0x9a9d92, moss: 0x3f7a30 },
  rock: { path: 0x9b7b55, pathEdge: 0xa88d66, tuft: 0xa99a5b, fern: 0x7d8a4a, pebble: 0x8a6d55, post: 0x9a8670, postStone: 0xb09c84, moss: 0x8a8a5a },
};

/**
 * 壁の箱1つ分の頂点の動かし方。中心線（壁の長い方向の線分）から外向きに膨らませる。
 * 位置だけで決まるので、同じ位置にある頂点（箱の角）は同じだけ動き、形が割れない
 */
function skinFn(style, H, a0x, a0z, a1x, a1z, lift) {
  const ex = a1x - a0x;
  const ez = a1z - a0z;
  const len2 = ex * ex + ez * ez;
  return (v) => {
    const t = len2 > 1e-9 ? clamp01(((v.x - a0x) * ex + (v.z - a0z) * ez) / len2) : 0;
    let dx = v.x - (a0x + ex * t);
    let dz = v.z - (a0z + ez * t);
    const d = Math.hypot(dx, dz);
    if (d > 1e-5) {
      dx /= d;
      dz /= d;
    } else {
      dx = 0;
      dz = 0;
    }
    const top = v.y > lift + H - 1e-3;
    const y = v.y - lift;
    if (style === 'hedge') {
      // 生け垣：ふくらんだ葉の壁。根元は箱のまま（当たり判定と足もとをそろえる）、上は丸く
      const n = fbm3(v.x * 0.75, v.y * 0.9, v.z * 0.75, 3);
      const out = (0.07 + 0.13 * n + 0.05 * noise3(v.x * 2.6, v.y * 2.6, v.z * 2.6)) * (lift > 0 ? 1 : sstep(0, 0.7, y));
      v.x += dx * out;
      v.z += dz * out;
      if (top) v.y += 0.14 * (1 - Math.min(1, d * 2)) + 0.12 * fbm3(v.x * 0.9, 7.7, v.z * 0.9, 2);
    } else {
      // 岩壁：横に段が重なった地層。上の縁は欠けたように
      const strata = noise3(3.3, y * 2.4, 0.7) * 0.5 + 0.5;
      const n = fbm3(v.x * 0.55, y * 0.45, v.z * 0.55, 3);
      const out = (0.03 + 0.11 * strata + 0.08 * n) * sstep(0, 0.35, y + 0.1);
      v.x += dx * out;
      v.z += dz * out;
      if (top) v.y += 0.16 * fbm3(v.x * 1.1, 3.1, v.z * 1.1, 2) - 0.05;
    }
  };
}

/** 壁の箱の配列から、でこぼこの壁の形をまとめて作る（step は面を割る細かさ） */
function skinGeometry(walls, H, style, { lift = 0, extra = 0, step = 0.6 } = {}) {
  const parts = [];
  for (const w of walls) {
    const sx = w.maxX - w.minX + extra;
    const sz = w.maxZ - w.minZ + extra;
    const cx = (w.minX + w.maxX) / 2;
    const cz = (w.minZ + w.maxZ) / 2;
    const alongX = sx >= sz;
    const L = alongX ? sx : sz;
    const T = alongX ? sz : sx;
    const nL = Math.max(2, Math.round(L / step));
    const nH = Math.max(1, Math.round(H / (step * 0.9)));
    const g = new THREE.BoxGeometry(sx, H, sz, alongX ? nL : 2, nH, alongX ? 2 : nL);
    g.translate(cx, lift + H / 2, cz);
    const half = Math.max(0, (L - T) / 2);
    const a0x = alongX ? cx - half : cx;
    const a0z = alongX ? cz : cz - half;
    const a1x = alongX ? cx + half : cx;
    const a1z = alongX ? cz : cz + half;
    displace(g, skinFn(style, H, a0x, a0z, a1x, a1z, lift));
    parts.push(g);
  }
  return merge(parts);
}

/**
 * 迷路の壁と笠石（見た目だけ。当たり判定は maze.js の addWall のまま）。
 * 壁の箱は縦横 0.6m ごとに割って、生け垣／岩壁のでこぼこを付ける（画質に関係なく同じ形。三角形はおよそ 4 万）
 */
export function buildMazeWalls(ctx, walls, H, style) {
  const wallGeo = skinGeometry(walls, H, style);
  const wall = new THREE.Mesh(wallGeo, ctx.mat(ctx.def.wall, null, 'wall'));
  wall.castShadow = wall.receiveShadow = true;
  // 笠石：生け垣なら上の明るい葉の層、岩壁なら上に載った平たい石の層
  const capH = style === 'hedge' ? 0.42 : 0.3;
  const capGeo = skinGeometry(walls, capH, style, { lift: H - (style === 'hedge' ? 0.12 : 0.02), extra: style === 'hedge' ? 0.22 : 0.3, step: 0.7 });
  const cap = new THREE.Mesh(capGeo, ctx.mat(ctx.def.wallTop, null, 'wallTop'));
  cap.castShadow = true;
  cap.receiveShadow = true;
  ctx.group.add(wall, cap);
}

/** 壁の箱の長い辺にそって、間隔 gap ごとに fn(x, z, 外向きの法線 nx, nz, 何番目) を呼ぶ（両側） */
function alongWalls(walls, gap, rng, fn) {
  for (const w of walls) {
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const alongX = sx >= sz;
    const L = alongX ? sx : sz;
    const n = Math.max(1, Math.floor(L / gap));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 + rng.range(-0.35, 0.35)) / n;
      for (const sd of [-1, 1]) {
        const x = alongX ? w.minX + sx * t : sd > 0 ? w.maxX : w.minX;
        const z = alongX ? (sd > 0 ? w.maxZ : w.minZ) : w.minZ + sz * t;
        fn(x, z, alongX ? 0 : sd, alongX ? sd : 0, i);
      }
    }
  }
}

/**
 * 画質 high のときだけの壁の作り込み：生け垣の上の葉の塊／岩壁の上の石、壁ぎわの草・シダ・小石。
 * 壁ぎわの物は壁の面から最大 0.7m までにとどめる（通路の真ん中の予兆をふさがない）
 */
export function dressMazeWalls(ctx, walls, H, style) {
  const C = STYLE[style];
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(ctx.def.seed + 17);
  // 上の葉の塊（生け垣）／石（岩壁）
  const tops = [];
  for (const w of walls) {
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const alongX = sx >= sz;
    const L = alongX ? sx : sz;
    const n = Math.max(1, Math.round(L / (style === 'hedge' ? 0.85 : 1.6)));
    for (let i = 0; i < n; i++) {
      const t = (i + R.range(0.15, 0.85)) / n;
      const off = R.range(-0.3, 0.3);
      const x = alongX ? w.minX + sx * t : (w.minX + w.maxX) / 2 + off;
      const z = alongX ? (w.minZ + w.maxZ) / 2 + off : w.minZ + sz * t;
      const s = style === 'hedge' ? R.range(0.32, 0.55) : R.range(0.18, 0.4);
      tops.push({ x, y: H + (style === 'hedge' ? R.range(0.12, 0.3) : 0.2), z, s, sy: style === 'hedge' ? R.range(0.7, 0.95) : R.range(0.5, 0.9), ry: R.range(0, 6), c: tint(R, 0.14, 0.05) });
    }
  }
  if (style === 'hedge') instances(hq, clumpGeo(5, { detail: 1, jag: 0.32 }), ctx.mat(ctx.def.wallTop, null, 'wallTop'), tops, { cast: true });
  else instances(hq, rockGeo(11, { detail: 0, jag: 0.35 }), ctx.mat(ctx.def.wallTop, null, 'rock'), tops, { cast: true });

  // 壁ぎわ：草の株（たくさん）・シダ（生け垣）／小石（岩壁）
  const tufts = [];
  const ferns = [];
  const pebbles = [];
  alongWalls(walls, 0.9, R, (x, z, nx, nz, i) => {
    const o = 0.04 + R.range(0, 0.22);
    tufts.push({ x: x + nx * o + nz * R.range(-0.3, 0.3), y: 0, z: z + nz * o + nx * R.range(-0.3, 0.3), s: R.range(0.6, 1.1), ry: R.range(0, 6), c: tint(R, 0.16, 0.06) });
    if (i % 4 === 1 && R.chance(0.8)) {
      if (style === 'hedge') ferns.push({ x: x + nx * 0.08, y: 0, z: z + nz * 0.08, s: R.range(0.55, 0.75), ry: R.range(0, 6), c: tint(R, 0.12, 0.05) });
      else pebbles.push({ x: x + nx * 0.25, y: 0.05, z: z + nz * 0.25, s: R.range(0.15, 0.32), sy: R.range(0.6, 1), ry: R.range(0, 6), c: tint(R, 0.12, 0.03) });
    }
  });
  const side = { side: THREE.DoubleSide };
  instances(hq, grassTuftGeo(3, { n: 7, h: style === 'hedge' ? 0.5 : 0.38 }), ctx.mat(C.tuft, side, 'grass'), tufts, { cast: false });
  if (ferns.length) instances(hq, fernGeo(7, { n: 8, len: 0.9 }), ctx.mat(C.fern, side, 'leaf'), ferns, { cast: true });
  if (pebbles.length) instances(hq, rockGeo(23, { detail: 0, jag: 0.3 }), ctx.mat(C.pebble, null, 'rock'), pebbles, { cast: true });
}

/**
 * 通路の土の道：すべてのマスの中心と、壁の無い境目を結ぶ（正解の道だけを目立たせない）。
 * 高さ 0.006（床の飾りは 0.02 以下）。1枚にまとめて描く
 */
export function buildMazePaths(ctx, m, { x0, z0, cell }, style) {
  const C = STYLE[style];
  const R = makeRng((ctx.def.seed || 1) + 5);
  const { cols, rows, hw, vw } = m;
  const pos = [];
  const Y = 0.006;
  const blobAt = (cx, cz, r) => {
    const n = 9;
    const ring = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = r * (0.8 + 0.35 * noise3(cx * 0.7 + Math.cos(a), cz * 0.7 + Math.sin(a), 1.3));
      ring.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]);
    }
    for (let k = 0; k < n; k++) {
      const p = ring[k];
      const q = ring[(k + 1) % n];
      pos.push(cx, Y, cz, q[0], Y, q[1], p[0], Y, p[1]);
    }
  };
  const strip = (ax, az, bx, bz, w) => {
    const dx = bx - ax;
    const dz = bz - az;
    const L = Math.hypot(dx, dz);
    const ux = dx / L;
    const uz = dz / L;
    const n = Math.max(2, Math.round(L / 0.7));
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = ax + dx * t;
      const z = az + dz * t;
      const wl = w * (0.75 + 0.4 * noise3(x * 0.9, z * 0.9, 4.1));
      const wr = w * (0.75 + 0.4 * noise3(x * 0.9, z * 0.9, 8.3));
      const wob = 0.18 * noise3(x * 0.35, z * 0.35, 2.2);
      pts.push([x - uz * (wl + wob), z + ux * (wl + wob), x + uz * (wr - wob), z - ux * (wr - wob)]);
    }
    for (let k = 0; k < n; k++) {
      const [lx0, lz0, rx0, rz0] = pts[k];
      const [lx1, lz1, rx1, rz1] = pts[k + 1];
      // 上から見て反時計回り（面が上を向く）
      pos.push(lx0, Y, lz0, lx1, Y, lz1, rx0, Y, rz0, rx0, Y, rz0, lx1, Y, lz1, rx1, Y, rz1);
    }
  };
  const cx = (c) => x0 + (c + 0.5) * cell;
  const cz = (r) => z0 + (r + 0.5) * cell;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      blobAt(cx(c), cz(r), 0.95 + R.range(0, 0.3));
      if (c < cols - 1 && !vw[r * (cols + 1) + c + 1]) strip(cx(c), cz(r), cx(c + 1), cz(r), 0.55);
      if (r < rows - 1 && !hw[(r + 1) * cols + c]) strip(cx(c), cz(r), cx(c), cz(r + 1), 0.55);
    }
  }
  // 入口と出口へも伸ばす
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, ctx.mat(C.path, null, 'path'));
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
}

/**
 * 迷路の入口の門柱（飾り。当たり判定なし）：石の台座・細い柱・柱頭・上に石の玉。
 * カメラは上から見下ろすので、上から見て形が分かるように（柱頭の四角と玉）。森はつたの葉を柱に絡める
 */
export function buildGatePosts(ctx, ex, ez, H, style) {
  const C = STYLE[style];
  const R = makeRng(31);
  const top = H + 1.1; // 壁より 1m ほど高い（上から見ても先のとがった石柱と分かるように）
  for (const sx of [-2, 2]) {
    const x = ex + sx;
    // 四角い先細りの石柱（オベリスク）と、先のとがった頭
    const shaft = new THREE.CylinderGeometry(0.3, 0.44, top, 4, 1);
    shaft.rotateY(Math.PI / 4);
    shaft.translate(0, top / 2, 0);
    const head = new THREE.ConeGeometry(0.34, 0.6, 4);
    head.rotateY(Math.PI / 4);
    head.translate(0, top + 0.3, 0);
    for (const g of [shaft, head]) {
      const m = new THREE.Mesh(g, ctx.mat(g === head ? C.postStone : C.post, null, 'gatePost'));
      m.position.set(x, 0, ez);
      m.castShadow = m.receiveShadow = true;
      ctx.group.add(m);
    }
    ctx.box(x, top - 0.55, ez, 0.72, 0.14, 0.72, C.postStone, { role: 'gatePost' });
    // つた（森）／苔むした小石（岩）：生け垣の上に出た所に小さな塊
    const n = style === 'hedge' ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const a = R.range(0, Math.PI * 2);
      const y = R.range(H - 0.2, top - 0.7);
      const g = style === 'hedge' ? clumpGeo(60 + i + sx, { detail: 1 }) : rockGeo(60 + i + sx, { detail: 0 });
      const m = new THREE.Mesh(g, ctx.mat(C.moss, null, style === 'hedge' ? 'leaf' : 'rock'));
      m.position.set(x + Math.cos(a) * 0.3, y, ez + Math.sin(a) * 0.3);
      m.scale.set(R.range(0.18, 0.26), R.range(0.22, 0.34), R.range(0.18, 0.26));
      m.castShadow = true;
      ctx.group.add(m);
    }
  }
}

/** 結界の板の模様（赤い六角の格子と文字のような印。下ほど明るい）。全部の結界で1枚を使い回す */
export function sealTexture() {
  const W = 128;
  const Hh = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = Hh;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, Hh, 0, 0);
  grad.addColorStop(0, 'rgba(255,90,90,0.95)');
  grad.addColorStop(0.45, 'rgba(255,40,60,0.55)');
  grad.addColorStop(1, 'rgba(255,40,60,0.18)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, Hh);
  g.strokeStyle = 'rgba(255,220,220,0.75)';
  g.lineWidth = 1.5;
  const s = 16;
  for (let row = 0; row * s * 0.86 < Hh + s; row++) {
    for (let col = -1; col * s * 1.5 < W + s; col++) {
      const cx = col * s * 1.5;
      const cy = row * s * 0.866 * 2 + (col % 2 ? s * 0.866 : 0);
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * s * 0.92;
        const py = cy + Math.sin(a) * s * 0.92;
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke();
    }
  }
  // 文字のような印（縦に3つ）
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 2.5;
  for (let k = 0; k < 3; k++) {
    const cy = 40 + k * 80;
    g.beginPath();
    g.arc(W / 2, cy, 18, 0, Math.PI * 2);
    g.moveTo(W / 2, cy - 26);
    g.lineTo(W / 2, cy + 26);
    g.moveTo(W / 2 - 14, cy - 8);
    g.lineTo(W / 2 + 14, cy + 8);
    g.stroke();
  }
  // 縁を明るく
  g.fillStyle = 'rgba(255,200,200,0.9)';
  g.fillRect(0, 0, 3, Hh);
  g.fillRect(W - 3, 0, 3, Hh);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
