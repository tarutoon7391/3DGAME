// プレイヤーの弾の演出（系統ごと。effects/shot_family.js の型で全職業に一度に効く）
//   shotmodel.js のプレイヤーの描き係が begin()・add()・end() から呼ぶ（敵の弾は通らない）
//   撃った瞬間：銃口の火・魔法の光など（shot_fire.js）／飛んでいる間：光の筋・色の尾・光の輪・まわりの稲妻・残る煙の筋・粒の尾・きらめき・舞う物・記号の目印
//   消えた瞬間：光の筋が薄れて消える・壁や（ほかの人の弾が）敵に当たったら当たりの演出・届かずに消えた魔法は小さく弾ける
//   時間はゲームの時計（弾の記録 shot_track.js）。粒・記号は「1秒あたり何個」× 経過時間で出す
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE, makePalette } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';
import { shotRibbons, linCol } from './shot_ribbon.js';
import { shotDebris } from './shot_debris.js';
import { shotGlyphs } from './shot_glyph.js';
import { trailMark, flareMark } from './shot_marks.js';
import { createShotTracker, shotCtx, S, NF, FL } from './shot_track.js';
import { shotProfile, glowHex } from './shot_family.js';
import { trailFn } from './skill_trails.js';
import { createLaunch } from './shot_fire.js';
import { impactScale } from './shot_impact.js';
import { clamp, darkCol, tracerCol, tintOf, findOwner, nearTarget, drawArcs } from './shot_fxlib.js';
import { MUZZLE_FAMILY } from './area_muzzle.js';
import { GUN_JOBS } from '../data/skillvis.js';
import { WEAPONS } from '../weaponmodel.js';

/**
 * その職業の「撃った瞬間の光・薬莢」を skillFx.muzzle（skillfx_g.js → area_muzzle.js）が出すか。
 * jobs.js は撃つたびに skillFx.muzzle を呼ぶので、ここでも出すと同じ瞬間に2重になる。判定は skillfx_g.js の muzzle と同じ
 */
const muzzled = new Map();
function hasMuzzle(jobId) {
  if (!jobId) return false;
  let v = muzzled.get(jobId);
  if (v === undefined) {
    v = !!(MUZZLE_FAMILY[jobId] || WEAPONS[jobId]?.muzzle || GUN_JOBS.includes(jobId));
    muzzled.set(jobId, v);
  }
  return v;
}

const o = scratchOpt();
/** 投げ物のきらめき：金属の白い光 */
const GLINT = makePalette(0xffffff, 0xf4f8ff, 0x9ab0c8);
const SMOKE_COL = [0.62, 0.6, 0.57]; // 残る煙の筋（線形の明るい灰色）

export function createShotFx(scene, max) {
  const T = createShotTracker(max);
  shotCtx.player = T;
  const R = shotRibbons(scene);
  const D = shotDebris(scene);
  const G = shotGlyphs(scene);
  const { launch } = createLaunch(scene);
  let lastWorld = null;

  /** 撃った瞬間：発射点・銃口・撃った人を決めて、撃った瞬間の演出を出す */
  function start(c, i, b, pr, x, y, z, fx, fz, color) {
    const f = c.f;
    const P = pr.p;
    c.flags[i] |= FL.INIT;
    const owner = findOwner(x, z, fx, fz);
    const age = f[b + S.AGE];
    let sx;
    let sz;
    if (owner) {
      sx = owner.pos.x + fx * 0.8;
      sz = owner.pos.z + fz * 0.8;
    } else {
      const back = Math.min(age * 25, 1);
      sx = x - fx * back;
      sz = z - fz * back;
    }
    f[b + S.SX] = sx;
    f[b + S.SY] = y;
    f[b + S.SZ] = sz;
    const d0 = Math.hypot(x - sx, z - sz);
    f[b + S.DIST] = d0;
    if (owner && age > 1e-4) {
      const sp = clamp(d0 / age, 1, 120);
      f[b + S.VX] = fx * sp;
      f[b + S.VZ] = fz * sp;
      f[b + S.SPEED] = sp;
    }
    const own = !!owner?.hideBody; // 一人称の自分：手元の銃口は viewmodel が光らせる
    let mx = sx;
    let my = y;
    let mz = sz;
    if (owner && !own) {
      const rx = -fz;
      const rz = fx;
      const gunish = P.fam === 'gun' || P.fire === 'gun' || P.fire === 'blast';
      const fwd = gunish ? 0.95 : 0.75;
      const side = gunish ? 0.3 : 0.25;
      mx = owner.pos.x + fx * fwd + rx * side;
      my = gunish ? 1.3 : 1.25;
      mz = owner.pos.z + fz * fwd + rz * side;
      c.flags[i] |= FL.MUZZLE;
    }
    f[b + S.AX] = mx;
    f[b + S.AY] = my;
    f[b + S.AZ] = mz;
    // 残る煙の筋は銃口から（一人称の自分はカメラの前を汚さないよう 3m 先から）
    f[b + S.LX] = own ? sx + fx * 3 : mx;
    f[b + S.LY] = own ? y : my;
    f[b + S.LZ] = own ? sz + fz * 3 : mz;
    c.owner[i] = owner;
    if (own) c.flags[i] |= FL.OWN_FPS;
    else if (P.fire && P.fire !== 'none' && P.fire !== 'throw' && !hasMuzzle(owner?.jobId)) launch(P.fire, mx, my, mz, fx, fz, color, P.fs ?? 1, P.shell || 0);
  }

  /** 光の筋の端（尾）を求める（out に入れる）。撃ってすぐは銃口から伸びる */
  const tail = [0, 0, 0];
  function tracerTail(f, b, flags, x, y, z, fx, fz, len) {
    const trav = f[b + S.DIST];
    const Lt = Math.min(len, trav);
    tail[0] = x - fx * Lt;
    tail[1] = y;
    tail[2] = z - fz * Lt;
    if (flags & FL.MUZZLE) {
      const m = Math.max(0, 1 - trav / len);
      tail[0] += (f[b + S.AX] - f[b + S.SX]) * m;
      tail[1] += (f[b + S.AY] - f[b + S.SY]) * m;
      tail[2] += (f[b + S.AZ] - f[b + S.SZ]) * m;
    }
    return tail;
  }

  /**
   * 弾1つ（毎フレーム）。name：形、lid：形の番号、size：形の倍率込みの大きさ、lookTrail：形に書いた尾（元の指定）
   * 戻り値：記録の番号（残像に使う。記録しきれないときは -1）
   */
  function add(name, lid, x, y, z, yaw, age, size, color, lookTrail) {
    const i = T.add(lid, color, size, x, y, z, yaw, age);
    if (i < 0) return -1;
    const c = T.cur;
    const f = c.f;
    const b = i * NF;
    const st = T.st;
    const dt = st.dt;
    let pr = c.prof[i];
    if (!pr) {
      pr = shotProfile(name, color);
      c.prof[i] = pr;
    }
    const P = pr.p;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (!(c.flags[i] & FL.INIT)) {
      if (c.flags[i] & FL.NEW) start(c, i, b, pr, x, y, z, fx, fz, color);
      else {
        // 記録が途切れた弾：今の位置から始める（撃った瞬間の演出は出さない）
        c.flags[i] |= FL.INIT;
        f[b + S.SX] = f[b + S.AX] = f[b + S.LX] = x;
        f[b + S.SY] = f[b + S.AY] = f[b + S.LY] = y;
        f[b + S.SZ] = f[b + S.AZ] = f[b + S.LZ] = z;
      }
    } else f[b + S.DIST] += Math.hypot(x - f[b + S.PX], z - f[b + S.PZ]);
    const hi = isHigh();
    const sw = clamp(Math.sqrt(size / 0.16), 0.8, 1.45); // 筋の太さの倍率
    const sm = clamp(size / 0.3, 0.7, 2); // 尾・光の輪・記号の倍率（魔法）
    const near = c.flags[i] & FL.OWN_FPS && f[b + S.DIST] < 2; // 一人称の自分の弾の撃ってすぐ（カメラの前を汚さない）

    // ---- 光の筋（銃・弓・投げ物） ----
    if (P.tr) {
      const tr = P.tr;
      const w = tr[1] * sw;
      const t = tracerTail(f, b, c.flags[i], x, y, z, fx, fz, tr[0]);
      const lead = size * 0.5;
      R.line(t[0], t[1], t[2], x + fx * lead, y, z + fz * lead, w * 0.3, w, tracerCol(color, tintOf(P)), tr[3], 0, tr[4], tr[2], 0);
    }
    // ---- 色の尾（魔法）。闇は暗い煙の尾 ----
    if (P.tail) {
      const tl = P.tail;
      const Lt = Math.min(tl[0] * Math.sqrt(sm), f[b + S.DIST] + 0.3);
      const w = tl[1] * sm;
      const tx = x - fx * Lt;
      const tz = z - fz * Lt;
      if (tl[3]) {
        // 闇：暗い煙の尾（下の色を隠す）と、内側の色の光
        R.line(tx, y, tz, x, y, z, w * 0.3, w, darkCol(color), 1, 0, tl[2], 0, 1);
        R.line(tx, y, tz, x, y, z, w * 0.1, w * 0.45, linCol(glowHex(color)), tl[4], 0, 0.8, tl[5], 0);
      } else R.line(tx, y, tz, x, y, z, w * 0.25, w, linCol(glowHex(color)), tl[4], 0, tl[2], tl[5], 0);
    }
    // ---- まわりのやわらかい光（聖・霊・ハート） ----
    if (P.halo) {
      const r = P.halo[0] * sm;
      const a = P.halo[1] * (0.82 + 0.18 * Math.sin(age * 11 + f[b + S.SEED] * 6.28));
      R.line(x, y, z, x, y, z, r, r, linCol(glowHex(color)), 1.3, a, a, 0.15, 0);
    }
    // ---- まわりを走る稲妻 ----
    if (P.arcs) drawArcs(R, f, b, x, y, z, fx, fz, age, color, sm, hi ? P.arcs : 1);
    // ---- 記号の目印（芯に重ねる記号は low でも出す。残す記号は low で半分） ----
    if (!near) {
      // 一人称の自分の弾は、目の前で大きな記号が視界をふさがないよう 2〜7m で現れる
      if (P.fl) flareMark(scene, P.fl, x, y, z, age, f[b + S.SEED], sm, color, c.flags[i] & FL.OWN_FPS ? clamp((f[b + S.DIST] - 2) / 5, 0, 1) : 1);
      if (P.gl && dt > 0) {
        f[b + S.A2] += P.gl[1] * (hi ? 1 : 0.5) * dt;
        while (f[b + S.A2] >= 1) {
          f[b + S.A2] -= 1;
          trailMark(scene, P.gl, x, y, z, fx, fz, sm, color, Math.random() < 0.5);
        }
      }
    }

    if (hi && dt > 0 && !near) {
      const pal = fxStyle(color).pal;
      // ---- 残る煙の筋（重い銃・狙撃・砲弾・ロケット） ----
      if (P.smoke) {
        const sk = P.smoke;
        const lx = f[b + S.LX];
        const ly = f[b + S.LY];
        const lz = f[b + S.LZ];
        if ((x - lx) ** 2 + (z - lz) ** 2 >= sk[0] * sk[0] && !(c.flags[i] & FL.OWN_FPS && f[b + S.DIST] < 3)) {
          R.timed(lx, ly, lz, x, y, z, sk[2] * 0.7, sk[2], SMOKE_COL, 1, sk[3], sk[3], 0, 1, sk[1], 2.4, 0.2, 1.3);
          f[b + S.LX] = x;
          f[b + S.LY] = y;
          f[b + S.LZ] = z;
        }
      }
      // ---- 粒の尾（毒の色なら毒） ----
      const fn = trailFn(pr.poison ? 'poison' : P.trail || lookTrail);
      if (fn) fn(skillParticles(scene), pal, f[b + S.PX], f[b + S.PY], f[b + S.PZ], x, y, z, fx, fz, size, dt);
      // ---- きらめき（投げ物の金属・氷・魔法） ----
      if (P.glint) {
        f[b + S.A0] += P.glint * dt;
        while (f[b + S.A0] >= 1) {
          f[b + S.A0] -= 1;
          o.reset();
          o.tile = GLOW_TILE.star;
          o.alpha = 1;
          o.pull = 0.6;
          const s = size * 0.8;
          skillParticles(scene).emit(KIND.GLOW, x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s, z + (Math.random() - 0.5) * s,
            0, 0, 0, 0.1, size * 2.2 + 0.12, 0.04, P.fam === 'thrown' ? GLINT : pal, o);
        }
      }
      // ---- 舞い落ちる物（花びら・羽根） ----
      if (P.flake) {
        f[b + S.A1] += P.flake[1] * dt;
        while (f[b + S.A1] >= 1) {
          f[b + S.A1] -= 1;
          const feather = P.flake[0] === 'feather';
          D.spawn('flake', x - fx * size, y, z - fz * size, -fx * 1.2 + (Math.random() - 0.5), 0.4 + Math.random() * 0.6, -fz * 1.2 + (Math.random() - 0.5),
            (feather ? 0.13 : 0.1) * sm, 1.3 + Math.random() * 0.6, feather ? glowHex(color) : color);
        }
      }
    }
    return i;
  }

  /** このフレームに消えた弾 */
  function dead(buf, j) {
    const pr = buf.prof[j];
    if (!pr || !(buf.flags[j] & FL.INIT)) return;
    const P = pr.p;
    const f = buf.f;
    const b = j * NF;
    const x = f[b + S.X];
    const y = f[b + S.Y];
    const z = f[b + S.Z];
    const yaw = f[b + S.YAW];
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const size = f[b + S.SIZE];
    const color = buf.col[j];
    // 光の筋はすっと薄れて消える
    if (P.tr) {
      const tr = P.tr;
      const w = tr[1] * clamp(Math.sqrt(size / 0.16), 0.8, 1.45);
      const t = tracerTail(f, b, buf.flags[j], x, y, z, fx, fz, tr[0]);
      R.timed(t[0], t[1], t[2], x, y, z, w * 0.3, w, tracerCol(color, tintOf(P)), tr[3], 0, tr[4], tr[2], 0, 0.09, 0, 0, 1.6);
    }
    if (buf.flags[j] & FL.HIT) return; // 当たりの演出はもう出した（skill_hit.js）
    const imp = shotCtx.impacts;
    if (!imp) return;
    const k = impactScale(size);
    const tgt = nearTarget(x, z, size + 0.6);
    if (tgt) {
      // ほかの人の弾（自分の画面では当たり判定をしない）が敵に当たった
      if (P.hit === 'none') return;
      const dx = x - tgt.pos.x;
      const dz = z - tgt.pos.z;
      const dl = Math.hypot(dx, dz) || 1;
      const r = (tgt.radius || 0.8) * 0.9;
      imp.impact(P.hit, tgt.pos.x + (dx / dl) * r, (tgt.hpY ?? 2) * 0.55, tgt.pos.z + (dz / dl) * r, dx / dl, dz / dl, color, false, k, P.hg);
    } else if (shotCtx.game?.world?.blocked?.(x + fx * 0.7, z + fz * 0.7, true)) {
      // 壁に当たった
      if (P.hit !== 'none') imp.impact(P.hit, x + fx * 0.3, y, z + fz * 0.3, -fx, -fz, color, false, k * 0.85, P.hg);
    } else if (P.end === 'fizz') imp.fizzle(x, y, z, color, k);
  }

  return {
    T,
    begin() {
      T.begin();
      R.begin();
      G.begin();
    },
    add,
    end() {
      const st = T.st;
      const g = shotCtx.game;
      if (g && g.world !== lastWorld) {
        // エリアが変わった：残っている煙・薬莢・記号を消す
        if (lastWorld) {
          R.clear();
          D.clear();
          G.clear();
        }
        lastWorld = g.world;
      }
      if (st.dt === 0 && T.cur.n === 0) {
        // projectiles.clear（エリアの読み込み）：消えた弾の演出は出さずに全部忘れる
        R.clear();
        D.clear();
        G.clear();
        T.clear();
        return;
      }
      T.forDead(dead);
      R.end(st.dt);
      D.update(st.dt);
      G.update(st.dt);
    },
  };
}
