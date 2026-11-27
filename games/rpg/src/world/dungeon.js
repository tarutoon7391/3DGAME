// 魔窟（1-3）：入口通路・大広間・ボス部屋。構造は旧仕様のまま（レバー・宝箱は撤去）（W3 ワールド担当）
// 表面の色は materials/palettes.js の DUNGEON_SURFACE（W2）、松明の光は lighting/torch.js（W1）
// 扉の開け閉め（extra.setDoor・extra.doors・当たり判定）はロジックなので変えない
import * as THREE from 'three';
import { DUNGEON_SURFACE as D } from '../materials/palettes.js';
import { createTorchLights } from '../lighting/torch.js';
import { buildCastleFloor, dressOuterWalls, dressDoors, flameGeo, torchStands } from './castle_dress.js';

const WALL = D.wall;
const WALL_H = 6;

export function buildDungeon(ctx) {
  const { def, group } = ctx;
  const b = def.bounds;

  // 外壁
  ctx.box(0, 0, b.minZ - 0.5, b.maxX - b.minX + 2, WALL_H, 1, WALL, { role: 'wall' });
  ctx.box(b.minX - 0.5, 0, 0, 1, WALL_H, b.maxZ - b.minZ, WALL, { role: 'wall' });
  ctx.box(b.maxX + 0.5, 0, 0, 1, WALL_H, b.maxZ - b.minZ, WALL, { role: 'wall' });
  ctx.box(0, 0, b.maxZ + 0.5, b.maxX - b.minX + 2, WALL_H, 1, WALL, { role: 'wall' }); // 入口（戻るゲートは撤去）
  // 入口通路の両脇の岩盤
  for (const s of def.solids) {
    ctx.box((s.minX + s.maxX) / 2, 0, (s.minZ + s.maxZ) / 2, s.maxX - s.minX, WALL_H, s.maxZ - s.minZ, D.rock, { collide: true, role: 'rock' });
  }
  // 柱
  for (const [x, z] of def.pillars) {
    ctx.box(x, 0, z, 1.8, WALL_H, 1.8, D.pillar, { collide: true, role: 'pillar' });
    ctx.box(x, 0, z, 2.3, 0.4, 2.3, D.trim, { role: 'trim' });
  }
  // 床の模様（ボス部屋の魔法陣）
  const circle = new THREE.Mesh(new THREE.RingGeometry(9, 9.6, 40), ctx.mat(D.circle, { emissive: D.circleGlow, emissiveIntensity: 0.8 }, 'circle'));
  circle.rotation.x = -Math.PI / 2;
  circle.position.set(def.bosses[0].x, 0.02, def.bosses[0].z);
  group.add(circle);
  ctx.extra.glows.push({ kind: 'circle', x: def.bosses[0].x, y: 0.02, z: def.bosses[0].z, color: D.circle, w: 0, d: 0, r: 9.6 });
  // 床：4m の目地を 2m の面取りした石に割った石畳（色は1色。world/castle_dress.js）。高さ 0.02 以下
  buildCastleFloor(ctx, b, { tileA: D.tile, tileB: D.tile }, false, ['tile', 'tile'], 3.8);
  // 壁の飾り（画質 high：柱型・アーチ・旗・瓦礫）と扉の枠。当たり判定なし
  dressOuterWalls(ctx, b, WALL_H, { wall: WALL, pillar: D.pillar, trim: D.trim, rock: D.rock }, 'dungeon', [def.divider]);
  dressDoors(ctx, [def.divider], WALL_H, { pillar: D.pillar, trim: D.trim });

  // 仕切り壁と扉
  const dv = def.divider;
  const segW = b.maxX - dv.gap;
  ctx.box(-(dv.gap + segW / 2), 0, dv.z, segW, WALL_H, 1, WALL, { collide: true, role: 'wall' });
  ctx.box(dv.gap + segW / 2, 0, dv.z, segW, WALL_H, 1, WALL, { collide: true, role: 'wall' });
  ctx.box(0, 4.6, dv.z, dv.gap * 2, WALL_H - 4.6, 1, WALL, { role: 'wall' });
  const door = ctx.box(0, 0, dv.z, dv.gap * 2, 4.6, 0.6, D.door, { matOpts: { metalness: 0.3 }, role: 'door' });
  const doorCol = { minX: -dv.gap, maxX: dv.gap, minZ: dv.z - 0.5, maxZ: dv.z + 0.5 };
  ctx.colliders.push(doorCol);
  let doorTarget = 1; // 0=閉 1=開（レバーは撤去したので最初から開いている。ボス部屋に入ると閉まる）
  let doorT = 1;
  doorCol.off = true;
  const extra = ctx.extra;
  extra.setDoor = (open, instant = false) => {
    doorTarget = open ? 1 : 0;
    if (instant) doorT = doorTarget;
    doorCol.off = open;
  };
  extra.doors = [extra.setDoor]; // ステージ2と同じ形（ボスの door 番号で開け閉め）
  ctx.updaters.push((dt) => {
    doorT += Math.sign(doorTarget - doorT) * Math.min(Math.abs(doorTarget - doorT), dt * 0.8);
    door.position.y = 2.3 - doorT * 4.5;
  });

  // 松明（炎の形はここ、光と揺らぎは lighting/torch.js。影は落とさない）
  const flameMat = ctx.mat(D.flame, { emissive: D.flameGlow, emissiveIntensity: 2 }, 'flame');
  const torchLights = createTorchLights(ctx, 'dungeon');
  const flames = [];
  const fGeo = def.torches.length ? flameGeo() : null; // 松明が無いエリアでは作らない
  torchStands(ctx, def.torches, D.torchPost); // 台・柱・皿（world/castle_dress.js。全部の松明を1回で描く）
  for (const [x, z] of def.torches) {
    const f = new THREE.Mesh(fGeo, flameMat);
    f.position.set(x, 2.28, z);
    group.add(f);
    flames.push({ f, p: torchLights.add(x, 2.8, z) }); // 光を足して、同じ揺らぎの位相で炎も揺らす
    ctx.extra.glows.push({ kind: 'torch', x, y: 2.45, z, color: D.flameGlow, w: 0, d: 0, r: 0.22 });
  }
  ctx.updaters.push((dt, t) => {
    for (const o of flames) o.f.scale.y = 1 + Math.sin(t * 12 + o.p) * 0.2;
  });
}
