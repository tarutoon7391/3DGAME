// エリアの共通組み立て：地面・ゲート・看板・破棄（W3 ワールド担当）
// エリア固有の形は maze.js（1-1・1-2）/ dungeon.js（1-3）/ castle.js（ステージ2〜12）が ctx に追加する
// 材質は materials/world_mats.js（W2）、当たり判定の計算は world/collision.js（ロジック・凍結）
// ctx.box / ctx.mat には「何の面か」を role で渡す（質感担当が面ごとに質感を変えるための目印。一覧は docs/visual-plan.md）
import * as THREE from 'three';
import { AREAS } from '../data/areas.js';
import { SIGNS } from '../data/dialogs.js';
import { createWorldMats } from '../materials/world_mats.js';
import { buildMaze } from './maze.js';
import { buildDungeon } from './dungeon.js';
import { buildCastle } from './castle.js';
import { createCollision } from './collision.js';
import { merge, qualityGroup } from './kit.js';

/**
 * エリアを作って scene に追加する。
 * @returns world：collide / blocked / update / dispose と、interactables・colliders などのデータ
 */
export function createWorld(areaId, game) {
  const def = AREAS[areaId];
  const group = new THREE.Group();
  const mats = createWorldMats({ id: areaId, def });
  const ctx = {
    id: areaId,
    def,
    game,
    group,
    colliders: [], // { minX, maxX, minZ, maxZ, off?, low? }  low は低い障害物（カメラは通す）
    interactables: [], // { x, z, r, label, action(game), active }
    updaters: [], // (dt, time) => void
    gates: [], // { ...gateDef, portalMat }
    // エリア固有の状態（ダンジョンの扉・迷路の結界など）。glows は光る物の一覧（W1 の照り返し・W4 の火の粉などが読む。docs/visual-plan.md §3）
    //   { kind, x, y, z, color, w, d, r }：w・d は広がりのある物の幅と奥行き、r は半径（無いものは 0）
    extra: { glows: [] },
    extraDispose: [], // エリア破棄時に呼ぶ後片付け
    /** エリア内で使い回す material（materials/world_mats.js。dispose はエリア破棄時にまとめて）。role は何の面か */
    mat: mats.mat,
    /** 箱を置く（中心 x,z、底面 y）。collide で当たり判定を追加。role は何の面か（材質に渡す） */
    box(x, y, z, w, h, d, color, { collide = false, cast = true, receive = true, low = false, matOpts = null, role = null } = {}) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ctx.mat(color, matOpts, role));
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      if (collide) ctx.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, low });
      return mesh;
    },
    /** 同じ形を大量に置く（InstancedMesh）。items: [{x,y,z,s,ry,sy}] */
    instanced(geometry, material, items, { cast = true, receive = false } = {}) {
      const im = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
      const o = new THREE.Object3D();
      items.forEach((it, i) => {
        o.position.set(it.x, it.y ?? 0, it.z);
        o.rotation.set(0, it.ry ?? 0, 0);
        const s = it.s ?? 1;
        o.scale.set(s, s * (it.sy ?? 1), s);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.count = items.length;
      im.castShadow = cast;
      im.receiveShadow = receive;
      group.add(im);
      return im;
    },
  };

  buildGround(ctx);
  if (def.maze) buildMaze(ctx);
  else if (def.castle) buildCastle(ctx);
  else buildDungeon(ctx);
  (def.gates || []).forEach((g) => buildGate(ctx, g));
  (def.signs || []).forEach((s) => buildSign(ctx, s.x === undefined ? { ...s, x: def.spawn.x + s.dx, z: def.spawn.z + s.dz } : s));

  game.scene.add(group);
  // 当たり判定（world/collision.js）。組み立てが全部終わった後に1回だけ作る（後から足した当たり判定は効かない）
  const { collide, blocked, sight } = createCollision(def.bounds, ctx.colliders);

  function update(dt, time) {
    for (const u of ctx.updaters) u(dt, time);
  }

  function dispose() {
    game.scene.remove(group);
    const geos = new Set();
    (function walk(o) {
      if (o.userData.keep) return; // 共有キャッシュを使うモデル（NPC など）
      if (o.geometry) geos.add(o.geometry);
      if (o.isInstancedMesh) o.dispose(); // インスタンス行列のバッファも解放
      if (o.isLight && o.shadow?.map) o.shadow.map.dispose();
      o.children.forEach(walk);
    })(group);
    geos.forEach((g) => g.dispose());
    mats.dispose();
    ctx.extraDispose.forEach((fn) => fn());
  }

  return {
    id: areaId,
    def,
    group,
    colliders: ctx.colliders,
    interactables: ctx.interactables,
    gates: ctx.gates,
    extra: ctx.extra,
    wallH: def.wallH ?? 6,
    collide,
    blocked,
    sight,
    update,
    dispose,
  };
}

function buildGround(ctx) {
  const { def, group } = ctx;
  const b = def.bounds;
  const w = b.maxX - b.minX + 80;
  const d = b.maxZ - b.minZ + 80;
  const g = new THREE.PlaneGeometry(w, d, 1, 1);
  const ground = new THREE.Mesh(g, ctx.mat(def.ground, null, 'ground'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  ground.receiveShadow = true;
  group.add(ground);
}

function buildGate(ctx, g) {
  const dark = ctx.def.dark;
  const stone = dark ? 0x5d5866 : 0x9e9e9e;
  const w = 4.4;
  ctx.box(g.x - w / 2, 0, g.z, 0.8, 4.2, 0.8, stone, { collide: true, role: 'gateStone' });
  ctx.box(g.x + w / 2, 0, g.z, 0.8, 4.2, 0.8, stone, { collide: true, role: 'gateStone' });
  ctx.box(g.x, 4.2, g.z, w + 1.4, 0.7, 1, stone, { role: 'gateStone' });
  const portalMat = new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.8, 4.1), portalMat);
  portal.position.set(g.x, 2.05, g.z);
  ctx.group.add(portal);
  ctx.extraDispose.push(() => portalMat.dispose());
  // ゲート名の光る足元
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 24), portalMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(g.x, 0.03, g.z);
  ctx.group.add(ring);
  const gate = { ...g, portalMat, portal };
  ctx.gates.push(gate);
  ctx.extra.glows.push({ kind: 'portal', x: g.x, y: 2.05, z: g.z, color: 0x4fc3f7, w: w - 0.8, d: 0, r: 0 });
  ctx.updaters.push((dt, t) => {
    portalMat.opacity = 0.3 + Math.sin(t * 3) * 0.12;
  });
}

function buildSign(ctx, s) {
  ctx.box(s.x, 0, s.z, 0.15, 1.2, 0.15, 0x6d4c41, { collide: true, low: true, role: 'signPost' });
  ctx.box(s.x, 1.0, s.z, 1.2, 0.6, 0.1, 0xa1887f, { role: 'signBoard' });
  // 板の枠（画質 high。見た目だけで、当たり判定は上の柱のまま）。4本の棒を1つの形にまとめる
  const frame = merge([
    new THREE.BoxGeometry(1.32, 0.08, 0.14).translate(0, 1.0, 0),
    new THREE.BoxGeometry(1.32, 0.08, 0.14).translate(0, 1.64, 0),
    new THREE.BoxGeometry(0.08, 0.72, 0.14).translate(-0.63, 1.32, 0),
    new THREE.BoxGeometry(0.08, 0.72, 0.14).translate(0.63, 1.32, 0),
  ]);
  const fm = new THREE.Mesh(frame, ctx.mat(0x5d4037, null, 'signPost'));
  fm.position.set(s.x, 0, s.z);
  fm.castShadow = true;
  qualityGroup(ctx, 'high').add(fm);
  ctx.interactables.push({
    x: s.x, z: s.z, r: 2, label: '調べる', active: true,
    action: (game) => game.ui.dialog.talk('看板', SIGNS[s.key]),
  });
}
