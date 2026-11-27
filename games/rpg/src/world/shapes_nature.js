// 自然の飾りの形（W3 ワールド担当）：岩・岩の柱・台地・山・木（広葉樹・針葉樹・アカシア・枯れ木・ヤシ）・草・シダ・茂み
// どれも「形だけ」を返す（材質は呼ぶ側が ctx.mat で付ける）。木は幹と葉を別々に返す（質感担当が role で分けられるように）
// 頂点は位置で決まるノイズで動かすので、同じ種なら毎回同じ形になる
import * as THREE from 'three';
import { makeRng, noise3, fbm3, displace, place, merge } from './kit.js';

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** 円柱を from から to へ向けて置く（枝・幹の節に使う） */
function limb(r0, r1, from, to, seg = 5) {
  _d.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = _d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  _q.setFromUnitVectors(UP, _d.normalize());
  g.applyQuaternion(_q);
  g.translate(from[0], from[1], from[2]);
  return g;
}

/** でこぼこの球（葉の塊・茂み・岩のもと） */
function blob(seed, detail, jag) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const o = seed * 3.71;
  return displace(g, (v) => {
    v.multiplyScalar(1 + fbm3(v.x * 1.7 + o, v.y * 1.7 - o, v.z * 1.7 + o * 0.5, 2) * jag);
  });
}

// ---- 岩 ----

/** ごつごつした岩（底は平ら）。detail 0 で 20 面、1 で 80 面 */
export function rockGeo(seed, { detail = 1, jag = 0.32, squash = 0.72, strata = 0 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const o = seed * 7.31;
  return displace(g, (v) => {
    let k = 1 + fbm3(v.x * 1.2 + o, v.y * 1.2 + o * 0.5, v.z * 1.2 - o, 3) * jag;
    if (strata) k += noise3(o, v.y * 3.1, 0.5) * strata; // 地層の段
    v.multiplyScalar(k);
    v.y *= squash;
    if (v.y < -0.18) v.y = -0.18 + (v.y + 0.18) * 0.2; // 地面に座るように底をつぶす
  });
}

/** 細長い岩の柱（台地・溶岩の尖塔）。h 高さ、r 根元の半径、top 先の細さ */
export function spireGeo(seed, { h = 12, r = 1.8, top = 0.35, seg = 8, lean = 0.6, jag = 0.38 } = {}) {
  const g = new THREE.CylinderGeometry(r * top, r, h, seg, Math.max(3, Math.ceil(h / 1.1)));
  g.translate(0, h / 2, 0);
  const o = seed * 5.13;
  return displace(g, (v) => {
    const rr = Math.hypot(v.x, v.z);
    const t = v.y / h;
    if (rr > 1e-5) {
      const a = Math.atan2(v.z, v.x);
      const k = 1 + fbm3(Math.cos(a) * 1.4 + o, v.y * 0.32, Math.sin(a) * 1.4 - o, 3) * jag + noise3(o, v.y * 1.6, 2.5) * 0.12;
      v.x *= k;
      v.z *= k;
    }
    if (t > 0.98) v.y += fbm3(v.x * 0.9 + o, 3, v.z * 0.9) * r * 0.5; // 先を欠けたように
    v.x += Math.sin(t * 2.4 + o) * lean * t;
    v.z += Math.cos(t * 1.9 - o) * lean * 0.6 * t;
  });
}

/** 遠景の台地（上が平らな大岩） */
export function mesaGeo(seed, { r = 18, h = 14 } = {}) {
  const g = new THREE.CylinderGeometry(r * 0.82, r, h, 18, 5);
  g.translate(0, h / 2, 0);
  const o = seed * 2.17;
  return displace(g, (v) => {
    const rr = Math.hypot(v.x, v.z);
    if (rr < 1e-5) return;
    const a = Math.atan2(v.z, v.x);
    const k = 1 + fbm3(Math.cos(a) * 2.2 + o, v.y * 0.12, Math.sin(a) * 2.2 - o, 3) * 0.32 + noise3(o, v.y * 0.5, 1.5) * 0.06;
    v.x *= k;
    v.z *= k;
  });
}

/** 遠くの山（尾根のある円すい）。上の方を白くしたいときは呼ぶ側で雪の形を重ねる */
export function mountainGeo(seed, { r = 60, h = 45, seg = 18 } = {}) {
  const g = new THREE.ConeGeometry(r, h, seg, 7);
  g.translate(0, h / 2, 0);
  const o = seed * 1.93;
  return displace(g, (v) => {
    const rr = Math.hypot(v.x, v.z);
    if (rr < 1e-5) return;
    const a = Math.atan2(v.z, v.x);
    const ridge = 1 - Math.abs(noise3(Math.cos(a) * 3 + o, v.y * 0.04, Math.sin(a) * 3 - o));
    const k = 1 + (ridge - 0.5) * 0.3 + fbm3(v.x * 0.05 + o, v.y * 0.05, v.z * 0.05, 3) * 0.25;
    v.x *= k;
    v.z *= k;
    if (v.y > 1) v.y *= 1 + fbm3(v.x * 0.04, o, v.z * 0.04, 2) * 0.12;
  });
}

// ---- 木（{ trunk, leaf } を返す。どちらも原点が根元） ----

/** 広葉樹：少し曲がった幹と2〜3本の枝、でこぼこの葉の塊を5〜7個 */
export function broadleafTree(seed, { h = 3.4, crown = 1.0, detail = 1 } = {}) {
  const R = makeRng(seed);
  const trunk = new THREE.CylinderGeometry(0.15, 0.32, h, 7, 4);
  trunk.translate(0, h / 2, 0);
  displace(trunk, (v) => {
    const t = v.y / h;
    v.x += Math.sin(t * 2.3 + seed) * 0.2 * t;
    v.z += Math.cos(t * 1.8 + seed) * 0.14 * t;
  });
  const wood = [trunk];
  const leaf = [];
  const top = [Math.sin(2.3 + seed) * 0.2, h, Math.cos(1.8 + seed) * 0.14];
  const n = R.int(2, 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R.range(-0.4, 0.4);
    const y0 = h * R.range(0.55, 0.8);
    const len = R.range(1.2, 1.7) * crown;
    const end = [Math.cos(a) * len, y0 + len * 0.75, Math.sin(a) * len];
    wood.push(limb(0.11, 0.05, [top[0] * 0.6, y0, top[2] * 0.6], end));
    leaf.push(place(blob(seed + i * 11, detail, 0.25), { p: [end[0] * 1.05, end[1] + 0.3, end[2] * 1.05], s: [1.25 * crown, 1.0 * crown, 1.25 * crown] }));
  }
  leaf.push(place(blob(seed + 97, detail, 0.25), { p: [top[0], h + 0.9 * crown, top[2]], s: [1.7 * crown, 1.35 * crown, 1.7 * crown] }));
  const m = R.int(2, 3);
  for (let i = 0; i < m; i++) {
    const a = R.range(0, Math.PI * 2);
    const d = R.range(0.9, 1.4) * crown;
    leaf.push(place(blob(seed + 50 + i * 7, detail, 0.28), { p: [top[0] + Math.cos(a) * d, h + R.range(0.1, 0.7) * crown, top[2] + Math.sin(a) * d], s: [1.15 * crown, 0.95 * crown, 1.15 * crown] }));
  }
  return { trunk: merge(wood), leaf: merge(leaf) };
}

/** 針葉樹：段になった円すい（下の縁をぎざぎざに）。snow なら段の上に雪の形も返す */
export function coniferTree(seed, { h = 4.6, r = 1.7, tiers = 4, snow = false } = {}) {
  const R = makeRng(seed);
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, h * 0.4, 6, 1);
  trunk.translate(0, h * 0.2, 0);
  const leaf = [];
  const caps = [];
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const rr = r * (1 - t * 0.62);
    const hh = h * (0.4 - t * 0.12);
    const y = h * (0.18 + t * 0.52);
    const c = new THREE.ConeGeometry(rr, hh, 9, 2);
    c.translate(0, hh / 2, 0);
    const o = seed + i * 13.3;
    displace(c, (v) => {
      const q = Math.hypot(v.x, v.z);
      if (q < 1e-5) return;
      const a = Math.atan2(v.z, v.x);
      const k = 1 + noise3(Math.cos(a) * 2.5 + o, Math.sin(a) * 2.5, o) * 0.18;
      v.x *= k;
      v.z *= k;
      if (v.y < hh * 0.05) v.y -= (0.5 + 0.5 * noise3(Math.cos(a) * 4 + o, 1, Math.sin(a) * 4)) * 0.28; // 垂れ下がる縁
    });
    leaf.push(place(c, { p: [R.range(-0.05, 0.05), y, R.range(-0.05, 0.05)], r: [0, R.range(0, 6), 0] }));
    if (snow) {
      const s = new THREE.ConeGeometry(rr * 0.62, hh * 0.45, 9, 1);
      s.translate(0, hh * 0.225, 0);
      caps.push(place(s, { p: [0, y + hh * 0.5, 0] }));
    }
  }
  return { trunk, leaf: merge(leaf), snow: caps.length ? merge(caps) : null };
}

/** アカシア：傾いた幹が枝分かれし、上に平たい傘のような葉 */
export function acaciaTree(seed, { h = 3.0, w = 1.0 } = {}) {
  const R = makeRng(seed);
  const lean = R.range(-0.35, 0.35);
  const mid = [Math.sin(lean) * h * 0.45, h * 0.62, Math.cos(lean) * 0.1];
  const wood = [limb(0.26, 0.15, [0, 0, 0], mid, 7)];
  const leaf = [];
  const n = R.int(3, 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R.range(-0.5, 0.5);
    const d = R.range(1.0, 1.9) * w;
    const end = [mid[0] + Math.cos(a) * d, h + R.range(0.2, 0.7), mid[2] + Math.sin(a) * d];
    wood.push(limb(0.12, 0.05, mid, end));
    leaf.push(place(blob(seed + i * 17, 1, 0.3), { p: [end[0], end[1] + 0.25, end[2]], s: [2.0 * w, 0.42, 2.0 * w], r: [0, R.range(0, 6), 0] }));
  }
  leaf.push(place(blob(seed + 71, 1, 0.3), { p: [mid[0], h + 0.75, mid[2]], s: [2.6 * w, 0.48, 2.6 * w] }));
  return { trunk: merge(wood), leaf: merge(leaf) };
}

/** 枯れ木：葉のない曲がった幹と、枝分かれした細い枝（幹だけ。leaf は null） */
export function deadTree(seed, { h = 3.8 } = {}) {
  const R = makeRng(seed);
  const pts = [[0, 0, 0]];
  let x = 0;
  let z = 0;
  for (let i = 1; i <= 4; i++) {
    x += R.range(-0.25, 0.25);
    z += R.range(-0.25, 0.25);
    pts.push([x, (h * i) / 4, z]);
  }
  const wood = [];
  for (let i = 0; i < 4; i++) wood.push(limb(0.3 * (1 - i * 0.2), 0.3 * (1 - (i + 1) * 0.2), pts[i], pts[i + 1], 6));
  const n = R.int(4, 6);
  for (let i = 0; i < n; i++) {
    const k = R.int(1, 3);
    const from = pts[k];
    const a = R.range(0, Math.PI * 2);
    const len = R.range(0.9, 1.7);
    const end = [from[0] + Math.cos(a) * len, from[1] + len * R.range(0.4, 0.9), from[2] + Math.sin(a) * len];
    wood.push(limb(0.08, 0.03, from, end, 4));
    if (R.chance(0.7)) {
      const b = a + R.range(-0.9, 0.9);
      const l2 = len * 0.55;
      wood.push(limb(0.035, 0.015, end, [end[0] + Math.cos(b) * l2, end[1] + l2 * 0.7, end[2] + Math.sin(b) * l2], 3));
    }
  }
  return { trunk: merge(wood), leaf: null };
}

/**
 * 細長い葉（ヤシの葉・シダの葉）を1枚作る。根元から外へ伸びて垂れる帯で、真ん中に折り目を付けて厚みを出す。
 * serr でぎざぎざ（小さな葉が並んだように）
 */
function frond(len, wid, rise, droop, seg, serr, yaw, pitch, base) {
  const pos = [];
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const d = len * t;
    const y = rise * Math.sin(t * Math.PI * 0.5) * (1 - t) + pitch * d - droop * t * t;
    pts.push([d, y]);
  }
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const P = (d, y, s) => [base[0] + cy * d - sy * s, base[1] + y, base[2] + sy * d + cy * s];
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg;
    const t1 = (i + 1) / seg;
    const w0 = wid * Math.sin(Math.PI * Math.min(1, t0 * 1.15)) * (serr ? 0.55 + 0.45 * Math.abs(Math.sin(t0 * Math.PI * 7)) : 1);
    const w1 = wid * Math.sin(Math.PI * Math.min(1, t1 * 1.15)) * (serr ? 0.55 + 0.45 * Math.abs(Math.sin(t1 * Math.PI * 7)) : 1);
    const [d0, y0] = pts[i];
    const [d1, y1] = pts[i + 1];
    const c0 = P(d0, y0 + 0.04, 0);
    const c1 = P(d1, y1 + 0.04, 0);
    for (const sd of [-1, 1]) {
      const e0 = P(d0, y0 - w0 * 0.25, sd * w0);
      const e1 = P(d1, y1 - w1 * 0.25, sd * w1);
      pos.push(...c0, ...e0, ...e1, ...c0, ...e1, ...c1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** ヤシ：弓なりの幹と、垂れた葉の束。葉は両面の材質で描くこと */
export function palmTree(seed, { h = 6, fronds = 8 } = {}) {
  const R = makeRng(seed);
  const bend = R.range(0.6, 1.4);
  const dir = R.range(0, Math.PI * 2);
  const seg = 6;
  const wood = [];
  let prev = [0, 0, 0];
  for (let i = 1; i <= seg; i++) {
    const t = i / seg;
    const off = bend * t * t;
    const p = [Math.cos(dir) * off, h * t, Math.sin(dir) * off];
    wood.push(limb(0.22 - 0.08 * (t - 1 / seg), 0.22 - 0.08 * t, prev, p, 7));
    prev = p;
  }
  const leaf = [];
  for (let i = 0; i < fronds; i++) {
    const yaw = (i / fronds) * Math.PI * 2 + R.range(-0.25, 0.25);
    leaf.push(frond(R.range(2.4, 3.2), 0.42, 0.5, R.range(1.6, 2.4), 7, true, yaw, 0.15, prev));
  }
  return { trunk: merge(wood), leaf: merge(leaf) };
}

/** シダ：地面から放射状に出て弓なりに垂れる葉（両面の材質で描く）。高さはおよそ 0.5〜0.8 */
export function fernGeo(seed, { n = 8, len = 1.2 } = {}) {
  const R = makeRng(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + R.range(-0.3, 0.3);
    parts.push(frond(len * R.range(0.75, 1.15), 0.2, 0.75, 0.9, 6, true, yaw, 0.5, [0, 0.02, 0]));
  }
  return merge(parts);
}

/** 草の株：細い葉を数本（両面の材質で描く）。h はいちばん高い葉の高さ */
export function grassTuftGeo(seed, { n = 7, h = 0.55, spread = 0.18 } = {}) {
  const R = makeRng(seed);
  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = R.range(0, Math.PI * 2);
    const hh = h * R.range(0.5, 1);
    const lean = R.range(0.1, 0.35) * hh;
    const bx = Math.cos(a) * spread * R.r();
    const bz = Math.sin(a) * spread * R.r();
    const px = -Math.sin(a) * 0.035;
    const pz = Math.cos(a) * 0.035;
    const mx = bx + Math.cos(a) * lean * 0.4;
    const mz = bz + Math.sin(a) * lean * 0.4;
    const tx = bx + Math.cos(a) * lean;
    const tz = bz + Math.sin(a) * lean;
    // 根元（幅あり）→ 中ほど（細く）→ 先（点）
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, mx + px * 0.6, hh * 0.55, mz + pz * 0.6);
    pos.push(bx - px, 0, bz - pz, mx + px * 0.6, hh * 0.55, mz + pz * 0.6, mx - px * 0.6, hh * 0.55, mz - pz * 0.6);
    pos.push(mx - px * 0.6, hh * 0.55, mz - pz * 0.6, mx + px * 0.6, hh * 0.55, mz + pz * 0.6, tx, hh, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** 茂み：でこぼこの球を3〜4個（地面に半分うまる） */
export function bushGeo(seed, { detail = 1 } = {}) {
  const R = makeRng(seed);
  const parts = [];
  const n = R.int(3, 4);
  for (let i = 0; i < n; i++) {
    const a = R.range(0, Math.PI * 2);
    const d = i ? R.range(0.35, 0.6) : 0;
    const s = i ? R.range(0.45, 0.65) : 0.75;
    parts.push(place(blob(seed + i * 5, detail, 0.3), { p: [Math.cos(a) * d, s * 0.45, Math.sin(a) * d], s: [s, s * 0.8, s] }));
  }
  return merge(parts);
}

/** 葉の塊1つ（生け垣の上のもこもこ） */
export function clumpGeo(seed, { detail = 1, jag = 0.3 } = {}) {
  return blob(seed, detail, jag);
}
