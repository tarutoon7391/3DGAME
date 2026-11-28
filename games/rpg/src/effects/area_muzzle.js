// 銃口の光（三人称）：銃の系統ごとに、閃光・火の舌・火花・硝煙・薬莢を GPU の粒で出す（1発あたり数個の粒を書くだけ。描画は粒全体で1回）
//   pistol 拳銃（短い火の舌と火花、うすい煙）/ musket 火縄銃（大きな火と白い煙、火皿の火）/ rifle 長銃（細長い火と筋）
//   gatling 回転銃身（小さな光を連続で、薬莢が横へ飛ぶ。煙は間引く）/ cannon 砲（大きな閃光と煙の輪）
//   rocket ロケット（後ろへ噴く煙と炎）/ flame 火炎銃（種火がはじける）/ laser 光線（色つきの光の輪）
//   dart 注射・吸着（小さな白い吹き出し）/ magic 杖・札・パチンコ（技の色のきらめき）
// 位置は三人称の武器の形の銃口（weaponmodel の muzzle、無ければ形の一番前）。武器の形が無いときは体の前
// 後ろ斜め上のカメラからは銃口が体に隠れるので、閃光は銃口の少し先にも出し（前へ伸びる炎の舌・短い光の筋）、
// まわりをうすく照らす大きな光（カメラ側へ寄せて体のまわりからはみ出して見える）と、銃口の下の地面がぱっと照らされる光（地面の跡の仕組み）を足す
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { skillDecals, DECAL } from './skill_decals.js';
import { scratchOpt, fxStyle } from './skill_style.js';
import { pal } from './area_fx.js';

/** 職業 → 銃の系統（ここに無くて、武器に銃口があるか GUN_JOBS の職業は pistol） */
export const MUZZLE_FAMILY = {
  gunslinger: 'pistol', bounty: 'pistol', gunblade: 'pistol',
  gunner: 'musket', sniper: 'rifle', machinegunner: 'gatling', fortress: 'cannon', rocketeer: 'rocket',
  flamer: 'flame', laser: 'laser', medic: 'dart', stickybomber: 'dart',
  twins: 'magic', gambler: 'magic', splitter: 'magic',
};

const o = scratchOpt();
const _v = new THREE.Vector3();
const local = new WeakMap(); // 武器の形 → 銃口の位置（武器の形の中の座標）
const last = new WeakMap(); // プレイヤー → 最後に光らせた粒の時刻（同時に何発も撃つ技で重ねすぎない）
const lastSmoke = new WeakMap();

const POWDER = () => pal('muzzle', 0xfff6dc, 0xffb54a, 0x8a2e00, 0x9a948c);
const GUNSMOKE = () => pal('gunsmoke', 0xffffff, 0xdedad2, 0x8a867e, 0xc4c0b8);
const BRASS = () => pal('brass', 0xfff2b8, 0xe2b448, 0x6a4a10);

/** 武器の形の中の銃口の位置（muzzle の指定、無ければ形の箱の一番前）。1回だけ計算する */
function muzzleLocal(blade, spec) {
  let v = local.get(blade);
  if (v) return v;
  if (Array.isArray(spec?.muzzle)) v = new THREE.Vector3(...spec.muzzle);
  else {
    const bb = new THREE.Box3();
    const m = new THREE.Matrix4();
    blade.traverse((q) => {
      if (!q.isMesh) return;
      q.geometry.computeBoundingBox();
      m.identity();
      for (let r = q; r && r !== blade; r = r.parent) {
        r.updateMatrix();
        m.premultiply(r.matrix);
      }
      bb.union(q.geometry.boundingBox.clone().applyMatrix4(m));
    });
    v = bb.isEmpty() ? new THREE.Vector3() : new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.6, bb.min.z - 0.02);
  }
  local.set(blade, v);
  return v;
}

/**
 * 銃口の世界の位置を out に入れる。撃った瞬間はまだ腕が構えの形に上がっていない（下げたまま）ことが多いので、
 * 武器の形から求めた位置が「体の前・胸の高さ」から外れていたら、構えたときの位置（体の前の右手側）にする
 */
function muzzleWorld(p, spec, out) {
  const blade = p.model?.blade;
  const ry = p.model?.root?.position.y || 0;
  const fx = Math.sin(p.yaw);
  const fz = Math.cos(p.yaw);
  if (blade && blade.parent) {
    out.copy(muzzleLocal(blade, spec)).applyMatrix4(blade.matrixWorld);
    const dx = out.x - p.pos.x;
    const dz = out.z - p.pos.z;
    const fwd = dx * fx + dz * fz;
    const h = out.y - ry;
    if (out.lengthSq() > 1e-6 && fwd > 0.25 && fwd < 2.5 && h > 0.9 && h < 2.3) return out;
  }
  return out.set(p.pos.x + fx * 0.95 - fz * 0.3, 1.3 + ry, p.pos.z + fz * 0.95 + fx * 0.3);
}

/** 前向き（fx,fz）から角度 spread 以内のでたらめな向きの速さ（使い回しの配列に入れて返す。1発ごとに new しない） */
const cv = [0, 0, 0];
function cone(fx, fz, spread, sp, up = 0) {
  const a = (Math.random() - 0.5) * spread * 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  cv[0] = (fx * c - fz * s) * sp;
  cv[1] = (Math.random() - 0.3) * sp * 0.25 + up;
  cv[2] = (fx * s + fz * c) * sp;
  return cv;
}

export function createMuzzle(game) {
  const P = () => skillParticles(game.scene);

  function glow(x, y, z, size, grow, life, palette, tile = 'star', pull = 0.5, alpha = 1) {
    o.reset();
    o.tile = GLOW_TILE[tile];
    o.alpha = alpha;
    o.pull = pull;
    o.rot = Math.random() * 6.283;
    o.spin = 0;
    P().emit(KIND.GLOW, x, y, z, 0, 0, 0, life, size, size * grow, palette, o);
  }
  function tongue(x, y, z, fx, fz, n, sp, life, s0, s1, palette, spread = 0.18) {
    for (let i = 0; i < n; i++) {
      const v = cone(fx, fz, spread, sp * (0.7 + Math.random() * 0.5));
      o.reset();
      o.drag = 7;
      o.acc = 0.5;
      o.alpha = 0.95;
      o.occl = 0.02;
      o.heat = 0.55;
      o.fadeIn = 0.01;
      P().emit(KIND.FIRE, x, y, z, v[0], v[1], v[2], life * (0.8 + Math.random() * 0.4), s0, s1, palette, o);
    }
  }
  function sparks(x, y, z, fx, fz, n, sp, life, size, palette, spread = 0.35, stretch = 0.03) {
    for (let i = 0; i < n; i++) {
      const v = cone(fx, fz, spread, sp * (0.6 + Math.random() * 0.6));
      o.reset();
      o.drag = 3;
      o.acc = -6;
      o.stretch = stretch;
      P().emit(KIND.SPARK, x, y, z, v[0], v[1], v[2], life * (0.6 + Math.random() * 0.8), size, size * 0.6, palette, o);
    }
  }
  function puff(x, y, z, vx, vy, vz, n, life, s0, s1, alpha, palette, spread = 0.12) {
    if (!isHigh()) return;
    for (let i = 0; i < n; i++) {
      o.reset();
      o.drag = 2.6;
      o.acc = 0.5;
      o.alpha = alpha * (0.7 + Math.random() * 0.3);
      o.lit = 0.35;
      o.fadeIn = 0.06;
      P().emit(KIND.SMOKE, x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread,
        vx * (0.6 + Math.random() * 0.6), vy + Math.random() * 0.3, vz * (0.6 + Math.random() * 0.6), life * (0.8 + Math.random() * 0.4), s0, s1, palette, o);
    }
  }

  /** 銃口の先の閃光（前へ ahead m の所に十字の光、銃口にやわらかい光、まわりを照らす大きな光、地面の照り返し） */
  function blast(x, y, z, fx, fz, size, life, palette, ahead = 0.5, spill = 1) {
    glow(x + fx * ahead, y, z + fz * ahead, size, 1.7, life, palette, 'star', 1.3);
    glow(x, y, z, size * 0.7, 1.5, life * 1.2, palette, 'soft', 0.9);
    if (spill > 0) glow(x + fx * ahead * 0.5, y, z + fz * ahead * 0.5, size * 2.6 * spill, 1.3, life * 1.8, palette, 'soft', 2.2, 0.38);
    // 地面の照り返しは1発の重い銃だけ（連射の銃は地面の跡の数に限りがあるので出さない）
    if (spill >= 0.6) skillDecals(game.scene).place(DECAL.LIGHT, x + fx * ahead, z + fz * ahead, size * 3.2 * spill, 0.3, palette, { glow: 0.9 * spill, light: life * 1.2, rot: 0 });
  }
  /** 前へ飛ぶ短い光の筋（弾の出た向きがわかる） */
  function tracer(x, y, z, fx, fz, speed, life, size, palette) {
    o.reset();
    o.stretch = 0.03;
    o.alpha = 1;
    P().emit(KIND.SPARK, x, y, z, fx * speed, 0, fz * speed, life, size, size * 0.6, palette, o);
  }

  /** 1発ぶんの銃口の光。family：MUZZLE_FAMILY の値、spec：武器の指定（WEAPONS[jobId]） */
  function fire(p, family, spec) {
    const now = P().time;
    const busy = now - (last.get(p) ?? -1) < 0.03; // 同じ瞬間に何発も（散弾など）：2発目からは控えめ（まわりの光・地面の照り返しも出さない）
    last.set(p, now);
    const m = muzzleWorld(p, spec, _v);
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const x = m.x;
    const y = m.y;
    const z = m.z;
    const hi = isHigh();
    const powder = POWDER();
    const smokeTooSoon = now - (lastSmoke.get(p) ?? -1) < 0.12;
    switch (family) {
      case 'musket':
        blast(x, y, z, fx, fz, 0.75, 0.1, powder, 0.6, busy ? 0 : 1);
        if (!busy) glow(x - fx * 0.38, y + 0.06, z - fz * 0.38, 0.22, 1.6, 0.12, powder, 'soft', 0.3); // 火皿の火
        tongue(x, y, z, fx, fz, busy ? 1 : 5, 17, 0.1, 0.2, 0.5, powder, 0.2);
        sparks(x, y, z, fx, fz, busy ? 2 : 6, 16, 0.18, 0.04, powder);
        if (!busy) tracer(x, y, z, fx, fz, 55, 0.06, 0.07, powder);
        if (!busy) puff(x + fx * 0.4, y, z + fz * 0.4, fx * 2.6, 0.6, fz * 2.6, 3, 1.6, 0.3, 1.6, 0.36, GUNSMOKE(), 0.25);
        break;
      case 'rifle':
        blast(x, y, z, fx, fz, 0.5, 0.07, powder, 0.7, busy ? 0 : 0.8);
        for (let i = 0; i < (busy ? 1 : 3); i++) tongue(x + fx * i * 0.22, y, z + fz * i * 0.22, fx, fz, 1, 20, 0.08, 0.12, 0.3, powder, 0.05);
        sparks(x, y, z, fx, fz, busy ? 1 : 3, 24, 0.12, 0.035, powder, 0.12, 0.05);
        if (!busy) tracer(x, y, z, fx, fz, 70, 0.07, 0.07, powder);
        if (!busy) puff(x, y, z, fx * 1.6, 0.4, fz * 1.6, 2, 1.2, 0.16, 0.9, 0.26, GUNSMOKE(), 0.08);
        break;
      case 'gatling': {
        // 1発ごとに粒は5つほど（毎秒12発でも軽い）。まわりを照らす光は小さく
        blast(x, y, z, fx, fz, 0.46 + Math.random() * 0.14, 0.065, powder, 0.45, 0.45);
        tongue(x, y, z, fx, fz, 1, 14, 0.06, 0.12, 0.28, powder, 0.2);
        sparks(x, y, z, fx, fz, hi ? 1 : 0, 16, 0.09, 0.03, powder);
        // 薬莢：右横へはじき出されて落ちる
        o.reset();
        o.acc = -10;
        o.drag = 0.6;
        o.stretch = 0.012;
        const rx = fz;
        const rz = -fx;
        P().emit(KIND.SPARK, x - fx * 0.45, y + 0.05, z - fz * 0.45, rx * (2 + Math.random()) - fx * 0.5, 2 + Math.random() * 1.2, rz * (2 + Math.random()) - fz * 0.5, 0.45, 0.04, 0.035, BRASS(), o);
        if (!smokeTooSoon) {
          lastSmoke.set(p, now);
          puff(x, y, z, fx * 1.2, 0.4, fz * 1.2, 1, 0.8, 0.12, 0.6, 0.16, GUNSMOKE(), 0.05);
        }
        break;
      }
      case 'cannon':
        blast(x, y, z, fx, fz, 0.9, 0.12, powder, 0.7, busy ? 0 : 1.2);
        tongue(x, y, z, fx, fz, busy ? 2 : 7, 14, 0.13, 0.3, 0.8, powder, 0.4);
        sparks(x, y, z, fx, fz, busy ? 2 : 9, 16, 0.24, 0.05, powder, 0.5);
        if (!busy) puff(x + fx * 0.5, y, z + fz * 0.5, fx * 2.8, 0.7, fz * 2.8, 5, 1.7, 0.45, 2.0, 0.4, GUNSMOKE(), 0.45);
        break;
      case 'rocket':
        blast(x, y, z, fx, fz, 0.4, 0.08, powder, 0.3, busy ? 0 : 0.8);
        // 後ろへ噴く炎と煙（カメラ側へ噴くのでよく見える）
        tongue(x - fx * 0.7, y, z - fz * 0.7, -fx, -fz, busy ? 1 : 4, 9, 0.14, 0.24, 0.6, powder, 0.3);
        if (!busy) puff(x - fx * 0.9, y, z - fz * 0.9, -fx * 3.2, 0.5, -fz * 3.2, 4, 1.4, 0.35, 1.7, 0.36, GUNSMOKE(), 0.35);
        break;
      case 'flame':
        glow(x, y, z, 0.3, 1.6, 0.1, powder, 'soft', 0.5);
        tongue(x, y, z, fx, fz, 2, 7, 0.16, 0.16, 0.4, powder, 0.3);
        break;
      case 'laser': {
        const pl = fxStyle(p.job?.basic?.color ?? 0xe1f5fe).pal;
        blast(x, y, z, fx, fz, 0.4, 0.08, pl, 0.4, busy ? 0 : 0.8);
        glow(x + fx * 0.3, y, z + fz * 0.3, 0.3, 3.6, 0.14, pl, 'ring', 0.6, 0.9);
        break;
      }
      case 'dart':
        glow(x + fx * 0.2, y, z + fz * 0.2, 0.22, 1.6, 0.07, GUNSMOKE(), 'soft', 0.5);
        if (!busy) puff(x, y, z, fx * 1.5, 0.3, fz * 1.5, 1, 0.6, 0.08, 0.4, 0.22, GUNSMOKE(), 0.04);
        break;
      case 'magic': {
        const pl = fxStyle(p.job?.basic?.color ?? 0xffffff).pal;
        glow(x + fx * 0.25, y, z + fz * 0.25, 0.35, 1.8, 0.1, pl, 'star', 0.8);
        sparks(x, y, z, fx, fz, busy ? 1 : 3, 7, 0.22, 0.035, pl, 0.6, 0.02);
        break;
      }
      default: // pistol
        blast(x, y, z, fx, fz, 0.5, 0.07, powder, 0.45, busy ? 0 : 0.75);
        tongue(x, y, z, fx, fz, busy ? 1 : 3, 14, 0.08, 0.14, 0.32, powder, 0.18);
        sparks(x, y, z, fx, fz, busy ? 1 : 3, 15, 0.12, 0.035, powder);
        if (!busy) puff(x, y, z, fx * 1.3, 0.45, fz * 1.3, 1, 0.9, 0.14, 0.7, 0.24, GUNSMOKE(), 0.05);
        break;
    }
  }

  return { fire };
}
