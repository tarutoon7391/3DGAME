// 竜・獣・多頭の蛇の脚と翼（W2 材質担当 M）。boss_beast.js から使う。原点＝回す軸（pivot）、右（+X）側を作って左は反転
// 脚：筋肉のふくらみ→関節の折れ（ひじ・ひざ・かかと）→足先（指と爪）。正面から見ても柱に見えないように、
//     太もも・前腕は太く、手首・足首は細く、足先は指を開いて横に広げる
// 翼：骨（上腕・前腕・4本の指）と膜。膜は指の間ごとに細かく分け、骨の近くは厚く暗く、真ん中は薄く透けた明るさ（頂点色 R・B）
import * as THREE from 'three';
import { cached, kit, tube, spikeGeo, shadeY, hornGeo, aim, frame } from './monster_parts.js';
import { isHigh } from '../quality.js';

const S4 = shadeY(spikeGeo(4), 0.5, 1.1);
const B = new THREE.SphereGeometry(1, 8, 6);
const B2 = new THREE.SphereGeometry(1, 10, 8);
const UP = { sides: 8, up: [0, 0, -1] }; // 縦に伸びる筒（rx＝横幅、ry＝前後）
const CLAW = 0.3; // 爪・とげは体の形に入れて暗く塗る（頂点色の明るさ）。描画の回数を増やさないため

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 足先の指と爪（p＝足の甲の前の端。n 本を横に開く。爪は下へ曲がる） */
function toes(K, M, p, n, spread, len, r, claw) {
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0;
    const dx = u * spread;
    const a = [p[0] + dx * 0.4, p[1], p[2]];
    const b = [p[0] + dx, p[1] - 0.03, p[2] + len * (1 - Math.abs(u) * 0.35)];
    K.add('body', { g: tube([[...a, r, r * 0.85], [...b, r * 0.85, r * 0.7]], { sides: 6, cap0: 0.02, cap1: r * 0.5 }) }, M);
    K.add('body', { g: hornGeo(claw, r * 0.75, 1.0, 5, 4), m: aim([b[0], b[1] + r * 0.1, b[2] + r * 0.3], [dx * 0.8, -0.25, 1], [0, 1, 0], 1), c: CLAW }, M);
  }
}

/** 獣の前脚：肩の筋肉→上腕→ひじ→前腕→手首→足先（4本の指と爪） */
function frontPaw(K, M) {
  const add = (it) => K.add('body', it, M);
  add({ g: B2, p: [0.04, 0.45, -0.05], s: [0.27, 0.5, 0.38] });
  add({ g: tube([[0.04, 0.55, 0.02, 0.21, 0.24], [0.07, 0.15, -0.06, 0.2, 0.22], [0.1, -0.2, -0.16, 0.15, 0.17]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.1, -0.22, -0.26], s: [0.12, 0.13, 0.12] }); // ひじ
  add({ g: B2, p: [0.1, -0.36, -0.06], s: [0.15, 0.21, 0.15] }); // 前腕の筋肉
  add({ g: tube([[0.1, -0.2, -0.14, 0.15, 0.16], [0.09, -0.5, -0.06, 0.125, 0.13], [0.08, -0.84, 0.0, 0.085, 0.09]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.08, -0.87, 0.02], s: [0.1, 0.09, 0.1] }); // 手首
  add({ g: tube([[0.08, -0.87, 0.02, 0.09, 0.085], [0.09, -1.03, 0.14, 0.1, 0.075]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.09, -1.1, 0.19], s: [0.16, 0.07, 0.16] }); // 足の甲
  toes(K, M, [0.09, -1.11, 0.27], 4, 0.26, 0.11, 0.05, 0.13);
  K.add('body', { g: S4, p: [0.02, -0.82, -0.05], dir: [-0.4, -0.6, -0.5], s: [0.02, 0.09, 0.02], c: CLAW }, M); // 狼爪
}

/** 獣の後ろ脚：もも→ひざ（前へ）→すね→かかと（後ろへ）→足先 */
function hindPaw(K, M) {
  const add = (it) => K.add('body', it, M);
  add({ g: B2, p: [0.06, 0.22, -0.02], s: [0.33, 0.56, 0.48] });
  add({ g: tube([[0.06, 0.3, 0.02, 0.26, 0.28], [0.09, -0.05, 0.14, 0.23, 0.26], [0.11, -0.38, 0.2, 0.16, 0.17]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.11, -0.4, 0.26], s: [0.11, 0.12, 0.11] }); // ひざ
  add({ g: B2, p: [0.11, -0.5, 0.06], s: [0.13, 0.2, 0.16] }); // ふくらはぎ
  add({ g: tube([[0.11, -0.38, 0.2, 0.16, 0.16], [0.11, -0.6, 0.0, 0.12, 0.12], [0.1, -0.78, -0.22, 0.085, 0.085]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.1, -0.8, -0.27], s: [0.085, 0.09, 0.09] }); // かかと
  add({ g: tube([[0.1, -0.79, -0.24, 0.085, 0.085], [0.1, -0.98, -0.08, 0.08, 0.075], [0.1, -1.05, 0.04, 0.085, 0.065]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.1, -1.1, 0.08], s: [0.15, 0.07, 0.16] });
  toes(K, M, [0.1, -1.11, 0.16], 4, 0.24, 0.1, 0.048, 0.12);
}

/** 竜の後ろ脚：太いもも→ひざ→すね→逆に曲がる足首（けづめ）→3本の前の指と後ろの1本（大きな爪） */
function talon(K, M) {
  const add = (it) => K.add('body', it, M);
  add({ g: B2, p: [0.08, 0.2, 0.0], s: [0.34, 0.58, 0.48] });
  add({ g: tube([[0.06, 0.25, 0.0, 0.26, 0.28], [0.1, -0.12, 0.2, 0.22, 0.24], [0.13, -0.42, 0.32, 0.16, 0.17]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.13, -0.44, 0.38], s: [0.12, 0.12, 0.11] }); // ひざ
  add({ g: tube([[0.13, -0.42, 0.32, 0.16, 0.16], [0.13, -0.66, 0.08, 0.12, 0.12], [0.13, -0.84, -0.14, 0.09, 0.09]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.13, -0.86, -0.19], s: [0.09, 0.1, 0.1] }); // 足首（逆関節）
  K.add('body', { g: S4, p: [0.13, -0.86, -0.27], dir: [0, -0.35, -1], s: [0.035, 0.16, 0.035], c: CLAW }, M); // けづめ
  add({ g: tube([[0.13, -0.85, -0.15, 0.095, 0.095], [0.13, -1.02, -0.02, 0.09, 0.08], [0.13, -1.08, 0.08, 0.095, 0.07]], { ...UP, cap0: false, cap1: false }) });
  add({ g: B, p: [0.13, -1.1, 0.1], s: [0.13, 0.07, 0.14] });
  toes(K, M, [0.13, -1.11, 0.16], 3, 0.42, 0.28, 0.06, 0.22);
  // 後ろの指
  add({ g: tube([[0.13, -1.09, 0.02, 0.05, 0.045], [0.13, -1.13, -0.16, 0.04, 0.035]], { sides: 6, cap0: 0.02, cap1: 0.02 }) });
  K.add('body', { g: hornGeo(0.15, 0.035, 1.0, 5, 4), m: aim([0.13, -1.13, -0.17], [0, -0.3, -1], [0, 1, 0], 1), c: CLAW }, M);
}

/** 多頭の蛇の短い脚 */
function stub(K, M) {
  const add = (it) => K.add('body', it, M);
  add({ g: B2, p: [0.06, 0.05, 0], s: [0.3, 0.32, 0.36] });
  add({ g: tube([[0.06, 0.0, 0.0, 0.19, 0.19], [0.08, -0.3, 0.06, 0.15, 0.14], [0.08, -0.42, 0.12, 0.12, 0.08]], { ...UP, cap0: false, cap1: 0.03 }) });
  add({ g: B, p: [0.08, -0.46, 0.18], s: [0.14, 0.06, 0.14] });
  toes(K, M, [0.08, -0.47, 0.24], 3, 0.22, 0.09, 0.045, 0.12);
}

const LEGS = { front: frontPaw, hind: hindPaw, talon, stub };

/** 脚の形（材質ごと）。kind：'front' | 'hind' | 'talon' | 'stub'。shade：体の陰の関数 */
export function legKit(kind, side, shade) {
  return cached(`leg_${kind}${side}_${isHigh() ? 1 : 0}`, () => {
    const K = kit();
    LEGS[kind](K, side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null);
    return K.finish({ shade: { body: shade } });
  });
}

/** 動かない前脚（竜・翼の獣・多頭の蛇）を root の kit に足す（左右。s＝大きさ） */
export function staticLegs(K, kind, x, y, z, s = 1) {
  for (const sd of [-1, 1]) {
    const M = frame([sd * x, y, z], [0, 0, 0], s);
    if (sd < 0) M.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    LEGS[kind](K, M);
  }
}

// ---------------- 翼 ----------------
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// たたんだ形と広げた形（open で混ぜる）。S＝肩、E＝ひじ、W＝手首、F＝指先、BK＝膜の後ろの端（体側）
const FOLD = { E: [0.7, 0.75, -0.4], W: [1.45, 1.42, 0.05], F: [[2.5, 1.3, -1.05], [2.2, 0.38, -1.7], [1.68, -0.3, -1.9], [1.1, -0.55, -1.72]], BK: [0.1, -0.5, -1.25] };
const OPEN = { E: [0.95, 0.5, -0.2], W: [2.0, 1.05, 0.05], F: [[3.85, 1.25, -0.45], [3.6, 0.25, -1.1], [2.85, -0.45, -1.45], [1.85, -0.62, -1.5]], BK: [0.05, -0.45, -1.35] };

/** 膜の1枚（指 a と指 b の間。頂点 W から外へ）。後ろの縁は内へくぼみ、真ん中は少し下へたるむ */
function panel(pos, col, idx, W, a, b, scallop, U, Vn) {
  const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3(...a).sub(new THREE.Vector3(...W)), new THREE.Vector3(...b).sub(new THREE.Vector3(...W))).normalize();
  if (nrm.y > 0) nrm.negate(); // たるみは下へ
  const base = pos.length / 3;
  for (let j = 0; j <= Vn; j++) {
    const v = j / Vn;
    for (let i = 0; i <= U; i++) {
      const u = i / U;
      const e = lerp3(lerp3(a, b, u), W, scallop * 4 * u * (1 - u));
      const sag = 0.1 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      const p = lerp3(W, e, v);
      pos.push(p[0] + nrm.x * sag, p[1] + nrm.y * sag, p[2] + nrm.z * sag);
      const d = Math.min(u, 1 - u) * 2; // 0＝骨のそば、1＝膜の真ん中
      col.push(0.62 + 0.38 * smooth(0.0, 0.7, d) * (0.55 + 0.45 * v), 0, 0.85 * smooth(0.15, 0.85, d) * smooth(0.1, 0.55, v));
    }
  }
  for (let j = 0; j < Vn; j++) {
    for (let i = 0; i < U; i++) {
      const k = base + j * (U + 1) + i;
      idx.push(k, k + 1, k + U + 1, k + 1, k + U + 2, k + U + 1);
    }
  }
}

/** 翼の形（右＝+X。左は反転）。open：開き具合（0＝たたむ〜1＝広げる）。左右で違う値にして紋章のような左右対称を崩す */
export function wingKit(side, open, shade) {
  const hi = isHigh();
  return cached(`wing${side}_${open}_${hi ? 1 : 0}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const S = [0, 0, 0];
    const E = lerp3(FOLD.E, OPEN.E, open);
    const W = lerp3(FOLD.W, OPEN.W, open);
    const F = FOLD.F.map((f, i) => lerp3(f, OPEN.F[i], open));
    const BK = lerp3(FOLD.BK, OPEN.BK, open);
    const bone = (a, b, r0, r1, mid = null) => K.add('body', { g: tube(mid ? [[...a, r0, r0], [...mid, (r0 + r1) * 0.55, (r0 + r1) * 0.55], [...b, r1, r1]] : [[...a, r0, r0], [...b, r1, r1]], { sides: 6, up: [0, 0, 1], cap0: 0.03, cap1: 0.02 }) }, M);
    // 骨：付け根ほど太い。肩・ひじ・手首にこぶ
    K.add('body', { g: B2, p: [0.1, 0.03, -0.02], r: [0, 0, 0.45], s: [0.24, 0.17, 0.24] }, M);
    bone(S, E, 0.17, 0.12);
    K.add('body', { g: B, p: E, s: 0.125 }, M);
    bone(E, W, 0.12, 0.085);
    K.add('body', { g: B, p: W, s: [0.11, 0.1, 0.11] }, M);
    F.forEach((f, i) => bone(W, f, 0.075 - i * 0.008, 0.016, lerp3(W, f, 0.3)));
    // 爪：手首の親指（大きい）・指先・腕の前縁のとげ
    K.add('body', { g: hornGeo(0.32, 0.055, 0.9, 5, 5), m: aim([W[0] + 0.03, W[1] + 0.06, W[2] + 0.05], [0.2, 0.55, 0.8], [0, -1, 0], 1), c: CLAW }, M);
    F.forEach((f, i) => {
      const d = [f[0] - W[0], f[1] - W[1], f[2] - W[2]];
      K.add('body', { g: hornGeo(i === 0 ? 0.24 : 0.17, 0.03, 0.8, 4, 4), m: aim(f, d, [0, -1, 0], 1), c: CLAW }, M);
    });
    for (let i = 0; i < 4; i++) {
      const t = 0.2 + i * 0.22;
      const p = [S[0] + (W[0] - S[0]) * t, S[1] + (W[1] - S[1]) * t + 0.08, S[2] + (W[2] - S[2]) * t + 0.06];
      K.add('body', { g: S4, p, dir: [-0.2, 0.75, 0.6], s: [0.03, 0.14 - i * 0.015, 0.03], c: CLAW * 1.4 }, M);
    }
    // 膜：指の間の4枚＋腕の後ろの1枚（体側へ）
    const pos = [];
    const col = [];
    const idx = [];
    const U = hi ? 4 : 2;
    const Vn = hi ? 3 : 2;
    const ring = [...F, BK];
    for (let i = 0; i < ring.length - 1; i++) panel(pos, col, idx, W, ring[i], ring[i + 1], i === ring.length - 2 ? 0.12 : 0.22, U, Vn);
    const base = pos.length / 3;
    for (const [p, r, bb] of [[W, 0.62, 0], [BK, 0.85, 0.2], [S, 0.62, 0], [E, 0.62, 0]]) {
      pos.push(...p);
      col.push(r, 0, bb);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.userData.packed = true;
    g.setIndex(idx);
    g.computeVertexNormals();
    K.add('memb', { g }, M);
    return K.finish({ shade: { body: shade } });
  });
}
