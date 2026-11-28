// 飛び散る小さな物（画質 high だけ）：薬莢・かけら（木片・氷・金属・米つぶ）・ひらひら舞う物（花びら・羽根・紙）
//   種類ごとに InstancedMesh 1つ（生きている物があるときだけ描く）。動きは CPU の簡単な物理（重力・空気抵抗・床で跳ねる）
//   生きている物だけ詰めて持つので、毎フレームの仕事は数十個の行列を書くだけ。毎フレーム new しない
import * as THREE from 'three';
import { isHigh, onQualityChange } from '../quality.js';
import { quietly } from './core_rng.js';

/** 種類：形・材質・最大数・床で跳ねる強さ */
const KINDS = {
  // 薬莢：真鍮の円筒（Y が長い向き）
  casing: { max: 64, bounce: 0.38, make: () => new THREE.CylinderGeometry(1, 1, 2.8, 7), mat: () => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.3, emissive: 0x2a1600 }) },
  // かけら：細長い八面体（木片・氷・金属・米つぶ。色はひとつずつ）
  chip: { max: 112, bounce: 0.3, make: () => new THREE.OctahedronGeometry(1, 0).scale(0.4, 0.4, 1), mat: () => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0.55, flatShading: true }) },
  // ひらひら：薄い板（花びら・羽根・紙）
  flake: { max: 96, bounce: 0.1, make: () => new THREE.BoxGeometry(1, 0.05, 0.62), mat: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 }) },
};
const NV = 22; // 1つの値の数
// 値の並び：位置3・速さ3・回転3・回転の速さ3・残り・寿命・大きさ・重力・抵抗・ゆらぎ・位相・長さの比・光る強さ・止まった印
const tmp = new THREE.Object3D();
const tmpC = new THREE.Color();

const systems = new WeakMap();
/** scene ごとに1つ */
export function shotDebris(scene) {
  let s = systems.get(scene);
  if (!s) {
    s = createDebris(scene);
    systems.set(scene, s);
  }
  return s;
}

function createDebris(scene) {
  const pools = {};
  quietly(() => {
    for (const [name, K] of Object.entries(KINDS)) {
      const geo = K.make();
      const mat = K.mat();
      const mesh = new THREE.InstancedMesh(geo, mat, K.max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, tmpC.setHex(0xffffff));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.name = 'shotDebris_' + name;
      scene.add(mesh);
      pools[name] = { K, mesh, geo, mat, v: new Float32Array(K.max * NV), n: 0, warm: true };
      // 最初の1回だけ0個で描いてシェーダを用意しておく
      mesh.onAfterRender = () => {
        const p = pools[name];
        if (p.warm) {
          p.warm = false;
          mesh.visible = p.n > 0;
        }
      };
    }
  });

  function spawn(kind, x, y, z, vx, vy, vz, size, life, color, o = 0) {
    if (!isHigh()) return;
    const p = pools[kind];
    if (!p) return;
    let i = p.n;
    if (i >= p.K.max) {
      // いっぱいなら一番古い（先頭）を上書き
      i = 0;
    } else p.n++;
    const v = p.v;
    const b = i * NV;
    v[b] = x;
    v[b + 1] = y;
    v[b + 2] = z;
    v[b + 3] = vx;
    v[b + 4] = vy;
    v[b + 5] = vz;
    v[b + 6] = Math.random() * 6.28;
    v[b + 7] = Math.random() * 6.28;
    v[b + 8] = Math.random() * 6.28;
    const sp = kind === 'flake' ? 5 : 16;
    v[b + 9] = (Math.random() - 0.5) * sp;
    v[b + 10] = (Math.random() - 0.5) * sp;
    v[b + 11] = (Math.random() - 0.5) * sp;
    v[b + 12] = life;
    v[b + 13] = life;
    v[b + 14] = size;
    v[b + 15] = kind === 'flake' ? 2.2 : 13; // 重力（薬莢・かけらは少し重く見せる）
    v[b + 16] = kind === 'flake' ? 2.4 : 0.6; // 空気抵抗
    v[b + 17] = kind === 'flake' ? 1.2 : 0; // 左右のゆらぎ（花びら・羽根）
    v[b + 18] = Math.random() * 6.28;
    v[b + 19] = o; // 予備
    v[b + 20] = 0;
    v[b + 21] = 0;
    p.mesh.setColorAt(i, tmpC.setHex(color));
    p.mesh.instanceColor.needsUpdate = true;
  }

  function update(dt) {
    for (const name in pools) {
      const p = pools[name];
      if (!p.n) continue;
      const v = p.v;
      const bounce = p.K.bounce;
      const flat = name === 'flake';
      const col = p.mesh.instanceColor.array;
      for (let i = 0; i < p.n; i++) {
        const b = i * NV;
        v[b + 12] -= dt;
        if (v[b + 12] <= 0) {
          // 最後のものと入れ替えて詰める（色も）
          p.n--;
          if (i < p.n) {
            v.copyWithin(b, p.n * NV, p.n * NV + NV);
            col[i * 3] = col[p.n * 3];
            col[i * 3 + 1] = col[p.n * 3 + 1];
            col[i * 3 + 2] = col[p.n * 3 + 2];
          }
          i--;
          continue;
        }
        const size = v[b + 14];
        if (!v[b + 21]) {
          const k = Math.exp(-v[b + 16] * dt);
          v[b + 3] *= k;
          v[b + 5] *= k;
          v[b + 4] = v[b + 4] * k - v[b + 15] * dt;
          if (flat) {
            // ひらひら：左右にゆれながら落ちる
            v[b + 18] += dt * 5;
            v[b + 3] += Math.cos(v[b + 18]) * v[b + 17] * dt * 3;
            v[b + 5] += Math.sin(v[b + 18] * 0.7) * v[b + 17] * dt * 3;
          }
          v[b] += v[b + 3] * dt;
          v[b + 1] += v[b + 4] * dt;
          v[b + 2] += v[b + 5] * dt;
          v[b + 6] += v[b + 9] * dt;
          v[b + 7] += v[b + 10] * dt;
          v[b + 8] += v[b + 11] * dt;
          const floor = size * (flat ? 0.06 : 0.45) + 0.005;
          if (v[b + 1] < floor) {
            v[b + 1] = floor;
            if (v[b + 4] < -0.8 && !flat) {
              // 跳ねる：横の勢いと回転を落とす
              v[b + 4] = -v[b + 4] * bounce;
              v[b + 3] *= 0.55;
              v[b + 5] *= 0.55;
              v[b + 9] *= 0.5;
              v[b + 10] *= 0.5;
              v[b + 11] *= 0.5;
            } else {
              // 止まる：床に寝かせる
              v[b + 21] = 1;
              v[b + 4] = 0;
              v[b + 6] = Math.PI / 2;
              v[b + 8] = 0;
            }
          }
        }
        // 最後の 0.3 秒で小さくなって消える
        const fade = Math.min(1, v[b + 12] / 0.3);
        tmp.position.set(v[b], v[b + 1], v[b + 2]);
        tmp.rotation.set(v[b + 6], v[b + 7], v[b + 8]);
        tmp.scale.setScalar(size * fade);
        tmp.updateMatrix();
        p.mesh.setMatrixAt(i, tmp.matrix);
      }
      p.mesh.count = p.n;
      p.mesh.instanceMatrix.needsUpdate = true;
      p.mesh.instanceColor.needsUpdate = true;
      if (!p.warm) p.mesh.visible = p.n > 0;
    }
  }

  function clear() {
    for (const name in pools) {
      const p = pools[name];
      p.n = 0;
      p.mesh.count = 0;
      if (!p.warm) p.mesh.visible = false;
    }
  }
  onQualityChange((level) => {
    if (level !== 'high') clear();
  });

  return {
    spawn,
    update,
    clear,
    /** 生きている数（確認用） */
    count() {
      let n = 0;
      for (const name in pools) n += pools[name].n;
      return n;
    },
  };
}
