// 武器と一人称の腕の形を作る道具（W2・一人称の手と武器の担当）。weaponmodel.js・vm_arm.js から使う
// 作った形は呼び出し側でキャッシュして使い回す（dispose しない）。UV は使わない（質感は surface.js が座標で貼る）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 三角形の頂点の並びから形を作る（面ごとの法線＝角がくっきり） */
function fromTris(pos) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); // 頂点を共有しないので面の法線になる
  return g;
}

/** 角をくっきりさせる（共有の頂点をばらして面の法線にする）。元の形は捨てる */
export function faceted(g) {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  out.deleteAttribute('normal');
  out.computeVertexNormals();
  return out;
}

/** 合体用に属性をそろえる（position と normal だけ残す） */
function bare(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  return out;
}

/** いくつかの形を1つにまとめる（同じ材質の小さな部品を1回で描く）。元の形は捨てる */
export function merge(list) {
  const parts = list.map(bare);
  list.forEach((g) => g.dispose());
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

/** 角の丸い箱（r：丸みの半径）。薄すぎる物は普通の箱 */
export function roundBox(w, h, d, r = Math.min(w, h, d) * 0.22) {
  if (Math.min(w, h, d) < 0.006 || r < 0.0012) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 1, r);
}

/**
 * 回転体。polys は折れ線の配列（各折れ線は [r0, y0, r1, y1, ...]）。折れ線の中はなめらか、折れ線どうしの境目は角になる
 * seg：まわりの分割数、sx・sz：断面を楕円にする倍率
 */
export function lathe(polys, seg = 16, sx = 1, sz = 1) {
  const list = polys.map((p) => {
    const pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push(new THREE.Vector2(Math.max(0.0001, p[i]), p[i + 1]));
    return new THREE.LatheGeometry(pts, seg);
  });
  const g = list.length === 1 ? bare(list[0]) : merge(list);
  if (list.length === 1) list[0].dispose();
  if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz);
  return g;
}

/**
 * 輪の一部（腕の筒のまわりの指など）。Y 軸のまわりを、角度 a0 から a1 まで回る（角度は +X から -Z へ向かって測る）
 * R：輪の半径、t：管の太さ、y：高さ
 */
export function ring(R, t, a0, a1, y = 0, tubeSeg = 8, seg = 14) {
  const g = new THREE.TorusGeometry(R, t, tubeSeg, seg, a1 - a0);
  g.rotateX(-Math.PI / 2);
  g.rotateY(a0);
  g.translate(0, y, 0);
  return g;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _o = new THREE.Vector3();
const _xx = new THREE.Vector3();
const _mm = new THREE.Matrix4();

/**
 * 2点を結ぶ筒（指の節・腕の骨組みなど）。p0・p1 は [x, y, z]、r0・r1 は両端の太さ。
 * out（[x, y, z]）を渡すと、筒の +Z（継ぎ目の無い側）をその向きへ向ける。open：両端のふたを付けない
 */
export function limb(p0, p1, r0, r1, seg = 10, out = null, open = true) {
  _a.set(p0[0], p0[1], p0[2]);
  _b.set(p1[0], p1[1], p1[2]);
  _d.subVectors(_b, _a);
  const len = _d.length();
  _d.normalize();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  // 筒の Y を p0 → p1 へ。Z は out（無ければ適当な直交方向）
  if (out) _o.set(out[0], out[1], out[2]);
  else _o.set(Math.abs(_d.y) < 0.9 ? 0 : 1, Math.abs(_d.y) < 0.9 ? 1 : 0, 0);
  _o.addScaledVector(_d, -_o.dot(_d)).normalize();
  _xx.crossVectors(_d, _o);
  _mm.makeBasis(_xx, _d, _o);
  _mm.setPosition((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
  g.applyMatrix4(_mm);
  return g;
}

/** 球（拡大・位置つき）。指先・関節など */
export function blob(r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 10) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)));
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

/**
 * 厚みのある曲がった板（籠手の小札・手の甲の板など）。pts[i][j] は外側の面の点 [x, y, z]（i：板の幅の方向、j：長さの方向）、
 * nrm[i][j] はその点の外向きの向き（単位ベクトル）、thick は厚み（内側の面は外向きの逆へずらす）。
 * 外側の面はなめらか（頂点の法線を共有）、内側の面と縁は角をくっきりさせる
 */
export function shell(pts, nrm, thick) {
  const R = pts.length;
  const C = pts[0].length;
  const at = (i, j, k) => (k ? pts[i][j].map((v, a) => v - nrm[i][j][a] * thick) : pts[i][j]);
  // 外側の面（格子）：最初の四角の面の向きが外向きでなければ並びを逆にする
  const P = (i, j) => new THREE.Vector3(...pts[i][j]);
  const n0 = new THREE.Vector3().crossVectors(P(1, 0).sub(P(0, 0)), P(0, 1).sub(P(0, 0)));
  const flip = n0.dot(new THREE.Vector3(...nrm[0][0])) < 0;
  const pos = [];
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) pos.push(...pts[i][j]);
  const idx = [];
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < C - 1; j++) {
      const a = i * C + j;
      const b = a + 1;
      const c = a + C;
      const d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const outer = new THREE.BufferGeometry();
  outer.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  outer.setIndex(idx);
  outer.computeVertexNormals();
  // 内側の面と縁（三角形ごとに、板の中心から離れる向き・外向きの逆になるように並べる）
  const tri = [];
  const cen = new THREE.Vector3();
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) cen.add(P(i, j));
  cen.multiplyScalar(1 / (R * C));
  const _u = new THREE.Vector3();
  const _v = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _m = new THREE.Vector3();
  const put = (a, b, c, want) => {
    _u.fromArray(b).sub(_v.fromArray(a));
    _n.crossVectors(_u, _m.fromArray(c).sub(_v.fromArray(a)));
    if (_n.dot(want) < 0) tri.push(...a, ...c, ...b);
    else tri.push(...a, ...b, ...c);
  };
  const quad = (a, b, c, d, want) => { put(a, b, c, want); put(a, c, d, want); };
  const W = new THREE.Vector3();
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < C - 1; j++) {
      W.fromArray(nrm[i][j]).negate();
      quad(at(i, j, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1), W);
    }
  }
  const edge = (list) => {
    for (let k = 0; k < list.length - 1; k++) {
      const [i0, j0] = list[k];
      const [i1, j1] = list[k + 1];
      const mid = new THREE.Vector3(...at(i0, j0, 0)).add(new THREE.Vector3(...at(i1, j1, 0))).multiplyScalar(0.5);
      W.copy(mid).sub(cen);
      const nn = new THREE.Vector3(...nrm[i0][j0]);
      W.addScaledVector(nn, -W.dot(nn));
      quad(at(i0, j0, 0), at(i1, j1, 0), at(i1, j1, 1), at(i0, j0, 1), W);
    }
  };
  edge(Array.from({ length: C }, (_, j) => [0, j]));
  edge(Array.from({ length: C }, (_, j) => [R - 1, j]));
  edge(Array.from({ length: R }, (_, i) => [i, 0]));
  edge(Array.from({ length: R }, (_, i) => [i, C - 1]));
  const rest = fromTris(tri);
  return merge([outer, rest]);
}

// ---------------- 刃 ----------------
// 断面（上半分、左の刃先 → 右の刃先）：刃先の細い面 → 斜めの面（刃の縁）→ 平らな面 → 樋（溝）→ 平らな面 → 斜めの面 → 刃先
// 下半分は上下を反転。刃の縁（斜めの面と刃先の面）は edge、樋の溝は fuller、平らな面は core に分ける（edge は磨いた明るい材質、fuller はくすんだ材質で描く）
const FUL = [0, 0.7, 1.31, Math.PI / 2]; // 樋の丸みの角度（肩 → 中央）

/** 高さ y の断面の点（上半分は左→右、下半分は右→左）。a：半幅、b：半厚、fd：樋の深さ */
function section(a, b, fd, single) {
  const e = a > 0 ? Math.max(0.0005, b * 0.08) : 0; // 刃先の厚み（真っ鋭いと見えないので少し残す）。切っ先の点は 0
  const f = a * (single ? 0.36 : 0.56); // 平らな面の半幅（片刃は刃の縁が広い）
  const fw = a * 0.3; // 樋の半幅
  const up = [];
  // 片刃（刀）は左（-X）を棟（厚い背）にする
  up.push(single ? [-a, b * 0.82] : [-a, e]);
  up.push(single ? [-a * 0.8, b] : [-f, b]);
  up.push([-fw, b]);
  for (let k = 1; k < FUL.length; k++) up.push([-fw * Math.cos(FUL[k]), b - fd * Math.sin(FUL[k])]);
  for (let k = FUL.length - 2; k >= 0; k--) up.push([fw * Math.cos(FUL[k]), b - fd * Math.sin(FUL[k])]);
  up.push([f, b]);
  up.push([a, e]);
  const down = up.slice().reverse().map(([x, z]) => [x, -z]);
  return up.concat(down);
}
// 断面の辺ごとの「刃の縁か」（section の点の並びに合わせる。最後の辺は左の刃先の面へ戻る）
function edgeFlags(count, single) {
  const half = count / 2;
  const flags = [];
  for (let k = 0; k < count; k++) {
    const kk = k < half ? k : k - half; // 上半分・下半分で同じ並び（下は右から）
    let isEdge;
    if (k === half - 1 || k === count - 1) isEdge = !single || k === half - 1; // 刃先の面（右・左）。片刃の左は棟
    else if (k < half) isEdge = kk === 0 ? !single : kk === half - 2; // 上：左の斜め・右の斜め
    else isEdge = kk === 0 || (kk === half - 2 && !single); // 下：右の斜め・左の斜め
    flags.push(isEdge);
  }
  return flags;
}
// 断面の辺ごとの「樋（溝）の中か」（上半分は辺 2〜7、下半分も同じ並び）
function fullerFlags(count) {
  const half = count / 2;
  const flags = [];
  for (let k = 0; k < count; k++) {
    const kk = k < half ? k : k - half;
    flags.push(kk >= 2 && kk <= half - 4);
  }
  return flags;
}

/**
 * 刃の形 { core, edge, fuller }（fuller は樋の中。樋が無ければ null）。y は -len/2〜+len/2（中心が原点。tipLen があれば先がさらに上へ伸びる）、幅は x、厚みは z
 * taper：根元に対する先の幅、fuller：樋の深さ（厚みに対する割合。0 で樋なし）、single：片刃（-X が棟）
 * len = 0 にすると切っ先だけ（-tipLen/2〜+tipLen/2）
 */
export function bladeGeometry(len, w, th, taper = 1, fuller = 0, tipLen = 0, single = false) {
  const rows = []; // [y, 半幅, 半厚, 樋の深さ]
  const a0 = w / 2;
  const b0 = th * (single ? 0.4 : 0.32); // 元のひし形の刃（th が中央の厚み）より平たく見えるので、平らな面は少し薄くする
  const fEnd = 0.72;
  const y0 = len > 0 ? -len / 2 : -tipLen / 2;
  if (len > 0) {
    for (const s of [0, 0.04, fEnd - 0.1, fEnd, 1]) {
      const fd = fuller > 0 ? b0 * fuller * (s < fEnd - 0.1 ? 1 : s < fEnd ? 1 - (s - (fEnd - 0.1)) / 0.1 : 0) * (s === 0 ? 0.7 : 1) : 0;
      rows.push([y0 + len * s, a0 * (1 + (taper - 1) * s), b0 * (1 - 0.22 * s), fd]);
    }
  }
  if (tipLen > 0) {
    const aT = len > 0 ? a0 * taper : a0;
    const bT = b0 * 0.78; // 刃の最後の段と同じ厚み（切っ先を別の部品にしても段がつかない）
    const yT = len > 0 ? y0 + len : y0;
    const U = [[0, 1, 1], [0.38, 0.76, 0.82], [0.72, 0.4, 0.5], [1, 0, 0]];
    for (const [u, ka, kb] of U) {
      if (len > 0 && u === 0) continue; // 刃の最後の段と同じ
      rows.push([yT + tipLen * u, aT * ka, bT * kb, 0]);
    }
  }
  const secs = rows.map(([, a, b, fd]) => section(a, b, fd, single));
  const count = secs[0].length;
  const flags = edgeFlags(count, single);
  const fflags = fullerFlags(count);
  const core = [];
  const edge = [];
  const ful = [];
  const push = (arr, p) => arr.push(p[0], p[1], p[2]);
  for (let r = 0; r < rows.length - 1; r++) {
    const ya = rows[r][0];
    const yb = rows[r + 1][0];
    const A = secs[r];
    const Bs = secs[r + 1];
    const point = rows[r + 1][1] === 0;
    for (let k = 0; k < count; k++) {
      const k1 = (k + 1) % count;
      const arr = flags[k] ? edge : fflags[k] && (rows[r][3] > 0 || rows[r + 1][3] > 0) ? ful : core; // 樋の溝がある段だけ
      const pa = [A[k][0], ya, A[k][1]];
      const pb = [A[k1][0], ya, A[k1][1]];
      const pc = [Bs[k1][0], yb, Bs[k1][1]];
      const pd = [Bs[k][0], yb, Bs[k][1]];
      push(arr, pa); push(arr, pb); push(arr, pc);
      if (!point) { push(arr, pa); push(arr, pc); push(arr, pd); }
    }
  }
  // 根元のふた（下向き）と、切っ先が無いときの上のふた
  const cap = (sec, y, down) => {
    for (let k = 0; k < count; k++) {
      const k1 = (k + 1) % count;
      const p = [sec[k][0], y, sec[k][1]];
      const q = [sec[k1][0], y, sec[k1][1]];
      if (down) { push(core, [0, y, 0]); push(core, q); push(core, p); }
      else { push(core, [0, y, 0]); push(core, p); push(core, q); }
    }
  };
  cap(secs[0], rows[0][0], true);
  if (rows[rows.length - 1][1] > 0) cap(secs[secs.length - 1], rows[rows.length - 1][0], false);
  return { core: fromTris(core), edge: fromTris(edge), fuller: ful.length ? fromTris(ful) : null };
}
