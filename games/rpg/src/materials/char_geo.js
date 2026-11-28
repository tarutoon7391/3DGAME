// キャラの形の土台（W2 キャラ担当）：形を1つにまとめる・厚みのある曲面・曲線に沿った平たい管
// どれも position・normal・color（頂点の明るさ。材質の vertexColors で色に掛かる）を持つ index つきの形を返す。
// 作った形は呼ぶ側（models.js の geo()）がキャッシュして使い回す（毎フレーム作らない）
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _nm = new THREE.Matrix3();

/**
 * 形を1つにまとめる（描く回数を減らす）。list：[{ g, m, c }]
 *   g＝形、m＝Matrix4（省略可。鏡に映す行列なら三角形の向きを裏返す）、c＝明るさの倍率（頂点の色に掛ける。色の無い形は c だけ）
 */
export function mergeGeos(list) {
  let nv = 0;
  let ni = 0;
  for (const { g } of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const col = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0;
  let io = 0;
  for (const { g, m = null, c = 1 } of list) {
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const C = g.attributes.color;
    if (m) _nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      const o = (vo + i) * 3;
      _v.fromBufferAttribute(P, i);
      if (m) _v.applyMatrix4(m);
      _v.toArray(pos, o);
      _v.fromBufferAttribute(N, i);
      if (m) _v.applyMatrix3(_nm).normalize();
      _v.toArray(nor, o);
      col[o] = (C ? C.getX(i) : 1) * c;
      col[o + 1] = (C ? C.getY(i) : 1) * c;
      col[o + 2] = (C ? C.getZ(i) : 1) * c;
    }
    const flip = m && m.determinant() < 0;
    const cnt = g.index ? g.index.count : P.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = g.index ? g.index.getX(i) : i;
      const b = g.index ? g.index.getX(i + 1) : i + 1;
      const d = g.index ? g.index.getX(i + 2) : i + 2;
      idx[io + i] = a + vo;
      idx[io + i + 1] = (flip ? d : b) + vo;
      idx[io + i + 2] = (flip ? b : d) + vo;
    }
    vo += P.count;
    io += cnt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** 頂点の明るさを一律に掛ける（形を写して返す） */
export function tintGeo(g, c) {
  return mergeGeos([{ g, c }]);
}

/** 平行移動・回転（XYZ のオイラー角）・拡大の行列 */
export function trs(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

/**
 * 厚みのある曲面（板金の肩当て・袖・帽子のつば）。P(u, v, out)：外側の面の点（u・v は 0〜1）を out に入れる
 *   cols・rows：分割、th：厚み（法線の内側へ）、closeU：u の 0 と 1 がつながる筒（u の端のふちを作らない）
 *   shade(u, v)：外側の明るさ（頂点の色）。内側は inner 倍、ふちは edge 倍
 *   ref：外向きの基準点（法線がこの点から離れる向きになるように全体の向きを決める）、skip：作らないふち（'t' v=0・'b' v=1・'l' u=0・'r' u=1）
 * 面の法線はなめらか（差分）、ふちは平らな面（ふちに細い光の筋が立つ）
 */
export function shellGeometry(P, { cols = 12, rows = 4, th = 0.015, closeU = false, shade = null, inner = 0.5, edge = 0.85, ref = [0, 0, 0], skip = '' } = {}) {
  const W = cols + 1;
  const H = rows + 1;
  const e = 1e-3;
  const p = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const R = new THREE.Vector3(...ref);
  const at = (u, v, o) => { P(u, v, o); return o; };
  const pts = [];
  const nrm = [];
  const dus = [];
  const dvs = [];
  for (let r = 0; r < H; r++) {
    const v = r / rows;
    for (let c = 0; c < W; c++) {
      const u = c / cols;
      at(u, v, p);
      const du = new THREE.Vector3().subVectors(at(closeU ? u + e : Math.min(1, u + e), v, a), at(closeU ? u - e : Math.max(0, u - e), v, b));
      const dv = new THREE.Vector3().subVectors(at(u, Math.min(1, v + e), a), at(u, Math.max(0, v - e), b));
      const n = new THREE.Vector3().crossVectors(du, dv);
      if (n.lengthSq() < 1e-16) n.subVectors(p, R);
      pts.push(p.clone());
      nrm.push(n.normalize());
      dus.push(du.normalize());
      dvs.push(dv.normalize());
    }
  }
  // 向き：真ん中の頂点で法線が基準点から離れる向きか
  const mid = Math.floor(rows / 2) * W + Math.floor(cols / 2);
  const s = nrm[mid].dot(a.subVectors(pts[mid], R)) >= 0 ? 1 : -1;
  if (s < 0) for (const n of nrm) n.negate();
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const sh = (i) => (shade ? shade((i % W) / cols, Math.floor(i / W) / rows) : 1);
  for (let i = 0; i < W * H; i++) {
    pos.push(pts[i].x, pts[i].y, pts[i].z);
    nor.push(nrm[i].x, nrm[i].y, nrm[i].z);
    const c = sh(i);
    col.push(c, c, c);
  }
  for (let i = 0; i < W * H; i++) {
    pos.push(pts[i].x - nrm[i].x * th, pts[i].y - nrm[i].y * th, pts[i].z - nrm[i].z * th);
    nor.push(-nrm[i].x, -nrm[i].y, -nrm[i].z);
    const c = sh(i) * inner;
    col.push(c, c, c);
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const q = r * W + c;
      const qb = q + 1;
      const qd = q + W;
      const qe = qd + 1;
      if (s > 0) idx.push(q, qb, qd, qb, qe, qd);
      else idx.push(q, qd, qb, qb, qd, qe);
      const o = W * H;
      if (s > 0) idx.push(o + q, o + qd, o + qb, o + qb, o + qd, o + qe);
      else idx.push(o + q, o + qb, o + qd, o + qb, o + qe, o + qd);
    }
  }
  // ふち：外と内の境目をつなぐ平らな帯（頂点は分ける）
  const rim = (list, dirOf) => {
    for (let k = 0; k < list.length - 1; k++) {
      const i0 = list[k];
      const i1 = list[k + 1];
      const o0 = pts[i0];
      const o1 = pts[i1];
      const n0 = nrm[i0];
      const n1 = nrm[i1];
      const in0 = o0.clone().addScaledVector(n0, -th);
      const in1 = o1.clone().addScaledVector(n1, -th);
      const want = dirOf(i0).add(dirOf(i1));
      const fn = new THREE.Vector3().crossVectors(a.subVectors(o1, o0), b.subVectors(in0, o0));
      const flip = fn.dot(want) < 0;
      fn.normalize();
      if (flip) fn.negate();
      const base = pos.length / 3;
      const c0 = sh(i0) * edge;
      const c1 = sh(i1) * edge;
      for (const [q, c] of [[o0, c0], [o1, c1], [in1, c1], [in0, c0]]) {
        pos.push(q.x, q.y, q.z);
        nor.push(fn.x, fn.y, fn.z);
        col.push(c, c, c);
      }
      if (flip) idx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
      else idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
    }
  };
  const row = (r) => Array.from({ length: W }, (_, c) => r * W + c);
  const colm = (c) => Array.from({ length: H }, (_, r) => r * W + c);
  if (!skip.includes('t')) rim(row(0), (i) => dvs[i].clone().negate());
  if (!skip.includes('b')) rim(row(rows), (i) => dvs[i].clone());
  if (!closeU) {
    if (!skip.includes('l')) rim(colm(0), (i) => dus[i].clone().negate());
    if (!skip.includes('r')) rim(colm(cols), (i) => dus[i].clone());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/**
 * 曲線に沿った平たい管（髪の房・房飾りの毛・帽子の筒）。pts：曲線の点（[x,y,z] か Vector3。3つ以上）
 *   rad(t)：[横の半径, 縦の半径]（t＝0 根元〜1 先）、up(p, t, out)：断面の「縦」の向き（頭の外向きなど。省略で曲線のねじれない枠）
 *   shade(t, side)：明るさ（side＝断面の縦の向きの成分 -1〜1。+1 が up 側）、radial・segs：分割、cap：根元にふたをする
 */
export function tubeAlong(pts, { rad, up = null, shade = null, radial = 6, segs = 8, cap = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => (q.isVector3 ? q.clone() : new THREE.Vector3(...q))), false, 'centripetal');
  const frames = up ? null : curve.computeFrenetFrames(segs, false);
  const c = new THREE.Vector3();
  const T = new THREE.Vector3();
  const U = new THREE.Vector3();
  const B = new THREE.Vector3();
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, c);
    curve.getTangentAt(t, T);
    if (up) {
      up(c, t, U);
      U.addScaledVector(T, -U.dot(T));
      if (U.lengthSq() < 1e-10) U.set(0, 1, 0).addScaledVector(T, -T.y);
      U.normalize();
    } else U.copy(frames.normals[i]);
    B.crossVectors(T, U).normalize();
    const [rx, ry] = rad(t);
    for (let j = 0; j < radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      pos.push(c.x + B.x * ca * rx + U.x * sa * ry, c.y + B.y * ca * rx + U.y * sa * ry, c.z + B.z * ca * rx + U.z * sa * ry);
      // 楕円の断面の法線
      const nx = ca / Math.max(1e-4, rx);
      const ny = sa / Math.max(1e-4, ry);
      const l = Math.hypot(nx, ny);
      nor.push((B.x * nx + U.x * ny) / l, (B.y * nx + U.y * ny) / l, (B.z * nx + U.z * ny) / l);
      const s = shade ? shade(t, sa) : 1;
      col.push(s, s, s);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a0 = i * radial + j;
      const a1 = i * radial + ((j + 1) % radial);
      const b0 = a0 + radial;
      const b1 = a1 + radial;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  if (cap) {
    const base = pos.length / 3;
    curve.getPointAt(0, c);
    curve.getTangentAt(0, T);
    pos.push(c.x, c.y, c.z);
    nor.push(-T.x, -T.y, -T.z);
    const s = shade ? shade(0, 0) : 1;
    col.push(s, s, s);
    for (let j = 0; j < radial; j++) idx.push(base, (j + 1) % radial, j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  // 向き：最初の三角形の面の向きが、その頂点の法線とそろっていなければ全体を裏返す
  const P = g.attributes.position;
  const v0 = new THREE.Vector3().fromBufferAttribute(P, idx[0]);
  const v1 = new THREE.Vector3().fromBufferAttribute(P, idx[1]);
  const v2 = new THREE.Vector3().fromBufferAttribute(P, idx[2]);
  const fn = new THREE.Vector3().crossVectors(v1.sub(v0), v2.sub(v0));
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, idx[0]);
  if (fn.dot(n0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
  }
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
