// 粒（W4 CORE）：fx.burst(x, y, z, color, n, { speed, up, life, size, grav }) の中身
//
// 色の明るさと鮮やかさで2種類に分ける（呼ぶ側の色は変えない）：
//   明るい・鮮やかな色 → 火花（加算で光る。速いものは尾を引く。白い芯 → 色 → 冷めた色）
//   暗い・くすんだ色   → 土煙と破片（ライトで陰が付く。煙はふわっと広がり、破片は跳ねる）
// それぞれ「四角1枚 × 粒の数」のインスタンス描画1回。粒が無いときは描かない（描画0回・送る値0）。
// 動きは CPU（重力・空気抵抗・床で跳ねる）で、毎フレーム送るのは生きている粒の範囲だけ。
// Math.random は前と同じ数・順番だけ使う（1粒に5回）。それ以外の見た目の揺らぎは自前の種つき乱数
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { seeded } from '../util.js';
import { sparkMaterial, dustMaterial, dustAtlas, SPARK, FLASH } from './core_pmat.js';

const MAX_SPARK = 640;
const MAX_DUST = 320;
/** 火花の板の半径 ＝ size × これ（光のにじみの分だけ前の立方体より大きく取る） */
const SPARK_SIZE = 1.0;

/** 粒の入れ物（板1枚 × max 個） */
function makePool(scene, max, material, renderOrder) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const mk = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aA = mk();
  const aB = mk();
  const aC = mk();
  for (let i = 0; i < max; i++) aA.array[i * 4 + 3] = -1;
  geo.setAttribute('aA', aA);
  geo.setAttribute('aB', aB);
  geo.setAttribute('aC', aC);
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  mesh.visible = false;
  scene.add(mesh);
  const f = () => new Float32Array(max);
  return {
    max, geo, mesh, aA, aB, aC,
    x: f(), y: f(), z: f(), vx: f(), vy: f(), vz: f(),
    life: f(), maxLife: f(), size: f(), grav: f(), drag: f(), rot: f(), spin: f(), floor: f(),
    next: 0, live: 0, used: 0,
    sLo: max, sHi: -1, // この burst で書いた範囲
    rA: { start: 0, count: 0 }, rB: { start: 0, count: 0 }, rC: { start: 0, count: 0 },
  };
}

/** GPU へ送る範囲（粒 lo..hi）を足す。まだ送られていない範囲があればつなげる（毎フレーム new しない） */
function markRange(attr, rng, lo, hi) {
  const s = lo * 4;
  const e = (hi + 1) * 4;
  if (attr.updateRanges.length) {
    const e0 = rng.start + rng.count;
    rng.start = Math.min(rng.start, s);
    rng.count = Math.max(e0, e) - rng.start;
  } else {
    rng.start = s;
    rng.count = e - s;
    attr.updateRanges.push(rng);
  }
  attr.needsUpdate = true;
}

export function createParticles(scene) {
  const rng = seeded(0x5eed0f);
  const sparks = makePool(scene, MAX_SPARK, sparkMaterial(), 6);
  const atlas = dustAtlas(seeded(0xd057));
  const dust = makePool(scene, MAX_DUST, dustMaterial(atlas), 5);
  const pools = [sparks, dust];
  const col = new THREE.Color();
  let warmLeft = 1; // シェーダを先に組み立てるため、描かずに表示しておくフレーム数
  let now = 0; // 粒の時計（はじけた光の出しすぎを防ぐのに使う）
  const lastFlash = { t: -1, x: 0, y: 0, z: 0 };

  /** 1粒を入れる（いちばん古い粒から上書き） */
  function put(P, x, y, z, vx, vy, vz, life, size, grav, drag, kind, rot, spin, floorY) {
    const i = P.next;
    P.next = (i + 1) % P.max;
    if (P.life[i] <= 0) P.live++;
    if (i + 1 > P.used) P.used = i + 1;
    P.x[i] = x; P.y[i] = y; P.z[i] = z;
    P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.life[i] = P.maxLife[i] = life;
    P.size[i] = size; P.grav[i] = grav; P.drag[i] = drag;
    P.rot[i] = rot; P.spin[i] = spin; P.floor[i] = floorY;
    const o = i * 4;
    const A = P.aA.array;
    const B = P.aB.array;
    const C = P.aC.array;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = 0;
    if (P === sparks) { B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; } else { B[o] = rot; B[o + 1] = 0; B[o + 2] = 0; }
    B[o + 3] = size;
    C[o] = col.r; C[o + 1] = col.g; C[o + 2] = col.b; C[o + 3] = kind + Math.min(0.999, rng());
    if (i < P.sLo) P.sLo = i;
    if (i > P.sHi) P.sHi = i;
    if (i + 1 > P.geo.instanceCount) P.geo.instanceCount = i + 1;
  }

  /** burst で書いた範囲を GPU へ送る印を付ける */
  function flush(P) {
    if (P.sHi < 0) return;
    markRange(P.aA, P.rA, P.sLo, P.sHi);
    markRange(P.aB, P.rB, P.sLo, P.sHi);
    markRange(P.aC, P.rC, P.sLo, P.sHi);
    P.sLo = P.max;
    P.sHi = -1;
    P.mesh.visible = true;
  }

  /** 粒を飛ばす（引数と既定値は前と同じ） */
  function burst(x, y, z, color, n = 12, { speed = 4, up = 3, life = 0.6, size = 0.15, grav = 9 } = {}) {
    col.setHex(color);
    // 明るさ（最大の成分）と鮮やかさ（sRGB）で、火花か土煙かを決める
    const r = ((color >> 16) & 255) / 255;
    const g = ((color >> 8) & 255) / 255;
    const b = (color & 255) / 255;
    const mx = Math.max(r, g, b);
    const sat = mx > 0 ? (mx - Math.min(r, g, b)) / mx : 0;
    const glow = (mx >= 0.6 && sat >= 0.25) || mx >= 0.95;
    const P = glow ? sparks : dust;
    const puffChance = grav < 3 ? 0.85 : 0.35;
    for (let k = 0; k < n; k++) {
      // 前と同じ5回の Math.random（向き・速さ・上向き・寿命・大きさ）
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.6);
      const vy = up * (0.4 + Math.random() * 0.8);
      const lf = life * (0.6 + Math.random() * 0.6);
      const sz = size * (0.6 + Math.random() * 0.8);
      const vx = Math.cos(a) * sp;
      const vz = Math.sin(a) * sp;
      const jx = (rng() - 0.5) * sz * 0.6;
      const jy = (rng() - 0.5) * sz * 0.6;
      const jz = (rng() - 0.5) * sz * 0.6;
      if (glow) {
        const s = sz * SPARK_SIZE;
        put(P, x + jx, y + jy, z + jz, vx, vy, vz, lf, s, grav, 1.5, SPARK, 0, 0, Math.max(0.05, s * 0.45));
      } else if (rng() < puffChance) {
        // 煙：ゆっくり広がって少し昇る
        const s = sz * 1.7;
        put(P, x + jx, y + jy, z + jz, vx * 0.45, vy * 0.35, vz * 0.45, lf * 1.35, s, -0.35, 2.6, Math.floor(rng() * 2), rng() * 6.28, (rng() - 0.5) * 1.6, 0.05 + s * 0.5);
      } else {
        // 破片：前と同じ放物線で飛んで跳ねる
        const s = sz * 0.8;
        put(P, x + jx, y + jy, z + jz, vx, vy, vz, lf, s, grav, 0.25, 2 + Math.floor(rng() * 2), rng() * 6.28, (rng() - 0.5) * 12, Math.max(0.05, s * 0.5));
      }
    }
    // はじけた瞬間の丸い光（画質 high・ある程度の数の明るい粒のときだけ）。
    // 毎フレーム同じ所で呼ばれても重ねない（0.06 秒以内・1.2m 以内は1つだけ。fps が高くても明るさが変わらない）
    if (glow && n >= 8 && isHigh()) {
      const dx = x - lastFlash.x, dy = y - lastFlash.y, dz = z - lastFlash.z;
      if (now - lastFlash.t > 0.06 || dx * dx + dy * dy + dz * dz > 1.44) {
        const s = Math.min(0.9, Math.max(0.25, size * 2.2 + speed * 0.02));
        put(P, x, y, z, 0, 0, 0, 0.12 + Math.min(0.1, life * 0.1), s, 0, 0, FLASH, 0, 0, -1);
        lastFlash.t = now; lastFlash.x = x; lastFlash.y = y; lastFlash.z = z;
      }
    }
    flush(P);
  }

  /** 1つの入れ物を dt 進める */
  function step(P, dt, warm) {
    if (!P.live) {
      P.mesh.visible = warm;
      return;
    }
    const A = P.aA.array;
    const B = P.aB.array;
    const isSpark = P === sparks;
    let lo = P.max;
    let hi = -1;
    let top = -1;
    for (let i = 0; i < P.used; i++) {
      if (P.life[i] <= 0) continue;
      if (i < lo) lo = i;
      hi = i;
      const o = i * 4;
      P.life[i] -= dt;
      if (P.life[i] <= 0) {
        A[o + 3] = -1;
        P.live--;
        continue;
      }
      top = i;
      let vx = P.vx[i];
      let vy = P.vy[i] - P.grav[i] * dt;
      let vz = P.vz[i];
      const dr = P.drag[i];
      if (dr > 0) {
        const f = Math.exp(-dr * dt);
        vx *= f; vy *= f; vz *= f;
      }
      const x = P.x[i] + vx * dt;
      let y = P.y[i] + vy * dt;
      const z = P.z[i] + vz * dt;
      const fl = P.floor[i];
      if (fl >= 0 && y < fl) {
        // 床で跳ねる（強く当たったら 3 割で跳ね返り、弱ければ止まって滑る）
        y = fl;
        if (vy < -0.6) {
          vy *= -0.3;
          vx *= 0.7;
          vz *= 0.7;
          P.spin[i] *= 0.5;
        } else {
          vy = 0;
          const f = Math.exp(-7 * dt);
          vx *= f;
          vz *= f;
          P.spin[i] *= f;
        }
      }
      P.x[i] = x; P.y[i] = y; P.z[i] = z;
      P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
      A[o] = x; A[o + 1] = y; A[o + 2] = z;
      A[o + 3] = 1 - P.life[i] / P.maxLife[i];
      if (isSpark) {
        B[o] = vx; B[o + 1] = vy; B[o + 2] = vz;
      } else {
        P.rot[i] += P.spin[i] * dt;
        B[o] = P.rot[i];
      }
    }
    if (hi >= 0) {
      markRange(P.aA, P.rA, lo, hi);
      markRange(P.aB, P.rB, lo, hi);
    }
    P.geo.instanceCount = top + 1;
    if (!P.live) {
      P.used = 0;
      P.next = 0;
    }
    P.mesh.visible = P.live > 0 || warm;
  }

  function update(dt) {
    now += dt;
    const warm = warmLeft > 0;
    if (warm) warmLeft--;
    step(sparks, dt, warm);
    step(dust, dt, warm);
  }

  /** 全部消す（エリア遷移時）。次のフレームでシェーダを用意し直す（ライトの数が変わると土煙の材質は組み直しになる） */
  function clear() {
    for (const P of pools) {
      P.life.fill(0);
      const A = P.aA.array;
      for (let i = 0; i < P.max; i++) A[i * 4 + 3] = -1;
      markRange(P.aA, P.rA, 0, P.max - 1);
      P.live = 0;
      P.used = 0;
      P.next = 0;
      P.geo.instanceCount = 0;
      P.mesh.visible = true;
    }
    warmLeft = 1;
    lastFlash.t = -1;
    now = 0;
  }

  return { burst, update, clear, pools };
}
