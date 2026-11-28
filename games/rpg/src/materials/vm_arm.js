// 一人称の腕（袖・腕当て・手首）の形と、腕と手の材質・置き方（W2・一人称の手と武器の担当）。viewmodel.js から使う
// 手（籠手・手袋）の形は vm_hand.js
//
// 腕の作り（職業の look.weapon で決める）：
//   'plate'   板金の腕当て2枚（真鍮の縁・革のベルトと留め金）と鐘形の籠手の口＋板金の籠手（手の甲・指ごとの板・親指の板）。剣・槌・槍・鎌・斧
//   'leather' 革の腕当て（ベルトと鋲）＋革の手袋。弓・短剣・銃・拳
//   'cloth'   布の袖（金の縁取り）＋革の手袋。杖・楽器・薬
// 置き方：
//   手（fist）は武器の持ち方（holder）の子。武器の握り（weaponmodel.js の findGrip）に指を巻きつけ、手の甲を外側へ向ける
//   腕（forearm）は肩（pivot）の子。手首から、ひじの目安（ELBOW）と手首をまっすぐ伸ばした向きの間へ伸ばす（持ち方が変わっても手首とつながる）
//   どちらも右手として作り、左手（mirror）は左右反転で置く。形はキャッシュして使い回す（dispose しない）、材質は腕ごと（dispose する）
import * as THREE from 'three';
import { roundBox, lathe, ring, blob, merge } from './gear_geo.js';
import { fistGeo, PALM, HS } from './vm_hand.js';
import { findGrip } from '../weaponmodel.js';
import { gearMetal, trackMetal } from './gear_tex.js';
import { isHigh } from '../quality.js';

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
  const trim = { color: kit === 'leather' ? 0xa7b0b8 : 0xb8913f, metalness: 0.9, roughness: 0.4, surface: kit === 'leather' ? { kind: 'gsteel', scale: 6 } : { kind: 'ggold', tint: 0x6b5020, tintAmt: 0.3 } };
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
    out[role].userData.gear = `arm:${role}`; // 部品の目印（確認用）
    if (out[role].color) out[role].userData.vmBase = out[role].color.getHex();
  }
  return out;
}

// 画質 low は分割を減らし、鋲・縁取りの小物を省く（作るときの画質。形は画質ごとにキャッシュする）
let LOD = true;
const S = (n) => (LOD ? n : Math.max(5, Math.round(n * 0.55)));

// ---------------- 形（腕）：手首が原点、+Y がひじの方、+X が内側（画面の中央）、+Z が上 ----------------
const SX = 0.92; // 腕の断面を少し横に細い楕円に
const foreCache = new Map();

/** 帯（ベルト・縁取り）：y0〜y1、内側の半径 r、厚み t（角は少し面取り） */
const band = (r, t, y0, y1) => lathe([[r, y0, r + t, y0 + t * 0.8, r + t, y1 - t * 0.8, r, y1]], S(18), SX, 1);
/** 腕の筒の表面のまわり（角度 a：+X から +Z へ）に置く小物の位置 */
const around = (r, a, y) => [Math.cos(a) * r * SX, y, Math.sin(a) * r];

function forearmGeo(kit) {
  LOD = isHigh();
  const key = `${kit}|${LOD}`;
  let G = foreCache.get(key);
  if (G) return G;
  const parts = { glove: [], plate: [], trim: [], strap: [], cloth: [] };
  // 手首の革の折り返し（籠手・手袋の口）
  // （手の中へ入る所は細くする：腕を手首まっすぐの向きへ寄せたので、太いままだと手の甲から突き出る）
  parts.glove.push(lathe([[0.022, -0.03, 0.03, -0.015, 0.0365, -0.003, 0.0415, 0.022, 0.0445, 0.04, 0.0448, 0.048]], S(18), SX, 1));
  parts.glove.push(band(0.0442, 0.0026, 0.034, 0.05));
  if (kit === 'plate') {
    // 腕当ての小札2枚（ひじ側の方が太く、手首側の板にかぶさる）
    parts.plate.push(lathe([[0.0505, 0.03, 0.0528, 0.09, 0.0552, 0.172]], S(20), SX, 1));
    parts.plate.push(lathe([[0.0572, 0.152, 0.0598, 0.23, 0.0628, 0.31]], S(20), SX, 1));
    // 籠手の口（手首からひじの方へ広がる鐘形。縁は外へ返す）
    parts.plate.push(lathe([[0.0445, -0.008, 0.0478, 0.008, 0.0528, 0.03, 0.0572, 0.058, 0.0596, 0.078], [0.0596, 0.078, 0.0604, 0.084, 0.058, 0.0875]], S(22), SX, 1));
    // 縁の真鍮の巻き（籠手の口・2枚目の下端・ひじ側）
    parts.trim.push(ring(0.0601, 0.0027, 0, Math.PI * 2, 0.084, S(8), S(28)).scale(SX, 1, 1));
    parts.trim.push(ring(0.0578, 0.0031, 0, Math.PI * 2, 0.153, S(8), S(28)).scale(SX, 1, 1));
    parts.trim.push(ring(0.0632, 0.003, 0, Math.PI * 2, 0.309, S(8), S(28)).scale(SX, 1, 1));
    // 上の稜線（板の真ん中の盛り上がり）
    for (const [y0, y1, r0, r1] of [[0.04, 0.165, 0.0532, 0.0552], [0.162, 0.3, 0.0602, 0.0628]]) {
      const g = roundBox(0.009, y1 - y0, 0.006, 0.0025);
      g.rotateX(-Math.atan2(r1 - r0, y1 - y0));
      g.translate(0, (y0 + y1) / 2, (r0 + r1) / 2 + 0.0012);
      parts.plate.push(g);
    }
    // 鋲（上と内側に並べる）
    for (const [r, y] of [[0.0562, 0.052], [0.0545, 0.13], [0.0625, 0.175], [0.0632, 0.29]]) {
      if (LOD) for (const a of [0.55, 1.25, 2.1]) parts.trim.push(blob(0.0032, ...around(r, a, y), 1, 1, 0.7, 8));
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
    // 袖（腕当ての後ろから、ひじの方へ）。肩（腕を振る中心）のあたりで、ひじのように丸く閉じる
    // （長いと、振ったときに袖の端がカメラの前へ回りこんで大きく写る）
    parts.cloth.push(lathe([[0.058, 0.29, 0.066, 0.32, 0.0705, 0.38, 0.068, 0.44, 0.066, 0.47, 0.058, 0.495, 0.04, 0.512, 0.0001, 0.52]], S(18), SX, 1));
  } else if (kit === 'leather') {
    // 革の腕当て（ひじ側の縁を折り返す）＋ベルト3本と鋲
    parts.plate.push(lathe([[0.0475, 0.02, 0.0505, 0.03, 0.0535, 0.15, 0.0568, 0.262]], S(20), SX, 1));
    parts.plate.push(lathe([[0.0568, 0.262, 0.0592, 0.268, 0.0592, 0.278, 0.0566, 0.282]], S(20), SX, 1));
    for (const [r, y0, y1] of [[0.0512, 0.055, 0.07], [0.0528, 0.125, 0.14], [0.0547, 0.195, 0.21]]) {
      parts.strap.push(band(r, 0.0024, y0, y1));
      if (LOD) for (const a of [0.7, 1.4]) parts.trim.push(blob(0.0028, ...around(r + 0.0024, a, (y0 + y1) / 2), 1, 1, 0.7, 8));
    }
    // 内側の縫い目（鋲を細かく並べる）
    if (LOD) for (let y = 0.04; y < 0.25; y += 0.022) parts.trim.push(blob(0.0016, ...around(0.051 + y * 0.022, 0.12, y), 1, 1, 0.6, 6));
    parts.cloth.push(lathe([[0.055, 0.27, 0.064, 0.3, 0.069, 0.36, 0.066, 0.42, 0.065, 0.46, 0.057, 0.49, 0.039, 0.507, 0.0001, 0.515]], S(18), SX, 1));
  } else {
    // 布の袖（手首で絞り、ひじへ向かって広がる。しわの段）と金の縁取り
    parts.cloth.push(lathe([[0.0475, 0.045, 0.058, 0.058, 0.066, 0.1, 0.0635, 0.15, 0.071, 0.21, 0.0685, 0.27, 0.0765, 0.36, 0.0755, 0.44, 0.072, 0.475, 0.061, 0.5, 0.041, 0.517, 0.0001, 0.525]], S(20), SX, 1));
    parts.trim.push(band(0.0478, 0.0032, 0.042, 0.06));
    parts.trim.push(ring(0.0585, 0.0026, 0, Math.PI * 2, 0.06, S(8), S(28)).scale(SX, 1, 1));
  }
  G = {};
  for (const [role, list] of Object.entries(parts)) {
    if (!list.length) continue;
    G[role] = list.length === 1 ? list[0] : merge(list);
    G[role].scale(0.9, 1, 0.9); // 断面を少し細く（手の大きさとの釣り合い）
  }
  foreCache.set(key, G);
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
  // 手首まっすぐの向きがひじの目安と大きく違う持ち方（槍を前へ構えたときなど）は寄せない（腕がカメラの方へ立ち上がるため）
  _h.set(0, 0, 1).applyQuaternion(d.fist.quaternion).applyQuaternion(_q);
  _y.subVectors(ELBOW, _w).normalize();
  const agree = Math.max(0, Math.min(1, (_h.dot(_y) - 0.55) / 0.3));
  _y.lerp(_h, WRIST_K * agree * agree * (3 - 2 * agree)).normalize();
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
