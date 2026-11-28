// 一人称のビューモデル（画面右下の腕と武器）。カメラの子として置き、
// 最後に描く（深度を消してから描く）ので、壁に近づいても欠けたりめり込んだりしない
//
// 腕は「右手」「左手（両手の拳の職業だけ）」「影分身の薄い左手」の3本。どれも 位置のずれ（off）→ 肩（pivot）→ 手 → 持ち方（holder）→ ひねり（twist）→ 武器
// 腕当て・袖と籠手の手の形は materials/vm_arm.js（職業ごとに着せ替え、手は武器の握りに指を巻きつける）
// 振り方は武器の style（src/weaponmodel.js）で変わる。技ごとの特別な動きは p.vmAnim = { kind, t, dur }（jobs.js から）
import * as THREE from 'three';
import { PLAYER } from './data/player.js';
import { VIEW } from './data/view.js';
import { DEFAULT_JOB } from './data/jobs.js';
import { buildWeapon, HOLD_ROT, HOLD_POS } from './weaponmodel.js';
import { animateSpecial, vertical } from './vmanim.js';
import { createBladeAura } from './vmaura.js';
import { starTexture } from './fxtex.js';
import { GearMaterial } from './materials/gear_mat.js';
import { faceted } from './materials/gear_geo.js';
import { armKit, dressArm, undressArm, dragonArm, fitArm } from './materials/vm_arm.js';

const ORDER = 10000; // 透明物よりも後に描く
const LEFT_X = -0.72; // 左手の肩（右手の肩から見た位置）
const GHOST_DELAY = 0.12; // 分身の追い打ち（combat.js）と同じ遅れ

function vmMat(color, extra = {}) {
  // transparent にして描画順を最後へ回す（不透明度は 1 のまま、深度は書く）。extra.surface があれば手続きテクスチャの質感。
  // 手元の照り返し（materials/gear_mat.js）つき：エリアの空の一色に染まらず、金属が金属に見える
  return new GearMaterial({ color, roughness: 0.6, transparent: true, opacity: 1, depthWrite: true, ...extra });
}
const ghostMat = (color) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(color).lerp(new THREE.Color(0xb388ff), 0.65), transparent: true, opacity: 0.38,
  depthWrite: false, blending: THREE.AdditiveBlending,
});
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (k) => 1 - (1 - k) * (1 - k);
const smooth = (a, b, v) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** 動きの1つ分（腕ごと）。x は負で画面の中央寄り */
const pose = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, twist: 0, aim: false }); // aim：武器を前へ向けて構える（槍）
const AIM_ROT = [-1.5, 0.12, 0]; // 槍を前へ向けたときの持ち方

export function createViewModel(renderer, camera) {
  const root = new THREE.Group(); // カメラ基準の位置
  camera.add(root);
  const mats = [];
  const geos = [];
  const add = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.renderOrder = ORDER + 1;
    m.frustumCulled = false;
    parent.add(m);
    geos.push(geo);
    return m;
  };
  const look = PLAYER.look;
  let curLook = look; // 腕を着せた職業の見た目
  const dragonSkin = vmMat(0xc62828, { roughness: 0.5 }); // 竜化中の手
  const ghostArmMat = ghostMat(0x7e57c2);
  mats.push(dragonSkin, ghostArmMat);

  /** 腕を1本作る（肩 → 手 → 持ち方 → ひねり）。腕当て・袖・籠手の手は dressArm で着せる。mirror：左手 */
  function makeArm(baseX, baseY, baseZ, mirror) {
    const off = new THREE.Group();
    off.position.set(baseX, baseY, baseZ);
    root.add(off);
    const pivot = new THREE.Group();
    off.add(pivot);
    const hand = new THREE.Group();
    hand.position.set(0, 0, -0.42);
    pivot.add(hand);
    const handMesh = add(new THREE.BoxGeometry(0.1, 0.1, 0.1), dragonSkin, 0, 0, 0, hand); // 竜化中だけ見せる手
    handMesh.visible = false;
    const holder = new THREE.Group();
    hand.add(holder);
    const twist = new THREE.Group();
    holder.add(twist);
    return { off, pivot, hand, handMesh, holder, twist, base: [baseX, baseY, baseZ], weapon: null, mirror, dress: null };
  }
  const R = makeArm(0, 0, 0, false);
  const L = makeArm(LEFT_X, 0, 0, true);
  const Gh = makeArm(-0.3, 0.03, 0.05, true); // 影分身の薄い左手
  L.off.visible = false;
  Gh.off.visible = false;
  const aura = createBladeAura(R, ORDER); // 魔力付与の紫のオーラ
  // 竜化中の手：赤いうろこの腕と白い爪（武器は持たない）
  const clawMat = vmMat(0xfff3e0, { roughness: 0.45 });
  mats.push(clawMat);
  const claws = [R, L].map((A) => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = add(faceted(new THREE.ConeGeometry(0.045, 0.32, 5)), clawMat, (i - 1) * 0.045, 0.05, -0.16, g);
      c.rotation.x = -Math.PI / 2 - 0.4;
    }
    g.visible = false;
    A.hand.add(g);
    return g;
  });
  // 銃口の光（撃った瞬間だけ。拳銃使い）
  const muzzleMat = new THREE.SpriteMaterial({ map: starTexture(), color: 0xffe0b2, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  mats.push(muzzleMat);
  const muzzle = new THREE.Sprite(muzzleMat);
  muzzle.renderOrder = ORDER + 3;
  muzzle.visible = false;
  R.twist.add(muzzle);
  const muzzleL = new THREE.Sprite(muzzleMat); // 左手の銃口（ガトリングの二丁持ち）
  muzzleL.renderOrder = ORDER + 3;
  muzzleL.visible = false;
  L.twist.add(muzzleL);
  /** 武器の形の一番前（-Z）・上寄りを銃口とみなす */
  function autoMuzzle() {
    const bb = new THREE.Box3();
    weapon.group.updateMatrix();
    weapon.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox();
      o.updateMatrix();
      const m = new THREE.Matrix4();
      for (let q = o; q && q !== weapon.group; q = q.parent) m.premultiply(q.matrix);
      bb.union(o.geometry.boundingBox.clone().applyMatrix4(m));
    });
    if (bb.isEmpty()) return null;
    return [(bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.6, bb.min.z - 0.02].map((v) => +v.toFixed(3));
  }
  let dragonOn = false;
  function setDragon(on) {
    if (on === dragonOn) return;
    dragonOn = on;
    for (const g of claws) g.visible = on;
    if (R.weapon) R.weapon.group.visible = !on;
    if (L.weapon) L.weapon.group.visible = !on;
    for (const A of [R, L]) {
      A.handMesh.visible = on;
      dragonArm(A, on);
    }
  }
  // 手品の帽子（左手の前に、口を上にして持つ）
  const hat = new THREE.Group();
  hat.position.set(-0.24, -0.17, -0.5);
  hat.rotation.set(0.22, 0, 0.15);
  root.add(hat);
  const hatMat = vmMat(0x37474f);
  const hatBand = vmMat(0xff1744);
  mats.push(hatMat, hatBand);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 14, 1, true), hatMat, 0, 0, 0, hat).material.side = THREE.DoubleSide;
  add(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 14), hatBand, 0, 0.05, 0, hat);
  add(new THREE.CylinderGeometry(0.19, 0.19, 0.015, 16), hatMat, 0, 0.1, 0, hat);
  const hatIn = vmMat(0x050505);
  mats.push(hatIn);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 14), hatIn, 0, -0.095, 0, hat);
  hat.traverse((o) => { o.renderOrder = ORDER + 1; o.frustumCulled = false; });
  hat.visible = false;
  let hatK = 0;

  let weapon = null; // 右手の武器 { group, style, dual, flashMats, mats }
  let flashMats = [];
  let weaponId = '';
  const setFlash = (hex) => {
    for (const m of flashMats) m.emissive.setHex(hex);
  };

  /** 腕と手を着せる（職業の見た目で腕当て・袖が変わる）。jobId が null なら素手（握りこぶし） */
  function dress(A, makeMat, jobId, w) {
    dressArm(A, { kit: armKit(curLook), look: curLook, makeMat, order: ORDER + 1, weapon: w, jobId });
    if (dragonOn && A !== Gh) dragonArm(A, true);
  }
  const EMPTY = { hold: 'up', group: { scale: new THREE.Vector3(1, 1, 1) } }; // 何も持たない手
  /** 腕に武器を持たせる。mirror：左手（左右反転の持ち方） */
  function arm(A, jobId, colors, makeMat, mirror) {
    if (A.weapon) {
      A.twist.remove(A.weapon.group);
      A.weapon.mats.forEach((m) => m.dispose()); // 形（geometry）は weaponmodel.js で使い回すので消さない
    }
    A.weapon = buildWeapon(jobId, colors, makeMat);
    A.weapon.group.traverse((o) => {
      if (!o.isMesh) return;
      o.renderOrder = ORDER + 1;
      o.frustumCulled = false;
    });
    if (mirror) A.weapon.group.scale.x *= -1;
    A.twist.add(A.weapon.group);
    const r = A.weapon.rot || HOLD_ROT[A.weapon.hold] || HOLD_ROT.up;
    const hp = A.weapon.pos || HOLD_POS[A.weapon.hold] || HOLD_POS.up;
    A.holder.rotation.set(r[0], mirror ? -r[1] : r[1], mirror ? -r[2] : r[2]);
    A.baseRot = A.holder.rotation.clone();
    A.holder.position.set(mirror ? -hp[0] : hp[0], hp[1], hp[2]);
    if (dragonOn && A !== Gh) A.weapon.group.visible = false;
    dress(A, makeMat, jobId, A.weapon);
    return A.weapon;
  }
  /** 左手の武器を外して素手にする（拳を握った手） */
  function unarmLeft() {
    if (L.weapon) {
      L.twist.remove(L.weapon.group);
      L.weapon.mats.forEach((m) => m.dispose());
      L.weapon = null;
    }
    const r = HOLD_ROT.up;
    L.holder.rotation.set(r[0], -r[1], -r[2]);
    L.baseRot = L.holder.rotation.clone();
    L.holder.position.set(0, 0, 0);
    dress(L, vmMat, null, EMPTY);
  }
  function equip(jobId, lk, accent) {
    curLook = lk;
    const colors = { metal: lk.swordColor, accent, armor: lk.armorColor };
    weapon = arm(R, jobId, colors, vmMat, false);
    if (weapon.dual) arm(L, jobId, colors, vmMat, true);
    else unarmLeft();
    L.off.visible = weapon.dual;
    arm(Gh, jobId, colors, (c) => ghostMat(c), true);
    flashMats = weapon.flashMats;
    weaponId = jobId;
    curColors = colors;
    akimbo = false;
  }
  let curColors = null;
  let akimbo = false; // 左手にも同じ武器（ガトリング中）
  /** 左手に、右手と同じ武器を左右反転で持たせる／外す */
  function setAkimbo(on) {
    if (on === akimbo || weapon?.dual) return;
    akimbo = on;
    if (on) arm(L, weaponId, curColors, vmMat, true);
    else unarmLeft();
  }
  equip(DEFAULT_JOB, look, 0xffd54f);

  // 深度を消すための見えない板（ビューモデルより先に描かれる）
  const clearMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, colorWrite: false });
  mats.push(clearMat);
  const clearer = add(new THREE.PlaneGeometry(0.01, 0.01), clearMat, 0, 0, -0.5, root);
  clearer.renderOrder = ORDER;
  clearer.onBeforeRender = (r) => {
    r.state.buffers.depth.setMask(true);
    r.clearDepth();
  };

  let swayX = 0;
  let swayY = 0;
  let spinVis = 0;
  // 見切りのときだけ見える、左下の鞘
  const history = []; // 右手の動きの記録（影分身の手が少し遅れてまねる）
  let clock = 0;

  /** 突き（槍・拳）：構えて引き → 一気に前へ → 戻す。actT は今の段の経過、hit は当たる瞬間 */
  function thrust(P, actT, hit, dur, reach) {
    if (actT < hit) {
      const k = actT / hit;
      P.z += 0.08 * ease(clamp01(k / 0.6)) - (0.08 + reach) * smooth(0.6, 1, k);
    } else {
      const r = clamp01((actT - hit) / Math.max(0.05, dur - hit));
      P.z += -reach * (1 - ease(r) * 0.85);
    }
  }
  const guard = (P) => {
    // 両手の拳の構え（胸の前に上げる）
    P.x -= 0.1;
    P.y += 0.14;
    P.z += 0.1;
    P.rx += 0.35;
  };

  /** 右手・左手の動きを決める */
  function animate(p, dt, Rp, Lp) {
    const style = weapon?.style || 'swing';
    const a = p.action;
    const combo = p.job?.basic.combo;
    if (style === 'fist2') {
      guard(Rp);
      guard(Lp);
    }
    if (a === 'attack' && combo) {
      const c = combo[p.combo] || combo[0];
      const last = p.combo === combo.length - 1;
      const k = Math.min(1, p.actT / (c.hit * 1.8)); // 当たりの少し後まで振り切る
      const e = ease(k);
      if (p.waveT > 0) {
        // 衝撃波：前へ突き出して振り下ろす
        const w = 1 - p.waveT / 0.4;
        Rp.z -= Math.sin(w * Math.PI) * 0.15;
        Rp.rx = 0.5 - w * 1.4;
        setFlash(0x2a6f8f);
      } else if (style === 'thrust') {
        // 槍：前へまっすぐ突く。3段目は深く突き込み、槍をひねって光らせる
        Rp.aim = true;
        Rp.rx = 0.08;
        Rp.ry = 0.12;
        Rp.x -= 0.06;
        Rp.y += 0.02;
        thrust(Rp, p.actT, c.hit, c.dur, last ? 0.5 : 0.32);
        if (last) {
          Rp.twist = e * Math.PI * 2;
          Rp.rz = Math.sin(e * Math.PI) * 0.25;
          setFlash(p.actT < c.hit * 1.6 ? 0x5a4a20 : 0x000000);
        }
      } else if (style === 'fist2') {
        // 格闘家：右・左・右・左・右と交互に突く（5段目は強く）
        const P = p.combo % 2 === 0 ? Rp : Lp;
        P.rx -= 0.35;
        P.x -= 0.04;
        thrust(P, p.actT, c.hit, c.dur, last ? 0.55 : 0.4);
        if (last) setFlash(p.actT < c.hit * 1.5 ? 0x5a3a10 : 0x000000);
      } else if (last && weapon?.lastV) {
        // 竜人の3段目：真上へ振りかぶって、まっすぐ縦に振り下ろす
        vertical(Rp, Math.min(1, p.actT / (c.hit * 0.6)), Math.max(0, Math.min(1, (p.actT - c.hit * 0.6) / (c.hit * 0.5))));
        if (p.actT < c.hit * 1.4) setFlash(0x5a2a10);
      } else if (last) {
        // 最後の段：振りかぶって真上から振り下ろし（斧は刃を縦に、鎌も縦に）
        Rp.rx = 0.7 - e * 1.6;
        Rp.x -= 0.1 * e;
        if (style === 'axe' || style === 'scythe') Rp.twist = Math.PI / 2;
      } else {
        // 横に薙ぐ（1段目は右→左、2段目は左→右）。鎌は1段目だけ刃を反転
        const dir = p.combo % 2 === 0 ? 1 : -1;
        Rp.ry = -dir * (0.6 - e * 1.4);
        Rp.rx = -1.05;
        Rp.rz = dir * 0.5;
        Rp.y += 0.24;
        Rp.x -= 0.16;
        if (style === 'scythe' && p.combo === 0) Rp.twist = Math.PI;
      }
    } else if ((a === 'shoot' || a === 'cast' || (a !== 'attack' && p.waveT > 0)) && !p.vmAnim) {
      // 飛び道具・詠唱：武器を前へ突き出す
      const w = a === 'cast' ? Math.min(1, p.actT / (p.actDur || 0.4)) : 1 - Math.max(0, p.waveT) / 0.25;
      Rp.z -= Math.sin(Math.min(1, w) * Math.PI) * 0.12;
      Rp.rx += a === 'cast' ? 0.6 - w * 0.4 : -0.3;
      setFlash(0x2a3f6f);
    } else if (a === 'dash') {
      // 突進：低く構えて突き抜ける（槍は前へ構える）
      Rp.rx = style === 'thrust' ? 0.05 : -1.2;
      Rp.y -= 0.08;
      if (style === 'thrust') {
        Rp.aim = true;
        Rp.z -= 0.2;
      }
      spinVis = 1;
    } else if (a === 'spin') {
      // 回転斬り：真右から真左まで 180 度、画面を大きく横切って薙ぐ
      const k = ease(Math.min(1, p.actT / (p.actDur || 0.5)));
      Rp.ry = -Math.PI / 2 + k * Math.PI;
      Rp.rx = -1.15;
      Rp.rz = 0.45;
      Rp.y += 0.2;
      Rp.x -= 0.3;
      if (p.vmAnim?.kind === 'spinflip') Rp.twist = Math.PI; // 魂刈り：鎌を反転させて振る
      spinVis = 1;
    } else if (a === 'dodge') {
      // 回避：腕を引いて沈む
      const k = Math.sin(Math.min(1, p.actT / PLAYER.dodgeTime) * Math.PI);
      for (const P of [Rp, Lp]) {
        P.y -= 0.12 * k;
        P.x += 0.06 * k;
        P.rz -= 0.5 * k;
      }
    }

    // ---- 技ごとの特別な動き（src/vmanim.js） ----
    const V = p.vmAnim;
    if (V) {
      V.t += dt;
      const r = animateSpecial(V, clamp01(V.t / V.dur), Rp, Lp, setFlash);
      hatK = r?.hat || 0;
      if (r?.spin) spinVis = 1;
      if (V.t >= V.dur) p.vmAnim = null;
    }
  }

  const vm = {
    visible: true,
    setVisible(v) {
      vm.visible = v;
      root.visible = v;
    },
    /** p：プレイヤー、rig：カメラ（マウスの動き） */
    update(dt, p, rig) {
      if (!vm.visible) return;
      const V = VIEW.vm;
      // マウスを動かすと少し遅れてついてくる
      swayX += (-rig.lastDx * VIEW.vm.lookLag - swayX) * Math.min(1, dt * 10);
      swayY += (rig.lastDy * VIEW.vm.lookLag - swayY) * Math.min(1, dt * 10);
      // 歩き・ダッシュ・バテの揺れ（VIEW.bob が 0 なら揺れない）
      const bobOn = VIEW.bob > 0 ? 1 : 0;
      const walk = p.walking ? (p.dashing ? 1.8 : p.tired ? 0.6 : 1) : 0;
      const ph = p.walkPhase;
      root.position.set(
        V.x + swayX + Math.cos(ph) * V.sway * walk * bobOn,
        V.y + swayY - Math.abs(Math.sin(ph)) * V.sway * walk * bobOn,
        V.z,
      );
      const Rp = pose();
      const Lp = pose();
      for (const P of [Rp, Lp]) {
        if (p.dashing) { P.y -= 0.06; P.rx = -0.35; P.rz = -0.15; } // ダッシュ：武器を下げて構える
        if (p.tired) { P.y -= 0.1; P.rx -= 0.25; } // バテ：腕が下がる
        if (p.hurtT > 0) { const k = p.hurtT / 0.3; P.y -= 0.05 * k; P.rx += 0.4 * k; }
      }
      const ench = p.buffs?.enchant?.t > 0;
      setFlash(spinVis > 0 ? 0x1f4f6f : ench ? (Math.sin(performance.now() / 120) > 0 ? 0x3a1470 : 0x24104a) : 0x000000); // 光らせる動きは animate の中で上書き
      hatK = 0;
      if (p.dragon) for (const P of [Rp, Lp]) { P.y += 0.12; P.rx += 0.4; P.x -= 0.04; } // 竜の手は爪を見せて構える
      animate(p, dt, Rp, Lp);
      // 矢の雨など：真上へ向けて放つ（p.aimUpT 秒）
      if (p.aimUpT > 0) {
        const k = Math.sin(Math.min(1, 1 - p.aimUpT / 0.45) * Math.PI);
        Rp.rx += 1.15 * k;
        Rp.y += 0.1 * k;
        p.aimUpT -= dt;
      }
      spinVis = Math.max(0, spinVis - dt * 4);
      // 右手
      R.off.position.set(Rp.x, Rp.y, Rp.z);
      R.pivot.rotation.set(Rp.rx, Rp.ry, Rp.rz, 'YXZ');
      R.twist.rotation.y = Rp.twist;
      aura.update(dt, ench);
      // 銃口の光
      let mz = weapon?.muzzle;
      if (mz === 'auto') mz = weapon.muzzle = autoMuzzle(); // 銃の形の一番前を銃口にする
      if (mz && p.muzzleT > 0) {
        muzzle.visible = true;
        muzzle.position.set(mz[0], mz[1], mz[2]);
        muzzle.scale.setScalar(0.2 + Math.random() * 0.1);
        muzzleMat.rotation = Math.random() * 6.28;
        p.muzzleT -= dt;
      } else muzzle.visible = false;
      if (Rp.aim) R.holder.rotation.set(AIM_ROT[0], AIM_ROT[1], AIM_ROT[2]);
      else if (R.baseRot) R.holder.rotation.copy(R.baseRot);
      fitArm(R); // 持ち方が変わったら、手を握りへ・腕を手首へ置き直す
      // 左手（両手の拳の職業だけ。大盤振る舞いの両手の振り上げでも出す）。左右反転して置く
      setDragon(!!p.dragon); // 竜化中は赤い腕と爪
      hat.visible = hatK > 0;
      if (hatK > 0) hat.scale.setScalar(Math.min(1, hatK * 3));
      // ガトリング中：左手にも同じ銃を反転させて持ち、右手と同じ構え
      if (p.akimboT > 0) p.akimboT -= dt;
      setAkimbo(p.akimboT > 0);
      if (akimbo) {
        Object.assign(Lp, Rp);
        if (Rp.aim) L.holder.rotation.set(AIM_ROT[0], -AIM_ROT[1], -AIM_ROT[2]);
        else if (L.baseRot) L.holder.rotation.copy(L.baseRot);
        muzzleL.visible = muzzle.visible;
        if (muzzle.visible) {
          muzzleL.position.set(-muzzle.position.x, muzzle.position.y, muzzle.position.z);
          muzzleL.scale.copy(muzzle.scale);
        }
      } else muzzleL.visible = false;
      L.off.visible = !!weapon?.dual || akimbo || p.vmAnim?.kind === 'cheer' || !!p.dragon;
      if (L.off.visible) {
        L.off.position.set(LEFT_X - Lp.x, Lp.y, Lp.z);
        L.pivot.rotation.set(Lp.rx, -Lp.ry, -Lp.rz, 'YXZ');
        L.twist.rotation.y = -Lp.twist;
        fitArm(L);
      }
      // 影分身：左の薄い手が少し遅れて、右手と左右反転の同じ動きをする
      clock += dt;
      history.push({ t: clock, ...Rp });
      while (history.length > 2 && history[1].t <= clock - GHOST_DELAY) history.shift();
      const clone = p.buffs?.clone;
      Gh.off.visible = !!(clone && clone.t > 0);
      if (Gh.off.visible) {
        const h = history[0];
        Gh.off.position.set(-0.3 - h.x, 0.03 + h.y, 0.05 + h.z);
        Gh.pivot.rotation.set(h.rx, -h.ry, -h.rz, 'YXZ');
        Gh.twist.rotation.y = -h.twist;
        const o = 0.3 + 0.12 * Math.sin(clock * 6);
        ghostArmMat.opacity = o;
        Gh.weapon?.mats.forEach((m) => (m.opacity = o));
        Gh.dress?.mats.forEach((m) => (m.opacity = o));
      }
    },
    /** 職業の見た目に替える（腕当て・袖の色と、手に持つ武器） */
    setLook(lk, jobId = DEFAULT_JOB, color = '#ffd54f') {
      // 職業が同じでも見た目（武器の色・腕の色）が違えば着せ替える（起動時の仮の見た目から職業の見た目へ）
      if (jobId !== weaponId || lk !== curLook) equip(jobId, lk, parseInt(String(color).replace('#', ''), 16));
    },
    dispose() {
      camera.remove(root);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      for (const A of [R, L, Gh]) {
        A.weapon?.mats.forEach((m) => m.dispose());
        undressArm(A);
      }
      aura.dispose();
    },
  };
  return vm;
}
