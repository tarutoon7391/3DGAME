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
// 断面（上半分を左 → 右へ作り、下半分は上下を反転して右 → 左へ戻る）。辺ごとに描く材質を分ける：
//   E：刃の縁（刃先の細い研ぎの面と刃先。磨いた明るい材質＝細い明るい線に見える）
//   C：平らな面・大きな斜めの面・棟（研ぎ上げた鋼）
//   F：樋（溝。くすんだ材質）
//   H：刃文（片刃の刃側の帯。白く曇った材質）
// 両刃：刃先 → 研ぎの面 E → 斜めの面 C → 平らな面 C → 樋 F → 平らな面 → 斜めの面 → 研ぎの面 → 刃先
// 片刃（刀）：棟（-X）→ 鎬地 → 鎬（いちばん厚い）→ 平地 C → 刃文 H → 研ぎの面 E → 刃先（+X）
const FUL = [0, 0.7, 1.31, Math.PI / 2]; // 樋の丸みの角度（肩 → 中央）
const MB = 0.13; // 刃先の研ぎの面の幅（半幅に対する割合）

/**
 * 高さ1つ分の断面 { pts: [[x, z], ...]（一周）, kinds: 辺ごとの種類（pts[i] → pts[i+1]） }
 * a：半幅、b：半厚、fd：樋の深さ、single：片刃、hz：刃文の境の位置（片刃。0＝鎬 〜 1＝刃先）、xs：横のずれ（反り・切っ先）
 */
function section(a, b, fd, single, hz, xs) {
  const e = a > 0 ? Math.max(0.0004, b * 0.07) : 0; // 刃先の厚み（真っ鋭いと見えないので少し残す）。切っ先の点は 0
  const xe = a * (1 - MB); // 研ぎの面の始まり
  const up = [];
  const uk = [];
  const P = (x, z, k) => { up.push([x + xs, z]); if (k) uk.push(k); };
  if (single) {
    const sh = -a * 0.3; // 鎬の位置
    const eb = e + (b - e) * 0.34; // 研ぎの面の始まりの厚み
    const xh = sh + (xe - sh) * hz; // 刃文の境
    const bh = b + (eb - b) * hz + (b - eb) * 0.07 * Math.sin(Math.PI * hz); // 平地は少しふくらむ（肉置き）
    P(-a, b * 0.48, 'C'); // 棟の角
    P(-a * 0.93, b * 0.84, 'C'); // 棟 → 鎬地
    P(sh, b, 'C'); // 鎬地 → 鎬
    P(xh, bh, 'H'); // 平地 → 刃文の境
    P(xe, eb, 'E'); // 刃文 → 研ぎの面
    P(a, e);
  } else {
    const f = a * 0.56; // 平らな面の半幅
    const fw = a * 0.3; // 樋の半幅
    const eb = e + (b - e) * 0.42;
    P(-a, e, 'E');
    P(-xe, eb, 'C');
    P(-f, b, 'C');
    P(-fw, b, 'F');
    for (let k = 1; k < FUL.length; k++) P(-fw * Math.cos(FUL[k]), b - fd * Math.sin(FUL[k]), 'F');
    for (let k = FUL.length - 2; k >= 1; k--) P(fw * Math.cos(FUL[k]), b - fd * Math.sin(FUL[k]), 'F');
    P(fw, b, 'C');
    P(f, b, 'C');
    P(xe, eb, 'E');
    P(a, e);
  }
  const down = up.slice().reverse().map(([x, z]) => [x, -z]);
  // 一周の辺：上半分 → 刃先の面（右）→ 下半分（同じ並びを逆に）→ 左の端（両刃は刃先の面、片刃は棟）
  const kinds = [...uk, 'E', ...uk.slice().reverse(), single ? 'C' : 'E'];
  return { pts: up.concat(down), kinds };
}

/** 切っ先の丸み（u：0＝付け根 〜 1＝先）→ 半幅の倍率。ふくらみのある曲線（先だけ急に細くなる） */
const tipK = (u) => (u >= 1 ? 0 : Math.pow(Math.max(0, Math.cos((u * Math.PI) / 2)), 0.8));
const TIP_U = [0, 0.22, 0.42, 0.6, 0.74, 0.86, 0.95, 1];

/**
 * 刃の形 { core, edge, fuller, hamon }（fuller は樋の中、hamon は刃文の帯。無ければ null）。
 * y は -len/2〜+len/2（中心が原点。tipLen があれば先がさらに上へ伸びる）、幅は x、厚みは z
 * taper：根元に対する先の幅、fuller：樋の深さ（厚みに対する割合。0 で樋なし）、single：片刃（-X が棟。刃文つき）
 * curve：反り（先が棟の側＝-X へずれる量 m）。len = 0 にすると切っ先だけ（-tipLen/2〜+tipLen/2）
 */
export function bladeGeometry(len, w, th, taper = 1, fuller = 0, tipLen = 0, single = false, curve = 0) {
  const rows = []; // [y, 半幅, 半厚, 樋の深さ, 刃文の境, 横のずれ]
  const a0 = w / 2;
  const b0 = th * (single ? 0.4 : 0.32); // 元のひし形の刃（th が中央の厚み）より平たく見えるので、平らな面は少し薄くする
  const fEnd = 0.72;
  const y0 = len > 0 ? -len / 2 : -tipLen / 2;
  const total = len + tipLen;
  const bend = (y) => (curve && total > 0 ? -curve * Math.pow((y - y0) / total, 2) : 0); // 反り：先ほど棟の側へ
  // 刃文の境：鎬と刃先の間をゆるく波打つ（のたれ）。片刃だけ
  const wave = (s) => 0.3 + 0.09 * Math.sin(s * 23 + 0.6) + 0.05 * Math.sin(s * 51 + 2.1);
  if (len > 0) {
    // 片刃・反りのある刃は、刃文の波と反りを描くために段を細かくする
    const S = single || curve ? [0, 0.04, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1] : [0, 0.04, fEnd - 0.1, fEnd, 1];
    for (const s of S) {
      const fd = fuller > 0 ? b0 * fuller * (s < fEnd - 0.1 ? 1 : s < fEnd ? 1 - (s - (fEnd - 0.1)) / 0.1 : 0) * (s === 0 ? 0.7 : 1) : 0;
      const y = y0 + len * s;
      rows.push([y, a0 * (1 + (taper - 1) * s), b0 * (1 - 0.22 * s), fd, wave(s), bend(y)]);
    }
  }
  if (tipLen > 0) {
    const aT = len > 0 ? a0 * taper : a0;
    const bT = b0 * 0.78; // 刃の最後の段と同じ厚み（切っ先を別の部品にしても段がつかない）
    const yT = len > 0 ? y0 + len : y0;
    for (const u of TIP_U) {
      if (len > 0 && u === 0) continue; // 刃の最後の段と同じ
      const ka = tipK(u);
      const y = yT + tipLen * u;
      // 片刃の切っ先は棟の線をまっすぐ保ち、刃の側だけ丸く細くなる（ふくら）
      const shift = single ? -aT * (1 - ka) : 0;
      rows.push([y, aT * ka, bT * Math.pow(ka, 0.7), 0, wave(1) * (1 - u) + 0.45 * u, bend(y) + shift]);
    }
  }
  const secs = rows.map(([, a, b, fd, hz, xs]) => section(a, b, fd, single, hz, xs));
  const count = secs[0].pts.length;
  const kinds = secs[0].kinds;
  const out = { C: [], E: [], F: [], H: [] };
  const push = (arr, p) => arr.push(p[0], p[1], p[2]);
  for (let r = 0; r < rows.length - 1; r++) {
    const ya = rows[r][0];
    const yb = rows[r + 1][0];
    const A = secs[r].pts;
    const Bs = secs[r + 1].pts;
    const point = rows[r + 1][1] === 0;
    for (let k = 0; k < count; k++) {
      const k1 = (k + 1) % count;
      let kind = kinds[k];
      if (kind === 'F' && !(rows[r][3] > 0 || rows[r + 1][3] > 0)) kind = 'C'; // 樋の溝がある段だけ
      const arr = out[kind];
      const pa = [A[k][0], ya, A[k][1]];
      const pb = [A[k1][0], ya, A[k1][1]];
      const pc = [Bs[k1][0], yb, Bs[k1][1]];
      const pd = [Bs[k][0], yb, Bs[k][1]];
      push(arr, pa); push(arr, pb); push(arr, pc);
      if (!point) { push(arr, pa); push(arr, pc); push(arr, pd); }
    }
  }
  // 根元のふた（下向き）と、切っ先が無いときの上のふた
  const cap = (sec, y, xs, down) => {
    for (let k = 0; k < count; k++) {
      const k1 = (k + 1) % count;
      const p = [sec.pts[k][0], y, sec.pts[k][1]];
      const q = [sec.pts[k1][0], y, sec.pts[k1][1]];
      if (down) { push(out.C, [xs, y, 0]); push(out.C, q); push(out.C, p); }
      else { push(out.C, [xs, y, 0]); push(out.C, p); push(out.C, q); }
    }
  };
  cap(secs[0], rows[0][0], rows[0][5], true);
  const last = rows[rows.length - 1];
  if (last[1] > 0) cap(secs[secs.length - 1], last[0], last[5], false);
  return {
    core: fromTris(out.C),
    edge: fromTris(out.E),
    fuller: out.F.length ? fromTris(out.F) : null,
    hamon: out.H.length ? fromTris(out.H) : null,
  };
}
