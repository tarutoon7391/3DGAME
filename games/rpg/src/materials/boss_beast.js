// 竜・獣・多頭の蛇の体（W2 材質担当 M）。models.js の makeMonsterModel → models_ext.js の makeExtMonster から呼ばれる
//   dragon：armL/armR＝翼、legL/legR＝後ろ脚（前脚は動かない） / beast：armL/armR＝前脚（wings なら翼にして前脚は動かない）
//   hydra：armL/armR＝左右の首（真ん中の首は動かない）。heads（三つ首の左右の首）は噛みつきで首を振る
// 回す軸（pivot）の位置は元の箱のモデルと同じ（boss.js・bossmoves.js の技の動きがそのまま合うように）
// 形は種類ごとに1回だけ作って使い回す（cached）。同じ親・同じ材質の部品は1つにまとめてある（描画の回数が元より少ない）
import * as THREE from 'three';
import { cached, tube, blob, spikeGeo, shadeY, hornGeo, frame, kit, attach, pivot, along, bodyMaterial, skinMat, boneMat, eyeMat, mouthMat, fiery } from './monster_parts.js';

const TOOTH = 0xf1e9d6; // 牙の色
const STRIPE = 0.42; // 背中の暗い筋の強さ（頂点色）
const S4 = shadeY(spikeGeo(4), 0.5, 1.1); // とげ・爪（根元が暗く先が明るい）
const T4 = shadeY(spikeGeo(4), 0.78, 1.05); // 牙
const S5 = spikeGeo(5); // たてがみの房・ひれ

// ---------------- 頭 ----------------
/** 頭。M＝置き場所（原点＝首とつながる所、+Z が鼻先）。style：'dragon' | 'beast' | 'snake' */
function head(K, M, style) {
  const { add, mir } = K;
  if (style === 'dragon') {
    add('body', { g: tube([[0, 0.1, -0.14, 0.2, 0.19], [0, 0.17, 0.14, 0.29, 0.26], [0, 0.13, 0.45, 0.25, 0.2], [0, 0.07, 0.8, 0.18, 0.14], [0, 0.04, 1.08, 0.13, 0.1]], { sides: 9, cap0: 0.04, cap1: 0.05 }) }, M);
    add('body', { g: tube([[0, -0.1, 0.02, 0.2, 0.1], [0, -0.2, 0.42, 0.17, 0.08], [0, -0.28, 0.76, 0.13, 0.065], [0, -0.32, 1.0, 0.09, 0.05]], { sides: 8, cap0: 0.03, cap1: 0.04 }) }, M);
    add('dark', { g: blob(), p: [0, -0.13, 0.55], s: [0.12, 0.07, 0.42] }, M);
    for (let k = 0; k < 5; k++) {
      const z = 0.36 + k * 0.16;
      const w = 0.2 - k * 0.022;
      mir('teeth', { g: T4, p: [w * 0.8, -0.05, z], dir: [0, -1, 0.12], s: [0.026, k === 4 ? 0.15 : 0.1, 0.026] }, M);
      if (k < 4) mir('teeth', { g: T4, p: [w * 0.72, -0.17 - k * 0.025, z + 0.06], dir: [0, 1, 0.2], s: [0.022, 0.08, 0.022] }, M);
    }
    mir('eye', { g: blob(), p: [0.25, 0.21, 0.36], r: [0, 0.6, 0], s: [0.056, 0.042, 0.072] }, M);
    mir('dark', { g: blob(), p: [0.293, 0.21, 0.39], r: [0, 0.6, 0], s: [0.012, 0.038, 0.022] }, M);
    mir('body', { g: blob(), p: [0.21, 0.3, 0.33], r: [0.25, 0.35, -0.3], s: [0.1, 0.05, 0.17] }, M);
    mir('horn', { g: hornGeo(0.95, 0.085, 0.9), p: [0.15, 0.3, 0.02], r: [-1.0, 0, -0.35] }, M);
    mir('horn', { g: hornGeo(0.55, 0.055, 0.6), p: [0.24, 0.17, -0.02], r: [-1.35, 0, -0.95] }, M);
    mir('horn', { g: S4, p: [0.23, -0.06, 0.14], dir: [0.6, -0.1, -0.8], s: [0.045, 0.22, 0.045], c: 0.8 }, M);
    add('horn', { g: S4, p: [0, 0.15, 0.92], dir: [0, 0.9, 0.35], s: [0.04, 0.13, 0.04], c: 0.9 }, M);
  } else if (style === 'beast') {
    add('body', { g: tube([[0, 0.12, -0.12, 0.26, 0.26], [0, 0.18, 0.15, 0.33, 0.3], [0, 0.13, 0.4, 0.28, 0.24], [0, 0.05, 0.62, 0.2, 0.17], [0, 0.02, 0.82, 0.16, 0.13]], { sides: 9, cap0: 0.04, cap1: 0.05 }) }, M);
    add('body', { g: tube([[0, -0.14, 0.05, 0.24, 0.12], [0, -0.22, 0.38, 0.19, 0.09], [0, -0.3, 0.65, 0.14, 0.07], [0, -0.33, 0.8, 0.1, 0.05]], { sides: 8, cap0: 0.03, cap1: 0.04 }) }, M);
    add('dark', { g: blob(), p: [0, -0.15, 0.48], s: [0.15, 0.08, 0.34] }, M);
    add('dark', { g: blob(), p: [0, 0.09, 0.86], s: [0.085, 0.055, 0.045] }, M); // 鼻
    mir('teeth', { g: T4, p: [0.115, -0.08, 0.7], dir: [0, -1, 0.1], s: [0.036, 0.2, 0.036] }, M); // 上の大きな牙
    mir('teeth', { g: T4, p: [0.09, -0.24, 0.66], dir: [0, 1, 0.15], s: [0.03, 0.13, 0.03] }, M);
    for (let k = 0; k < 3; k++) {
      mir('teeth', { g: T4, p: [0.16 - k * 0.012, -0.07, 0.36 + k * 0.1], dir: [0, -1, 0], s: [0.022, 0.07, 0.022] }, M);
      mir('teeth', { g: T4, p: [0.14 - k * 0.015, -0.2, 0.3 + k * 0.1], dir: [0, 1, 0], s: [0.02, 0.06, 0.02] }, M);
    }
    mir('eye', { g: blob(), p: [0.255, 0.24, 0.36], r: [0, 0.55, 0], s: [0.05, 0.04, 0.06] }, M);
    mir('dark', { g: blob(), p: [0.295, 0.24, 0.38], r: [0, 0.55, 0], s: [0.012, 0.036, 0.022] }, M);
    mir('body', { g: blob(), p: [0.22, 0.33, 0.33], r: [0.3, 0.35, -0.35], s: [0.11, 0.055, 0.15] }, M);
    mir('body', { g: S4, p: [0.24, 0.36, -0.04], dir: [0.45, 0.8, -0.35], s: [0.1, 0.3, 0.05] }, M); // 耳
    mir('horn', { g: hornGeo(0.75, 0.08, 0.85), p: [0.16, 0.36, 0.06], r: [-0.55, 0, -0.55] }, M);
  } else {
    add('body', { g: tube([[0, 0.06, -0.12, 0.2, 0.15], [0, 0.1, 0.15, 0.26, 0.19], [0, 0.07, 0.45, 0.21, 0.14], [0, 0.03, 0.75, 0.14, 0.09], [0, 0.01, 0.92, 0.1, 0.07]], { sides: 9, cap0: 0.04, cap1: 0.04 }) }, M);
    add('body', { g: tube([[0, -0.08, 0.0, 0.19, 0.08], [0, -0.17, 0.4, 0.16, 0.06], [0, -0.24, 0.7, 0.11, 0.05], [0, -0.27, 0.85, 0.08, 0.04]], { sides: 8, cap0: 0.03, cap1: 0.03 }) }, M);
    add('dark', { g: blob(), p: [0, -0.1, 0.5], s: [0.11, 0.06, 0.36] }, M);
    mir('teeth', { g: T4, p: [0.085, -0.04, 0.72], dir: [0, -1, 0.15], s: [0.026, 0.18, 0.026] }, M);
    mir('eye', { g: blob(), p: [0.215, 0.15, 0.3], r: [0, 0.6, 0], s: [0.045, 0.035, 0.055] }, M);
    mir('dark', { g: blob(), p: [0.25, 0.15, 0.32], r: [0, 0.6, 0], s: [0.01, 0.03, 0.018] }, M);
    mir('body', { g: blob(), p: [0.18, 0.22, 0.28], r: [0.2, 0.3, -0.3], s: [0.09, 0.04, 0.14] }, M);
    add('horn', { g: hornGeo(0.6, 0.065, 0.9), p: [0, 0.2, 0.02], r: [-1.25, 0, 0] }, M);
    mir('horn', { g: S5, p: [0.2, 0.08, -0.05], dir: [0.7, 0.35, -0.6], s: [0.05, 0.32, 0.13], c: 0.85 }, M); // えらのひれ
  }
}

// ---------------- 翼 ----------------
/** 骨と膜の翼（右＝+X 側。左は反転）。原点＝肩（pivot）。指の間の膜は後縁が内へくぼみ、少しふくらむ */
function wingKit(side) {
  return cached(`wing${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const S = [0, 0, 0];
    const E = [0.95, 0.5, -0.2];
    const W = [2.0, 1.05, 0.05];
    const F = [[3.85, 1.25, -0.45], [3.6, 0.25, -1.1], [2.85, -0.45, -1.45], [1.85, -0.62, -1.5]];
    const B = [0.05, -0.45, -1.35];
    const bone = (a, b, r0, r1) => K.add('body', { g: tube([[...a, r0, r0], [...b, r1, r1]], { sides: 6, up: [0, 0, 1], cap0: 0.03, cap1: 0.02 }) }, M);
    K.add('body', { g: blob(), p: [0.12, 0.03, -0.02], r: [0, 0, 0.45], s: [0.2, 0.14, 0.2] }, M);
    bone(S, E, 0.14, 0.11);
    bone(E, W, 0.11, 0.075);
    F.forEach((f, i) => bone(W, f, 0.065 - i * 0.008, 0.016));
    K.add('horn', { g: S4, p: [W[0] + 0.03, W[1] + 0.05, W[2] + 0.04], dir: [0.15, 0.55, 0.85], s: [0.05, 0.24, 0.05], c: 0.85 }, M);
    K.add('horn', { g: S4, p: [F[0][0], F[0][1], F[0][2]], dir: [0.8, 0.15, -0.3], s: [0.03, 0.18, 0.03], c: 0.9 }, M);
    // 指先の小さな爪と、腕の前縁のとげ
    for (let i = 1; i < F.length; i++) K.add('horn', { g: S4, p: F[i], dir: [F[i][0] - W[0], F[i][1] - W[1], F[i][2] - W[2]], s: [0.022, 0.12, 0.022], c: 0.85 }, M);
    for (let i = 0; i < 4; i++) {
      const t = 0.2 + i * 0.22;
      const p = [S[0] + (W[0] - S[0]) * t, S[1] + (W[1] - S[1]) * t + 0.08, S[2] + (W[2] - S[2]) * t + 0.06];
      K.add('horn', { g: S4, p, dir: [-0.2, 0.75, 0.6], s: [0.03, 0.14 - i * 0.015, 0.03], c: 0.85 }, M);
    }
    // 膜：手首 W から扇形に。指先どうしの間はくぼませ（M）、真ん中を少し後ろ下へふくらませる（C）
    const pos = [];
    const idx = [];
    const v = (p) => (pos.push(p[0], p[1], p[2]), pos.length / 3 - 1);
    const lerp = (a, b, t) => a.map((x, j) => x + (b[j] - x) * t);
    const iW = v(W);
    const ring = [...F, B];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i];
      const b = ring[i + 1];
      const mid = lerp(lerp(a, b, 0.5), W, i === ring.length - 2 ? 0.12 : 0.22);
      const c = [(W[0] + a[0] + b[0]) / 3, (W[1] + a[1] + b[1]) / 3 - 0.12, (W[2] + a[2] + b[2]) / 3 - 0.12];
      const ia = v(a);
      const im = v(mid);
      const ib = v(b);
      const ic = v(c);
      idx.push(iW, ia, ic, ia, im, ic, im, ib, ic, ib, iW, ic);
    }
    const iB = v(B);
    const iS = v(S);
    const iE = v(E);
    idx.push(iW, iB, iS, iW, iS, iE);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    K.add('memb', { g }, M);
    return K.finish({ stripe: STRIPE });
  });
}

// ---------------- 脚 ----------------
/** 爪の並び（足先 p から前へ） */
function claws(K, M, p, n, spread, len, dir = [0, -0.45, 1]) {
  for (let i = 0; i < n; i++) {
    const x = p[0] + (i - (n - 1) / 2) * spread;
    K.add('horn', { g: S4, p: [x, p[1], p[2]], dir, s: [len * 0.28, len, len * 0.24], c: 0.75 }, M);
  }
}

/** 脚（原点＝pivot）。kind：'hind'（太もも・かかと）/ 'front'（肩・肘・前足）/ 'stub'（多頭の蛇の短い脚） */
function legKit(kind, side) {
  return cached(`leg_${kind}${side}`, () => {
    const K = kit();
    const M = side < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null;
    const up = { sides: 8, up: [0, 0, -1] };
    if (kind === 'hind') {
      K.add('body', { g: blob(9, 7), p: [0.08, 0.25, -0.02], r: [-0.3, 0, 0], s: [0.3, 0.5, 0.42] }, M);
      K.add('body', { g: tube([[0.06, 0.15, 0.05, 0.22, 0.22], [0.08, -0.48, 0.3, 0.16, 0.16], [0.07, -0.9, -0.1, 0.11, 0.11], [0.06, -1.1, 0.04, 0.1, 0.09]], { ...up, cap0: false, cap1: 0.03 }) }, M);
      for (const dx of [-0.1, 0, 0.1]) K.add('body', { g: tube([[0.06, -1.12, 0.04, 0.065, 0.055], [0.06 + dx * 1.4, -1.16, 0.34, 0.045, 0.04]], { sides: 6, cap0: 0.02, cap1: 0.02 }) }, M);
      claws(K, M, [0.06, -1.15, 0.38], 3, 0.14, 0.16);
      K.add('horn', { g: S4, p: [0.06, -0.95, -0.14], dir: [0, -0.5, -1], s: [0.035, 0.14, 0.035], c: 0.75 }, M);
    } else if (kind === 'front') {
      K.add('body', { g: blob(9, 7), p: [0.05, 0.42, -0.05], s: [0.26, 0.5, 0.36] }, M);
      K.add('body', { g: tube([[0.04, 0.55, 0, 0.2, 0.2], [0.05, -0.22, -0.1, 0.17, 0.16], [0.03, -0.85, 0.02, 0.135, 0.13], [0.03, -1.06, 0.12, 0.13, 0.085]], { ...up, cap0: false, cap1: 0.03 }) }, M);
      K.add('body', { g: blob(), p: [0.05, -0.24, -0.13], s: [0.15, 0.17, 0.15] }, M); // ひじ
      K.add('body', { g: blob(), p: [0.03, -1.1, 0.16], s: [0.16, 0.09, 0.2] }, M);
      claws(K, M, [0.03, -1.12, 0.33], 4, 0.075, 0.15);
    } else {
      K.add('body', { g: blob(9, 7), p: [0.06, 0.05, 0], s: [0.3, 0.32, 0.36] }, M);
      K.add('body', { g: tube([[0.06, 0.0, 0.0, 0.19, 0.19], [0.08, -0.38, 0.06, 0.15, 0.14], [0.08, -0.46, 0.14, 0.13, 0.08]], { ...up, cap0: false, cap1: 0.03 }) }, M);
      claws(K, M, [0.08, -0.48, 0.3], 3, 0.1, 0.14);
    }
    return K.finish({ stripe: STRIPE });
  });
}

/** 静かな前脚（竜・翼の獣・多頭の蛇の前脚は動かない）を root の kit に足す */
function staticLegs(K, kind, x, y, z, s = 1) {
  const n = legKit(kind, 1);
  for (const sd of [-1, 1]) {
    const M = frame([sd * x, y, z], [0, 0, 0], s);
    if (sd < 0) M.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    for (const k of Object.keys(n)) K.add(k, { g: n[k] }, M);
  }
}

// ---------------- 胴（root に付く部分） ----------------
/** 背中のとげ（道筋の上に並べる） */
function dorsal(K, path, from, to, count, size, lean = -0.55) {
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * i) / Math.max(1, count - 1);
    const [x, y, z, , ry] = along(path, t);
    const s = size * (0.45 + 0.55 * Math.min(1, ry / 0.5)) * (i % 2 ? 0.8 : 1);
    K.add('horn', { g: S4, p: [x, y + ry * 0.88, z], dir: [0, 1, lean], s: [s * 0.32, s, s * 0.45], c: 0.85 }, null);
  }
}

/** たてがみ：首のまわりと肩に毛の房を放射状に並べる。c＝首の中心、ax＝首の向き */
function mane(K, M, c, ax, r, n, len, from = -2.6, to = 2.6, back = 0.6) {
  const A = new THREE.Vector3(...ax).normalize();
  const R = new THREE.Vector3(1, 0, 0);
  const U = new THREE.Vector3().crossVectors(A, R).normalize();
  for (let i = 0; i < n; i++) {
    const th = from + ((to - from) * i) / (n - 1);
    const o = new THREE.Vector3().addScaledVector(R, Math.sin(th)).addScaledVector(U, Math.cos(th));
    const p = new THREE.Vector3(...c).addScaledVector(o, r);
    const d = o.clone().multiplyScalar(0.8).addScaledVector(A, -back).normalize();
    const L = len * (0.8 + 0.4 * ((i * 7) % 5) / 4);
    p.addScaledVector(d, L * 0.4); // 房の真ん中を外へ（根元が首の表面に来るように）
    K.add('mane', { g: S5, p: [p.x, p.y, p.z], dir: [d.x, d.y, d.z], s: [0.17, L, 0.12] }, M);
  }
}

const DRAGON_PATH = [[0, 0.72, -4.3, 0.03, 0.03], [0, 0.85, -3.7, 0.08, 0.07], [0, 1.02, -3.0, 0.14, 0.13], [0, 1.22, -2.3, 0.22, 0.21], [0, 1.45, -1.6, 0.33, 0.32], [0, 1.66, -0.95, 0.5, 0.5], [0, 1.68, -0.3, 0.56, 0.56], [0, 1.76, 0.4, 0.62, 0.62], [0, 1.95, 0.95, 0.52, 0.55], [0, 2.35, 1.3, 0.36, 0.38], [0, 2.8, 1.45, 0.29, 0.31], [0, 3.2, 1.5, 0.26, 0.28], [0, 3.42, 1.52, 0.25, 0.26]];
const DRAGON_BELLY = [[0, 1.12, -2.3, 0.16, 0.16], [0, 1.31, -1.6, 0.27, 0.27], [0, 1.47, -0.95, 0.42, 0.4], [0, 1.45, -0.3, 0.47, 0.44], [0, 1.52, 0.4, 0.52, 0.48], [0, 1.76, 0.98, 0.42, 0.42], [0, 2.22, 1.42, 0.27, 0.28], [0, 2.72, 1.58, 0.21, 0.22], [0, 3.1, 1.63, 0.19, 0.2]];
const BEAST_PATH = [[0, 1.0, -3.2, 0.05, 0.05], [0, 1.3, -2.7, 0.09, 0.09], [0, 1.62, -2.1, 0.14, 0.14], [0, 1.86, -1.55, 0.24, 0.24], [0, 1.86, -1.05, 0.5, 0.5], [0, 1.78, -0.4, 0.52, 0.5], [0, 1.86, 0.3, 0.62, 0.62], [0, 2.03, 0.85, 0.62, 0.62], [0, 2.3, 1.25, 0.45, 0.45], [0, 2.55, 1.5, 0.37, 0.37], [0, 2.72, 1.62, 0.33, 0.33]];
const BEAST_BELLY = [[0, 1.45, -1.05, 0.42, 0.42], [0, 1.4, -0.4, 0.45, 0.43], [0, 1.47, 0.3, 0.53, 0.5], [0, 1.66, 0.86, 0.52, 0.5], [0, 2.06, 1.33, 0.36, 0.36], [0, 2.4, 1.62, 0.27, 0.27]];
const HYDRA_PATH = [[0, 0.35, -3.3, 0.05, 0.05], [0, 0.5, -2.7, 0.14, 0.12], [0, 0.7, -2.0, 0.32, 0.26], [0, 0.92, -1.3, 0.75, 0.55], [0, 1.05, -0.5, 1.12, 0.72], [0, 1.08, 0.3, 1.15, 0.72], [0, 0.98, 0.95, 0.85, 0.6], [0, 0.85, 1.35, 0.45, 0.4]];
const HYDRA_BELLY = [[0, 0.55, -2.0, 0.26, 0.2], [0, 0.6, -1.3, 0.62, 0.4], [0, 0.66, -0.5, 0.95, 0.5], [0, 0.68, 0.3, 0.98, 0.5], [0, 0.66, 0.95, 0.72, 0.42]];

/** 胴・首・頭・しっぽ（root に付く動かない部分） */
function rootKit(monster, o) {
  return cached(`root_${monster}_${o.wings ? 1 : 0}_${o.mane ? 1 : 0}_${o.heads}`, () => {
    const K = kit();
    if (monster === 'dragon') {
      K.add('body', { g: tube(DRAGON_PATH, { sides: 10, cap0: 0.02, cap1: 0.05 }) });
      K.add('belly', { g: tube(DRAGON_BELLY, { sides: 10, cap0: 0.02, cap1: 0.02 }) });
      head(K, frame([0, 3.34, 1.36], [0.15, 0, 0], 1.18), 'dragon');
      dorsal(K, DRAGON_PATH, 0.08, 0.86, 15, 0.42);
      K.add('horn', { g: S4, p: [0, 0.74, -4.35], dir: [0, 0.1, -1], s: [0.2, 0.55, 0.045], c: 0.9 }); // しっぽの先の刃
      K.mir('horn', { g: S4, p: [0.08, 0.76, -4.05], dir: [0.8, 0.1, -0.6], s: [0.035, 0.3, 0.035], c: 0.85 });
      K.mir('body', { g: blob(9, 7), p: [0.42, 1.75, 0.68], r: [0.2, 0, -0.2], s: [0.26, 0.36, 0.32] }); // 肩の筋肉
      staticLegs(K, 'front', 0.52, 1.05, 0.78, [1.25, 0.88, 1.15]);
    } else if (monster === 'hydra') {
      K.add('body', { g: tube(HYDRA_PATH, { sides: 12, cap0: 0.02, cap1: 0.12 }) });
      K.add('belly', { g: tube(HYDRA_BELLY, { sides: 10, cap0: 0.05, cap1: 0.05 }) });
      if (o.heads !== 2) {
        const neck = [[0, 1.2, 0.45, 0.32, 0.32], [0, 1.9, 0.78, 0.28, 0.28], [0, 2.7, 0.72, 0.25, 0.25], [0, 3.4, 0.88, 0.23, 0.23], [0, 3.72, 1.02, 0.22, 0.22]];
        K.add('body', { g: tube(neck, { sides: 9, cap0: false, cap1: 0.04 }) });
        head(K, frame([0, 3.72, 0.95], [0.25, 0, 0], 1.05), 'snake');
        dorsal(K, neck, 0.15, 0.85, 5, 0.26, -0.8);
      }
      dorsal(K, HYDRA_PATH, 0.08, 0.7, 9, 0.38);
      staticLegs(K, 'stub', 0.85, 0.5, 0.6);
    } else {
      K.add('body', { g: tube(BEAST_PATH, { sides: 10, cap0: 0.02, cap1: 0.05 }) });
      K.add('belly', { g: tube(BEAST_BELLY, { sides: 10, cap0: 0.04, cap1: 0.03 }) });
      head(K, frame([0, 2.62, 1.52], [0.12, 0, 0]), 'beast');
      dorsal(K, BEAST_PATH, 0.12, 0.62, 7, 0.34);
      K.add('horn', { g: S4, p: [0, 1.02, -3.25], dir: [0, 0.15, -1], s: [0.09, 0.4, 0.09], c: 0.9 }); // しっぽの先
      K.mir('body', { g: blob(9, 7), p: [0.4, 2.05, 0.75], r: [0.25, 0, -0.25], s: [0.27, 0.38, 0.34] }); // 肩の筋肉
      if (o.mane) {
        mane(K, null, [0, 2.42, 1.3], [0, 0.6, 0.8], 0.36, 15, 0.95, -2.7, 2.7, 0.35);
        mane(K, null, [0, 2.2, 0.98], [0, 0.45, 0.9], 0.5, 12, 1.05, -2.2, 2.2, 0.6);
        for (let i = 0; i < 5; i++) K.add('mane', { g: S5, p: [0, 2.95 - i * 0.16, 1.32 - i * 0.26], dir: [0, 0.7, -0.7], s: [0.15, 0.6 + i * 0.05, 0.1] });
      }
      if (o.wings) staticLegs(K, 'front', 0.55, 1.2, 0.85);
    }
    return K.finish({ stripe: STRIPE });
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
    return K.finish({ stripe: STRIPE });
  });
}

/** 三つ首の左右の頭（原点＝pivot。pivot は外へ向けてある） */
function sideHeadKit(withMane) {
  return cached(`shead${withMane ? 1 : 0}`, () => {
    const K = kit();
    K.add('body', { g: tube([[0, -0.15, -0.3, 0.33, 0.33], [0, 0.08, 0.18, 0.3, 0.3], [0, 0.3, 0.52, 0.27, 0.27]], { sides: 9, cap0: false, cap1: 0.04 }) });
    head(K, frame([0, 0.32, 0.46], [0.12, 0, 0], 0.9), 'beast');
    if (withMane) mane(K, null, [0, 0.06, 0.12], [0, 0.45, 0.9], 0.3, 9, 0.5, -2.2, 2.2, 0.8);
    return K.finish({ stripe: STRIPE });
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
  const bodyMat = furry
    ? bodyMaterial(color, 'm_fur', { vcol: true, roughness: 0.85, scale: 1.3 * k, tintK: 1.45, tintAmt: 0.45, normal: 1, macro: 0.25 })
    : bodyMaterial(color, 'm_scale', { vcol: true, roughness: 0.55, scale: 1.0 * k, tintK: 0.42, tintAmt: 0.45, macroTint: 0.45, macroScale: 0.2, normal: 1, macro: 0.25 });
  const maneColor = look.mane ?? null;
  const mats = {
    body: bodyMat,
    belly: furry ? skinMat(belly, 'm_fur', { roughness: 0.9, scale: 1.4 }) : skinMat(belly, 'm_plate', { roughness: 0.6, scale: 1.3 }),
    horn: boneMat(hornColor),
    teeth: boneMat(TOOTH),
    eye: eyeMat(eye),
    dark: mouthMat(),
    memb: dragon || look.wings ? skinMat(look.wingColor ?? 0x5d4037, 'm_membrane', { roughness: 0.8, double: true, scale: 0.45, tintK: 0.62, tintAmt: 0.45 }) : null,
    mane: maneColor == null ? null : fiery(maneColor)
      ? skinMat(maneColor, 'm_mane', { roughness: 0.9, scale: 1.2, emissive: maneColor, emissiveIntensity: 0.55, emis: true, emisFloor: 0.08 })
      : skinMat(maneColor, 'm_mane', { roughness: 0.9, scale: 1.2, tintK: 1.4, tintAmt: 0.5 }),
  };
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  attach(root, rootKit(monster, { wings: !!look.wings, mane: maneColor != null, heads: look.heads ?? 0 }), mats);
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
  if (hydra) {
    armL = part(-0.8, 1.4, 0.5, hydraNeckKit(-1));
    armL.rotation.z = 0.35;
    armR = part(0.8, 1.4, 0.5, hydraNeckKit(1));
    armR.rotation.z = -0.35;
    legL = part(-0.8, 0.5, -0.6, legKit('stub', -1));
    legR = part(0.8, 0.5, -0.6, legKit('stub', 1));
  } else {
    legL = part(-0.55, 1.2, -0.8, legKit('hind', -1));
    legR = part(0.55, 1.2, -0.8, legKit('hind', 1));
    if (dragon || look.wings) {
      armL = part(-0.6, 2.2, 0.3, wingKit(-1));
      armR = part(0.6, 2.2, 0.3, wingKit(1));
    } else {
      armL = part(-0.55, 1.2, 0.85, legKit('front', -1));
      armR = part(0.55, 1.2, 0.85, legKit('front', 1));
    }
    if (look.heads === 3) {
      heads = [-1, 1].map((sd) => {
        const pv = part(sd * 0.55, 2.1, 1.2, sideHeadKit(maneColor != null));
        pv.rotation.y = sd * 0.45;
        pv.userData.rx = 0;
        return pv;
      });
    }
  }
  group.scale.setScalar(scale);
  return { group, root, armL, armR, legL, legR, bodyMat, heads };
}
