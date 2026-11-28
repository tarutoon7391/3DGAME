// 人型ボス（鬼・魔導士・冥王など）の体（W2 材質担当 M）。models.js の makeBossModel → models_ext.js から呼ばれる
// 部品と回す軸（pivot）は元の humanoid と同じ位置：armL(-0.47,1.52,0)・armR(0.47,1.52,0)・legL(-0.17,0.82,0)・legR(0.17,0.82,0)、
// 武器は右腕の先（0,-0.7,0）の club グループ。戻り値は { group, root, torso, head, armL, armR, legL, legR, bodyMat, club }
// 筋肉の盛り上がった体（皮膚の質感）に、肩鎧・腰巻き・腰帯・すね当て・角・牙・髪。手と武器は boss_ogre_gear.js
// 色：肌の地色はデータの色を暗く（えんじ〜赤黒）し、データの色そのものは胸・肩・腕などの盛り上がりの頂点だけ（頂点色 G）
import * as THREE from 'three';
import { cached, tube, spikeGeo, shadeY, hornGeo, kit, attach, pivot, peak, under_, bodyMaterial, skinMat, boneMat, eyeMat, mouthMat, glowMat, mixHex, vividOf } from './monster_parts.js';
import { fist, claw, weaponKit } from './boss_ogre_gear.js';

const S4 = shadeY(spikeGeo(4), 0.55, 1.1);
const S5 = spikeGeo(5);
const B = new THREE.SphereGeometry(1, 8, 6);
const B2 = new THREE.SphereGeometry(1, 10, 7);
const BEAD = new THREE.SphereGeometry(1, 6, 4);
const V = { sides: 10, up: [0, 0, -1] }; // 縦に伸びる筒（rx＝横幅、ry＝奥行き）
const SHADE = under_(0.4); // あごの下・腕の下・腹の下の陰

/** 胴・頭・腰まわり（root） */
function rootKit(scythe) {
  return cached(`ogreRoot2${scythe ? 1 : 0}`, () => {
    const K = kit();
    const { add, mir } = K;
    // 胴：腰 → 腹 → 胸（広い背中）→ 肩 → 首の付け根
    add('body', { g: tube([[0, 0.76, 0.0, 0.26, 0.19], [0, 0.95, 0.02, 0.27, 0.21], [0, 1.12, 0.04, 0.3, 0.23], [0, 1.32, 0.04, 0.38, 0.25], [0, 1.5, 0.0, 0.46, 0.26], [0, 1.62, -0.02, 0.43, 0.21], [0, 1.7, -0.02, 0.19, 0.14]], { ...V, cap0: 0.04, cap1: 0.02 }) });
    mir('body', { g: B2, p: [0.15, 1.42, 0.13], r: [0, 0, 0.2], s: [0.17, 0.12, 0.11], acc: peak([0.25, 0.55, 1], 0.55, 1, 1) }); // 胸
    for (const [y, z] of [[1.24, 0.2], [1.11, 0.215], [0.99, 0.21]]) mir('body', { g: B, p: [0.075, y, z], s: [0.068, 0.056, 0.05], acc: peak([0, 0.25, 1], 0.55, 1, 0.6) }); // 腹筋
    add('body', { g: B2, p: [0, 1.63, -0.05], s: [0.3, 0.11, 0.16], acc: peak([0, 1, -0.2], 0.5, 1, 0.85) }); // 僧帽筋
    mir('body', { g: B2, p: [0.2, 1.36, -0.12], r: [0, 0.3, 0], s: [0.17, 0.22, 0.1], acc: peak([0.5, 0.2, -1], 0.55, 1, 0.45) }); // 背中の広い筋肉
    add('body', { g: tube([[0, 1.64, 0, 0.13, 0.12], [0, 1.8, 0.02, 0.12, 0.11]], { ...V, cap0: false, cap1: false }) }); // 首
    // 頭：頭骨・前へ出た重いあご・V 字の眉の張り出し・頬骨・団子鼻・とがった耳
    add('body', { g: B2, p: [0, 1.95, -0.02], s: [0.2, 0.21, 0.21], acc: peak([0, 1, 0.3], 0.75, 1, 0.3) });
    add('body', { g: B2, p: [0, 1.785, 0.075], s: [0.185, 0.115, 0.18], acc: peak([0, -0.2, 1], 0.75, 1, 0.3) });
    mir('body', { g: B, p: [0.085, 1.985, 0.175], r: [0.15, 0.25, -0.38], s: [0.1, 0.045, 0.075], acc: peak([0, 1, 0.4], 0.3, 1, 0.9) }); // 眉（内側が下がる）
    mir('body', { g: B, p: [0.125, 1.88, 0.15], s: [0.07, 0.045, 0.065], acc: peak([0.5, 0.4, 1], 0.65, 1, 0.7) }); // 頬骨
    add('body', { g: B, p: [0, 1.885, 0.21], s: [0.055, 0.05, 0.055], acc: peak([0, 0.5, 1], 0.7, 1, 0.6) }); // 鼻
    mir('dark', { g: B, p: [0.025, 1.862, 0.255], s: [0.016, 0.012, 0.012] }); // 鼻の穴
    mir('body', { g: S4, p: [0.2, 1.93, -0.01], dir: [1, 0.4, -0.35], s: [0.06, 0.17, 0.03] }); // 耳
    mir('dark', { g: B, p: [0.075, 1.94, 0.172], s: [0.058, 0.036, 0.03] }); // 目のくぼみ（眉の陰）
    mir('eye', { g: B, p: [0.075, 1.935, 0.19], s: [0.038, 0.02, 0.016] });
    add('dark', { g: B, p: [0, 1.772, 0.215], s: [0.11, 0.026, 0.04] }); // 口（横に大きく）
    mir('horn', { g: S4, p: [0.075, 1.77, 0.222], dir: [0.18, 1, 0.25], s: [0.03, 0.14, 0.03], c: 1 }); // 下あごから突き出る牙
    mir('horn', { g: S4, p: [0.04, 1.79, 0.228], dir: [0, -1, 0.1], s: [0.016, 0.055, 0.016], c: 1.1 }); // 上の牙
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
      add('horn', { g: BEAD, p: [Math.sin(a) * 0.235, 1.69 - Math.cos(a) * 0.03 + (Math.cos(a) > 0 ? -0.04 : 0), Math.cos(a) * 0.19 + 0.01], s: 0.045, c: 0.85 });
    }
    // 腰帯・腰巻き（前後の垂れ）・腰の鎧板
    add('metal', { g: new THREE.CylinderGeometry(0.315, 0.305, 0.11, 14, 1, true), p: [0, 0.93, 0.02], s: [1, 1, 0.78] });
    add('metal', { g: B, p: [0, 0.93, 0.25], s: [0.075, 0.075, 0.03] });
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
    return K.finish({ shade: { body: SHADE } });
  });
}

/** 腕（右＝+X。左は反転）。原点＝肩の pivot。三角筋・力こぶ・前腕の筋肉、肩鎧（半球の殻＋とげ）と籠手。右手は拳、左手は鉤爪 */
function armKit(side) {
  return cached(`ogreArm2${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const add = (key, it) => K.add(key, it, M);
    add('body', { g: B2, p: [0.04, -0.02, 0], s: [0.2, 0.2, 0.21], acc: peak([0.75, 0.65, 0.1], 0.55, 1, 0.9) }); // 三角筋
    add('body', { g: tube([[0.02, 0.0, 0, 0.15, 0.15], [0.015, -0.18, 0.01, 0.14, 0.14], [0, -0.33, 0, 0.11, 0.115]], { ...V, cap0: false, cap1: false }) });
    add('body', { g: B2, p: [0.0, -0.17, 0.065], s: [0.115, 0.15, 0.1], acc: peak([0.25, 0.25, 1], 0.55, 1, 0.85) }); // 力こぶ
    add('body', { g: B2, p: [0.025, -0.15, -0.06], s: [0.11, 0.16, 0.1], acc: peak([0.4, 0, -1], 0.55, 1, 0.4) }); // 二の腕の裏
    add('body', { g: B, p: [0, -0.34, -0.035], s: [0.1, 0.08, 0.09] }); // ひじ
    add('body', { g: tube([[0, -0.33, 0, 0.12, 0.12], [0, -0.42, 0.01, 0.135, 0.125], [0, -0.6, 0.01, 0.085, 0.08]], { ...V, cap0: false, cap1: false }) });
    add('body', { g: B2, p: [0.03, -0.425, 0.03], s: [0.1, 0.12, 0.1], acc: peak([0.6, 0.35, 0.7], 0.5, 1, 0.65) }); // 前腕の筋肉
    add('metal', { g: tube([[0, -0.46, 0, 0.145, 0.138], [0, -0.6, 0, 0.11, 0.105]], { ...V, cap0: false, cap1: false }) }); // 籠手
    add('metal', { g: new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), p: [0.05, 0.03, 0], r: [0, 0, -0.38], s: [0.3, 0.17, 0.29] });
    add('metal', { g: new THREE.CylinderGeometry(0.3, 0.31, 0.04, 14, 1, true), p: [0.05, 0.03, 0], r: [0, 0, -0.38], s: [1, 1, 0.97] }); // 縁
    add('metal', { g: new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), p: [0.11, -0.09, 0], r: [0, 0, -0.62], s: [0.26, 0.12, 0.27] });
    add('metal', { g: S4, p: [0.14, 0.2, 0.0], dir: [0.55, 1, 0], s: [0.05, 0.3, 0.05] });
    add('metal', { g: S4, p: [0.19, 0.12, -0.12], dir: [0.7, 0.8, -0.3], s: [0.04, 0.2, 0.04] });
    add('metal', { g: S4, p: [0.19, 0.12, 0.12], dir: [0.7, 0.8, 0.3], s: [0.04, 0.2, 0.04] });
    if (side > 0) fist(K, M);
    else claw(K, M);
    return K.finish({ shade: { body: SHADE } });
  });
}

/** 脚（右＝+X。左は反転）。原点＝股の pivot、足の裏が -0.82。太もも・ふくらはぎの筋肉、すね当て、爪のある足の指 */
function legKit(side) {
  return cached(`ogreLeg2${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const add = (key, it) => K.add(key, it, M);
    add('body', { g: tube([[0, 0.06, 0, 0.175, 0.17], [0, -0.2, 0.02, 0.165, 0.16], [0, -0.4, 0.02, 0.125, 0.125]], { ...V, cap0: 0.03, cap1: false }) });
    add('body', { g: B2, p: [0.01, -0.18, 0.07], s: [0.14, 0.18, 0.11], acc: peak([0.15, 0.3, 1], 0.5, 1, 0.6) }); // 太もも
    add('body', { g: tube([[0, -0.4, 0.02, 0.125, 0.125], [0, -0.55, -0.02, 0.12, 0.125], [0, -0.74, 0.0, 0.09, 0.09]], { ...V, cap0: false, cap1: false }) });
    add('body', { g: B2, p: [0, -0.5, -0.065], s: [0.1, 0.13, 0.09] }); // ふくらはぎ
    add('body', { g: B, p: [0, -0.775, 0.05], s: [0.115, 0.055, 0.16] }); // 足
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.06;
      add('body', { g: B, p: [x, -0.79, 0.19], s: [0.032, 0.03, 0.045] });
      add('body', { g: S4, p: [x, -0.795, 0.235], dir: [x, -0.5, 1], s: [0.018, 0.05, 0.015], c: 0.25 });
    }
    add('metal', { g: tube([[0, -0.44, 0.03, 0.145, 0.14], [0, -0.71, 0.01, 0.11, 0.11]], { ...V, cap0: false, cap1: false }) });
    add('metal', { g: B, p: [0, -0.41, 0.11], s: [0.09, 0.08, 0.06] }); // ひざ当て
    add('metal', { g: S4, p: [0, -0.41, 0.17], dir: [0, 0.3, 1], s: [0.035, 0.12, 0.035] });
    return K.finish({ shade: { body: SHADE } });
  });
}

const texK = (scale) => Math.sqrt(Math.max(0.6, scale) / 2.2);

/** 肌の地色：鮮やかで明るい色ほど暗く（赤い鬼→えんじ〜赤黒）。もともと暗い色は差し色を明るめにして筋肉の形を見せる */
function skinTone(color) {
  const v = vividOf(color);
  return { baseK: Math.max(0.15, 1 - 1.3 * v), baseSat: 1 - 0.2 * v, accK: 0.92 + 0.43 * (1 - v) };
}

export function makeOgre(color, look = {}) {
  const { scale = 2.5, horn: hornColor = 0xf5f0e1, eye = 0xffea00, weapon = 'club', metal = 0x37474f } = look;
  const k = texK(scale);
  const bodyMat = bodyMaterial(color, 'm_hide', { vpack: true, roughness: 0.58, scale: 1.7 * k, normal: 0.9, macro: 0.2, ...skinTone(color), accAmt: 0.14, texGlow: 1, glowPow: 1.5, emisK: 0.55, bFloor: 0.06 });
  const armor = mixHex(metal, 0x8a8f96, 0.18); // 真っ黒な指定でも形が読めるように少しだけ明るく
  const mats = {
    body: bodyMat,
    horn: boneMat(hornColor),
    eye: eyeMat(eye, 2.4),
    dark: mouthMat(0x140606),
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
  const glowC = weapon === 'staff' ? 0x80deea : weapon === 'scythe' ? 0xea80fc : 0xffd180;
  const kind = ['sword', 'staff', 'scythe', 'spear', 'mace'].includes(weapon) ? weapon : 'club';
  attach(wpn, weaponKit(kind), {
    grip: skinMat(weapon === 'scythe' ? 0x1c1c22 : 0x3a2a20, weapon === 'scythe' ? 'leather' : 'wood', { roughness: 0.8, scale: 3 }),
    blade: skinMat(0x34383d, 'metal', { metalness: 0.85, roughness: 0.34, scale: 2.2 }), // 黒鉄の刃
    edge: skinMat(0xd3d8de, 'metal', { metalness: 0.95, roughness: 0.16, scale: 4 }), // 刃先の研いだ縁
    steel: skinMat(kind === 'club' || kind === 'mace' ? 0x3d454c : 0x8d939a, 'metal', { metalness: 0.8, roughness: 0.38, scale: 2.5 }),
    stud: skinMat(0xa7aeb4, 'metal', { metalness: 0.85, roughness: 0.3, scale: 3, flat: true }),
    glow: glowMat(glowC, 1.6),
  });
  armR.rotation.x = -0.4;
  group.scale.setScalar(scale);
  // torso・head は元の humanoid の戻り値にあった名前（今は使われていない）。胴の形を指しておく
  const torso = root.children[0];
  return { group, root, torso, head: torso, armL, armR, legL, legR, bodyMat, club: wpn };
}
