// 技の手作りの演出（skillfx_b〜g.js）で使う共通の部品：GPU の粒で出す閃光・火花・煙・炎、光の盾のドーム、地面の光る輪
//   粒は effects/skill_particles.js にまとめて出すので、何個出しても描画は1回（スプライトを毎回作らない）
//   ドーム・輪は effects/area_shield.js・area_floor.js のシェーダ（エリアと同じ。新しいシェーダは作らない）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';
import { shieldMaterial, domeGeo } from './area_shield.js';
import { floorMeshes } from './area_floor.js';
import { quietly } from './core_rng.js';

const o = scratchOpt();
const dir = [0, 0, 0];
const pals = new Map();
/** 色の組を使い回す（key は呼ぶ側で決める） */
export function pal(key, hot, mid, cool, smoke = cool) {
  let p = pals.get(key);
  if (!p) pals.set(key, (p = makePalette(hot, mid, cool, smoke)));
  return p;
}
/** 技の色から、その属性の色の組 */
export const palOf = (color) => fxStyle(color).pal;

/** 閃光（GPU の光の粒）。tile：soft / star / ring、pull：体に隠れないようカメラへ寄せる量 */
export function glowFlash(game, x, y, z, color, size, life = 0.2, { tile = 'star', alpha = 0.95, grow = 1.4, pull = 0.35, palette = null } = {}) {
  o.reset();
  o.tile = GLOW_TILE[tile] ?? GLOW_TILE.star;
  o.alpha = alpha;
  o.pull = pull;
  o.rot = Math.random() * 6.283;
  o.spin = 0;
  skillParticles(game.scene).emit(KIND.GLOW, x, y, z, 0, 0, 0, life, size, size * grow, palette || palOf(color), o);
}

/** 火花が飛び散る。up：上へのかたより、grav：重さ（下向きの加速） */
export function sparks(game, x, y, z, color, n, { speed = 8, up = 0.4, grav = 9, life = 0.35, size = 0.06, stretch = 0.04, palette = null, spread = 0.2 } = {}) {
  const P = skillParticles(game.scene);
  const p = palette || palOf(color);
  const m = isHigh() ? n : Math.ceil(n * 0.5);
  for (let i = 0; i < m; i++) {
    randDir(dir, up);
    const sp = speed * (0.5 + Math.random() * 0.7);
    o.reset();
    o.drag = 1.6;
    o.acc = -grav;
    o.stretch = stretch;
    o.flicker = 0.3;
    P.emit(KIND.SPARK, x + dir[0] * spread, y + dir[1] * spread, z + dir[2] * spread, dir[0] * sp, dir[1] * sp, dir[2] * sp, life * (0.6 + Math.random() * 0.8), size, size * 0.6, p, o);
  }
}

/** 煙のかたまり（high だけ）。dark：黒っぽい煙（色の組の煙の色）、spread：広がる半径 */
export function smoke(game, x, y, z, color, n, { size = 0.9, grow = 2.2, life = 1.2, alpha = 0.4, rise = 0.6, spread = 0.6, speed = 1.2, palette = null, lit = 0.3 } = {}) {
  if (!isHigh()) return;
  const P = skillParticles(game.scene);
  const p = palette || palOf(color);
  for (let i = 0; i < n; i++) {
    randDir(dir, 0.3);
    o.reset();
    o.drag = 2;
    o.acc = rise;
    o.alpha = alpha * (0.7 + Math.random() * 0.3);
    o.lit = lit;
    o.fadeIn = 0.12;
    P.emit(KIND.SMOKE, x + dir[0] * spread, y + Math.abs(dir[1]) * spread * 0.5, z + dir[2] * spread, dir[0] * speed, Math.abs(dir[1]) * speed * 0.6 + 0.2, dir[2] * speed, life * (0.7 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.5), size * grow, p, o);
  }
}

/** 炎の粒を1つ（向き vx,vy,vz）。s0→s1 の大きさ */
export function flame(game, x, y, z, vx, vy, vz, life, s0, s1, palette, { acc = 1.5, drag = 2.5, alpha = 0.92, occl = 0.3, heat = 0.1, delay = 0 } = {}) {
  o.reset();
  o.acc = acc;
  o.drag = drag;
  o.alpha = alpha;
  o.occl = occl;
  o.heat = heat;
  o.delay = delay;
  o.spin = (Math.random() - 0.5) * 3;
  skillParticles(game.scene).emit(KIND.FIRE, x, y, z, vx, vy, vz, life, s0, s1, palette, o);
}

/** 光の粒を1つ（漂う光・残光） */
export function mote(game, x, y, z, vx, vy, vz, life, s0, s1, palette, { tile = 'soft', alpha = 0.9, fadeIn = 0.2, drag = 0.5, acc = 0, delay = 0 } = {}) {
  o.reset();
  o.tile = GLOW_TILE[tile] ?? GLOW_TILE.soft;
  o.alpha = alpha;
  o.fadeIn = fadeIn;
  o.drag = drag;
  o.acc = acc;
  o.delay = delay;
  skillParticles(game.scene).emit(KIND.GLOW, x, y, z, vx, vy, vz, life, s0, s1, palette, o);
}

/** 光の盾のドーム（半球）。戻り値 { mesh, mat, set(r, alpha, ripple) }。add() の mats に mat を入れて捨てる */
export function energyDome(color, r, { prism = 0, hot = null } = {}) {
  const n = Math.max(10, Math.round((Math.PI * 2 * r) / 0.7));
  const mat = shieldMaterial('dome', color, { hex: n, prism, fres: 2.2, fill: 0.03, hot });
  const mesh = quietly(() => new THREE.Mesh(domeGeo(), mat));
  mesh.frustumCulled = false;
  return {
    mesh,
    mat,
    set(rr, alpha, ripple = 2, squash = 1) {
      mesh.scale.set(rr, rr * squash, rr);
      mat.uniforms.uAlpha.value = alpha;
      mat.uniforms.uRipple.value = ripple;
    },
  };
}

/** 地面の光る輪（エリアの波紋と同じ板）。style：data/auras.js の形の値。戻り値 { group, mats, set(r, alpha, flash) } */
export function groundRing(color, r, style) {
  const { floor, wall } = floorMeshes(style, color, r, Math.random());
  const g = quietly(() => new THREE.Group());
  g.add(floor);
  if (wall) g.add(wall);
  const fu = floor.material.uniforms;
  const wu = wall?.material.uniforms;
  const mats = [floor.material];
  if (wall) mats.push(wall.material);
  return {
    group: g,
    mats,
    set(rr, alpha, flash = 0, wallH = null) {
      fu.uR.value = rr;
      fu.uExt.value = rr + 0.8;
      fu.uAlpha.value = alpha;
      fu.uFlash.value = flash;
      if (wu) {
        wu.uR.value = rr;
        wu.uAlpha.value = alpha;
        if (wallH !== null) wu.uH.value = wallH;
      }
    },
  };
}

/** 輪の見た目（模様の帯なし・縁は明るい・低い光の壁） */
export const RING_STYLE = {
  fill: 0.04, edge: 0.6, rim: 1.9, back: 0.18, dark: 0, pat: 'none', pp: [1, 0, 0, 0], rune: 'ward', runeA: 0, spin: 0, flick: 0,
  wall: 0.6, wallA: 0.6, wallV: 0.8, base: 0xffffff, tint: 1, hot: 0xffffff,
};
/** 守りの輪（六角の網と盾の模様の帯） */
export const WARD_RING = {
  fill: 0.05, edge: 0.45, rim: 1.7, back: 0.2, dark: 0, pat: 'hex', pp: [0.8, 0.05, 0.4, 0], rune: 'ward', runeA: 0.95, spin: 0.6, flick: 0,
  wall: 0.5, wallA: 0.55, wallV: 0.5, base: 0x4ea6ff, tint: 0.55, hot: 0xe2f2ff,
};
/** 回復の輪（外へ広がる波紋と十字の帯） */
export const HEAL_RING = {
  fill: 0.06, edge: 0.6, rim: 1.8, back: 0.2, dark: 0, pat: 'ripple', pp: [1.6, 1.4, 0.35, 0], rune: 'heal', runeA: 0.9, spin: 0.7, flick: 0,
  wall: 0.6, wallA: 0.6, wallV: 0.6, base: 0x6ff0a0, tint: 0.5, hot: 0xf4fff0,
};
/** 音の輪（音符の帯） */
export const TEMPO_RING = {
  fill: 0.04, edge: 0.5, rim: 1.7, back: 0.18, dark: 0, pat: 'none', pp: [1, 0, 0, 0], rune: 'tempo', runeA: 0.9, spin: 1.2, flick: 0,
  wall: 0.55, wallA: 0.55, wallV: 0.8, base: 0xff7eb6, tint: 0.6, hot: 0xfff0f6,
};

let softTex = null;
/** やわらかい丸い光（中心が明るく、ふちへ消える）。スプライト用。1枚だけ作る */
export function softTexture() {
  if (softTex) return softTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  softTex = quietly(() => new THREE.CanvasTexture(cv));
  softTex.colorSpace = THREE.SRGBColorSpace;
  return softTex;
}

/** 速い筋（拳の残像・弾の筋）：伸びる火花1つ＋先の光。from から速さ v で dir 方向へ life 秒 */
export function streakShot(game, x, y, z, dx, dz, speed, life, color, size = 0.3, palette = null) {
  const P = skillParticles(game.scene);
  const p = palette || palOf(color);
  o.reset();
  o.stretch = 0.045;
  o.alpha = 1;
  P.emit(KIND.SPARK, x, y, z, dx * speed, 0, dz * speed, life, size * 0.55, size * 0.4, p, o);
  o.reset();
  o.tile = GLOW_TILE.soft;
  o.alpha = 0.9;
  o.pull = 0.3;
  P.emit(KIND.GLOW, x, y, z, dx * speed, 0, dz * speed, life, size * 1.6, size * 2.2, p, o);
}
