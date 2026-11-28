// ボスの体型の入口（W2 材質担当 M）。makeBossModel・makeMonsterModel（models.js）はここへ来る
//   monster なし → 人型（materials/boss_ogre.js） / dragon・beast・hydra → materials/boss_beast.js
//   ステージ7〜9 の新しい体型（下）：makeMonsterModel と同じ部品（root・armL・armR・legL・legR・bodyMat・heads）を返す
//   kraken：大ダコ（armL/armR＝前の大きな触手） / crab：大蟹（armL/armR＝はさみ） / serpent：海竜（heads＝首）
//   golem：溶岩の巨人（ひびが光る） / eye：浮かぶ目玉（armL/armR＝触手） / saucer：円盤 / kaiju：宇宙怪獣（二足・背びれが光る）
// 浮いている体は root の子（body）に高さを持たせる（poseSeq が毎フレーム root.position.y を 0 に戻すため）
import * as THREE from 'three';
import { box, sphere, cyl, cone, part } from './models.js';
import { makeBeast } from './materials/boss_beast.js';
import { makeOgre } from './materials/boss_ogre.js';
import { cached, bodyMaterial, skinMat, eyeMat, glowMat, glassMat, mouthMat, tone } from './materials/monster_parts.js';

// 箱の代わりの丸い塊（楕円体）と、角ばった岩の塊（20 面体）。形は共有（dispose しない）
const BALL = cached('extBall', () => new THREE.SphereGeometry(1, 10, 8));
const ROCK = cached('extRock', () => new THREE.IcosahedronGeometry(1, 0));
/** 箱の大きさ (w, h, d) の塊を置く（元の箱と同じ位置・同じくらいの大きさ） */
function lump(g, m, w, h, d, x, y, z, parent) {
  const o = part(g, m, x, y, z, parent);
  const k = g === ROCK ? 0.62 : 0.58;
  o.scale.set(w * k, h * k, d * k);
  return o;
}

const BEASTS = new Set(['dragon', 'beast', 'hydra']);

/** 体型ごとの質感：体（kind・粗さ・模様の細かさ）と腹（belly の色の所） */
const EXT_SKIN = {
  kraken: { kind: 'm_hide', rough: 0.38, scale: 1.1, belly: 'm_hide' },
  crab: { kind: 'm_shell', rough: 0.4, scale: 0.9, belly: 'm_plate' },
  serpent: { kind: 'm_scale', rough: 0.5, scale: 1.2, belly: 'm_plate' },
  golem: { kind: 'm_rock', rough: 0.95, scale: 0.6, belly: 'm_rock', flat: true },
  eye: { kind: 'm_hide', rough: 0.45, scale: 1.5, belly: 'm_membrane', bellyRough: 0.22, bellyVein: 0.5 },
  saucer: { kind: 'metal', rough: 0.4, metal: 0.7, scale: 1.4, belly: 'metal' },
  kaiju: { kind: 'm_scale', rough: 0.55, scale: 0.8, belly: 'm_plate' },
};

function pivot(parent, x, y, z) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.order = 'YXZ';
  parent.add(p);
  return p;
}

export const EXT_MONSTERS = new Set(['kraken', 'crab', 'serpent', 'golem', 'eye', 'saucer', 'kaiju']);

export function makeExtMonster(color, look = {}) {
  if (!look.monster) return makeOgre(color, look);
  if (BEASTS.has(look.monster)) return makeBeast(color, look);
  const { monster, scale = 2, horn: hornColor = 0xeeeeee, eye = 0xffea00, belly = 0xd7ccc8 } = look;
  // 体（個体ごと。ロジックが emissive を書き、ボスを消すときに dispose）と、色ごとに共有の材質
  const sk = EXT_SKIN[monster] || EXT_SKIN.kaiju;
  const tk = Math.sqrt(Math.max(0.6, scale) / 2);
  // 地色は鮮やかな色ほど暗く、データの色は模様（マスク）の所の差し色に。溜め・被弾の発光は模様の所に集める
  const tn = tone(color);
  const bodyMat = bodyMaterial(color, sk.kind, { roughness: sk.rough, metalness: sk.metal ?? 0, flat: !!sk.flat, scale: sk.scale * tk, macro: 0.2, ...tn, accAmt: 0.45, accK: tn.accK * 1.3, texGlow: 1, glowPow: 2, emisK: 0.6, bFloor: 0.1 });
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  const horn = skinMat(hornColor, 'm_bone', { roughness: 0.45, flat: true, scale: 2.5 });
  const em = eyeMat(eye, 1.4);
  const bel = skinMat(belly, sk.belly, { roughness: sk.bellyRough ?? 0.6, metalness: sk.metal ?? 0, scale: 1.2, ...(sk.bellyVein ? { accAmt: 0.8, accK: sk.bellyVein } : {}) });
  const glowM = glowMat(look.glow ?? eye, 1.6);
  const fin = skinMat(look.fin ?? hornColor, 'm_membrane', { roughness: 0.7, double: true, scale: 0.9 });
  let armL;
  let armR;
  let legL;
  let legR;
  let heads = null;
  /** 触手：根元の pivot から先へ細くなる塊をつなぐ */
  const tentacle = (pv, n, len, w, dir = 1) => {
    let cur = pv;
    for (let i = 0; i < n; i++) {
      const s = 1 - i / (n + 1);
      lump(BALL, i % 2 ? bodyMat : bel, w * s * 1.1, w * s * 1.1, len * 1.15, 0, 0, (len / 2) * dir, cur);
      const nx = pivot(cur, 0, 0, len * dir * 0.95);
      nx.rotation.x = 0.18;
      cur = nx;
    }
    part(cone(w * 0.3, len * 0.6, 4), bodyMat, 0, 0, len * 0.3 * dir, cur).rotation.x = (Math.PI / 2) * dir;
  };

  if (monster === 'kraken') {
    const body = pivot(root, 0, 0, 0);
    part(sphere(1.3, 10, 8), bodyMat, 0, 2.3, -0.3, body).scale.set(1, 1.35, 1.1); // 頭（外套）
    part(sphere(0.9, 8, 6), bel, 0, 1.2, 0.2, body);
    lump(BALL, em, 0.36, 0.36, 0.18, -0.55, 1.75, 0.95, body);
    lump(BALL, em, 0.36, 0.36, 0.18, 0.55, 1.75, 0.95, body);
    lump(BALL, mouthMat(0x050505), 0.1, 0.26, 0.08, -0.55, 1.75, 1.02, body);
    lump(BALL, mouthMat(0x050505), 0.1, 0.26, 0.08, 0.55, 1.75, 1.02, body);
    // 周りの触手（動かない6本）
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.35 + (i / 6) * Math.PI * 1.3;
      const pv = pivot(body, Math.sin(a) * 0.7, 0.7, Math.cos(a) * 0.7);
      pv.rotation.y = a;
      pv.rotation.x = 0.5;
      tentacle(pv, 4, 0.75, 0.38);
    }
    // 前の大きな触手を腕に
    armL = pivot(body, -0.7, 1.0, 0.7);
    tentacle(armL, 5, 0.85, 0.48);
    armL.rotation.set(0.2, -0.35, 0);
    armR = pivot(body, 0.7, 1.0, 0.7);
    tentacle(armR, 5, 0.85, 0.48);
    armR.rotation.set(0.2, 0.35, 0);
    legL = pivot(body, -0.5, 0.6, -0.6);
    legR = pivot(body, 0.5, 0.6, -0.6);
  } else if (monster === 'crab') {
    lump(BALL, bodyMat, 2.9, 1.1, 2.1, 0, 1.25, 0, root); // 甲羅
    lump(BALL, bel, 2.5, 0.55, 1.8, 0, 0.85, 0, root);
    for (let i = 0; i < 4; i++) part(cone(0.18, 0.4, 4), horn, -0.9 + i * 0.6, 1.75, -0.3, root);
    // 目の柄
    for (const sd of [-1, 1]) {
      part(cyl(0.06, 0.06, 0.6, 5), bodyMat, sd * 0.45, 1.9, 0.75, root);
      part(sphere(0.16, 6, 5), em, sd * 0.45, 2.25, 0.75, root);
    }
    // 脚（左右3本ずつ。動かない）
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const pv = pivot(root, sd * 1.3, 1.0, -0.6 + i * 0.5);
        pv.rotation.z = sd * -0.9;
        part(cyl(0.07, 0.13, 1.45, 6), bodyMat, 0, -0.6, 0, pv);
      }
    }
    // はさみ
    const claw = (sd) => {
      const pv = pivot(root, sd * 1.2, 1.3, 0.9);
      lump(BALL, bodyMat, 0.42, 0.42, 1.15, 0, 0, 0.45, pv);
      lump(BALL, bodyMat, 0.85, 0.65, 1.0, 0, 0.1, 1.25, pv);
      lump(BALL, horn, 0.26, 0.24, 0.95, 0, 0.35, 1.95, pv);
      lump(BALL, horn, 0.26, 0.2, 0.85, 0, -0.1, 1.9, pv);
      pv.rotation.y = sd * 0.25;
      return pv;
    };
    armL = claw(-1);
    armR = claw(1);
    legL = pivot(root, -1, 0.5, -0.8);
    legR = pivot(root, 1, 0.5, -0.8);
  } else if (monster === 'serpent') {
    // とぐろの胴と、高く伸びる首
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      lump(BALL, i % 2 ? bodyMat : bel, 1.0, 0.9, 1.45, Math.sin(a) * 1.3, 0.45, Math.cos(a) * 1.3 - 0.3, root).rotation.y = a + Math.PI / 2;
    }
    // 首は後ろへ反ってから前へ曲がる（S字）。頭は前を向く
    const neck = pivot(root, 0, 0.6, 0.3);
    neck.userData.rx = -0.25;
    neck.rotation.x = -0.25;
    let cur = neck;
    const bend = [0.2, 0.4, 0.45, 0.45, 0.3];
    for (let i = 0; i < 5; i++) {
      lump(BALL, i % 2 ? bodyMat : bel, 0.88 - i * 0.06, 0.98, 0.88, 0, 0.4, 0, cur);
      const nx = pivot(cur, 0, 0.62, 0.05);
      nx.rotation.x = bend[i];
      cur = nx;
    }
    cur.rotation.x -= 1.2; // 頭を水平に戻す
    lump(BALL, bodyMat, 0.95, 0.75, 1.5, 0, 0.3, 0.4, cur); // 頭
    lump(BALL, bel, 0.75, 0.32, 0.95, 0, 0.02, 1.0, cur);
    part(box(0.14, 0.14, 0.05), em, -0.3, 0.5, 1.11, cur);
    part(box(0.14, 0.14, 0.05), em, 0.3, 0.5, 1.11, cur);
    for (const sd of [-1, 1]) part(box(0.08, 0.7, 0.5), fin, sd * 0.48, 0.5, 0.1, cur).rotation.z = sd * 0.5; // えら
    for (let i = 0; i < 5; i++) part(cone(0.12, 0.45, 4), fin, Math.sin(i * 1.2) * 1.3, 1.0, Math.cos(i * 1.2) * 1.3 - 0.3, root); // とぐろの背びれ
    heads = [neck];
    // ひれを腕に
    armL = pivot(root, -0.7, 1.6, 0.9);
    part(box(1.4, 0.08, 0.8), fin, -0.7, 0, 0, armL);
    armR = pivot(root, 0.7, 1.6, 0.9);
    part(box(1.4, 0.08, 0.8), fin, 0.7, 0, 0, armR);
    legL = pivot(root, -0.5, 0.3, -1.4);
    legR = pivot(root, 0.5, 0.3, -1.4);
    lump(BALL, bodyMat, 0.6, 0.5, 1.6, 0, 0, -0.6, legL);
  } else if (monster === 'golem') {
    // 岩の塊でできた巨人。ひびの光（glow）を挟む
    lump(ROCK, bodyMat, 1.9, 1.5, 1.3, 0, 2.3, 0, root);
    part(box(1.4, 0.15, 1.25), glowM, 0, 1.75, 0, root);
    lump(ROCK, bodyMat, 1.4, 1.0, 1.1, 0, 1.25, 0, root);
    lump(ROCK, bodyMat, 1.0, 0.85, 0.95, 0, 3.35, 0.15, root); // 頭
    part(box(0.6, 0.12, 0.05), em, 0, 3.4, 0.61, root);
    for (let i = 0; i < 3; i++) part(cone(0.2, 0.6, 4), horn, -0.5 + i * 0.5, 3.1, -0.4, root);
    const arm = (sd) => {
      const pv = pivot(root, sd * 1.2, 2.7, 0);
      lump(ROCK, bodyMat, 0.8, 1.1, 0.8, 0, -0.45, 0, pv);
      part(box(0.8, 0.12, 0.8), glowM, 0, -1.0, 0, pv);
      lump(ROCK, bodyMat, 1.1, 1.05, 1.1, 0, -1.6, 0.05, pv); // 拳
      return pv;
    };
    armL = arm(-1);
    armR = arm(1);
    const leg = (sd) => {
      const pv = pivot(root, sd * 0.45, 0.85, 0);
      lump(ROCK, bodyMat, 0.8, 1.0, 0.85, 0, -0.45, 0, pv);
      return pv;
    };
    legL = leg(-1);
    legR = leg(1);
  } else if (monster === 'eye') {
    const body = pivot(root, 0, 2.6, 0);
    part(sphere(1.2, 12, 10), bel, 0, 0, 0, body);
    part(cyl(0.65, 0.65, 0.12, 14), bodyMat, 0, 0, 1.12, body).rotation.x = Math.PI / 2; // 虹彩
    part(cyl(0.3, 0.3, 0.14, 10), em, 0, 0, 1.18, body).rotation.x = Math.PI / 2; // 瞳
    part(box(2.6, 0.18, 0.4), bodyMat, 0, 1.0, 0, body).rotation.z = 0.08; // まぶたの縁
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pv = pivot(body, Math.sin(a) * 0.8, -0.7, Math.cos(a) * 0.8);
      pv.rotation.x = Math.PI / 2 + 0.4;
      pv.rotation.y = a;
      tentacle(pv, 3, 0.5, 0.2);
    }
    armL = pivot(body, -1.1, 0.2, 0.2);
    part(cyl(0.1, 0.1, 1.3, 5), bodyMat, -0.55, 0, 0, armL).rotation.z = Math.PI / 2;
    part(sphere(0.22, 6, 5), em, -1.25, 0, 0, armL);
    armR = pivot(body, 1.1, 0.2, 0.2);
    part(cyl(0.1, 0.1, 1.3, 5), bodyMat, 0.55, 0, 0, armR).rotation.z = Math.PI / 2;
    part(sphere(0.22, 6, 5), em, 1.25, 0, 0, armR);
    legL = pivot(body, -0.3, -1, 0);
    legR = pivot(body, 0.3, -1, 0);
  } else if (monster === 'saucer') {
    const body = pivot(root, 0, 2.2, 0);
    part(cyl(2.2, 1.4, 0.45, 18), bodyMat, 0, 0, 0, body);
    part(cyl(1.4, 2.2, 0.25, 18), skinMat(look.metal ?? 0x90a4ae, 'metal', { metalness: 0.75, roughness: 0.35, scale: 1.5 }), 0, -0.33, 0, body);
    part(sphere(0.95, 12, 8), glassMat(look.dome ?? 0x80deea, 0.5, 0.85), 0, 0.35, 0, body).scale.y = 0.7;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      part(sphere(0.14, 5, 4), glowM, Math.sin(a) * 1.95, 0, Math.cos(a) * 1.95, body);
    }
    part(cyl(0.6, 0.9, 0.3, 10), glowM, 0, -0.55, 0, body); // 下の光
    armL = pivot(body, -1.0, -0.5, 0.6);
    part(box(0.12, 1.2, 0.12), horn, 0, -0.6, 0, armL);
    part(box(0.35, 0.2, 0.35), em, 0, -1.25, 0, armL);
    armR = pivot(body, 1.0, -0.5, 0.6);
    part(box(0.12, 1.2, 0.12), horn, 0, -0.6, 0, armR);
    part(box(0.35, 0.2, 0.35), em, 0, -1.25, 0, armR);
    legL = pivot(body, -0.5, -0.6, -0.5);
    legR = pivot(body, 0.5, -0.6, -0.5);
  } else {
    // kaiju：二足で立つ宇宙怪獣。背びれ（glow）・長い尾・大きな顎
    lump(BALL, bodyMat, 1.75, 2.1, 1.45, 0, 2.4, 0, root); // 胴
    lump(BALL, bel, 1.3, 1.6, 0.5, 0, 2.3, 0.6, root);
    const head = pivot(root, 0, 3.4, 0.4);
    head.userData.rx = 0;
    lump(BALL, bodyMat, 1.05, 0.85, 1.35, 0, 0.3, 0.4, head);
    lump(BALL, bodyMat, 0.9, 0.36, 1.0, 0, -0.12, 0.75, head); // 下顎
    for (let i = 0; i < 4; i++) part(cone(0.06, 0.2, 3), horn, -0.3 + i * 0.2, -0.0, 1.2, head).rotation.x = Math.PI;
    part(box(0.16, 0.12, 0.05), em, -0.3, 0.45, 1.01, head);
    part(box(0.16, 0.12, 0.05), em, 0.3, 0.45, 1.01, head);
    for (const sd of [-1, 1]) part(cone(0.12, 0.7, 4), horn, sd * 0.35, 0.85, 0.1, head).rotation.z = sd * -0.4;
    heads = [head];
    // 背びれ（光る結晶）
    for (let i = 0; i < 6; i++) {
      const s = 1 - Math.abs(i - 1.5) * 0.15;
      part(cone(0.28 * s, 1.0 * s, 4), glowM, 0, 3.3 - i * 0.35, -0.6 - i * 0.35, root).rotation.x = -0.5;
    }
    // 尾
    let cur = pivot(root, 0, 1.7, -0.6);
    for (let i = 0; i < 5; i++) {
      lump(BALL, bodyMat, 0.85 - i * 0.12, 0.75 - i * 0.1, 1.25, 0, 0, -0.5, cur);
      part(cone(0.12, 0.4, 4), glowM, 0, 0.4 - i * 0.04, -0.5, cur);
      const nx = pivot(cur, 0, 0, -0.95);
      nx.rotation.x = 0.12;
      cur = nx;
    }
    const arm = (sd) => {
      const pv = pivot(root, sd * 0.95, 2.9, 0.3);
      lump(BALL, bodyMat, 0.46, 1.0, 0.46, 0, -0.4, 0.1, pv);
      part(box(0.5, 0.3, 0.5), horn, 0, -0.95, 0.2, pv);
      return pv;
    };
    armL = arm(-1);
    armR = arm(1);
    const leg = (sd) => {
      const pv = pivot(root, sd * 0.6, 1.5, 0);
      lump(BALL, bodyMat, 0.85, 1.6, 0.95, 0, -0.7, 0, pv);
      part(box(0.9, 0.25, 1.2), horn, 0, -1.4, 0.2, pv);
      return pv;
    };
    legL = leg(-1);
    legR = leg(1);
  }
  group.scale.setScalar(scale);
  return { group, root, armL, armR, legL, legR, bodyMat, heads };
}
