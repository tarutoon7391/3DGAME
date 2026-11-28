// 技エフェクト（その6）：竜人と道化師。skillfx.js から呼ぶ
//   breath 竜の息吹（前へ吐き出す炎） / leapFx・leapLand 翼撃（竜の翼で舞い上がって急降下）
//   dragonFormFx 竜化（空から雷 → 光の中で赤い竜に変身。src/dragonform.js）
//   randomFx 手品（帽子から取り出す）・大道芸（両手を上げて紙吹雪） / bigBang 大爆発 / teamHealFx くす玉（赤十字の緑の帯）
//   fireWhirl 大旋風（火のついた桜吹雪の炎の竜巻）
// 炎・火の粉・煙・閃光は GPU の粒（effects/area_fx.js。時間あたりの数で出す）
import * as THREE from 'three';
import { geo, ease } from './fxkit.js';
import { petalTexture } from './fxtex.js';
import { createDragonForms } from './dragonform.js';
import { isHigh } from './quality.js';
import { skillParticles, KIND } from './effects/skill_particles.js';
import { fxStyle, scratchOpt } from './effects/skill_style.js';
import { flame, sparks, smoke, glowFlash, groundRing, HEAL_RING } from './effects/area_fx.js';

const so = scratchOpt();

const sprite = (map, color, opacity = 1, additive = true) => new THREE.SpriteMaterial({
  map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
});
const CONFETTI = [0xff5252, 0xffeb3b, 0x40c4ff, 0x69f0ae, 0xe040fb, 0xffab40, 0xffffff];

/** 赤十字のマーク（白い角丸の四角に赤い十字。そのままの色で描く） */
let crossTex = null;
function crossTexture() {
  if (crossTex) return crossTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(6, 6, 52, 52, 12);
  c.fill();
  c.fillStyle = '#e53935';
  c.fillRect(26, 13, 12, 38);
  c.fillRect(13, 26, 38, 12);
  crossTex = new THREE.CanvasTexture(cv);
  crossTex.colorSpace = THREE.SRGBColorSpace;
  return crossTex;
}

/** 竜の翼（片側）：骨と、三角の膜。+X へ広がる */
function wingGeo() {
  return geo('pWing', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(1.6, 0.5);
    s.lineTo(1.4, -0.25);
    s.lineTo(1.0, -0.45);
    s.lineTo(0.7, -0.35);
    s.lineTo(0.35, -0.55);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  });
}

export function createSkillFxF({ game, root, add, mesh }) {
  const fx = () => game.skillFx;
  const dragons = createDragonForms(game);

  /** まぶしい光の玉（GPU の光の粒。スプライトを毎回作らない） */
  function flash(x, y, z, color, size, dur) {
    glowFlash(game, x, y, z, color, size * 0.55, dur, { grow: 1.5 });
  }
  /** 画面が白く光る（自分の画面だけ） */
  function whiteout(dur, color = '255,255,255') {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:6;background:rgb(${color});opacity:0`;
    document.body.appendChild(el);
    add(new THREE.Group(), dur, (k) => {
      el.style.opacity = (k < 0.12 ? k / 0.12 : 1 - Math.max(0, (k - 0.35) / 0.65)).toFixed(2);
      if (k >= 1) el.remove();
    }, []);
  }

  // ---------------- 竜の息吹：前へ吐き出す炎（GPU の炎の粒。時間あたりの数で出す） ----------------
  // sk.color があればその属性の色（毒の息など）。無ければ炎
  function breath(p, sk) {
    const big = dragons.active(p);
    const D = big ? 2.0 : 1.4; // 吐き続ける秒
    const LIFE = big ? 0.75 : 0.6;
    const range = (sk.range || 6) * (big ? 1.5 : 1);
    const arc = (sk.arc || 1.2) * 0.8;
    const st = fxStyle(sk.color ?? 0xff5722);
    const pl = st.theme === 'fire' || st.theme === 'dust' ? fxStyle(0xff5722).pal : st.pal;
    const hi = isHigh();
    const rate = (big ? 150 : 100) * (hi ? 1 : 0.5);
    let acc = 0;
    let accS = 0;
    let accE = 0;
    add(new THREE.Group(), D + LIFE, (k, dt) => {
      const t = k * (D + LIFE);
      if (t >= D) return;
      const o = big ? dragons.mouth(p) : { x: p.pos.x + Math.sin(p.yaw) * 0.7, y: 1.55 + (p.model?.root?.position.y || 0), z: p.pos.z + Math.cos(p.yaw) * 0.7 };
      const sp = range / LIFE;
      const fall = -(o.y - 0.5) / LIFE;
      acc += dt * rate;
      while (acc >= 1) {
        acc -= 1;
        const a = p.yaw + (Math.random() - 0.5) * arc;
        const s0 = (big ? 0.5 : 0.3) * (0.8 + Math.random() * 0.4);
        flame(game, o.x, o.y, o.z, Math.sin(a) * sp, fall + (Math.random() - 0.3) * 1.5, Math.cos(a) * sp, LIFE * (0.75 + Math.random() * 0.45), s0, s0 * (big ? 4.2 : 3.6), pl, { acc: 1.6, drag: 0.5, alpha: 0.92, occl: 0.3, heat: 0.12 });
      }
      // 火の粉
      accE += dt * (hi ? 40 : 15);
      while (accE >= 1) {
        accE -= 1;
        const a = p.yaw + (Math.random() - 0.5) * arc * 1.2;
        const v = sp * (0.6 + Math.random() * 0.6);
        sparkOne(o.x, o.y, o.z, Math.sin(a) * v, fall * 0.5 + Math.random() * 2, Math.cos(a) * v, 0.5 + Math.random() * 0.5, pl);
      }
      // 炎の先から昇る煙（high だけ）
      if (hi) {
        accS += dt * (big ? 16 : 10);
        while (accS >= 1) {
          accS -= 1;
          const a = p.yaw + (Math.random() - 0.5) * arc;
          const d = range * (0.55 + Math.random() * 0.4);
          smoke(game, o.x + Math.sin(a) * d, Math.max(0.6, o.y - 0.4 + Math.random()), o.z + Math.cos(a) * d, 0xff5722, 1, { size: big ? 1.2 : 0.8, grow: 2.2, life: 1.3, alpha: 0.3, rise: 0.8, spread: 0.4, speed: 0.8, palette: pl, lit: 0.5 });
        }
      }
    }, []);
    if (big) game.fx?.shake?.(0.3);
  }
  /** 決まった向きへ飛ぶ火の粉を1つ */
  function sparkOne(x, y, z, vx, vy, vz, life, pl) {
    const P = skillParticles(game.scene);
    so.reset();
    so.drag = 0.8;
    so.acc = 1;
    so.stretch = 0.03;
    so.flicker = 1;
    P.emit(KIND.SPARK, x, y, z, vx, vy, vz, life, 0.06, 0.04, pl, so);
  }

  // ---------------- 翼撃：竜の翼が生えて2回羽ばたく ----------------
  function leapFx(p, sk) {
    if (sk.id !== 'wingdash') return;
    const dur = sk.time || 2;
    const rise = sk.rise || dur * 0.6;
    if (dragons.active(p)) {
      dragons.flap(p, rise);
      return;
    }
    const g = new THREE.Group();
    g.position.set(0, 1.55, -0.18);
    const mM = new THREE.MeshLambertMaterial({ color: 0x8d2a0a, emissive: 0x2a0800, side: THREE.DoubleSide, flatShading: true });
    const mB = new THREE.MeshLambertMaterial({ color: 0xbf360c, flatShading: true });
    const wings = [-1, 1].map((side) => {
      const pv = new THREE.Group();
      pv.position.x = side * 0.22;
      const w = mesh(wingGeo(), mM);
      w.scale.set(side, 1, 1);
      const bone = mesh(geo('pWingBone', () => new THREE.BoxGeometry(1.7, 0.07, 0.07).translate(0.85, 0, 0)), mB);
      bone.rotation.z = Math.atan2(0.5, 1.6) * side;
      bone.scale.x = side;
      pv.add(w, bone);
      g.add(pv);
      return { pv, side };
    });
    p.model.root.add(g);
    // 火の粉の帯（羽ばたくたびに）
    add(new THREE.Group(), dur + 0.3, (k) => {
      const t = k * (dur + 0.3);
      const grow = ease(Math.min(1, t / 0.25)) * (1 - Math.max(0, (t - dur) / 0.3));
      g.scale.setScalar(Math.max(0.01, grow) * 1.15);
      // 舞い上がる間に2回大きく羽ばたき、急降下では後ろへたたむ
      const flapK = t < rise ? Math.sin((t / rise) * Math.PI * 4 - Math.PI / 2) : 1;
      const fold = t < rise ? 0 : Math.min(1, (t - rise) / 0.2);
      for (const w of wings) {
        w.pv.rotation.z = w.side * (0.15 + 0.6 * flapK) * (1 - fold) + w.side * 0.9 * fold;
        w.pv.rotation.y = w.side * (0.35 + 0.6 * fold); // 後ろへ反らせる
      }
      if (k >= 1) {
        p.model.root.remove(g);
        mM.dispose();
        mB.dispose();
      }
    }, []);
  }
  function leapLand(p, sk) {
    if (sk.id !== 'wingdash') return;
    if (dragons.active(p)) {
      fx().explosion?.(p.pos.x, p.pos.z, sk.radius * 1.3, 0xff5722, true);
      breathRing(p.pos.x, p.pos.z, sk.radius * 1.6);
    } else {
      breathRing(p.pos.x, p.pos.z, sk.radius);
    }
  }
  /** 着地点から外へ広がる炎の輪（GPU の炎の粒が外へ走り、火の粉と煙） */
  function breathRing(x, z, r) {
    const pl = fxStyle(0xff5722).pal;
    const n = isHigh() ? 40 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const sp = r / 0.5;
      flame(game, x + Math.sin(a) * 0.6, 0.45, z + Math.cos(a) * 0.6, Math.sin(a) * sp, 0.8 + Math.random(), Math.cos(a) * sp, 0.5 + Math.random() * 0.25, 0.45, 1.3, pl, { acc: 2.2, drag: 2.2, alpha: 0.92, occl: 0.35, heat: 0.1 });
    }
    sparks(game, x, 0.6, z, 0xff5722, 26, { speed: r * 2.6, up: 0.5, grav: 7, life: 0.6, size: 0.06, palette: pl });
    smoke(game, x, 0.8, z, 0xff5722, 8, { size: 1.0, grow: 2.4, life: 1.5, alpha: 0.32, rise: 0.8, spread: r * 0.5, speed: r * 0.8, palette: pl, lit: 0.5 });
    glowFlash(game, x, 0.6, z, 0xff8a50, r * 0.9, 0.3, { tile: 'soft', grow: 1.6, pull: 0 });
  }

  // ---------------- 竜化：空から雷 → 光の中で竜に ----------------
  function dragonFormFx(p, sk) {
    const pts = [[0, 0, 1.5]];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.random();
      const r = 2 + Math.random() * ((sk.strike?.radius || 5) - 2);
      pts.push([Math.sin(a) * r, Math.cos(a) * r, 0.9]);
    }
    pts.forEach(([dx, dz, s], i) => {
      setTimeout(() => fx().bolt?.(p.pos.x + dx, p.pos.z + dz, 0xfff176, s), i * 70);
    });
    flash(p.pos.x, 2, p.pos.z, 0xffffff, 14, 0.6);
    flash(p.pos.x, 2, p.pos.z, 0xfff176, 20, 0.8);
    game.fx?.shake?.(0.9);
    if (p === game.me?.()) whiteout(0.75, '255,253,231');
    dragons.start(p, sk.dur || 12);
    // 変身の炎の渦
    setTimeout(() => breathRing(p.pos.x, p.pos.z, 5), 350);
  }

  // ---------------- 道化師 ----------------
  /** 紙吹雪：上へ打ち上がって、ひらひら舞い落ちる */
  function confetti(x, z, n = 120, h = 3, spread = 5) {
    const mM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
    const im = new THREE.InstancedMesh(geo('confetti', () => new THREE.PlaneGeometry(0.16, 0.1)), mM, n);
    const col = new THREE.Color();
    const seeds = [];
    for (let i = 0; i < n; i++) {
      im.setColorAt(i, col.setHex(CONFETTI[i % CONFETTI.length]));
      const a = Math.random() * Math.PI * 2;
      seeds.push({ a, v: Math.random() * spread, up: 6 + Math.random() * 6, ph: Math.random() * 6, sp: 6 + Math.random() * 10 });
    }
    im.instanceColor.needsUpdate = true;
    const g = new THREE.Group();
    g.position.set(x, h, z);
    g.add(im);
    const tmp = new THREE.Object3D();
    add(g, 2.6, (k) => {
      const t = k * 2.6;
      seeds.forEach((s, i) => {
        // 打ち上がる → 空気でゆっくり落ちる（ひらひら）
        const up = Math.min(t, 0.5);
        const y = s.up * up - 4.5 * up * up - Math.max(0, t - 0.5) * 1.6;
        const r = s.v * (1 - Math.exp(-t * 2));
        tmp.position.set(Math.sin(s.a) * r + Math.sin(t * 4 + s.ph) * 0.25, Math.max(-h + 0.05, y), Math.cos(s.a) * r);
        tmp.rotation.set(t * s.sp, t * s.sp * 0.7, s.ph);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      mM.opacity = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
    }, [mM, im]);
  }

  /** 手品：帽子から何かを取り出す（一人称の帽子と手）＋ぱっと光る */
  function trickFx(p) {
    p.vmAnim = { kind: 'hat', t: 0, dur: 0.95 };
    setTimeout(() => {
      const x = p.pos.x + Math.sin(p.yaw) * 0.8;
      const z = p.pos.z + Math.cos(p.yaw) * 0.8;
      flash(x, 1.6, z, 0xffffff, 2.5, 0.4);
      game.fx?.burst?.(x, 1.6, z, 0xfff59d, 18, { speed: 4, up: 4, life: 0.5, size: 0.12, grav: 4 });
    }, 380);
  }

  /** 大爆発：二重の大爆発と色つきの火花 */
  function bigBang(p, sk) {
    const r = sk.radius || 4.5;
    fx().explosion?.(p.pos.x, p.pos.z, r * 1.25, sk.color, true);
    setTimeout(() => fx().explosion?.(p.pos.x, p.pos.z, r * 0.8, 0xffeb3b, false), 120);
    flash(p.pos.x, 1.5, p.pos.z, 0xffffff, 10, 0.45);
    for (let i = 0; i < 6; i++) game.fx?.burst?.(p.pos.x, 1.2, p.pos.z, CONFETTI[i], 14, { speed: 13, up: 7, life: 0.8, size: 0.18 });
    confetti(p.pos.x, p.pos.z, 60, 1.5, 6);
    game.fx?.shake?.(0.9);
    if (p === game.me?.()) whiteout(0.35, '255,183,77');
  }

  /** くす玉：赤十字のマークが並んだ回復の輪（地面の光る板：縁が明るく、十字の帯と波紋、低い光の壁）が広がる */
  function teamHealFx(p, sk) {
    if (sk.id !== 'kusudama') return;
    const R = sk.radius || 8;
    const g = new THREE.Group();
    g.position.set(p.pos.x, 0, p.pos.z);
    const ring = groundRing(0x66bb6a, R, HEAL_RING);
    g.add(ring.group);
    const icons = [];
    const mats = [...ring.mats];
    for (let i = 0; i < 10; i++) {
      const m = sprite(crossTexture(), 0xffffff, 1, false);
      const sp = new THREE.Sprite(m);
      g.add(sp);
      mats.push(m);
      icons.push({ sp, m, a: (i / 10) * Math.PI * 2 });
    }
    add(g, 1.3, (k, dt) => {
      const rr = 0.8 + (R - 0.8) * ease(Math.min(1, k / 0.6));
      const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      ring.set(rr, fade, Math.max(0, 1 - k * 2.5) * 0.8, 0.7 * fade);
      for (const o of icons) {
        o.a += dt * 0.5;
        o.sp.position.set(Math.sin(o.a) * rr * 0.89, 0.55 + Math.sin(k * 8 + o.a) * 0.08, Math.cos(o.a) * rr * 0.89);
        o.sp.scale.setScalar(0.75);
        o.m.opacity = fade;
      }
    }, mats);
    confetti(p.pos.x, p.pos.z, 40, 3, 3);
  }

  /** 大旋風：火のついた桜吹雪（花びら）と、渦を巻いて昇る炎（GPU の炎の粒を竜巻の回る向きへ飛ばす） */
  function fireWhirl(p, dur) {
    const g = new THREE.Group();
    const parts = [];
    const mats = [];
    const n = isHigh() ? 36 : 20;
    for (let i = 0; i < n; i++) {
      const m = sprite(petalTexture(), i % 4 ? 0xff8a65 : 0xffcdd2);
      const sp = new THREE.Sprite(m);
      g.add(sp);
      mats.push(m);
      parts.push({ sp, m, a: Math.random() * 6.28, h: Math.random(), r: 0.8 + Math.random() * 3.6, ph: Math.random() });
    }
    const pl = fxStyle(0xff5722).pal;
    let acc = 0;
    let turn = 0;
    add(g, dur, (k, dt) => {
      g.position.set(p.pos.x, 0, p.pos.z);
      const fade = k < 0.1 ? k / 0.1 : k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
      for (const o of parts) {
        o.a += dt * (7 - o.r * 0.6);
        o.h = (o.h + dt * 0.5) % 1;
        const rr = o.r * (0.6 + 0.6 * o.h); // 上ほど広がる竜巻
        o.sp.position.set(Math.sin(o.a) * rr, 0.2 + o.h * 4.5, Math.cos(o.a) * rr);
        o.sp.scale.setScalar(0.45);
        o.m.rotation += dt * 4;
        o.m.opacity = fade * Math.sin(o.h * Math.PI);
      }
      // 渦の炎：回る向き（接線）と上へ飛ぶ炎を、渦の外周の回る位置から出す
      turn += dt * 6;
      acc += dt * (isHigh() ? 90 : 40) * fade;
      while (acc >= 1) {
        acc -= 1;
        const h = Math.random();
        const rr = (1.0 + h * 2.4) * (0.8 + Math.random() * 0.4);
        const a = turn + Math.random() * 6.283;
        const tx = Math.cos(a);
        const tz = -Math.sin(a);
        const v = 5 + Math.random() * 2;
        flame(game, p.pos.x + Math.sin(a) * rr, 0.3 + h * 3.6, p.pos.z + Math.cos(a) * rr, tx * v - Math.sin(a) * 0.8, 1.6 + Math.random(), tz * v - Math.cos(a) * 0.8, 0.35 + Math.random() * 0.2, 0.3, 0.75, pl, { acc: 1.5, drag: 1.8, alpha: 0.9, occl: 0.25, heat: 0.15 });
      }
    }, mats);
  }

  return {
    dragonForm: dragons,
    breath,
    leapFx,
    leapLand,
    dragonFormFx,
    bigBang,
    teamHealFx,
    fireWhirl,
    confetti,
    /** 手品・大道芸（random の技）。何が出るかの前に出す */
    randomFx(p, sk) {
      if (sk.id === 'trick') trickFx(p);
      else if (sk.id === 'grandshow') {
        p.vmAnim = { kind: 'cheer', t: 0, dur: 1.15 };
        confetti(p.pos.x, p.pos.z, 140, 3, 6);
      }
    },
    updateF(dt) {
      dragons.update(dt);
    },
  };
}
