// ボス・大型モンスターの部品づくりの道具（W2 材質担当 M）。材質は monster_mats.js（ここから再 export）
// ・形（geometry）は種類ごとに1回だけ作って全体で使い回す（cached。dispose しない）
// ・同じ親（root・腕・脚・首）に付く同じ材質の部品は1つの形にまとめる（build）→ 描画の回数を減らす
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isHigh } from '../quality.js';

export * from './monster_mats.js'; // 材質（bodyMaterial・skinMat など）もここから使えるように

// ---------------- 形 ----------------
const GEOS = new Map();

/** 形のキャッシュ（同じ key なら同じ geometry） */
export function cached(key, make) {
  let g = GEOS.get(key);
  if (!g) {
    g = make();
    GEOS.set(key, g);
  }
  return g;
}

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/**
 * 筒（胴・首・尾・脚・角）。pts の輪 [x, y, z, rx, ry] を順につなぐ。断面は楕円（rx＝横、ry＝縦）で、向きは道筋に垂直
 * o.up：断面の「縦」の基準（既定 +Y。縦に伸びる筒は [0, 0, -1]）
 * o.sides：断面の角の数、o.cap0・o.cap1：端をふさぐ（数を入れると、その長さだけ丸く突き出す）
 * o.shade：[根元の明るさ, 先の明るさ]（頂点色。角を根元から先へ色を変える）
 * o.vc：(道筋の割合, まわりの割合) → [r, g, b]（頂点色を自由に。vpack の材質用。たてがみの房の根元→毛先など）
 */
export function tube(pts, o = {}) {
  const sides = o.sides ?? 8;
  const upRef = V(o.up ?? [0, 1, 0]);
  const pos = [];
  const col = [];
  const idx = [];
  const n = pts.length;
  const P = pts.map((p) => V(p));
  const shade = o.shade || null;
  const vc = o.vc || null; // (道筋の割合 0〜1, まわりの割合 0〜1) → [r, g, b]（頂点色。vpack の材質なら R＝明るさ・G＝差し色・B＝光る所）
  const ringStart = [];
  for (let i = 0; i < n; i++) {
    const t = new THREE.Vector3().subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    const right = new THREE.Vector3().crossVectors(upRef, t);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const upv = new THREE.Vector3().crossVectors(t, right).normalize();
    const [, , , rx, ry] = pts[i];
    ringStart.push(pos.length / 3);
    const ph = o.phase ?? Math.PI / sides;
    for (let k = 0; k < sides; k++) {
      const a = ph + (k / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(P[i].x + right.x * c * rx + upv.x * s * ry, P[i].y + right.y * c * rx + upv.y * s * ry, P[i].z + right.z * c * rx + upv.z * s * ry);
      if (vc) col.push(...vc(i / (n - 1), k / sides));
      else if (shade) {
        const v = shade[0] + (shade[1] - shade[0]) * (i / (n - 1));
        col.push(v, v, v);
      }
    }
  }
  // 断面の座標系（right・upv・道筋の向き）はいつも右手系なので、この並びで外向きの面になる
  for (let i = 0; i < n - 1; i++) {
    const a0 = ringStart[i];
    const b0 = ringStart[i + 1];
    for (let k = 0; k < sides; k++) {
      const k1 = (k + 1) % sides;
      idx.push(a0 + k, a0 + k1, b0 + k, a0 + k1, b0 + k1, b0 + k);
    }
  }
  const cap = (i, dir, bulge) => {
    const t = new THREE.Vector3().subVectors(P[i], P[i - dir]).normalize();
    const c = P[i].clone().addScaledVector(t, typeof bulge === 'number' ? bulge : 0);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    if (vc) col.push(...vc(dir > 0 ? 1 : 0, 0));
    else if (shade) {
      const v = dir > 0 ? shade[1] : shade[0];
      col.push(v, v, v);
    }
    const r0 = ringStart[i];
    for (let k = 0; k < sides; k++) {
      const k1 = (k + 1) % sides;
      if (dir > 0) idx.push(r0 + k1, ci, r0 + k);
      else idx.push(r0 + k, ci, r0 + k1);
    }
  };
  if (o.cap0 !== false && n > 1) cap(0, -1, o.cap0);
  if (o.cap1 !== false && n > 1) cap(n - 1, 1, o.cap1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (shade || vc) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (vc) g.userData.packed = true;
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 曲がった角（根元が太く先が尖る。節のふくらみつき）。+Y へ伸び、先へ行くほど -Z（後ろ）へ曲がる（curl＝曲がる角度の合計）
 * 頂点色：根元が暗く先が明るい（shade）。キャッシュ済み
 */
export function hornGeo(len, r0, curl = 0.6, sides = 6, seg = 7, shade = [0.5, 1.12]) {
  return cached(`horn${len}_${r0}_${curl}_${sides}_${seg}_${shade}`, () => {
    const pts = [];
    let y = 0;
    let z = 0;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const r = r0 * (1 - t) ** 0.85 + 0.004;
      pts.push([0, y, z, r * (i % 2 && i < seg ? 0.92 : 1), r * (i % 2 && i < seg ? 0.92 : 1)]);
      const a = curl * (t + 0.5 / seg);
      y += (len / seg) * Math.cos(a);
      z -= (len / seg) * Math.sin(a);
    }
    return tube(pts, { sides, up: [0, 0, 1], cap0: true, cap1: false, shade });
  });
}

/** 楕円体（筋肉のふくらみ・頭・肉球など） */
export const blob = (w = 8, h = 6) => new THREE.SphereGeometry(1, w, h);
/** とがった物（とげ・牙・爪）。+Y が先 */
export const spikeGeo = (sides = 4) => new THREE.ConeGeometry(1, 1, sides, 1);

/** 頂点色（明るさ）を高さに沿ってつける：y が下端で c0、上端で c1（とげ・牙を根元から先へ） */
export function shadeY(g, c0, c1) {
  const p = g.attributes.position;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    lo = Math.min(lo, p.getY(i));
    hi = Math.max(hi, p.getY(i));
  }
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = hi > lo ? (p.getY(i) - lo) / (hi - lo) : 1;
    const v = c0 + (c1 - c0) * t;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);
const FLIP_X = new THREE.Matrix4().makeScale(-1, 1, 1);

/** 部品の置き方 → 行列。{ m }（行列そのもの）か { p:[x,y,z], r:[rx,ry,rz]（YXZ）か dir:[x,y,z]（+Y をこの向きへ）, s:数 or [sx,sy,sz] } */
export function itemMatrix(it) {
  if (it.m) return it.m;
  const s = it.s == null ? [1, 1, 1] : typeof it.s === 'number' ? [it.s, it.s, it.s] : it.s;
  if (it.dir) _q.setFromUnitVectors(_up, V(it.dir).normalize());
  else _q.setFromEuler(_e.set(...(it.r || [0, 0, 0]), 'YXZ'));
  return new THREE.Matrix4().compose(V(it.p || [0, 0, 0]), _q, V(s));
}

/** 置き場所（親の座標の中の小さな座標系）。under と組にして、頭の部品を首の先へ置く */
export const frame = (p, r = [0, 0, 0], s = 1) => itemMatrix({ p, r, s });
/** 部品を frame の中へ置き直す */
export const under = (M, it) => ({ ...it, m: M.clone().multiply(itemMatrix(it)) });

/**
 * 向きを2つで決めた置き方：部品の +Y を dir へ、+Z をできるだけ bend へ向ける（房・爪のように「伸びる向き」と「曲がる向き」がある物）
 * s：[幅, 長さ, 厚み]
 */
export function aim(p, dir, bend, s) {
  const y = V(dir).normalize();
  const z = V(bend);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(y, -y.z);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V(typeof s === 'number' ? [s, s, s] : s));
  m.setPosition(V(p));
  return m;
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 盛り上がりの頂点だけ差し色（G）にする関数：部品のもとの向きで dir を向いた所ほど 1（楕円体の筋肉の頂点など） */
export const peak = (dir, lo = 0.35, hi = 0.95, amt = 1) => {
  const d = V(dir).normalize();
  return (nx, ny, nz) => amt * smooth(lo, hi, nx * d.x + ny * d.y + nz * d.z);
};

/**
 * 頂点色を作る。mode：'gray'（明るさだけ）/ 'packed'（R＝明るさ・G＝差し色・B＝光る所）
 * 部品の指定：c＝明るさの倍率、acc・glow＝数か関数 (nx, ny, nz, px, py, pz)（部品のもとの座標で評価）
 */
function itemColors(g, it, mode) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const old = g.attributes.color;
  const packed = !!g.userData.packed;
  const col = new Float32Array(p.count * 3);
  const f = (v, i) => (v == null ? null : typeof v === 'number' ? v : v(n.getX(i), n.getY(i), n.getZ(i), p.getX(i), p.getY(i), p.getZ(i)));
  for (let i = 0; i < p.count; i++) {
    const c = (old ? old.getX(i) : 1) * (it.c ?? 1);
    if (mode === 'gray') {
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
      continue;
    }
    col[i * 3] = c;
    col[i * 3 + 1] = f(it.acc, i) ?? (old && packed ? old.getY(i) : 0);
    col[i * 3 + 2] = f(it.glow, i) ?? (old && packed ? old.getZ(i) : 0);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

/**
 * 部品を並べて1つの形にまとめる。list の1つ＝{ g, ...置き方（itemMatrix）, c・acc・glow：頂点色 }
 * 左右反転（行列の向きが裏返る）も使える（三角形の向きを直す）
 * mode：頂点色 'none'（消す）/ 'gray' / 'packed'。shade：まとめた後に明るさ（R）へ掛ける関数 (nx, ny, nz, px, py, pz) → 倍率
 */
export function build(list, { mode = 'none', shade = null } = {}) {
  const parts = [];
  for (const it of list) {
    if (!it) continue;
    const g = it.g.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (mode === 'none') {
      if (g.attributes.color) g.deleteAttribute('color');
    } else itemColors(g, it, mode);
    const m = itemMatrix(it);
    g.applyMatrix4(m);
    if (m.determinant() < 0) {
      const a = g.index.array;
      for (let i = 0; i < a.length; i += 3) {
        const t = a[i + 1];
        a[i + 1] = a[i + 2];
        a[i + 2] = t;
      }
    }
    parts.push(g);
  }
  const out = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (shade && out.attributes.color) {
    const n = out.attributes.normal;
    const p = out.attributes.position;
    const c = out.attributes.color;
    for (let i = 0; i < n.count; i++) {
      const k = shade(n.getX(i), n.getY(i), n.getZ(i), p.getX(i), p.getY(i), p.getZ(i));
      if (mode === 'gray') c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
      else c.setX(i, c.getX(i) * k);
    }
  }
  out.computeBoundingSphere();
  return out;
}

/** x を反転した部品 */
export const flipped = (it) => ({ ...it, m: FLIP_X.clone().multiply(itemMatrix(it)) });

/** 左右の部品を足す（x を反転したもう1つも作る）。list に push する */
export function mirror(list, it) {
  list.push(it, flipped(it));
  return list;
}

/** 明るさの陰の関数：上を向いた面を暗く（背中の濃い色）。k＝強さ、lo〜hi：暗くなり始める・暗さが最大になる面の上向きの度合い */
export const dorsal = (k, lo = 0.25, hi = 0.9) => (nx, ny) => 1 - k * smooth(lo, hi, ny);
/** 下を向いた面を暗く（あごの下・腹の下の陰）。k＝強さ */
export const under_ = (k) => (nx, ny) => 1 - k * smooth(-0.15, -0.85, ny);
/** 陰の関数を掛け合わせる */
export const shades = (...fs) => (...a) => fs.reduce((v, f) => v * f(...a), 1);

/** 頂点色の使い方の既定：角・牙・爪＝明るさだけ、体・たてがみ・膜＝詰めた頂点色 */
const MODE = { horn: 'gray', teeth: 'gray', body: 'packed', mane: 'packed', memb: 'packed' };

/**
 * 部品の入れ物（材質ごとの並び）。add(key, it, M?)：M（frame）の中へ置く / mir：左右に置く
 * finish({ shade })：並びごとに1つの形へまとめる。shade＝{ key: 陰の関数 }（体の背中の色・あごの下の陰など）
 */
export function kit() {
  const L = {};
  const add = (key, it, M = null) => {
    (L[key] ||= []).push(M ? under(M, it) : it);
  };
  const mir = (key, it, M = null) => {
    add(key, it, M);
    add(key, flipped(it), M);
  };
  const finish = ({ shade = {}, modes = {} } = {}) => {
    const out = {};
    for (const k of Object.keys(L)) {
      if (!L[k].length) continue;
      out[k] = build(L[k], { mode: modes[k] ?? MODE[k] ?? 'none', shade: shade[k] || null });
    }
    return out;
  };
  return { L, add, mir, finish };
}

/** kit の形を材質ごとにメッシュにして親に付ける（目・口の中は影を落とさない。体は自分の翼や首の影を受ける） */
export function attach(parent, geos, mats) {
  for (const k of Object.keys(geos)) {
    const m = mats[k];
    if (!m) continue;
    const o = mesh(geos[k], m, parent, { shadow: k !== 'eye' && k !== 'dark' && k !== 'mouth' });
    // 自分の影を受けるのは画質 high だけ（low は今までどおり影を受けない＝重さを増やさない）
    o.receiveShadow = isHigh() && (k === 'body' || k === 'belly' || k === 'mane' || k === 'memb' || k === 'cloth' || k === 'metal');
  }
}

/** 道筋 pts（[x,y,z,rx,ry] の並び）の途中を長さの割合 t（0〜1）で読む */
export function along(pts, t) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    seg.push(d);
    total += d;
  }
  let want = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const k = seg[i] > 0 ? Math.min(1, want / seg[i]) : 0;
      return pts[i].map((v, j) => v + (pts[i + 1][j] - v) * k);
    }
    want -= seg[i];
  }
  return pts[pts.length - 1].slice();
}

/** メッシュを作って親に付ける（影を落とす） */
export function mesh(g, m, parent, { shadow = true } = {}) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  if (parent) parent.add(o);
  return o;
}

/** 回転の軸（ロジックが回す。向きの順は YXZ） */
export function pivot(parent, x, y, z) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.order = 'YXZ';
  parent.add(p);
  return p;
}
