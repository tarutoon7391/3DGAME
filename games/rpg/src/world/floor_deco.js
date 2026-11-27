// 屋外の床の小さな飾り（W3 ワールド担当。画質 high）：平たい石・花・焼け跡・灰・氷の張った所・壁ぎわの雪だまり
// 囲いの中の床の上に置く物は、どれも高さ 0.02 以下の平たい形（予兆は 0.02〜0.07 に重ねて描かれる）。
// 背の高い物（雪だまり）は壁ぎわ（壁から 0.6m 以内）だけ
import { makeRng, instances, qualityGroup, tint } from './kit.js';
import { rockGeo } from './shapes_nature.js';
import { patchGeo } from './castle_dress.js';

/** エリアごとの床の飾り：kind ごとに 1m² あたりの数・大きさ・色・高さ（y） */
const FLOOR = {
  wilds: [
    { kind: 'stone', per: 1 / 30, size: [0.25, 0.7], color: 0x9a968a, y: 0.012, role: 'rock' },
    { kind: 'flower', per: 1 / 45, size: [0.05, 0.09], color: 0xffffff, y: 0.014, role: 'flower', cluster: 7, tints: [[1, 1, 0.95], [1, 0.86, 0.3], [0.78, 0.66, 1], [1, 0.62, 0.7]] },
    { kind: 'dirt', per: 1 / 120, size: [0.8, 1.8], color: 0x8a7350, y: 0.011, role: 'path' },
  ],
  dusk: [
    { kind: 'stone', per: 1 / 25, size: [0.25, 0.8], color: 0x7d6e60, y: 0.012, role: 'rock' },
    { kind: 'scorch', per: 1 / 110, size: [0.6, 1.3], color: 0x5a4433, y: 0.011, role: 'scorch' },
  ],
  frost: [
    { kind: 'ice', per: 1 / 60, size: [0.8, 2.2], color: 0xbfe3f5, y: 0.012, role: 'ice', opts: { roughness: 0.25 } },
    { kind: 'stone', per: 1 / 45, size: [0.25, 0.6], color: 0x8e9aa8, y: 0.013, role: 'rock' },
  ],
  lava: [
    { kind: 'ash', per: 1 / 50, size: [0.6, 1.6], color: 0x2a2220, y: 0.011, role: 'scorch' },
    { kind: 'stone', per: 1 / 40, size: [0.2, 0.55], color: 0x1c1411, y: 0.012, role: 'lavaRock' },
  ],
};

/** 点が岩盤の中か */
const inSolid = (solids, x, z) => solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);

/** 屋外の床の小さな飾り（castle.js の床の後に呼ぶ） */
export function buildFloorDetails(ctx, b, theme) {
  const list = FLOOR[theme];
  if (!list) return;
  const hq = qualityGroup(ctx, 'high');
  const R = makeRng(theme.length * 131 + 7);
  const solids = ctx.def.solids || [];
  const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
  for (const [k, d] of list.entries()) {
    const items = [];
    const n = Math.round(area * d.per);
    for (let i = 0; i < n; i++) {
      const x = R.range(b.minX + 0.5, b.maxX - 0.5);
      const z = R.range(b.minZ + 0.5, b.maxZ - 0.5);
      if (inSolid(solids, x, z)) continue;
      const m = d.cluster || 1;
      for (let j = 0; j < m; j++) {
        const s = R.range(d.size[0], d.size[1]);
        const c = d.tints ? R.pick(d.tints) : tint(R, 0.12, 0.04);
        items.push({ x: x + (m > 1 ? R.range(-0.5, 0.5) : 0), y: d.y, z: z + (m > 1 ? R.range(-0.5, 0.5) : 0), sx: s * R.range(0.7, 1.3), sz: s * R.range(0.7, 1.3), ry: R.range(0, 6), c });
      }
    }
    instances(hq, patchGeo(3 + k * 2.3, d.kind === 'flower' ? 6 : 14), ctx.mat(d.color, d.opts || null, d.role), items, { receive: true });
  }
  // 氷原：壁ぎわの雪だまり（白い低い盛り上がり。壁から 0.6m 以内）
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
