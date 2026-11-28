// 職業ごとの手持ち武器（一人称ビューモデル用。三人称の体にも models.js が同じ形で持たせる）。形は src/data/weapons_a〜e.js のデータで、
// ここはデータ（プリミティブの部品の並び）から THREE.Group を組み立てるだけ。
//
// 座標の約束（1 = 1m。ビューモデルの剣は刃 0.5m くらい）
//   hold 'up'  … 握りが原点、武器は +Y へ伸びる（剣・杖・槍など。手で立てて持つ）
//   hold 'aim' … 握りが原点、銃口・先端は -Z（前）へ向く（銃・弓・投げ物など）
//   hold 'fist'… 手（原点）にかぶせる籠手・爪など
// style（一人称の振り方）：'swing' 剣など（既定）／'thrust' 槍の突き／'fist2' 両手の拳（dual：左手にも同じ武器）
//   'axe' 振り下ろすときに刃を縦に向ける／'scythe' 段ごとに鎌の向きを切り替える（1段目は反転、3段目は縦）
// 色の指定：'m' 職業の武器色（look.swordColor）／'a' 職業の色（job.color）／'r' 防具色（look.armorColor）
//   'g' 握り革／'w' 木／'W' 濃い木／'d' 黒鉄／'s' 鋼／'au' 金／'wh' 白／'k' 黒／'red' 赤／'ito' 刀の柄巻き（黒い組紐と白い鮫皮）
//   数値はそのままの色。G(色) は光る部品（宝石・刃の魔力など）
//
// 質感（W2）：色の記号ごとに手続きテクスチャ（materials/gear_tex.js）と粗さ・金属感を選び、makeMat(色, extra) の extra に
//   surface（{ kind, space: 'object' }）を入れて渡す。刃（'bl'・'bt'）は平らな面（blade）・樋（fuller。画質 low は平らな面と同じ）・
//   磨いた刃の縁（edge）の材質で描く。片刃の刀は地肌（ji）と白い刃文（hamon。画質 low は刃の縁と同じ）。光る部品（G(色)）は質感なし。
//   一人称では viewmodel.js の材質（materials/gear_mat.js）が手元の照り返しを足すので、刃は空の一色に染まらず鋼に見える。
//   向きのある質感（木目・ヘアライン・巻きの帯）は部品の長い向きに通す（横向きの箱は形を回して作り、メッシュで回し戻す）。
//   輪・球は向きの無い質感（gwoodn・gpolish・gglove）に替える。
//   形は部品ごとに作ってキャッシュし（dispose しない）、回さない部品は材質ごとに1つにまとめて描く
import * as THREE from 'three';
import { WEAPONS_A } from './data/weapons_a.js';
import { WEAPONS_B } from './data/weapons_b.js';
import { WEAPONS_C } from './data/weapons_c.js';
import { WEAPONS_D } from './data/weapons_d.js';
import { WEAPONS_E } from './data/weapons_e.js';
import { LAST_VERTICAL, GUN_JOBS } from './data/skillvis.js';
import { isHigh } from './quality.js';
import { bladeGeometry, lathe, roundBox, faceted, merge } from './materials/gear_geo.js';
import { gearMetal, trackMetal } from './materials/gear_tex.js';

/** 職業 id → 武器の形（全114職。足りない職は剣士の剣） */
export const WEAPONS = { ...WEAPONS_A, ...WEAPONS_B, ...WEAPONS_C, ...WEAPONS_D, ...WEAPONS_E };

const NAMED = {
  g: 0x4e342e, w: 0x8d6e63, W: 0x6d4c41, d: 0x3d4246, s: 0xb0bec5, au: 0xd4af37, // 黒鉄は青みを抜いた暗い鉄（青灰だと紺の筒に見える）。金は落ち着いた真鍮寄り（山吹色は松明の照り返しで電球のように光る）
  wh: 0xeceff1, k: 0x212121, red: 0xc62828,
  ito: 0x1c1b22, // 刀の柄巻き（黒い組紐。すき間に白い鮫皮がのぞく）
};

/** 持ち方ごとの、手に対する武器の向き（ビューモデル用） */
export const HOLD_ROT = {
  up: [0.45, 0, 0.3], // 少し前と内側へ傾けて立てる（旧仕様の剣と同じ）
  aim: [0.04, 0.06, 0], // 前へ向けて構える
  fist: [0.15, 0, 0],
};
/** 持ち方ごとの、手に対する武器の位置（銃などは手前に引き寄せて大きく見せる） */
export const HOLD_POS = {
  up: [0, 0, 0],
  aim: [-0.08, 0.13, 0.24],
  fist: [-0.02, 0.14, 0.02],
};

/**
 * 色の記号 → 質感（kind：gear_tex.js の種類、metal・rough：金属感と粗さ、tint：くすみ・錆など2つ目の色）
 * 金属は環境マップ（W1）が入ると映り込みで明るくなるので、今の光で暗く見えても金属感を下げすぎない
 */
const LOOKS = {
  m: { kind: 'gsteel', metal: 0.82, rough: 0.3, tint: 0x8a96a0, tintAmt: 0.25 },
  s: { kind: 'gsteel', metal: 0.85, rough: 0.28, tint: 0x8a96a0, tintAmt: 0.25 },
  d: { kind: 'giron', metal: 0.7, rough: 0.46, tint: 0x5a3b26, tintAmt: 0.3 },
  // 金：磨きすぎ・明るすぎると、空を映した面や小さな玉の照り返しが光のにじみで電球のように光るので、少し粗く暗めの古い金にする
  au: { kind: 'ggold', metal: 0.9, rough: 0.5, darken: 0.85, tint: 0x6b5020, tintAmt: 0.3 },
  g: { kind: 'ggrip', metal: 0, rough: 0.72, tint: 0x8d6e63, tintAmt: 0.3 },
  w: { kind: 'gwood', metal: 0, rough: 0.62, tint: 0x4a2f1c, tintAmt: 0.45 },
  W: { kind: 'gwood', metal: 0, rough: 0.58, tint: 0x2e1c10, tintAmt: 0.45 },
  k: { kind: 'gplain', metal: 0.1, rough: 0.42 },
  ito: { kind: 'gtsuka', metal: 0, rough: 0.6, tint: 0xe9e4d6, tintAmt: 1 },
  wh: { kind: 'gplain', metal: 0, rough: 0.5 },
  red: { kind: 'gplain', metal: 0, rough: 0.42 },
};
const PLAIN = { kind: 'gplain', metal: 0, rough: 0.55 };
const METAL_CODES = new Set(['m', 's', 'd', 'au']);

// 曲がった部品（輪・球）用の、向きの無い質感（木目・ヘアライン・巻きの帯は投影の面が変わる所で折れてジグザグになる）
const ISO_KIND = { gwood: 'gwoodn', gsteel: 'gpolish', ggrip: 'gglove' };

/**
 * 色の記号と部品の種類（variant）→ 質感
 *   ''：色の記号どおり／'iso'：曲がった部品（向きの無い質感に替える）
 *   刃（'blade' 平らな面・'fuller' 樋・'edge' 刃の縁、刀は 'ji' 地肌・'hamon' 刃文）は色の記号に関係なく鋼の質感にする（白い聖剣・赤黒い呪いの剣も金属）。
 *   平らな面は少し暗く粗い研ぎ上げ、樋はくすんだ溝、刃の縁は明るく磨いた面にして、縁の線と樋がくっきり見えるようにする
 *   （平らな面が明るく磨いてあると、空の映り込みで刃全体が一色の板に見える）
 */
function lookFor(c, variant) {
  const base = (typeof c === 'string' && LOOKS[c]) || PLAIN;
  if (!variant) return base;
  if (variant === 'iso') return { ...base, kind: ISO_KIND[base.kind] || base.kind };
  const metal = Math.max(0.7, base.metal);
  const rough = base.kind === 'gsteel' ? base.rough : 0.34;
  if (variant === 'edge') return { kind: 'gsteel', metal: Math.min(1, metal + 0.12), rough: rough * 0.45, lighten: 0.3 };
  // 刀の地肌：平らな面より暗い青みの鋼
  if (variant === 'ji') return { kind: 'gsteel', metal, rough: rough * 1.3, darken: 0.42, tint: 0x46505a, tintAmt: 0.35 };
  // 刃文：刃の側の白く光る帯
  // （磨きの粒で光を散らすので、映り込みに頼らず明るく見えるよう金属感を下げる。地肌が暗いので白い帯が浮き出る）
  if (variant === 'hamon') return { kind: 'gsteel', metal: 0.2, rough: 0.42, lighten: 0.92, tint: 0xf6f8fa, tintAmt: 0.5 };
  if (variant === 'fuller') return { kind: 'gsteel', metal, rough: Math.min(0.75, rough * 1.9), darken: 0.58, tint: 0x4a4038, tintAmt: 0.35 }; // 樋：くすんだ溝（汚れがたまる）
  // 平らな面：鋼の反射率（明るさ 0.7 くらい）より暗くしすぎない（環境マップの映り込みで明るさが決まる）
  return { kind: 'gsteel', metal, rough: rough * 1.2, darken: 0.72, tint: 0x6f7a84, tintAmt: 0.25 };
}

/** 色の記号の画質 high での金属感 */
const L_METAL = (c, variant) => lookFor(c, variant).metal;

// ---------------- 形 ----------------
const geoCache = new Map();
const WHITE = new THREE.Color(0xffffff);

/** 部品の形（hi：画質 high なら丸みと分割を増やす）。刃は { core, edge, fuller } */
function makeGeo(kind, a, hi) {
  if (kind === 'b') return hi ? roundBox(a[0], a[1], a[2]) : new THREE.BoxGeometry(a[0], a[1], a[2]);
  if (kind === 'c') {
    const seg = a[3] || 8;
    const round = seg >= 8; // 8 以上は丸い物（なめらかに）、7 以下は角柱（角をくっきり）
    const g = new THREE.CylinderGeometry(a[0], a[1], a[2], round && hi ? Math.max(seg, 16) : seg, 1, false, a[4] || 0, a[5] || Math.PI * 2);
    return round ? g : faceted(g);
  }
  if (kind === 's') {
    // 画質 high は大きい球ほど細かく（小さな玉をたくさん並べる武器もあるので、小さい物は少しだけ）
    const w = hi ? (a[0] < 0.02 ? 10 : a[0] < 0.05 ? 14 : 18) : a[1] || 8;
    return new THREE.SphereGeometry(a[0], w, hi ? Math.round(w * 0.7) : a[2] || 6);
  }
  if (kind === 'k') {
    const seg = a[2] || 6;
    const g = new THREE.ConeGeometry(a[0], a[1], seg >= 8 && hi ? Math.max(seg, 16) : seg);
    return seg >= 8 ? g : faceted(g);
  }
  if (kind === 't') return new THREE.TorusGeometry(a[0], a[1], hi ? 8 : 6, (a[2] || 12) * (hi && a[0] >= 0.04 ? 2 : 1), a[3] || Math.PI * 2);
  if (kind === 'o') return new THREE.OctahedronGeometry(a[0], 0);
  // 刃：[len, w, th, taper, 樋の深さ, 切っ先の長さ, 片刃, 反り]／切っ先：[len, w, th, 片刃]
  if (kind === 'bl') return bladeGeometry(a[0], a[1], a[2], a[3] ?? 1, a[4] || 0, a[5] || 0, !!a[6], a[7] || 0);
  if (kind === 'bt') return bladeGeometry(0, a[1], a[2], 1, 0, a[0], !!a[3]);
  // 回転体：[まわりの分割, r0, y0, r1, y1, ...]。r が負の所で折れ線を切る（角になる）
  if (kind === 'L') {
    const polys = [[]];
    for (let i = 1; i < a.length; i += 2) {
      if (a[i] < 0) polys.push([]);
      else polys[polys.length - 1].push(a[i], a[i + 1]);
    }
    return lathe(polys.filter((p) => p.length >= 4), hi ? Math.max(a[0], 16) : a[0]);
  }
  return new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

/** 部品の形（拡大は形に焼き込む：部品のローカル座標で貼る質感の大きさが、どの部品でも 1 = 1m にそろう） */
function geo(kind, a, scl) {
  const hi = isHigh();
  const key = `${kind}${a.join(',')}|${scl ? scl.join(',') : ''}|${hi ? 'h' : 'l'}`;
  let g = geoCache.get(key);
  if (g) return g;
  g = makeGeo(kind, a, hi);
  if (scl) for (const x of g.core ? [g.core, g.edge, g.fuller, g.hamon] : [g]) x?.scale(scl[0], scl[1], scl[2]);
  geoCache.set(key, g);
  return g;
}

// 材質ごとにまとめた形（職業 × 画質）。向きのある質感（へアライン・木目・巻きの帯）の部品で、X・Z に大きく回した物は
// 質感の向きが変わるのでまとめない（金・黒鉄・塗りなど向きの無い質感は、回した物もまとめる）
const mergedCache = new Map();
const ANISO = new Set(['m', 's', 'g', 'w', 'W']);
// 向きのある質感の部品は、長い向きを形の +Y にそろえて貼る（横向きの箱の木目・ヘアライン・巻きの帯が、部品の長い向きに通る）。
// 形を TURN で回して作り、メッシュを UNTURN で回し戻す（見た目の位置は同じ。質感を貼る座標だけが変わる）
const TURN = { z: new THREE.Matrix4().makeRotationX(-Math.PI / 2), x: new THREE.Matrix4().makeRotationZ(Math.PI / 2) };
const UNTURN = { z: new THREE.Euler(Math.PI / 2, 0, 0), x: new THREE.Euler(0, 0, -Math.PI / 2) };
/** 部品の形の長い向き（'' ＝ Y がいちばん長い・どれも同じくらい） */
function longAxis(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  const sx = b.max.x - b.min.x;
  const sy = b.max.y - b.min.y;
  const sz = b.max.z - b.min.z;
  if (sy >= 0.8 * Math.max(sx, sz)) return '';
  return sz >= sx ? 'z' : 'x';
}
const turnCache = new Map();
function turned(g, ax) {
  const key = `${g.uuid}${ax}`;
  let t = turnCache.get(key);
  if (!t) {
    t = g.clone().applyMatrix4(TURN[ax]);
    turnCache.set(key, t);
  }
  return t;
}
const tmpObj = new THREE.Object3D();
const _q = new THREE.Quaternion();
function placedClone(g, pos, rot) {
  tmpObj.position.set(pos[0], pos[1], pos[2]);
  tmpObj.rotation.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
  tmpObj.scale.set(1, 1, 1);
  tmpObj.updateMatrix();
  return g.clone().applyMatrix4(tmpObj.matrix);
}

/** 部品の並び → [{ c, variant, geo, pos, rot, turn }]（まとめられる物は材質ごとに1つ。turn：形を回した向き） */
function layout(id, spec) {
  const key = `${id}|${isHigh() ? 'h' : 'l'}`;
  let out = mergedCache.get(key);
  if (out) return out;
  const groups = new Map(); // 材質のキー → { c, variant, list }
  out = [];
  const matKey = (c, v) => (typeof c === 'object' && c !== null ? `G${c.c}` : `${c}|${v}`);
  const put = (c, variant, g, pos, rot) => {
    const aniso = (!!variant && variant !== 'iso') || (!variant && typeof c === 'string' && ANISO.has(c));
    const turn = aniso && !variant ? longAxis(g) : ''; // 刃はもともと +Y が長い向き
    const free = !aniso || !rot || (Math.abs(rot[0]) < 0.3 && Math.abs(rot[2]) < 0.3);
    if (!free) { out.push({ c, variant, geo: turn ? turned(g, turn) : g, pos, rot, turn }); return; }
    const k = `${matKey(c, variant)}|${turn}`;
    if (!groups.has(k)) groups.set(k, { c, variant, turn, list: [] });
    const placed = placedClone(g, pos, rot);
    groups.get(k).list.push(turn ? placed.applyMatrix4(TURN[turn]) : placed);
  };
  for (const [kind, args, c, pos, rot, scl] of spec.parts) {
    const g = geo(kind, args, scl);
    if ((kind === 't' || kind === 's') && typeof c === 'string' && ANISO.has(c)) put(c, 'iso', g, pos, rot);
    else if (g.core) {
      put(c, g.hamon ? 'ji' : 'blade', g.core, pos, rot); // 刀（刃文のある片刃）の地肌は少し暗い鋼（刃文の白い帯が浮き出る）
      put(c, 'edge', g.edge, pos, rot);
      if (g.fuller) put(c, isHigh() ? 'fuller' : 'blade', g.fuller, pos, rot); // 画質 low は樋も平らな面と同じ材質（描く回数を増やさない）
      if (g.hamon) put(c, isHigh() ? 'hamon' : 'edge', g.hamon, pos, rot); // 刃文（low は刃の縁と同じ材質）
    } else put(c, '', g, pos, rot);
  }
  for (const gr of groups.values()) {
    const g = gr.list.length === 1 ? gr.list[0] : merge(gr.list);
    out.push({ c: gr.c, variant: gr.variant, geo: g, pos: [0, 0, 0], rot: null, turn: gr.turn });
  }
  mergedCache.set(key, out);
  return out;
}

/**
 * 武器を組み立てる
 * @param {string} id 職業 id
 * @param {{metal:number, accent:number, armor:number}} colors
 * @param {(color:number, extra:object)=>THREE.Material} makeMat 材質の作り方（ビューモデルは描画順の都合で専用）。
 *   extra には MeshStandardMaterial の引数と surface（質感の指定。SurfaceMaterial 用）が入る
 * @returns {{ group: THREE.Group, hold: string, flashMats: THREE.Material[], mats: THREE.Material[] }}
 *   flashMats … 攻撃のときに光らせる材質（金属・刃）
 */
export function buildWeapon(id, colors, makeMat) {
  const spec = WEAPONS[id] || WEAPONS.swordsman;
  const group = new THREE.Group();
  const mats = [];
  const flashMats = [];
  const matCache = new Map();
  const resolve = (c) => {
    if (c === 'm') return colors.metal;
    if (c === 'a') return colors.accent;
    if (c === 'r') return colors.armor;
    if (typeof c === 'string') return NAMED[c] ?? 0xff00ff;
    return c;
  };
  const getMat = (c, variant = '') => {
    const glow = typeof c === 'object' && c !== null;
    const col = resolve(glow ? c.c : c);
    const key = glow ? `G${col}` : `${col}|${typeof c === 'string' ? c : '#'}|${variant}`;
    let m = matCache.get(key);
    if (m) return m;
    let color = col;
    let extra;
    if (glow) extra = { emissive: col, emissiveIntensity: 0.7, roughness: 0.4, flatShading: false };
    else {
      const L = lookFor(c, variant);
      if (L.lighten) color = new THREE.Color(col).lerp(WHITE, L.lighten).getHex();
      if (L.darken) color = new THREE.Color(col).multiplyScalar(L.darken).getHex();
      const surface = { kind: L.kind, space: 'object' };
      if (L.tint != null) Object.assign(surface, { tint: L.tint, tintAmt: L.tintAmt });
      extra = { metalness: gearMetal(L.metal), roughness: L.rough, emissive: 0x000000, flatShading: false, surface };
    }
    m = makeMat(color, extra);
    m.userData.gear = glow ? 'glow' : `${typeof c === 'string' ? c : '#'}${variant ? `:${variant}` : ''}`; // 部品の目印（確認用）
    if (!glow) trackMetal(m, L_METAL(c, variant));
    matCache.set(key, m);
    mats.push(m);
    if (!glow && (METAL_CODES.has(c) || c === 'a' || (variant && variant !== 'iso'))) flashMats.push(m);
    return m;
  };
  for (const p of layout(id in WEAPONS ? id : 'swordsman', spec)) {
    const mesh = new THREE.Mesh(p.geo, getMat(p.c, p.variant));
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.rot) mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    if (p.turn) mesh.quaternion.multiply(_q.setFromEuler(UNTURN[p.turn])); // 回して作った形を回し戻す
    group.add(mesh);
  }
  if (spec.scale) group.scale.setScalar(spec.scale);
  return { group, hold: spec.hold || 'up', rot: spec.rot, pos: spec.pos, style: spec.style || 'swing', dual: !!spec.dual, lastV: !!spec.lastV || LAST_VERTICAL.includes(id), muzzle: spec.muzzle || (GUN_JOBS.includes(id) ? 'auto' : null), flashMats, mats };
}

/**
 * 手で握る所（一人称の籠手の指を巻きつける棒）を武器の部品から探す。戻り値は武器の座標で
 * { pos: 握りの中心, axis: 握りの向き（単位ベクトル）, r: 太さ（半径） }。見つからなければ null（握りこぶしだけにする）
 */
export function findGrip(id) {
  const spec = WEAPONS[id] || WEAPONS.swordsman;
  if ((spec.hold || 'up') === 'fist') return null;
  const box = new THREE.Box3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  let best = null;
  for (const [kind, args, c, pos, rot, scl] of spec.parts) {
    if (typeof c === 'object' && c !== null) continue; // 光る部品は握らない
    if (!['b', 'c', 'L'].includes(kind)) continue;
    const g = geo(kind, args, scl);
    if (g.core) continue;
    g.computeBoundingBox();
    box.copy(g.boundingBox);
    const r = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z);
    const half = (box.max.y - box.min.y) / 2;
    if (r > 0.045 || half < 0.03) continue; // 太すぎる・短すぎる物は握れない
    e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    q.setFromEuler(e);
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const center = new THREE.Vector3(pos[0], pos[1], pos[2]).add(new THREE.Vector3(0, (box.max.y + box.min.y) / 2, 0).applyQuaternion(q));
    // 原点（手の位置）にいちばん近い軸の上の点（部品の長さの中に収める）
    const t = THREE.MathUtils.clamp(-center.dot(axis), -half + 0.035, half - 0.035);
    const near = center.clone().addScaledVector(axis, t);
    const d = near.length();
    if (d > 0.06) continue;
    // 原点を通る物を優先し、その中では太い方（柄に巻いた革など、いちばん外側）を選ぶ
    const score = (d < 0.012 ? 0 : 1) * 10 + d - (d < 0.012 ? r : 0);
    if (!best || score < best.score) best = { score, pos: near, axis, r };
  }
  return best && { pos: best.pos, axis: best.axis, r: best.r };
}
