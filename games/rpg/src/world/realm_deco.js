// 評価の場面に入らないエリアの目印になる飾り（W3 ワールド担当。画質 high）
//   蒼海の神殿：壁ぎわの海藻とさんご、囲いの外の岩の柱
//   星海の果て：浮かぶ小惑星・惑星の輪・小さな月
//   天空の城：足もとの雲の海・木の生えた浮き島
//   機械要塞：壁の配管と、囲いの外の煙突の塔
//   冥界：壁ぎわの骨の山、壁の上と外の尖った岩
// 囲いの中の床には置かない（壁ぎわの物は壁から 0.7m 以内）。当たり判定なし。光る物は作らない（glows も増やさない）
import * as THREE from 'three';
import { makeRng, bandedInstances, instances, qualityGroup, tint } from './kit.js';
import { rectBand, plantTrees } from './outskirts.js';
import { rockGeo, spireGeo, clumpGeo } from './shapes_nature.js';
import { crystalClusterGeo, bonePileGeo, towerGeo } from './shapes_ruins.js';

/** 囲いの内側の壁ぎわに、間隔 gap で点を並べる（岩盤の中は除く）。nx は壁から部屋への向き */
function wallFoot(b, solids, gap, R) {
  const pts = [];
  const free = (x, z) => !solids.some((s) => x > s.minX - 0.3 && x < s.maxX + 0.3 && z > s.minZ - 0.3 && z < s.maxZ + 0.3);
  for (let z = b.maxZ - 1; z > b.minZ + 1; z -= gap * R.range(0.7, 1.3)) {
    for (const sd of [-1, 1]) {
      const x = sd * (b.maxX - R.range(0.1, 0.25));
      if (free(x, z)) pts.push({ x, z, nx: -sd, nz: 0 });
    }
  }
  for (let x = b.minX + 1; x < b.maxX - 1; x += gap * R.range(0.7, 1.3)) {
    const z = b.minZ + R.range(0.1, 0.25);
    if (free(x, z)) pts.push({ x, z, nx: 0, nz: 1 });
  }
  // 岩盤の部屋側の面ぞいにも
  for (const s of solids) {
    const xs = s.minX > 0 ? s.minX - R.range(0.1, 0.25) : s.maxX + R.range(0.1, 0.25);
    for (let z = s.minZ + 1; z < s.maxZ - 1; z += gap * R.range(0.7, 1.3)) {
      if (xs > b.minX && xs < b.maxX && free(xs, z)) pts.push({ x: xs, z, nx: s.minX > 0 ? -1 : 1, nz: 0 });
    }
  }
  return pts;
}

/** 海藻：細長く揺らいだ帯を数本（両面で描く）。h は高さ */
function kelpGeo(seed, { n = 4, h = 4 } = {}) {
  const R = makeRng(seed);
  const pos = [];
  for (let k = 0; k < n; k++) {
    const a = R.range(0, Math.PI * 2);
    const bx = Math.cos(a) * 0.25;
    const bz = Math.sin(a) * 0.25;
    const hh = h * R.range(0.6, 1);
    const seg = 8;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg;
      const t1 = (i + 1) / seg;
      const w0 = 0.16 * (1 - t0 * 0.7);
      const w1 = 0.16 * (1 - t1 * 0.7);
      const o0 = Math.sin(t0 * 5 + k) * 0.3 * t0;
      const o1 = Math.sin(t1 * 5 + k) * 0.3 * t1;
      const y0 = hh * t0;
      const y1 = hh * t1;
      pos.push(bx + o0 - w0, y0, bz, bx + o0 + w0, y0, bz, bx + o1 + w1, y1, bz);
      pos.push(bx + o0 - w0, y0, bz, bx + o1 + w1, y1, bz, bx + o1 - w1, y1, bz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function sea(ctx, hq, b, R) {
  const foot = wallFoot(b, ctx.def.solids || [], 2.2, R);
  bandedInstances(hq, kelpGeo(5, { h: 4.5 }), ctx.mat(0x2e7d5b, { side: THREE.DoubleSide }, 'leaf'), foot.filter((_, i) => i % 2 === 0).map((p) => ({ x: p.x, y: 0, z: p.z, s: R.range(0.8, 1.3), ry: R.range(0, 6), c: tint(R, 0.15, 0.06) })), { cast: false, band: 160 });
  const coralColors = [[1, 0.55, 0.5], [1, 0.75, 0.45], [0.75, 0.55, 1], [0.5, 0.95, 0.9]];
  bandedInstances(hq, crystalClusterGeo(9, { n: 7, h: 1.2 }), ctx.mat(0xffffff, { roughness: 0.7 }, 'coral'), foot.filter((_, i) => i % 2 === 1).map((p) => ({ x: p.x, y: 0, z: p.z, s: R.range(0.6, 1.1), ry: R.range(0, 6), c: R.pick(coralColors) })), { cast: true, band: 160 });
  // 囲いの外の岩の柱（7m の壁の上に見える高さ）
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  const cols = rectBand(R, rect, 6, 40, 12).map((p) => ({ x: p.x, z: p.z, s: R.range(0.9, 1.5), sy: R.range(0.8, 1.6), ry: R.range(0, 6), c: tint(R, 0.1, 0.04) }));
  bandedInstances(hq, spireGeo(17, { h: 14, r: 3, top: 0.5, lean: 1.2 }), ctx.mat(0x1d4a55, null, 'rock'), cols, { cast: false, band: 160 });
}

function space(ctx, hq, b, R) {
  // 浮かぶ小惑星（囲いの外。高さもばらばら）
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  const rocks = rectBand(R, rect, 10, 90, 9).map((p) => ({ x: p.x, y: R.range(4, 40), z: p.z, s: R.range(0.6, 3.5), sy: R.range(0.6, 1.2), rx: R.range(0, 6), ry: R.range(0, 6), c: tint(R, 0.12, 0.05) }));
  for (let v = 0; v < 2; v++) bandedInstances(hq, rockGeo(61 + v, { detail: 1, jag: 0.45, squash: 1 }), ctx.mat(0x4a4458, null, 'rock'), rocks.filter((_, i) => i % 2 === v), { cast: false, band: 160 });
  // 惑星の輪（castle.js の惑星と同じ位置）と小さな月
  const ring = new THREE.Mesh(new THREE.RingGeometry(52, 78, 64), ctx.mat(0xb39ddb, { side: THREE.DoubleSide, fog: false, emissive: 0x2a1b4a, emissiveIntensity: 0.4 }, 'planet'));
  ring.position.set(-120, 70, b.minZ - 120);
  ring.rotation.set(-1.15, 0.35, 0.2);
  hq.add(ring);
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 2), ctx.mat(0xc5cae9, { fog: false, emissive: 0x30344a, emissiveIntensity: 0.5 }, 'planet'));
  moon.position.set(95, 55, b.minZ - 40);
  hq.add(moon);
}

function sky(ctx, hq, b, R) {
  // 足もとの雲の海：囲いの外の低い所に、平たい雲の塊を敷きつめる
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  // 地面（白い雲の床）は囲いの外 40m まであるので、雲はその上に半分うまるように置く（壁 3.2m の上に頭が出る）
  // 雲の大きさは囲いまでの距離に合わせて抑える（囲いの中へはみ出さないように）
  const sea = rectBand(R, rect, 8, 110, 10).map((p) => ({ x: p.x, y: R.range(-1.5, 0.5), z: p.z, s: Math.min(R.range(5, 10), (p.dist - 1.5) / 1.35), sy: R.range(0.35, 0.6), ry: R.range(0, 6), c: tint(R, 0.05, 0.02) }));
  bandedInstances(hq, clumpGeo(13, { detail: 1, jag: 0.25 }), ctx.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.18 }, 'cloud'), sea, { cast: false, band: 160 });
  // 木の生えた浮き島（castle.js の浮き島と別に、手前の中くらいの島）
  const isles = rectBand(R, rect, 25, 70, 30).map((p) => ({ x: p.x, y: R.range(6, 22), z: p.z, s: R.range(4, 7), ry: R.range(0, 6) }));
  const isleGeo = new THREE.ConeGeometry(1, 1.8, 9, 2);
  isleGeo.rotateX(Math.PI);
  isleGeo.translate(0, -0.9, 0);
  bandedInstances(hq, isleGeo, ctx.mat(0x8d6e63, null, 'isleRock'), isles, { cast: false, band: 160 });
  bandedInstances(hq, new THREE.CylinderGeometry(1, 1, 0.3, 9), ctx.mat(0x7cb342, null, 'isleTop'), isles.map((p) => ({ ...p, sy: 1 / p.s })), { cast: false, band: 160 });
  const trees = isles.flatMap((p) => [0, 1, 2].map((k) => ({ x: p.x + Math.cos(k * 2.1 + p.ry) * p.s * 0.45, y: p.y + 0.15, z: p.z + Math.sin(k * 2.1 + p.ry) * p.s * 0.45, s: R.range(0.8, 1.3), ry: R.range(0, 6) })));
  plantTrees(ctx, hq, 'broadleaf', trees, { trunk: 0x6d5038, leaf: 0x5e9e3a }, { seed: 41, cast: false });
}

function machine(ctx, hq, b, R) {
  // 壁の配管：外壁の内側の面にそって横に3本（高さ 1.6・4.8・7.6）。壁に沈めて、部屋の側へは 0.08m だけ出す
  const pipes = [];
  const solids = ctx.def.solids || [];
  for (const sd of [-1, 1]) {
    for (const [y, r] of [[1.6, 0.22], [4.8, 0.3], [7.6, 0.26]]) {
      // 岩盤の無い区間だけ（z を 1m ごとに調べてつなぐ）
      let start = null;
      for (let z = b.maxZ; z >= b.minZ - 1; z -= 1) {
        const free = z >= b.minZ && !solids.some((s) => sd * b.maxX - 0.6 * sd > s.minX && sd * b.maxX - 0.6 * sd < s.maxX && z > s.minZ && z < s.maxZ);
        if (free && start === null) start = z;
        if ((!free || z <= b.minZ) && start !== null) {
          const len = start - z;
          if (len > 2) pipes.push({ x: sd * (b.maxX + r - 0.08), y, z: z + len / 2, sx: r, sy: len, sz: r, rx: Math.PI / 2 });
          start = null;
        }
      }
    }
  }
  bandedInstances(hq, new THREE.CylinderGeometry(1, 1, 1, 10), ctx.mat(0x546e7a, { metalness: 0.7, roughness: 0.4 }, 'metal'), pipes, { cast: false, band: 400 });
  // 囲いの外の煙突の塔（9m の壁の上に見える）
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  const stacks = rectBand(R, rect, 8, 50, 22).map((p) => ({ x: p.x, z: p.z, s: R.range(0.7, 1.1), sy: R.range(1.0, 1.6), ry: R.range(0, 6) }));
  bandedInstances(hq, towerGeo(77, { h: 20, r: 2.2, seg: 8 }), ctx.mat(0x37474f, { metalness: 0.5, roughness: 0.5 }, 'metal'), stacks, { cast: false, band: 200 });
}

function hell(ctx, hq, b, R) {
  const foot = wallFoot(b, ctx.def.solids || [], 4, R);
  bandedInstances(hq, bonePileGeo(3), ctx.mat(0x9e927c, null, 'bone'), foot.map((p) => ({ x: p.x, y: 0, z: p.z, s: R.range(0.6, 0.8), ry: R.range(0, 6), c: tint(R, 0.1, 0.04) })), { cast: true, band: 160 });
  // 囲いの外の黒い尖った岩（9m の壁の上に見える高さ）
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  const spikes = rectBand(R, rect, 3, 45, 7).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.6), sy: R.range(0.8, 1.8), ry: R.range(0, 6), c: tint(R, 0.1, 0.03) }));
  for (let v = 0; v < 2; v++) bandedInstances(hq, spireGeo(88 + v, { h: 12 + v * 5, r: 2, top: 0.12, lean: 0.8, jag: 0.4 }), ctx.mat(0x1a0d12, null, 'rock'), spikes.filter((_, i) => i % 2 === v), { cast: false, band: 160 });
}

/** エリアごとの目印の飾り（castle.js から。theme が無ければ何もしない） */
export function buildRealmDeco(ctx, b, theme) {
  const fn = { sea, space, sky, machine, hell }[theme];
  if (!fn) return;
  const hq = qualityGroup(ctx, 'high');
  fn(ctx, hq, b, makeRng(theme.length * 733 + 29));
}
