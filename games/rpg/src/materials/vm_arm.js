// 一人称の腕（袖・腕当て・手首・籠手の手）の形と材質（W2・一人称の手と武器の担当）。viewmodel.js から使う
//
// 腕の作り（職業の look.weapon で決める）：
//   'plate'   板金の腕当て2枚（真鍮の縁・革のベルトと留め金）＋板金の籠手（手の甲・指の小札）。剣・槌・槍・鎌・斧
//   'leather' 革の腕当て（ベルトと鋲）＋革の手袋。弓・短剣・銃・拳
//   'cloth'   布の袖（金の縁取り）＋革の手袋。杖・楽器・薬
// 置き方：
//   手（fist）は武器の持ち方（holder）の子。武器の握り（weaponmodel.js の findGrip）に指を巻きつけ、手の甲を外側へ向ける
//   腕（forearm）は肩（pivot）の子。手首から、ひじの目安（ELBOW）へ向けて伸ばす（持ち方が変わっても手首とつながる）
//   どちらも右手として作り、左手（mirror）は左右反転で置く。形はキャッシュして使い回す（dispose しない）、材質は腕ごと（dispose する）
import * as THREE from 'three';
import { roundBox, lathe, ring, blob, limb, merge, shell } from './gear_geo.js';
import { findGrip } from '../weaponmodel.js';
import { gearMetal, trackMetal } from './gear_tex.js';

/** 職業の見た目 → 腕の作り */
export function armKit(look) {
  const w = look?.weapon || 'sword';
  if (w === 'staff' || w === 'lute' || w === 'flask') return 'cloth';
  if (w === 'bow' || w === 'dagger' || w === 'gun' || w === 'fist') return 'leather';
  return 'plate';
}

// ---------------- 材質 ----------------
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

/** 役割ごとの色と質感（kit・職業の色で決める） */
function roleLooks(kit, look) {
  const armor = look?.armorColor ?? 0x5d7fa8;
  const sleeve = look?.cape ?? shade(armor, 0.55);
  const glove = { color: kit === 'cloth' ? 0x5c4330 : 0x3b2a1f, roughness: 0.62, surface: { kind: 'gglove', tint: 0x7a5a44, tintAmt: 0.3 } };
  const strap = { color: 0x4a3222, roughness: 0.6, surface: { kind: 'gglove', scale: 7, tint: 0x8a6a50, tintAmt: 0.3 } };
  const trim = { color: kit === 'leather' ? 0xa7b0b8 : 0xc9a04a, metalness: 0.9, roughness: 0.32, surface: kit === 'leather' ? { kind: 'gsteel', scale: 6 } : { kind: 'ggold', tint: 0x6b5020, tintAmt: 0.3 } };
  const cloth = { color: kit === 'cloth' ? armor : sleeve, roughness: 0.88, surface: { kind: 'gcloth' } };
  const plate = kit === 'plate'
    ? { color: armor, metalness: 0.62, roughness: 0.36, surface: { kind: 'gplate', tint: 0x3d3833, tintAmt: 0.2 } }
    : { color: armor, roughness: 0.66, surface: { kind: 'gglove', scale: 4, tint: shade(armor, 1.5), tintAmt: 0.25 } }; // 革の腕当て
  return { glove, strap, trim, cloth, plate };
}

function makeRoleMats(kit, look, makeMat) {
  const L = roleLooks(kit, look);
  const out = {};
  for (const [role, v] of Object.entries(L)) {
    const { color, surface, metalness = 0, ...rest } = v;
    out[role] = makeMat(color, { ...rest, metalness: gearMetal(metalness), emissive: 0x000000, flatShading: false, surface: { space: 'object', ...surface } });
    trackMetal(out[role], metalness);
    if (out[role].color) out[role].userData.vmBase = out[role].color.getHex();
  }
  return out;
}

// ---------------- 形（腕）：手首が原点、+Y がひじの方、+X が内側（画面の中央）、+Z が上 ----------------
const SX = 0.92; // 腕の断面を少し横に細い楕円に
const foreCache = new Map();

/** 帯（ベルト・縁取り）：y0〜y1、内側の半径 r、厚み t（角は少し面取り） */
const band = (r, t, y0, y1) => lathe([[r, y0, r + t, y0 + t * 0.8, r + t, y1 - t * 0.8, r, y1]], 18, SX, 1);
/** 腕の筒の表面のまわり（角度 a：+X から +Z へ）に置く小物の位置 */
const around = (r, a, y) => [Math.cos(a) * r * SX, y, Math.sin(a) * r];

function forearmGeo(kit) {
  let G = foreCache.get(kit);
  if (G) return G;
  const parts = { glove: [], plate: [], trim: [], strap: [], cloth: [] };
  // 手首の革の折り返し（籠手・手袋の口）
  // （手の中へ入る所は細くする：腕を手首まっすぐの向きへ寄せたので、太いままだと手の甲から突き出る）
  parts.glove.push(lathe([[0.022, -0.03, 0.03, -0.015, 0.0365, -0.003, 0.0415, 0.022, 0.0445, 0.04, 0.0448, 0.048]], 18, SX, 1));
  parts.glove.push(band(0.0442, 0.0026, 0.034, 0.05));
  if (kit === 'plate') {
    // 腕当ての小札2枚（ひじ側の方が太く、手首側の板にかぶさる）
    parts.plate.push(lathe([[0.0505, 0.03, 0.0528, 0.09, 0.0552, 0.172]], 20, SX, 1));
    parts.plate.push(lathe([[0.0572, 0.152, 0.0598, 0.23, 0.0628, 0.31]], 20, SX, 1));
    // 籠手の口（手首からひじの方へ広がる鐘形。縁は外へ返す）
    parts.plate.push(lathe([[0.0445, -0.008, 0.0478, 0.008, 0.0528, 0.03, 0.0572, 0.058, 0.0596, 0.078], [0.0596, 0.078, 0.0604, 0.084, 0.058, 0.0875]], 22, SX, 1));
    // 縁の真鍮の巻き（籠手の口・2枚目の下端・ひじ側）
    parts.trim.push(ring(0.0601, 0.0027, 0, Math.PI * 2, 0.084, 8, 28).scale(SX, 1, 1));
    parts.trim.push(ring(0.0578, 0.0031, 0, Math.PI * 2, 0.153, 8, 28).scale(SX, 1, 1));
    parts.trim.push(ring(0.0632, 0.003, 0, Math.PI * 2, 0.309, 8, 28).scale(SX, 1, 1));
    // 上の稜線（板の真ん中の盛り上がり）
    for (const [y0, y1, r0, r1] of [[0.04, 0.165, 0.0532, 0.0552], [0.162, 0.3, 0.0602, 0.0628]]) {
      const g = roundBox(0.009, y1 - y0, 0.006, 0.0025);
      g.rotateX(-Math.atan2(r1 - r0, y1 - y0));
      g.translate(0, (y0 + y1) / 2, (r0 + r1) / 2 + 0.0012);
      parts.plate.push(g);
    }
    // 鋲（上と内側に並べる）
    for (const [r, y] of [[0.0562, 0.052], [0.0545, 0.13], [0.0625, 0.175], [0.0632, 0.29]]) {
      for (const a of [0.55, 1.25, 2.1]) parts.trim.push(blob(0.0032, ...around(r, a, y), 1, 1, 0.7, 8));
    }
    // ベルト2本と留め金（上と内側の間＝画面から見える所）
    for (const [r, y0, y1] of [[0.0548, 0.088, 0.106], [0.0617, 0.228, 0.248]]) {
      parts.strap.push(band(r, 0.0022, y0, y1));
      const [bx, by, bz] = around(r + 0.0022, 0.8, (y0 + y1) / 2);
      const buckle = roundBox(0.015, (y1 - y0) + 0.006, 0.004, 0.0012);
      buckle.rotateY(Math.PI / 2 - 0.8);
      buckle.translate(bx, by, bz);
      parts.trim.push(buckle);
      const tail = roundBox(0.022, (y1 - y0) * 0.75, 0.0025, 0.001); // 留め金から垂れたベルトの先
      tail.rotateY(Math.PI / 2 - 0.55);
      tail.translate(...around(r + 0.003, 0.55, (y0 + y1) / 2));
      parts.strap.push(tail);
    }
    // 袖（腕当ての後ろから、ひじの方へ）
    parts.cloth.push(lathe([[0.058, 0.29, 0.066, 0.32, 0.0705, 0.38, 0.068, 0.44, 0.073, 0.5, 0.071, 0.56, 0.075, 0.64]], 18, SX, 1));
  } else if (kit === 'leather') {
    // 革の腕当て（ひじ側の縁を折り返す）＋ベルト3本と鋲
    parts.plate.push(lathe([[0.0475, 0.02, 0.0505, 0.03, 0.0535, 0.15, 0.0568, 0.262]], 20, SX, 1));
    parts.plate.push(lathe([[0.0568, 0.262, 0.0592, 0.268, 0.0592, 0.278, 0.0566, 0.282]], 20, SX, 1));
    for (const [r, y0, y1] of [[0.0512, 0.055, 0.07], [0.0528, 0.125, 0.14], [0.0547, 0.195, 0.21]]) {
      parts.strap.push(band(r, 0.0024, y0, y1));
      for (const a of [0.7, 1.4]) parts.trim.push(blob(0.0028, ...around(r + 0.0024, a, (y0 + y1) / 2), 1, 1, 0.7, 8));
    }
    // 内側の縫い目（鋲を細かく並べる）
    for (let y = 0.04; y < 0.25; y += 0.022) parts.trim.push(blob(0.0016, ...around(0.051 + y * 0.022, 0.12, y), 1, 1, 0.6, 6));
    parts.cloth.push(lathe([[0.055, 0.27, 0.064, 0.3, 0.069, 0.36, 0.066, 0.42, 0.072, 0.5, 0.07, 0.56, 0.074, 0.64]], 18, SX, 1));
  } else {
    // 布の袖（手首で絞り、ひじへ向かって広がる。しわの段）と金の縁取り
    parts.cloth.push(lathe([[0.0475, 0.045, 0.058, 0.058, 0.066, 0.1, 0.0635, 0.15, 0.071, 0.21, 0.0685, 0.27, 0.0765, 0.36, 0.074, 0.45, 0.082, 0.64]], 20, SX, 1));
    parts.trim.push(band(0.0478, 0.0032, 0.042, 0.06));
    parts.trim.push(ring(0.0585, 0.0026, 0, Math.PI * 2, 0.06, 8, 28).scale(SX, 1, 1));
  }
  G = {};
  for (const [role, list] of Object.entries(parts)) {
    if (!list.length) continue;
    G[role] = list.length === 1 ? list[0] : merge(list);
    G[role].scale(0.9, 1, 0.9); // 断面を少し細く（手の大きさとの釣り合い）
  }
  foreCache.set(kit, G);
  return G;
}

// ---------------- 形（手）：握りの軸が +Y、手の甲が +X、手首が +Z。r は握りの太さ（半径） ----------------
// 指は付け根の関節（手のひらの前の角）から、握りのまわりを前 → 内側 → 後ろへ3つの節で巻く（角度は +X から -Z へ向かって測る）
// 節の長さを保ったまま巻くので、太い握り（銃）では浅く、細い柄（槍）では深く巻く
const FINGERS = [[0.0345, 0.0108, 1.0], [0.0118, 0.0114, 1.06], [-0.0112, 0.0107, 0.98], [-0.0335, 0.0094, 0.84]]; // [高さ, 太さ, 長さの倍率]：人差し指〜小指
const K_AVG = 0.99; // 籠手の小札を合わせる指の長さ（4本の平均より少し長め）
const HS = 1.14; // 手（籠手・手袋）の大きさの倍率（握りの太さはそのまま）
const PALM = { t: 0.034, h: 0.098, l: 0.088, mz: -0.014 }; // 手のひらの厚み・幅（Y）・長さ（Z）、指の付け根の z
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
  const S = [s0, (s0 + s1) / 2, s1];
  const row = (f, y, crown) => {
    const { J, rad } = f;
    const a = J[i];
    const b = J[i + 1];
    const pr = [];
    const nr = [];
    for (const s of S) {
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
    list.push(limb(pts[i], pts[i + 1], rad, rad, 8, null, true));
    list.push(blob(rad, ...pts[i + 1], 1, 1, 1, 8));
  }
  list.push(blob(rad, ...pts[0], 1, 1, 1, 8));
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

function fistGeo(kit, r) {
  const key = `${kit}|${r.toFixed(3)}`;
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
  parts.glove.push(blob(0.021, r + 0.005, 0.02, 0.042, 0.95, 1.3, 1.1, 12));
  // 指：節（筒）と関節（球）。外側（握りから離れる向き）を筒の継ぎ目の無い側にする
  for (const [y, t, k] of FINGERS) {
    const J = fingerJoints(r, y, t, k);
    const rad = [t * 1.06, t, t * 0.94, t * 0.86];
    for (let i = 0; i < 3; i++) {
      const a = J[i];
      const b = J[i + 1];
      const out = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2];
      parts.glove.push(limb(a, b, rad[i], rad[i + 1], 10, out));
      parts.glove.push(blob(rad[i + 1] * (i === 2 ? 1 : 1.04), ...b, 1, 1, 1, 10));
      // 革の手袋：付け根の節に当て革（板金の籠手は指4本をまとめた小札で覆う＝下の fingerLame）
      if (kit === 'leather' && i === 0) {
        const m0 = a.map((v, j) => v + (b[j] - v) * 0.2);
        const m1 = a.map((v, j) => v + (b[j] - v) * 0.75);
        parts.strap.push(limb(m0, m1, rad[i] + 0.0014, rad[i + 1] + 0.0014, 8, out, false));
      }
    }
    parts.glove.push(blob(t * 1.12, ...J[0], 1, 1, 1, 10)); // 付け根の関節のふくらみ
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
    parts.glove.push(limb(a, b, tr[i], tr[i + 1], 10, out));
    parts.glove.push(blob(tr[i + 1] * 1.03, ...b, 1, 1, 1, 10));
    if (metal) {
      // 親指の板3枚：爪の側（握りから外・少し上）を、付け根から先まで瓦のように重ねて覆う
      const rx = (a[0] + b[0]) / 2;
      const rz = (a[2] + b[2]) / 2;
      const rl = Math.hypot(rx, rz) || 1;
      const [s0, s1, lift] = [[0.38, 1.06, 0.0014], [-0.06, 1.04, 0.0007], [-0.06, 1.1, 0]][i];
      const rim = [];
      parts.plate.push(segLame(a, b, tr[i], tr[i + 1], [rx / rl, 0.8, rz / rl], s0, s1, 1.45, lift, rim));
      if (i < 2) tube(rim, 0.0017, parts.trim); // 板の先の縁の真鍮（逆光でも縁が光って板の重なりが読める）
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
      parts.trim.push(limb(ends[i], ends[i + 1], 0.0034, 0.0034, 8, [1, 0, 0], false));
      if (i > 0) parts.trim.push(blob(0.0034, ...ends[i], 1, 1, 1, 8));
    }
    for (const e of [ends[0], ends[ends.length - 1]]) parts.trim.push(blob(0.0034, ...e, 1, 1, 1, 8));
    for (const [y, z] of [[0.031, 0.03], [-0.029, 0.03], [0.026, 0.064], [-0.024, 0.064]]) {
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

// ---------------- 腕に着せる・置き直す ----------------
const FALLBACK = { pos: new THREE.Vector3(0, 0, 0), axis: new THREE.Vector3(0, 1, 0), r: 0.016 };

/**
 * 腕 A（viewmodel.js の makeArm の戻り値）に腕と手を着せる（職業・武器が変わるたび）
 * kit：armKit()、look：職業の見た目、makeMat：材質の作り方、order：描く順番、weapon：buildWeapon の戻り値、jobId：職業
 */
export function dressArm(A, { kit, look, makeMat, order, weapon, jobId }) {
  undressArm(A);
  const mats = makeRoleMats(kit, look, makeMat);
  const found = weapon.hold === 'fist' || !jobId ? null : findGrip(jobId); // jobId が無い＝素手（握りこぶし）
  const s = weapon.group.scale.y || 1;
  const grip = found ? { pos: found.pos.clone().multiplyScalar(s), axis: found.axis.clone(), r: found.r * s } : FALLBACK;
  const build = (geos) => {
    const g = new THREE.Group();
    for (const [role, geo] of Object.entries(geos)) {
      const m = new THREE.Mesh(geo, mats[role]);
      m.renderOrder = order;
      m.frustumCulled = false;
      g.add(m);
    }
    if (A.mirror) g.scale.x = -1;
    return g;
  };
  const forearm = build(forearmGeo(kit));
  // 籠手は手より一回り大きい（HS 倍）。握りの太さは変えずに指を巻きつけるため、細い握りで作ってから全体を HS 倍する
  const gr = Math.max(0.012, Math.min(0.04, grip.r));
  const fist = build(fistGeo(kit, gr / HS));
  fist.scale.set(A.mirror ? -HS : HS, HS, HS);
  fist.userData.gr = gr;
  fist.visible = weapon.hold !== 'fist';
  A.pivot.add(forearm);
  A.holder.add(fist);
  A.dress = { forearm, fist, fistOn: fist.visible, mats: Object.values(mats), grip, lastQ: new THREE.Quaternion(NaN, 0, 0, 0), lastP: new THREE.Vector3(NaN, 0, 0) };
  fitArm(A);
}

/** 着せた腕と手を外す（材質は捨てる） */
export function undressArm(A) {
  const d = A.dress;
  if (!d) return;
  A.pivot.remove(d.forearm);
  A.holder.remove(d.fist);
  d.mats.forEach((m) => m.dispose());
  A.dress = null;
}

/** 竜化中：腕と手の色を赤いうろこの色へ（off で元へ） */
export function dragonArm(A, on) {
  const d = A.dress;
  if (!d) return;
  for (const m of d.mats) if (m.color && m.userData.vmBase != null) m.color.setHex(on ? shade(0x8e1b1b, 0.8 + 0.4 * (m.metalness || 0)) : m.userData.vmBase);
  d.fist.visible = !on && d.fistOn;
}

const OUT = new THREE.Vector3(1, 0.75, 0).normalize(); // 手の甲が向く方（手の座標。右手は外側の上＝籠手の甲が少し見える）
const IN = new THREE.Vector3(-1, 0, 0); // 腕の「内側」（画面の中央の方）
const ELBOW = new THREE.Vector3(0.03, -0.07, 0.3); // ひじの目安（肩の座標）
const WRIST = new THREE.Vector3(PALM.t / 2, 0.002, PALM.mz + PALM.l - 0.004); // 手首（手の座標。x には握りの太さを足す）
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _w = new THREE.Vector3();
const _h = new THREE.Vector3();
const _m = new THREE.Matrix4();
const WRIST_K = 0.55; // 腕の向きを手首まっすぐの向きへ寄せる割合

/** 持ち方（holder）の向き・位置に合わせて、手を握りへ、腕を手首へ置き直す（変わったときだけ計算する） */
export function fitArm(A) {
  const d = A.dress;
  if (!d) return;
  const h = A.holder;
  if (d.lastQ.equals(h.quaternion) && d.lastP.equals(h.position)) return;
  d.lastQ.copy(h.quaternion);
  d.lastP.copy(h.position);
  // 右手として計算する（左手は最後に左右反転）
  _q.copy(h.quaternion);
  _p.copy(h.position);
  if (A.mirror) {
    _q.y = -_q.y;
    _q.z = -_q.z;
    _p.x = -_p.x;
  }
  const g = d.grip;
  // 手：握りの軸を +Y、手の甲（外側の少し上）を +X に
  _y.copy(g.axis);
  _x.copy(OUT).applyQuaternion(_qi.copy(_q).invert());
  _x.addScaledVector(_y, -_x.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  d.fist.quaternion.setFromRotationMatrix(_m);
  d.fist.position.copy(g.pos);
  // 手首の位置（肩の座標）
  _w.set(d.fist.userData.gr + WRIST.x * HS, WRIST.y * HS, WRIST.z * HS).applyQuaternion(d.fist.quaternion).add(g.pos).applyQuaternion(_q).add(_p).add(A.hand.position);
  // 腕：手首から、ひじへ +Y、内側へ +X、上へ +Z。ひじの目安と「手首をまっすぐ伸ばした向き」を混ぜる
  // （ひじの目安だけだと腕がカメラの方へまっすぐ伸び、手の甲を隠す。まっすぐの向きへ寄せると腕が右下へ斜めに抜ける）
  _h.set(0, 0, 1).applyQuaternion(d.fist.quaternion).applyQuaternion(_q);
  _y.subVectors(ELBOW, _w).normalize().lerp(_h, WRIST_K).normalize();
  _x.copy(IN).addScaledVector(_y, -IN.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  d.forearm.quaternion.setFromRotationMatrix(_m);
  d.forearm.position.copy(_w);
  if (A.mirror) {
    for (const o of [d.fist, d.forearm]) {
      o.position.x = -o.position.x;
      o.quaternion.y = -o.quaternion.y;
      o.quaternion.z = -o.quaternion.z;
    }
  }
}
