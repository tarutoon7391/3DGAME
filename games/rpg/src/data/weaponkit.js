// 武器データを書くための小さな部品（weapons_a.js・weapons_b.js から使う）
// 部品は [種類, 形の数値, 色, 位置, 回転, 拡大] の配列。組み立ては src/weaponmodel.js
// （W4 の弾の形 shots_a.js・shots_b.js・enemyshots.js も PI, B, C, S, K, T, O, G, sc, rep を使う。この形は変えない）
export const PI = Math.PI;

const part = (kind, args, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => [kind, args, c, [x, y, z], [rx, ry, rz]];

/** 箱 */
export const B = (w, h, d, c, x, y, z, rx, ry, rz) => part('b', [w, h, d], c, x, y, z, rx, ry, rz);
/** 円柱（seg を少なくすると角柱。th0・thLen で扇形） */
export const C = (rt, rb, h, c, x, y, z, rx, ry, rz, seg = 8, th0 = 0, thLen = 0) =>
  part('c', thLen ? [rt, rb, h, seg, th0, thLen] : [rt, rb, h, seg], c, x, y, z, rx, ry, rz);
/** 球 */
export const S = (r, c, x, y, z) => part('s', [r], c, x, y, z);
/** 円すい（先は +Y） */
export const K = (r, h, c, x, y, z, rx, ry, rz, seg = 6) => part('k', [r, h, seg], c, x, y, z, rx, ry, rz);
/** 輪（XY 平面。arc で途中まで） */
export const T = (r, tube, c, x, y, z, rx, ry, rz, arc = 0) => part('t', arc ? [r, tube, 12, arc] : [r, tube, 12], c, x, y, z, rx, ry, rz);
/** 八面体（宝石・結晶） */
export const O = (r, c, x, y, z, rx, ry, rz) => part('o', [r], c, x, y, z, rx, ry, rz);
/** 光る色 */
export const G = (c) => ({ c });
/** 部品に拡大を付ける */
export const sc = (p, sx, sy, sz) => [...p.slice(0, 5), [sx, sy, sz]];
/** n 個並べる */
export const rep = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

/**
 * 回転体（Y 軸のまわり。柄・柄頭・口金など）。prof は [r0, y0, r1, y1, ...]（下から上へ）。
 * r に -1 を入れるとそこで折れ線を切る（角がくっきりする）。seg はまわりの分割（画質 high では 16 以上）
 */
export const L = (prof, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 10) => part('L', [seg, ...prof], c, x, y, z, rx, ry, rz);

/**
 * 刃（y0 から上へ len。taper で先を細く）。断面は平らな面と、刃先へ向かう斜めの面（磨いた明るい縁）。
 * fuller：樋（溝）の深さ（厚みに対する割合。0 で樋なし）、single：片刃（-X が棟）
 */
export const blade = (len, w, th, c, y0 = 0.11, x = 0, z = 0, rz = 0, taper = 1, fuller = 0, single = false) =>
  part('bl', [len, w, th, taper, fuller, 0, single ? 1 : 0], c, x, y0 + len / 2, z, 0, 0, rz);
/** 刃先（刃と同じ断面で y から上へ len 細くなる） */
export const tip = (w, th, len, c, y, x = 0, z = 0, rz = 0, single = false) => part('bt', [len, w, th, single ? 1 : 0], c, x, y + len / 2, z, 0, 0, rz);
/** 柄（y0 から上へ len） */
export const haft = (len, c = 'W', r = 0.017, y0 = -0.1) => C(r, r, len, c, 0, y0 + len / 2, 0);

/**
 * 片手剣の基本形：革巻きの握りと口金、反りのある腕と玉の付いた鍔、樋つきの刃、柄頭（gc の金具に pom の石）
 * 部品の並び（[種類, 形, 色, 位置, 回転, 拡大]）は今までどおり。位置をずらして2本並べる職もある（weapons_c.js）
 */
export function sword({ len = 0.5, w = 0.07, th = 0.025, c = 'm', guard = 0.2, gc = 'au', grip = 'g', gl = 0.16, pom = 'au', tipLen = 0.09 } = {}) {
  const h = gl / 2;
  const gy = h + 0.02; // 鍔の中心の高さ
  const arm = Math.max(0.018, (guard - 0.05) / 2); // 鍔の腕の長さ
  const tilt = 0.14; // 腕の先が刃の方へ反る角度
  const ax = Math.cos(tilt);
  const ay = Math.sin(tilt);
  const py = -h - 0.004; // 柄頭の付け根
  return [
    // 握り（中ほどが少し太い革巻き）と、上下の口金
    L([0.0178, -h, 0.0205, -h * 0.55, 0.0222, 0, 0.0208, h * 0.55, 0.0182, h], grip, 0, 0, 0),
    L([0.0196, h - 0.016, 0.0232, h - 0.012, 0.0238, h - 0.002, 0.0222, h + 0.004], gc, 0, 0, 0),
    L([0.0222, -h - 0.004, 0.0236, -h + 0.002, 0.0226, -h + 0.01, 0.0192, -h + 0.014], gc, 0, 0, 0),
    // 鍔：中央の台（刃の側へ少し張り出す）、左右の腕（先が細い）、先端の玉
    B(0.052, 0.032, 0.05, gc, 0, gy, 0),
    sc(K(0.5, 1, gc, 0, gy + 0.028, 0, 0, 0, 0, 4), 0.05, 0.026, 0.034),
    ...[1, -1].flatMap((s) => [
      C(0.0105, 0.0155, arm, gc, s * (0.024 + (arm / 2) * ax), gy + (arm / 2) * ay, 0, 0, 0, -s * (PI / 2 - tilt), 10),
      S(0.0155, gc, s * (0.026 + arm * ax), gy + arm * ay, 0),
    ]),
    // 刃（樋つき。先へ少し細くなり、同じ断面のまま切っ先へ）
    part('bl', [len, w, th, 0.86, 0.55, tipLen, 0], c, 0, h + 0.035 + len / 2, 0),
    // 柄頭：金具（gc）と石（pom。金具と同じ色なら石は付けない）
    L([0.016, 0, 0.022, -0.006, 0.028, -0.016, 0.026, -0.03, 0.017, -0.04, 0.0001, -0.044], gc, 0, py, 0),
    ...(pom !== gc ? [sc(S(0.016, pom, 0, py - 0.022, 0), 1, 1, 1.75)] : []),
  ];
}

/** 杖の柄と石突き（先端の飾りは各職で付ける）。top は柄の上端の高さ。握る所に革を巻き、石突きの上に金具の輪 */
export function staff(c = 'W', top = 0.7, bottom = -0.3, r = 0.018) {
  return [
    C(r, r * 1.1, top - bottom, c, 0, (top + bottom) / 2, 0),
    C(r * 1.2, r * 1.2, 0.15, 'g', 0, 0.0, 0),
    C(r * 1.42, r * 1.3, 0.016, 'd', 0, 0.083, 0), C(r * 1.3, r * 1.42, 0.016, 'd', 0, -0.083, 0),
    C(r * 1.35, r * 1.25, 0.03, 'd', 0, bottom + 0.012, 0),
    K(r * 1.2, 0.05, 'd', 0, bottom - 0.02, 0, PI),
  ];
}
