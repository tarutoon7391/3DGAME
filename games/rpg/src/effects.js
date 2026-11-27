// 演出：パーティクル・ダメージ数字・画面揺れ・ヒットストップ・攻撃の予兆表示（game.fx）
// 中身の見た目は src/effects/ の core_*.js（粒＝core_particles.js、数字＝core_text.js、予兆の形と材質＝core_tele.js）
// 公開の名前・引数・戻り値は前と同じ（raid.js が burst・telegraph・shake・text を差し替えて協力プレイへ中継している）
import * as THREE from 'three';
import { seeded } from './util.js';
import { onQualityChange } from './quality.js';
import { createParticles } from './effects/core_particles.js';
import { createDmgText } from './effects/core_text.js';
import { createTeleKit, TELE_ORDER } from './effects/core_tele.js';
import { quietly, skipRandom } from './effects/core_rng.js';

/** 予兆の濃さの既定（setTeleOpacity(null) で戻す値）。一人称では game.js が VIEW.teleBoost を渡す */
const TELE_BASE = { outer: 0.22, inner: 0.45 };
/** 予兆の板の高さ（床 y=0、床の飾り 0.02 以下の上。前は外側 0.04・内側 0.05） */
const TELE_Y = 0.045;
/** 前の実装（立方体の粒＋予兆の材質2つ）が初期化で使っていた Math.random の回数（three の UUID 6個 × 4回） */
const OLD_INIT_RANDOM = 24;

export function createEffects(scene, camera) {
  // ---- パーティクル（effects/core_particles.js） ----
  // three のオブジェクトの UUID で全体の乱数の列がずれないよう、作るのは quietly の中（effects/core_rng.js）
  const parts = quietly(() => createParticles(scene));

  /** 粒を飛ばす（協力プレイの中継で opts が null になっても既定値で飛ばす） */
  function burst(x, y, z, color, n = 12, opts = {}) {
    parts.burst(x, y, z, color, n, opts ?? undefined);
  }

  // ---- ダメージ数字（effects/core_text.js。DOM プール） ----
  const dmg = quietly(() => createDmgText(camera));
  const text = dmg.text;

  // ---- 予兆表示（地面の赤い図形。effects/core_tele.js） ----
  const kit = quietly(() => createTeleKit());
  const teleRng = seeded(0x7e1e);
  const warmTele = quietly(() => kit.warmMeshes());
  scene.add(...warmTele);
  let warmLeft = 1;
  const teles = [];
  // 画質の切り替え：予兆の「光」の材質を軽い版／きれいな版に替え、次のフレームでシェーダを用意しておく
  // （粒は飛ばすたびに isHigh() を見るので何もしなくてよい）
  onQualityChange((level) => {
    const lite = level !== 'high';
    for (const t of teles) kit.setLite(t.glow.material, lite);
    kit.setLite(warmTele[1].material, lite);
    warmTele[0].visible = warmTele[1].visible = true;
    warmLeft = 1;
  });
  /**
   * 予兆を出す。kind: circle(r) / sector(r, arc) / rect(len, width)。angle は向き（ヨー）
   * 戻り値の handle.follow(x,z,angle) で追従、handle.end() で消す。dur 経過で自動で消える
   */
  function telegraph(kind, { x, z, r = 1, arc = 0, len = 1, width = 1, angle = 0, dur = 1 }) {
    let t = teles.find((o) => !o.active && o.kind === kind && o.arc === arc);
    if (!t) {
      // 同じ板を「染め」と「光」の2回描く（材質は予兆ごと、uniform は2つで共有）。
      // 全体の乱数の使い方は前と同じ（形は初めての種類のときだけ、メッシュは2つ）。前より多い材質は quietly の中で作る
      const u = kit.slotUniforms(kind);
      const mats = quietly(() => kit.materials(u));
      const geo = kit.geometry(kind, arc);
      const tint = new THREE.Mesh(geo, mats.tint);
      const glow = new THREE.Mesh(geo, mats.glow);
      tint.renderOrder = TELE_ORDER.tint;
      glow.renderOrder = TELE_ORDER.glow;
      tint.frustumCulled = glow.frustumCulled = false; // 余白はシェーダで足すので、形の箱より少し大きい
      scene.add(tint, glow);
      t = { kind, arc, tint, glow, u, active: false };
      teles.push(t);
    }
    t.active = true;
    t.t = 0;
    t.dur = dur;
    t.sx = kind === 'rect' ? width : r;
    t.sz = kind === 'rect' ? len : r;
    t.tint.visible = t.glow.visible = true;
    t.tint.scale.set(t.sx, 1, t.sz);
    t.glow.scale.set(t.sx, 1, t.sz);
    const u = t.u;
    u.uScale.value.set(t.sx, t.sz);
    u.uHalfArc.value = kind === 'sector' ? arc / 2 : Math.PI;
    u.uK.value = 0;
    u.uFlash.value = 0;
    u.uAppear.value = 0;
    u.uSeed.value = teleRng();
    const handle = {
      follow(nx, nz, na = angle) {
        t.x = nx;
        t.z = nz;
        t.angle = na;
        t.tint.position.set(nx, TELE_Y, nz);
        t.glow.position.set(nx, TELE_Y, nz);
        t.tint.rotation.y = t.glow.rotation.y = na;
      },
      end() {
        t.active = false;
        t.tint.visible = t.glow.visible = false;
      },
    };
    t.handle = handle;
    handle.follow(x, z, angle);
    return handle;
  }

  /** 半径 r の円にかかっている予兆のうち、いちばん遅く終わるものの残り秒（なければ 0）。攻撃を消す技（src/erase.js）で使う */
  function teleLeftNear(x, z, r) {
    let left = 0;
    for (const t of teles) {
      if (t.active && hitsTele(t, x, z, r)) left = Math.max(left, t.dur - t.t);
    }
    return left;
  }

  /** (x,z) の半径 r の円にかかっている予兆の数（吸収術士が「吸った攻撃」として数える） */
  function teleCountNear(x, z, r) {
    let n = 0;
    for (const t of teles) if (t.active && hitsTele(t, x, z, r)) n++;
    return n;
  }

  /** (x,z) がいま出ている予兆の範囲内か（一人称で足元の予兆が見えないときの警告用） */
  function danger(x, z, pad = 0.4) {
    for (const t of teles) {
      if (t.active && hitsTele(t, x, z, pad)) return true;
    }
    return false;
  }

  /** 予兆 t の範囲に、(x,z) の半径 pad の円がかかるか */
  function hitsTele(t, x, z, pad) {
    const dx = x - t.x;
    const dz = z - t.z;
    if (t.kind === 'circle') {
      if (dx * dx + dz * dz < (t.sx + pad) ** 2) return true;
    } else if (t.kind === 'sector') {
      const d = Math.hypot(dx, dz);
      if (d > t.sx + pad) return false;
      let da = Math.atan2(dx, dz) - t.angle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (d < pad + 0.6 || Math.abs(da) < t.arc / 2 + pad / Math.max(1, d)) return true;
    } else {
      const s = Math.sin(t.angle);
      const c = Math.cos(t.angle);
      const along = dx * s + dz * c;
      const side = dx * c - dz * s;
      if (along > -pad && along < t.sz + pad && Math.abs(side) < t.sx / 2 + pad) return true;
    }
    return false;
  }

  /** 予兆の濃さ（一人称では濃くする）。null で元に戻す。全部の予兆の材質が同じ uniform を見ている */
  function setTeleOpacity(o) {
    kit.shared.uOuter.value = o ? o.outer : TELE_BASE.outer;
    kit.shared.uInner.value = o ? o.inner : TELE_BASE.inner;
  }

  // 全体の乱数を前の実装と同じ回数だけ進めておく（エリアの松明の揺らぎの位相などが前と同じになるように）
  skipRandom(OLD_INIT_RANDOM);

  // ---- 画面揺れ・ヒットストップ ----
  let shakeAmt = 0;
  let stop = 0;
  const shakeOffset = new THREE.Vector3();

  function update(dt) {
    // 粒
    parts.update(dt);
    // 文字
    dmg.update(dt);
    // 予兆
    kit.shared.uTime.value = (kit.shared.uTime.value + dt) % 600;
    if (warmLeft > 0) warmLeft--;
    else if (warmTele[0].visible) warmTele[0].visible = warmTele[1].visible = false;
    for (const t of teles) {
      if (!t.active) continue;
      t.t += dt;
      const k = Math.min(1, t.t / t.dur);
      const u = t.u;
      u.uK.value = k;
      u.uAppear.value = Math.min(1, t.t / 0.12);
      // 満ちる直前に明るくなり、満ちた瞬間に光って（自動で消えるまでの 0.15 秒で）引く
      u.uFlash.value = t.t < t.dur ? 0.35 * Math.max(0, (k - 0.82) / 0.18) ** 2 : Math.max(0, 1 - (t.t - t.dur) / 0.15);
      if (t.t > t.dur + 0.15) t.handle.end();
    }
    // 揺れ
    shakeAmt = Math.max(0, shakeAmt - dt * 2.2);
    const a = shakeAmt * shakeAmt * 0.8;
    shakeOffset.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
  }

  /** 全部消す（エリア遷移時） */
  function clear() {
    parts.clear();
    dmg.clear();
    teles.forEach((t) => t.active && t.handle.end());
    shakeAmt = 0;
    // 次のフレームで予兆のシェーダを用意しておく（描画は0回）
    warmTele[0].visible = warmTele[1].visible = true;
    warmLeft = 1;
  }

  return {
    burst,
    text,
    telegraph,
    danger,
    teleLeftNear,
    teleCountNear,
    setTeleOpacity,
    update,
    clear,
    shakeOffset,
    shake(v) { shakeAmt = Math.min(1.2, Math.max(shakeAmt, v)); },
    hitstop(sec) { stop = Math.max(stop, sec); },
    /** ヒットストップ中なら残りを減らして true */
    consumeStop(dt) {
      if (stop <= 0) return false;
      stop -= dt;
      return true;
    },
  };
}
