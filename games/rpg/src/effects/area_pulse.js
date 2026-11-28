// 範囲回復・範囲強化を使った瞬間・エリアを置いた瞬間の波紋：縁が中心から広がって光り、光の壁が立って消える
// 地面の板と壁は effects/area_floor.js と同じシェーダ（新しいシェーダを作らない）。使い終わった波紋は使い回す
import * as THREE from 'three';
import { floorMeshes } from './area_floor.js';
import { PULSE } from '../data/auras.js';
import { quietly } from './core_rng.js';

/** 波紋の見た目（塗りは縁の近くだけ、縁の線は明るく、模様の帯なし） */
const PULSE_STYLE = {
  fill: 0.05, edge: 0.75, rim: 2.2, dark: 0, pat: 'none', pp: [1, 0, 0, 0], rune: 'heal', runeA: 0, spin: 0, flick: 0,
  wall: 1.25, wallA: 0.85, wallV: 0.9, base: 0xffffff, tint: 1, hot: 0xffffff,
};
const WHITE = new THREE.Color(0xffffff);
const ease = (k) => 1 - (1 - k) * (1 - k);

export function createPulses(root) {
  const pool = [];
  const live = [];

  function make() {
    const { floor, wall } = floorMeshes(PULSE_STYLE, 0xffffff, 1, 0);
    const g = quietly(() => new THREE.Group());
    g.add(floor, wall);
    return { g, floor, wall, fu: floor.material.uniforms, wu: wall.material.uniforms };
  }

  return {
    /** (x,z) から半径 r まで広がる波紋。power：明るさの倍率 */
    add(x, z, r, color = 0xffffff, power = 1) {
      const s = pool.pop() || make();
      s.fu.uColor.value.set(color);
      s.fu.uHot.value.set(color).lerp(WHITE, 0.65);
      s.wu.uColor.value.set(color);
      s.wu.uHot.value.set(color).lerp(WHITE, 0.6);
      s.r = Math.max(0.5, r);
      s.t = 0;
      s.power = power;
      s.g.position.set(x, 0, z);
      s.g.visible = true;
      root.add(s.g);
      live.push(s);
      this.tick(s, 0);
    },
    tick(s, dt) {
      s.t += dt;
      const k = Math.min(1, s.t / PULSE.grow);
      const e = ease(k);
      const rr = Math.max(0.3, s.r * e);
      const fade = s.t < PULSE.grow ? 1 : Math.max(0, 1 - (s.t - PULSE.grow) / PULSE.hold);
      s.fu.uR.value = rr;
      s.fu.uExt.value = rr + 0.8;
      s.fu.uAlpha.value = fade * s.power;
      s.fu.uFlash.value = (1 - k) * 0.6;
      s.wu.uR.value = rr;
      s.wu.uH.value = 1.25 * (1 - k * 0.45) * (0.6 + 0.4 * fade);
      s.wu.uAlpha.value = fade * s.power * (1 - k * 0.3);
      return fade > 0;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i];
        if (!this.tick(s, dt)) {
          root.remove(s.g);
          live.splice(i, 1);
          if (pool.length < 6) pool.push(s);
          else {
            s.floor.material.dispose();
            s.wall.material.dispose();
          }
        }
      }
    },
    clear() {
      for (const s of live) {
        root.remove(s.g);
        if (pool.length < 6) pool.push(s);
        else {
          s.floor.material.dispose();
          s.wall.material.dispose();
        }
      }
      live.length = 0;
    },
  };
}
