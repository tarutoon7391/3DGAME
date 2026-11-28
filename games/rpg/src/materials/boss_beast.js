// 竜・獣・多頭の蛇の体（W2 材質担当 M）。models.js の makeMonsterModel → models_ext.js の makeExtMonster から呼ばれる
//   dragon：armL/armR＝翼、legL/legR＝後ろ脚（前脚は動かない） / beast：armL/armR＝前脚（wings なら翼にして前脚は動かない）
//   hydra：armL/armR＝左右の首（真ん中の首は動かない）。heads（三つ首の左右の首）は噛みつきで首を振る
// 回す軸（pivot）の位置は元の箱のモデルと同じ（boss.js・bossmoves.js の技の動きがそのまま合うように）
// 形は種類ごとに1回だけ作って使い回す（cached）。同じ親・同じ材質の部品は1つにまとめてある（描画の回数が元より少ない）
// 頭・たてがみは boss_heads.js、脚・翼は boss_limbs.js
// 色：データの色（凍結）は材質の color のまま。地色は暗く、データの色は毛先・うろこの縁・割れ目などの差し色に使う（monster_mats.js）
import * as THREE from 'three';
import { cached, tube, spikeGeo, shadeY, frame, kit, attach, pivot, along, peak, dorsal, under_, shades, bodyMaterial, skinMat, boneMat, eyeMat, mouthMat, fiery, tone } from './monster_parts.js';
import { head, mane, crest } from './boss_heads.js';
import { legKit, staticLegs, wingKit } from './boss_limbs.js';
import { isHigh } from '../quality.js';

const TOOTH = 0xf1e9d6; // 牙の色
const S4 = shadeY(spikeGeo(4), 0.5, 1.1); // とげ（根元が暗く先が明るい）
const B2 = new THREE.SphereGeometry(1, 10, 8);

// 体の陰（頂点色 R）：竜・蛇は背中が暗く（腹は明るい板）、獣はあご・腹の下が暗い
const SHADE = {
  dragon: shades(dorsal(0.62, -0.3, 0.85), under_(0.15)),
  hydra: shades(dorsal(0.45), under_(0.2)),
  beast: shades(dorsal(0.12), under_(0.45)),
};

/** 背中のとげ（道筋の上に並べる） */
function spines(K, path, from, to, count, size, lean = -0.55) {
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * i) / Math.max(1, count - 1);
    const [x, y, z, , ry] = along(path, t);
    const s = size * (0.45 + 0.55 * Math.min(1, ry / 0.5)) * (i % 2 ? 0.8 : 1);
    K.add('horn', { g: S4, p: [x, y + ry * 0.88, z], dir: [0, 1, lean], s: [s * 0.32, s, s * 0.45], c: 0.85 }, null);
  }
}

const DRAGON_PATH = [[0, 0.72, -4.3, 0.03, 0.03], [0, 0.85, -3.7, 0.08, 0.07], [0, 1.02, -3.0, 0.14, 0.13], [0, 1.22, -2.3, 0.22, 0.21], [0, 1.45, -1.6, 0.33, 0.32], [0, 1.66, -0.95, 0.5, 0.5], [0, 1.68, -0.3, 0.56, 0.56], [0, 1.76, 0.4, 0.62, 0.62], [0, 1.95, 0.95, 0.52, 0.55], [0, 2.35, 1.3, 0.36, 0.38], [0, 2.8, 1.45, 0.29, 0.31], [0, 3.2, 1.5, 0.26, 0.28], [0, 3.42, 1.52, 0.25, 0.26]];
const DRAGON_BELLY = [[0, 1.12, -2.3, 0.16, 0.16], [0, 1.31, -1.6, 0.27, 0.27], [0, 1.47, -0.95, 0.42, 0.4], [0, 1.45, -0.3, 0.47, 0.44], [0, 1.52, 0.4, 0.52, 0.48], [0, 1.76, 0.98, 0.42, 0.42], [0, 2.22, 1.42, 0.27, 0.28], [0, 2.72, 1.58, 0.21, 0.22], [0, 3.1, 1.63, 0.19, 0.2]];
const BEAST_PATH = [[0, 1.0, -3.2, 0.05, 0.05], [0, 1.3, -2.7, 0.09, 0.09], [0, 1.62, -2.1, 0.14, 0.14], [0, 1.86, -1.55, 0.24, 0.24], [0, 1.86, -1.05, 0.5, 0.5], [0, 1.78, -0.4, 0.52, 0.5], [0, 1.86, 0.3, 0.62, 0.62], [0, 2.03, 0.85, 0.62, 0.62], [0, 2.3, 1.25, 0.45, 0.45], [0, 2.55, 1.5, 0.37, 0.37], [0, 2.72, 1.62, 0.33, 0.33]];
const BEAST_BELLY = [[0, 1.45, -1.05, 0.42, 0.42], [0, 1.4, -0.4, 0.45, 0.43], [0, 1.47, 0.3, 0.53, 0.5], [0, 1.66, 0.86, 0.52, 0.5], [0, 1.98, 1.25, 0.38, 0.38]];
const HYDRA_PATH = [[0, 0.35, -3.3, 0.05, 0.05], [0, 0.5, -2.7, 0.14, 0.12], [0, 0.7, -2.0, 0.32, 0.26], [0, 0.92, -1.3, 0.75, 0.55], [0, 1.05, -0.5, 1.12, 0.72], [0, 1.08, 0.3, 1.15, 0.72], [0, 0.98, 0.95, 0.85, 0.6], [0, 0.85, 1.35, 0.45, 0.4]];
const HYDRA_BELLY = [[0, 0.55, -2.0, 0.26, 0.2], [0, 0.6, -1.3, 0.62, 0.4], [0, 0.66, -0.5, 0.95, 0.5], [0, 0.68, 0.3, 0.98, 0.5], [0, 0.66, 0.95, 0.72, 0.42]];

/** 胴・首・頭・しっぽ（root に付く動かない部分） */
function rootKit(monster, o) {
  return cached(`root_${monster}_${o.wings ? 1 : 0}_${o.mane ? 1 : 0}_${o.fire ? 1 : 0}_${o.heads}_${o.hi ? 1 : 0}`, () => {
    const K = kit();
    if (monster === 'dragon') {
      K.add('body', { g: tube(DRAGON_PATH, { sides: 10, cap0: 0.02, cap1: 0.05 }) });
      K.add('belly', { g: tube(DRAGON_BELLY, { sides: 10, cap0: 0.02, cap1: 0.02 }) });
      head(K, frame([0, 3.34, 1.36], [0.15, 0, 0], 1.18), 'dragon');
      spines(K, DRAGON_PATH, 0.08, 0.86, 15, 0.42);
      K.add('horn', { g: S4, p: [0, 0.74, -4.35], dir: [0, 0.1, -1], s: [0.2, 0.55, 0.045], c: 0.9 }); // しっぽの先の刃
      K.mir('horn', { g: S4, p: [0.08, 0.76, -4.05], dir: [0.8, 0.1, -0.6], s: [0.035, 0.3, 0.035], c: 0.85 });
      K.mir('body', { g: B2, p: [0.42, 1.75, 0.68], r: [0.2, 0, -0.2], s: [0.28, 0.38, 0.34], acc: peak([1, 0.6, 0.4], 0.55, 1, 0.3) }); // 肩の筋肉
      K.mir('body', { g: B2, p: [0.24, 1.42, 0.95], r: [0.3, 0, -0.15], s: [0.24, 0.32, 0.24] }); // 胸
      staticLegs(K, 'front', 0.5, 1.12, 0.82, [1.0, 0.82, 1.0]);
    } else if (monster === 'hydra') {
      K.add('body', { g: tube(HYDRA_PATH, { sides: 12, cap0: 0.02, cap1: 0.12 }) });
      K.add('belly', { g: tube(HYDRA_BELLY, { sides: 10, cap0: 0.05, cap1: 0.05 }) });
      if (o.heads !== 2) {
        const neck = [[0, 1.2, 0.45, 0.32, 0.32], [0, 1.9, 0.78, 0.28, 0.28], [0, 2.7, 0.72, 0.25, 0.25], [0, 3.4, 0.88, 0.23, 0.23], [0, 3.72, 1.02, 0.22, 0.22]];
        K.add('body', { g: tube(neck, { sides: 9, cap0: false, cap1: 0.04 }) });
        head(K, frame([0, 3.72, 0.95], [0.25, 0, 0], 1.05), 'snake');
        spines(K, neck, 0.15, 0.85, 5, 0.26, -0.8);
      }
      spines(K, HYDRA_PATH, 0.08, 0.7, 9, 0.38);
      staticLegs(K, 'stub', 0.85, 0.5, 0.6);
    } else {
      K.add('body', { g: tube(BEAST_PATH, { sides: 10, cap0: 0.02, cap1: 0.05 }) });
      K.add('belly', { g: tube(BEAST_BELLY, { sides: 10, cap0: 0.04, cap1: 0.2 }) });
      head(K, frame([0, 2.62, 1.52], [0.12, 0, 0]), 'beast', { jaw: o.heads === 3 ? 0.36 : 0.3, ear: 0, throat: o.fire });
      K.add('horn', { g: S4, p: [0, 1.02, -3.25], dir: [0, 0.15, -1], s: [0.09, 0.4, 0.09], c: 0.9 }); // しっぽの先
      K.mir('body', { g: B2, p: [0.4, 2.05, 0.75], r: [0.25, 0, -0.25], s: [0.28, 0.4, 0.35] }); // 肩の筋肉
      // 厚い胸（前脚の間に前・下へ張り出す）
      K.add('body', { g: B2, p: [0, 1.55, 1.08], r: [0.25, 0, 0], s: [0.46, 0.55, 0.42] });
      K.mir('body', { g: B2, p: [0.25, 1.38, 1.12], r: [0.2, 0, 0.15], s: [0.2, 0.3, 0.22] });
      if (o.mane) {
        mane(K, null, { c0: [0, 2.62, 1.5], c1: [0, 2.05, 0.75], r0: 0.36, r1: 0.6, rings: 3, per: 18, len: [0.45, 0.82], wid: 0.19, from: -2.5, to: 2.5, back: 0.9, droop: 0.25, seed: 5 });
        mane(K, null, { c0: [0, 2.05, 1.35], c1: [0, 1.75, 1.0], r0: 0.4, r1: 0.5, rings: 1, per: 10, len: [0.5, 0.55], wid: 0.19, from: 1.9, to: 4.4, back: 0.35, droop: 0.6, seed: 9 }); // 喉と胸の毛
        crest(K, along, BEAST_PATH, 0.42, 0.62, o.hi ? 8 : 5, 0.75);
      } else spines(K, BEAST_PATH, 0.12, 0.62, 7, 0.34);
      if (o.wings) staticLegs(K, 'front', 0.55, 1.2, 0.85);
    }
    return K.finish({ shade: { body: SHADE[monster] || SHADE.beast } });
  });
}

/** 多頭の蛇の左右の首（原点＝pivot）。少し外へ開いてから前を向く */
function hydraNeckKit(side) {
  return cached(`hneck${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const neck = [[0, -0.3, -0.1, 0.3, 0.3], [0.12, 0.4, 0.1, 0.26, 0.26], [0.22, 1.0, 0.0, 0.23, 0.23], [0.2, 1.5, 0.15, 0.21, 0.21], [0.15, 1.8, 0.3, 0.2, 0.2]];
    K.add('body', { g: tube(neck, { sides: 9, up: [0, 0, -1], cap0: false, cap1: 0.04 }) }, M);
    const H = frame([0.15, 1.82, 0.24], [0.2, 0, 0], 0.9);
    if (M) H.premultiply(M);
    head(K, H, 'snake');
    return K.finish({ shade: { body: SHADE.hydra } });
  });
}

/**
 * 三つ首の左右の頭（原点＝pivot。pivot は外へ向けてある）。頭ごとに耳の角度・口の開き・傷を変えて、同じ頭が並んで見えないようにする
 *   左（side -1）：口を大きく開け、左目に古傷 / 右（+1）：口は少し、片耳が欠けている
 */
function sideHeadKit(side, withMane, fire, hi) {
  return cached(`shead${side}_${withMane ? 1 : 0}_${fire ? 1 : 0}_${hi ? 1 : 0}`, () => {
    const K = kit();
    K.add('body', { g: tube([[0, -0.15, -0.3, 0.33, 0.33], [0, 0.08, 0.18, 0.3, 0.3], [0, 0.3, 0.52, 0.27, 0.27]], { sides: 9, cap0: false, cap1: 0.04 }) });
    const o = side < 0 ? { jaw: 0.5, ear: -0.3, scar: true, throat: fire } : { jaw: 0.16, ear: 0.32, torn: true, throat: fire };
    head(K, frame([0, 0.32, 0.46], [0.12, 0, 0], 0.9), 'beast', o);
    if (withMane) mane(K, null, { c0: [0, 0.3, 0.42], c1: [0, -0.05, 0.0], r0: 0.3, r1: 0.38, rings: 2, per: 12, len: [0.36, 0.55], wid: 0.16, from: -2.4, to: 2.4, back: 0.95, droop: 0.25, seed: 20 + side });
    return K.finish({ shade: { body: SHADE.beast } });
  });
}

// ---------------- 組み立て ----------------
/** 模様の細かさの補正（大きなボスほど細かく。ただし大きさに比例まではさせない） */
const texK = (scale) => Math.sqrt(Math.max(0.6, scale) / 2);

export function makeBeast(color, look = {}) {
  const { monster, scale = 2, horn: hornColor = 0xeeeeee, eye = 0xffea00, belly = 0xd7ccc8 } = look;
  const dragon = monster === 'dragon';
  const hydra = monster === 'hydra';
  const furry = !dragon && !hydra;
  const k = texK(scale);
  const maneColor = look.mane ?? null;
  const fireMane = maneColor != null && fiery(maneColor);
  // 溶岩の獣（体もたてがみも炎の色）：地色は炭の黒、割れ目だけデータの色で光る
  const lava = furry && fireMane && fiery(color);
  const tn = tone(color, dragon ? 0.75 : 0.5);
  let bodyMat;
  // 溜め・被弾の発光（ロジックが書く）は毛先・割れ目の細い所に集め、全体は弱めに（体が光る赤一色にならないように）
  const glowO = { texGlow: 1, glowPow: furry ? 3 : 3.2, emisK: furry ? 0.42 : 0.5, bFloor: 0.07 };
  if (lava) bodyMat = bodyMaterial(color, 'm_ember', { vpack: true, roughness: 0.82, scale: 1.15 * k, normal: 1, macro: 0.2, baseK: 0.075, baseSat: 0.3, accAmt: 1, accK: 1.3, ...glowO, glowPow: 1, selfGlow: 2.4 });
  else if (furry) bodyMat = bodyMaterial(color, 'm_fur', { vpack: true, roughness: 0.86, scale: 1.25 * k, normal: 1, macro: 0.25, ...tn, baseK: Math.min(tn.baseK, 0.85), accAmt: 0.55, accK: tn.accK * 1.3, ...glowO });
  else bodyMat = bodyMaterial(color, 'm_scale', { vpack: true, roughness: 0.55, scale: 1.0 * k, normal: 1, macro: 0.25, ...tn, accAmt: 0.5, accMacro: 0.3, accK: tn.accK * 1.12, ...glowO });
  const mouthC = mouthMat(0x5a0e0e); // 舌・上あごの裏（炎の獣は喉の奥だけ光る：頭の throat）
  const mats = {
    body: bodyMat,
    belly: furry ? skinMat(belly, 'm_fur', { roughness: 0.9, scale: 1.4, baseK: lava ? 0.05 : 0.85, baseSat: lava ? 0.3 : 1 }) : skinMat(belly, 'm_plate', { roughness: 0.6, scale: 1.3 }),
    horn: boneMat(hornColor),
    teeth: boneMat(TOOTH),
    eye: eyeMat(eye, 2.2),
    dark: mouthMat(0x0c0808),
    mouth: mouthC,
    memb: dragon || look.wings ? skinMat(look.wingColor ?? 0x5d4037, 'm_membrane', { roughness: 0.78, double: true, vpack: true, scale: 0.5, accAmt: 0.85, accK: 0.55, texGlow: 0, selfGlow: 0.1, trans: 0.32 }) : null,
    mane: maneColor == null ? null : fireMane
      ? skinMat(maneColor, 'm_mane', { vpack: true, roughness: 0.9, scale: 1.2, baseK: 0.1, baseSat: 0.45, accAmt: 0, accK: 1.1, emissive: maneColor, emissiveIntensity: 2.0, bFloor: 0, texGlow: 0 })
      : skinMat(maneColor, 'm_mane', { vpack: true, roughness: 0.9, scale: 1.2, accK: 1.3 }),
  };
  const hi = isHigh(); // 形のキャッシュの区別に画質も入れる（たてがみの房の数・膜の細かさが画質で違う）
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  attach(root, rootKit(monster, { wings: !!look.wings, mane: maneColor != null, fire: fireMane, heads: look.heads ?? 0, hi }), mats);
  let armL;
  let armR;
  let legL;
  let legR;
  let heads = null; // 噛みつきで動かす首（三つ首のケルベロスなど）
  const part = (x, y, z, geos) => {
    const p = pivot(root, x, y, z);
    attach(p, geos, mats);
    return p;
  };
  const sh = SHADE[monster] || SHADE.beast;
  if (hydra) {
    armL = part(-0.8, 1.4, 0.5, hydraNeckKit(-1));
    armL.rotation.z = 0.35;
    armR = part(0.8, 1.4, 0.5, hydraNeckKit(1));
    armR.rotation.z = -0.35;
    legL = part(-0.8, 0.5, -0.6, legKit('stub', -1, sh));
    legR = part(0.8, 0.5, -0.6, legKit('stub', 1, sh));
  } else {
    legL = part(-0.55, 1.2, -0.8, legKit(dragon ? 'talon' : 'hind', -1, sh));
    legR = part(0.55, 1.2, -0.8, legKit(dragon ? 'talon' : 'hind', 1, sh));
    if (dragon || look.wings) {
      // 翼は少したたみ、左右で開き具合を変える（真横に広げた紋章のような形にしない）
      armL = part(-0.6, 2.2, 0.3, wingKit(-1, 0.12, SHADE.dragon));
      armR = part(0.6, 2.2, 0.3, wingKit(1, 0.55, SHADE.dragon));
    } else {
      armL = part(-0.55, 1.2, 0.85, legKit('front', -1, sh));
      armR = part(0.55, 1.2, 0.85, legKit('front', 1, sh));
    }
    if (look.heads === 3) {
      heads = [-1, 1].map((sd) => {
        const pv = part(sd * 0.55, 2.1, 1.2, sideHeadKit(sd, maneColor != null, fireMane, hi));
        pv.rotation.y = sd * 0.45;
        pv.rotation.z = sd * -0.12; // 頭を少しかしげる（左右で逆）。ロジックが回すのは x だけ
        pv.userData.rx = 0;
        return pv;
      });
    }
  }
  group.scale.setScalar(scale);
  return { group, root, armL, armR, legL, legR, bodyMat, heads };
}
