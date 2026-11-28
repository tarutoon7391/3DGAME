// 竜・獣・蛇の頭とたてがみ（W2 材質担当 M）。boss_beast.js から使う
// 頭：原点＝首とつながる所、+Z が鼻先。部品は kit の材質ごとの並び（body・horn・teeth・eye・dark・mouth・mane）に足す
//   body＝体の材質（個体ごと）、mouth＝口の中（炎の獣は光る）、dark＝鼻・瞳・耳の内側
// たてがみ：厚みのある房（根元が暗く毛先が明るい。炎の色のたてがみは毛先だけ光る）を首のまわりに何重にも重ねる
import * as THREE from 'three';
import { cached, tube, spikeGeo, shadeY, hornGeo, frame, aim, peak } from './monster_parts.js';
import { isHigh } from '../quality.js';

const S4 = shadeY(spikeGeo(4), 0.5, 1.1); // とげ・角・爪（根元が暗く先が明るい）
const T4 = shadeY(spikeGeo(4), 0.78, 1.05); // 牙
const S5 = spikeGeo(5);
const B = new THREE.SphereGeometry(1, 8, 6); // 小さな楕円体（目・鼻・こぶ）
const B2 = new THREE.SphereGeometry(1, 10, 8); // 大きな楕円体（頭骨・筋肉）

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** M（置き場所）の中にさらに置き場所を作る（あごのちょうつがいなど） */
const sub = (M, p, r = [0, 0, 0], s = 1) => (M ? M.clone().multiply(frame(p, r, s)) : frame(p, r, s));

// ---------------- 竜の頭 ----------------
function dragonHead(K, M) {
  const { add, mir } = K;
  add('body', { g: tube([[0, 0.1, -0.14, 0.2, 0.19], [0, 0.17, 0.14, 0.29, 0.26], [0, 0.13, 0.45, 0.25, 0.2], [0, 0.07, 0.8, 0.18, 0.14], [0, 0.04, 1.08, 0.13, 0.1]], { sides: 9, cap0: 0.04, cap1: 0.05 }), acc: peak([0, 1, 0.2], 0.6, 1, 0.35) }, M);
  add('body', { g: tube([[0, -0.1, 0.02, 0.2, 0.1], [0, -0.2, 0.42, 0.17, 0.08], [0, -0.28, 0.76, 0.13, 0.065], [0, -0.32, 1.0, 0.09, 0.05]], { sides: 8, cap0: 0.03, cap1: 0.04 }) }, M);
  add('mouth', { g: B, p: [0, -0.13, 0.55], s: [0.12, 0.07, 0.42] }, M);
  for (let k = 0; k < 5; k++) {
    const z = 0.36 + k * 0.16;
    const w = 0.2 - k * 0.022;
    mir('teeth', { g: T4, p: [w * 0.8, -0.05, z], dir: [0, -1, 0.12], s: [0.026, k === 4 ? 0.15 : 0.1, 0.026] }, M);
    if (k < 4) mir('teeth', { g: T4, p: [w * 0.72, -0.17 - k * 0.025, z + 0.06], dir: [0, 1, 0.2], s: [0.022, 0.08, 0.022] }, M);
  }
  mir('eye', { g: B, p: [0.25, 0.21, 0.36], r: [0, 0.6, 0], s: [0.056, 0.042, 0.072] }, M);
  mir('dark', { g: B, p: [0.293, 0.21, 0.39], r: [0, 0.6, 0], s: [0.012, 0.038, 0.022] }, M);
  mir('body', { g: B, p: [0.21, 0.3, 0.33], r: [0.25, 0.35, -0.3], s: [0.1, 0.05, 0.17], acc: 0.4 }, M); // 眉
  mir('horn', { g: hornGeo(0.95, 0.085, 0.9), p: [0.15, 0.3, 0.02], r: [-1.0, 0, -0.35] }, M);
  mir('horn', { g: hornGeo(0.55, 0.055, 0.6), p: [0.24, 0.17, -0.02], r: [-1.35, 0, -0.95] }, M);
  mir('horn', { g: S4, p: [0.23, -0.06, 0.14], dir: [0.6, -0.1, -0.8], s: [0.045, 0.22, 0.045], c: 0.8 }, M); // 頬のとげ
  add('horn', { g: S4, p: [0, 0.15, 0.92], dir: [0, 0.9, 0.35], s: [0.04, 0.13, 0.04], c: 0.9 }, M); // 鼻の角
  for (let k = 0; k < 3; k++) mir('horn', { g: S4, p: [0.08, 0.27 - k * 0.02, -0.02 - k * 0.12], dir: [0.3, 0.6, -0.8], s: [0.03, 0.13 - k * 0.02, 0.03], c: 0.85 }, M); // 後頭部のとげ
}

// ---------------- 獣の頭 ----------------
/**
 * 獣の頭（狼・獅子のような）。o：ear＝耳の開き（-0.4〜0.4）、jaw＝口の開き（ラジアン）、scar＝片目を横切る傷、
 * torn＝片耳が欠けている、horn＝角（既定あり）、throat＝喉の奥が光る（炎の獣。目と同じ材質）
 */
function beastHead(K, M, o = {}) {
  const { add, mir } = K;
  const jaw = o.jaw ?? 0.3;
  const ear = o.ear ?? 0;
  // 頭骨（後頭部）・額・鼻づら
  add('body', { g: B2, p: [0, 0.17, 0.1], s: [0.3, 0.28, 0.33], acc: peak([0, 1, 0.35], 0.55, 1, 0.4) }, M);
  add('body', { g: tube([[0, 0.15, 0.2, 0.24, 0.21], [0, 0.11, 0.5, 0.19, 0.155], [0, 0.075, 0.74, 0.14, 0.115], [0, 0.055, 0.9, 0.1, 0.085]], { sides: 9, cap0: false, cap1: 0.04 }) }, M);
  mir('body', { g: B, p: [0.12, 0.31, 0.37], r: [0.35, 0.25, -0.45], s: [0.12, 0.055, 0.12], acc: 0.55 }, M); // 怒り眉（内側が下がる）
  add('body', { g: B, p: [0, 0.24, 0.5], r: [0.3, 0, 0], s: [0.09, 0.05, 0.16] }, M); // 鼻筋のしわ
  mir('body', { g: B, p: [0.21, 0.04, 0.2], r: [0, 0.3, 0.2], s: [0.13, 0.15, 0.19] }, M); // 頬の毛
  mir('body', { g: B, p: [0.1, 0.0, 0.62], r: [0.1, 0.12, 0], s: [0.075, 0.07, 0.24] }, M); // 上唇の垂れ
  add('dark', { g: B, p: [0, 0.12, 0.9], s: [0.085, 0.06, 0.05] }, M); // 鼻
  // 下あご：後ろのちょうつがいを軸に開く（頭ごとに開きを変える）
  const J = sub(M, [0, -0.04, 0.12], [jaw, 0, 0]);
  add('body', { g: tube([[0, -0.07, -0.06, 0.2, 0.1], [0, -0.1, 0.3, 0.16, 0.08], [0, -0.12, 0.6, 0.11, 0.06], [0, -0.13, 0.74, 0.085, 0.05]], { sides: 8, cap0: 0.03, cap1: 0.03 }) }, J);
  add('mouth', { g: B, p: [0, -0.04, 0.42], s: [0.115, 0.04, 0.3] }, J); // 舌
  add('mouth', { g: B, p: [0, 0.0, 0.5], s: [0.14, 0.05, 0.34] }, M); // 上あごの裏
  if (o.throat) add('eye', { g: B, p: [0, -0.03, 0.28], s: [0.06, 0.045, 0.1] }, M); // 炎の獣：喉の奥が光る
  // 牙：上の大きな犬歯・小さな歯の列、下の犬歯
  mir('teeth', { g: T4, p: [0.1, -0.01, 0.72], dir: [0.05, -1, 0.12], s: [0.034, 0.2, 0.034] }, M);
  for (let k = 0; k < 3; k++) mir('teeth', { g: T4, p: [0.15 - k * 0.012, 0.0, 0.36 + k * 0.1], dir: [0, -1, 0], s: [0.02, 0.07, 0.02] }, M);
  mir('teeth', { g: T4, p: [0.075, -0.07, 0.66], dir: [0, 1, 0.12], s: [0.028, 0.13, 0.028] }, J);
  for (let k = 0; k < 3; k++) mir('teeth', { g: T4, p: [0.13 - k * 0.012, -0.07, 0.3 + k * 0.1], dir: [0, 1, 0], s: [0.018, 0.06, 0.018] }, J);
  // 目（光る）と縦長の瞳
  mir('eye', { g: B, p: [0.165, 0.235, 0.42], r: [0, 0.55, 0], s: [0.05, 0.034, 0.055] }, M);
  mir('dark', { g: B, p: [0.2, 0.235, 0.44], r: [0, 0.55, 0], s: [0.01, 0.03, 0.02] }, M);
  // 耳（厚みのある三角と内側の暗い所）。torn は右耳の先が欠ける
  for (const sd of [1, -1]) {
    const d = [sd * (0.45 + ear * 0.6), 0.85, -0.35 - ear * 0.3];
    const len = o.torn && sd > 0 ? 0.19 : 0.3;
    add('body', { g: S4, p: [sd * 0.19, 0.37, 0.02], dir: d, s: [0.12, len, 0.065] }, M);
    add('dark', { g: S4, p: [sd * 0.192, 0.37, 0.05], dir: d, s: [0.07, len * 0.72, 0.02] }, M);
  }
  if (o.horn !== false) mir('horn', { g: hornGeo(0.75, 0.08, 0.85), p: [0.15, 0.38, 0.1], r: [-0.55, 0, -0.55] }, M);
  // 傷：左目を斜めに横切る白っぽい筋（古傷）
  if (o.scar) add('teeth', { g: B, p: [-0.17, 0.25, 0.43], r: [0, -0.55, -0.6], s: [0.014, 0.14, 0.014], c: 0.72 }, M);
}

// ---------------- 蛇の頭 ----------------
function snakeHead(K, M) {
  const { add, mir } = K;
  add('body', { g: tube([[0, 0.06, -0.12, 0.2, 0.15], [0, 0.1, 0.15, 0.26, 0.19], [0, 0.07, 0.45, 0.21, 0.14], [0, 0.03, 0.75, 0.14, 0.09], [0, 0.01, 0.92, 0.1, 0.07]], { sides: 9, cap0: 0.04, cap1: 0.04 }), acc: peak([0, 1, 0.2], 0.6, 1, 0.35) }, M);
  add('body', { g: tube([[0, -0.08, 0.0, 0.19, 0.08], [0, -0.17, 0.4, 0.16, 0.06], [0, -0.24, 0.7, 0.11, 0.05], [0, -0.27, 0.85, 0.08, 0.04]], { sides: 8, cap0: 0.03, cap1: 0.03 }) }, M);
  add('mouth', { g: B, p: [0, -0.1, 0.5], s: [0.11, 0.06, 0.36] }, M);
  mir('teeth', { g: T4, p: [0.085, -0.04, 0.72], dir: [0, -1, 0.15], s: [0.026, 0.18, 0.026] }, M);
  mir('eye', { g: B, p: [0.215, 0.15, 0.3], r: [0, 0.6, 0], s: [0.045, 0.035, 0.055] }, M);
  mir('dark', { g: B, p: [0.25, 0.15, 0.32], r: [0, 0.6, 0], s: [0.01, 0.03, 0.018] }, M);
  mir('body', { g: B, p: [0.18, 0.22, 0.28], r: [0.2, 0.3, -0.3], s: [0.09, 0.04, 0.14], acc: 0.4 }, M);
  add('horn', { g: hornGeo(0.6, 0.065, 0.9), p: [0, 0.2, 0.02], r: [-1.25, 0, 0] }, M);
  mir('horn', { g: S5, p: [0.2, 0.08, -0.05], dir: [0.7, 0.35, -0.6], s: [0.05, 0.32, 0.13], c: 0.85 }, M); // えらのひれ
}

/** 頭。M＝置き場所。style：'dragon' | 'beast' | 'snake'、o：獣の頭の違い（beastHead） */
export function head(K, M, style, o = {}) {
  if (style === 'dragon') dragonHead(K, M);
  else if (style === 'beast') beastHead(K, M, o);
  else snakeHead(K, M);
}

// ---------------- たてがみ ----------------
/**
 * たてがみの房の形：+Y へ長さ 1 伸び、先が +Z へ curl だけ曲がる。幅 1・厚み 0.7（厚みのある房）。キャッシュ済み
 * 頂点色（vpack）：R＝根元が暗く毛先が明るい、G＝毛先の差し色、B＝毛先が光る所（炎のたてがみ）
 */
function tuftGeo(curl) {
  const hi = isHigh();
  return cached(`tuft${curl}_${hi ? 1 : 0}`, () => {
    const n = hi ? 5 : 3;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = 0.5 * Math.pow(1 - t, 0.7) * (1 + 0.3 * Math.sin(Math.PI * t)) + 0.012;
      pts.push([0, t, curl * t * t, r, r * 0.7]);
    }
    // 根元は暗く（重なった房の陰）、先へ明るく。炎のたてがみは先の 3 割だけ光る
    return tube(pts, { sides: hi ? 6 : 4, up: [0, 0, -1], cap0: true, cap1: false, vc: (t) => [0.15 + 0.85 * Math.pow(t, 1.3), smooth(0.6, 1, t), Math.pow(smooth(0.62, 1, t), 1.5)] });
  });
}

const rnd = (i, seed) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * たてがみ：首のまわりに房を何重にも並べる（M＝置き場所）
 *   c0→c1：首の中心の道（頭の後ろ→肩）、r0→r1：首の太さ、rings：重ねる輪の数、per：1つの輪の房の数（low は少なめ）
 *   len：房の長さ [頭の側, 肩の側]、wid：房の幅、from〜to：首のまわりのどこからどこまで（0＝真上、ラジアン）
 *   back：毛先が後ろへなびく強さ、droop：下へ垂れる強さ
 */
export function mane(K, M, { c0, c1, r0, r1, rings = 3, per = 14, len = [0.5, 0.9], wid = 0.2, from = -2.6, to = 2.6, back = 0.7, droop = 0.2, seed = 1 }) {
  const hi = isHigh();
  const A = new THREE.Vector3(c0[0] - c1[0], c0[1] - c1[1], c0[2] - c1[2]).normalize(); // 首の向き（肩→頭）
  const R = new THREE.Vector3(1, 0, 0);
  const U = new THREE.Vector3().crossVectors(A, R).normalize();
  if (U.y < 0) U.negate();
  const o = new THREE.Vector3();
  const d = new THREE.Vector3();
  let id = 0;
  for (let j = 0; j < rings; j++) {
    const t = rings > 1 ? j / (rings - 1) : 0;
    const c = c0.map((v, k) => v + (c1[k] - v) * t);
    const r = r0 + (r1 - r0) * t;
    const n = Math.max(5, Math.round(per * (hi ? 1 : 0.6) * (1 + 0.3 * t)));
    for (let i = 0; i < n; i++) {
      id++;
      const th = from + ((to - from) * (i + 0.5 * (j % 2) + 0.3 * (rnd(id, seed) - 0.5))) / n;
      o.copy(R).multiplyScalar(Math.sin(th)).addScaledVector(U, Math.cos(th));
      const L = (len[0] + (len[1] - len[0]) * t) * (0.8 + 0.4 * rnd(id, seed + 1));
      const w = wid * (0.85 + 0.3 * rnd(id, seed + 2));
      d.copy(o).multiplyScalar(0.85).addScaledVector(A, -back * (0.6 + 0.4 * t)).add(new THREE.Vector3(0, -droop, 0)).normalize();
      const p = [c[0] + o.x * r * 0.92, c[1] + o.y * r * 0.92, c[2] + o.z * r * 0.92];
      const bend = [-A.x - o.x * 0.2, -A.y - 0.35 - o.y * 0.2, -A.z - o.z * 0.2];
      K.add('mane', { g: tuftGeo(0.35 + 0.25 * rnd(id, seed + 3)), m: aim(p, [d.x, d.y, d.z], bend, [w, L, w]) }, M);
    }
  }
}

/** 背中の毛の列（たてがみの続き。背骨の道 pts の from〜to に、後ろへ寝た房を並べる） */
export function crest(K, along, path, from, to, count, size, seed = 3) {
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * i) / Math.max(1, count - 1);
    const [x, y, z, , ry] = along(path, t);
    const s = size * (1 - 0.5 * (i / Math.max(1, count - 1))) * (0.85 + 0.3 * rnd(i, seed));
    K.add('mane', { g: tuftGeo(0.45), m: aim([x + (rnd(i, seed + 1) - 0.5) * 0.08, y + ry * 0.8, z], [0, 0.55, -0.85], [0, -1, 0], [s * 0.42, s, s * 0.42]) });
  }
}
