// 詠唱の見た目（skillFx.castFx）：杖・手の先の閃光と火の粉、足元に一瞬だけ広がって回る魔法陣（火球など）
//   魔法陣は予兆（赤い円）より先に描く（renderOrder 1）ので、足元の予兆を隠さない
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';
import { fireSigilTexture } from './skill_tex.js';
import { geo, glow, hotOf, ease } from '../fxkit.js';

const o = scratchOpt();
const dir = [0, 0, 0];

/** core：skillfx.js の { game, add, mesh } */
export function createCastFx({ game, add, mesh }) {
  /** 足元の魔法陣（広がりながら回って消える）。follow があればその人についていく */
  function castSigil(x, z, r, color, dur, follow = null) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const mA = glow(color, 0, fireSigilTexture());
    const mB = glow(hotOf(color, 0.45), 0, fireSigilTexture());
    const planeG = geo('castSigil', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
    const outer = mesh(planeG, mA);
    const inner = mesh(planeG, mB);
    outer.position.y = 0.032;
    inner.position.y = 0.034;
    g.add(outer, inner);
    add(g, dur, (k, dt) => {
      if (follow) g.position.set(follow.pos.x, 0, follow.pos.z);
      const t = k * dur;
      const a = Math.min(1, t / 0.08) * (k > 0.55 ? Math.max(0, 1 - (k - 0.55) / 0.45) : 1);
      const s = r * (0.55 + 0.45 * ease(Math.min(1, t / 0.22)));
      outer.scale.set(s, 1, s);
      inner.scale.set(s * 0.62, 1, s * 0.62);
      outer.rotation.y += dt * 1.4;
      inner.rotation.y -= dt * 2.6;
      mA.opacity = 0.85 * a;
      mB.opacity = 0.55 * a;
    }, [mA, mB]);
    g.traverse((m) => {
      m.renderOrder = 1; // 予兆より先（add() の 3 を上書き）
    });
  }

  /** 杖・手の先の閃光と火の粉。(x,y,z)＝手の先、(fx,fz)＝向き、scale：一人称の自分の手元は小さく */
  function handFlash(x, y, z, fx, fz, color, scale = 1) {
    const P = skillParticles(game.scene);
    const pal = fxStyle(color).pal;
    o.reset();
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.85;
    o.pull = 0.3;
    P.emit(KIND.GLOW, x, y, z, 0, 0, 0, 0.22, 0.4 * scale, 1.7 * scale, pal, o);
    o.tile = GLOW_TILE.star;
    o.alpha = 0.9;
    P.emit(KIND.GLOW, x, y, z, 0, 0, 0, 0.16, 0.5 * scale, 1.3 * scale, pal, o);
    const hi = isHigh();
    // 前へ吹き出す小さな炎（炎の色だけ。ほかの属性は光のもや：氷・雷・聖・魔が火を吹かないように）
    const el = fxStyle(color).el;
    const fiery = el === 'fire' || el === 'blood';
    const nf = hi ? 5 : 2;
    for (let i = 0; i < nf; i++) {
      randDir(dir, 0.2);
      o.reset();
      const sp = 2 + Math.random() * 2.5;
      if (fiery) {
        o.drag = 5;
        o.acc = 1.2;
        o.alpha = 0.8;
        o.heat = 0.25;
        o.occl = 0.05;
        P.emit(KIND.FIRE, x, y, z, (fx * 1.4 + dir[0] * 0.8) * sp, dir[1] * sp * 0.5, (fz * 1.4 + dir[2] * 0.8) * sp,
          0.22 + Math.random() * 0.12, 0.25 * scale, 0.6 * scale, pal, o);
      } else {
        o.tile = el === 'ice' ? GLOW_TILE.shard : el === 'arcane' || el === 'dark' ? GLOW_TILE.rune : GLOW_TILE.wisp;
        o.drag = 4;
        o.acc = el === 'ice' ? -2 : 0.8;
        o.alpha = 0.85;
        o.spin = (Math.random() - 0.5) * 4;
        P.emit(KIND.GLOW, x, y, z, (fx * 1.4 + dir[0] * 0.8) * sp, dir[1] * sp * 0.5, (fz * 1.4 + dir[2] * 0.8) * sp,
          0.25 + Math.random() * 0.12, 0.3 * scale, 0.55 * scale, pal, o);
      }
    }
    const ns = hi ? 10 : 3;
    for (let i = 0; i < ns; i++) {
      randDir(dir, 0.4);
      o.reset();
      o.drag = 2;
      o.acc = -6;
      o.stretch = 0.035;
      o.flicker = 0.6;
      const sp = 3 + Math.random() * 5;
      P.emit(KIND.SPARK, x, y, z, (fx + dir[0]) * sp, dir[1] * sp, (fz + dir[2]) * sp, 0.3 + Math.random() * 0.3, 0.045, 0.03, pal, o);
    }
  }

  /** 魔法陣から昇る残り火（high だけ） */
  function sigilEmbers(x, z, r, color) {
    if (!isHigh()) return;
    const P = skillParticles(game.scene);
    const pal = fxStyle(color).pal;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r * (0.3 + Math.random() * 0.65);
      o.reset();
      o.drag = 1;
      o.acc = 1.2;
      o.stretch = 0.015;
      o.flicker = 1;
      o.delay = Math.random() * 0.35;
      P.emit(KIND.SPARK, x + Math.sin(a) * rr, 0.08, z + Math.cos(a) * rr, (Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4,
        0.6 + Math.random() * 0.5, 0.05, 0.03, pal, o);
    }
  }

  /**
   * 詠唱：p が yaw の向きへ技を放つ瞬間。o：{ color, r 魔法陣の半径, dur 魔法陣の長さ, sigil 魔法陣を出すか, reach 手の先までの距離, y 手の高さ }
   */
  function castFx(p, opt = {}) {
    const color = opt.color ?? 0xff7043;
    const yaw = opt.yaw ?? p.yaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // 一人称の自分：手元の光は目の前なので小さく・少し先に
    const fpsSelf = p === game.me?.() && game.cam?.fps;
    const reach = (opt.reach ?? 0.85) + (fpsSelf ? 0.7 : 0);
    const y = (opt.y ?? 1.15) + (p.model?.root?.position.y || 0);
    handFlash(p.pos.x + fx * reach, y, p.pos.z + fz * reach, fx, fz, color, fpsSelf ? 0.45 : 1);
    if (opt.sigil !== false) {
      const r = opt.r ?? 1.5;
      castSigil(p.pos.x, p.pos.z, r, color, opt.dur ?? 0.8, p);
      sigilEmbers(p.pos.x, p.pos.z, r, color);
    }
  }

  return { castFx, castSigil, handFlash };
}
