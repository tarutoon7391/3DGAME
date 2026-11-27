// ローポリのキャラクターモデル（プリミティブの組み合わせ）。正面は +Z
// geometry と共通 material はキャッシュして全体で使い回す（dispose しない）。
// 個体ごとに色を変える material（被弾フラッシュ・予備動作の発光用）は ownMat で作り、消すときに dispose する。
// 材質は SurfaceMaterial（materials/surface.js）：部品のローカル座標で布・革・金属・肌・髪などの手続きテクスチャを貼る。
// 質感の種類は materials/char_tex.js。指定が無いときは色・金属感・発光から自然なものを選ぶ（autoSurface）
import * as THREE from 'three';
import { buildWeapon, WEAPONS } from './weaponmodel.js';
import { COSTUMES } from './costumes.js';
import { EXT_MONSTERS, makeExtMonster } from './models_ext.js';
import { isHigh } from './quality.js';
import { SurfaceMaterial, hasSurface } from './materials/surface.js';
import { chamferBoxGeometry, pleatGeometry } from './materials/char_shapes.js';
import { makeCape, dressShield } from './costume_kit.js';
import { ENEMY_LOOK, slime, boar, golem, goblin, skeleton, mage } from './materials/enemy_looks.js';
import './materials/char_tex.js';

const WEAPON_SCALE = 1.45; // 一人称の武器の大きさ → 体に持たせる大きさ

const geos = new Map();
const mats = new Map();

export function geo(key, make) {
  let g = geos.get(key);
  if (!g) {
    g = make();
    geos.set(key, g);
  }
  return g;
}

/** 質感の種類ごとの粗さの既定（材質の roughness。extra に roughness があればそちらが勝つ） */
const KIND_ROUGH = { cloth: 0.9, drape: 0.92, leather: 0.62, metal: 0.36, chain: 0.5, skin: 0.6, wood: 0.72, hair: 0.55, fur: 0.85, hide: 0.7, stone: 0.92, bone: 0.62, gel: 0.2 };
/** 金属の既定の金属感（環境マップが入ると映り込みで明るくなる。今は暗く見えても下げすぎない） */
const METALNESS = 0.7;
const _c = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

/**
 * 指定が無いときの質感：光る部品・透ける部品・ほぼ黒い小物は質感なし、金属感があれば金属、
 * 肌色なら肌、暗い茶色なら革（wood なら木）、それ以外は布
 */
export function autoSurface(color, extra = null, wood = false) {
  if (extra) {
    if (extra.transparent || (extra.opacity ?? 1) < 1) return null;
    const em = extra.emissive;
    if (em != null && em !== 0 && em !== '#000000' && (extra.emissiveIntensity ?? 1) >= 0.3) return null;
    if ((extra.metalness ?? 0) >= 0.3) return { kind: 'metal' };
  }
  try { _c.set(color); } catch { return { kind: 'cloth' }; }
  _c.getHSL(_hsl, THREE.SRGBColorSpace);
  const { h, s, l } = _hsl;
  if (l < 0.07) return null;
  if (h > 0.02 && h < 0.11 && s > 0.25 && s < 0.92 && l > 0.45 && l < 0.86) return { kind: 'skin' };
  if (h < 0.13 && s > 0.12 && s < 0.75 && l < 0.42) return { kind: wood ? 'wood' : 'leather' };
  return { kind: 'cloth' };
}

/** 質感つきの材質の引数（surface が undefined なら自動、null・false なら質感なし） */
function surfParams(color, extra, base, wood = false) {
  const { surface, ...rest } = extra || {};
  const s = surface === undefined ? autoSurface(color, rest, wood) : surface || null;
  const k = s && hasSurface(s.kind) ? s.kind : null;
  const p = { color, flatShading: true, ...base, roughness: k ? KIND_ROUGH[k] ?? base.roughness : base.roughness, ...rest, surface: k ? s : null };
  if (k === 'metal' && rest.metalness === undefined) p.metalness = METALNESS;
  return p;
}

/**
 * 共有の材質（色＋extra ごとに1つ。dispose しない）。extra は MeshStandardMaterial の引数に surface を足したもの
 *   surface：{ kind: 'cloth' | 'drape' | 'leather' | 'metal' | 'chain' | 'skin' | 'wood' | 'hair' | 'fur' | 'hide' | 'stone' | 'bone' | 'gel', ... }
 *   （省くと autoSurface で決める。null で質感なし）
 * 頂点の色（vertexColors）を使う：部品の下ほど少し暗い陰（shadeByHeight）。形は part() で付けるか、geo() で作った物を使うこと
 * （color の無い形に new THREE.Mesh で直接使うと黒くなる）
 */
export function mat(color, extra = null) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  let m = mats.get(key);
  if (!m) {
    m = new SurfaceMaterial(surfParams(color, extra, { roughness: 0.8, vertexColors: true }));
    mats.set(key, m);
  }
  return m;
}

/** 個体ごとの材質（色・emissive をあとで書く。使い終わったら dispose）。extra の surface を省くと獣の皮（hide）。頂点の色を使う（mat と同じ） */
export function ownMat(color, extra = null) {
  const e = extra && extra.surface !== undefined ? extra : { ...(extra || {}), surface: { kind: 'hide' } };
  return new SurfaceMaterial(surfParams(color, e, { roughness: 0.75, vertexColors: true }));
}

/** 部品の下端の明るさ（頂点の色。上端は 1）。重なった部品の下・すそ・あご・手首などの陰のかわり */
const AO_LO = 0.74;

/**
 * 形の頂点に「下ほど暗い」色を入れる（形ごとに1回。共有の形なので、どの部品にも同じ陰が付く）。lo：下端の明るさ
 * 下の方ほど早く明るくなる（√）ので、暗いのは接する所の近くだけ
 */
export function shadeByHeight(g, lo = AO_LO) {
  const p = g.attributes.position;
  g.computeBoundingBox();
  const y0 = g.boundingBox.min.y;
  const span = Math.max(1e-4, g.boundingBox.max.y - y0);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = lo + (1 - lo) * Math.sqrt(Math.max(0, (p.getY(i) - y0) / span));
    col[i * 3] = c;
    col[i * 3 + 1] = c;
    col[i * 3 + 2] = c;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export const box = (w, h, d) => geo(`box${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
/**
 * 面取りした箱（画質 high のときだけ。low は今までの箱）。r：面取りの幅（省略で短い辺の 2 割、最大 4cm）
 * top・bot：[幅の倍率, 奥行きの倍率]（上端・下端の大きさ。high のときだけ。すそ広がり・逆三角の胴など）
 */
export function rbox(w, h, d, r = null, top = null, bot = null) {
  const m = Math.min(w, h, d);
  if (!isHigh() || m < 0.045) return box(w, h, d);
  const rr = r ?? Math.min(0.04, m * 0.2);
  return geo(`rbox${w}_${h}_${d}_${rr}_${top}_${bot}`, () => chamferBoxGeometry(w, h, d, rr, top, bot));
}
/** ひだのある筒（ローブ・スカート。high のとき。low は普通の円柱） */
export function pleat(rt, rb, h, n = 16, dt = 0.02, db = 0.08) {
  if (!isHigh()) return cyl(rt, rb, h, 8);
  return geo(`pleat${rt}_${rb}_${h}_${n}_${dt}_${db}`, () => pleatGeometry(rt, rb, h, n, dt, db));
}
export const sphere = (r, w = 8, h = 6) => geo(`sph${r}_${w}_${h}`, () => new THREE.SphereGeometry(r, w, h));
export const cyl = (rt, rb, h, s = 8) => geo(`cyl${rt}_${rb}_${h}_${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
export const cone = (r, h, s = 6) => geo(`cone${r}_${h}_${s}`, () => new THREE.ConeGeometry(r, h, s));

export function part(g, m, x = 0, y = 0, z = 0, parent = null) {
  if (m && m.vertexColors && !g.attributes.color) shadeByHeight(g); // 頂点の色を使う材質には陰の色を用意する
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  if (parent) parent.add(o);
  return o;
}

function pivot(parent, x, y, z) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.order = 'YXZ';
  parent.add(p);
  return p;
}

/** 目の材質：暗い色はそのまま、明るい色（敵・ボスの目）は少し光らせる */
function eyeMat(eye) {
  _c.set(eye);
  _c.getHSL(_hsl, THREE.SRGBColorSpace);
  return _hsl.l < 0.2 ? mat(eye, { surface: null, roughness: 0.3 }) : mat(eye, { emissive: eye, emissiveIntensity: 0.6 });
}

/**
 * 人型。clothMat / skinMat を渡すと個体専用の色にできる
 * 画質 high は面取りした体（肩幅が広く腰がしまった胴・丸めた頭）に鼻・耳・親指の小物を足す（部品の名前と構造は同じ）
 * face：false で鼻・耳・親指を付けない（骸骨・ゴーレムなど）、pantsMat：脚の材質（省くと pants の色の布）
 */
export function humanoid({ skin = 0xf1c27d, cloth = 0x3366aa, pants = 0x2d2d3a, clothMat = null, skinMat = null, robe = false, eye = 0x111111, face = true, pantsMat = null } = {}) {
  const hi = isHigh() && face;
  const group = new THREE.Group();
  const root = pivot(group, 0, 0, 0);
  const cm = clothMat || mat(cloth, { surface: { kind: 'cloth' } });
  const sm = skinMat || mat(skin, { surface: { kind: 'skin' } });
  const torso = part(rbox(0.7, 0.75, 0.42, 0.05, [1, 1], [0.9, 0.94]), cm, 0, 1.2, 0, root);
  // 頭（high：丸めて、あごを少し細く）。顔が暗くならないように、下ほど暗い陰は弱く
  const headGeo = isHigh() ? geo('head_hi', () => shadeByHeight(chamferBoxGeometry(0.5, 0.5, 0.5, 0.09, [1, 1], [0.93, 0.95]), 0.9)) : geo('head_lo', () => shadeByHeight(new THREE.BoxGeometry(0.5, 0.5, 0.5), 0.9));
  const head = part(headGeo, sm, 0, 1.85, 0, root);
  const em = eyeMat(eye);
  part(box(0.08, 0.1, 0.02), em, -0.12, 1.88, 0.26, root);
  part(box(0.08, 0.1, 0.02), em, 0.12, 1.88, 0.26, root);
  if (hi) {
    // 顔の作り：鼻と耳（耳は後ろ・横からも見える）
    part(rbox(0.07, 0.1, 0.06, 0.015), sm, 0, 1.8, 0.27, root);
    part(rbox(0.05, 0.12, 0.08, 0.015), sm, -0.265, 1.84, -0.01, root);
    part(rbox(0.05, 0.12, 0.08, 0.015), sm, 0.265, 1.84, -0.01, root);
  }
  const armL = pivot(root, -0.47, 1.52, 0);
  const armR = pivot(root, 0.47, 1.52, 0);
  for (const a of [armL, armR]) {
    part(rbox(0.2, 0.62, 0.22, 0.045, [1.05, 1.05], [0.9, 0.92]), cm, 0, -0.3, 0, a);
    part(rbox(0.17, 0.15, 0.19, 0.04), sm, 0, -0.68, 0, a);
    if (hi) part(rbox(0.06, 0.1, 0.06, 0.015), sm, 0, -0.66, 0.1, a); // 親指
  }
  let legL = null;
  let legR = null;
  if (robe) {
    part(isHigh() ? pleat(0.33, 0.56, 0.95, 16, 0.02, 0.1) : cone(0.55, 0.95, 6), cm, 0, 0.47, 0, root);
  } else {
    const pm = pantsMat || mat(pants, { surface: { kind: 'cloth' } });
    legL = pivot(root, -0.17, 0.82, 0);
    legR = pivot(root, 0.17, 0.82, 0);
    part(rbox(0.24, 0.82, 0.28, 0.045, [1.04, 1.04], [0.92, 0.95]), pm, 0, -0.41, 0, legL);
    part(rbox(0.24, 0.82, 0.28, 0.045, [1.04, 1.04], [0.92, 0.95]), pm, 0, -0.41, 0, legR);
  }
  return { group, root, torso, head, armL, armR, legL, legR };
}

/** 歩きアニメ（amount 0〜1）。右腕は攻撃側で上書きされる前提 */
export function animateWalk(m, phase, amount, withRightArm = true) {
  const s = Math.sin(phase) * 0.7 * amount;
  if (m.legL) {
    m.legL.rotation.x = s;
    m.legR.rotation.x = -s;
  }
  if (m.armL) m.armL.rotation.x = -s * 0.8;
  if (withRightArm && m.armR) m.armR.rotation.x = s * 0.8;
  m.root.position.y = Math.abs(Math.cos(phase)) * 0.06 * amount;
}

// ---------------- 主人公 ----------------
/**
 * look: { swordColor, swordLen, armorColor, cape, weapon: sword|mace|staff|bow|dagger|lute, hat, mask, bigShield }
 * 職業（data/jobs.js）ごとに色と武器が変わる。swordMat・armorMat は個体ごと（dispose はしない：プレイヤーは数人だけ）
 */
export function makeHero(look) {
  const swordMat = new SurfaceMaterial({ color: look.swordColor, metalness: METALNESS, roughness: 0.3, flatShading: true, vertexColors: true, emissive: 0x000000, surface: { kind: 'metal' } });
  // 衣装スキン（costumes.js）がある職業は、服の色・髪・マントを衣装側に任せる
  const costume = COSTUMES[look.jobId] || null;
  // 服（体と腕）の材質。衣装の bodyLook で質感を変えられる（鎖かたびらの騎士など）
  // 省くと色から（上半身が裸の職業は肌、茶色は革、それ以外は布）
  const bodyColor = costume?.body ?? look.armorColor;
  const { kind: bodyKind = autoSurface(bodyColor)?.kind ?? 'cloth', ...bodyRest } = costume?.bodyLook || {};
  const armorMat = new SurfaceMaterial({ color: bodyColor, roughness: KIND_ROUGH[bodyKind] ?? 0.8, flatShading: true, vertexColors: true, emissive: 0x000000, ...bodyRest, surface: { kind: bodyKind } });
  armorMat.userData.own = true;
  const h = humanoid({ clothMat: armorMat, pants: costume?.pants ?? 0x3e2f23, skin: costume?.skin });
  const hair = mat(0x5a3a1a, { surface: { kind: 'hair' } });
  const cape = costume ? costume.cape : look.cape ?? 0xb71c1c;
  const weapon = look.weapon || 'sword';
  const extra = costume ? costume.build(h) : { ticks: [], onShot: null }; // 髪・鎧・小物は衣装側
  const ticks = extra.ticks;
  if (!costume) {
    part(box(0.56, 0.16, 0.56), hair, 0, 2.13, -0.02, h.root);
    part(box(0.56, 0.32, 0.12), hair, 0, 1.96, -0.24, h.root);
    if (look.hat) {
      // とんがり帽子（魔法使い・僧侶など）
      part(box(0.7, 0.06, 0.7), mat(look.hat), 0, 2.2, 0, h.root);
      part(cone(0.3, 0.6, 6), mat(look.hat), 0, 2.52, 0, h.root);
    } else {
      part(box(0.5, 0.06, 0.3), mat(cape), 0, 2.02, 0.05, h.root); // はちまき
    }
  }
  if (look.mask && !costume) part(box(0.52, 0.18, 0.06), mat(0x212121), 0, 1.78, 0.25, h.root); // 忍者の覆面
  // マント（high：背中に沿って丸まり、すそへ向かってひだが深くなる厚みのある布＋肩の留め布）
  if (cape != null) {
    if (isHigh()) makeCape(h.root, cape, costume?.capeLook);
    else part(box(0.66, 0.9, 0.06), mat(cape), 0, 1.1, -0.26, h.root);
  }
  // 腕の左右：前を向いた体の右手は -X 側。武器を持つ armR を体の右側へ置く
  h.armR.position.x = -0.47;
  h.armL.position.x = 0.47;
  // 武器（右腕の延長方向に伸びる）
  const sword = new THREE.Group();
  sword.userData.weapon = true; // 色を寄せる（変化師）ときに武器は除く
  sword.position.set(0, -0.72, 0);
  h.armR.add(sword);
  let blade;
  if (look.jobId && WEAPONS[look.jobId]) {
    // 一人称と同じ武器の形（weaponmodel.js）を、手の先から腕の向きへ伸ばす
    const colors = { metal: look.swordColor, accent: look.accent ?? 0xffd54f, armor: look.armorColor };
    // 武器の材質：extra（金属感・発光・surface）をそのまま使う。surface が無ければ金属感・色から選ぶ（茶色は木）
    const mk = (c, extra = null) => new SurfaceMaterial(surfParams(c, extra, { roughness: 0.55, metalness: 0.2 }, true));
    const put = (arm, mirror) => {
      const w = buildWeapon(look.jobId, colors, mk);
      const g = w.group;
      g.scale.setScalar(WEAPON_SCALE);
      if (mirror) g.scale.x *= -1;
      // up（剣・杖など）：刃は +Y → 腕の先（-Y）へ / aim（銃・弓）：銃口は -Z → 腕の先へ / fist（籠手）：手にかぶせる
      if (w.hold === 'aim') g.rotation.x = -Math.PI / 2;
      else g.rotation.x = Math.PI;
      const holder = new THREE.Group();
      holder.position.set(0, w.hold === 'fist' ? 0.05 : 0.04, 0);
      holder.add(g);
      if (arm === h.armR) sword.add(holder);
      else {
        holder.position.y = -0.68;
        holder.userData.weapon = true;
        arm.add(holder);
      }
      return w;
    };
    const w = put(h.armR, false);
    if (w.dual) put(h.armL, true); // 二刀流・両拳は左手にも
    blade = w.group;
  } else if (weapon === 'staff') {
    blade = part(box(0.07, 1.6, 0.07), mat(0x6d4c41), 0, -0.5, 0, sword);
    part(sphere(0.16, 8, 6), swordMat, 0, -1.3, 0, sword);
    swordMat.emissive.setHex(0x000000);
  } else if (weapon === 'bow') {
    blade = part(box(0.06, 1.3, 0.06), swordMat, 0, -0.2, 0.12, sword);
    part(box(0.02, 1.2, 0.02), mat(0xeeeeee), 0, -0.2, 0.0, sword);
  } else if (weapon === 'lute') {
    blade = part(box(0.08, 0.6, 0.08), mat(0x6d4c41), 0, -0.3, 0, sword);
    part(box(0.36, 0.42, 0.14), swordMat, 0, -0.75, 0, sword);
  } else if (weapon === 'spear') {
    blade = part(box(0.07, 2.2, 0.07), mat(0x6d4c41), 0, -0.6, 0, sword);
    part(cone(0.1, 0.4, 4), swordMat, 0, -1.85, 0, sword).rotation.x = Math.PI;
  } else if (weapon === 'fist') {
    // 籠手（武器は持たない）
    blade = part(box(0.22, 0.22, 0.24), swordMat, 0, 0.05, 0, sword);
    part(box(0.22, 0.22, 0.24), swordMat, 0, -0.67, 0, h.armL);
  } else if (weapon === 'flask') {
    blade = part(box(0.06, 0.18, 0.06), mat(0xeeeeee), 0, -0.05, 0, sword);
    part(sphere(0.17, 8, 6), swordMat, 0, -0.28, 0, sword);
  } else if (weapon === 'axe') {
    blade = part(box(0.08, 1.4, 0.08), mat(0x5d4037), 0, -0.5, 0, sword);
    part(box(0.08, 0.5, 0.55), swordMat, 0, -1.05, 0.22, sword);
  } else if (weapon === 'gun') {
    blade = part(box(0.12, 1.1, 0.12), mat(0x424242), 0, -0.35, 0.05, sword);
    part(box(0.14, 0.3, 0.22), mat(0x6d4c41), 0, 0.15, 0.05, sword);
  } else if (weapon === 'scythe') {
    blade = part(box(0.07, 2.0, 0.07), mat(0x263238), 0, -0.5, 0, sword);
    part(box(0.9, 0.1, 0.05), swordMat, 0.38, -1.45, 0, sword).rotation.z = -0.35;
  } else if (weapon === 'mace') {
    part(box(0.1, 0.22, 0.1), mat(0x4e342e), 0, -0.04, 0, sword);
    blade = part(box(0.1, 0.8, 0.1), mat(0x546e7a), 0, -0.5, 0, sword);
    part(box(0.3, 0.3, 0.3), swordMat, 0, -0.95, 0, sword);
  } else {
    // 剣・短刀
    part(box(0.1, 0.22, 0.1), mat(0x4e342e), 0, -0.04, 0, sword);
    part(box(0.36, 0.06, 0.12), mat(0x8d6e63), 0, -0.16, 0, sword);
    blade = part(box(0.08, 1, 0.18), swordMat, 0, -0.7, 0, sword);
    blade.scale.y = look.swordLen;
    blade.position.y = -0.2 - 0.5 * look.swordLen;
  }
  // 盾（重騎士は大盾。飛び道具の職業は持たない）
  // 衣装スキンで服の色が変わっても、盾は元の色のまま（持ち物は変えない）
  let shield = null;
  const shieldMat = costume ? mat(look.armorColor, { surface: { kind: 'wood' }, roughness: 0.7 }) : armorMat;
  if (look.bigShield) shield = part(rbox(0.1, 1.0, 0.7, 0.03, [1, 1], [1, 0.62]), shieldMat, 0.16, -0.5, 0.05, h.armL);
  else if (weapon === 'sword' || weapon === 'mace' || weapon === 'spear') shield = part(rbox(0.08, 0.55, 0.46, 0.025, [1, 1], [1, 0.6]), shieldMat, 0.14, -0.42, 0.05, h.armL);
  if (shield && isHigh()) dressShield(shield, look.bigShield ? [0.1, 1.0, 0.7] : [0.08, 0.55, 0.46], look.accent ?? 0xffd54f);
  h.armR.rotation.x = -0.9;
  if (look.tint != null) tintModel(h.group, look.tint);
  // tick(t)：衣装の動く飾りを動かす（毎フレーム）
  const tick = ticks.length ? (t) => { for (const f of ticks) f(t); } : null;
  return { ...h, sword, blade, swordMat, armorMat, shield, tick, onShot: extra.onShot }; // shield：盾（聖騎士の神の盾で大きくなる）
}

/** 体（武器を除く）の色を tint へ寄せる（変化師が変化している間）。材質は写して変える */
const tinted = new Map();
function tintModel(group, tint, k = 0.55) {
  const to = new THREE.Color(tint);
  const walk = (o) => {
    if (o.userData.weapon) return;
    if (o.isMesh) {
      if (o.material.userData.own) o.material.color.lerp(to, k); // 個体ごとの材質（服）はそのまま変える
      else {
        let m = tinted.get(o.material);
        if (!m) {
          m = o.material.clone();
          m.color.lerp(to, k);
          tinted.set(o.material, m);
        }
        o.material = m;
      }
    }
    o.children.forEach(walk);
  };
  walk(group);
}

// ---------------- 敵 ----------------
// 形は materials/enemy_looks.js（slime・boar・golem・goblin・skeleton・mage。画質 low は今までの形）
/** model 名から敵の形を作る。bodyMat は個体専用（dispose 対象）。質感は ENEMY_LOOK（スライムはつやのあるゲル、骸骨は骨など） */
export function makeEnemyModel(model, color) {
  const bodyMat = ownMat(color, ENEMY_LOOK[model] || ENEMY_LOOK.slime);
  bodyMat.emissive = new THREE.Color(0x000000);
  let m;
  switch (model) {
    case 'slime': m = slime(bodyMat); break;
    case 'boar': m = boar(bodyMat); break;
    case 'golem': m = golem(bodyMat); break;
    case 'goblin': m = goblin(bodyMat); break;
    case 'skeleton': m = skeleton(bodyMat); break;
    case 'mage': m = mage(bodyMat); break;
    default: m = slime(bodyMat);
  }
  m.bodyMat = bodyMat;
  m.model = model;
  return m;
}

// ---------------- ボス ----------------
/**
 * ボスの形。look: { scale, horn, eye, weapon: club|sword|staff|scythe, metal }（省略時はガルドラ）
 * 武器は右腕の先に付く
 */
export function makeBossModel(color, look = {}) {
  // 形と質感は W2（M：ボスと大型モンスター）の担当ファイルで作る：models_ext.js（入口）→ materials/boss_ogre.js（人型）・
  // boss_beast.js（竜・獣・多頭の蛇）・models_ext.js（ステージ7〜9 の体型）。部品の名前・pivot の位置・戻り値の形は元のまま
  return makeExtMonster(color, look);
}

// ---------------- モンスター（ステージ4：竜・獣・多頭の蛇） ----------------
/**
 * 人型ボスと同じ部品（root・armL・armR・legL・legR・bodyMat）を持たせて、boss.js の動きをそのまま使えるようにする
 *   dragon：armL/armR＝翼、legL/legR＝後ろ脚 / beast：armL/armR＝前脚（wings で翼も） / hydra：armL/armR＝左右の首
 * look: { monster, scale, horn, eye, belly, wings }
 */
export function makeMonsterModel(color, look = {}) {
  // 形と質感は W2（M：ボスと大型モンスター）の担当ファイルで作る：models_ext.js → materials/boss_beast.js
  // 回す軸（pivot）の位置・部品の名前と戻り値の形は元のまま
  return makeExtMonster(color, look.monster ? look : { ...look, monster: 'beast' });
}
