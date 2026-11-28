// 鎖鎌使いの技の見た目（skillfx_g.js から分けたもの。名前と引数は前と同じ）
//   grappleFx 鎖の飛びつき（鎖を飛ばし、斜め上へ跳んで右上→左下へ振る） / chainBind 鎖縛り（鎖を飛ばして体に巻きつける）
//   stormStart・stormTick 鎖嵐（×字の超高速斬り）
// 鎖は輪をつないだ形を InstancedMesh で並べる（描画1回）。金属の材質（high は空の映り込みで光る）。
// 鎖の先・巻きつく瞬間の火花・鎖のきらめきは GPU の粒（effects/area_fx.js）。縛っている間は足元に鎖の封印の輪
// 毎フレームの new をしない：点の列とベクトルは作るときに1回だけ用意して使い回す
import * as THREE from 'three';
import { geo, glow, ease } from '../fxkit.js';
import { starTexture } from '../fxtex.js';
import { isHigh } from '../quality.js';
import { sparks, glowFlash, groundRing, RING_STYLE, pal } from './area_fx.js';
import { quietly } from './core_rng.js';

const sprite = (map, color, opacity = 1) => new THREE.SpriteMaterial({
  map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
});

/** 鎖の封印の輪（魔の模様の帯がゆっくり回る、鋼の色） */
const BIND_RING = { ...RING_STYLE, rune: 'arcane', runeA: 0.6, spin: -0.9, base: 0x90a4ae, tint: 0.3, hot: 0xe3f2fd, wall: 0.45, wallA: 0.45, rim: 1.1, edge: 0.35 };

// ---------------- 鎖（輪をつないだ形。InstancedMesh で並べる） ----------------
const LINK = 0.17; // 輪の間隔
function linkGeo() {
  return geo('chainLink', () => new THREE.TorusGeometry(0.085, 0.024, 4, 10).scale(1, 1.45, 1));
}
function chainMat() {
  return new THREE.MeshStandardMaterial({ color: 0xb8c4cc, emissive: 0x1e2a32, metalness: 0.85, roughness: 0.32, flatShading: true });
}
const tmp = quietly(() => new THREE.Object3D()); // 読み込むときに全体の乱数（UUID）を使わない
const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** im の start 番目から、点の列（pts の先頭 count 個）に沿って輪を並べる。並べた数を返す */
function layChain(im, pts, start = 0, count = pts.length) {
  let i = start;
  let need = 0; // 今の区間の始めから、次の輪までの距離
  for (let s = 0; s < count - 1 && i < im.count; s++) {
    vA.copy(pts[s]);
    vB.subVectors(pts[s + 1], pts[s]);
    const len = vB.length();
    if (len < 1e-4) continue;
    vB.divideScalar(len);
    let d = need;
    for (; d < len && i < im.count; d += LINK) {
      tmp.position.copy(vA).addScaledVector(vB, d);
      tmp.quaternion.setFromUnitVectors(UP, vB);
      tmp.rotateY(i % 2 ? Math.PI / 2 : 0); // 輪を交互に90°ひねる
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      im.setMatrixAt(i++, tmp.matrix);
    }
    need = d - len;
  }
  return i;
}
function hideRest(im, from) {
  tmp.position.set(0, -50, 0);
  tmp.quaternion.identity();
  tmp.scale.setScalar(0.0001);
  tmp.updateMatrix();
  for (let i = from; i < im.count; i++) im.setMatrixAt(i, tmp.matrix);
  im.instanceMatrix.needsUpdate = true;
}
const vecs = (n) => Array.from({ length: n }, () => new THREE.Vector3());

/** core：{ game, add, mesh, slash, flash } */
export function createChainFx({ game, add, mesh, slash, flash }) {
  const steel = () => pal('chainGlint', 0xffffff, 0xdfe8ee, 0x546e7a);

  // ---------------- 鎖鎌使い ----------------
  /** 鎖を手 → 相手へ伸ばして、縮めて消す（飛びつき・縛りの鎖を投げる）。from(out)・to(out) は位置を out に入れる */
  function throwChain(from, getTo, outT, hold, back, color = 0xb0bec5) {
    const n = 140;
    const m = chainMat();
    const im = new THREE.InstancedMesh(linkGeo(), m, n);
    im.frustumCulled = false;
    const g = new THREE.Group();
    g.add(im);
    const head = new THREE.Sprite(sprite(starTexture(), color));
    g.add(head);
    const total = outT + hold + back;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const end = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const pts = vecs(13);
    let hitDone = false;
    add(g, total, (k) => {
      const t = k * total;
      from(a);
      getTo(b);
      const u = t < outT ? ease(t / outT) : t < outT + hold ? 1 : 1 - (t - outT - hold) / back;
      end.lerpVectors(a, b, Math.max(0, u));
      // 少したるませる
      mid.lerpVectors(a, end, 0.5);
      mid.y -= 0.25 * Math.min(1, a.distanceTo(end) / 8) * (t < outT ? 0.3 : 1);
      for (let i = 0; i <= 12; i++) {
        const s = i / 12;
        pts[i].set(
          (1 - s) * (1 - s) * a.x + 2 * (1 - s) * s * mid.x + s * s * end.x,
          (1 - s) * (1 - s) * a.y + 2 * (1 - s) * s * mid.y + s * s * end.y,
          (1 - s) * (1 - s) * a.z + 2 * (1 - s) * s * mid.z + s * s * end.z,
        );
      }
      hideRest(im, layChain(im, pts));
      head.position.copy(end);
      head.scale.setScalar(0.9);
      head.material.opacity = t < outT ? 1 : 0.4;
      // 先が届いた瞬間：金属の火花
      if (!hitDone && t >= outT) {
        hitDone = true;
        sparks(game, end.x, end.y, end.z, 0xffe082, 10, { speed: 7, up: 0.3, grav: 9, life: 0.3, size: 0.045, palette: steel() });
      }
    }, [m, head.material, im]);
  }
  const handOf = (p, out) => out.set(p.pos.x + Math.sin(p.yaw + 0.5) * 0.5, 1.4 + (p.model?.root?.position.y || 0), p.pos.z + Math.cos(p.yaw + 0.5) * 0.5);

  /** 鎖の飛びつき：ボスへ鎖を飛ばし、斜め上へ跳び上がりながら、右上から左下へ鎖鎌を振る */
  function grappleFx(p, d, sk) {
    const target = { x: d.bx, z: d.bz };
    const boss = game.bosses?.find((b) => Math.abs(b.pos.x - d.bx) < 0.5 && Math.abs(b.pos.z - d.bz) < 0.5);
    const to = (out) => out.set(boss ? boss.pos.x : target.x, boss ? Math.min(2.5, (boss.hpY ?? 2.5) * 0.55) : 1.5, boss ? boss.pos.z : target.z);
    throwChain((out) => handOf(p, out), to, 0.1, (sk.time || 0.3) * 0.7, 0.12);
    p.vmAnim = { kind: 'chainswing', t: 0, dur: (sk.time || 0.3) + 0.3 };
    // 斜め上へ跳ぶ（見た目の高さ。一人称の視点も上がる）
    const T = (sk.time || 0.3) + 0.12;
    add(new THREE.Group(), T, (k) => {
      if (p.model?.root) p.model.root.position.y = k >= 1 ? 0 : Math.sin(k * Math.PI) * 2.2;
    }, []);
    // 飛びついた瞬間：右上→左下の斜めの斬撃
    setTimeout(() => {
      const yaw = Math.atan2(target.x - p.pos.x, target.z - p.pos.z) || p.yaw;
      slash(p.pos.x, p.pos.z, yaw, 4, 2.4, 0xffffff, { y: 1.6, roll: -0.85, dur: 0.28, sweep: 1.6 });
      slash(p.pos.x, p.pos.z, yaw, 4.6, 2.2, sk.color || 0x90a4ae, { y: 1.55, roll: -0.85, dur: 0.36, sweep: 1.5 });
      game.fx?.shake?.(0.35);
    }, (sk.time || 0.3) * 1000 * 0.8);
  }

  /** 鎖縛り：鎖を投げ、ボスの体にぐるぐる巻きつける（dur 秒）。足元に鎖の封印の輪、ときどき鎖がきらめく */
  function chainBind(p, b, dur) {
    const fly = 0.25;
    throwChain((out) => handOf(p, out), (out) => out.set(b.pos.x, Math.min(2.5, (b.hpY ?? 2.5) * 0.55), b.pos.z), fly, 0.15, 0.15);
    const n = 260;
    const m = chainMat();
    const im = new THREE.InstancedMesh(linkGeo(), m, n);
    im.frustumCulled = false;
    const g = new THREE.Group();
    g.add(im);
    const R0 = (b.radius ?? 1.2) * 0.9 + 0.15;
    const seal = groundRing(0xb0bec5, R0 + 1.2, BIND_RING);
    g.add(seal.group);
    const total = dur + fly;
    const spiral = [vecs(73), vecs(73)];
    let glintAcc = 0;
    let wrapped = false; // 巻き終わったら鎖の形は変えない（ゆっくり回すのは鎖全体の向きだけ。毎フレーム GPU へ送り直さない）
    hideRest(im, 0);
    add(g, total, (k, dt) => {
      const t = k * total;
      g.position.set(b.pos.x, 0, b.pos.z);
      const fade = k > 0.92 ? 1 - (k - 0.92) / 0.08 : 1;
      if (t < fly || !b.alive) {
        im.visible = false;
        seal.set(0.3, 0, 0, 0);
        return;
      }
      const u = Math.min(1, (t - fly) / 0.35); // 巻きつく
      const H = b.hpY ?? 2.5;
      const R = R0;
      im.rotation.y = t * 0.2;
      if (!wrapped) {
        const r = R * (1 + 1.4 * (1 - ease(u))); // 外から締まる
        // 2本の鎖を、逆向きのらせんで巻く
        let i = 0;
        for (let c = 0; c < 2; c++) {
          const dir = c ? -1 : 1;
          const pts = spiral[c];
          let cnt = 0;
          for (let s = 0; s <= 72; s++) {
            const f = s / 72;
            if (f > u + 0.02) break;
            const a = dir * f * 3 * Math.PI * 2 + (dir < 0 ? Math.PI : 0);
            pts[cnt++].set(Math.sin(a) * r, H * (0.15 + 0.7 * f), Math.cos(a) * r);
          }
          if (cnt > 1) i = layChain(im, pts, i, cnt);
        }
        hideRest(im, i);
        wrapped = u >= 1;
      }
      im.visible = fade > 0.05;
      // 足元の封印の輪：締まった瞬間に光り、縛っている間は控えめに
      const e = ease(Math.min(1, (t - fly) / 0.3));
      seal.set((R + 1.2) * (0.6 + 0.4 * e), fade * (0.5 + 0.5 * (1 - u)), (1 - e) * 0.9, 0.5 * fade); // 予兆を隠さないよう控えめに
      // 鎖のきらめき（時間あたりの数）
      glintAcc += dt * (isHigh() ? 6 : 2) * fade;
      while (glintAcc >= 1) {
        glintAcc -= 1;
        const a = Math.random() * Math.PI * 2;
        glowFlash(game, b.pos.x + Math.sin(a) * R, H * (0.2 + 0.65 * Math.random()), b.pos.z + Math.cos(a) * R, 0xffffff, 0.35, 0.22, { palette: steel(), pull: 0.5 });
      }
    }, [m, im, ...seal.mats]);
    setTimeout(() => {
      flash(b.pos.x, (b.hpY ?? 2.5) * 0.5, b.pos.z, 0xeceff1, 5, 0.35);
      sparks(game, b.pos.x, (b.hpY ?? 2.5) * 0.5, b.pos.z, 0xffe082, 26, { speed: 9, up: 0.3, grav: 9, life: 0.4, size: 0.055, spread: (b.radius ?? 1) * 0.8 });
      game.fx?.shake?.(0.3);
    }, fly * 1000);
  }

  /** 鎖嵐：まわりを鎖が高速で回り、×字に斬りまくる */
  function stormStart(p, sk) {
    const ticks = sk.ticks || 8;
    const every = sk.every || 0.12;
    const D = ticks * every + 0.3;
    p.vmAnim = { kind: 'xstorm', t: 0, dur: D, every };
    // 体のまわりを回る鎖の輪（2本）
    const n = 200;
    const m = chainMat();
    const im = new THREE.InstancedMesh(linkGeo(), m, n);
    im.frustumCulled = false;
    const g = new THREE.Group();
    g.add(im);
    const mW = glow(0xeceff1, 0.5);
    const blur = mesh(geo('stormBlur', () => new THREE.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2)), mW);
    g.add(blur);
    // 鎖の円弧の形は最初に1回だけ並べ、回すのは鎖全体の向き（毎フレーム GPU へ送り直さない）
    const R = sk.radius || 5;
    const pts = vecs(41);
    let i = 0;
    for (const [ph, tilt, h] of [[0, 0.35, 1.3], [Math.PI, -0.3, 1.0]]) {
      for (let s = 0; s <= 40; s++) {
        const a = ph + (s / 40) * 2.2; // 鎖が円弧になって高速で回る
        const rr = R * (0.35 + 0.65 * (s / 40));
        pts[s].set(Math.sin(a) * rr, h + Math.sin(a) * tilt * (s / 40), Math.cos(a) * rr);
      }
      i = layChain(im, pts, i);
    }
    hideRest(im, i);
    add(g, D, (k) => {
      const t = k * D;
      g.position.set(p.pos.x, 0, p.pos.z);
      im.rotation.y = t * 22;
      blur.scale.set(R, 1, R);
      blur.position.y = 1.2;
      blur.rotation.y = t * 22;
      mW.opacity = 0.18 * (k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15);
    }, [m, mW, im]);
  }
  function stormTick(p, sk, n) {
    // ×字：右上→左下、左上→右下を交互に（2枚ずつ、少しずらして）
    const roll = n % 2 ? -0.85 : 0.85;
    for (let j = 0; j < 2; j++) {
      const yaw = p.yaw + (Math.random() - 0.5) * 1.4 + j * Math.PI;
      slash(p.pos.x, p.pos.z, yaw, (sk.radius || 5) - j * 0.6, 2.6, j ? 0xffffff : sk.color, { y: 1.3 + (Math.random() - 0.5) * 0.4, roll, dur: 0.2, sweep: n % 2 ? 1.8 : -1.8 });
    }
    const a = Math.random() * Math.PI * 2;
    const r = 1.5 + Math.random() * ((sk.radius || 5) - 1.5);
    flash(p.pos.x + Math.sin(a) * r, 1.2, p.pos.z + Math.cos(a) * r, 0xffffff, 2.2, 0.18);
    sparks(game, p.pos.x + Math.sin(a) * r, 1.2, p.pos.z + Math.cos(a) * r, 0xffe082, 10, { speed: 8, up: 0.4, grav: 7, life: 0.3, size: 0.05, palette: steel() });
    game.fx?.shake?.(0.15);
  }

  return { grappleFx, chainBind, stormStart, stormTick };
}
