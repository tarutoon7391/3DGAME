// 髪（W2 キャラ担当・画質 high）：頭を包む髪の地（暗い層）と、そこから流れる平たい毛の房を1つの形にまとめる（描く回数は1）
// 房は根元が暗く毛先が明るい（頂点の色）。上・後ろから見て「とげの球」に見えないよう、房は頭に沿って寝かせ、毛先だけ少し浮かせる
// 頭（models.js の humanoid）：箱 0.5、中心 (0, 1.85, 0)、顔は +Z
import * as THREE from 'three';
import { mergeGeos, tubeAlong, shellGeometry } from './char_geo.js';

/** 髪の外形：頭を少し大きく包む丸い箱（超楕円体）。中心・半径（横・縦・奥）・指数（大きいほど箱に近い） */
const C = new THREE.Vector3(0, 1.9, -0.02);
const A = [0.278, 0.258, 0.29];
const PW = 3.2;

/** 髪の外形の上の点：th＝てっぺんからの角度、ph＝まわりの角度（0＝正面 +Z、π＝後ろ）、off＝外へのふくらみ（割合） */
export function scalp(th, ph, off = 0, out = new THREE.Vector3()) {
  return scalpDir(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph), off, out);
}

/** 向き (dx, dy, dz)（長さ1）の先の、髪の外形の上の点 */
function scalpDir(dx, dy, dz, off, out) {
  const t = 1 / Math.pow(Math.abs(dx / A[0]) ** PW + Math.abs(dy / A[1]) ** PW + Math.abs(dz / A[2]) ** PW, 1 / PW);
  return out.set(dx, dy, dz).multiplyScalar(t * (1 + off)).add(C);
}

/** 生え際（ph ごとの、てっぺんからの角度の限り）：おでこは高く、こめかみ・耳の上、えり足は低い */
const hairline = (ph, front = 1.12, back = 2.45) => front + (back - front) * Math.pow((1 - Math.cos(ph)) / 2, 1.4);

/** 髪の地：生え際までの頭をおおう面（暗め。房のすき間から見える奥の陰） */
function capGeometry({ front = 1.12, back = 2.45, off = -0.015 } = {}) {
  const cols = 24;
  const rows = 8;
  const pos = [];
  const col = [];
  const idx = [];
  const p = new THREE.Vector3();
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const ph = (c / cols) * Math.PI * 2;
      const th = 0.02 + (hairline(ph, front, back) - 0.02) * (r / rows);
      scalp(th, ph, off, p);
      pos.push(p.x, p.y, p.z);
      const k = 0.62 - 0.1 * (r / rows);
      col.push(k, k, k);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 外向きにそろえる（てっぺんの近くの法線が上を向くように）
  if (g.attributes.normal.getY(cols + 2) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** 頭の外向き（房の断面の向き）：頭の中心より上は中心から、下は縦の軸から外へ */
function outward(p, t, out) {
  out.subVectors(p, C);
  if (out.y < 0) out.y *= 0.25;
  return out;
}

/**
 * 1本の房：[th0, ph0, len, dph, w, lift, drop, tone]
 *   th0・ph0＝根元、len＝てっぺんからの角度で流れる長さ、dph＝流れる間に回る角度、w＝根元の幅、lift＝毛先が頭から浮く量、
 *   drop＝外形の先からさらに下へ垂れる長さ（m。長い髪）、tone＝明るさの倍率、taper＝毛先の細り（1 で先がとがる）
 */
function lockGeometry([th0, ph0, len, dph = 0, w = 0.15, lift = 0.1, drop = 0, tone = 1, taper = 0.86], { thick = 0.32, root = 0.58, tip = 1.04, segs = 6 } = {}) {
  const pts = [];
  const n = drop > 0 ? 4 : 5;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(scalp(th0 + len * t, ph0 + dph * t, 0.03 + lift * t * t));
  }
  if (drop > 0) {
    // 外形の先から下へ垂れる：少しずつ後ろ・外へふくらみ、毛先は内へ
    const e = pts[pts.length - 1];
    const o = new THREE.Vector3(e.x - C.x, 0, e.z - C.z).normalize();
    for (const [k, out] of [[0.35, 0.03], [0.7, 0.035], [1, 0.015]]) pts.push(new THREE.Vector3(e.x + o.x * out, e.y - drop * k, e.z + o.z * out));
  }
  return strand(pts, w, taper, tone, { thick, root, tip, segs: drop > 0 ? segs + 3 : segs });
}

/** 房の管（平たい断面・根元が暗く毛先が明るい・頭側の面は暗い） */
function strand(pts, w, taper, tone, { thick = 0.32, root = 0.58, tip = 1.04, segs = 6 } = {}) {
  return tubeAlong(pts, {
    radial: 6,
    segs,
    rad: (t) => [Math.max(0.004, (w / 2) * (1 - taper * Math.pow(t, 1.25))), Math.max(0.003, (w / 2) * thick * (1 - 0.7 * t))],
    up: outward,
    shade: (t, side) => tone * (root + (tip - root) * Math.min(1, t / 0.8) ** 0.8) * (side < -0.2 ? 0.72 : 1),
  });
}

/**
 * 前から後ろへなでつけた房（上から見て平行に流れる）：[lat, ps0, ps1, w, lift, tone, taper]
 *   lat＝横の位置（負が左・正が右。±1.5 で耳の上）、ps0→ps1＝前後の角度（負＝おでこ側、0＝てっぺん、正＝後ろ。2.3 でえり足）
 */
function laneGeometry([lat, ps0, ps1, w = 0.15, lift = 0.1, tone = 1, taper = 0.8]) {
  const pts = [];
  const d = new THREE.Vector3();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const ps = ps0 + (ps1 - ps0) * t;
    d.set(lat, Math.cos(ps), -Math.sin(ps)).normalize();
    pts.push(scalpDir(d.x, d.y, d.z, 0.03 + lift * t * t, new THREE.Vector3()));
  }
  return strand(pts, w, taper, tone, { root: 0.62, tip: 1.03 });
}

/** なでつけた房の列：lats の横の位置ごとに、ps0→ps1 の房（少しずつ長さと明るさをずらす） */
const lanes = (lats, ps0, ps1, { w = 0.15, lift = 0.1, taper = 0.8 } = {}) =>
  lats.map((lat, i) => [lat, ps0 + 0.06 * Math.sin(i * 2.3), ps1 + 0.12 * Math.sin(i * 1.7 + 1), w, lift, [1, 0.9, 1.07, 0.95][i % 4], taper]);

/** 前髪・横の毛先など、生え際から下へ流れる房（頭の外形の上を流れるので th0 は生え際の近く） */
const ring = (n, th, len, from, to, opt = {}) => {
  const { w = 0.15, lift = 0.1, dph = 0, drop = 0, jit = 0.0, taper = 0.86 } = opt;
  return Array.from({ length: n }, (_, i) => {
    const ph = n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (n - 1);
    const tone = [1, 0.9, 1.07, 0.95][i % 4];
    const j = jit * Math.sin(i * 2.7 + th * 5);
    return [th + j * 0.4, ph, len * (1 + j), typeof dph === 'function' ? dph(ph) : dph, w, lift, typeof drop === 'function' ? drop(i, n) : drop, tone, taper];
  });
};
const PI = Math.PI;
// 流れる向き：正面より右（ph>0）は右へ、左は左へ少し回る（分け目からなでつけた髪）
const away = (k) => (ph) => (Math.sin(ph) >= 0 ? k : -k) * Math.min(1, Math.abs(Math.sin(ph)) * 2);

/**
 * 髪型ごとの房の並び。どれも「てっぺんの渦→中ほどの段→えり足」の順に重ね、前髪・もみあげを足す
 *   short（短髪）, long（肩より下）, messy（ボサボサ）, spiky（逆立つ）, tied（後ろで束ねる）, bob（おかっぱ）, hero（剣士：後ろへなでつけた金髪）
 */
export const HAIR_STYLES = {
  short: {
    locks: [
      ...ring(6, 0.1, 1.05, 0.35, 0.35 + (2 * PI * 5) / 6, { w: 0.17, lift: 0.08 }),
      ...ring(7, 0.62, 1.0, PI - 1.65, PI + 1.65, { w: 0.16, lift: 0.1, dph: away(0.15), jit: 0.15 }),
      ...ring(5, 1.25, 1.0, PI - 0.95, PI + 0.95, { w: 0.15, lift: 0.12, jit: 0.2 }),
      ...ring(4, 0.78, 0.5, -0.5, 0.5, { w: 0.13, lift: 0.05, dph: away(0.12) }),
      ...ring(2, 1.15, 0.75, -1.2, 1.2, { w: 0.1, lift: 0.02 }),
    ],
  },
  // 剣士：おでこから後ろへなでつけ、毛先は後ろ・えり足で少しはねる（上から見て房が平行に流れる）。前髪は左右に2房
  hero: {
    lanes: [
      ...lanes([-1.25, -0.78, -0.3, 0.18, 0.64, 1.1], -0.98, 0.8, { w: 0.18, lift: 0.07 }),
      ...lanes([-1.05, -0.55, -0.06, 0.42, 0.9, 1.35], 0.2, 1.7, { w: 0.17, lift: 0.08 }),
      ...lanes([-0.95, -0.48, 0, 0.48, 0.95], 1.25, 2.15, { w: 0.15, lift: 0.12 }),
      ...lanes([-2.6, -1.9, 1.9, 2.6], -0.55, 1.45, { w: 0.14, lift: 0.05 }),
    ],
    locks: [
      ...ring(1, 0.95, 0.45, -0.42, -0.42, { w: 0.12, lift: 0.07, dph: -0.2 }),
      ...ring(1, 0.95, 0.42, 0.5, 0.5, { w: 0.11, lift: 0.07, dph: 0.22 }),
      ...ring(2, 1.12, 0.8, -1.22, 1.22, { w: 0.1, lift: 0.03 }),
    ],
  },
  messy: {
    locks: [
      ...ring(7, 0.12, 1.0, 0.2, 0.2 + (2 * PI * 6) / 7, { w: 0.17, lift: 0.18, jit: 0.3 }),
      ...ring(8, 0.62, 1.0, PI - 1.9, PI + 1.9, { w: 0.16, lift: 0.2, dph: away(0.3), jit: 0.3 }),
      ...ring(6, 1.25, 1.0, PI - 1.2, PI + 1.2, { w: 0.15, lift: 0.22, jit: 0.3 }),
      ...ring(5, 0.78, 0.55, -0.6, 0.6, { w: 0.13, lift: 0.08, dph: away(0.25), jit: 0.3 }),
      ...ring(2, 1.12, 0.85, -1.22, 1.22, { w: 0.1, lift: 0.05 }),
    ],
  },
  spiky: {
    cap: { back: 2.2 },
    locks: [
      ...ring(5, 0.08, 0.7, 0.3, 0.3 + (2 * PI * 4) / 5, { w: 0.19, lift: 0.5 }),
      ...ring(8, 0.55, 0.65, 0.2, 0.2 + (2 * PI * 7) / 8, { w: 0.18, lift: 0.42, jit: 0.2 }),
      ...ring(6, 1.15, 0.7, PI - 1.4, PI + 1.4, { w: 0.16, lift: 0.3, jit: 0.2 }),
      ...ring(2, 1.12, 0.7, -1.22, 1.22, { w: 0.1, lift: 0.04 }),
    ],
  },
  tied: {
    locks: [
      // 後ろの結び目へ集まる
      ...ring(7, 0.15, 1.15, PI - 2.2, PI + 2.2, { w: 0.17, lift: 0.03, dph: (ph) => (PI - ph) * 0.45 }),
      ...ring(6, 0.95, 0.95, PI - 1.5, PI + 1.5, { w: 0.15, lift: 0.03, dph: (ph) => (PI - ph) * 0.4 }),
      ...ring(4, 0.8, 0.5, -0.5, 0.5, { w: 0.12, lift: 0.04, dph: away(0.15) }),
      ...ring(2, 1.12, 0.8, -1.22, 1.22, { w: 0.1, lift: 0.02 }),
    ],
  },
  bob: {
    cap: { back: 2.3 },
    locks: [
      ...ring(6, 0.1, 1.05, 0.35, 0.35 + (2 * PI * 5) / 6, { w: 0.17, lift: 0.05 }),
      // 横と後ろを包んで、あごの高さで内へ巻く
      ...ring(9, 0.7, 1.45, PI - 2.2, PI + 2.2, { w: 0.17, lift: 0.04, jit: 0.1 }),
      ...ring(5, 0.75, 0.55, -0.55, 0.55, { w: 0.13, lift: 0.04 }),
    ],
  },
  long: {
    locks: [
      ...ring(6, 0.1, 1.05, 0.35, 0.35 + (2 * PI * 5) / 6, { w: 0.17, lift: 0.04 }),
      // 背中へ垂れる長い房（外側の段と内側の段。真ん中ほど長い）
      ...ring(8, 0.75, 1.2, PI - 1.6, PI + 1.6, { w: 0.21, lift: 0.05, drop: (i, n) => 0.44 - 0.16 * Math.abs(i / (n - 1) - 0.5) * 2, jit: 0.12, taper: 0.55 }),
      ...ring(7, 1.05, 1.05, PI - 1.3, PI + 1.3, { w: 0.19, lift: 0.08, drop: (i, n) => 0.36 - 0.12 * Math.abs(i / (n - 1) - 0.5) * 2, jit: 0.15, taper: 0.5 }),
      // 肩の前へ垂れる横の髪
      ...ring(2, 0.95, 0.95, -1.35, 1.35, { w: 0.13, lift: 0.04, drop: 0.2 }),
      ...ring(4, 0.78, 0.55, -0.55, 0.55, { w: 0.13, lift: 0.04, dph: away(0.15) }),
    ],
  },
};

/** 髪型の形（髪の地＋房。1つにまとめた形）。呼ぶ側で geo() にキャッシュする */
export function hairGeometry(style) {
  const S = HAIR_STYLES[style] || HAIR_STYLES.short;
  const list = [{ g: capGeometry(S.cap) }];
  for (const L of S.lanes || []) list.push({ g: laneGeometry(L) });
  for (const L of S.locks) list.push({ g: lockGeometry(L) });
  return mergeGeos(list);
}

/** 後ろで束ねた髪（tied）：結び目から下へ細くなる太い房と、両わきの細い房 */
export function ponytailGeometry() {
  const list = [];
  const strand = (pts, r0, sh) => tubeAlong(pts, {
    radial: 7,
    segs: 8,
    rad: (t) => [Math.max(0.006, r0 * (1 - 0.8 * t ** 1.2)), Math.max(0.005, r0 * 0.8 * (1 - 0.75 * t ** 1.2))],
    shade: (t, side) => sh * (0.6 + 0.42 * Math.min(1, t / 0.8)) * (side < -0.3 ? 0.8 : 1),
  });
  list.push({ g: strand([[0, 1.99, -0.31], [0, 1.95, -0.39], [0, 1.8, -0.44], [0.01, 1.62, -0.43], [0.02, 1.48, -0.39]], 0.075, 1) });
  for (const s of [-1, 1]) list.push({ g: strand([[s * 0.03, 1.96, -0.35], [s * 0.045, 1.86, -0.43], [s * 0.04, 1.7, -0.45], [s * 0.05, 1.56, -0.41]], 0.04, 0.92) });
  return mergeGeos(list);
}

/** 好きな房の並びで作る（衣装ごとの髪。兜の下のえり足など）。cap：髪の地を付けるなら { front, back } */
export function customHairGeometry(locks, cap = null) {
  const list = cap ? [{ g: capGeometry(cap) }] : [];
  for (const L of locks) list.push({ g: lockGeometry(L) });
  return mergeGeos(list);
}

export { ring as hairRing };

/**
 * 頭に巻く帯（はちまき・額当てなど。画質 high）：髪のある所は髪の外側を、おでこは顔の前を通る輪。y＝帯の中心の高さ、h＝帯の幅
 * 戻り値の back は後ろの結び目を付ける位置（z）
 */
export function headbandGeometry(y = 2.0, h = 0.075) {
  const radius = (ph, yy) => {
    // 髪の外形の水平の断面（超楕円）の半径
    const s = Math.pow(Math.max(0, 1 - Math.abs((yy - C.y) / A[1]) ** PW), 1 / PW);
    const rh = s / Math.pow(Math.abs(Math.sin(ph) / A[0]) ** PW + Math.abs(Math.cos(ph) / A[2]) ** PW, 1 / PW);
    // 頭の箱（面取り）の半径（中心は髪の中心より 0.02 前）
    const cx = Math.abs(Math.sin(ph));
    const cz = Math.abs(Math.cos(ph));
    const rb = Math.min(0.25 / Math.max(cx, cz), 0.41 / (cx + cz));
    // その高さで髪がおおう所か（生え際より上）：髪の外形の上の角度で比べる
    let lo = 0;
    let hi = Math.PI;
    for (let i = 0; i < 24; i++) {
      const th = (lo + hi) / 2;
      if (scalp(th, ph, 0, _p).y > yy) lo = th;
      else hi = th;
    }
    const cover = Math.max(0, Math.min(1, (hairline(ph) - lo + 0.1) / 0.2));
    const rFace = rb + 0.012 + 0.02 * Math.max(0, Math.cos(ph)) ** 4;
    return rFace + (rh * 1.06 + 0.03 - rFace) * cover * cover * (3 - 2 * cover);
  };
  const P = (u, v, o) => {
    const ph = u * Math.PI * 2;
    const yy = y + (v - 0.5) * h;
    const r = radius(ph, yy);
    o.set(Math.sin(ph) * r, yy, C.z + Math.cos(ph) * r);
  };
  const g = shellGeometry(P, { cols: 40, rows: 1, th: 0.014, closeU: true, ref: [0, y, C.z], shade: (u, v) => 0.85 + 0.15 * v });
  return { g, back: C.z - radius(Math.PI, y) };
}
const _p = new THREE.Vector3();
