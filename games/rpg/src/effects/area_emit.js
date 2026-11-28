// 設置エリア・常時オーラから湧く粒（GPU の粒の仕組み effects/skill_particles.js に出すだけ。描画は全部で1回）
//   出す数は「1秒あたりの数 × 経過秒」（フレームごとの確率にしない。fps に関係なく同じ量になる）
//   エリアの広さ（半径の2乗）に合わせて数を増やし、上限をかける。画質 low は数を減らし、煙（下を隠す大きな粒）は出さない
// 種類（data/auras.js の emit）：
//   motes 昇る光の粒 / holy 金の粒＋昇る光の筋 / leaf 緑の光 / water 泡 / rise 縁から昇る火花 / glint ドームのきらめき
//   fire 炎・火の粉・煙 / storm 火花のはじけ / frost 冷気のもや・きらめき / poison 泡・毒のもや
//   gravity 縁から吸い込まれる筋 / shadow 黒いもや / blade 金属のきらめき / notes まばらな光
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';
import { mixColor } from './area_floor.js';
import * as THREE from 'three';

const o = scratchOpt();
const pals = new Map();
const _m = new THREE.Color();
/** 色の組（熱い・まん中・冷めた・煙）を作って使い回す */
function palette(key, hot, mid, cool, smoke = cool) {
  let p = pals.get(key);
  if (!p) pals.set(key, (p = makePalette(hot, mid, cool, smoke)));
  return p;
}
const R = Math.random;
const TAU = Math.PI * 2;

/** 円の中のでたらめな点（面積で一様）。out = [x, z] */
function inDisc(out, x, z, r, k = 0.95) {
  const a = R() * TAU;
  const rr = Math.sqrt(R()) * r * k;
  out[0] = x + Math.sin(a) * rr;
  out[1] = z + Math.cos(a) * rr;
  return a;
}
const pt = [0, 0];

/**
 * 種類ごとの「流れ」の一覧を作る。各流れ = [1秒あたりの数（広さ1あたり）, 1つ出す関数(P, x, z, r)]
 * main：系統の色、color：技の色
 */
function streams(kind, st, color) {
  const main = mixColor(_m, st.base, color, st.tint).getHex();
  const hi = isHigh();
  const sty = fxStyle(color);
  switch (kind) {
    case 'motes':
    case 'holy':
    case 'notes': {
      const pal = palette(`m${main}`, st.hot, main, new THREE.Color(main).multiplyScalar(0.35).getHex());
      const list = [
        [kind === 'notes' ? 1.6 : 7, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.soft;
          o.alpha = 0.9;
          o.fadeIn = 0.25;
          o.drag = 0.2;
          P.emit(KIND.GLOW, pt[0], 0.15 + R() * 0.3, pt[1], (R() - 0.5) * 0.2, 0.5 + R() * 0.55, (R() - 0.5) * 0.2, 1.5 + R() * 0.9, 0.15 + R() * 0.1, 0.04, pal, o);
        }],
        [kind === 'notes' ? 0.5 : 2, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.star;
          o.alpha = 0.9;
          o.fadeIn = 0.3;
          o.rot = R() * TAU;
          o.spin = 0;
          P.emit(KIND.GLOW, pt[0], 0.3 + R() * 1.2, pt[1], 0, 0.25, 0, 0.5 + R() * 0.4, 0.32, 0.05, pal, o);
        }],
      ];
      if (hi && kind !== 'notes') {
        // 縁で光って昇る細い火花（境目をはっきりさせる）
        list.push([4, (P, x, z, r) => {
          const a = R() * TAU;
          o.reset();
          o.stretch = 0.05;
          o.flicker = 0.5;
          o.alpha = 0.9;
          o.drag = 0.4;
          P.emit(KIND.SPARK, x + Math.sin(a) * r * 0.985, 0.08, z + Math.cos(a) * r * 0.985, 0, 0.8 + R() * 0.7, 0, 0.55 + R() * 0.4, 0.04, 0.025, pal, o);
        }]);
      }
      if (kind === 'holy') {
        list.push([4.5, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.9);
          o.reset();
          o.stretch = 0.1;
          o.alpha = 0.95;
          o.drag = 0.3;
          P.emit(KIND.SPARK, pt[0], 0.1, pt[1], 0, 3 + R() * 2.5, 0, 0.35 + R() * 0.25, 0.05, 0.03, pal, o);
        }]);
      }
      return list;
    }
    case 'leaf': {
      const pal = palette(`l${main}`, 0xf4ffd6, main, 0x2e5d12);
      return [
        [6, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.wisp;
          o.alpha = 0.85;
          o.fadeIn = 0.25;
          o.drag = 0.3;
          o.spin = (R() - 0.5) * 3;
          P.emit(KIND.GLOW, pt[0], 0.2, pt[1], (R() - 0.5) * 0.8, 0.35 + R() * 0.45, (R() - 0.5) * 0.8, 1.8 + R() * 0.8, 0.22, 0.08, pal, o);
        }],
        [3, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.flicker = 1;
          o.stretch = 0.01;
          P.emit(KIND.SPARK, pt[0], 0.2 + R() * 0.8, pt[1], 0, 0.3, 0, 0.6 + R() * 0.5, 0.045, 0.03, pal, o);
        }],
      ];
    }
    case 'water': {
      const pal = palette(`w${main}`, 0xf2fdff, main, 0x0b3d66);
      return [
        [6, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.ring;
          o.alpha = 0.8;
          o.fadeIn = 0.2;
          P.emit(KIND.GLOW, pt[0], 0.1, pt[1], (R() - 0.5) * 0.1, 0.45 + R() * 0.4, (R() - 0.5) * 0.1, 1.0 + R() * 0.6, 0.07, 0.15, pal, o);
        }],
        [4, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.soft;
          o.alpha = 0.8;
          o.fadeIn = 0.25;
          P.emit(KIND.GLOW, pt[0], 0.15, pt[1], 0, 0.5 + R() * 0.4, 0, 1.4 + R() * 0.6, 0.16, 0.04, pal, o);
        }],
      ];
    }
    case 'rise': {
      const pal = palette(`r${main}`, st.hot, main, new THREE.Color(main).multiplyScalar(0.3).getHex());
      return [
        [10, (P, x, z, r) => {
          const a = R() * TAU;
          const rr = r * (0.8 + R() * 0.17);
          o.reset();
          o.stretch = 0.06;
          o.alpha = 0.95;
          o.flicker = 0.3;
          o.drag = 0.5;
          P.emit(KIND.SPARK, x + Math.sin(a) * rr, 0.08, z + Math.cos(a) * rr, 0, 2.2 + R() * 1.6, 0, 0.5 + R() * 0.35, 0.05, 0.03, pal, o);
        }],
        [3, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.8);
          o.reset();
          o.tile = GLOW_TILE.soft;
          o.alpha = 0.8;
          o.fadeIn = 0.25;
          P.emit(KIND.GLOW, pt[0], 0.2, pt[1], 0, 0.7 + R() * 0.5, 0, 1.2 + R() * 0.6, 0.18, 0.05, pal, o);
        }],
      ];
    }
    case 'glint': {
      const pal = palette(`g${main}`, 0xffffff, main, new THREE.Color(main).multiplyScalar(0.4).getHex());
      return [
        [7, (P, x, z, r) => {
          // ドームの面の上できらっと光る
          const a = R() * TAU;
          const el = Math.acos(R() * 0.92);
          const s = Math.sin(el);
          o.reset();
          o.tile = GLOW_TILE.star;
          o.alpha = 0.9;
          o.fadeIn = 0.3;
          o.rot = R() * TAU;
          o.spin = 0;
          P.emit(KIND.GLOW, x + Math.sin(a) * s * r, Math.cos(el) * r * 0.92, z + Math.cos(a) * s * r, 0, 0, 0, 0.35 + R() * 0.25, 0.28 + R() * 0.12, 0.05, pal, o);
        }],
      ];
    }
    case 'fire': {
      const pal = sty.theme === 'fire' ? sty.pal : fxStyle(0xff5722).pal;
      const list = [
        [24, (P, x, z, r) => {
          // 細く背の高い炎の舌（地面から立ち上がる）
          inDisc(pt, x, z, r, 0.9);
          const s = Math.min(1, 0.45 + r * 0.15);
          o.reset();
          o.drag = 1.4;
          o.acc = 3.2;
          o.alpha = 0.92;
          o.occl = 0.3;
          o.heat = 0.12;
          o.spin = (R() - 0.5) * 1.5;
          P.emit(KIND.FIRE, pt[0], 0.1, pt[1], (R() - 0.5) * 0.3, 1.0 + R() * 0.9, (R() - 0.5) * 0.3, 0.38 + R() * 0.3, (0.17 + R() * 0.1) * s, (0.36 + R() * 0.22) * s, pal, o);
        }],
        [8, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.9);
          o.reset();
          o.drag = 0.8;
          o.acc = 0.4;
          o.stretch = 0.02;
          o.flicker = 1;
          P.emit(KIND.SPARK, pt[0], 0.3, pt[1], (R() - 0.5) * 1.2, 1.5 + R() * 1.6, (R() - 0.5) * 1.2, 0.8 + R() * 0.7, 0.055, 0.035, pal, o);
        }],
      ];
      if (hi) {
        list.push([2.2, (P, x, z, r) => {
          // 炎の上から昇る黒っぽい煙（火に照らされるのは生まれたてだけ）
          inDisc(pt, x, z, r, 0.8);
          o.reset();
          o.drag = 0.6;
          o.acc = 0.5;
          o.alpha = 0.2;
          o.lit = 0.22;
          o.fadeIn = 0.15;
          P.emit(KIND.SMOKE, pt[0], 1.2, pt[1], (R() - 0.5) * 0.3, 0.8 + R() * 0.3, (R() - 0.5) * 0.3, 1.5 + R() * 0.7, 0.5, 1.5 + R() * 0.4, pal, o);
        }]);
      }
      return list;
    }
    case 'storm': {
      const pal = palette(`s${main}`, 0xffffff, main, 0x1a3c8c);
      const list = [
        [5, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.92);
          const n = 3 + Math.floor(R() * 3);
          for (let i = 0; i < n; i++) {
            const a = R() * TAU;
            const sp = 3 + R() * 4;
            o.reset();
            o.drag = 2;
            o.acc = -12;
            o.stretch = 0.035;
            o.flicker = 0.4;
            P.emit(KIND.SPARK, pt[0], 0.12, pt[1], Math.sin(a) * sp, 1 + R() * 3, Math.cos(a) * sp, 0.12 + R() * 0.13, 0.05, 0.03, pal, o);
          }
          o.reset();
          o.tile = GLOW_TILE.star;
          o.alpha = 0.9;
          o.pull = 0.2;
          o.rot = R() * TAU;
          o.spin = 0;
          P.emit(KIND.GLOW, pt[0], 0.25, pt[1], 0, 0, 0, 0.09, 0.5, 0.8, pal, o);
        }],
      ];
      if (hi) {
        list.push([3, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.9);
          o.reset();
          o.tile = GLOW_TILE.soft;
          o.alpha = 0.45;
          P.emit(KIND.GLOW, pt[0], 0.1, pt[1], 0, 0, 0, 0.14, 1.0, 0.5, pal, o);
        }]);
      }
      return list;
    }
    case 'frost': {
      const pal = palette(`f${main}`, 0xffffff, main, 0x0d3a70, 0xe6f6ff);
      const list = [
        [6, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.flicker = 1;
          o.stretch = 0;
          P.emit(KIND.SPARK, pt[0], 0.08 + R() * 0.5, pt[1], 0, 0.1, 0, 0.45 + R() * 0.5, 0.05, 0.03, pal, o);
        }],
        [2, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.tile = GLOW_TILE.star;
          o.alpha = 0.9;
          o.rot = R() * TAU;
          o.spin = 0;
          P.emit(KIND.GLOW, pt[0], 0.15 + R() * 0.4, pt[1], 0, 0, 0, 0.3, 0.36, 0.05, pal, o);
        }],
      ];
      list.push([hi ? 3.6 : 1.2, (P, x, z, r) => {
        const a = inDisc(pt, x, z, r, 0.85);
        o.reset();
        o.drag = 0.5;
        o.acc = 0.05;
        o.alpha = hi ? 0.2 : 0.14;
        o.lit = 0;
        o.fadeIn = 0.2;
        const sp = 0.15 + R() * 0.2;
        P.emit(KIND.SMOKE, pt[0], 0.15, pt[1], Math.sin(a) * sp, 0.05 + R() * 0.1, Math.cos(a) * sp, 1.8 + R() * 1.0, 0.7, 1.9, pal, o);
      }]);
      return list;
    }
    case 'poison': {
      const pal = palette(`p${main}`, 0xf4ffc8, main, 0x1d4a0a, 0x4f7a1c);
      const list = [
        [7, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.9);
          o.reset();
          o.tile = GLOW_TILE.ring;
          o.alpha = 0.9;
          o.fadeIn = 0.25;
          P.emit(KIND.GLOW, pt[0], 0.07, pt[1], 0, 0.08, 0, 0.5 + R() * 0.4, 0.05, 0.22, pal, o);
        }],
      ];
      if (hi) {
        list.push([2.5, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.85);
          o.reset();
          o.drag = 0.5;
          o.acc = 0.15;
          o.alpha = 0.22;
          o.lit = 0.3;
          o.fadeIn = 0.15;
          P.emit(KIND.SMOKE, pt[0], 0.3, pt[1], (R() - 0.5) * 0.3, 0.25 + R() * 0.2, (R() - 0.5) * 0.3, 1.5 + R() * 0.7, 0.5, 1.4, pal, o);
        }]);
      }
      return list;
    }
    case 'gravity': {
      const pal = palette(`v${main}`, st.hot, main, 0x14052e, 0x120a20);
      const list = [
        [14, (P, x, z, r) => {
          const a = R() * TAU;
          const rr = r * (0.85 + R() * 0.15);
          const life = 0.55 + R() * 0.3;
          const sp = rr / life;
          const sx = -Math.sin(a);
          const sz = -Math.cos(a);
          o.reset();
          o.stretch = 0.07;
          o.alpha = 0.9;
          P.emit(KIND.SPARK, x + Math.sin(a) * rr, 0.1 + R() * 0.5, z + Math.cos(a) * rr, (sx - sz * 0.35) * sp, 0, (sz + sx * 0.35) * sp, life, 0.05, 0.02, pal, o);
        }],
        [2.5, (P, x, z, r) => {
          o.reset();
          o.tile = GLOW_TILE.soft;
          o.alpha = 0.6;
          P.emit(KIND.GLOW, x, 0.3, z, 0, 0, 0, 0.6, r * 0.22, r * 0.04, pal, o);
        }],
      ];
      if (hi) {
        list.push([3, (P, x, z, r) => {
          const a = R() * TAU;
          const rr = r * (0.7 + R() * 0.25);
          o.reset();
          o.drag = 0.3;
          o.alpha = 0.3;
          o.lit = 0;
          o.fadeIn = 0.2;
          P.emit(KIND.SMOKE, x + Math.sin(a) * rr, 0.25, z + Math.cos(a) * rr, -Math.sin(a) * rr * 0.45, 0.05, -Math.cos(a) * rr * 0.45, 1.2 + R() * 0.5, 0.9, 0.4, pal, o);
        }]);
      }
      return list;
    }
    case 'shadow': {
      const pal = palette(`h${main}`, st.hot, main, 0x12081f, 0x0d0716);
      const list = [
        [2.5, (P, x, z, r) => {
          inDisc(pt, x, z, r, 0.9);
          o.reset();
          o.tile = GLOW_TILE.wisp;
          o.alpha = 0.7;
          o.fadeIn = 0.3;
          P.emit(KIND.GLOW, pt[0], 0.2, pt[1], 0, 0.4 + R() * 0.3, 0, 1.2 + R() * 0.6, 0.3, 0.12, pal, o);
        }],
      ];
      list.push([hi ? 4 : 1.5, (P, x, z, r) => {
        inDisc(pt, x, z, r, 0.9);
        o.reset();
        o.drag = 0.4;
        o.acc = 0.2;
        o.alpha = 0.34;
        o.lit = 0;
        o.fadeIn = 0.2;
        P.emit(KIND.SMOKE, pt[0], 0.15, pt[1], 0, 0.3 + R() * 0.25, 0, 1.6 + R() * 0.8, 0.5, 1.3, pal, o);
      }]);
      return list;
    }
    case 'blade': {
      const pal = palette(`b${main}`, 0xffffff, main, 0x37474f);
      return [
        [6, (P, x, z, r) => {
          inDisc(pt, x, z, r);
          o.reset();
          o.flicker = 1;
          o.stretch = 0;
          P.emit(KIND.SPARK, pt[0], 0.06 + R() * 0.2, pt[1], 0, 0, 0, 0.2 + R() * 0.25, 0.07, 0.03, pal, o);
        }],
      ];
    }
    default:
      return null;
  }
}

/**
 * エリアの粒を出す係を作る。kind：data/auras.js の emit、st：系統、color：技の色、dim：数の倍率（常時オーラは控えめ）
 * 戻り値の tick(dt, x, z, r, k)：k は強さ 0..1（出てくる途中・消える途中）
 */
export function zoneEmitter(game, kind, st, color, dim = 1) {
  const list = streams(kind, st, color);
  if (!list) return null;
  const acc = new Float32Array(list.length);
  for (let i = 0; i < acc.length; i++) acc[i] = Math.random();
  return {
    tick(dt, x, z, r, k = 1) {
      if (dt <= 0 || k <= 0) return;
      const P = skillParticles(game.scene);
      const area = Math.min(2.6, Math.max(0.3, (r * r) / 16));
      const q = (isHigh() ? 1 : 0.45) * dim * k * area;
      for (let i = 0; i < list.length; i++) {
        acc[i] += list[i][0] * q * Math.min(dt, 0.1);
        let n = 0;
        while (acc[i] >= 1 && n < 6) {
          acc[i] -= 1;
          n++;
          list[i][1](P, x, z, r);
        }
        if (acc[i] > 1) acc[i] = 1;
      }
    },
  };
}
