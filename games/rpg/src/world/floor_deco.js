// 屋外の床の小さな飾り（W3 ワールド担当。画質 high）：花・土・焼け跡・灰・氷の張った所（平たい形）と、壁ぎわの小石・雪だまり
// 囲いの中の床の上に置く平たい物は高さ 0.02 以下（予兆は 0.02〜0.07 に重ねて描かれる）。
// 平たい物も、部屋の縁（壁・岩盤から 5m 以内）だけに置く（戦う真ん中と魔法陣のまわりは床をすっきりさせ、予兆を読みやすく）。
// 背の高い物（小石・雪だまり）は壁ぎわ（壁から 0.6m 以内）だけ
import { makeRng, instances, qualityGroup, tint } from './kit.js';
import { rockGeo } from './shapes_nature.js';
import { patchGeo } from './castle_dress.js';

/** エリアごとの床の平たい飾り：kind ごとに 1m² あたりの数（縁の帯の中で）・大きさ・色・高さ（y） */
const FLOOR = {
  wilds: [
    { kind: 'flower', per: 1 / 14, size: [0.05, 0.09], color: 0xffffff, y: 0.0105, role: 'flower', cluster: 7, tints: [[1, 1, 0.95], [1, 0.86, 0.3], [0.78, 0.66, 1], [1, 0.62, 0.7]] },
    { kind: 'dirt', per: 1 / 60, size: [0.8, 1.6], color: 0x7f7055, y: 0.009, role: 'path' },
  ],
  dusk: [
    { kind: 'scorch', per: 1 / 45, size: [0.5, 1.1], color: 0x5a4433, y: 0.009, role: 'scorch' },
    { kind: 'dirt', per: 1 / 50, size: [0.7, 1.5], color: 0x7a6650, y: 0.0105, role: 'path' },
  ],
  frost: [
    { kind: 'ice', per: 1 / 30, size: [0.8, 2.0], color: 0xbfe3f5, y: 0.009, role: 'ice', opts: { roughness: 0.25 } },
  ],
  lava: [
    { kind: 'ash', per: 1 / 25, size: [0.6, 1.4], color: 0x2a2220, y: 0.009, role: 'scorch' },
  ],
};
/** 壁ぎわの小石の色 */
const PEBBLE = { wilds: 0x8a877c, dusk: 0x7a6a5a, frost: 0xa9b6c4, lava: 0x1c1411 };

/** 点が岩盤の中か */
const inSolid = (solids, x, z, pad = 0) => solids.some((s) => x > s.minX - pad && x < s.maxX + pad && z > s.minZ - pad && z < s.maxZ + pad);

/** z の位置での部屋の右の縁（その z にある右側の岩盤の内側の面。無ければ囲いの端） */
function innerAt(solids, b, z) {
  const r = solids.filter((s) => s.minX > 0 && z >= s.minZ && z <= s.maxZ);
  return r.length ? Math.min(...r.map((s) => s.minX)) : b.maxX;
}

/** 屋外の床の小さな飾り（castle.js の床の後に呼ぶ） */
export function buildFloorDetails(ctx, b, theme) {
  const list = FLOOR[theme];
  if (!list) return;
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(theme.length * 131 + 7);
  const solids = ctx.def.solids || [];
  const circles = (ctx.def.bosses || []).map((bd, i, a) => ({ x: bd.x, z: bd.z, r: (i === a.length - 1 ? ctx.def.big || 1 : 1) * 8.6 + 1 }));
  // 部屋の縁の帯（壁・岩盤から 5m 以内）。入口通路（幅 10m）と魔法陣のまわりは除く
  const inBand = (x, z) => {
    const inner = innerAt(solids, b, z);
    if (inner < 8 || inSolid(solids, x, z)) return false;
    if (Math.abs(x) < inner - 5 && z - b.minZ > 5) return false;
    return !circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  };
  const area = (b.maxZ - b.minZ) * 10 * 2; // 左右の帯のおおよその広さ
  for (const [k, d] of list.entries()) {
    const items = [];
    const n = Math.round(area * d.per);
    for (let i = 0; i < n; i++) {
      const z = R.range(b.minZ + 0.5, b.maxZ - 0.5);
      const inner = innerAt(solids, b, z);
      const x = R.sign() * (inner - R.range(0.4, 5));
      if (!inBand(x, z)) continue;
      const m = d.cluster || 1;
      const c = d.tints ? R.pick(d.tints) : undefined; // 色は房ごとに1色（重なる色違いがちらつかないように）
      for (let j = 0; j < m; j++) {
        const s = R.range(d.size[0], d.size[1]);
        items.push({ x: x + (m > 1 ? R.range(-0.5, 0.5) : 0), y: d.y, z: z + (m > 1 ? R.range(-0.5, 0.5) : 0), sx: s * R.range(0.7, 1.3), sz: s * R.range(0.7, 1.3), ry: R.range(0, 6), c });
      }
    }
    instances(hq, patchGeo(3 + k * 2.3, d.kind === 'flower' ? 6 : 14), ctx.mat(d.color, d.opts || null, d.role), items, { receive: true });
  }
  // 壁ぎわ（壁・岩盤の面から 0.6m 以内）の小石。高さ 0.25 まで
  const pebbles = [];
  for (let z = b.maxZ - 1; z > b.minZ + 1; z -= R.range(0.8, 2.2)) {
    const inner = innerAt(solids, b, z);
    if (inner < 8) continue;
    for (const sd of [-1, 1]) {
      if (!R.chance(0.6)) continue;
      const x = sd * (inner - R.range(0.1, 0.3));
      if (inSolid(solids, x, z)) continue;
      pebbles.push({ x, y: 0.03, z, s: R.range(0.12, 0.3), sy: R.range(0.5, 0.9), ry: R.range(0, 6), c: tint(R, 0.12, 0.03) });
    }
  }
  if (PEBBLE[theme]) instances(hq, rockGeo(51, { detail: 1, jag: 0.35 }), ctx.mat(PEBBLE[theme], null, theme === 'lava' ? 'lavaRock' : 'rock'), pebbles, { cast: true, receive: true });
  // 氷原：壁ぎわの雪だまり（白い低い盛り上がり。壁から 0.8m 以内）
  if (theme === 'frost') {
    const drifts = [];
    for (let z = b.maxZ - 1; z > b.minZ + 1; z -= R.range(1.6, 3.2)) {
      for (const sd of [-1, 1]) {
        // 中心は壁の線のすぐ内側（半分は壁にうまる）。部屋の側へ出るのは 0.8m まで
        const x = sd * (b.maxX - 0.05);
        if (inSolid(solids, x - sd * 0.8, z)) continue;
        drifts.push({ x, y: 0, z, sx: R.range(0.5, 0.7), sy: R.range(0.35, 0.6), sz: R.range(1.6, 3.2), ry: R.range(-0.15, 0.15), c: tint(R, 0.04, 0.01) });
      }
    }
    instances(hq, rockGeo(57, { detail: 1, jag: 0.18, squash: 0.55 }), ctx.mat(0xf2f6fb, null, 'snow'), drifts, { cast: true, receive: true });
  }
}
