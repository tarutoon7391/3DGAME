// 当たったときの光（skillFx.hit の中身）
//   弾が当たったとき：当たった弾（effects/shot_track.js の記録から探す）の系統の当たり方（effects/shot_impact.js）
//     例：銃＝熱い金属の火花と土ぼこり、矢＝木片と羽根、氷＝砕ける、稲妻＝火花と短い稲妻、聖＝光の輪、闇＝吸い込まれる
//   弾が見つからない遠距離職の技：その職業の通常弾の系統（雷術士の落雷なら稲妻、氷結術士なら氷）
//   近接の職業：十字の閃光とやわらかい光、撃った人の側へ飛び散る火花
//   会心は金色の輪が広がる。粒は skill_particles.js（材質を毎回作らない。描画は粒全部で1回）。光は相手の体に隠れないようカメラ側へ寄せて描く
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';
import { shotCtx, FL, S, NF } from './shot_track.js';
import { jobProfile } from './shot_family.js';
import { createImpacts, impactScale } from './shot_impact.js';

const o = scratchOpt();
const dir = [0, 0, 0];

/** HIT：data/skillfx.js の { size, critSize, critColor } */
export function createHitFx(game, HIT) {
  shotCtx.game = game; // 弾の演出（effects/shot_fx.js）がゲームの時計・プレイヤー・壁を読む
  const imp = createImpacts(game);
  shotCtx.impacts = imp;
  const found = { buf: null, i: -1, d: 0 };

  /** 近接などの当たり（前からの十字の閃光と火花） */
  function generic(x, yy, z, nx, nz, color, crit) {
    const P = skillParticles(game.scene);
    const pal = fxStyle(crit ? HIT.critColor : color).pal;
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
  }

  /** 会心の金色の輪 */
  function critRing(x, yy, z) {
    const pal = fxStyle(HIT.critColor).pal;
    o.reset();
    o.tile = GLOW_TILE.ring;
    o.alpha = 0.85;
    o.pull = 0.9;
    o.rot = 0;
    skillParticles(game.scene).emit(KIND.GLOW, x, yy, z, 0, 0, 0, 0.26, HIT.critSize * 0.35, HIT.critSize * 2.1, pal, o);
  }

  return function hit(target, color, crit, from = null) {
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
    color >>>= 0;
    // 当たった弾を探す（このフレームに消える弾も前のフレームの記録に残っている）
    const T = shotCtx.player;
    if (T && T.findNear(target.pos.x, target.pos.z, target.radius || 0.8, color, found)) {
      const b = found.buf;
      const pr = b.prof[found.i];
      b.flags[found.i] |= FL.HIT; // 消えたときにもう一度当たりの演出を出さない
      // 弾の来た向き（撃った人が動いていても、弾の進む向きから跳ね返す）
      const yaw = b.f[found.i * NF + S.YAW];
      // 爆発する弾（hit が none）は爆発の演出（skillFx.explosion）にまかせる
      if (pr && pr.p.hit !== 'none') imp.impact(pr.p.hit, x, yy, z, -Math.sin(yaw), -Math.cos(yaw), color, crit, impactScale(b.f[found.i * NF + S.SIZE]), pr.p.hg);
    } else {
      const jp = from?.job ? jobProfile(from.job, from.jobId) : null;
      if (jp && jp.p.hit !== 'none') imp.impact(jp.p.hit, x, yy, z, nx, nz, color, crit, 1, jp.p.hg);
      else generic(x, yy, z, nx, nz, color, crit);
    }
    if (crit) critRing(x, yy, z);
  };
}
