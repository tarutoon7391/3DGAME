// メテオ・矢の雨・落雷などの「置いてから落ちてくる」技の地面の印（skillfx.js の zoneAdded から）
//   地面の魔法陣（落ちるまでの近さで速く脈打つ）＋陣の下のやわらかい光、メテオは岩の尾、矢の雨は降ってくる矢、
//   時間差の一撃は細い光の柱が太くなっていく（落雷・流れ星・レシピで落ちてくる物があるときは出さない）
import * as THREE from 'three';
import { geo, discGeo, columnGeo, flatGeo, glow, arrowGeo, hotOf } from '../fxkit.js';
import { sigilTexture } from '../fxtex.js';
import { columnMat } from './kit_shader.js';
import { softDiscTexture } from './kit_tex.js';
import { quietly } from './core_rng.js';

/** 矢の雨：上へ放った矢が落ちてくるまでの間（秒）。この間は矢を降らせない（見た目だけ） */
const RAIN_DELAY = 0.4;
// 使い回しの入れ物（読み込みのときに作るので、UUID の分の全体の乱数を使わないよう quietly の中で）
const tmp = quietly(() => new THREE.Object3D());

/** core：{ root, mesh, hidesColumn(skill) } */
export function createZoneMarks({ root, mesh, hidesColumn }) {
  const set = new Set();

  function add(z) {
    const g = new THREE.Group();
    g.position.set(z.x, 0, z.z);
    const color = z.kind === 'meteor' ? 0xff7043 : z.kind === 'arrowrain' ? 0xc5e1a5 : z.color ?? 0xfff176;
    const mSig = glow(color, 0.9, sigilTexture());
    const sig = mesh(discGeo(), mSig);
    sig.position.y = 0.07;
    sig.scale.set(z.r, 1, z.r);
    const mIn = glow(hotOf(color, 0.4), 0.6, sigilTexture());
    const inner = mesh(discGeo(), mIn);
    inner.position.y = 0.072;
    inner.scale.set(z.r * 0.5, 1, z.r * 0.5);
    const mGlow = glow(color, 0.2, softDiscTexture());
    const pool = mesh(flatGeo(), mGlow);
    pool.position.y = 0.066;
    pool.scale.set(z.r * 0.95, 1, z.r * 0.95);
    g.add(pool, sig, inner);
    const mats = [mSig, mIn, mGlow];
    let trail = null;
    let arrows = null;
    let bolt = null;
    let mBolt = null;
    if (z.kind === 'meteor') {
      const mT = glow(0xff7043, 0.8);
      const mT2 = glow(0xffe082, 0.9);
      trail = new THREE.Group();
      const c1 = mesh(geo('mtrail', () => new THREE.ConeGeometry(1.3, 6, 10).translate(0, 3, 0)), mT);
      const c2 = mesh(geo('mtrail2', () => new THREE.ConeGeometry(0.8, 4, 8).translate(0, 2, 0)), mT2);
      trail.add(c1, c2);
      root.add(trail);
      mats.push(mT, mT2);
    } else if (z.kind === 'arrowrain') {
      const mA = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3e2723 });
      arrows = new THREE.InstancedMesh(arrowGeo(), mA, 24);
      arrows.userData.seeds = Array.from({ length: 24 }, () => [Math.random(), Math.random(), Math.random()]);
      g.add(arrows);
      mats.push(mA);
    } else if (z.kind === 'strike' && !['thunder', 'starfall', 'meteorshower'].includes(z.skill) && !hidesColumn(z.skill)) { // 落雷は落ちる瞬間に本物の稲妻（skillfx_d.js）
      mBolt = columnMat(color, { core: 1, hot: 0.7, gain: 1.4, scroll: 1.6, opacity: 0.3 });
      bolt = mesh(columnGeo(), mBolt);
      g.add(bolt);
      mats.push(mBolt);
    }
    g.traverse((o) => {
      o.frustumCulled = false;
      o.renderOrder = 3;
    });
    root.add(g);
    const t0 = Math.max(0.01, z.t);
    let age = 0;
    const rec = {
      tick(dt) {
        age += dt;
        sig.rotation.y += dt * (z.kind === 'strike' ? 2.5 : 1);
        inner.rotation.y -= dt * (z.kind === 'strike' ? 3.5 : 1.6);
        const left = Math.max(0, z.t);
        const urgency = 1 - left / t0; // 落ちるまでの近さ
        const beat = 0.6 + 0.4 * Math.sin(age * (8 + urgency * 20));
        mSig.opacity = 0.55 + 0.45 * urgency * beat;
        mIn.opacity = (0.35 + 0.5 * urgency) * beat;
        mGlow.opacity = 0.12 + 0.3 * urgency;
        if (trail && z.rock) {
          trail.position.copy(z.rock.position);
          // 落ちてくる向き（右上から）に尾を伸ばす
          trail.rotation.set(0, 0, Math.atan2(8, 18));
        }
        if (arrows) {
          const seeds = arrows.userData.seeds;
          for (let i = 0; i < seeds.length; i++) {
            const [a, b, c] = seeds[i];
            // 上に放った矢が落ちてくるまで（RAIN_DELAY 秒）は降らせない
            const ph = (Math.max(0, age - RAIN_DELAY) * 1.6 + c) % 1;
            const rr = Math.sqrt(a) * z.r;
            tmp.position.set(Math.sin(b * 6.28) * rr + 0.25 * (1 - ph), 9 * (1 - ph) + 0.6, Math.cos(b * 6.28) * rr);
            tmp.rotation.set(Math.PI, b * 6.28, 0.12);
            tmp.scale.setScalar(ph > 0.96 || age < RAIN_DELAY + c * 0.5 ? 0.01 : 1);
            tmp.updateMatrix();
            arrows.setMatrixAt(i, tmp.matrix);
          }
          arrows.instanceMatrix.needsUpdate = true;
        }
        if (bolt) {
          const w = 0.25 + z.r * 0.22 * urgency;
          bolt.scale.set(w, 9 * urgency, w);
          mBolt.uniforms.uTime.value += dt;
          mBolt.uniforms.uOpacity.value = 0.2 + 0.65 * urgency;
        }
      },
      remove() {
        root.remove(g);
        if (trail) root.remove(trail);
        mats.forEach((m) => m.dispose());
        arrows?.dispose();
        set.delete(rec);
      },
    };
    set.add(rec);
    if (z.mesh && z.kind !== 'meteor') z.mesh.visible = false; // 前の細い輪は魔法陣に置きかえる
    z.aura = rec;
  }

  return {
    add,
    update(dt) {
      for (const z of set) z.tick(dt);
    },
  };
}
