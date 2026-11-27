// 人型ボス（鬼・魔導士・冥王など）の体（W2 材質担当 M）。models.js の makeBossModel → models_ext.js から呼ばれる
// 部品と回す軸（pivot）は元の humanoid と同じ位置：armL(-0.47,1.52,0)・armR(0.47,1.52,0)・legL(-0.17,0.82,0)・legR(0.17,0.82,0)、
// 武器は右腕の先（0,-0.7,0）の club グループ。戻り値は { group, root, torso, head, armL, armR, legL, legR, bodyMat, club }
// 筋肉の盛り上がった体（皮膚の質感）に、肩鎧・腰巻き・腰帯・すね当て・角・牙・髪。武器は金棒（鋲つき）・大剣・杖・大鎌・槌・槍
import * as THREE from 'three';
import { cached, tube, blob, spikeGeo, shadeY, hornGeo, kit, attach, pivot, bodyMaterial, skinMat, boneMat, eyeMat, mouthMat, glowMat, mixHex } from './monster_parts.js';

const S4 = shadeY(spikeGeo(4), 0.55, 1.1);
const S5 = spikeGeo(5);
const V = { sides: 10, up: [0, 0, -1] }; // 縦に伸びる筒（rx＝横幅、ry＝奥行き）

/** 胴・頭・腰まわり（root） */
function rootKit(scythe) {
  return cached(`ogreRoot${scythe ? 1 : 0}`, () => {
    const K = kit();
    const { add, mir } = K;
    // 胴：腰 → 腹 → 胸（広い背中）→ 肩 → 首の付け根
    add('body', { g: tube([[0, 0.76, 0.0, 0.26, 0.19], [0, 0.95, 0.02, 0.27, 0.21], [0, 1.12, 0.04, 0.3, 0.23], [0, 1.32, 0.04, 0.38, 0.25], [0, 1.5, 0.0, 0.46, 0.26], [0, 1.62, -0.02, 0.43, 0.21], [0, 1.7, -0.02, 0.19, 0.14]], { ...V, cap0: 0.04, cap1: 0.02 }) });
    mir('body', { g: blob(10, 7), p: [0.15, 1.42, 0.13], r: [0, 0, 0.2], s: [0.17, 0.12, 0.11] }); // 胸
    for (const [y, z] of [[1.24, 0.2], [1.11, 0.215], [0.99, 0.21]]) mir('body', { g: blob(), p: [0.075, y, z], s: [0.068, 0.056, 0.05] }); // 腹筋
    add('body', { g: blob(10, 6), p: [0, 1.63, -0.05], s: [0.3, 0.11, 0.16] }); // 僧帽筋
    add('body', { g: tube([[0, 1.64, 0, 0.13, 0.12], [0, 1.8, 0.02, 0.12, 0.11]], { ...V, cap0: false, cap1: false }) }); // 首
    // 頭：頭骨・重いあご・張り出した眉・鼻・頬・とがった耳
    add('body', { g: blob(10, 8), p: [0, 1.93, -0.01], s: [0.215, 0.225, 0.225] });
    add('body', { g: blob(10, 7), p: [0, 1.79, 0.06], s: [0.18, 0.12, 0.17] });
    add('body', { g: blob(), p: [0, 1.975, 0.165], r: [0.15, 0, 0], s: [0.2, 0.05, 0.08] });
    add('body', { g: blob(), p: [0, 1.88, 0.215], s: [0.05, 0.05, 0.05] });
    mir('body', { g: blob(), p: [0.12, 1.86, 0.15], s: [0.07, 0.05, 0.06] });
    mir('body', { g: S4, p: [0.22, 1.92, -0.01], dir: [1, 0.4, -0.35], s: [0.06, 0.17, 0.03] });
    mir('eye', { g: blob(), p: [0.08, 1.925, 0.2], s: [0.042, 0.024, 0.02] });
    add('dark', { g: blob(), p: [0, 1.775, 0.2], s: [0.1, 0.03, 0.04] }); // 口
    mir('horn', { g: S4, p: [0.075, 1.8, 0.205], dir: [0.15, 1, 0.25], s: [0.028, 0.12, 0.028], c: 1 }); // 牙
    mir('horn', { g: hornGeo(0.52, 0.065, 0.75), p: [0.1, 2.07, 0.07], r: [-0.25, 0, -0.5] });
    if (scythe) add('horn', { g: hornGeo(0.5, 0.055, 0.55), p: [0, 2.12, 0.1], r: [-0.12, 0, 0] });
    // 髪：後ろ頭から逆立つ房
    for (let i = 0; i < 9; i++) {
      const a = -1.3 + (i / 8) * 2.6;
      add('hair', { g: S5, p: [Math.sin(a) * 0.17, 2.0 + Math.cos(a) * 0.1, -0.12], dir: [Math.sin(a) * 0.7, 0.55 + Math.cos(a) * 0.35, -0.75], s: [0.085, 0.42 + (i % 3) * 0.06, 0.06] });
    }
    // 数珠（首の付け根に大きな玉の輪）
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      add('horn', { g: blob(7, 5), p: [Math.sin(a) * 0.235, 1.69 - Math.cos(a) * 0.03 + (Math.cos(a) > 0 ? -0.04 : 0), Math.cos(a) * 0.19 + 0.01], s: 0.045, c: 0.85 });
    }
    // 腰帯・腰巻き（前後の垂れ）・腰の鎧板
    add('metal', { g: new THREE.CylinderGeometry(0.315, 0.305, 0.11, 14, 1, true), p: [0, 0.93, 0.02], s: [1, 1, 0.78] });
    add('metal', { g: blob(), p: [0, 0.93, 0.25], s: [0.075, 0.075, 0.03] });
    add('cloth', { g: new THREE.CylinderGeometry(0.3, 0.38, 0.34, 14, 1, true), p: [0, 0.74, 0.01], s: [1, 1, 0.8] });
    for (const z of [1, -1]) add('cloth', { g: new THREE.BoxGeometry(0.26, 0.4, 0.03), p: [0, 0.66, z * 0.235], r: [z * 0.12, 0, 0] });
    mir('metal', { g: new THREE.BoxGeometry(0.17, 0.23, 0.035), p: [0.27, 0.77, 0.03], r: [0, 0.35, 0.28] });
    if (scythe) {
      // マント（背中に垂れる。裾はぎざぎざ）
      const g = new THREE.CylinderGeometry(0.46, 0.7, 1.35, 12, 3, true, Math.PI - 1.25, 2.5);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.6) p.setY(i, p.getY(i) + (i % 2 ? 0.14 : 0));
      g.computeVertexNormals();
      add('cape', { g, p: [0, 0.98, -0.02], s: [1, 1, 0.55] });
    }
    return K.finish();
  });
}

/** 腕（右＝+X。左は反転）。原点＝肩の pivot。肩鎧（半球の殻＋とげ）と籠手 */
function armKit(side) {
  return cached(`ogreArm${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const { add } = K;
    add('body', { g: blob(10, 7), p: [0.03, -0.03, 0], s: [0.19, 0.2, 0.2] }, M);
    add('body', { g: tube([[0.02, 0.0, 0, 0.16, 0.16], [0.01, -0.18, 0.01, 0.155, 0.15], [0, -0.33, 0, 0.12, 0.12]], { ...V, cap0: false, cap1: false }) }, M);
    add('body', { g: blob(), p: [0, -0.16, 0.06], s: [0.12, 0.15, 0.11] }, M);
    add('body', { g: tube([[0, -0.33, 0, 0.125, 0.125], [0, -0.42, 0.01, 0.145, 0.13], [0, -0.6, 0.01, 0.1, 0.095]], { ...V, cap0: false, cap1: false }) }, M);
    add('body', { g: blob(10, 7), p: [0, -0.69, 0.01], s: [0.12, 0.105, 0.13] }, M);
    add('metal', { g: tube([[0, -0.43, 0, 0.155, 0.145], [0, -0.59, 0, 0.125, 0.12]], { ...V, cap0: false, cap1: false }) }, M);
    add('metal', { g: new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), p: [0.05, 0.03, 0], r: [0, 0, -0.38], s: [0.3, 0.17, 0.29] }, M);
    add('metal', { g: new THREE.CylinderGeometry(0.3, 0.31, 0.04, 14, 1, true), p: [0.05, 0.03, 0], r: [0, 0, -0.38], s: [1, 1, 0.97] }, M); // 縁
    add('metal', { g: new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), p: [0.11, -0.09, 0], r: [0, 0, -0.62], s: [0.26, 0.12, 0.27] }, M);
    add('metal', { g: S4, p: [0.14, 0.2, 0.0], dir: [0.55, 1, 0], s: [0.05, 0.3, 0.05] }, M);
    add('metal', { g: S4, p: [0.19, 0.12, -0.12], dir: [0.7, 0.8, -0.3], s: [0.04, 0.2, 0.04] }, M);
    add('metal', { g: S4, p: [0.19, 0.12, 0.12], dir: [0.7, 0.8, 0.3], s: [0.04, 0.2, 0.04] }, M);
    return K.finish();
  });
}

/** 脚（右＝+X。左は反転）。原点＝股の pivot、足の裏が -0.82 */
function legKit(side) {
  return cached(`ogreLeg${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const { add } = K;
    add('body', { g: tube([[0, 0.06, 0, 0.175, 0.17], [0, -0.2, 0.02, 0.165, 0.16], [0, -0.4, 0.02, 0.125, 0.125]], { ...V, cap0: 0.03, cap1: false }) }, M);
    add('body', { g: blob(), p: [0, -0.18, 0.07], s: [0.14, 0.18, 0.11] }, M);
    add('body', { g: tube([[0, -0.4, 0.02, 0.125, 0.125], [0, -0.55, -0.02, 0.12, 0.125], [0, -0.74, 0.0, 0.09, 0.09]], { ...V, cap0: false, cap1: false }) }, M);
    add('body', { g: blob(10, 6), p: [0, -0.775, 0.06], s: [0.115, 0.055, 0.18] }, M);
    add('metal', { g: tube([[0, -0.44, 0.03, 0.145, 0.14], [0, -0.71, 0.01, 0.11, 0.11]], { ...V, cap0: false, cap1: false }) }, M);
    add('metal', { g: blob(), p: [0, -0.41, 0.11], s: [0.09, 0.08, 0.06] }, M); // ひざ当て
    add('metal', { g: S4, p: [0, -0.41, 0.17], dir: [0, 0.3, 1], s: [0.035, 0.12, 0.035] }, M);
    return K.finish();
  });
}

/** 武器（右手の先の club グループの中。-Y が先） */
function weaponKit(kind) {
  return cached(`ogreWpn_${kind}`, () => {
    const K = kit();
    const { add } = K;
    if (kind === 'sword') {
      add('grip', { g: tube([[0, 0.12, 0, 0.04, 0.04], [0, -0.1, 0, 0.04, 0.04]], { sides: 6, up: [0, 0, -1] }) });
      add('blade', { g: new THREE.BoxGeometry(0.16, 1.3, 0.045), p: [0, -0.84, 0] });
      add('blade', { g: S4, p: [0, -1.62, 0], dir: [0, -1, 0], r: [0, 0, 0], s: [0.115, 0.32, 0.03] });
      add('steel', { g: new THREE.BoxGeometry(0.045, 1.25, 0.06), p: [0, -0.8, 0] });
      add('steel', { g: new THREE.BoxGeometry(0.44, 0.07, 0.12), p: [0, -0.14, 0] });
      add('steel', { g: blob(), p: [0, 0.16, 0], s: [0.06, 0.06, 0.06] });
    } else if (kind === 'staff') {
      add('grip', { g: tube([[0, 0.55, 0, 0.035, 0.035], [0, -0.3, 0, 0.042, 0.042], [0, -0.95, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        add('steel', { g: hornGeo(0.42, 0.03, -0.9, 5, 5, [1, 1]), p: [Math.sin(a) * 0.06, -0.95, Math.cos(a) * 0.06], r: [Math.PI + 0.35, a, 0] });
      }
      add('steel', { g: tube([[0, -0.9, 0, 0.06, 0.06], [0, -1.0, 0, 0.07, 0.07]], { sides: 8, up: [0, 0, -1] }) });
      add('blade', { g: blob(10, 8), p: [0, -1.17, 0], s: [0.15, 0.15, 0.15] });
    } else if (kind === 'scythe') {
      add('grip', { g: tube([[0, 0.5, 0, 0.035, 0.035], [0, -1.3, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      const arc = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const a = -0.2 + t * 1.9;
        arc.push([0.05 + Math.sin(a) * 0.62, -1.26 + (1 - Math.cos(a)) * 0.42, 0, 0.11 * (1 - t) + 0.008, 0.022]);
      }
      add('blade', { g: tube(arc, { sides: 4, up: [0, 0, 1] }) });
      add('steel', { g: tube([[0, -1.18, 0, 0.06, 0.06], [0, -1.34, 0, 0.06, 0.06]], { sides: 8, up: [0, 0, -1] }) });
      add('steel', { g: S4, p: [0, -1.45, 0], dir: [0, -1, 0], s: [0.04, 0.22, 0.04] });
    } else if (kind === 'spear') {
      add('grip', { g: tube([[0, 0.9, 0, 0.035, 0.035], [0, -1.5, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      add('blade', { g: S4, p: [0, -1.85, 0], dir: [0, -1, 0], s: [0.1, 0.7, 0.04] });
      add('steel', { g: tube([[0, -1.45, 0, 0.06, 0.06], [0, -1.56, 0, 0.05, 0.05]], { sides: 8, up: [0, 0, -1] }) });
    } else {
      // 金棒（mace は頭の大きな槌）。太い八角の棒に鋲を並べ、両端に鉄の輪
      const mace = kind === 'mace';
      add('grip', { g: tube([[0, 0.14, 0, 0.048, 0.048], [0, -0.28, 0, 0.05, 0.05]], { sides: 7, up: [0, 0, -1] }) });
      const len = mace ? 0.75 : 1.05;
      const rt = mace ? 0.07 : 0.09;
      const rb = mace ? 0.24 : 0.17;
      add('steel', { g: new THREE.CylinderGeometry(rt, rb, len, 8), p: [0, -0.28 - len / 2, 0] });
      const rows = mace ? 4 : 6;
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.5) / rows;
        const y = -0.28 - t * len;
        const rad = rt + (rb - rt) * t;
        for (let k = 0; k < 8; k++) {
          const a = ((k + (r % 2) * 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
          add('stud', { g: S4, p: [Math.sin(a) * rad, y, Math.cos(a) * rad], dir: [Math.sin(a), mace ? -0.2 : 0, Math.cos(a)], s: [0.032, mace ? 0.14 : 0.09, 0.032], c: 1 });
        }
      }
      add('stud', { g: new THREE.CylinderGeometry(rt + 0.025, rt + 0.03, 0.06, 10, 1, true), p: [0, -0.3, 0] });
      add('stud', { g: new THREE.CylinderGeometry(rb + 0.02, rb + 0.02, 0.07, 10, 1, true), p: [0, -0.28 - len + 0.04, 0] });
      add('stud', { g: S4, p: [0, -0.28 - len - 0.08, 0], dir: [0, -1, 0], s: [0.06, 0.18, 0.06], c: 1 });
    }
    return K.finish();
  });
}

const texK = (scale) => Math.sqrt(Math.max(0.6, scale) / 2.2);

export function makeOgre(color, look = {}) {
  const { scale = 2.5, horn: hornColor = 0xf5f0e1, eye = 0xffea00, weapon = 'club', metal = 0x37474f } = look;
  const k = texK(scale);
  const bodyMat = bodyMaterial(color, 'm_hide', { roughness: 0.62, scale: 2.4 * k, tintK: 0.62, tintAmt: 0.4, normal: 1, macro: 0.2 });
  const armor = mixHex(metal, 0x8a8f96, 0.18); // 真っ黒な指定でも形が読めるように少しだけ明るく
  const mats = {
    body: bodyMat,
    horn: boneMat(hornColor),
    eye: eyeMat(eye, 2.2),
    dark: mouthMat(0x220808),
    hair: skinMat(mixHex(color, 0x140c0a, 0.78), 'm_mane', { roughness: 0.9, scale: 2.6 }),
    metal: skinMat(armor, 'metal', { metalness: 0.75, roughness: 0.42, scale: 2.5 }),
    cloth: skinMat(mixHex(metal, 0x2a1712, 0.6), 'cloth', { roughness: 0.92, scale: 3, double: true }),
    cape: skinMat(0x1a0026, 'cloth', { roughness: 0.9, scale: 2, double: true }),
  };
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  attach(root, rootKit(weapon === 'scythe'), mats);
  const limb = (x, y, z, geos) => {
    const p = pivot(root, x, y, z);
    attach(p, geos, mats);
    return p;
  };
  const armL = limb(-0.47, 1.52, 0, armKit(-1));
  const armR = limb(0.47, 1.52, 0, armKit(1));
  const legL = limb(-0.17, 0.82, 0, legKit(-1));
  const legR = limb(0.17, 0.82, 0, legKit(1));
  // 武器（右手）
  const wpn = new THREE.Group();
  wpn.position.set(0, -0.7, 0);
  armR.add(wpn);
  const glowC = weapon === 'sword' ? 0xff7043 : weapon === 'staff' ? 0x80deea : weapon === 'scythe' ? 0xea80fc : 0xffd180;
  const kind = ['sword', 'staff', 'scythe', 'spear', 'mace'].includes(weapon) ? weapon : 'club';
  attach(wpn, weaponKit(kind), {
    grip: skinMat(weapon === 'scythe' ? 0x1c1c22 : 0x4a3426, weapon === 'scythe' ? 'leather' : 'wood', { roughness: 0.8, scale: 3 }),
    blade: glowMat(glowC, 1.2),
    steel: skinMat(kind === 'club' || kind === 'mace' ? 0x3d454c : 0x8d939a, 'metal', { metalness: 0.8, roughness: 0.38, scale: 2.5 }),
    stud: skinMat(0xa7aeb4, 'metal', { metalness: 0.85, roughness: 0.3, scale: 3, flat: true }),
  });
  armR.rotation.x = -0.4;
  group.scale.setScalar(scale);
  // torso・head は元の humanoid の戻り値にあった名前（今は使われていない）。胴の形を指しておく
  const torso = root.children[0];
  return { group, root, torso, head: torso, armL, armR, legL, legR, bodyMat, club: wpn };
}
