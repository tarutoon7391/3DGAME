// 雑魚の形（W2 キャラ担当）：スライム・イノシシ・ゴーレム・ゴブリン・骸骨・魔術師
// models.js の makeEnemyModel から呼ぶ。戻り値の部品（group・root・body・legs・armL・armR・legL・legR）は今までと同じ。
// bm は個体ごとの材質（被弾・予備動作の発光をロジックが毎フレーム書く。質感は ENEMY_LOOK）。
// 画質 low は今までと同じ部品だけ（描く回数と三角形を増やさない）。high は形を作り込み、小物を足す（小さな小物は影を落とさない）
import * as THREE from 'three';
import { mat, part, rbox, box, sphere, cone, cyl, geo, humanoid } from '../models.js';
import { isHigh } from '../quality.js';
import { domeGeometry } from './char_shapes.js';
import { wizardHatGeometry, bandGeometry, sleeveGeometry, cuffGeometry } from './char_gear.js';

/** 雑魚ごとの体の材質（ownMat の extra）。色は data/enemies.js の color */
export const ENEMY_LOOK = {
  slime: { surface: { kind: 'gel' }, roughness: 0.16, flatShading: false },
  boar: { surface: { kind: 'fur' }, flatShading: false }, // 丸い胴はなめらかな陰影（箱の部品は面ごとの法線なので角は残る）
  golem: { surface: { kind: 'stone', top: [0x5f7f3c, 0.55] } }, // 上を向いた面に苔
  goblin: { surface: { kind: 'skin', tint: 0x4f6b2a, tintAmt: 0.35 } },
  skeleton: { surface: { kind: 'bone', tint: 0xb8a074, tintAmt: 0.45 }, roughness: 0.6 },
  // 画質 high は帽子・袖がなめらかな形（箱の部品は面ごとの法線なので角は残る）。low は今までどおり面ごとの陰影
  get mage() {
    return { surface: { kind: 'drape' }, flatShading: !isHigh() };
  },
};

function pivot(parent, x, y, z) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.order = 'YXZ';
  parent.add(p);
  return p;
}
/** 影を落とさない小物 */
const bit = (g, m, x, y, z, parent) => {
  const o = part(g, m, x, y, z, parent);
  o.castShadow = false;
  return o;
};
const dark = () => mat(0x15131a, { surface: null, roughness: 0.4 });
const rust = (c = 0x5c544c) => mat(c, { metalness: 0.5, roughness: 0.6, surface: { kind: 'metal', tint: 0x7a4422, tintAmt: 0.75 } });
const wood = (c = 0x5d4037) => mat(c, { surface: { kind: 'wood' } });

// ---------------- スライム ----------------
export function slime(bm) {
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  if (!isHigh()) {
    const body = part(sphere(0.6, 10, 7), bm, 0, 0.45, 0, root);
    body.scale.set(1, 0.75, 1);
    const em = mat(0x111111);
    part(box(0.1, 0.16, 0.05), em, -0.18, 0.6, 0.5, root);
    part(box(0.1, 0.16, 0.05), em, 0.18, 0.6, 0.5, root);
    return { group, root, body };
  }
  const body = part(sphere(0.6, 22, 14), bm, 0, 0.45, 0, root);
  body.scale.set(1, 0.75, 1);
  const foot = part(sphere(0.62, 22, 8), bm, 0, 0.14, 0, root); // 地面に広がるすそ
  foot.scale.set(1.13, 0.3, 1.13);
  part(cone(0.13, 0.24, 14), bm, 0, 0.93, -0.06, root).rotation.x = -0.35; // 頭のしずく
  const em = dark();
  const hl = mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 });
  for (const s of [-1, 1]) {
    const e = bit(sphere(0.08, 12, 8), em, s * 0.18, 0.6, 0.525, root);
    e.scale.set(0.8, 1.2, 0.5);
    bit(sphere(0.026, 6, 4), hl, s * 0.18 + 0.025, 0.64, 0.562, root); // 目の光
  }
  bit(rbox(0.13, 0.028, 0.03, 0.008), em, 0, 0.47, 0.592, root); // 口
  return { group, root, body };
}

// ---------------- イノシシ ----------------
export function boar(bm) {
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  const legs = [];
  if (!isHigh()) {
    part(box(0.95, 0.75, 1.5), bm, 0, 0.85, 0, root);
    part(box(0.7, 0.6, 0.55), bm, 0, 0.85, 0.95, root);
    part(box(0.35, 0.28, 0.2), mat(0x5d4037), 0, 0.75, 1.3, root);
    const tusk = mat(0xfff8e1);
    part(box(0.08, 0.3, 0.08), tusk, -0.22, 0.75, 1.3, root).rotation.x = -0.5;
    part(box(0.08, 0.3, 0.08), tusk, 0.22, 0.75, 1.3, root).rotation.x = -0.5;
    part(box(0.1, 0.08, 0.04), mat(0xff1744), -0.2, 1.0, 1.23, root);
    part(box(0.1, 0.08, 0.04), mat(0xff1744), 0.2, 1.0, 1.23, root);
    part(box(0.5, 0.15, 0.9), mat(0x3e2723), 0, 1.28, -0.1, root); // たてがみ
    for (const [x, z] of [[-0.3, 0.5], [0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]]) {
      const p = pivot(root, x, 0.5, z);
      part(box(0.2, 0.5, 0.2), mat(0x4e342e), 0, -0.25, 0, p);
      legs.push(p);
    }
    return { group, root, legs };
  }
  // 胴：丸い胴に、肩の盛り上がり（毛皮のなめらかな陰影。箱の角を見せない）
  part(geo('boar_body', () => domeGeometry(0.48, 0.38, 0.8, 1, 18, 12)), bm, 0, 0.87, -0.04, root);
  part(geo('boar_hump', () => domeGeometry(0.44, 0.4, 0.42, 1, 16, 10)), bm, 0, 0.98, 0.4, root);
  // 頭：鼻先へ細くなる
  part(rbox(0.68, 0.55, 0.6, 0.1, [0.78, 0.8], [1, 1]), bm, 0, 0.86, 0.95, root).rotation.x = Math.PI / 2;
  const snoutM = mat(0x6d4a3a, { surface: { kind: 'skin' } });
  const sn = part(cyl(0.16, 0.18, 0.2, 12), snoutM, 0, 0.76, 1.3, root);
  sn.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) bit(rbox(0.05, 0.07, 0.02, 0.008), dark(), s * 0.06, 0.77, 1.405, root); // 鼻の穴
  const tusk = mat(0xf3ead0, { surface: { kind: 'bone' }, roughness: 0.45 });
  for (const s of [-1, 1]) {
    const t1 = part(rbox(0.07, 0.18, 0.07, 0.015), tusk, s * 0.2, 0.7, 1.28, root);
    t1.rotation.set(0.4, 0, s * -0.25);
    const t2 = bit(cone(0.035, 0.16, 6), tusk, s * 0.24, 0.84, 1.36, root); // 上へ反った先
    t2.rotation.set(-0.35, 0, s * -0.45);
    const ear = part(cone(0.09, 0.2, 5), bm, s * 0.25, 1.17, 0.82, root);
    ear.rotation.set(-0.3, 0, s * -0.5);
    bit(rbox(0.09, 0.06, 0.03, 0.01), mat(0xff1744, { emissive: 0xff1744, emissiveIntensity: 0.5 }), s * 0.2, 1.0, 1.205, root); // 目
  }
  // 背中の剛毛（頭の後ろから腰へ）とたてがみの下地
  const mane = mat(0x3e2723, { surface: { kind: 'fur' } });
  part(rbox(0.42, 0.12, 0.95, 0.04), mane, 0, 1.27, -0.05, root);
  for (let i = 0; i < 7; i++) {
    const z = 0.58 - i * 0.17;
    const c = bit(cone(0.08, 0.26 - Math.abs(i - 2) * 0.025, 4), mane, (i % 2 ? 0.05 : -0.05), 1.39, z, root);
    c.rotation.set(-0.55, 0, i % 2 ? -0.2 : 0.2);
  }
  // しっぽ（細い先に毛の房）
  const tail = bit(cyl(0.025, 0.035, 0.3, 5), bm, 0, 0.95, -0.82, root);
  tail.rotation.x = -0.6;
  bit(cone(0.06, 0.12, 5), mane, 0, 0.84, -0.94, root).rotation.x = Math.PI + 0.6;
  // 脚とひづめ
  const legM = mat(0x4e342e, { surface: { kind: 'fur' } });
  const hoof = mat(0x2a1d16, { surface: { kind: 'bone' }, roughness: 0.5 });
  for (const [x, z] of [[-0.3, 0.5], [0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]]) {
    const p = pivot(root, x, 0.5, z);
    part(rbox(0.2, 0.5, 0.2, 0.04, [1.15, 1.1], [0.85, 0.9]), legM, 0, -0.25, 0, p);
    part(rbox(0.25, 0.3, 0.27, 0.06, [0.9, 0.9], [1, 1]), bm, 0, 0.12, 0, p); // もも（丸い胴の下へつなぐ）
    part(rbox(0.19, 0.1, 0.23, 0.03), hoof, 0, -0.46, 0.02, p);
    legs.push(p);
  }
  return { group, root, legs };
}

// ---------------- ゴーレム ----------------
export function golem(bm) {
  const hi = isHigh();
  const legM = hi ? mat(0x546e7a, { surface: { kind: 'stone', top: [0x5f7f3c, 0.4] } }) : null;
  const h = humanoid({ clothMat: bm, skinMat: bm, pants: 0x546e7a, eye: 0xff6d00, face: false, pantsMat: legM });
  h.group.scale.setScalar(1.55);
  if (!hi) {
    part(box(0.95, 0.35, 0.55), bm, 0, 1.62, 0, h.root); // 肩の岩
    part(box(0.3, 0.3, 0.3), bm, 0, -0.75, 0, h.armL);
    part(box(0.3, 0.3, 0.3), bm, 0, -0.75, 0, h.armR);
    return h;
  }
  // 肩と背中の岩（面取りを大きくして丸い岩に）・こぶし
  part(rbox(0.98, 0.36, 0.58, 0.1, [0.85, 0.9], [1, 1]), bm, 0, 1.62, 0, h.root);
  for (const [x, y, z, s, r] of [[-0.3, 1.78, -0.12, 0.3, 0.4], [0.28, 1.76, -0.08, 0.26, -0.3], [0.02, 1.45, -0.27, 0.34, 0.15], [-0.16, 1.1, -0.24, 0.24, -0.5]]) {
    const rk = part(rbox(s, s * 0.8, s * 0.9, s * 0.28), bm, x, y, z, h.root);
    rk.rotation.set(r, r * 0.7, r * 0.4);
  }
  for (const a of [h.armL, h.armR]) {
    part(rbox(0.36, 0.34, 0.36, 0.1), bm, 0, -0.76, 0, a);
    part(rbox(0.28, 0.2, 0.3, 0.07), bm, 0, 0.06, 0, a).rotation.z = 0.3; // 肩のこぶ
  }
  // 眉の岩・胸の光る核
  part(rbox(0.52, 0.1, 0.12, 0.03), bm, 0, 1.99, 0.22, h.root);
  const core = mat(0xffab40, { emissive: 0xff6d00, emissiveIntensity: 1.1 });
  bit(rbox(0.15, 0.15, 0.04, 0.02), core, 0, 1.3, 0.215, h.root).rotation.z = Math.PI / 4;
  return h;
}

// ---------------- ゴブリン ----------------
export function goblin(bm) {
  const hi = isHigh();
  const tunic = mat(0x6d4c41, { surface: { kind: 'leather' } });
  const h = humanoid({ clothMat: hi ? tunic : mat(0x6d4c41), skinMat: bm, pants: 0x4e342e, eye: 0xffeb3b, face: false });
  h.group.scale.setScalar(0.78);
  if (!hi) {
    part(cone(0.1, 0.35, 4), bm, -0.3, 1.95, 0, h.root).rotation.z = 1.2; // 耳
    part(cone(0.1, 0.35, 4), bm, 0.3, 1.95, 0, h.root).rotation.z = -1.2;
    const bow = part(box(0.06, 1.1, 0.08), mat(0x6d4c41), 0, -0.7, 0.12, h.armL);
    bow.rotation.x = 0.1;
    h.armL.rotation.x = -1.2;
    return h;
  }
  // 長くたれた耳・とがった鼻・牙
  for (const s of [-1, 1]) {
    const ear = part(cone(0.11, 0.46, 5), bm, s * 0.36, 1.93, -0.02, h.root);
    ear.rotation.set(0.15, 0, s * -1.25);
    bit(rbox(0.04, 0.05, 0.02, 0.005), mat(0xfff3d6, { surface: null }), s * 0.07, 1.69, 0.262, h.root); // 牙
  }
  const nose = part(cone(0.07, 0.2, 5), bm, 0, 1.8, 0.33, h.root);
  nose.rotation.x = Math.PI / 2 - 0.25;
  bit(rbox(0.2, 0.03, 0.02, 0.008), dark(), 0, 1.7, 0.255, h.root); // 口
  part(rbox(0.5, 0.06, 0.12, 0.02), bm, 0, 1.98, 0.21, h.root); // 眉のでっぱり
  // 頭巾（ぼろ布）・腰の縄・腰布
  const rag = mat(0x4a3b2a, { surface: { kind: 'drape' } });
  part(rbox(0.54, 0.16, 0.54, 0.05, [0.85, 0.85], [1, 1]), rag, 0, 2.13, -0.02, h.root);
  part(rbox(0.54, 0.3, 0.1, 0.03), rag, 0, 1.95, -0.24, h.root);
  part(rbox(0.74, 0.07, 0.46, 0.02), mat(0x8d7a55, { surface: { kind: 'cloth' } }), 0, 0.95, 0, h.root); // 腰の縄
  for (const z of [0.235, -0.235]) part(rbox(0.36, 0.34, 0.03, 0.01, [1, 1], [1.15, 1]), rag, 0, 0.76, z, h.root);
  // 背中の矢筒と矢羽
  const q = part(cyl(0.09, 0.08, 0.6, 8), mat(0x5a3a22, { surface: { kind: 'leather' } }), 0.1, 1.25, -0.3, h.root);
  q.rotation.z = -0.3;
  for (const [x, z] of [[-0.03, 0], [0.03, 0.03], [0, -0.03]]) bit(rbox(0.03, 0.14, 0.06, 0.008), mat(0xe8e0d0), x, 0.36, z, q);
  // はだしの足
  for (const l of [h.legL, h.legR]) part(rbox(0.2, 0.09, 0.32, 0.03, [0.9, 0.9], [1, 1]), bm, 0, -0.79, 0.08, l);
  // 弓（左手）：上下の弓幹が前へ反り、弦を張る
  const bowM = wood(0x6d4c41);
  const bow = new THREE.Group();
  bow.position.set(0, -0.7, 0.12);
  bow.rotation.x = 0.1;
  h.armL.add(bow);
  part(rbox(0.07, 0.24, 0.08, 0.015), mat(0x3a2a1a, { surface: { kind: 'leather' } }), 0, 0, 0, bow); // 握り
  for (const s of [-1, 1]) {
    const limb = part(rbox(0.05, 0.48, 0.06, 0.012, s > 0 ? [0.6, 0.7] : [1, 1], s > 0 ? [1, 1] : [0.6, 0.7]), bowM, 0, s * 0.33, 0.06, bow);
    limb.rotation.x = s * 0.3;
  }
  bit(box(0.012, 1.04, 0.012), mat(0xe8e0cc, { surface: null }), 0, 0, -0.02, bow); // 弦
  h.armL.rotation.x = -1.2;
  return h;
}

// ---------------- 骸骨 ----------------
/** 肋骨（前が開いた輪の一部）。重ねて胸郭にする */
const ribGeo = () => geo('enemy_rib', () => new THREE.TorusGeometry(0.24, 0.032, 5, 14, Math.PI * 1.62).rotateX(Math.PI / 2).rotateY(4.12));

export function skeleton(bm) {
  const hi = isHigh();
  const h = humanoid({ clothMat: bm, skinMat: bm, pants: 0xd7d3c0, eye: 0xff1744, face: false, pantsMat: hi ? bm : null });
  if (!hi) {
    part(box(0.66, 0.14, 0.5), mat(0x424242), 0, 1.56, 0, h.root); // 肩当て
    const sword = part(box(0.08, 1.1, 0.14), mat(0x9e9e9e), 0, -1.2, 0, h.armR);
    sword.castShadow = true;
    part(box(0.07, 0.6, 0.5), mat(0x5d4037), -0.15, -0.4, 0.05, h.armL); // 木の盾
    h.armR.rotation.x = -0.6;
    return h;
  }
  // 胴は背骨に細め、肋骨と骨盤を足す
  h.torso.scale.set(0.24, 1, 0.42);
  h.torso.position.z = -0.12;
  [[1.45, 1], [1.33, 0.97], [1.21, 0.9], [1.09, 0.8]].forEach(([y, s]) => {
    const r = part(ribGeo(), bm, 0, y, -0.02, h.root);
    r.scale.set(s * 1.25, 1, s * 0.85);
  });
  part(rbox(0.48, 0.14, 0.28, 0.05, [1, 1], [0.8, 0.9]), bm, 0, 0.86, -0.02, h.root); // 骨盤
  // 頭がい骨：目のくぼみ・鼻の穴・あご・歯
  const hole = dark();
  for (const s of [-1, 1]) bit(rbox(0.14, 0.13, 0.02, 0.02), hole, s * 0.12, 1.875, 0.253, h.root);
  bit(cone(0.045, 0.08, 3), hole, 0, 1.76, 0.255, h.root).rotation.z = Math.PI;
  part(rbox(0.4, 0.12, 0.4, 0.04), bm, 0, 1.6, 0.03, h.root); // あご
  bit(rbox(0.3, 0.05, 0.02, 0.008), mat(0xefe8d0, { surface: { kind: 'bone' } }), 0, 1.665, 0.255, h.root); // 歯
  for (const x of [-0.1, -0.035, 0.035, 0.1]) bit(box(0.01, 0.05, 0.022), hole, x, 1.665, 0.256, h.root);
  // 腕と脚は細い骨にして、関節のこぶを足す
  for (const a of [h.armL, h.armR]) {
    a.children[0].scale.set(0.42, 1, 0.42);
    bit(sphere(0.065, 8, 6), bm, 0, -0.32, 0, a);
  }
  for (const l of [h.legL, h.legR]) {
    l.children[0].scale.set(0.42, 1, 0.42);
    bit(sphere(0.07, 8, 6), bm, 0, -0.42, 0.01, l);
    part(rbox(0.13, 0.06, 0.26, 0.02), bm, 0, -0.8, 0.06, l); // 足の骨
  }
  // さびた肩当て・腰のぼろ布
  const iron = rust();
  part(rbox(0.36, 0.14, 0.4, 0.04, [0.8, 0.85], [1, 1]), iron, -0.36, 1.58, 0, h.root);
  part(rbox(0.66, 0.07, 0.44, 0.02), iron, 0, 1.53, 0, h.root);
  const rag = mat(0x5a2e2a, { surface: { kind: 'drape' } });
  part(rbox(0.28, 0.34, 0.03, 0.01, [1, 1], [1.2, 1]), rag, -0.06, 0.66, 0.15, h.root).rotation.z = 0.08;
  part(rbox(0.32, 0.3, 0.03, 0.01, [1, 1], [1.2, 1]), rag, 0.04, 0.68, -0.17, h.root).rotation.z = -0.06;
  // さびた剣（右手）
  const blade = rust(0x8f8a84);
  const sword = part(rbox(0.08, 1.1, 0.14, 0.02, [0.5, 0.6], [1, 1]), blade, 0, -1.2, 0, h.armR);
  sword.castShadow = true;
  part(rbox(0.1, 0.06, 0.34, 0.015), iron, 0, -0.64, 0, h.armR); // つば
  // 木の盾（左手）：鉄のふちと真ん中の金具
  const sh = part(rbox(0.07, 0.6, 0.5, 0.015), wood(0x5d4037), -0.15, -0.4, 0.05, h.armL);
  part(rbox(0.05, 0.64, 0.54, 0.012), iron, 0.012, 0, 0, sh);
  bit(cyl(0.08, 0.1, 0.05, 8), iron, -0.045, 0, 0, sh).rotation.z = Math.PI / 2;
  h.armR.rotation.x = -0.6;
  return h;
}

// ---------------- 魔術師（亡霊） ----------------
export function mage(bm) {
  const hi = isHigh();
  const h = humanoid({ clothMat: bm, skin: 0xb0bec5, robe: true, eye: 0x76ff03 });
  if (!hi) {
    part(cone(0.42, 0.8, 6), bm, 0, 2.42, 0, h.root); // とんがり帽子
    part(cyl(0.5, 0.5, 0.06, 8), bm, 0, 2.06, 0, h.root);
  } else {
    // 先が後ろへ折れて垂れる帽子と波打つつば（主人公の魔法使いと同じ形）、高いえり、口が広がって後ろへ垂れる袖。
    // 帽子と袖も体の材質（被弾の光がのる）
    const band = mat(0x2a1b3d, { flatShading: false, surface: { kind: 'cloth' } });
    const G = geo('what2', () => wizardHatGeometry());
    const hat = new THREE.Group();
    hat.position.set(0, 2.08, -0.01);
    hat.rotation.x = -0.06;
    h.root.add(hat);
    part(G.crown, bm, 0, 0, 0, hat);
    part(G.brim, bm, 0, 0, 0, hat);
    part(geo('what2_band', () => bandGeometry()), band, 0, 0.012, 0, hat); // 帽子の帯
    part(rbox(0.6, 0.18, 0.5, 0.05, [1.1, 1.1], [0.9, 0.9]), bm, 0, 1.62, -0.02, h.root); // 高いえり
    for (const a of [h.armL, h.armR]) {
      part(geo('slv2_0.56_true', () => sleeveGeometry(0.56, true)), bm, 0, 0, 0, a);
      part(geo('cuff2_0.56_true', () => cuffGeometry(0.56, true)), band, 0, 0, 0, a);
    }
    part(rbox(0.72, 0.07, 0.46, 0.02), mat(0x2a1b3d, { surface: { kind: 'leather' } }), 0, 0.98, 0, h.root); // 帯
  }
  const staffM = hi ? wood(0x4e342e) : mat(0x4e342e);
  const staff = part(hi ? cyl(0.04, 0.05, 1.6, 7) : box(0.08, 1.6, 0.08), staffM, 0, -0.5, 0.1, h.armR);
  staff.castShadow = true;
  if (hi) {
    // 杖の先の爪（玉を抱える）
    for (const s of [-1, 1]) {
      const cl = part(cone(0.03, 0.2, 5), staffM, s * 0.08, 0.36, 0.1, h.armR);
      cl.rotation.z = s * -0.5;
    }
  }
  const orb = part(sphere(0.16, hi ? 14 : 8, hi ? 10 : 6), mat(0xe1bee7, { emissive: 0x9c27b0, emissiveIntensity: 1 }), 0, 0.35, 0.1, h.armR);
  orb.castShadow = false;
  return h;
}
