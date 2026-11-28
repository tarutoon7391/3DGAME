// 技エフェクト（その4）：雷術士・結界師・盗賊の技。skillfx.js から呼ぶ
//   bolt 空から落ちる稲妻 / groundZap 足元から小さな雷 / zapHit 連鎖雷が当たってスパーク → 近くの敵へ雷が走る
//   crackle 魔法陣にイナヅマが走る（落雷・雷嵐） / teamBuffD 守りの結界・大結界（盾マークの輪＋画面の枠）
//   wardStart・wardShatter 結界の衝撃（バリアを張って破裂させる） / stealArrows 盗み成功の上矢印
//   selfBuffFx 煙玉（地面へ叩きつけて煙）/ teamGaugeFx 大盤振る舞い（コインの輪とばらまき）/ updateD 画面の枠・バリアの光の膜
// バリアは光の盾のシェーダ（effects/area_shield.js：フレネル・六角の網・張った瞬間の波）、閃光・火花・煙は GPU の粒（effects/area_fx.js）
// 稲妻の中身は effects/area_bolt.js（名前と引数は前と同じ）
import * as THREE from 'three';
import { geo, hotOf, ease } from './fxkit.js';
import { shieldIconTexture, coinIconTexture, smokeTexture } from './fxtex.js';
import { isHigh } from './quality.js';
import { glowFlash, sparks, smoke, pal, energyDome, groundRing, RING_STYLE, WARD_RING } from './effects/area_fx.js';
import { createBoltFx } from './effects/area_bolt.js';
import { createBarrierFx } from './effects/area_barrier.js';

const sprite = (map, color, opacity = 1, additive = true) => new THREE.SpriteMaterial({
  map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
});
const V3 = THREE.Vector3;

export function createSkillFxD({ game, root, add, mesh }) {
  const fx = () => game.skillFx;

  /** まぶしい光の玉（当たった所のスパーク）。GPU の光の粒で出す（スプライトを毎回作らない） */
  function flash(x, y, z, color, size, dur) {
    glowFlash(game, x, y, z, color, size * 0.55, dur, { grow: 1.5 });
  }
  // 稲妻（落雷・足元の雷・連鎖雷・魔法陣のイナヅマ）は effects/area_bolt.js
  const B = createBoltFx({ game, add });
  // バリアが残っている間、その人を包む光の膜（effects/area_barrier.js）
  const barrierFx = createBarrierFx({ game, root, add });

  // ---------------- 画面の枠（バリア・煙玉） ----------------
  let frameT = 0;
  const frames = {};
  function frameEl(key, css) {
    if (frames[key]) return frames[key];
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .25s;box-sizing:border-box;' + css;
    document.body.appendChild(el);
    frames[key] = el;
    return el;
  }
  function smokeFrame() {
    if (frames.smoke) return frames.smoke;
    const el = frameEl('smoke', 'overflow:hidden;box-shadow:inset 0 0 70px 18px rgba(120,120,120,.5)');
    // 縁に沿って灰色のもやを並べ、ゆっくり漂わせる
    el.puffs = [];
    for (let i = 0; i < 22; i++) {
      const d = document.createElement('div');
      const side = i % 4;
      const u = (Math.floor(i / 4) + 0.5) / 6;
      const s = 110 + Math.random() * 90;
      d.style.cssText = `position:absolute;width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,rgba(170,170,170,.6),rgba(140,140,140,0) 70%);filter:blur(6px)`;
      el.appendChild(d);
      el.puffs.push({ d, side, u, s, ph: Math.random() * 6 });
    }
    return el;
  }
  function updateFrames(dt) {
    if (typeof document === 'undefined') return;
    frameT += dt;
    const me = game.me?.();
    const alive = !!me?.alive;
    const blink = (b) => (b.t < 1.5 ? (Math.sin(frameT * 18) > 0 ? 1 : 0.3) : 1); // もうすぐ切れる
    // バリア：守りの結界は薄い水色、大結界は青に近い水色
    const bar = alive ? me.buffs?.barrier : null;
    if (bar || frames.ward || frames.great) {
      const big = !!bar?.big;
      const w = frameEl('ward', 'box-shadow:inset 0 0 70px 14px rgba(128,216,255,.5);border:4px solid rgba(160,230,255,.7)');
      const gr = frameEl('great', 'box-shadow:inset 0 0 90px 22px rgba(41,150,255,.6);border:5px solid rgba(64,170,255,.85)');
      const o = bar && bar.t > 0 ? (0.75 + 0.25 * Math.sin(frameT * 3)) * blink(bar) : 0;
      w.style.opacity = (big ? 0 : o).toFixed(2);
      gr.style.opacity = (big ? o : 0).toFixed(2);
    }
    // 神の盾：金色の縁
    const dv = alive ? me.buffs?.divine : null;
    if (dv || frames.divine) {
      const el = frameEl('divine', 'box-shadow:inset 0 0 80px 18px rgba(255,213,79,.55);border:5px solid rgba(255,236,130,.85)');
      el.style.opacity = (dv && dv.t > 0 ? (0.8 + 0.2 * Math.sin(frameT * 4)) * blink(dv) : 0).toFixed(2);
    }
    // 煙玉：縁に灰色のもやが漂う
    const sm = alive ? me.buffs?.smoke : null;
    if (sm || frames.smoke) {
      const el = smokeFrame();
      const o = sm && sm.t > 0 ? blink(sm) : 0;
      el.style.opacity = o.toFixed(2);
      if (o > 0) {
        const W = innerWidth;
        const H = innerHeight;
        for (const p of el.puffs) {
          const drift = Math.sin(frameT * 0.8 + p.ph) * 40;
          const out = -p.s * 0.6 + Math.sin(frameT * 1.3 + p.ph) * 10;
          let x;
          let y;
          if (p.side === 0) { x = p.u * W + drift - p.s / 2; y = out; }
          else if (p.side === 1) { x = p.u * W + drift - p.s / 2; y = H - p.s - out; }
          else if (p.side === 2) { x = out; y = p.u * H + drift - p.s / 2; }
          else { x = W - p.s - out; y = p.u * H + drift - p.s / 2; }
          p.d.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
        }
      }
    }
  }

  /** 盾（コイン）のマークを並べた輪が、足元から広がる。輪は地面の光る板（縁が明るく、低い光の壁つき） */
  function iconRing(p, r, color, tex, n, dur, rise = 0) {
    const g = new THREE.Group();
    g.position.set(p.pos.x, 0, p.pos.z);
    const ring = groundRing(color, r, RING_STYLE);
    g.add(ring.group);
    // マーク：暗い影（明るい地面の上でも形が読める）の上に光るマーク。材質は輪ごとに3つを共有（マークごとに作らない）
    const mA = sprite(tex, color);
    const mB = sprite(tex, hotOf(color, 0.3));
    const mBack = sprite(tex, new THREE.Color(color).multiplyScalar(0.1).getHex(), 0.5, false);
    const icons = [];
    for (let i = 0; i < n; i++) {
      const back = new THREE.Sprite(mBack);
      const sp = new THREE.Sprite(i % 2 ? mA : mB);
      g.add(back, sp);
      icons.push({ sp, back, a: (i / n) * Math.PI * 2 });
    }
    add(g, dur, (k, dt) => {
      const e = ease(Math.min(1, k / 0.6));
      const rr = 0.6 + (r - 0.6) * e;
      const fade = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      ring.set(rr, fade, (1 - e) * 0.7, 0.55 * (1 - k * 0.5));
      const s = 0.9 + 0.3 * (1 - e) + r * 0.03;
      for (const o of icons) {
        o.a += dt * 0.6;
        o.sp.position.set(Math.sin(o.a) * rr, 0.9 + rise * k + Math.sin(k * 10 + o.a) * 0.1, Math.cos(o.a) * rr);
        o.back.position.copy(o.sp.position);
        o.sp.scale.setScalar(s);
        o.back.scale.setScalar(s * 1.12);
      }
      mA.opacity = mB.opacity = fade;
      mBack.opacity = 0.5 * fade;
    }, [...ring.mats, mA, mB, mBack]);
    for (const o of icons) o.sp.renderOrder = 3.2; // 影より後に描く
  }

  /** 自分の周りの半球のバリア：光の盾（縁ほど明るい・六角の網・張った瞬間に下から上へ波）と足元の守りの輪。grow 秒でふくらむ */
  function dome(p, r, color, dur, grow, follow = true) {
    const g = new THREE.Group();
    g.position.set(p.pos.x, 0, p.pos.z);
    const D = energyDome(color, r, { hot: hotOf(color, 0.55) });
    const ring = groundRing(color, r, WARD_RING);
    g.add(D.mesh, ring.group);
    add(g, dur, (k) => {
      if (follow) g.position.set(p.pos.x, 0, p.pos.z);
      const t = k * dur;
      const e = ease(Math.min(1, t / grow));
      const s = r * (0.3 + 0.7 * e);
      const fade = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
      D.set(s, fade * (0.9 + 0.1 * Math.sin(t * 14)), Math.min(1.25, t / Math.max(0.2, grow * 1.2)), 0.92);
      ring.set(s, fade, (1 - e) * 0.6, 0.45);
    }, [D.mat, ...ring.mats]);
    // 張った瞬間：足元から光の粒が散る
    sparks(game, p.pos.x, 0.4, p.pos.z, color, 14, { speed: 5, up: 0.8, grav: 2, life: 0.5, size: 0.05 });
  }

  /** バリアが砕ける：ガラスのような破片が外へ飛び、閃光・火花・衝撃の輪 */
  const shardMats = new Map();
  function shatter(x, z, r, color, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const n = Math.round((isHigh() ? 28 : 16) * scale);
    // 破片の材質：つやのあるガラス（光を受けて面ごとにきらめく）＋自分で光る色。色ごとに1つ作って使い回す
    let m = shardMats.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: hotOf(color, 0.5), emissive: color, emissiveIntensity: 1.1, roughness: 0.08, metalness: 0.3, flatShading: true, transparent: true, depthWrite: false });
      shardMats.set(color, m);
    }
    const im = new THREE.InstancedMesh(geo('wshard', () => new THREE.TetrahedronGeometry(0.28, 0)), m, n);
    im.frustumCulled = false;
    const shards = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = Math.random() * 1.2;
      const dir = new V3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
      const p0 = dir.clone().multiplyScalar(r * 0.9);
      p0.y += 0.3;
      shards.push({ p: p0, v: dir.multiplyScalar(9 + Math.random() * 7), rx: Math.random() * 6, ry: Math.random() * 6, w: new V3(Math.random() * 9, Math.random() * 9, 0), s: 0.6 + Math.random() * 0.9 });
    }
    g.add(im);
    const tmp = new THREE.Object3D();
    add(g, 0.65, (k, dt) => {
      shards.forEach((o, i) => {
        o.v.y -= 18 * dt;
        o.p.addScaledVector(o.v, dt);
        o.rx += o.w.x * dt;
        o.ry += o.w.y * dt;
        tmp.position.copy(o.p);
        tmp.rotation.set(o.rx, o.ry, 0);
        tmp.scale.setScalar(Math.max(0.001, o.s * (1 - k * 0.85)));
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      m.opacity = 1 - k * k;
    }, [im]);
    flash(x, 1.2, z, 0xffffff, 6 * scale, 0.25);
    flash(x, 1.2, z, color, 9 * scale, 0.4);
    sparks(game, x, 1.0, z, color, Math.round(26 * scale), { speed: 13, up: 0.5, grav: 10, life: 0.45, size: 0.07 });
    game.auras?.pulse?.(x, z, r * 2.2 * scale, color);
    game.fx?.shake?.(0.45 * scale);
  }

  /** 盗み成功：金色の上矢印が画面にちらほら浮かぶ（自分の画面だけ） */
  function stealArrows() {
    if (typeof document === 'undefined') return;
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden';
    const items = [];
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      const s = 34 + Math.random() * 30;
      d.innerHTML = `<svg width="${s}" height="${s * 1.3}" viewBox="0 0 40 52"><path d="M20 2 L38 24 L27 24 L27 50 L13 50 L13 24 L2 24 Z" fill="#ffd54f" stroke="#fff8e1" stroke-width="3" stroke-linejoin="round"/></svg>`;
      d.style.cssText = `position:absolute;left:${(10 + Math.random() * 80).toFixed(1)}%;top:${(45 + Math.random() * 35).toFixed(1)}%;filter:drop-shadow(0 0 8px rgba(255,213,79,.9));opacity:0`;
      box.appendChild(d);
      items.push({ d, delay: Math.random() * 0.35 });
    }
    document.body.appendChild(box);
    add(new THREE.Group(), 1.2, (k) => {
      const t = k * 1.2;
      for (const o of items) {
        const u = Math.max(0, Math.min(1, (t - o.delay) / 0.8));
        o.d.style.opacity = (u <= 0 ? 0 : u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8).toFixed(2);
        o.d.style.transform = `translateY(${(-u * 140).toFixed(0)}px)`;
      }
      if (k >= 1) box.remove();
    }, []);
  }

  /** 煙玉：足元で灰色の煙がもくもく広がる（high は GPU の煙：下を隠す本物の煙のかたまり。low は前のスプライト） */
  function smokePuff(p) {
    if (isHigh()) {
      const gp = pal('smokeball', 0xffffff, 0xd6d6d6, 0x8a8a8a, 0xa8a8a8);
      smoke(game, p.pos.x, 0.5, p.pos.z, 0x9e9e9e, 16, { size: 1.0, grow: 2.6, life: 1.7, alpha: 0.7, rise: 0.35, spread: 1.0, speed: 3.2, palette: gp, lit: 0 });
      smoke(game, p.pos.x, 1.2, p.pos.z, 0x9e9e9e, 8, { size: 1.3, grow: 2.2, life: 2.0, alpha: 0.5, rise: 0.6, spread: 1.6, speed: 1.6, palette: gp, lit: 0 });
      game.fx?.burst(p.pos.x, 0.3, p.pos.z, 0xe0e0e0, 18, { speed: 6, up: 2, life: 0.35, size: 0.14, grav: 3 });
      return;
    }
    const g = new THREE.Group();
    g.position.set(p.pos.x, 0, p.pos.z);
    const puffs = [];
    const mats = [];
    for (let i = 0; i < 18; i++) {
      const m = sprite(smokeTexture(), i % 3 ? 0x9e9e9e : 0xbdbdbd, 0.9, false);
      const sp = new THREE.Sprite(m);
      const a = Math.random() * Math.PI * 2;
      g.add(sp);
      mats.push(m);
      puffs.push({ sp, m, a, r: 0.5 + Math.random() * 2.5, h: Math.random() * 1.6, s: 1.6 + Math.random() * 1.5 });
    }
    add(g, 1.6, (k) => {
      const e = ease(Math.min(1, k * 2.2));
      for (const o of puffs) {
        o.sp.position.set(Math.sin(o.a) * o.r * e, 0.5 + o.h * e + k * 0.8, Math.cos(o.a) * o.r * e);
        o.sp.scale.setScalar(o.s * (0.5 + e));
        o.m.opacity = 0.85 * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
        o.m.rotation = o.a + k;
      }
    }, mats);
    game.fx?.burst(p.pos.x, 0.3, p.pos.z, 0xe0e0e0, 18, { speed: 6, up: 2, life: 0.35, size: 0.14, grav: 3 });
  }

  /** 大盤振る舞い：両手を振り上げるたびにコインがばらまかれる */
  function coins(p, dur) {
    const n = 30;
    // 金貨：金属の光沢（high は空の映り込みできらめく）＋少し自分で光る
    const mC = new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0x7a5200, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.28, flatShading: true });
    const coinGeo = geo('coin', () => new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12).rotateX(Math.PI / 2));
    const im = new THREE.InstancedMesh(coinGeo, mC, n);
    im.frustumCulled = false;
    const seeds = Array.from({ length: n }, (_, i) => ({
      t0: 0.15 + Math.floor(i / (n / 3)) * 0.35 + Math.random() * 0.1, // 3回に分けて投げる
      a: Math.random() * Math.PI * 2, v: 3 + Math.random() * 4, up: 7 + Math.random() * 4, sp: 8 + Math.random() * 10,
    }));
    const tmp = new THREE.Object3D();
    const g = new THREE.Group();
    g.add(im);
    g.position.set(p.pos.x, 0, p.pos.z);
    add(g, dur, (k) => {
      const t = k * dur;
      seeds.forEach((s, i) => {
        const u = t - s.t0;
        if (u < 0) {
          tmp.scale.setScalar(0.001);
        } else {
          const y = 2.2 + s.up * u - 9 * u * u;
          tmp.position.set(Math.sin(s.a) * s.v * u, Math.max(0.05, y), Math.cos(s.a) * s.v * u);
          tmp.rotation.set(s.sp * u, s.a, 0);
          tmp.scale.setScalar(y < 0.05 ? Math.max(0.001, 1 - (u - 1) * 2) : 1);
        }
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    }, [mC, im]);
    for (let i = 0; i < 3; i++) {
      setTimeout(() => game.fx?.burst(p.pos.x, 2.3, p.pos.z, 0xffd54f, 14, { speed: 4, up: 5, life: 0.6, size: 0.12, grav: 6 }), (0.15 + i * 0.35) * 1000);
    }
  }

  return {
    iconRing, // 技マークの並んだ輪（神の盾などからも使う）
    bolt: B.bolt,
    groundZap: B.groundZap,
    zapHit: B.zapHit,
    crackle: B.crackle,
    /** 時間差の一撃が落ちたとき（落雷は空から本物の稲妻） */
    strikeHit(z) {
      if (z.skill === 'thunder') B.bolt(z.x, z.z, z.color, 1.1);
    },
    /** 守りの結界・大結界：盾マークの輪が広がる（大結界は大きく、自分の周りに大きなバリア） */
    teamBuffD(p, sk) {
      if (sk.id === 'ward') {
        iconRing(p, sk.radius || 8, 0x80d8ff, shieldIconTexture(), 8, 1.0);
        dome(p, 1.6, 0x80d8ff, 0.8, 0.25);
      } else if (sk.id === 'greatward') {
        iconRing(p, 16, 0x40a4ff, shieldIconTexture(), 14, 1.5, 1.2);
        iconRing(p, 9, 0x80d8ff, shieldIconTexture(), 8, 1.2);
        dome(p, 3.2, 0x40a4ff, 1.4, 0.4);
        game.fx?.shake?.(0.3);
      }
    },
    /** 結界の衝撃：杖をそのまま地面へ落とす動き＋自分の周りにバリアがふくらむ */
    wardStart(p, sk) {
      const w = sk.windup || 0.35;
      p.vmAnim = { kind: 'plant', t: 0, dur: w + 0.3, hit: w };
      dome(p, sk.radius * 0.45, sk.color, w + 0.02, w * 0.85);
    },
    /** 結界の衝撃：バリアが砕けて、その破裂で周りを攻撃 */
    wardShatter(p, sk) {
      shatter(p.pos.x, p.pos.z, sk.radius * 0.45, sk.color, 1);
      fx().slam?.(p.pos.x, p.pos.z, sk.radius, sk.color);
    },
    stealArrows,
    /** 自分強化の技ごとの見た目。true を返すと、いつもの光の柱は出さない */
    selfBuffFx(p, sk) {
      if (sk.id !== 'smoke') return false;
      p.vmAnim = { kind: 'throwdown', t: 0, dur: 0.45 };
      setTimeout(() => smokePuff(p), 160);
      return true;
    },
    /** ゲージ配りの技ごとの見た目。true を返すと、いつもの光の柱は出さない */
    teamGaugeFx(p, sk) {
      if (sk.id !== 'bounty') return false;
      p.vmAnim = { kind: 'cheer', t: 0, dur: 1.15 };
      iconRing(p, 7, 0xffd54f, coinIconTexture(), 10, 1.4, 0.6);
      coins(p, 2.0);
      return true;
    },
    updateD(dt) {
      B.update(dt);
      barrierFx.update(dt);
      updateFrames(dt);
    },
  };
}
