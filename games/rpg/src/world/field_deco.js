// 屋外の城系（ステージ4 竜の高原・5 黄昏の古戦場・6 星降る氷原）の囲いの外の景色（W3 ワールド担当。画質 high）
// 壁（3.2m）の上に見える高さの物で、手前・中ほど・遠くの層を作る：
//   高原：アカシアと広葉樹・岩の柱・遠くの台地・草むら
//   古戦場：枯れ木・崩れた水道橋とアーチ・折れた塔・崩れた壁・旗の棒・遠くの山
//   氷原：雪の針葉樹・氷の結晶・雪をかぶった岩・遠くの雪山
// 囲いの中（床の上）には置かない（壁ぎわの小物は castle_dress.js）。当たり判定なし
import * as THREE from 'three';
import { makeRng, bandedInstances, instances, qualityGroup, tint } from './kit.js';
import { rectBand, plantTrees, placeRocks } from './outskirts.js';
import { spireGeo, mesaGeo, mountainGeo, grassTuftGeo, bushGeo } from './shapes_nature.js';
import { aqueductGeo, towerGeo, ruinWallGeo, archGeo, columnGeo, bannerGeo, crystalClusterGeo, swordGeo, spearGeo, shieldGeo } from './shapes_ruins.js';

/** 遠くの山並み（囲いの左右と奥の、霧の手前あたり） */
function mountains(ctx, parent, b, R, color, { n = 7, dist = [120, 170], h = [40, 70], snow = null } = {}) {
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = (i + R.range(0.1, 0.9)) / n;
    const side = i % 2 ? 1 : -1;
    const d = R.range(dist[0], dist[1]);
    const z = b.minZ - 10 + (b.maxZ - b.minZ + 20) * t;
    items.push({ x: side * (b.maxX + d), y: -2, z, s: R.range(0.8, 1.2), sy: R.range(h[0], h[1]) / 45, ry: R.range(0, 6) });
  }
  // 奥（北）にも
  for (let i = 0; i < 3; i++) items.push({ x: R.range(-60, 60), y: -2, z: b.minZ - R.range(dist[0], dist[1]), s: R.range(0.9, 1.3), sy: R.range(h[0], h[1]) / 45, ry: R.range(0, 6) });
  instances(parent, mountainGeo(11, { r: 55, h: 45, seg: 18 }), ctx.mat(color, null, 'rock'), items, { cast: false });
  if (snow) {
    // 雪の頂：同じ山の上の方だけを白い少し大きい形で重ねる
    const cap = mountainGeo(11, { r: 55, h: 45, seg: 18 });
    const p = cap.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      const f = y < 45 * 0.62 ? 0 : 1.012;
      if (f === 0) p.setXYZ(k, p.getX(k) * 0.2, 45 * 0.62, p.getZ(k) * 0.2);
      else p.setXYZ(k, p.getX(k) * f, y + 0.3, p.getZ(k) * f);
    }
    cap.computeVertexNormals();
    instances(parent, cap, ctx.mat(snow, null, 'snow'), items, { cast: false });
  }
}

/** 高原：アカシア・広葉樹・岩の柱・台地・草むら */
function wilds(ctx, hq, b, rect, R) {
  // アカシアは高く・まばらに（低く密だと、壁の上に葉の帯だけが続いて棚のように見えるため）
  plantTrees(ctx, hq, 'acacia', rectBand(R, rect, 8, 32, 15).map((p) => ({ x: p.x, z: p.z, s: R.range(1.4, 1.9), ry: R.range(0, 6) })), { trunk: 0x5d4632, leaf: 0x6f8f35 }, { seed: 11, cast: false });
  plantTrees(ctx, hq, 'broadleaf', rectBand(R, rect, 6, 24, 12).map((p) => ({ x: p.x, z: p.z, s: R.range(1.1, 1.6), ry: R.range(0, 6) })), { trunk: 0x5a4030, leaf: 0x4f7f2e }, { seed: 12, cast: false });
  const spires = rectBand(R, rect, 16, 50, 17).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.3), sy: R.range(0.6, 1.4), ry: R.range(0, 6), c: tint(R, 0.1, 0.03) }));
  for (let v = 0; v < 3; v++) bandedInstances(hq, spireGeo(20 + v, { h: 8 + v * 4, r: 2.2, top: 0.4 }), ctx.mat(0xa08a6c, null, 'rock'), spires.filter((_, i) => i % 3 === v), { cast: false, band: 160 });
  const mesas = rectBand(R, rect, 60, 110, 30).map((p) => ({ x: p.x, z: p.z, s: R.range(0.9, 1.6), sy: R.range(0.7, 1.3), ry: R.range(0, 6) }));
  bandedInstances(hq, mesaGeo(5, { r: 18, h: 18 }), ctx.mat(0xb39874, null, 'rock'), mesas, { cast: false, band: 200 });
  placeRocks(ctx, hq, rectBand(R, rect, 1.5, 14, 6.5).map((p) => ({ x: p.x, y: 0.1, z: p.z, s: R.range(0.6, 2.2), sy: R.range(0.6, 1.2), ry: R.range(0, 6) })), 0x9a9484, { seed: 13 });
  const grass = rectBand(R, rect, 1, 8, 2.2).map((p) => ({ x: p.x, z: p.z, s: R.range(1.2, 2.2), ry: R.range(0, 6), c: tint(R, 0.15, 0.06) }));
  bandedInstances(hq, grassTuftGeo(31, { n: 9, h: 0.8 }), ctx.mat(0xb8a84e, { side: THREE.DoubleSide }, 'grass'), grass, { cast: false, band: 160 });
  bandedInstances(hq, bushGeo(33, { detail: 0 }), ctx.mat(0x5d7f34, null, 'leaf'), rectBand(R, rect, 2, 12, 7).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.5), ry: R.range(0, 6), c: tint(R, 0.12, 0.05) })), { cast: false, band: 160 });
  mountains(ctx, hq, b, R, 0x8e9aa6, { n: 6, dist: [130, 180], h: [35, 60] });
}

/** 古戦場：崩れた水道橋・アーチ・折れた塔・崩れた壁・枯れ木・旗の棒・遠くの山。壁ぎわに刺さった剣と槍、盾 */
function dusk(ctx, hq, b, rect, R) {
  const stone = ctx.mat(0x8a7a68, null, 'ruin');
  // 水道橋（左右の中ほどの距離に、囲いと平行に何本か）
  const aq = [];
  for (const sd of [-1, 1]) {
    for (let z = b.maxZ - 20; z > b.minZ; z -= R.range(48, 70)) aq.push({ x: sd * (b.maxX + R.range(22, 34)), y: 0, z, ry: Math.PI / 2 + R.range(-0.15, 0.15), s: R.range(1.0, 1.3) });
  }
  aq.push({ x: R.range(-15, 15), y: 0, z: b.minZ - R.range(35, 45), ry: R.range(-0.2, 0.2), s: 1.3 });
  for (let v = 0; v < 2; v++) bandedInstances(hq, aqueductGeo(40 + v, { count: 4 + v, span: 4.5, h: 7, broken: true }), stone, aq.filter((_, i) => i % 2 === v), { cast: false, band: 160 });
  // 折れた塔と、屋根の残る塔
  const towers = rectBand(R, rect, 30, 75, 26).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.2), sy: R.range(0.8, 1.3), ry: R.range(0, 6) }));
  bandedInstances(hq, towerGeo(51, { h: 18, r: 3.2, broken: true }), stone, towers.filter((_, i) => i % 2 === 0), { cast: false, band: 200 });
  bandedInstances(hq, towerGeo(52, { h: 22, r: 2.8, roof: true }), stone, towers.filter((_, i) => i % 2 === 1), { cast: false, band: 200 });
  // 崩れた壁と柱（手前）
  const walls = rectBand(R, rect, 4, 20, 13).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.3), sy: R.range(0.8, 1.6), ry: R.range(0, 6) }));
  bandedInstances(hq, ruinWallGeo(61, { w: 7, h: 5 }), stone, walls, { cast: false, band: 160 });
  const cols = rectBand(R, rect, 3, 18, 9).map((p) => ({ x: p.x, z: p.z, s: R.range(0.8, 1.2), ry: R.range(0, 6) }));
  bandedInstances(hq, columnGeo(62, { h: 6, broken: true }), stone, cols.filter((_, i) => i % 3), { cast: false, band: 160 });
  bandedInstances(hq, columnGeo(63, { h: 6.5 }), stone, cols.filter((_, i) => !(i % 3)), { cast: false, band: 160 });
  bandedInstances(hq, archGeo(64, { span: 4, h: 4.5, t: 1.2, missing: [3, 4] }), stone, rectBand(R, rect, 8, 30, 16).map((p) => ({ x: p.x, z: p.z, ry: R.range(0, 6), s: R.range(0.9, 1.3) })), { cast: false, band: 160 });
  // 枯れ木
  plantTrees(ctx, hq, 'dead', rectBand(R, rect, 3, 24, 8.5).map((p) => ({ x: p.x, z: p.z, s: R.range(1.0, 1.6), ry: R.range(0, 6) })), { trunk: 0x4a3a30 }, { seed: 21, cast: false });
  // 旗の棒（ぼろぼろの旗）：囲いのすぐ外に並べる。壁の上に見える高さ
  const poles = [];
  const flags = [];
  for (let z = b.maxZ - 8; z > b.minZ; z -= R.range(14, 22)) {
    for (const sd of [-1, 1]) {
      const x = sd * (b.maxX + R.range(2.5, 6));
      const h = R.range(6.5, 8.5);
      poles.push({ x, y: 0, z, sx: 1, sy: h, sz: 1, rz: R.range(-0.08, 0.08) });
      flags.push({ x: x + 0.05, y: h - 0.2, z: z + 0.8, s: R.range(0.8, 1.1), ry: Math.PI / 2 + R.range(-0.4, 0.4) });
    }
  }
  bandedInstances(hq, new THREE.CylinderGeometry(0.11, 0.14, 1, 6).translate(0, 0.5, 0), ctx.mat(0x3e3028, null, 'trunk'), poles, { cast: true, band: 160 });
  const { cloth, rod } = bannerGeo(71, { w: 1.6, h: 2.6, swallow: 0.9 });
  rod.dispose(); // 旗の棒は別の太い棒で立てるので、横の棒は使わない
  bandedInstances(hq, cloth, ctx.mat(0x6a1c1c, { side: THREE.DoubleSide }, 'banner'), flags, { cast: true, band: 160 });
  // 壁ぎわ（囲いの中、壁から 0.6m 以内）：刺さった剣と槍、倒れた盾
  const swords = [];
  const spears = [];
  const shields = [];
  for (let z = b.maxZ - 3; z > b.minZ + 2; z -= R.range(2.5, 6)) {
    for (const sd of [-1, 1]) {
      const x = sd * (b.maxX - R.range(0.15, 0.35));
      if ((ctx.def.solids || []).some((s) => x > s.minX - 0.5 && x < s.maxX + 0.5 && z > s.minZ - 0.5 && z < s.maxZ + 0.5)) continue;
      const k = R.int(0, 4);
      if (k <= 1) swords.push({ x, y: 0, z, ry: R.range(0, 6), s: R.range(0.9, 1.2) });
      else if (k <= 3) spears.push({ x, y: 0, z, ry: R.range(0, 6), s: R.range(0.8, 1.1) });
      else shields.push({ x: sd * (b.maxX - 0.08), y: 0, z, ry: R.range(0, 6) }); // 盾はほぼ寝かせて壁の際に（部屋の側へ 0.7m まで）
    }
  }
  const metal = ctx.mat(0x8f8c88, { metalness: 0.6, roughness: 0.45 }, 'metal');
  bandedInstances(hq, swordGeo(81), metal, swords, { cast: true, band: 160 });
  bandedInstances(hq, spearGeo(82, { len: 2.6 }), ctx.mat(0x5d4a3a, null, 'trunk'), spears, { cast: true, band: 160 });
  bandedInstances(hq, shieldGeo(83), ctx.mat(0x6b4a30, null, 'trunk'), shields, { cast: true, band: 160 });
  placeRocks(ctx, hq, rectBand(R, rect, 1.5, 12, 7).map((p) => ({ x: p.x, y: 0.1, z: p.z, s: R.range(0.6, 1.8), sy: R.range(0.6, 1.1), ry: R.range(0, 6) })), 0x7a6a5a, { seed: 23 });
  bandedInstances(hq, grassTuftGeo(35, { n: 9, h: 0.7 }), ctx.mat(0x8a7442, { side: THREE.DoubleSide }, 'grass'), rectBand(R, rect, 1, 7, 2.6).map((p) => ({ x: p.x, z: p.z, s: R.range(1, 1.8), ry: R.range(0, 6), c: tint(R, 0.15, 0.06) })), { cast: false, band: 160 });
  mountains(ctx, hq, b, R, 0x5a4048, { n: 7, dist: [110, 160], h: [35, 65] });
}

/** 氷原：雪の針葉樹・氷の結晶・雪の岩・雪山 */
function frost(ctx, hq, b, rect, R) {
  plantTrees(ctx, hq, 'snowpine', rectBand(R, rect, 2.5, 24, 5.5).map((p) => ({ x: p.x, z: p.z, s: R.range(1.0, 1.9), ry: R.range(0, 6) })), { trunk: 0x4a3a30, leaf: 0x2c4a3e, snow: 0xf2f6fb }, { seed: 31, cast: false });
  const ice = rectBand(R, rect, 4, 30, 9).map((p) => ({ x: p.x, y: 0, z: p.z, s: R.range(1.0, 2.2), ry: R.range(0, 6), c: tint(R, 0.1, 0.05) }));
  bandedInstances(hq, crystalClusterGeo(41, { n: 6, h: 3 }), ctx.mat(0x9fd8f5, { emissive: 0x3a7fb0, emissiveIntensity: 0.25, roughness: 0.25 }, 'ice'), ice, { cast: false, band: 160 });
  placeRocks(ctx, hq, rectBand(R, rect, 1.5, 14, 6.5).map((p) => ({ x: p.x, y: 0.1, z: p.z, s: R.range(0.6, 2.0), sy: R.range(0.5, 1.0), ry: R.range(0, 6) })), 0xcad6e2, { seed: 43 });
  mountains(ctx, hq, b, R, 0x52627a, { n: 7, dist: [110, 160], h: [45, 75], snow: 0xf4f8ff });
}

/** 屋外の城系の囲いの外（画質 high）。低い画質は castle.js の前からの円すいの木と岩 */
export function buildFieldDeco(ctx, b, theme) {
  const fn = { wilds, dusk, frost }[theme];
  if (!fn) return false;
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(theme.length * 977 + 13);
  const rect = { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 };
  fn(ctx, hq, b, rect, R);
  return true;
}
