// 流れ星・流星群（占星術師）：光る星の隕石が空から降ってくる（skillfx_e.js の meteors から。名前と引数は前と同じ）
//   頭：赤熱した小さな岩（自分で光る）＋まぶしい光（やわらかい丸い光と十字のきらめき。材質は1回の技で3つを共有）
//   尾：通ったあとに光の粒が残って消える（GPU の粒。進んだ距離あたりの数で出すので fps に関係なく同じ）。きらきらした星くずが舞い落ちる
//   流星群（big）は 6 か所 × 3 個が一度に降るので、尾は細く・うすく（重なって白い煙の柱に見えないように）
//   着地：閃光・光の輪・星くずの火花（地面の衝撃の輪とひびは jobs.js の slam が出す）
// 空のどこから来るか：カメラから見て奥の上から（尾が画面に長く見える）。等速でまっすぐ落ちる
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { geo, hotOf } from '../fxkit.js';
import { starTexture } from '../fxtex.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { scratchOpt } from './skill_style.js';
import { pal, glowFlash, sparks, softTexture } from './area_fx.js';
import { skillDecals, DECAL } from './skill_decals.js';

const o = scratchOpt();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _d = new THREE.Vector3();
const spriteMat = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

/** 空から来る向き（地面の点 → 空の出どころ。単位ベクトル）を out に入れる。カメラの奥の上から、少し横から */
function skyDir(game, out, side) {
  const cam = game.camera;
  if (cam) {
    const e = cam.matrixWorld.elements;
    _f.set(-e[8], 0, -e[10]);
  } else _f.set(0, 0, -1);
  if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1);
  _f.normalize();
  _r.set(-_f.z, 0, _f.x);
  return out.set(0, 1, 0).addScaledVector(_f, 1.05).addScaledVector(_r, side * 0.45).normalize();
}

/** core：{ game, add, mesh } */
export function createMeteorFx({ game, add, mesh }) {
  const P = () => skillParticles(game.scene);

  /** 尾の光の粒を1つ（その場に残って、縮みながら消える） */
  function trailMote(x, y, z, s, palette, big) {
    o.reset();
    o.tile = GLOW_TILE.soft;
    o.alpha = big ? 0.55 : 0.85;
    o.drag = 2;
    o.fadeIn = 0.02;
    P().emit(KIND.GLOW, x, y, z, (Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.6, (Math.random() - 0.5) * 0.6, (big ? 0.32 : 0.4) * (0.8 + Math.random() * 0.4), s, s * 0.25, palette, o);
  }
  /** 舞い落ちる星くず（またたく小さな火花） */
  function dust(x, y, z, palette) {
    o.reset();
    o.flicker = 1;
    o.stretch = 0.01;
    o.drag = 1.5;
    o.acc = -1.2;
    P().emit(KIND.SPARK, x, y, z, (Math.random() - 0.5) * 2.5, (Math.random() - 0.2) * 1.5, (Math.random() - 0.5) * 2.5, 0.6 + Math.random() * 0.5, 0.07, 0.04, palette, o);
  }

  /**
   * 流れ星（1か所に3つ、jobs.js の hits・hitGap の時刻に1つずつ当たる）・流星群（big：その場所に3つ、ほぼ同時）
   * z：jobs.js の設置物（x, z, r, t＝当たるまでの秒, skill, color, hitGap）
   */
  function meteors(z) {
    const big = z.skill === 'meteorshower';
    const hi = isHigh();
    const n = 3;
    const fall = big ? 0.5 : 0.55;
    const dist = big ? 24 : 18;
    const total = Math.max(0.05, z.t) + 0.9 + (big ? 0 : 0.2);
    const color = z.color ?? 0xd1c4e9;
    const hot = hotOf(color, 0.55);
    // 尾の色：芯は白に近く、まわりは技の色（白だけだと煙の柱に見える）
    const trailPal = pal(`meteor${color}`, hotOf(color, 0.7), hotOf(color, 0.2), new THREE.Color(color).multiplyScalar(0.6).getHex());
    const dustPal = pal(`mdust${color}`, 0xffffff, hotOf(color, 0.3), color);
    const D = skyDir(game, new THREE.Vector3(), Math.random() < 0.5 ? -1 : 1);
    // 材質は1回の技で共有（大きさで出し入れする）
    // 岩は暗い色で、技の色にほんのり赤熱（白く飛ばさない。まぶしさはまわりの光に任せる）
    const mRock = new THREE.MeshStandardMaterial({ color: 0x2e2638, emissive: color, emissiveIntensity: 0.75, roughness: 0.55, metalness: 0.1, flatShading: true });
    const mHalo = spriteMat(softTexture(), hot, big ? 0.7 : 0.9);
    const mFlare = spriteMat(starTexture(), hotOf(color, 0.75), 0.9);
    const g = new THREE.Group();
    const list = [];
    for (let i = 0; i < n; i++) {
      const land = big ? Math.max(0.05, z.t) - (n - 1 - i) * 0.12 - Math.random() * 0.06 : Math.max(0.05, z.t) + i * (z.hitGap || 0.09);
      const a = Math.random() * Math.PI * 2;
      const rr = (big ? 0.4 : 0.3) * z.r * Math.sqrt(Math.random()) * (i === n - 1 ? 0.3 : 1);
      const hit = new THREE.Vector3(z.x + Math.sin(a) * rr, 0.2, z.z + Math.cos(a) * rr);
      const size = big ? 0.55 + Math.random() * 0.2 : 0.3 + Math.random() * 0.08;
      const grp = new THREE.Group();
      const rock = mesh(geo('meteorRock', () => new THREE.IcosahedronGeometry(1, 0)), mRock);
      rock.scale.setScalar(size);
      const halo = new THREE.Sprite(mHalo);
      const flare = new THREE.Sprite(mFlare);
      grp.add(halo, rock, flare);
      grp.visible = false;
      g.add(grp);
      list.push({ grp, rock, halo, flare, land, hit, size, done: false, started: false, last: 0, acc: 0, accD: 0, spin: Math.random() * 8 });
    }
    // 粒を置く間隔（m）：尾の光・星くず（low は間引く）
    const stepT = (big ? 0.7 : 0.38) * (hi ? 1 : 1.8);
    const stepD = (big ? 2.2 : 0.9) * (hi ? 1 : 2);
    add(g, total, (k, dt) => {
      const t = k * total;
      for (const m of list) {
        if (m.done) continue;
        const u = (t - (m.land - fall)) / fall; // 0→1 で地面に着く
        if (u < 0) continue;
        if (u >= 1) {
          m.done = true;
          m.grp.visible = false;
          impact(m.hit, color, big, trailPal, dustPal);
          continue;
        }
        const along = dist * (1 - u);
        if (!m.started) {
          m.started = true;
          m.last = along;
          m.grp.visible = true;
        }
        m.grp.position.copy(m.hit).addScaledVector(D, along);
        m.rock.rotation.x += m.spin * dt;
        m.rock.rotation.y += m.spin * 0.7 * dt;
        const pulse = 0.9 + 0.2 * Math.sin(t * 47 + m.spin);
        m.halo.scale.setScalar(m.size * (big ? 3.4 : 6) * pulse);
        m.flare.scale.setScalar(m.size * (big ? 4.5 : 8) * (1.05 - 0.15 * pulse));
        m.flare.material.rotation = t * 3;
        // 尾：前の位置から今の位置までを、決まった間隔ごとに粒を置いて埋める（進んだ距離あたり＝時間あたりの数。fps に関係なく同じ）
        const moved = Math.max(0, m.last - along);
        m.last = along;
        m.acc += moved;
        m.accD += moved;
        while (m.acc >= stepT) {
          m.acc -= stepT;
          _d.copy(m.hit).addScaledVector(D, along + m.acc); // 空側へ m.acc 戻ったところ
          trailMote(_d.x, _d.y, _d.z, m.size * (big ? 1.7 : 3.0), trailPal, big);
        }
        while (m.accD >= stepD) {
          m.accD -= stepD;
          _d.copy(m.hit).addScaledVector(D, along + m.accD);
          dust(_d.x, _d.y, _d.z, dustPal);
        }
      }
    }, [mRock, mHalo, mFlare]);
  }

  /** 着地：閃光・光の輪・星くずの火花 */
  function impact(p, color, big, trailPal, dustPal) {
    glowFlash(game, p.x, 0.7, p.z, color, big ? 2.4 : 2.2, big ? 0.35 : 0.3, { palette: trailPal, grow: 1.6 });
    skillDecals(game.scene).place(DECAL.LIGHT, p.x, p.z, big ? 3.2 : 2.4, 0.6, trailPal, { glow: 1.2, light: 0.16, rot: 0 }); // 地面がぱっと照らされる
    sparks(game, p.x, 0.4, p.z, color, big ? 14 : 12, { speed: big ? 11 : 8, up: 0.7, grav: 9, life: 0.5, size: 0.06, palette: dustPal });
    for (let i = 0; i < 3; i++) dust(p.x, 0.5 + Math.random(), p.z, dustPal);
    if (big) game.fx?.shake?.(0.35);
  }

  return { meteors };
}
