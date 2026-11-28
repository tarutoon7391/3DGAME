// ボス連戦の城（ステージ2〜12：冥王の城・回廊・屋外・火山・宇宙・天空）：入口通路 → ボスの間が扉で区切られて一直線に並ぶ（W3 ワールド担当）
// 表面の色は materials/palettes.js の CASTLE_SURFACE を、エリアの palette（materials/area_surface.js）で上書きしたもの（W2）
// 松明の光は lighting/torch.js（W1）。扉の開け閉め（extra.doors・当たり判定・st）はロジックなので変えない
import * as THREE from 'three';
import { CASTLE_SURFACE } from '../materials/palettes.js';
import { createTorchLights } from '../lighting/torch.js';
import { buildCastleFloor, dressOuterWalls, dressDoors, flameGeo, torchStands } from './castle_dress.js';
import { buildLavaExtras } from './lava_deco.js';
import { buildFieldDeco } from './field_deco.js';
import { buildFloorDetails } from './floor_deco.js';
import { buildRealmDeco } from './realm_deco.js';
import { qualityGroup } from './kit.js';

export function buildCastle(ctx) {
  const { def, group } = ctx;
  const b = def.bounds;
  const H = def.wallH;
  const C = { ...CASTLE_SURFACE, ...(def.palette || {}) };
  const WALL = C.wall;
  const TRIM = C.trim;

  // 外壁
  ctx.box(0, 0, b.minZ - 0.5, b.maxX - b.minX + 2, H, 1, WALL, { role: 'wall' });
  ctx.box(b.minX - 0.5, 0, (b.minZ + b.maxZ) / 2, 1, H, b.maxZ - b.minZ, WALL, { role: 'wall' });
  ctx.box(b.maxX + 0.5, 0, (b.minZ + b.maxZ) / 2, 1, H, b.maxZ - b.minZ, WALL, { role: 'wall' });
  ctx.box(0, 0, b.maxZ + 0.5, b.maxX - b.minX + 2, H, 1, WALL, { role: 'wall' });
  // 入口通路の両脇
  for (const s of def.solids) {
    ctx.box((s.minX + s.maxX) / 2, 0, (s.minZ + s.maxZ) / 2, s.maxX - s.minX, H, s.maxZ - s.minZ, C.rock, { collide: true, role: 'rock' });
  }
  // 柱
  for (const [x, z] of def.pillars) {
    ctx.box(x, 0, z, 1.8, H, 1.8, C.pillar, { collide: true, role: 'pillar' });
    ctx.box(x, 0, z, 2.4, 0.4, 2.4, TRIM, { role: 'trim' });
    ctx.box(x, H - 0.4, z, 2.4, 0.4, 2.4, TRIM, { role: 'trim' });
  }
  // 床：屋内は市松（tileA・tileB）を面取りした石に割った石畳、屋外は同じ2色のまだらの地面（world/castle_dress.js。高さ 0.02 以下）
  buildCastleFloor(ctx, b, C, !!def.outdoor);
  if (def.outdoor) buildFloorDetails(ctx, b, def.theme); // 屋外の床の小さな飾り（画質 high。world/floor_deco.js）
  // 外壁の飾り（画質 high：柱型・アーチ・旗・胸壁・壁ぎわの草など。当たり判定なし）
  dressOuterWalls(ctx, b, H, C, def.theme || (def.outdoor ? 'wilds' : 'keep'));
  // 冥王の間への赤い絨毯
  // 最後の部屋への絨毯（def.carpet { z, len } で位置と長さ。false なら敷かない＝屋外）。
  // 高さは 0.016（画質 high の石畳の上は 0.012 まで、魔法陣と予兆は 0.02〜）
  const cp = def.carpet === false ? null : def.carpet || { z: -56, len: 40 };
  if (cp) {
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4, cp.len), ctx.mat(C.carpet, null, 'carpet'));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.016, cp.z);
  carpet.receiveShadow = true;
  group.add(carpet);
  }
  // 冥王の城（theme 'keep'）：入口通路から最初の部屋の魔法陣の手前までの細い絨毯（画質 high。奥へ向かう線を作る）
  if (cp && def.theme === 'keep') {
    const z0 = b.maxZ - 1;
    const z1 = def.bosses[0].z + 8.6 + 1.5;
    const hq = qualityGroup(ctx, 'high');
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.8, z0 - z1), ctx.mat(C.carpet, null, 'carpet'));
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.016, (z0 + z1) / 2);
    runner.receiveShadow = true;
    hq.add(runner);
  }
  if (def.deco === 'lava') {
    buildLavaDeco(ctx, b);
    buildLavaExtras(ctx, b, def.solids); // 床の光る割れ目・岩盤の上の尖った岩・溶岩の滝・横の火山（world/lava_deco.js）
  } else if (def.deco === 'space') buildSpaceDeco(ctx, b);
  else if (def.deco === 'sky') buildSkyDeco(ctx, b);
  else if (def.outdoor) buildOutdoorDeco(ctx, b);
  buildRealmDeco(ctx, b, def.theme); // 蒼海・宇宙・天空・機械・冥界の目印の飾り（画質 high。world/realm_deco.js）

  // ボスの魔法陣（ボスごとの色）
  const circles = [];
  def.bosses.forEach((bd, i) => {
    const mm = ctx.mat(bd.circle, { emissive: bd.circle, emissiveIntensity: 0.8 }, 'circle');
    const k = i === def.bosses.length - 1 ? def.big || 1 : 1; // 広い最後の部屋は魔法陣も大きく
    const outer = new THREE.Mesh(new THREE.RingGeometry(8 * k, 8.6 * k, 40), mm);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(bd.x, 0.02, bd.z);
    const inner = new THREE.Mesh(new THREE.RingGeometry(4 * k, 4.3 * k, 6), mm);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(bd.x, 0.02, bd.z);
    group.add(outer, inner);
    circles.push(inner);
    ctx.extra.glows.push({ kind: 'circle', x: bd.x, y: 0.02, z: bd.z, color: bd.circle, w: 0, d: 0, r: 8.6 * k });
  });
  ctx.updaters.push((dt) => {
    for (const c of circles) c.rotation.z += dt * 0.4;
  });

  // 仕切り壁と扉。extra.doors[i](open, instant) で開け閉め
  const extra = ctx.extra;
  extra.doors = def.doors.map((dv, i) => {
    const segW = b.maxX - dv.gap;
    if (i > 0) {
      // 入口の仕切り（i=0）は通路の岩盤がふさいでいるので、扉の上の梁だけ
      ctx.box(-(dv.gap + segW / 2), 0, dv.z, segW, H, 1, WALL, { collide: true, role: 'wall' });
      ctx.box(dv.gap + segW / 2, 0, dv.z, segW, H, 1, WALL, { collide: true, role: 'wall' });
    } else {
      ctx.box(-(dv.gap + 1), 0, dv.z, 2, H, 1, WALL, { collide: true, role: 'wall' });
      ctx.box(dv.gap + 1, 0, dv.z, 2, H, 1, WALL, { collide: true, role: 'wall' });
    }
    // 扉の高さは壁より低く（屋外の低い崖でも崩れない）。上に余りがあれば梁でふさぐ
    const DH = Math.min(4.6, H - 0.3);
    if (H - DH > 0.05) ctx.box(0, DH, dv.z, dv.gap * 2, H - DH, 1, WALL, { role: 'wall' });
    const door = ctx.box(0, 0, dv.z, dv.gap * 2, DH, 0.6, def.outdoor ? C.doorOutdoor : C.door, { matOpts: { metalness: def.outdoor ? 0 : 0.4 }, role: 'door' });
    const col = { minX: -dv.gap, maxX: dv.gap, minZ: dv.z - 0.5, maxZ: dv.z + 0.5 };
    ctx.colliders.push(col);
    const st = { target: i === 0 ? 1 : 0, t: i === 0 ? 1 : 0 };
    col.off = i === 0;
    door.position.y = DH / 2 - st.t * (DH - 0.1);
    ctx.updaters.push((dt) => {
      st.t += Math.sign(st.target - st.t) * Math.min(Math.abs(st.target - st.t), dt * 0.8);
      door.position.y = DH / 2 - st.t * (DH - 0.1);
    });
    return (open, instant = false) => {
      st.target = open ? 1 : 0;
      if (instant) st.t = st.target;
      col.off = open;
    };
  });
  // 扉の枠（画質 high。見た目だけ）
  dressDoors(ctx, def.doors, H, C);

  // 松明（炎の形はここ、光と揺らぎは lighting/torch.js。影は落とさない）
  const flameMat = ctx.mat(C.flame, { emissive: C.flameGlow, emissiveIntensity: 2 }, 'flame');
  const torchLights = createTorchLights(ctx, 'castle');
  const flames = [];
  const fGeo = def.torches.length ? flameGeo() : null; // 松明が無いエリアでは作らない
  torchStands(ctx, def.torches, C.torchPost); // 台・柱・皿（world/castle_dress.js。全部の松明を1回で描く）
  for (const [x, z] of def.torches) {
    const f = new THREE.Mesh(fGeo, flameMat);
    f.position.set(x, 2.28, z);
    group.add(f);
    flames.push({ f, p: torchLights.add(x, 2.8, z) }); // 光を足して、同じ揺らぎの位相で炎も揺らす
    ctx.extra.glows.push({ kind: 'torch', x, y: 2.45, z, color: C.flameGlow, w: 0, d: 0, r: 0.22 });
  }
  ctx.updaters.push((dt, t) => {
    for (const o of flames) o.f.scale.y = 1 + Math.sin(t * 12 + o.p) * 0.2;
  });
}

/**
 * 屋外：囲いの外側に木と岩を並べる（当たり判定なし。広さは変えない）。
 * 画質 high は world/field_deco.js の作り込んだ景色、low はここの軽い円すいの木と岩
 */
function buildOutdoorDeco(ctx, b) {
  const lo = buildFieldDeco(ctx, b, ctx.def.theme) ? qualityGroup(ctx, 'low') : ctx.group;
  const trees = [];
  const rocks = [];
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let z = b.minZ - 6; z < b.maxZ + 6; z += 3.2) {
    for (const side of [-1, 1]) {
      const x = side * (b.maxX + 3 + rnd() * 9);
      trees.push({ x, z: z + rnd() * 2, s: 1.2 + rnd() * 1.4, ry: rnd() * 6 });
      if (rnd() < 0.4) rocks.push({ x: side * (b.maxX + 1.5 + rnd() * 3), z: z + rnd() * 3, s: 0.8 + rnd() * 1.2, ry: rnd() * 6 });
    }
  }
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2, 6);
  trunk.translate(0, 1, 0);
  const leaves = new THREE.ConeGeometry(1.6, 3.6, 7);
  leaves.translate(0, 3.4, 0);
  lo.add(ctx.instanced(trunk, ctx.mat(0x6d4c41, null, 'trunk'), trees, { cast: true }));
  lo.add(ctx.instanced(leaves, ctx.mat(0x2e7d32, null, 'leaf'), trees, { cast: true }));
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  lo.add(ctx.instanced(rockGeo, ctx.mat(0x9e9e9e, null, 'rock'), rocks, { cast: true }));
}

/** 火山：囲いの外に黒い岩と、光る溶岩の流れ（当たり判定なし） */
function buildLavaDeco(ctx, b) {
  const rocks = [];
  let seed = 777;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let z = b.minZ - 8; z < b.maxZ + 8; z += 3) {
    for (const side of [-1, 1]) {
      rocks.push({ x: side * (b.maxX + 2 + rnd() * 12), z: z + rnd() * 2, s: 0.8 + rnd() * 2.2, sy: 0.6 + rnd() * 1.6, ry: rnd() * 6 });
    }
  }
  ctx.instanced(new THREE.DodecahedronGeometry(1, 0), ctx.mat(0x2b1d1a, null, 'lavaRock'), rocks, { cast: true });
  // 溶岩の川（囲いの外の左右）
  const lavaMat = ctx.mat(0xff5722, { emissive: 0xff3d00, emissiveIntensity: 1.6 }, 'lava');
  for (const side of [-1, 1]) {
    const len = b.maxZ - b.minZ + 20;
    const river = new THREE.Mesh(new THREE.PlaneGeometry(6, len), lavaMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(side * (b.maxX + 9), 0.03, (b.minZ + b.maxZ) / 2);
    ctx.group.add(river);
    ctx.extra.glows.push({ kind: 'lava', x: side * (b.maxX + 9), y: 0.03, z: (b.minZ + b.maxZ) / 2, color: 0xff3d00, w: 6, d: len, r: 0 });
  }
  // 遠くの火山（円すい）
  const cone = new THREE.ConeGeometry(30, 40, 9);
  cone.translate(0, 20, 0);
  const volcano = new THREE.Mesh(cone, ctx.mat(0x3e2723, null, 'volcano'));
  volcano.position.set(0, 0, b.minZ - 70);
  ctx.group.add(volcano);
  const glowCap = new THREE.Mesh(new THREE.ConeGeometry(8, 6, 9), ctx.mat(0xff6d00, { emissive: 0xff3d00, emissiveIntensity: 2 }, 'volcanoGlow'));
  glowCap.position.set(0, 38, b.minZ - 70);
  ctx.group.add(glowCap);
  ctx.extra.glows.push({ kind: 'volcano', x: 0, y: 38, z: b.minZ - 70, color: 0xff3d00, w: 0, d: 0, r: 8 });
}

/** 宇宙：星空（点）と、囲いの外に浮かぶ光る結晶 */
function buildSpaceDeco(ctx, b) {
  let seed = 4242;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = 1800;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const e = rnd() * 1.4 + 0.05;
    const r = 300;
    pos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, (b.minZ + b.maxZ) / 2 + Math.sin(a) * Math.cos(e) * r], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
  ctx.group.add(stars);
  ctx.extraDispose.push(() => {
    g.dispose();
    stars.material.dispose();
  });
  const crystals = [];
  for (let z = b.minZ - 8; z < b.maxZ + 8; z += 5) {
    for (const side of [-1, 1]) crystals.push({ x: side * (b.maxX + 3 + rnd() * 14), y: 1 + rnd() * 6, z: z + rnd() * 3, s: 0.6 + rnd() * 1.6, sy: 1.5 + rnd(), ry: rnd() * 6 });
  }
  ctx.instanced(new THREE.OctahedronGeometry(1, 0), ctx.mat(0x7c4dff, { emissive: 0x651fff, emissiveIntensity: 1.2 }, 'crystal'), crystals, { cast: false });
  for (const c of crystals) ctx.extra.glows.push({ kind: 'crystal', x: c.x, y: c.y, z: c.z, color: 0x651fff, w: 0, d: 0, r: c.s });
  // 遠くの惑星
  const planet = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), ctx.mat(0x5e35b1, { emissive: 0x311b92, emissiveIntensity: 0.6, fog: false }, 'planet'));
  planet.position.set(-120, 70, b.minZ - 120);
  ctx.group.add(planet);
}

/** 天空：囲いの外に雲の塊（白い球の集まり）と、遠くに浮かぶ島 */
function buildSkyDeco(ctx, b) {
  let seed = 9090;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const puffs = [];
  for (let z = b.minZ - 20; z < b.maxZ + 20; z += 9) {
    for (const side of [-1, 1]) {
      const cx = side * (b.maxX + 8 + rnd() * 30);
      const cy = -2 + rnd() * 6;
      for (let i = 0; i < 4; i++) puffs.push({ x: cx + (rnd() - 0.5) * 10, y: cy + rnd() * 2, z: z + (rnd() - 0.5) * 8, s: 3 + rnd() * 4, sy: 0.6, ry: 0 });
    }
  }
  ctx.instanced(new THREE.IcosahedronGeometry(1, 1), ctx.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.25 }, 'cloud'), puffs, { cast: false });
  // 遠くに浮かぶ島（逆さの円すい＋草の上面）
  const isles = [[-140, 30, b.minZ - 60, 22], [150, 20, (b.minZ + b.maxZ) / 2, 18], [-120, 10, b.maxZ - 40, 14]];
  for (const [x, y, z, r] of isles) {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.6, 8), ctx.mat(0x8d6e63, null, 'isleRock'));
    rock.rotation.x = Math.PI;
    rock.position.set(x, y - r * 0.8, z);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.2, 8), ctx.mat(0x7cb342, null, 'isleTop'));
    top.position.set(x, y, z);
    ctx.group.add(rock, top);
  }
}
