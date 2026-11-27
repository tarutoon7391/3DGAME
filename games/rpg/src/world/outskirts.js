// 囲いの外の景色（W3 ワールド担当）：迷路や囲いのまわりの帯に、木・茂み・岩・遠くの岩山を散らす（当たり判定なし）
// 画質 high のときだけ見せる（low は maze.js / castle.js の前からの軽い木と岩）。帯ごとに分けて置き、カメラの後ろは描かない
import * as THREE from 'three';
import { makeRng, bandedInstances, qualityGroup, tint } from './kit.js';
import { broadleafTree, coniferTree, acaciaTree, deadTree, palmTree, fernGeo, bushGeo, rockGeo, spireGeo, mesaGeo, grassTuftGeo } from './shapes_nature.js';

/** 長方形 rect { minX, maxX, minZ, maxZ } の外側、距離 d0〜d1 の帯に、だいたい gap 間隔で点を散らす */
export function rectBand(rng, rect, d0, d1, gap) {
  const pts = [];
  for (let x = rect.minX - d1; x < rect.maxX + d1; x += gap) {
    for (let z = rect.minZ - d1; z < rect.maxZ + d1; z += gap) {
      const px = x + rng.r() * gap;
      const pz = z + rng.r() * gap;
      const dx = Math.max(rect.minX - px, 0, px - rect.maxX);
      const dz = Math.max(rect.minZ - pz, 0, pz - rect.maxZ);
      const dist = Math.hypot(dx, dz);
      if (dist >= d0 && dist <= d1) pts.push({ x: px, z: pz, dist });
    }
  }
  return pts;
}

/** 木の種類：形を作る関数（i は形の通し番号）と、両面で描く葉か */
const SPECIES = {
  broadleaf: { make: (i) => broadleafTree(101 + i * 7, { h: 3.0 + (i % 3) * 0.5, crown: 1 + (i % 2) * 0.15 }) },
  giant: { make: (i) => broadleafTree(131 + i * 5, { h: 5.5 + i * 0.6, crown: 1.5, detail: 0 }) }, // 遠くの大木は葉の塊を粗く
  conifer: { make: (i) => coniferTree(201 + i * 3, { h: 4.4 + i * 0.5 }) },
  snowpine: { make: (i) => coniferTree(251 + i * 3, { h: 4.6 + i * 0.5, snow: true }) },
  acacia: { make: (i) => acaciaTree(301 + i * 11, { h: 2.8 + i * 0.3, w: 1 + i * 0.12 }) },
  dead: { make: (i) => deadTree(401 + i * 13, { h: 3.4 + i * 0.5 }) },
  palm: { make: (i) => palmTree(501 + i * 17, { h: 5.5 + i * 0.7 }), doubleLeaf: true },
};

/**
 * 木を並べる。items は { x, z, s, ry } の配列。形は variants 通り作って順番に割り振る。
 * colors：{ trunk, leaf, snow }（飾りの色）。葉は1本ずつ少し色をずらす
 */
export function plantTrees(ctx, parent, kind, items, colors, { variants = 2, cast = true, band = 160, seed = 1 } = {}) {
  const sp = SPECIES[kind];
  const R = makeRng(seed);
  for (let v = 0; v < variants; v++) {
    const list = items.filter((_, i) => i % variants === v).map((it) => ({ ...it, c: tint(R, 0.13, 0.05) }));
    if (!list.length) continue;
    const g = sp.make(v);
    bandedInstances(parent, g.trunk, ctx.mat(colors.trunk, null, 'trunk'), list.map((it) => ({ ...it, c: undefined })), { cast, band });
    if (g.leaf) bandedInstances(parent, g.leaf, ctx.mat(colors.leaf, sp.doubleLeaf ? { side: THREE.DoubleSide } : null, 'leaf'), list, { cast, band });
    if (g.snow) bandedInstances(parent, g.snow, ctx.mat(colors.snow ?? 0xf4f8ff, null, 'snow'), list.map((it) => ({ ...it, c: undefined })), { cast: false, band });
  }
}

/** 岩をいくつかの形で並べる（items は { x, y, z, s, sx, sy, sz, ry }） */
export function placeRocks(ctx, parent, items, color, { variants = 2, detail = 1, cast = false, role = 'rock', seed = 7, jag = 0.32, band = 160 } = {}) {
  const R = makeRng(seed);
  for (let v = 0; v < variants; v++) {
    const list = items.filter((_, i) => i % variants === v).map((it) => ({ ...it, c: it.c || tint(R, 0.1, 0.03) }));
    if (list.length) bandedInstances(parent, rockGeo(seed * 10 + v, { detail, jag }), ctx.mat(color, null, role), list, { cast, band });
  }
}

/** 迷路のまわり（1-1 森・1-2 岩）。x0・z0 は迷路の北西の角、w・d は幅と奥行き */
export function buildMazeOutskirts(ctx, x0, z0, w, d) {
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng((ctx.def.seed || 1) + 99);
  const rect = { minX: x0, maxX: x0 + w, minZ: z0 - 1.5, maxZ: z0 + d };
  if (ctx.def.mazeStyle === 'rock') {
    // 岩の迷宮：大小の岩・岩の柱・遠くの台地・乾いた草と枯れ木
    const rocks = rectBand(R, rect, 2.5, 20, 4.6).map((p) => ({ x: p.x, y: 0.1, z: p.z, s: R.range(0.8, 2.4) * (1 + p.dist * 0.03), sy: R.range(0.6, 1.4), ry: R.range(0, 6) }));
    placeRocks(ctx, hq, rocks, 0xa07f5f, { seed: 12 });
    const spires = rectBand(R, rect, 12, 36, 14).map((p) => ({ x: p.x, z: p.z, s: R.range(0.7, 1.3), ry: R.range(0, 6) }));
    for (let v = 0; v < 3; v++) {
      bandedInstances(hq, spireGeo(40 + v, { h: 9 + v * 3, r: 1.8 }), ctx.mat(0xb08560, null, 'rock'), spires.filter((_, i) => i % 3 === v), { cast: true, band: 200 });
    }
    const mesas = rectBand(R, rect, 45, 70, 26).map((p) => ({ x: p.x, z: p.z, s: R.range(0.7, 1.2), sy: R.range(0.6, 1.2), ry: R.range(0, 6) }));
    bandedInstances(hq, mesaGeo(3, { r: 14, h: 16 }), ctx.mat(0xb58e66, null, 'rock'), mesas, { cast: false, band: 200 });
    const tufts = rectBand(R, rect, 0.5, 9, 2.6).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.5), ry: R.range(0, 6), c: tint(R, 0.15, 0.06) }));
    bandedInstances(hq, grassTuftGeo(9, { n: 9, h: 0.6 }), ctx.mat(0xb7a463, { side: THREE.DoubleSide }, 'grass'), tufts, { cast: false });
    plantTrees(ctx, hq, 'dead', rectBand(R, rect, 4, 20, 10).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.2), ry: R.range(0, 6) })), { trunk: 0x6b5a48 }, { seed: 5, cast: false });
    plantTrees(ctx, hq, 'acacia', rectBand(R, rect, 8, 26, 13).map((p) => ({ x: p.x, z: p.z, s: R.range(0.9, 1.3), ry: R.range(0, 6) })), { trunk: 0x6d5038, leaf: 0x7a8f3a }, { seed: 6, cast: false });
    return;
  }
  // 迷いの森：手前は茂みとシダ、その奥に広葉樹とヤシ、いちばん奥に大木（森の壁）。
  // 迷路は上から見下ろすので、外の景色は画面の端にしか入らない。数と影は控えめに（画質 high の重さを抑える）
  const bushes = rectBand(R, rect, 0.8, 6, 3.2).map((p) => ({ x: p.x, z: p.z, s: R.range(0.9, 1.6), ry: R.range(0, 6), c: tint(R, 0.15, 0.06) }));
  bandedInstances(hq, bushGeo(17, { detail: 0 }), ctx.mat(0x2f6a2a, null, 'leaf'), bushes, { cast: false });
  const ferns = rectBand(R, rect, 0.5, 6, 2.6).map((p) => ({ x: p.x, z: p.z, s: R.range(0.9, 1.5), ry: R.range(0, 6), c: tint(R, 0.14, 0.06) }));
  bandedInstances(hq, fernGeo(23, { n: 7, len: 1.3 }), ctx.mat(0x2f6b2a, { side: THREE.DoubleSide }, 'leaf'), ferns, { cast: false });
  const trees = rectBand(R, rect, 3, 16, 5).map((p) => ({ x: p.x, z: p.z, dist: p.dist, s: R.range(0.9, 1.35), ry: R.range(0, 6) }));
  plantTrees(ctx, hq, 'broadleaf', trees.filter((_, i) => i % 5 !== 0 && p8(trees[i])), { trunk: 0x5a4030, leaf: 0x2f6e2a }, { seed: 3 });
  plantTrees(ctx, hq, 'broadleaf', trees.filter((_, i) => i % 5 !== 0 && !p8(trees[i])), { trunk: 0x5a4030, leaf: 0x2f6e2a }, { seed: 3, cast: false });
  // ヤシは迷路から 10m 以上離す（カメラの近くだと、細長い葉が画面を横切る線に見えるため）
  plantTrees(ctx, hq, 'palm', trees.filter((t, i) => i % 5 === 0 && t.dist >= 10), { trunk: 0x6e5a40, leaf: 0x4a8a34 }, { variants: 2, seed: 4, cast: false });
  const giants = rectBand(R, rect, 16, 34, 11).map((p) => ({ x: p.x, z: p.z, s: R.range(1.2, 1.8), ry: R.range(0, 6) }));
  plantTrees(ctx, hq, 'giant', giants, { trunk: 0x4e3a2c, leaf: 0x285f25 }, { variants: 2, seed: 8, cast: false });

  /** 迷路の縁から 8m 以内（影を落とす木） */
  function p8(t) {
    const dx = Math.max(rect.minX - t.x, 0, t.x - rect.maxX);
    const dz = Math.max(rect.minZ - t.z, 0, t.z - rect.maxZ);
    return Math.hypot(dx, dz) < 8;
  }
}
