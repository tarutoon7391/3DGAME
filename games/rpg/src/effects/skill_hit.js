// 当たったときの光（skillFx.hit の中身）：十字の閃光とやわらかい光、撃った人の側へ飛び散る火花。会心は金色の輪が広がる
//   粒は skill_particles.js（材質を毎回作らない。描画は粒全部で1回）。光は相手の体に隠れないようカメラ側へ寄せて描く
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';

const o = scratchOpt();
const dir = [0, 0, 0];

/** HIT：data/skillfx.js の { size, critSize, critColor } */
export function createHitFx(game, HIT) {
  return function hit(target, color, crit, from = null) {
    const P = skillParticles(game.scene);
    const st = fxStyle(crit ? HIT.critColor : color);
    const pal = st.pal;
    const y = (target.hpY ?? 2) * 0.55;
    let nx = 0;
    let nz = 0;
    if (from?.pos) {
      const dx = from.pos.x - target.pos.x;
      const dz = from.pos.z - target.pos.z;
      const len = Math.hypot(dx, dz) || 1;
      nx = dx / len;
      nz = dz / len;
    }
    const r = (target.radius || 0.8) * 0.9;
    const x = target.pos.x + nx * r + (Math.random() - 0.5) * 0.5;
    const yy = y + (Math.random() - 0.5) * 0.6;
    const z = target.pos.z + nz * r + (Math.random() - 0.5) * 0.5;
    const size = crit ? HIT.critSize : HIT.size;
    // 十字の閃光
    o.reset();
    o.tile = GLOW_TILE.star;
    o.alpha = 1;
    o.pull = 0.9;
    P.emit(KIND.GLOW, x, yy, z, 0, 0, 0, crit ? 0.24 : 0.16, size * 0.55, size * 1.2, pal, o);
    // まわりのやわらかい光
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.5;
    o.rot = 0;
    P.emit(KIND.GLOW, x, yy, z, 0, 0, 0, 0.12, size * 0.9, size * 1.5, pal, o);
    if (crit) {
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.85;
      P.emit(KIND.GLOW, x, yy, z, 0, 0, 0, 0.26, size * 0.35, size * 2.1, pal, o);
    }
    // 火花：撃った人の側（手前）と上へ飛び散る
    const n = isHigh() ? (crit ? 10 : 5) : crit ? 4 : 2;
    for (let i = 0; i < n; i++) {
      randDir(dir, 0.45);
      const sp = 4 + Math.random() * (crit ? 7 : 5);
      o.reset();
      o.drag = 3;
      o.acc = -8;
      o.stretch = 0.04;
      o.flicker = 0.4;
      const s = (crit ? 0.06 : 0.045) + Math.random() * 0.02;
      P.emit(KIND.SPARK, x, yy, z, (dir[0] + nx * 0.8) * sp, dir[1] * sp, (dir[2] + nz * 0.8) * sp, 0.18 + Math.random() * 0.18, s, s * 0.6, pal, o);
    }
  };
}
