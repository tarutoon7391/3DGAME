// 一人称の手（籠手・手袋）の形（W2・一人称の手と武器の担当）。vm_arm.js から使う
// 板金の籠手：指4本をまとめて覆う小札（ミトン形）・指の付け根の当て金と稜線・手の甲の丸い板・親指の板と真鍮の縁
// 革の手袋：指ごとの当て革・拳の当て革・甲のベルト
// 形はキャッシュして使い回す（dispose しない）。画質 low は分割を減らし、鋲・縁取りの小物を省く
import * as THREE from 'three';
import { roundBox, blob, limb, merge, shell } from './gear_geo.js';
import { isHigh } from '../quality.js';

let LOD = true;
const S = (n) => (LOD ? n : Math.max(5, Math.round(n * 0.55)));

// ---------------- 形（手）：握りの軸が +Y、手の甲が +X、手首が +Z。r は握りの太さ（半径） ----------------
// 指は付け根の関節（手のひらの前の角）から、握りのまわりを前 → 内側 → 後ろへ3つの節で巻く（角度は +X から -Z へ向かって測る）
// 節の長さを保ったまま巻くので、太い握り（銃）では浅く、細い柄（槍）では深く巻く
const FINGERS = [[0.0345, 0.0108, 1.0], [0.0118, 0.0114, 1.06], [-0.0112, 0.0107, 0.98], [-0.0335, 0.0094, 0.84]]; // [高さ, 太さ, 長さの倍率]：人差し指〜小指
const K_AVG = 0.99; // 籠手の小札を合わせる指の長さ（4本の平均より少し長め）
export const HS = 1.22; // 手（籠手・手袋）の大きさの倍率（握りの太さはそのまま）
export const PALM = { t: 0.034, h: 0.098, l: 0.088, mz: -0.014 }; // 手のひらの厚み・幅（Y）・長さ（Z）、指の付け根の z
const fistCache = new Map();

/** 握りのまわりの角度 φ・中心からの距離 d・高さ y の点 */
const at = (phi, d, y) => [d * Math.cos(phi), y, -d * Math.sin(phi)];

/** 指1本の関節の位置 [付け根, 第2関節, 第1関節, 指先] */
function fingerJoints(r, y, t, k) {
  const mx = r + PALM.t * 0.5;
  const mz = PALM.mz;
  const d = r + t + 0.0015;
  // 付け根から長さ L1 の所で、握りのまわり（距離 d）にある点（前側の解）
  const L1 = 0.045 * k;
  const R = Math.hypot(mx, mz);
  const dl = Math.atan2(-mz, mx);
  const c = (R * R + d * d - L1 * L1) / (2 * d * R);
  const p1 = dl + Math.acos(Math.max(-1, Math.min(1, c)));
  const p2 = p1 + 2 * Math.asin(Math.min(1, (0.027 * k) / (2 * d)));
  const p3 = p2 + 2 * Math.asin(Math.min(1, (0.022 * k) / (2 * (d - 0.002))));
  return [[mx, y, mz], at(p1, d, y), at(p2, d, y), at(p3, d - 0.002, y)];
}

// ---- 板金の籠手の板（手の座標）：指4本をまとめて覆う小札（ミトン形）、指の付け根の当て金、手の甲の丸い板、親指の板 ----
const GAP = 0.0012; // 指と板のすき間
const THK = 0.0026; // 板の厚み

/** 2点を結ぶ線の、握りの軸から離れる向き（XZ 面） */
function outward(a, b) {
  const ex = b[0] - a[0];
  const ez = b[2] - a[2];
  const l = Math.hypot(ex, ez) || 1;
  let nx = ez / l;
  let nz = -ex / l;
  if (nx * (a[0] + b[0]) + nz * (a[2] + b[2]) < 0) { nx = -nx; nz = -nz; }
  return [nx, 0, nz];
}
const lerp3 = (a, b, s) => a.map((v, j) => v + (b[j] - v) * s);
const addS = (p, n, s) => p.map((v, j) => v + n[j] * s);

/**
 * 指の小札1枚（節 i を覆う）。指ごとの関節の位置に沿わせ、指の間はまっすぐ渡す。
 * 上下の縁（人差し指の上・小指の下）を少し張り出させ、指の上は少し盛り上げる
 */
function fingerLame(r, i, s0, s1, lift = 0) {
  const rows = [];
  const nrm = [];
  // 関節の位置は4本の平均の指で決める（板がねじれないまっすぐな帯になる）。指ごとに変えるのは高さと太さだけ
  const list = FINGERS.map(([y, t]) => ({ y, t, J: fingerJoints(r, y, t, K_AVG), rad: [t * 1.06, t, t * 0.94, t * 0.86] }));
  const SS = [s0, (s0 + s1) / 2, s1];
  const row = (f, y, crown) => {
    const { J, rad } = f;
    const a = J[i];
    const b = J[i + 1];
    const pr = [];
    const nr = [];
    for (const s of SS) {
      let p;
      let n;
      if (i === 0) {
        // 付け根の節：手のひらの角から握りへまっすぐ
        p = lerp3(a, b, s);
        n = outward(a, b);
      } else {
        // 中の節・先の節：握りのまわりの円弧に沿う
        const pa = Math.atan2(-a[2], a[0]);
        let pb = Math.atan2(-b[2], b[0]);
        if (pb < pa) pb += Math.PI * 2;
        const ph = pa + (pb - pa) * s;
        const d = Math.hypot(a[0], a[2]) + (Math.hypot(b[0], b[2]) - Math.hypot(a[0], a[2])) * s;
        p = [d * Math.cos(ph), 0, -d * Math.sin(ph)];
        n = [Math.cos(ph), 0, -Math.sin(ph)];
      }
      const rr = rad[i] + (rad[i + 1] - rad[i]) * s;
      const q = addS(p, n, rr + GAP + THK + crown + lift);
      q[1] = y;
      pr.push(q);
      nr.push(n);
    }
    rows.push(pr);
    nrm.push(nr);
  };
  const top = list[0];
  const bot = list[list.length - 1];
  // 上の縁は人差し指の上へ折り返す（上＝刃の側から見ても板が見える）
  row(top, top.y + top.t * 1.5 + 0.0016, -top.t * 0.75);
  row(top, top.y + top.t * 1.08 + 0.0012, -0.0006);
  for (const f of list) row(f, f.y, 0.0012);
  row(bot, bot.y - bot.t * 1.08 - 0.0012, -0.0006);
  return shell(rows, nrm, THK);
}

/**
 * 節（a → b、太さ rad）の外側を覆う板（親指）。out：外の向きの目安、span：覆う角度（片側）、lift：浮かせる量（重ねる板の上下）
 * rim を渡すと、先の縁に沿った点（縁取りの金具を置く所）を入れて返す
 */
function segLame(a, b, rad0, rad1, out, s0 = 0.12, s1 = 0.9, span = 1.7, lift = 0, rim = null) {
  const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const o = new THREE.Vector3(...out);
  o.addScaledVector(u, -o.dot(u)).normalize();
  const sv = new THREE.Vector3().crossVectors(u, o);
  const rows = [];
  const nrm = [];
  for (const th of [-span, -span / 2, 0, span / 2, span]) {
    const n = o.clone().multiplyScalar(Math.cos(th)).addScaledVector(sv, Math.sin(th));
    const pr = [];
    const nr = [];
    for (const s of [s0, (s0 + s1) / 2, s1]) {
      const p = lerp3(a, b, s);
      const rr = rad0 + (rad1 - rad0) * s + GAP + THK + lift;
      pr.push([p[0] + n.x * rr, p[1] + n.y * rr, p[2] + n.z * rr]);
      nr.push([n.x, n.y, n.z]);
    }
    if (rim) {
      const p = lerp3(a, b, s1 - 0.03);
      const rr = rad0 + (rad1 - rad0) * s1 + GAP + THK * 0.6 + lift;
      rim.push([p[0] + n.x * rr, p[1] + n.y * rr, p[2] + n.z * rr]);
    }
    rows.push(pr);
    nrm.push(nr);
  }
  return shell(rows, nrm, THK);
}

/** 点の並びに沿った細い管（板の縁取り・稜線）。両端は丸める */
function tube(pts, rad, list) {
  for (let i = 0; i < pts.length - 1; i++) {
    list.push(limb(pts[i], pts[i + 1], rad, rad, S(8), null, true));
    list.push(blob(rad, ...pts[i + 1], 1, 1, 1, S(8)));
  }
  list.push(blob(rad, ...pts[0], 1, 1, 1, S(8)));
}

/** 手の甲の丸い板（手首の方は細く）。z0〜z1 の範囲、幅 hw、盛り上がり dome */
function backPlate(r, z0, z1, hw, dome) {
  const rows = [];
  const nrm = [];
  const x0 = r + PALM.t + GAP;
  const U = [-1, -0.55, 0, 0.55, 1];
  for (const u of U) {
    const pr = [];
    const nr = [];
    for (const v of [0, 0.33, 0.66, 1]) {
      const z = z0 + (z1 - z0) * v;
      const k = Math.max(0, Math.min(1, (z - PALM.mz) / PALM.l));
      const w = hw * (1 - 0.28 * k * k);
      const h = dome * (1 - u * u) * (0.75 + 0.25 * (1 - v)) + THK;
      pr.push([x0 + h, u * w, z]);
      nr.push([1, -u * dome * 2 / Math.max(0.01, w) * 0.5, 0]);
    }
    rows.push(pr);
    nrm.push(nr.map((n) => { const l = Math.hypot(...n); return n.map((c) => c / l); }));
  }
  return shell(rows, nrm, THK);
}

/** 指の付け根の当て金（手の甲の板の前の縁から、付け根の小札の始まりまで回りこむ） */
function knucklePlate(r) {
  const rows = [];
  const nrm = [];
  const mx = r + PALM.t * 0.5;
  const list = FINGERS.map(([y, t]) => ({ y, t, J: fingerJoints(r, y, t, K_AVG) }));
  const row = (f, y, crown) => {
    const n0 = [1, 0, 0];
    const n2 = outward(f.J[0], f.J[1]);
    const nb = [(n0[0] + n2[0]) / 2, 0, (n0[2] + n2[2]) / 2];
    const lb = Math.hypot(nb[0], nb[2]);
    const n1 = [nb[0] / lb, 0, nb[2] / lb];
    const base = f.t * 1.12 + GAP + THK + crown;
    const p0 = [r + PALM.t + GAP + THK + crown * 0.5, y, PALM.mz + 0.016];
    const p1 = addS([mx, y, PALM.mz], n1, base + 0.0015);
    const p2 = addS(lerp3(f.J[0], f.J[1], 0.2), n2, f.t * 1.06 + GAP + THK + crown);
    p2[1] = y;
    rows.push([p0, p1, p2]);
    nrm.push([n0, n1, n2]);
  };
  const top = list[0];
  const bot = list[list.length - 1];
  row(top, top.y + top.t * 1.12 + 0.0015, 0);
  for (const f of list) row(f, f.y, 0.0016);
  row(bot, bot.y - bot.t * 1.12 - 0.0015, 0);
  return shell(rows, nrm, THK * 1.3);
}

/** 手の形（役割 glove・plate・trim・strap ごとの形。kit：腕の作り、r：握りの太さ）。画質ごとにキャッシュする */
export function fistGeo(kit, r) {
  LOD = isHigh();
  const key = `${kit}|${r.toFixed(3)}|${LOD}`;
  let G = fistCache.get(key);
  if (G) return G;
  const parts = { glove: [], plate: [], trim: [], strap: [] };
  const metal = kit === 'plate';
  // 手のひら・甲のかたまり（手首の方は幅を細く）と、親指の付け根のふくらみ
  const palm = roundBox(PALM.t, PALM.h, PALM.l, 0.011).translate(r + PALM.t / 2, 0.001, PALM.mz + PALM.l / 2);
  const pp = palm.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const k = Math.max(0, Math.min(1, (pp.getZ(i) - PALM.mz) / PALM.l));
    pp.setY(i, pp.getY(i) * (1 - 0.3 * k * k)); // 法線は角の丸みのまま（細める量が小さいので作り直さない）
  }
  parts.glove.push(palm);
  parts.glove.push(blob(0.021, r + 0.005, 0.02, 0.042, 0.95, 1.3, 1.1, S(12)));
  // 指：節（筒）と関節（球）。外側（握りから離れる向き）を筒の継ぎ目の無い側にする
  for (const [y, t, k] of FINGERS) {
    const J = fingerJoints(r, y, t, k);
    const rad = [t * 1.06, t, t * 0.94, t * 0.86];
    for (let i = 0; i < 3; i++) {
      const a = J[i];
      const b = J[i + 1];
      const out = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2];
      parts.glove.push(limb(a, b, rad[i], rad[i + 1], S(10), out));
      parts.glove.push(blob(rad[i + 1] * (i === 2 ? 1 : 1.04), ...b, 1, 1, 1, S(10)));
      // 革の手袋：付け根の節に当て革（板金の籠手は指4本をまとめた小札で覆う＝下の fingerLame）
      if (kit === 'leather' && i === 0) {
        const m0 = a.map((v, j) => v + (b[j] - v) * 0.2);
        const m1 = a.map((v, j) => v + (b[j] - v) * 0.75);
        parts.strap.push(limb(m0, m1, rad[i] + 0.0014, rad[i + 1] + 0.0014, S(8), out, false));
      }
    }
    parts.glove.push(blob(t * 1.12, ...J[0], 1, 1, 1, S(10))); // 付け根の関節のふくらみ
  }
  // 親指：付け根（後ろ・外側）から、人差し指の上を内側へ回りこむ
  const T0 = [r + 0.008, 0.024, 0.044];
  const T1 = at(5.15, r + 0.03, 0.04);
  const T2 = at(4.05, r + 0.034, 0.043);
  const T3 = at(3.35, r + 0.033, 0.041);
  const tr = [0.0135, 0.0125, 0.0115, 0.0105];
  const TJ = [T0, T1, T2, T3];
  for (let i = 0; i < 3; i++) {
    const a = TJ[i];
    const b = TJ[i + 1];
    const out = [(a[0] + b[0]) / 2, 0.6, (a[2] + b[2]) / 2];
    parts.glove.push(limb(a, b, tr[i], tr[i + 1], S(10), out));
    parts.glove.push(blob(tr[i + 1] * 1.03, ...b, 1, 1, 1, S(10)));
    if (metal) {
      // 親指の板3枚：爪の側（握りから外・少し上）を、付け根から先まで瓦のように重ねて覆う
      const rx = (a[0] + b[0]) / 2;
      const rz = (a[2] + b[2]) / 2;
      const rl = Math.hypot(rx, rz) || 1;
      const [s0, s1, lift] = [[0.38, 1.06, 0.0014], [-0.06, 1.04, 0.0007], [-0.06, 1.1, 0]][i];
      const rim = [];
      parts.plate.push(segLame(a, b, tr[i], tr[i + 1], [rx / rl, 0.8, rz / rl], s0, s1, 1.05, lift, rim));
      if (i < 2 && LOD) tube(rim, 0.0017, parts.trim); // 板の先の縁の真鍮（逆光でも縁が光って板の重なりが読める）
    }
  }
  if (metal) {
    // 指4本をまとめて覆う小札3枚（先の板ほど前の板の下へもぐる）、付け根の当て金と稜線、手の甲の丸い板と鋲
    // 小札は瓦のように重ねる（手首側の板が上。先の板は少し低くして前の板の下へもぐらせる）
    parts.plate.push(fingerLame(r, 0, 0.24, 1.1, 0.0016));
    parts.plate.push(fingerLame(r, 1, -0.1, 1.08, 0.0008));
    parts.plate.push(fingerLame(r, 2, -0.08, 1.0, 0));
    parts.plate.push(knucklePlate(r));
    parts.plate.push(backPlate(r, PALM.mz + 0.012, PALM.mz + PALM.l + 0.008, 0.044, 0.0055));
    // 付け根の稜線：当て金の角に沿った丸い筋（指ごとの角の点を結ぶ）
    const mx = r + PALM.t * 0.5;
    const ridge = FINGERS.map(([y, t]) => {
      const J = fingerJoints(r, y, t, K_AVG);
      const n2 = outward(J[0], J[1]);
      const nb = [(1 + n2[0]) / 2, 0, n2[2] / 2];
      const lb = Math.hypot(nb[0], nb[2]);
      return addS([mx, y, PALM.mz], [nb[0] / lb, 0, nb[2] / lb], t * 1.12 + GAP + THK * 1.3 + 0.0042);
    });
    const ends = [addS(ridge[0], [0, 1, 0], 0.012), ...ridge, addS(ridge[3], [0, -1, 0], 0.012)];
    for (let i = 0; i < ends.length - 1; i++) {
      parts.trim.push(limb(ends[i], ends[i + 1], 0.0034, 0.0034, S(8), [1, 0, 0], false));
      if (i > 0) parts.trim.push(blob(0.0034, ...ends[i], 1, 1, 1, S(8)));
    }
    for (const e of [ends[0], ends[ends.length - 1]]) parts.trim.push(blob(0.0034, ...e, 1, 1, 1, S(8)));
    if (LOD) for (const [y, z] of [[0.031, 0.03], [-0.029, 0.03], [0.026, 0.064], [-0.024, 0.064]]) {
      const k = (z - PALM.mz) / PALM.l;
      const u = y / (0.044 * (1 - 0.28 * k * k));
      parts.trim.push(blob(0.0026, r + PALM.t + GAP + THK + 0.0055 * (1 - u * u) * 0.9 + 0.0009, y, z, 0.6, 1, 1, 8));
    }
  } else if (kit === 'leather') {
    parts.strap.push(roundBox(0.013, 0.094, 0.024, 0.005).translate(r + PALM.t * 0.82, 0.001, PALM.mz + 0.004)); // 拳の当て革
    parts.strap.push(roundBox(0.006, 0.08, 0.032, 0.002).translate(r + PALM.t + 0.001, 0.002, 0.036)); // 甲のベルト
    parts.trim.push(blob(0.0033, r + PALM.t + 0.004, 0.002, 0.036, 0.7, 1, 1, 8));
  }
  G = {};
  for (const [role, list] of Object.entries(parts)) if (list.length) G[role] = list.length === 1 ? list[0] : merge(list);
  fistCache.set(key, G);
  return G;
}
