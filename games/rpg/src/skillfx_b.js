// 味方の技エフェクト（後半：技ごとの特別な演出）。skillfx.js の createSkillFx から core（共通の道具）を受け取って作る
//   shieldWall 盾の壁 / volleyUp 上へ放つ矢 / songRing 楽譜の輪 / thrust 槍・拳の突き / hadouken 気功波
//   fistShot 百裂拳の腕の残像 / explosion 爆発 / skullPop 腐食のドクロ・skullSwarm 呪いのドクロの群れ・drainWind 生命吸収（effects/area_curse.js）
//   clock 時計・rewindScreen 時戻しの画面枠・timeStop 時間停止のモノクロ（中身は effects/area_time.js）
//   mark 着地点の印 / frenzy 死の宣告の高速斬り
// 盾の壁は光の盾のシェーダ（effects/area_shield.js）、気功波・拳・突きの光は GPU の粒（effects/area_fx.js）で、毎回スプライトを作らない
import * as THREE from 'three';
import { geo, discGeo, ribbonGeo, glow, arrowGeo, hotOf, ease } from './fxkit.js';
import { streakTexture, noteTexture, staffTexture } from './fxtex.js';
import { fillTexture } from './auratex.js';
import { isHigh } from './quality.js';
import { skillParticles, KIND } from './effects/skill_particles.js';
import { scratchOpt } from './effects/skill_style.js';
import { glowFlash, sparks, flame, palOf, pal, softTexture, streakShot, groundRing, TEMPO_RING } from './effects/area_fx.js';
import { shieldMaterial, shieldWallGeo } from './effects/area_shield.js';
import { createTimeFx } from './effects/area_time.js';
import { createCurseFx } from './effects/area_curse.js';

const spriteMat = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
const o = scratchOpt();

/**
 * @param core { game, root, add(obj, dur, tick, mats), mesh(geo, mat), column, sigil, streak, slash, slam, explosion }
 */
export function createSkillFxB(core) {
  const { game, add, mesh, column, sigil, streak, slash } = core;
  const T = createTimeFx({ game, add });
  const C = createCurseFx({ game, add, mesh }); // skullPop・skullSwarm・drainWind

  return {
    /**
     * 盾の壁（シールドバッシュ）：構えた盾の前に光の盾の壁（六角の網・縁ほど明るい・張った瞬間に下から上へ波）を出し、そのまま突っ込む。
     * p についていく。表面を光の粒が昇り、終わると砕けて火花になる
     */
    shieldWall(p, dur, color = 0x80d8ff) {
      const g = new THREE.Group();
      // 面の色は少し濃い青に寄せる（明るい地面の上でも白く飛ばない）。網は升目 0.4m ほど、外枠が光る
      const main = new THREE.Color(0x1f74ff).lerp(new THREE.Color(color), 0.42).getHex();
      const mW = shieldMaterial('wall', main, { hex: 28, fres: 1.6, fill: 0.12, hot: hotOf(color, 0.6), rad: 1.8, frame: 1.7, line: 0.55, tint: 0.42 });
      const wall = mesh(shieldWallGeo(), mW);
      const mF = glow(hotOf(color, 0.6), 0.9);
      const base = mesh(geo('shieldBase', () => new THREE.RingGeometry(1.7, 1.85, 24, 1, -Math.PI / 2 - 0.95, 1.9).rotateX(-Math.PI / 2)), mF);
      base.position.y = 0.06;
      const front = new THREE.Sprite(spriteMat(softTexture(), hotOf(color, 0.35), 0.6));
      front.position.set(0, 1.2, 1.85);
      const mFr = front.material;
      g.add(wall, base, front);
      const pl = palOf(color);
      const TT = dur + 0.25;
      let acc = 0;
      let broke = false;
      add(g, TT, (k, dt) => {
        g.position.set(p.pos.x, 0, p.pos.z);
        g.rotation.y = p.yaw;
        const t = k * TT;
        const grow = Math.min(1, t / 0.12);
        const end = t > dur ? (t - dur) / 0.25 : 0; // 突撃が終わったら砕けて消える
        const s = (0.5 + 0.5 * ease(grow)) * (1 + end * 0.35);
        const sy = 0.8 + 0.2 * ease(grow);
        g.scale.set(s, sy, s);
        mW.uniforms.uAlpha.value = (1 - end) * (0.88 + 0.12 * Math.sin(t * 30));
        mW.uniforms.uRipple.value = t < 0.45 ? t / 0.32 : 2;
        mF.opacity = 0.9 * (1 - end);
        front.scale.setScalar(2.2 + Math.sin(t * 30) * 0.25);
        mFr.opacity = 0.55 * (1 - end);
        const cy = Math.cos(p.yaw);
        const sn = Math.sin(p.yaw);
        // 壁の表面を昇る光の粒
        acc += dt * (isHigh() ? 26 : 10) * (1 - end);
        while (acc >= 1) {
          acc -= 1;
          const a = (Math.random() - 0.5) * 1.8;
          const lx = Math.sin(a) * 1.8 * s;
          const lz = Math.cos(a) * 1.8 * s;
          o.reset();
          o.stretch = 0.05;
          o.flicker = 0.4;
          skillParticles(game.scene).emit(KIND.SPARK, p.pos.x + lx * cy + lz * sn, (0.2 + Math.random() * 1.6) * sy, p.pos.z - lx * sn + lz * cy, 0, 1.4 + Math.random(), 0, 0.35 + Math.random() * 0.25, 0.045, 0.03, pl, o);
        }
        if (end > 0 && !broke) {
          broke = true;
          const fx = p.pos.x + sn * 1.9;
          const fz = p.pos.z + cy * 1.9;
          sparks(game, fx, 1.2, fz, color, 30, { speed: 9, up: 0.3, grav: 9, life: 0.45, size: 0.06, spread: 0.9 });
          glowFlash(game, fx, 1.2, fz, color, 2.4, 0.25);
        }
      }, [mW, mF, mFr]);
    },

    /** 矢の雨の前に、上へ矢を放つ（見た目だけ） */
    volleyUp(p, color = 0xc5e1a5) {
      const g = new THREE.Group();
      g.position.set(p.pos.x, 1.5, p.pos.z);
      const mA = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3e2723 });
      const mT = glow(color, 0.8, streakTexture());
      const arrows = [];
      for (let i = 0; i < 7; i++) {
        const a = new THREE.Group();
        const ang = (i - 3) * 0.09;
        a.rotation.order = 'YXZ';
        a.rotation.set(0.18, p.yaw, ang); // 扇に広げ、少し前へ傾けて真上へ
        const m = mesh(arrowGeo(), mA);
        const tr = mesh(ribbonGeo(), mT); // 後ろに伸びる光の筋（下向き）
        tr.rotation.z = -Math.PI / 2;
        tr.position.y = -0.6;
        a.add(m, tr);
        g.add(a);
        arrows.push({ a, m, tr, sp: 34 + Math.random() * 8 });
      }
      add(g, 0.5, (k) => {
        const t = k * 0.5;
        for (const o2 of arrows) {
          o2.m.position.y = o2.sp * t;
          o2.tr.position.y = o2.sp * t - 0.6;
          o2.tr.scale.set(Math.min(4, o2.sp * t), 0.25, 1);
        }
        mT.opacity = 0.8 * (1 - k);
      }, [mA, mT]);
      glowFlash(game, p.pos.x, 1.6, p.pos.z, color, 1.2, 0.18);
    },

    /**
     * 楽譜の輪：五線譜の輪が広がり、音符が乗って踊る。mood：'hype'（疾風の旋律：速く・にぎやか）／'lonely'（勇気の歌：ゆっくり・寂しげ）
     */
    songRing(x, z, r, color, mood = 'hype') {
      const hype = mood === 'hype';
      const base = hype ? color : new THREE.Color(color).lerp(new THREE.Color(0x90a4ae), 0.5).getHex();
      const dur = hype ? 1.7 : 2.6;
      const grow = hype ? 0.45 : 1.3;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const staffTex = staffTexture();
      staffTex.wrapS = THREE.RepeatWrapping;
      staffTex.repeat.set(10, 1);
      const ringG = geo('staffRing', () => new THREE.CylinderGeometry(1, 1, 0.9, 64, 1, true));
      const rings = [];
      const mats = [];
      for (let i = 0; i < (hype ? 2 : 1); i++) {
        const m = glow(i ? hotOf(base, 0.5) : base, hype ? 0.95 : 0.6, staffTex);
        const ring = mesh(ringG, m);
        g.add(ring);
        rings.push({ ring, m, delay: i * 0.15, y: i ? 2.0 : 1.3 });
        mats.push(m);
      }
      // 地面の輪（音符の帯が回る光る板）
      const ground = groundRing(base, r, TEMPO_RING);
      g.add(ground.group);
      mats.push(...ground.mats);
      // 音符
      const palette = hype ? [color, 0xffd740, 0x40c4ff, 0xffffff, 0xff80ab] : [base];
      const notes = [];
      const n = hype ? 18 : 7;
      for (let i = 0; i < n; i++) {
        const m = new THREE.SpriteMaterial({ map: noteTexture(i % 3 === 0 ? 'two' : 'one'), color: palette[i % palette.length], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const sp = new THREE.Sprite(m);
        g.add(sp);
        mats.push(m);
        notes.push({ sp, m, a: (i / n) * Math.PI * 2 + Math.random() * 0.3, ph: Math.random() * 6, lane: i % 2 });
      }
      const pl = pal(`song${base}`, 0xffffff, base, new THREE.Color(base).multiplyScalar(0.3).getHex());
      let acc = 0;
      add(g, dur, (k, dt) => {
        const t = k * dur;
        for (const o2 of rings) {
          const tt = Math.max(0, t - o2.delay);
          const e = ease(Math.min(1, tt / grow));
          const rr = Math.max(0.3, r * e);
          o2.ring.scale.set(rr, hype ? 1 + 0.15 * Math.sin(t * 18) : 1, rr);
          o2.ring.position.y = o2.y + (hype ? Math.sin(t * 9) * 0.15 : -t * 0.15);
          o2.ring.rotation.y += dt * (hype ? 2.2 : 0.35) * (o2.delay ? -1 : 1);
          const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
          o2.m.opacity = (hype ? 0.95 : 0.6) * fade * (tt > 0 ? 1 : 0);
        }
        const e0 = ease(Math.min(1, t / grow));
        const gr = Math.max(0.3, r * e0);
        ground.set(gr, (hype ? 1 : 0.65) * (1 - k), Math.max(0, 1 - t / grow) * 0.6, (hype ? 0.7 : 0.45) * (1 - k));
        for (const o2 of notes) {
          const ang = o2.a + t * (hype ? 1.4 : 0.25);
          const rr = gr * (hype ? 1 : 0.95 + 0.05 * Math.sin(o2.ph));
          let y;
          let s;
          if (hype) {
            // 跳ねながら上へ（盛り上がる）
            y = 1.2 + o2.lane * 0.7 + Math.abs(Math.sin(t * 7 + o2.ph)) * 0.9 + t * 0.8;
            s = 0.55 + 0.25 * Math.abs(Math.sin(t * 7 + o2.ph));
          } else {
            // ゆっくり沈みながら揺れる（寂しげ）
            y = 1.6 + o2.lane * 0.4 - t * 0.45 + Math.sin(t * 1.5 + o2.ph) * 0.12;
            s = 0.45;
          }
          o2.sp.position.set(Math.sin(ang) * rr, Math.max(0.3, y), Math.cos(ang) * rr);
          o2.sp.scale.setScalar(s * Math.min(1, t / 0.15));
          o2.m.opacity = (k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35) * (hype ? 1 : 0.7);
          o2.m.rotation = hype ? Math.sin(t * 6 + o2.ph) * 0.4 : Math.sin(t * 1.2 + o2.ph) * 0.2;
        }
        // 五線譜の輪からこぼれる光の粒（にぎやかなら多く）
        acc += dt * (hype ? 40 : 14) * (k < 0.7 ? 1 : 0) * (isHigh() ? 1 : 0.4);
        while (acc >= 1) {
          acc -= 1;
          const a = Math.random() * Math.PI * 2;
          glowFlash(game, x + Math.sin(a) * gr, 1.0 + Math.random() * (hype ? 1.4 : 0.6), z + Math.cos(a) * gr, base, 0.16, 0.6, { tile: 'soft', grow: 0.3, palette: pl, pull: 0 });
        }
      }, mats);
      if (hype) column(x, z, 1.3, 4.5, color, 0.7);
    },

    /** 槍の突き・拳の突き（通常攻撃）：前へ伸びる光の筋と、先の光（GPU の粒）。last は強い一撃 */
    thrust(p, last, range, color, fist = false) {
      const s = Math.sin(p.yaw);
      const c = Math.cos(p.yaw);
      const x0 = p.pos.x + s * 0.4;
      const z0 = p.pos.z + c * 0.4;
      const L = range + (last ? 1.2 : 0.3);
      const y = fist ? 1.25 : 1.3;
      streak(x0, z0, x0 + s * L, z0 + c * L, fist ? 0.5 : last ? 0.9 : 0.45, color, last ? 0.32 : 0.2, fist ? 1.25 : 1.3);
      const ex = x0 + s * L;
      const ez = z0 + c * L;
      glowFlash(game, ex, y, ez, last ? 0xfff59d : hotOf(color, 0.5), last ? 1.5 : fist ? 0.6 : 0.7, last ? 0.28 : 0.15);
      sparks(game, ex, y, ez, color, last ? 14 : 4, { speed: last ? 9 : 6, up: 0.2, grav: 8, life: 0.25, size: 0.05 });
      if (last) game.enemyFx?.impact(ex, ez, 1.6, color, 'default');
    },

    /** 気功波：両手の前から気の玉（明るい芯・にじむ光・後ろへ流れる気の炎）が飛んでいき、扇に衝撃が広がる（波動拳） */
    hadouken(p, yaw, range, arc, color) {
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      const g = new THREE.Group();
      const mCore = spriteMat(softTexture(), hotOf(color, 0.75), 1);
      const mOut = spriteMat(softTexture(), color, 0.7);
      const core0 = new THREE.Sprite(mCore);
      const outer = new THREE.Sprite(mOut);
      g.add(outer, core0);
      const pl = palOf(color);
      let acc = 0;
      add(g, 0.42, (k, dt) => {
        const d = 0.6 + (range + 0.5) * ease(k);
        const x = p.pos.x + s * d;
        const z = p.pos.z + c * d;
        g.position.set(x, 1.25, z);
        const r = 0.35 + 0.35 * k;
        core0.scale.setScalar(r * 1.5);
        outer.scale.setScalar(r * (3.4 + 0.4 * Math.sin(k * 40)));
        const f = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
        mCore.opacity = f;
        mOut.opacity = 0.7 * f;
        // 後ろへ流れる気の炎（時間あたりの数で出す）
        acc += dt * (isHigh() ? 110 : 45) * f;
        while (acc >= 1) {
          acc -= 1;
          const jx = (Math.random() - 0.5) * r;
          const jy = (Math.random() - 0.5) * r;
          flame(game, x + jx, 1.25 + jy, z + (Math.random() - 0.5) * r, -s * 4 + jx * 3, jy * 3, -c * 4, 0.22 + Math.random() * 0.1, r * 0.9, r * 0.35, pl, { acc: 0, drag: 3, alpha: 0.8, occl: 0.04, heat: 0.45 });
        }
      }, [mCore, mOut]);
      const ex = p.pos.x + s * (range + 1.1);
      const ez = p.pos.z + c * (range + 1.1);
      setTimeout(() => {
        glowFlash(game, ex, 1.25, ez, color, 2.6, 0.3);
        sparks(game, ex, 1.25, ez, color, 22, { speed: 11, up: 0.3, grav: 6, life: 0.4, size: 0.06 });
      }, 380);
      slash(p.pos.x, p.pos.z, yaw, range, arc, color, { y: 1.2, dur: 0.35, sweep: 0 });
    },

    /** 百裂拳：拳の残像（伸びる光の筋と先の光）が前へ飛ぶ。big は最後の一撃（大きく、先で光る）。GPU の粒だけで描く */
    fistShot(p, yaw, range, color, big = false) {
      const side = (Math.random() - 0.5) * 0.9;
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      const y = 1.1 + Math.random() * 0.5;
      const x0 = p.pos.x + s * 0.5 + c * side;
      const z0 = p.pos.z + c * 0.5 - s * side;
      const life = big ? 0.3 : 0.17;
      streakShot(game, x0, y, z0, s, c, range / life, life, hotOf(color, 0.2), big ? 0.7 : 0.3);
      if (big) {
        const ex = p.pos.x + s * (range + 0.5);
        const ez = p.pos.z + c * (range + 0.5);
        setTimeout(() => {
          glowFlash(game, ex, 1.35, ez, 0xfff59d, 2.4, 0.35);
          sparks(game, ex, 1.35, ez, color, 24, { speed: 12, up: 0.3, grav: 7, life: 0.4, size: 0.07 });
        }, life * 1000);
      }
    },

    /**
     * 爆発：閃光 → もこもこの火の玉 → 昇る煙、火の粉・残り火、地面の焦げ跡と衝撃の輪。big は大爆発（大砲・大爆発フラスコ）
     * 中身は src/effects/skill_explosion.js（色から炎・氷・聖・毒・魔の見た目を選ぶ）
     */
    explosion(x, z, r, color, big = false) {
      core.explosion(x, z, r, color, big);
    },

    ...C,
    clock: T.clock,
    rewindScreen: T.rewindScreen,
    timeStop: T.timeStop,

    /** 着地点の印（天穿ちなど） */
    mark(x, z, r, color, dur) {
      sigil(x, z, r, color, dur);
      const m = glow(color, 0.5, fillTexture());
      const d = mesh(discGeo(), m);
      d.position.set(x, 0.05, z);
      add(d, dur, (k) => {
        d.scale.set(r * (0.9 + 0.1 * Math.sin(k * 30)), 1, r * (0.9 + 0.1 * Math.sin(k * 30)));
        m.opacity = 0.25 + 0.35 * k;
      }, [m]);
    },

    /** 死の宣告：相手の前で左右に何度も高速で斬る軌跡 */
    frenzy(p, target, color) {
      const yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
      const bx = target.pos.x - Math.sin(yaw) * 2.2;
      const bz = target.pos.z - Math.cos(yaw) * 2.2;
      let fired = 0;
      add(new THREE.Group(), 0.45, (k) => {
        while (fired < 4 && k >= fired / 4) {
          const left = fired % 2 === 0;
          slash(bx, bz, yaw, 3.8, 2.4, color, { y: 1.3 + (fired - 1.5) * 0.25, roll: left ? 0.25 : -0.25, dur: 0.18, sweep: left ? 1.6 : -1.6 });
          sparks(game, target.pos.x, 1.3, target.pos.z, color, 8, { speed: 8, up: 0.2, grav: 6, life: 0.25, size: 0.05 });
          fired++;
        }
      }, []);
    },
  };
}
