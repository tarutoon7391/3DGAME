// 技エフェクト（その7）：聖騎士・銃・鎖鎌使い・双子。skillfx.js から呼ぶ
//   smiteStart・smiteHit 聖撃（振りかぶって聖なる縦斬り） / divineFx 神の盾（光る天使の翼・体の前の光の大盾・羽マークの金の輪）
//   muzzle 銃口の光（銃の系統ごと：拳銃・火縄銃・長銃・回転銃身・砲・ロケット・火炎・光線… effects/area_muzzle.js）
//   grappleFx・chainBind・stormStart・stormTick 鎖鎌使い（effects/area_chain.js） / twinSwap・twinMarkClear 双子の入れ替わり
// 閃光は GPU の粒（effects/area_fx.js）。スプライトを毎回作らない
import * as THREE from 'three';
import { geo, glow, ease } from './fxkit.js';
import { wingIconTexture, glyphTexture } from './fxtex.js';
import { WEAPONS } from './weaponmodel.js';
import { GUN_JOBS } from './data/skillvis.js';
import { createMuzzle, MUZZLE_FAMILY } from './effects/area_muzzle.js';
import { createChainFx } from './effects/area_chain.js';
import { glowFlash, sparks, mote, pal } from './effects/area_fx.js';
import { shieldMaterial, discGeo } from './effects/area_shield.js';
import { isHigh } from './quality.js';

const sprite = (map, color, opacity = 1) => new THREE.SpriteMaterial({
  map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
});
const GOLD = 0xffd54f;

/** 天使の翼（片側）：羽根を扇に並べる。+X へ広がる */
function angelWing(mat, glowMat) {
  const g = new THREE.Group();
  const feather = geo('angelFeather', () => new THREE.SphereGeometry(1, 8, 4).scale(0.5, 0.1, 0.06).translate(0.5, 0, 0));
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(feather, row === 2 ? glowMat : mat);
      const len = (1.2 - row * 0.3) * (0.7 + i * 0.12);
      f.scale.set(len, 1 + row * 0.2, 1);
      f.position.set(0.1 * row, -0.05 * row, -0.02 * row);
      f.rotation.z = 0.9 - i * 0.28 - row * 0.05;
      g.add(f);
    }
  }
  return g;
}

export function createSkillFxG({ game, root, add, mesh, slash, column, slam }) {
  const fx = () => game.skillFx;
  function flash(x, y, z, color, size, dur) {
    glowFlash(game, x, y, z, color, size * 0.55, dur, { grow: 1.5 });
  }

  // ---------------- 聖騎士 ----------------
  function smiteStart(p, sk) {
    p.vmAnim = { kind: 'iai', t: 0, dur: (sk.windup || 0.15) + 0.25 };
    column(p.pos.x, p.pos.z, 0.8, 3, GOLD, (sk.windup || 0.15) + 0.1, p, 0.5);
  }
  function smiteHit(p, sk) {
    const yaw = p.yaw;
    const fx0 = p.pos.x + Math.sin(yaw) * 1.8;
    const fz0 = p.pos.z + Math.cos(yaw) * 1.8;
    slash(p.pos.x, p.pos.z, yaw, sk.radius + 0.6, 1.3, 0xffffff, { y: 1.5, roll: Math.PI / 2, dur: 0.32, sweep: 1.1 });
    slash(p.pos.x, p.pos.z, yaw, sk.radius + 1.2, 1.2, GOLD, { y: 1.45, roll: Math.PI / 2, dur: 0.42, sweep: 1.0 });
    column(fx0, fz0, 1.1, 7, 0xfff8e1, 0.5, null, 0.9); // 天から光の柱
    slam(p.pos.x, p.pos.z, sk.radius, GOLD);
    flash(fx0, 1, fz0, GOLD, 7, 0.45);
    flash(fx0, 1, fz0, 0xffffff, 3.5, 0.3);
    game.fx?.burst?.(fx0, 0.6, fz0, 0xfff59d, 30, { speed: 8, up: 7, life: 0.6, size: 0.16 });
    sparks(game, fx0, 0.8, fz0, GOLD, 24, { speed: 10, up: 0.7, grav: 6, life: 0.5, size: 0.06 });
    glowFlash(game, fx0, 0.5, fz0, GOLD, 2.2, 0.4, { tile: 'ring', grow: 2.4, pull: 0 });
    game.fx?.shake?.(0.5);
  }

  /**
   * 神の盾：使った人に天使の翼（白く光る羽根・光の羽が舞い落ちる）と、体の前に金色の光の大盾（六角の網・縁ほど明るい）。
   * 持っている盾も大きくなる。羽マークの金の輪が広がる
   */
  function divineFx(p, sk) {
    const dur = sk.dur || 6;
    const R = sk.radius || 12;
    fx().iconRing?.(p, R, GOLD, wingIconTexture(), 12, 1.4, 0.8);
    fx().iconRing?.(p, R * 0.6, 0xfff8e1, wingIconTexture(), 8, 1.1, 0.4);
    column(p.pos.x, p.pos.z, 1.4, 7, 0xfff59d, 0.6, p, 0.45);
    flash(p.pos.x, 2.5, p.pos.z, GOLD, 10, 0.6);
    sparks(game, p.pos.x, 2.0, p.pos.z, GOLD, 30, { speed: 7, up: 0.9, grav: 2, life: 0.8, size: 0.06 });
    game.fx?.shake?.(0.35);
    const body = p.model?.root;
    if (!body) return;
    // 背中の翼（白い羽根は少し自分で光る。いちばん外の列は金の光）
    // 羽根は光を受けて形が読めるよう、自分の光は控えめ（白く飛ばない）。いちばん外の列だけ金に光る
    const mF = new THREE.MeshStandardMaterial({ color: 0xfff9ef, emissive: 0xffe0a0, emissiveIntensity: 0.22, roughness: 0.6, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    const mG = glow(0xffd54f, 0.45);
    const wings = new THREE.Group();
    wings.position.set(0, 1.75, -0.28);
    const L = angelWing(mF, mG);
    const Rw = angelWing(mF, mG);
    L.scale.x = -1;
    wings.add(L, Rw);
    body.add(wings);
    // 体の前の光の大盾
    const mS = shieldMaterial('disc', GOLD, { hex: 7, fres: 1.2, fill: 0.1, hot: 0xfffbe6, frame: 1.4, line: 0.45, tint: 0.2 });
    const disc = new THREE.Mesh(discGeo(), mS);
    disc.position.set(0, 1.3, 0.85);
    disc.renderOrder = 3;
    body.add(disc);
    // 持っている盾を大きくする
    const shield = p.model.shield;
    const s0 = shield ? shield.scale.clone() : null;
    const gold = pal('divine', 0xffffff, 0xffe082, 0xc78a00);
    let acc = 0;
    add(new THREE.Group(), dur, (k, dt) => {
      const t = k * dur;
      const inK = ease(Math.min(1, t / 0.4));
      const outK = Math.max(0, (t - dur + 0.5) / 0.5);
      const s = Math.max(0.01, inK * (1 - outK));
      wings.scale.setScalar(s * 1.7);
      const flap = Math.sin(t * 3) * 0.18;
      L.rotation.y = 0.35 + flap;
      Rw.rotation.y = -0.35 - flap;
      L.rotation.z = Rw.rotation.z = 0.1 + flap * 0.5;
      mG.opacity = (0.32 + 0.18 * Math.sin(t * 6)) * s;
      disc.scale.setScalar(Math.max(0.01, s) * (1.05 + 0.03 * Math.sin(t * 4)));
      mS.uniforms.uAlpha.value = s * (0.75 + 0.15 * Math.sin(t * 5));
      mS.uniforms.uRipple.value = t < 0.8 ? t / 0.6 : 2;
      if (shield) {
        const b = 1 + 0.75 * s;
        shield.scale.set(s0.x * b, s0.y * b, s0.z * b);
      }
      // 翼から光の羽が舞い落ちる（時間あたりの数）
      acc += dt * (isHigh() ? 9 : 3) * s;
      while (acc >= 1) {
        acc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        const lx = side * (0.4 + Math.random() * 1.6);
        const lz = -0.35 - Math.random() * 0.3;
        const cy = Math.cos(p.yaw);
        const sn = Math.sin(p.yaw);
        mote(game, p.pos.x + lx * cy + lz * sn, 1.7 + Math.random() * 1.2, p.pos.z - lx * sn + lz * cy, (Math.random() - 0.5) * 0.4, -0.35, (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 0.6, 0.14, 0.05, gold, { tile: 'wisp', alpha: 0.85, fadeIn: 0.15, drag: 0.8 });
      }
      if (k >= 1) {
        body.remove(wings);
        body.remove(disc);
        mF.dispose();
        mG.dispose();
        mS.dispose();
        if (shield) shield.scale.copy(s0);
      }
    }, []);
  }

  // ---------------- 銃口の光（銃の系統ごと。effects/area_muzzle.js） ----------------
  const muzzleFx = createMuzzle(game);
  function muzzle(p) {
    const spec = WEAPONS[p.jobId];
    const family = MUZZLE_FAMILY[p.jobId] || (spec?.muzzle || GUN_JOBS.includes(p.jobId) ? 'pistol' : null);
    if (!family) return;
    p.muzzleT = 0.07; // 一人称の銃口の光（viewmodel.js）
    if (p === game.me?.() && p.hideBody) return; // 一人称の自分は手元で光らせる
    muzzleFx.fire(p, family, spec);
  }

  const chains = createChainFx({ game, add, mesh, slash, flash }); // 鎖鎌使い（effects/area_chain.js）
  const { grappleFx, chainBind, stormStart, stormTick } = chains;

  // ---------------- 双子の入れ替わり ----------------
  const twinMarks = new Map(); // プレイヤー → 場に置いたハート
  function heartBurst(x, y, z, color, n, speed) {
    const g = new THREE.Group();
    const parts = [];
    const m = sprite(glyphTexture('♥'), color); // 材質は1回のはじけで1つ（ハートごとに作らない）
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(m);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      g.add(sp);
      parts.push({ sp, v: new THREE.Vector3(Math.sin(a) * speed, 1.5 + Math.random() * 3, Math.cos(a) * speed) });
    }
    g.position.set(x, y, z);
    add(g, 0.7, (k, dt) => {
      for (const q of parts) {
        q.sp.position.addScaledVector(q.v, dt);
        q.v.multiplyScalar(1 - dt * 3);
        q.sp.scale.setScalar(0.55 * (1 - k * 0.5));
      }
      m.opacity = 1 - k;
    }, [m]);
    sparks(game, x, y, z, color, Math.round(n * 0.8), { speed: speed * 1.6, up: 0.5, grav: 4, life: 0.45, size: 0.05 });
  }
  /** 場に置くハート（次に使うと、ここまで斬り抜ける） */
  function placeMark(p, x, z, color, killOldAfter = 0) {
    const old = twinMarks.get(p);
    if (old) setTimeout(() => { old.dead = true; }, killOldAfter * 1000); // 行き先のハートは、たどり着いたら消える
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const mH = sprite(glyphTexture('♥'), color);
    const heart = new THREE.Sprite(mH);
    const mR = glow(color, 0.8);
    const ring = mesh(geo('twinRing', () => new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2)), mR);
    ring.position.y = 0.08;
    g.add(heart, ring);
    const rec = { dead: false, x, z };
    twinMarks.set(p, rec);
    let fade = 1;
    add(g, 600, (k, dt) => {
      const t = k * 600;
      if (rec.dead) fade -= dt * 4;
      heart.position.y = 1.4 + Math.sin(t * 2.5) * 0.15;
      heart.scale.setScalar(1.3 * Math.min(1, t * 4) * (1 + Math.sin(t * 5) * 0.06));
      ring.scale.setScalar(1.2 + Math.sin(t * 3) * 0.1);
      mH.opacity = Math.max(0, fade);
      mR.opacity = 0.6 * Math.max(0, fade);
      if (fade <= 0) return 'done';
    }, [mH, mR]);
    rec.g = g;
  }

  return {
    smiteStart, smiteHit, divineFx, muzzle, grappleFx, chainBind, stormStart, stormTick,
    /** 入れ替わり：使った場所でハートがはじけ、そこに次の目印のハートを置く。行き先のハートは消える */
    twinSwap(p, d, color, sk) {
      heartBurst(d.x, 1.3, d.z, color, 14, 5);
      flash(d.x, 1.3, d.z, color, 4, 0.35);
      if (d.sw) {
        const to = d.sw;
        // 行き先（前のハート）でももう一度はじける。たどり着いたころに
        setTimeout(() => {
          heartBurst(to.x, 1.3, to.z, color, 14, 5);
          flash(to.x, 1.3, to.z, color, 5, 0.35);
        }, (sk.time || 0.2) * 1000);
        // 通り道にハートを並べる
        const n = Math.max(2, Math.round(Math.hypot(to.x - d.x, to.z - d.z) / 1.5));
        for (let i = 1; i < n; i++) {
          const u = i / n;
          setTimeout(() => heartBurst(d.x + (to.x - d.x) * u, 1.2, d.z + (to.z - d.z) * u, color, 2, 1), u * (sk.time || 0.2) * 1000);
        }
      }
      placeMark(p, d.x, d.z, color, d.sw ? sk.time || 0.2 : 0);
    },
    /** 新しいボス：場のハートを全部消す */
    twinMarkClear() {
      for (const r of twinMarks.values()) r.dead = true;
      twinMarks.clear();
    },
  };
}
