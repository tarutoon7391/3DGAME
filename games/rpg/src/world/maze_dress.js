// 迷路（1-1 迷いの森・1-2 岩の迷宮）の見た目の作り込み（W3 ワールド担当）
// 当たり判定・迷路の形・結界の位置は maze.js（ロジック）のまま。ここは「見た目だけ」を作る：
//   壁：生け垣（hedge）／岩壁（rock）のでこぼこの形。壁の箱（walls）の上に、位置で決まるノイズで面を盛り上げる
//   通路：全部の通路に土の道（正解の道だけを目立たせることはしない）。床の飾りは高さ 0.02 以下
//   壁ぎわ：草・シダ・小石（画質 high のとき）。生け垣の上の葉の塊・岩壁の上の石（画質 high のとき）
//   入口の門柱・結界の模様
import * as THREE from 'three';
import { makeRng, fbm3, noise3, displace, merge, instances, qualityGroup, tint } from './kit.js';
import { clumpGeo, rockGeo, grassTuftGeo, fernGeo } from './shapes_nature.js';
import { isHigh } from '../quality.js';

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** 生け垣の上の高さのゆるい波（±0.32m）。壁の形・上の葉・門柱で同じ値を使う（見た目だけ。カメラの当たりは wallH のまま） */
export const hedgeLift = (x, z) => 0.32 * noise3(x * 0.11, 5.5, z * 0.11);
const sstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 迷路の飾りの色（壁・笠石の色は W2 の area_surface.js。ここは飾りの色） */
const STYLE = {
  hedge: { path: 0x7b7258, pathEdge: 0x6e8448, tuft: 0x3f7f32, fern: 0x2f6b2a, pebble: 0x8d8778, post: 0x8b8e84, postStone: 0xa6a99d, moss: 0x3c6a2c },
  rock: { path: 0x9b7f5e, pathEdge: 0xa48e6c, tuft: 0xa99a5b, fern: 0x7d8a4a, pebble: 0x8a6d55, post: 0x9a8670, postStone: 0xb09c84, moss: 0x7d7f50 },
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
      // 高さの波：本体は高さに比例して（根元は 0）、上の層はそのまま持ち上げる
      v.y += hedgeLift(v.x, v.z) * (lift > 0 ? 1 : clamp01(y / H));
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
    // 底の面（地面にうまって見えない。BoxGeometry の4番目の面）は描かない
    const bottom = g.groups[3];
    const idx = Array.from(g.index.array);
    idx.splice(bottom.start, bottom.count);
    g.setIndex(idx);
    g.clearGroups();
    parts.push(g);
  }
  // 頂点を共有したまま（添字つき）でまとめる。形は位置で決まるノイズで動かしたので、面のつなぎ目も割れない
  return merge(parts, { indexed: true });
}

/**
 * 迷路の壁と笠石（見た目だけ。当たり判定は maze.js の addWall のまま）。
 * 壁の箱は縦横 0.6m ごとに割って、生け垣／岩壁のでこぼこを付ける（画質 high は 0.6m ごと、low は 1.5m ごとに割る）
 */
export function buildMazeWalls(ctx, walls, H, style) {
  // 画質 low は面を粗く割る（三角形を 1/4 ほどに）。画質はエリアを読み込んだ時の値で決める
  const wallGeo = skinGeometry(walls, H, style, { step: isHigh() ? 0.6 : 1.5 });
  const wall = new THREE.Mesh(wallGeo, ctx.mat(ctx.def.wall, null, 'wall'));
  wall.castShadow = wall.receiveShadow = true;
  // 笠石：生け垣なら上の明るい葉の層、岩壁なら上に載った平たい石の層
  const capH = style === 'hedge' ? 0.42 : 0.3;
  const capGeo = skinGeometry(walls, capH, style, { lift: H - (style === 'hedge' ? 0.12 : 0.02), extra: style === 'hedge' ? 0.22 : 0.3, step: isHigh() ? 0.7 : 1.8 });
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
  // 上の葉の塊（生け垣）／石（岩壁）。生け垣は房（2〜5個）にまとめ、大きさ 0.5〜1.6 倍・4つの色みでばらつかせる
  // （同じ大きさ・同じ色が等間隔に並ぶと、葉ではなく粘土のこぶに見えるため）
  const LEAF = [[0.66, 0.8, 0.78], [0.92, 0.97, 0.9], [1.14, 1.12, 0.72], [1.04, 1.1, 0.95]]; // 青みの濃い緑・中くらい・黄緑・明るい緑
  const tops = [];
  const flowers = [];
  const rosettes = [];
  for (const w of walls) {
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const alongX = sx >= sz;
    const L = alongX ? sx : sz;
    const at = (t, off) => ({ x: alongX ? w.minX + sx * t : (w.minX + w.maxX) / 2 + off, z: alongX ? (w.minZ + w.maxZ) / 2 + off : w.minZ + sz * t });
    if (style !== 'hedge') {
      const n = Math.max(1, Math.round(L / 1.6));
      for (let i = 0; i < n; i++) {
        const p = at((i + R.range(0.15, 0.85)) / n, R.range(-0.3, 0.3));
        tops.push({ x: p.x, y: H + 0.2, z: p.z, s: R.range(0.18, 0.4), sy: R.range(0.5, 0.9), ry: R.range(0, 6), c: tint(R, 0.14, 0.05) });
      }
      continue;
    }
    const nc = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i < nc; i++) {
      const tc = (i + R.range(0.2, 0.8)) / nc;
      const col = R.pick(LEAF);
      const m = R.int(2, 5);
      for (let k = 0; k < m; k++) {
        const p = at(Math.min(1, Math.max(0, tc + R.range(-0.5, 0.5) / L)), R.range(-0.25, 0.25));
        const s = 0.42 * R.range(0.5, 1.6);
        const c = col.map((v) => v * R.range(0.93, 1.07));
        tops.push({ x: p.x, y: H + hedgeLift(p.x, p.z) + R.range(0.05, 0.22), z: p.z, s, sy: R.range(0.65, 0.95), ry: R.range(0, 6), c });
      }
      if (R.chance(0.35)) {
        // 小さな花（白・黄・桃）の房
        const p = at(tc, R.range(-0.4, 0.4));
        const fc = R.pick([[1, 1, 1], [1, 0.9, 0.35], [1, 0.65, 0.8]]);
        for (let k = 0; k < 5; k++) flowers.push({ x: p.x + R.range(-0.35, 0.35), y: H + hedgeLift(p.x, p.z) + R.range(0.25, 0.4), z: p.z + R.range(-0.35, 0.35), s: R.range(0.06, 0.1), c: fc });
      }
      if (R.chance(0.2)) {
        // 上から飛び出すシダの葉（まっすぐな上の縁を崩す）
        const p = at(tc, R.sign() * R.range(0.1, 0.25)); // 通路の上へ 0.4m 以上張り出さないように、壁の上の中ほどに
        rosettes.push({ x: p.x, y: H + hedgeLift(p.x, p.z) + 0.05, z: p.z, s: R.range(0.6, 0.8), ry: R.range(0, 6), c: tint(R, 0.12, 0.05) });
      }
    }
  }
  if (style === 'hedge') {
    instances(hq, clumpGeo(5, { detail: 1, jag: 0.32 }), ctx.mat(ctx.def.wallTop, null, 'wallTop'), tops, { cast: false });
    instances(hq, new THREE.IcosahedronGeometry(1, 0), ctx.mat(0xffffff, null, 'flower'), flowers, { cast: false });
    instances(hq, fernGeo(13, { n: 7, len: 0.65 }), ctx.mat(C.fern, { side: THREE.DoubleSide }, 'leaf'), rosettes, { cast: false });
  } else instances(hq, rockGeo(11, { detail: 0, jag: 0.35 }), ctx.mat(ctx.def.wallTop, null, 'rock'), tops, { cast: true });

  // 壁ぎわ：草の株（たくさん）・シダ（生け垣）／小石（岩壁）
  const tufts = [];
  const ferns = [];
  const pebbles = [];
  alongWalls(walls, 1.15, R, (x, z, nx, nz, i) => {
    const o = 0.04 + R.range(0, 0.22);
    tufts.push({ x: x + nx * o + nz * R.range(-0.3, 0.3), y: 0, z: z + nz * o + nx * R.range(-0.3, 0.3), s: R.range(0.6, 1.1), ry: R.range(0, 6), c: tint(R, 0.16, 0.06) });
    if (i % 5 === 1 && R.chance(0.75)) {
      if (style === 'hedge') ferns.push({ x: x + nx * 0.08, y: 0, z: z + nz * 0.08, s: R.range(0.55, 0.75), ry: R.range(0, 6), c: tint(R, 0.12, 0.05) });
      else pebbles.push({ x: x + nx * 0.25, y: 0.05, z: z + nz * 0.25, s: R.range(0.15, 0.32), sy: R.range(0.6, 1), ry: R.range(0, 6), c: tint(R, 0.12, 0.03) });
    }
  });
  const side = { side: THREE.DoubleSide };
  instances(hq, grassTuftGeo(3, { n: 7, h: style === 'hedge' ? 0.5 : 0.38 }), ctx.mat(C.tuft, side, 'grass'), tufts, { cast: false });
  if (ferns.length) instances(hq, fernGeo(7, { n: 7, len: 0.9 }), ctx.mat(C.fern, side, 'leaf'), ferns, { cast: false });
  if (pebbles.length) instances(hq, rockGeo(23, { detail: 0, jag: 0.3 }), ctx.mat(C.pebble, null, 'rock'), pebbles, { cast: true });
}

/**
 * 通路の土の道（画質 high）：すべてのマスの中心と、壁の無い境目を結ぶ（正解の道だけを目立たせない）。
 * 高さ 0.006（床の飾りは 0.02 以下）。1枚にまとめて描く
 */
export function buildMazePaths(ctx, m, { x0, z0, cell }, style) {
  const C = STYLE[style];
  const hq = qualityGroup(ctx, 'high');
  // 芯（土の色・通路の幅の 4 割ほど）と、そのまわりの少し広い縁（草と土の間の色）の2枚。縁で境目をやわらげる
  for (const [k, w, Y, color] of [[0, 1.0, 0.006, C.path], [1, 1.4, 0.004, C.pathEdge]]) {
    const mesh = new THREE.Mesh(pathGeometry(m, { x0, z0, cell }, (ctx.def.seed || 1) + 5 + k, w, Y), ctx.mat(color, null, 'path'));
    mesh.receiveShadow = true;
    hq.add(mesh); // 床に重ねて描く分の重さがあるので画質 high だけ
  }
}

/** 土の道の形（w は帯の半分の幅、Y は高さ） */
function pathGeometry(m, { x0, z0, cell }, seed, w, Y) {
  const R = makeRng(seed);
  const { cols, rows, hw, vw } = m;
  const pos = [];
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
      blobAt(cx(c), cz(r), w * (1.5 + R.range(0, 0.4)));
      if (c < cols - 1 && !vw[r * (cols + 1) + c + 1]) strip(cx(c), cz(r), cx(c + 1), cz(r), w);
      if (r < rows - 1 && !hw[(r + 1) * cols + c]) strip(cx(c), cz(r), cx(c), cz(r + 1), w);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 迷路の入口の門柱（飾り。当たり判定なし）：石の台座・細い柱・柱頭・上に石の玉。
 * カメラは上から見下ろすので、上から見て形が分かるように（柱頭の四角と玉）。森はつたの葉を柱に絡める
 */
export function buildGatePosts(ctx, ex, ez, H, style) {
  // 灰色の石の門柱（生け垣・岩壁から 1m ほど上に出る）：少し先細りの四角い柱・柱頭・首・石の玉、柱頭から垂れる苔。
  // 緑の生け垣の中で色の違う目印にする（上から見下ろしても形が分かるように、柱頭と玉ではっきり区切る）
  const C = STYLE[style];
  const R = makeRng(31);
  const top = H + 0.75 + (style === 'hedge' ? hedgeLift(ex, ez) : 0);
  const shaft = new THREE.CylinderGeometry(0.33, 0.42, top, 4, 1).rotateY(Math.PI / 4).translate(0, top / 2, 0);
  const cap = new THREE.BoxGeometry(0.95, 0.18, 0.95).translate(0, top + 0.09, 0);
  const neck = new THREE.BoxGeometry(0.5, 0.12, 0.5).translate(0, top + 0.24, 0);
  const ball = new THREE.IcosahedronGeometry(0.27, 1).translate(0, top + 0.55, 0);
  const pier = merge([shaft, cap, neck, ball]);
  const moss = [];
  for (const sx of [-2, 2]) {
    const m = new THREE.Mesh(pier, ctx.mat(C.post, null, 'gatePost'));
    m.position.set(ex + sx, 0, ez);
    m.castShadow = m.receiveShadow = true;
    ctx.group.add(m);
    for (let i = 0; i < 4; i++) {
      const a = R.range(0, Math.PI * 2);
      moss.push({ x: ex + sx + Math.cos(a) * 0.42, y: top + R.range(-0.25, 0.1), z: ez + Math.sin(a) * 0.42, s: R.range(0.14, 0.22), sy: R.range(1.1, 1.6), ry: R.range(0, 6), c: tint(R, 0.1, 0.04) });
    }
  }
  instances(ctx.group, clumpGeo(77, { detail: 1, jag: 0.3 }), ctx.mat(C.moss, null, style === 'hedge' ? 'leaf' : 'rock'), moss, { cast: true });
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
