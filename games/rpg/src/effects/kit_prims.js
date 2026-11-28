// 技の基本の部品の中身（skillfx.js の slash・column・streak・sigil・beam。名前と引数は前と同じ）
//   slash  … 斬撃の弧：鋭く熱い刃先が弧に沿って走り、色の付いた三日月の体（乗算済みアルファで下を少し隠す＝明るい地面でも読める）と
//            内側へ遅れて消えるにじみを引く。刃先から火花（high）。一人称の自分の斬撃は体を薄く（画面を覆わない）
//   column … 光の柱：流れ上がる筋の外側の筒＋明るい芯＋根元の光と広がる輪＋昇る光の粒
//   streak … 光の筋：尾は細く先端ほど太い帯（水平と垂直の2枚）が先端へ縮み、道すじに火花・先端に光（even で太さのそろった弾道の線）
//   sigil  … 地面の魔法陣：二重に逆回りする陣と根元の光。overhead で頭の上にも大きな陣（後ろにやわらかい光）
//   beam   … 光線：太さのそろった光の帯2枚と細い芯、根元と当たった所の光と火花
// 一人称の自分（体を描かない）についていく柱は、筒を出さない（画面が柱の内側で埋まらないように）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { arcGeo, columnGeo, ribbonGeo, discGeo, beamGeo, flatGeo, glow, hotOf, ease } from '../fxkit.js';
import { sigilTexture, starTexture } from '../fxtex.js';
import { arcMat, columnMat, ribbonMat } from './kit_shader.js';
import { softDiscTexture } from './kit_tex.js';
import { fxStyle } from './skill_style.js';
import { dueCount } from './kit_burst.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const HALF_PI = Math.PI / 2;

/** core：{ game, add, mesh, kit（effects/kit_burst.js） } */
export function createKitPrims({ game, add, mesh, kit }) {
  /** 弧に沿って、刃先が通るときに火花を飛ばす（刃先が来る時刻まで遅らせて一度に出す） */
  function arcSparks(g, blade, arc, color, dur, tHead, n) {
    g.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.3 + Math.random() * 0.6) / n;
      const th = -HALF_PI - arc / 2 + t * arc;
      _v.set(Math.cos(th) * 0.93, 0, -Math.sin(th) * 0.93);
      blade.localToWorld(_v);
      _w.set(-Math.sin(th), 0, -Math.cos(th)).transformDirection(blade.matrixWorld); // 弧の進む向き（裏返しの拡大も効く）
      const hk = 1 - Math.sqrt(Math.max(0, 1 - (t + 0.05) / 1.2));
      kit.sparks(_v.x, _v.y, _v.z, _w.x, _w.y + 0.2, _w.z, color, 1, 7, 0.4, { delay: hk * tHead * dur, life: 0.32, size: 0.05 });
    }
  }

  /** 扇の斬撃。roll：進む向きを軸にした傾き（0＝水平、π/2＝縦斬り）。sweep の符号で刃の進む向き */
  function slash(x, z, yaw, range, arc, color, { y = 1.1, roll = 0, dur = 0.28, sweep = 0.5 } = {}) {
    arc = Math.min(arc, Math.PI * 2 - 0.01);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(0, yaw, 0);
    const tilt = new THREE.Group();
    tilt.rotation.z = roll;
    g.add(tilt);
    const sw = new THREE.Group();
    tilt.add(sw);
    const quick = dur < 0.25; // 通常攻撃の軌跡
    // 一人称の自分の斬撃は目の前いっぱいに広がるので、刃の体で画面を覆わない（光だけにする）
    const me = game.me?.();
    const nearEye = !!(me?.hideBody && Math.hypot(me.pos.x - x, me.pos.z - z) < 0.8);
    const m = arcMat(color, { gain: quick ? 1.2 : 1.35, edge: 0.84, body: nearEye ? 0.25 : 1 });
    const blade = mesh(arcGeo(arc, 0.38), m);
    sw.add(blade);
    const dir = sweep < 0 ? -1 : 1;
    const R = Math.max(0.3, range);
    blade.scale.set(R * dir, 1, R);
    sw.rotation.y = -0.5 * sweep * 0.3;
    const tHead = 0.38; // 刃先が端から端まで進む時間（寿命の割合）
    add(g, dur, (k) => {
      const hk = Math.min(1, k / tHead);
      const u = m.uniforms;
      u.uHead.value = -0.05 + 1.2 * (1 - (1 - hk) * (1 - hk));
      u.uTail.value = 0.55 + 1.2 * k;
      u.uFade.value = k < 0.4 ? 1 : Math.max(0, 1 - (k - 0.4) / 0.6) ** 1.3;
      sw.rotation.y = (k - 0.5) * sweep * 0.3;
      const s = R * (0.94 + 0.1 * ease(k));
      blade.scale.set(s * dir, 1, s);
    }, [m]);
    if (isHigh()) arcSparks(g, blade, arc, color, dur, tHead, quick ? 2 : Math.min(9, 4 + Math.round(R)));
  }

  /** 光の柱（足元から立ち上がる）。follow があればその人についていく */
  function column(x, z, r, h, color, dur, follow = null, opacity = 0.85) {
    const fpsSelf = !!(follow && follow === game.me?.() && follow.hideBody);
    const hi = isHigh();
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const mats = [];
    let shell = null;
    let core = null;
    let mS = null;
    let mC = null;
    if (!fpsSelf) {
      mS = columnMat(color, { opacity, gain: 1.0 });
      mC = columnMat(color, { core: 1, hot: 0.65, gain: 1.5, scroll: 1.3, opacity });
      shell = mesh(columnGeo(), mS);
      core = mesh(columnGeo(), mC);
      g.add(shell, core);
      mats.push(mS, mC);
    }
    const mBase = glow(hotOf(color, 0.3), 0, softDiscTexture());
    const base = mesh(flatGeo(), mBase);
    base.position.y = 0.05;
    g.add(base);
    mats.push(mBase);
    kit.groundRing(x, z, r * 1.7, color, Math.min(0.55, dur * 0.7), 0.6);
    const em = { acc: 0 };
    const el = fxStyle(color).el;
    const tile = el === 'arcane' || el === 'holy' || el === 'ice' || el === 'dark' ? 'rune' : 'spark';
    const rate = (hi ? 14 : 4) * Math.min(2.5, Math.max(0.7, r));
    const rise = Math.min(4, 1.2 + h * 0.25);
    add(g, dur, (k, dt) => {
      if (follow) g.position.set(follow.pos.x, 0, follow.pos.z);
      const t = k * dur;
      const up = Math.min(1, t / Math.min(0.18, dur * 0.3));
      const fade = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      if (shell) {
        const rr = r * (1 + 0.12 * k);
        shell.scale.set(rr, h, rr);
        core.scale.set(r * 0.24, h * 0.9, r * 0.24);
        mS.uniforms.uTime.value += dt;
        mC.uniforms.uTime.value += dt;
        mS.uniforms.uTop.value = mC.uniforms.uTop.value = ease(up);
        mS.uniforms.uOpacity.value = opacity * fade;
        mC.uniforms.uOpacity.value = opacity * fade * (1 - 0.45 * k);
      }
      base.scale.setScalar(r * (1.2 + 0.35 * ease(Math.min(1, t / 0.25))));
      mBase.opacity = 0.75 * fade;
      const n = dueCount(em, rate * fade, dt);
      if (n > 0) kit.motes(g.position.x, g.position.z, r * 0.95, color, n, { tile, rise, life: 0.8, size: tile === 'rune' ? 0.24 : 0.07 });
    }, mats);
  }

  /** 地面の魔法陣（ゆっくり回る）。follow があればその相手の足元についていく。overhead：頭の上にも陣 */
  function sigil(x, z, r, color, dur, follow = null, overhead = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const m = glow(color, 1, sigilTexture());
    const d = mesh(discGeo(), m);
    d.position.y = 0.07;
    const m2 = glow(hotOf(color, 0.45), 1, sigilTexture());
    const d2 = mesh(discGeo(), m2);
    d2.position.y = 0.072;
    const mB = glow(color, 0, softDiscTexture());
    const bd = mesh(flatGeo(), mB);
    bd.position.y = 0.066;
    g.add(bd, d, d2);
    const mats = [m, m2, mB];
    let sp = null;
    let mSp = null;
    let halo = null;
    let mHalo = null;
    if (overhead) {
      // 頭の上の陣（後ろにやわらかい光。遠くからでも「かかっている」と分かる大きさ）
      mHalo = new THREE.SpriteMaterial({ map: softDiscTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      halo = new THREE.Sprite(mHalo);
      mSp = new THREE.SpriteMaterial({ map: sigilTexture(), color: hotOf(color, 0.25), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      sp = new THREE.Sprite(mSp);
      g.add(halo, sp);
      mats.push(mSp, mHalo);
    }
    kit.groundRing(x, z, r * 1.05, color, 0.5, 0.55);
    add(g, dur, (k, dt) => {
      if (follow) g.position.set(follow.pos.x, 0, follow.pos.z);
      d.rotation.y += dt * 1.2;
      d2.rotation.y -= dt * 2.1;
      const a = k < 0.12 ? k / 0.12 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const s = r * (0.8 + 0.2 * ease(Math.min(1, k / 0.2)));
      d.scale.set(s, 1, s);
      d2.scale.set(s * 0.56, 1, s * 0.56);
      bd.scale.setScalar(s * 0.9);
      m.opacity = a;
      m2.opacity = a * 0.7;
      mB.opacity = a * 0.5;
      if (sp) {
        const top = (follow?.hpY ?? 2.5) + 1.3;
        const pop = 0.6 + 0.4 * ease(Math.min(1, k / 0.15));
        sp.position.y = top;
        halo.position.y = top;
        sp.scale.setScalar(2.3 * pop);
        halo.scale.setScalar(3.4 * pop);
        mSp.rotation += dt * 1.5;
        mSp.opacity = a;
        mHalo.opacity = a * 0.45;
      }
    }, mats);
  }

  /**
   * 横に流れる光の筋（突進・瞬間移動）。(x0,z0) から (x1,z1) へ、先端ほど太く明るい
   * opt：{ flash 先端の光（既定は太い筋だけ）, even 太さと明るさをそろえる（弾道の光の線） }
   */
  function streak(x0, z0, x1, z1, width, color, dur, y = 1.0, opt = null) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.1) return;
    const g = new THREE.Group();
    g.position.set(x0, y, z0);
    g.rotation.y = Math.atan2(x1 - x0, z1 - z0) - HALF_PI;
    const m = opt?.even
      ? ribbonMat(color, { taper: 0, even: 1, hot: 0.6, gain: 1.6, flow: 6, len: Math.max(2, len / 3) })
      : ribbonMat(color, { gain: 1.3, flow: 3, len: Math.max(1.5, len / 3) });
    const flat = mesh(ribbonGeo(), m); // 水平
    flat.rotation.x = -HALF_PI;
    const up = mesh(ribbonGeo(), m); // 垂直
    g.add(flat, up);
    add(g, dur, (k, dt) => {
      const u = m.uniforms;
      u.uTime.value += dt;
      u.uTailK.value = 0.85 * ease(k);
      u.uFade.value = 1 - k * k;
      const w = width * (1.15 - 0.35 * k);
      flat.scale.set(len, w, 1);
      up.scale.set(len, w * 0.75, 1);
    }, [m]);
    const dx = (x1 - x0) / len;
    const dz = (z1 - z0) / len;
    if (isHigh() && width >= 0.3) {
      // 道すじに残る火花
      const n = Math.min(14, Math.round(len * 1.2));
      for (let i = 0; i < n; i++) {
        const t = Math.random();
        kit.sparks(x0 + dx * len * t, y + (Math.random() - 0.5) * width * 0.6, z0 + dz * len * t, dx * 0.4, 0.3, dz * 0.4, color, 1, 2.5, 1, { life: 0.45, acc: -3, size: 0.05 });
      }
    }
    if (opt?.flash ?? width >= 0.5) kit.flash(x1, y, z1, color, Math.min(3.5, 1.2 + width * 1.4), 0.25, { rays: 2, sparks: 0.6, accent: 0.6 });
  }

  /** 光線：(x,z) から yaw 向きへ。壁で止まる */
  function beam(x, z, yaw, len, width, color, dur = 0.3) {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    let L = 1;
    while (L < len && !game.world?.blocked?.(x + s * L, z + c * L, true)) L += 0.6;
    const g = new THREE.Group();
    g.position.set(x + s * 0.6, 1.2, z + c * 0.6);
    g.rotation.y = yaw;
    const mCore = glow(hotOf(color, 0.45), 1);
    const core = mesh(beamGeo(), mCore);
    const mR = ribbonMat(color, { taper: 0, even: 1, hot: 0.3, gain: 1.1, flow: 7, len: Math.max(2, L / 3) });
    const holder = new THREE.Group();
    holder.rotation.y = -HALF_PI; // 帯の +X を光線の向き（+Z）へ
    const rA = mesh(ribbonGeo(), mR);
    const rB = mesh(ribbonGeo(), mR);
    rB.rotation.x = HALF_PI;
    holder.add(rA, rB);
    const mEnd = new THREE.SpriteMaterial({ map: starTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const end = new THREE.Sprite(mEnd);
    end.position.z = L;
    g.add(holder, core, end);
    add(g, dur, (k, dt) => {
      const w = Math.max(0.15, width) * (1 - k * 0.7);
      core.scale.set(w * 0.16, w * 0.16, L);
      rA.scale.set(L, w * 1.1, 1);
      rB.scale.set(L, w * 1.1, 1);
      mR.uniforms.uTime.value += dt;
      mR.uniforms.uFade.value = 1 - k;
      end.scale.setScalar(2.2 * (1 - k * 0.5));
      mCore.opacity = 1 - k;
      mEnd.opacity = 1 - k;
    }, [mCore, mR, mEnd]);
    const ex = x + s * (L + 0.6);
    const ez = z + c * (L + 0.6);
    kit.flash(x + s * 0.9, 1.2, z + c * 0.9, color, Math.min(3, 1 + width), 0.22, { rays: 2, sparks: 0.4, accent: 0 });
    kit.flash(ex, 1.2, ez, color, Math.min(4, 1.4 + width * 1.2), 0.3, { sparks: 0.8, accent: 0.7 });
  }

  return { slash, column, sigil, streak, beam };
}
