// 城系（ステージ2〜12）の作り込み（W3 ワールド担当）：床・外壁の飾り・扉の枠・入口の岩盤の上の飾り・松明の形
// 当たり判定・扉の開け閉めは castle.js（ロジック）のまま。ここで作るのは見た目だけ（当たり判定は足さない）
//   床：屋内は 4m の市松（W2 の tileA・tileB）を 2m の面取りした石に割った石畳。屋外は同じ2色のまだらの地面（高さ 0.02 以下）
//   外壁（画質 high）：屋内は壁を奥へ下げて柱型・上の帯・アーチ・旗・胸壁。屋外は胸壁や笠石（エリアの飾り方は THEME）
//   扉の枠（画質 high）：扉の両脇の柱と上の横石・要石
import * as THREE from 'three';
import { makeRng, instances, qualityGroup, tint, merge } from './kit.js';
import { rockGeo, grassTuftGeo } from './shapes_nature.js';
import { archGeo, merlonGeo, bannerGeo } from './shapes_ruins.js';

/** 面取りした石の板（底 y=0・上 y=1、1x1）。上の面を少し小さくして縁を斜めに */
function slabGeo(inset = 0.035, shoulder = 0.55) {
  const a = 0.5;
  const b = 0.5 - inset;
  const v = [
    // 上の面
    [-b, 1, -b], [b, 1, -b], [b, 1, b], [-b, 1, b],
    // 肩（斜めの縁の下）
    [-a, shoulder, -a], [a, shoulder, -a], [a, shoulder, a], [-a, shoulder, a],
    // 底
    [-a, 0, -a], [a, 0, -a], [a, 0, a], [-a, 0, a],
  ];
  const quads = [
    [0, 3, 2, 1], // 上
    [4, 0, 1, 5], [5, 1, 2, 6], [6, 2, 3, 7], [7, 3, 0, 4], // 斜めの縁
    [8, 4, 5, 9], [9, 5, 6, 10], [10, 6, 7, 11], [11, 7, 4, 8], // 側面
  ];
  const pos = [];
  for (const [p, q, r, s] of quads) pos.push(...v[p], ...v[q], ...v[r], ...v[p], ...v[r], ...v[s]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** ふちがでこぼこの平たい円盤（地面のまだら。上向き・高さ 0） */
export function patchGeo(seed, n = 18) {
  const pos = [];
  const ring = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const r = 0.76 + 0.2 * Math.sin(a * 3 + seed) * Math.cos(a * 2 - seed * 0.7) + 0.1 * Math.sin(a * 7 + seed * 2) + 0.05 * Math.sin(a * 13 + seed * 3);
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let k = 0; k < n; k++) {
    const p = ring[k];
    const q = ring[(k + 1) % n];
    pos.push(0, 0, 0, q[0], 0, q[1], p[0], 0, p[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * 床。画質 low は前と同じ 4m の市松の板（軽さを変えない）。画質 high は次のとおり：
 * 屋内：4m の市松の1枚を 2m の石4枚に割る（色の並びは前と同じ市松）。石の上は y=0.02 まで。
 * 屋外：囲いの中に tileA・tileB の色のまだら（不規則な形）をちらす（下は W2 の地面の色）
 */
export function buildCastleFloor(ctx, b, C, outdoor, roles = ['tileA', 'tileB'], plainSize = 3.9) {
  const lo = qualityGroup(ctx, 'low');
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(77);
  const A = [];
  const B = [];
  const pA = [];
  const pB = [];
  const same = C.tileA === C.tileB && roles[0] === roles[1]; // 1色の床（魔窟）は前と同じく1回で描く
  for (let x = b.minX + 2, i = 0; x < b.maxX; x += 4, i++) {
    for (let z = b.minZ + 2, j = 0; z < b.maxZ; z += 4, j++) ((i + j) % 2 || same ? pA : pB).push({ x, y: 0.004, z });
  }
  const plain = new THREE.PlaneGeometry(plainSize, plainSize);
  plain.rotateX(-Math.PI / 2);
  instances(lo, plain, ctx.mat(C.tileA, null, roles[0]), pA, { receive: true });
  instances(lo, plain.clone(), ctx.mat(C.tileB, null, roles[1]), pB, { receive: true });
  if (!outdoor) {
    // 石の上は y=0.012 まで（絨毯は 0.016、ボスの魔法陣は 0.02。近い高さだと重なってちらつく）。壁ぎわは石がところどころ欠ける
    const solids = ctx.def.solids || [];
    const nearWall = (x, z) => x - b.minX < 2.2 || b.maxX - x < 2.2 || z - b.minZ < 2.2 || b.maxZ - z < 2.2
      || solids.some((s) => x > s.minX - 2.2 && x < s.maxX + 2.2 && z > s.minZ - 2.2 && z < s.maxZ + 2.2);
    for (let x = b.minX + 2, i = 0; x < b.maxX; x += 4, i++) {
      for (let z = b.minZ + 2, j = 0; z < b.maxZ; z += 4, j++) {
        const list = (i + j) % 2 ? A : B;
        for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const sx = x + ox + R.range(-0.03, 0.03);
          const sz = z + oz + R.range(-0.03, 0.03);
          const gone = R.chance(0.16);
          if (gone && nearWall(sx, sz)) continue;
          list.push({ x: sx, y: 0.003, z: sz, sx: R.range(1.86, 1.94), sy: R.range(0.006, 0.009), sz: R.range(1.86, 1.94), ry: R.range(-0.012, 0.012), c: tint(R, 0.07, 0.02) });
        }
      }
    }
    const slab = slabGeo();
    instances(hq, slab, ctx.mat(C.tileA, null, roles[0]), A, { receive: true });
    instances(hq, slab.clone(), ctx.mat(C.tileB, null, roles[1]), B, { receive: true });
    return;
  }
  // 屋外：9m ごとに1つ、大きくゆるいまだら（小さく硬い模様は迷彩のように見えるため）。下は前の市松の板と同じ2色を半分ずつ。
  // 2色は高さを変えて重なりのちらつきを防ぐ
  for (let x = b.minX - 4; x < b.maxX + 4; x += 9) {
    for (let z = b.minZ - 4; z < b.maxZ + 4; z += 9) {
      const useA = R.chance(0.5);
      (useA ? A : B).push({ x: x + R.range(0, 9), y: useA ? 0.003 : 0.006, z: z + R.range(0, 9), sx: R.range(3.5, 6.5), sz: R.range(3.5, 6.5), ry: R.range(0, 6) });
    }
  }
  instances(hq, patchGeo(1.3), ctx.mat(C.tileA, null, 'groundPatch'), A, { receive: true });
  instances(hq, patchGeo(4.1), ctx.mat(C.tileB, null, 'groundPatch'), B, { receive: true });
}

/** 外壁の飾り方（エリアごと。色は飾りの色） */
export const THEME = {
  keep: { inner: true, banner: 0x5c1630, emblem: 0xd4a72c, merlon: true, rubble: 0x4a4050 },
  abyss: { inner: true, banner: 0x3a0d18, emblem: 0xb71c1c, merlon: true, rubble: 0x3a2228 },
  sea: { inner: true, banner: 0x0d4f5c, emblem: 0x80deea, merlon: false, rubble: 0x2a4f5a },
  machine: { inner: true, banner: null, emblem: 0xffab00, merlon: false, rubble: 0x37474f }, // 旗の代わりに配管（realm_deco.js）
  hell: { inner: true, banner: 0x2a0a12, emblem: 0x76ff03, merlon: true, rubble: 0x2a1418 },
  dungeon: { inner: true, banner: 0x3e2a4a, emblem: 0xa08a5a, merlon: false, rubble: 0x3a3540 },
  wilds: { inner: false, merlon: true, broken: 0.3, tuft: 0x6f9a3a, rubble: 0x8a8a7c },
  dusk: { inner: false, merlon: true, broken: 0.65, tuft: 0x8a7a45, rubble: 0x6d5a48 },
  frost: { inner: false, merlon: true, broken: 0.2, tuft: 0x9fb4c8, rubble: 0x9aa8b8, snow: 0xf2f6fb },
  lava: { inner: false, merlon: false, broken: 0, tuft: null, rubble: 0x241816, top: 0x2a1c18 },
  space: { inner: false, merlon: false, broken: 0, tuft: null, rubble: 0x2a2050 },
  sky: { inner: false, merlon: true, broken: 0, tuft: 0xe0e6ea, rubble: 0xdde3e8 },
};

/**
 * 飾りを付ける壁の面の一覧。面ごとに { x0, z0, x1, z1, nx, nz, crown }（nx・nz は歩ける側への向き）。
 * 外壁（左右と奥）・入口通路などの岩盤の面・部屋の仕切り壁の面。面の前（0.6m 先）が歩ける所でなければ covered
 * crown：上に胸壁を並べてよい面（仕切り壁は除く）
 */
function faceRuns(b, solids, doors, solidCrown = true, allDoors = doors) {
  const walk = (x, z) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && !solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)
    && !allDoors.some((dv) => Math.abs(z - dv.z) < 0.6 && Math.abs(x) > dv.gap)
    && !allDoors.some((dv) => Math.abs(z - dv.z) < 0.8 && Math.abs(x) < dv.gap + 0.3);
  const runs = [];
  const add = (x0, z0, x1, z1, nx, nz, crown = true, arch = true) => runs.push({ x0, z0, x1, z1, nx, nz, crown, arch, covered: (x, z) => !walk(x + nx * 0.6, z + nz * 0.6) });
  add(b.maxX, b.maxZ, b.maxX, b.minZ, -1, 0);
  add(b.minX, b.maxZ, b.minX, b.minZ, 1, 0);
  add(b.minX, b.minZ, b.maxX, b.minZ, 0, 1);
  // 岩盤の面（屋外の岩盤は岩の高台に見せるので、上に胸壁は並べない）
  for (const s of solids) {
    add(s.minX, s.maxZ, s.minX, s.minZ, -1, 0, solidCrown, false);
    add(s.maxX, s.minZ, s.maxX, s.maxZ, 1, 0, solidCrown, false);
    add(s.minX, s.minZ, s.maxX, s.minZ, 0, -1, solidCrown, false);
  }
  // 仕切り壁（扉の枠の柱より外から）。城系の入口の仕切り（0 番）は岩盤の面が受け持つので、呼ぶ側が渡さない
  doors.forEach((dv) => {
    for (const sd of [-1, 1]) {
      add(sd * (dv.gap + 1), dv.z - 0.5, sd * b.maxX, dv.z - 0.5, 0, -1, false);
      add(sd * (dv.gap + 1), dv.z + 0.5, sd * b.maxX, dv.z + 0.5, 0, 1, false);
    }
  });
  return runs;
}

/**
 * 外壁の飾り（画質 high）。屋内（THEME.inner）：柱型・上の帯・柱型の間のアーチ・旗・柱の根元の瓦礫・胸壁。
 * 屋外：胸壁（ところどころ欠ける）・笠石・壁ぎわの草。どれも囲いの線より内側には 0.15m までしか出さない
 */
export function dressOuterWalls(ctx, b, H, C, themeKey, dividers = (ctx.def.doors || []).slice(1)) {
  const T = THEME[themeKey] || THEME.keep;
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(303);
  const solids = ctx.def.solids || [];
  const allDoors = ctx.def.doors || (ctx.def.divider ? [ctx.def.divider] : []);
  const lowWall = H - Math.min(4.6, H - 0.3) < 1; // 屋外の低い壁（dressDoors と同じ決め方）
  const runs = faceRuns(b, solids, dividers, !!T.inner, allDoors);
  const piers = [];
  const arches = [];
  const banners = [];
  const merlons = [];
  const rubble = [];
  const tufts = [];
  const bay = 8;
  for (const r of runs) {
    const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const ux = (r.x1 - r.x0) / L;
    const uz = (r.z1 - r.z0) / L;
    const ry = Math.atan2(ux, uz); // 壁の向き（ローカルの z が壁にそう）
    const n = Math.max(1, Math.round(L / bay));
    const step = L / n;
    for (let i = 0; i <= n; i++) {
      const x = r.x0 + ux * step * i;
      const z = r.z0 + uz * step * i;
      if (r.covered(x, z)) continue;
      if (T.inner) {
        // 柱型：壁の面から 0.13m だけ前へ（後ろは壁にうまる）
        piers.push({ x: x - r.nx * 0.12, y: 0, z: z - r.nz * 0.12, sx: 1.2, sy: H, sz: 0.5, ry: ry + Math.PI / 2 });
        rubble.push(...pile(R, x, z, r.nx, r.nz, 4));
      }
      if (i === n) continue;
      const mx = x + ux * step * 0.5;
      const mz = z + uz * step * 0.5;
      if (r.covered(mx, mz)) continue;
      if (T.inner) {
        // 柱型の間のアーチ（壁に浮き彫り）。幅は柱型の間いっぱい、高さはそのまま
        if (r.arch) arches.push({ x: mx - r.nx * 0.12, y: 0, z: mz - r.nz * 0.12, sx: (step - 1.2) / 7, ry: ry + Math.PI / 2 });
        if (i % 2 === 0 && T.banner) banners.push({ x: mx + r.nx * 0.1, y: H * 0.78, z: mz + r.nz * 0.1, s: Math.min(1.4, H / 6), ry: Math.atan2(r.nx, r.nz) }); // 布の表（+z）を部屋の側へ
      } else if (T.tuft) {
        // 壁ぎわ（株の根元は壁から 0.35m 以内）の草：1m に2株ほど、緑と枯れ色を半分ずつ
        const nt = Math.round(step * 2);
        for (let k = 0; k < nt; k++) {
          const t = (k + R.range(0.1, 0.9)) / nt;
          const tx = x + ux * step * t;
          const tz = z + uz * step * t;
          if (r.covered(tx, tz)) continue;
          const dry = R.chance(0.5);
          const c = (dry ? [1.45, 1.2, 0.7] : [0.9, 1.05, 0.85]).map((v) => v * R.range(0.88, 1.12));
          tufts.push({ x: tx + r.nx * R.range(0.05, 0.35), y: 0, z: tz + r.nz * R.range(0.05, 0.35), s: R.range(0.8, 1.3), ry: R.range(0, 6), c });
        }
      }
    }
    // 胸壁：2m ごと（屋外はところどころ欠ける）
    if (T.merlon && r.crown) {
      const m = Math.floor(L / 2);
      for (let i = 0; i < m; i++) {
        if (T.broken && R.chance(T.broken * 0.5)) continue;
        const t = (i + 0.5) / m;
        const x = r.x0 + (r.x1 - r.x0) * t - r.nx * 0.5;
        const z = r.z0 + (r.z1 - r.z0) * t - r.nz * 0.5;
        if (r.covered(x, z)) continue;
        // 低い壁（扉の上に 1m の余りが無い屋外の壁）は、カメラが壁を越える高さ（wallH + 0.5）より下に収める（0.42m まで）
        const full = lowWall ? 0.46 : 0.95;
        const hh = T.broken && R.chance(T.broken) ? full * R.range(0.4, 0.8) : full;
        merlons.push({ x, y: H, z, sx: 1.05, sy: hh, sz: 1.0, ry: ry + R.range(-0.02, 0.02) });
      }
    }
  }
  const stone = ctx.mat(C.wall, null, 'wall');
  if (piers.length) instances(hq, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.mat(C.pillar, null, 'pillar'), piers, { cast: true, receive: true });
  if (T.inner) {
    // 上の帯（柱型の頭をつなぐ）と根元の帯。岩盤に隠れる所は作らない
    const bands = [];
    for (const r of runs) {
      for (const [a, c] of openSpans(r)) {
        const L = c - a;
        const ux = (r.x1 - r.x0) / Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
        const uz = (r.z1 - r.z0) / Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
        const ry = Math.atan2(ux, uz);
        const cx = r.x0 + ux * (a + L / 2);
        const cz = r.z0 + uz * (a + L / 2);
        bands.push({ x: cx - r.nx * 0.1, y: H - 0.9, z: cz - r.nz * 0.1, sx: 0.4, sy: 0.45, sz: L, ry });
        bands.push({ x: cx - r.nx * 0.05, y: 0, z: cz - r.nz * 0.05, sx: 0.3, sy: 0.35, sz: L, ry });
      }
    }
    instances(hq, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.mat(C.trim, null, 'trim'), bands, { cast: false, receive: true });
    instances(hq, archGeo(5, { span: 6, h: H * 0.42, t: 0.3, th: 0.45, n: 11, pier: 0.5 }), stone, arches, { cast: false, receive: true });
    const { cloth, rod } = bannerGeo(9, { w: 1.5, h: 3.4 });
    instances(hq, cloth, ctx.mat(T.banner, null, 'banner'), banners, { cast: true }); // 片面（壁の側からは見えない）
    instances(hq, rod, ctx.mat(T.emblem, { metalness: 0.6, roughness: 0.4 }, 'metal'), banners, { cast: false });
    instances(hq, rockGeo(19, { detail: 1, jag: 0.35 }), ctx.mat(T.rubble, null, 'rock'), rubble, { cast: true });
  } else {
    if (tufts.length) instances(hq, grassTuftGeo(15, { n: 8, h: 0.6 }), ctx.mat(T.tuft, { side: THREE.DoubleSide }, 'grass'), tufts, { cast: false });
    // 屋外の岩盤（入口通路の両脇など）の上に岩をのせて、箱でなく岩の高台に見せる
    const tops = [];
    for (const s of solids) {
      const area = (s.maxX - s.minX) * (s.maxZ - s.minZ);
      const n = Math.min(160, Math.round(area / 7));
      for (let i = 0; i < n; i++) {
        const edge = R.chance(0.6);
        const sc = edge ? R.range(0.5, 1.25) : R.range(0.8, 2.0);
        const m = sc * 1.15 + 0.2; // 岩の半径ぶん内側へ（縁から張り出して浮いて見えないように）
        if (s.maxX - s.minX < m * 2 + 0.2 || s.maxZ - s.minZ < m * 2 + 0.2) continue;
        let x = R.range(s.minX + m, s.maxX - m);
        let z = R.range(s.minZ + m, s.maxZ - m);
        if (edge) {
          // 縁ぞい（歩ける側から見える所）に多めに
          const k = R.int(0, 3);
          if (k === 0) x = s.minX + m + R.range(0, 0.8);
          else if (k === 1) x = s.maxX - m - R.range(0, 0.8);
          else if (k === 2) z = s.minZ + m + R.range(0, 0.8);
          else z = s.maxZ - m - R.range(0, 0.8);
        }
        tops.push({ x, y: H - 0.15, z, s: sc, sy: R.range(0.5, 1.1), ry: R.range(0, 6), c: tint(R, 0.1, 0.03) });
      }
    }
    if (tops.length) instances(hq, rockGeo(27, { detail: 1, jag: 0.36 }), ctx.mat(T.top ?? C.rock, null, 'rock'), tops, { cast: true, receive: true });
  }
  if (merlons.length) instances(hq, merlonGeo(3), stone, merlons, { cast: true, receive: true });
}

/** 辺のうち、岩盤に隠れていない区間（辺の始まりからの距離 [a, c] の配列） */
function openSpans(r) {
  const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  const ux = (r.x1 - r.x0) / L;
  const uz = (r.z1 - r.z0) / L;
  const spans = [];
  let start = -1;
  for (let d = 0; d <= L + 1e-6; d += 1) {
    const open = !r.covered(r.x0 + ux * d, r.z0 + uz * d);
    if (open && start < 0) start = d;
    if ((!open || d + 1 > L + 1e-6) && start >= 0) {
      const end = open ? L : d - 1;
      if (end - start > 1) spans.push([start, end]);
      start = -1;
    }
  }
  return spans;
}

/** 瓦礫の山（壁ぎわ。高さは 0.5 まで） */
function pile(R, x, z, nx, nz, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const o = R.range(0.12, 0.32); // 壁からの距離（石の大きさと合わせて 0.7m まで）
    const t = R.range(-0.5, 0.5); // 壁にそったずれ
    out.push({ x: x + nx * o - nz * t, y: 0.05, z: z + nz * o + nx * t, s: R.range(0.12, 0.28), sy: R.range(0.6, 1.1), ry: R.range(0, 6), c: tint(R, 0.12, 0.03) });
  }
  return out;
}

/** 炎の形（しずく形：下が丸く上がとがる）。原点は炎の根元。エリアごとに1つ作って使い回す */
export function flameGeo() {
  const ball = new THREE.IcosahedronGeometry(0.17, 1);
  ball.translate(0, 0.15, 0);
  const tip = new THREE.ConeGeometry(0.16, 0.5, 7, 1, true);
  tip.translate(0, 0.43, 0);
  return merge([ball, tip]);
}

/**
 * 松明の台（見た目だけ。当たり判定なし）：根元の台・細い柱・上の皿を1つの形にまとめ、全部の松明を1回で描く。
 * 炎は呼ぶ側が y=2.28 に置く。光の位置（lighting/torch.js の add）と並ぶ順番は呼ぶ側のまま変えない
 */
export function torchStands(ctx, torches, color) {
  if (!torches.length) return;
  const base = new THREE.BoxGeometry(0.5, 0.12, 0.5).translate(0, 0.06, 0);
  const post = new THREE.BoxGeometry(0.16, 1.95, 0.16).translate(0, 0.12 + 0.975, 0);
  const cup = new THREE.CylinderGeometry(0.27, 0.11, 0.24, 8).translate(0, 2.18, 0);
  instances(ctx.group, merge([base, post, cup]), ctx.mat(color, null, 'torchPost'), torches.map(([x, z]) => ({ x, y: 0, z })), { cast: true, receive: true });
}

/**
 * 扉の枠（画質 high）：開口部の両脇の柱と、上の横石・要石。扉そのもの（動く板）と当たり判定は castle.js のまま。
 * 柱は仕切り壁の両面へ 0.1m ずつ出る（開口部の内側には出さない）
 */
export function dressDoors(ctx, doors, H, C) {
  const hq = qualityGroup(ctx, 'high');
  const DH = Math.min(4.6, H - 0.3);
  const low = H - DH < 1; // 屋外の低い壁：上の横石はカメラとボスの間に入るので付けない（柱だけ）
  const jambs = [];
  const lintels = [];
  const keys = [];
  for (const dv of doors) {
    // 柱の内側の面は開口部へ 6cm 出す（仕切り壁の面と重ねるとちらつくため）
    for (const sx of [-1, 1]) {
      // 柱の内側の面は開口部の外（gap + 0.01）。仕切り壁の面から出るのは 0.1m まで（カメラが壁の前で止まる所をふさがない）
      // 低い壁では壁の上 0.25m まで（カメラが壁を越える高さ wallH + 0.5 より下）。笠石は付けない
      jambs.push({ x: sx * (dv.gap + 0.41), y: 0, z: dv.z, sx: 0.8, sy: low ? H + 0.25 : DH + 0.35, sz: 1.2 });
    }
    if (!low) {
      lintels.push({ x: 0, y: DH + 0.05, z: dv.z, sx: dv.gap * 2 + 2.0, sy: 0.55, sz: 1.5 });
      keys.push({ x: 0, y: DH + 0.14, z: dv.z, sx: 0.7, sy: 0.85, sz: 1.62 }); // 横石と底の面を重ねない（ちらつくため）
    }
  }
  const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  instances(hq, box(), ctx.mat(C.pillar, null, 'pillar'), jambs, { cast: true, receive: true });
  if (lintels.length) instances(hq, box(), ctx.mat(C.trim, null, 'trim'), lintels, { cast: true, receive: true });
  if (keys.length) instances(hq, box(), ctx.mat(C.trim, null, 'trim'), keys, { cast: true, receive: true });
}
