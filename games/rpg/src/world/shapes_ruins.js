// 建物・遺跡・小物の形（W3 ワールド担当）：柱・アーチ・水道橋・塔・胸壁・旗・武器・盾・骨・つらら・結晶
// どれも「形だけ」を返す（材質は呼ぶ側が ctx.mat で付ける）。原点は根元（地面）
import * as THREE from 'three';
import { makeRng, fbm3, noise3, displace, place, merge } from './kit.js';

/** 箱（中心 x, y, z。y は底） */
function blk(w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  return place(g, { p: [x, y + h / 2, z], r: [rx, ry, rz] });
}

/** 欠けた石の角：箱の頂点を少しずらす（位置で決まるので割れない） */
function chip(g, amt = 0.06, seed = 1) {
  return displace(g, (v) => {
    v.x += noise3(v.x * 3 + seed, v.y * 3, v.z * 3) * amt;
    v.y += noise3(v.x * 3, v.y * 3 + seed, v.z * 3) * amt * 0.6;
    v.z += noise3(v.x * 3, v.y * 3, v.z * 3 + seed) * amt;
  });
}

/** 石の円柱（台座と柱頭つき）。broken なら上が欠けて折れた形、h は柱の高さ */
export function columnGeo(seed, { h = 6, r = 0.55, broken = false, flutes = 10 } = {}) {
  const R = makeRng(seed);
  const parts = [blk(r * 2.6, 0.35, r * 2.6, 0, 0, 0), blk(r * 2.2, 0.25, r * 2.2, 0, 0.35, 0)];
  const shaftH = broken ? h * R.range(0.35, 0.75) : h;
  const shaft = new THREE.CylinderGeometry(r * 0.92, r, shaftH, flutes, Math.max(2, Math.round(shaftH / 1.2)));
  shaft.translate(0, 0.6 + shaftH / 2, 0);
  const o = seed * 1.7;
  displace(shaft, (v) => {
    const q = Math.hypot(v.x, v.z);
    if (q < 1e-5) return;
    const a = Math.atan2(v.z, v.x);
    const k = 1 + 0.06 * Math.cos(a * flutes) + 0.04 * noise3(v.x * 2 + o, v.y * 1.5, v.z * 2);
    v.x *= k;
    v.z *= k;
    if (broken && v.y > 0.6 + shaftH - 0.01) v.y += fbm3(v.x * 2.2 + o, 1.5, v.z * 2.2, 2) * r * 1.2;
  });
  parts.push(shaft);
  if (!broken) {
    parts.push(blk(r * 2.3, 0.22, r * 2.3, 0, 0.6 + shaftH, 0), blk(r * 2.6, 0.3, r * 2.6, 0, 0.82 + shaftH, 0));
  }
  return merge(parts.map((g) => chip(g, 0.04, seed)));
}

/**
 * 半円のアーチ（石を並べた形）。span は内側の幅、h は脚の高さ、t は奥行き。
 * missing に石の番号を入れると欠けた（崩れた）アーチになる
 */
export function archGeo(seed, { span = 4, h = 4, t = 1.2, th = 0.7, n = 11, pier = 1.0, missing = [] } = {}) {
  const parts = [];
  const r = span / 2;
  for (const sx of [-1, 1]) parts.push(blk(pier, h, t + 0.1, sx * (r + pier / 2), 0, 0));
  for (let i = 0; i < n; i++) {
    if (missing.includes(i)) continue;
    const a0 = (i / n) * Math.PI;
    const a1 = ((i + 1) / n) * Math.PI;
    const am = (a0 + a1) / 2;
    const rr = r + th / 2;
    const len = 2 * rr * Math.sin((a1 - a0) / 2) + 0.04;
    const g = new THREE.BoxGeometry(th, len, t);
    // 石を円周にそって置く（長い辺が接線の向き）
    place(g, { p: [Math.cos(am) * rr, h + Math.sin(am) * rr, 0], r: [0, 0, am] });
    parts.push(g);
  }
  return merge(parts.map((g) => chip(g, 0.05, seed)));
}

/** 水道橋（アーチの列と上の通路）。count 個のアーチ。broken で上の通路が途切れ、アーチもいくつか欠ける */
export function aqueductGeo(seed, { count = 4, span = 4.5, h = 6, t = 1.6, broken = true } = {}) {
  const R = makeRng(seed);
  const pier = 1.3;
  const step = span + pier;
  const parts = [];
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * step;
    const missing = broken && R.chance(0.35) ? [R.int(4, 7), R.int(5, 9)] : [];
    parts.push(place(archGeo(seed + k, { span, h, t, n: 11, pier, missing }), { p: [x, 0, 0] }));
    // アーチの上の壁と通路（壊れていると欠ける）
    if (!broken || R.chance(0.7)) {
      const topH = R.range(0.8, 1.6);
      parts.push(chip(blk(step, topH, t, x, h + span / 2 + 0.55, 0), 0.08, seed + k));
    }
  }
  return merge(parts);
}

/** 塔：円柱の胴と、上の胸壁（凸凹）。roof なら円すいの屋根、broken なら上が崩れた形 */
export function towerGeo(seed, { h = 16, r = 3, roof = false, broken = false, seg = 10 } = {}) {
  const R = makeRng(seed);
  const parts = [];
  const body = new THREE.CylinderGeometry(r, r * 1.08, h, seg, Math.max(3, Math.round(h / 2.5)));
  body.translate(0, h / 2, 0);
  const o = seed * 0.77;
  displace(body, (v) => {
    const q = Math.hypot(v.x, v.z);
    if (q < 1e-5) return;
    const k = 1 + noise3(v.x * 0.8 + o, v.y * 0.5, v.z * 0.8) * 0.04;
    v.x *= k;
    v.z *= k;
    if (broken && v.y > h - 0.01) v.y += fbm3(v.x * 0.6 + o, 2, v.z * 0.6, 2) * h * 0.25 - h * 0.08;
  });
  parts.push(body);
  if (!broken) {
    parts.push(blk(r * 2.5, 0.6, r * 2.5, 0, h, 0, Math.PI / seg));
    const n = seg;
    for (let i = 0; i < n; i++) {
      if (i % 2) continue;
      const a = (i / n) * Math.PI * 2;
      parts.push(blk(0.9, 1.0, 0.7, Math.cos(a) * r * 1.15, h + 0.6, Math.sin(a) * r * 1.15, -a));
    }
    if (roof) {
      const c = new THREE.ConeGeometry(r * 1.25, r * 2.4, seg);
      c.translate(0, h + 0.6 + r * 1.2, 0);
      parts.push(c);
    }
  }
  // 窓（暗い穴に見える細い箱）
  for (let i = 0; i < 3; i++) {
    const a = R.range(0, Math.PI * 2);
    parts.push(blk(0.5, 1.4, 0.3, Math.cos(a) * r * 1.02, h * R.range(0.35, 0.8), Math.sin(a) * r * 1.02, -a + Math.PI / 2));
  }
  return merge(parts);
}

/** 崩れた壁の一片（上がぎざぎざ）。w 幅、h 高さ、t 厚み */
export function ruinWallGeo(seed, { w = 8, h = 4, t = 1 } = {}) {
  const g = new THREE.BoxGeometry(w, h, t, Math.max(2, Math.round(w / 0.8)), Math.max(2, Math.round(h / 0.8)), 1);
  g.translate(0, h / 2, 0);
  const o = seed * 1.3;
  return displace(g, (v) => {
    const top = v.y / h;
    if (top > 0.5) v.y -= Math.max(0, fbm3(v.x * 0.35 + o, 0.5, o, 3) * 0.5 + 0.5) * h * 0.7 * (top - 0.5) * 2;
    v.z += noise3(v.x * 1.5 + o, v.y * 1.5, 0) * 0.06;
  });
}

/** 胸壁の凸（壁の上に並べる四角い石）。1個分 */
export function merlonGeo(seed, { w = 1, h = 0.9, t = 1 } = {}) {
  return chip(blk(w, h, t, 0, 0, 0), 0.05, seed);
}

/** 壁に掛ける旗：上の棒と、下が燕尾に切れた布（ほぼ平ら）。w 幅、h 長さ。原点は上の棒の中央 */
export function bannerGeo(seed, { w = 1.4, h = 3.6, swallow = 0.5 } = {}) {
  const pos = [];
  const seg = 8;
  const o = seed * 0.9;
  const wave = (y) => noise3(o, y * 0.8, 1.7) * 0.06;
  for (let i = 0; i < seg; i++) {
    const y0 = -(i / seg) * h;
    const y1 = -((i + 1) / seg) * h;
    const last = i === seg - 1;
    const l0 = [-w / 2, y0, wave(y0)];
    const r0 = [w / 2, y0, wave(y0)];
    const l1 = [-w / 2, y1, wave(y1)];
    const r1 = [w / 2, y1, wave(y1)];
    if (!last) {
      pos.push(...l0, ...l1, ...r0, ...r0, ...l1, ...r1);
    } else {
      // 燕尾：真ん中が上に切れ込む
      const m = [0, y1 + swallow, wave(y1)];
      pos.push(...l0, ...l1, ...m, ...l0, ...m, ...r0, ...r0, ...m, ...r1);
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cloth.computeVertexNormals();
  const rod = new THREE.CylinderGeometry(0.05, 0.05, w + 0.4, 6);
  rod.rotateZ(Math.PI / 2);
  rod.translate(0, 0.02, 0.02);
  return { cloth, rod };
}

/** 地面に刺さった剣（刃・つば・柄）。原点は刺さった所 */
export function swordGeo(seed, { len = 1.3 } = {}) {
  const R = makeRng(seed);
  const parts = [
    blk(0.09, len, 0.025, 0, -0.25, 0),
    blk(0.42, 0.06, 0.07, 0, len - 0.27, 0),
    blk(0.05, 0.3, 0.05, 0, len - 0.21, 0),
    place(new THREE.IcosahedronGeometry(0.05, 0), { p: [0, len + 0.12, 0] }),
  ];
  const g = merge(parts);
  return place(g, { r: [R.range(-0.2, 0.2), R.range(0, 6), R.range(-0.2, 0.2)] });
}

/** 槍（地面に刺さる長い柄と穂先）。原点は刺さった所 */
export function spearGeo(seed, { len = 3 } = {}) {
  const R = makeRng(seed);
  const shaft = new THREE.CylinderGeometry(0.035, 0.04, len, 5);
  shaft.translate(0, len / 2 - 0.3, 0);
  const tip = new THREE.ConeGeometry(0.07, 0.35, 4);
  tip.translate(0, len - 0.3 + 0.17, 0);
  return place(merge([shaft, tip]), { r: [R.range(-0.15, 0.15), 0, R.range(-0.15, 0.15)] }); // 傾きは小さく（壁ぎわから部屋へ倒れ込まないように）
}

/** 丸い盾（少し傾けて地面に置く） */
export function shieldGeo(seed) {
  const R = makeRng(seed);
  const disc = new THREE.CylinderGeometry(0.55, 0.55, 0.07, 12);
  const boss = new THREE.SphereGeometry(0.14, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  boss.translate(0, 0.035, 0);
  return place(merge([disc, boss]), { p: [0, 0.12, 0], r: [R.range(1.38, 1.5), R.range(0, 6), 0] }); // ほぼ寝かせる（盾の半径 0.55）
}

/** 骨の山（頭の骨と骨の棒をいくつか） */
export function bonePileGeo(seed) {
  const R = makeRng(seed);
  const parts = [];
  const skull = new THREE.IcosahedronGeometry(0.22, 1);
  skull.scale(1, 0.9, 1.15);
  parts.push(place(skull, { p: [0, 0.18, 0] }));
  for (let i = 0; i < 5; i++) {
    const b = new THREE.CylinderGeometry(0.035, 0.035, R.range(0.5, 0.9), 5);
    b.rotateZ(Math.PI / 2);
    parts.push(place(b, { p: [R.range(-0.4, 0.4), 0.05 + i * 0.03, R.range(-0.4, 0.4)], r: [0, R.range(0, 6), R.range(-0.2, 0.2)] }));
  }
  return merge(parts);
}

/** つらら（下向きの細い円すいを数本。原点は付け根） */
export function iciclesGeo(seed, { n = 5, w = 1.6 } = {}) {
  const R = makeRng(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const l = R.range(0.25, 0.8);
    const c = new THREE.ConeGeometry(R.range(0.05, 0.1), l, 5);
    c.rotateX(Math.PI);
    c.translate(-w / 2 + (i + R.range(0.2, 0.8)) * (w / n), -l / 2, 0);
    parts.push(c);
  }
  return merge(parts);
}

/** 結晶の群れ（細長い八面体を数本、外へ開くように） */
export function crystalClusterGeo(seed, { n = 5, h = 2.2 } = {}) {
  const R = makeRng(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const c = new THREE.OctahedronGeometry(1, 0);
    const hh = h * (i ? R.range(0.45, 0.8) : 1);
    c.scale(0.22 * hh * 0.5, hh * 0.5, 0.22 * hh * 0.5);
    const a = R.range(0, Math.PI * 2);
    const tilt = i ? R.range(0.25, 0.6) : R.range(0, 0.15);
    parts.push(place(c, { p: [Math.cos(a) * 0.25 * (i ? 1 : 0), hh * 0.42, Math.sin(a) * 0.25 * (i ? 1 : 0)], r: [Math.sin(a) * tilt, R.range(0, 6), -Math.cos(a) * tilt] }));
  }
  return merge(parts);
}
