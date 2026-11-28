// 呪術師の技の見た目（skillfx_b.js から分けたもの。名前と引数は前と同じ）
//   skullPop 腐食のドクロ / skullSwarm 呪いのドクロの群れ / drainWind 生命吸収の吸い込む風
import * as THREE from 'three';
import { geo, glow, hotOf } from '../fxkit.js';
import { starTexture, skullTexture, windTexture } from '../fxtex.js';
import { fillTexture } from '../auratex.js';

const spriteMat = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

/** core：{ game, add, mesh } */
export function createCurseFx({ game, add, mesh }) {
  return {
    /** 腐食：相手の頭の上にドクロが浮かび上がる */
    skullPop(target, color) {
      const m = spriteMat(skullTexture(), color);
      const sp = new THREE.Sprite(m);
      add(sp, 1.0, (k) => {
        sp.position.set(target.pos.x, (target.hpY ?? 2) + 0.4 + k * 1.4, target.pos.z);
        sp.scale.setScalar(1.6 * (k < 0.15 ? k / 0.15 : 1));
        m.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      }, [m]);
    },

    /** 呪いの拡散：相手の体のまわりを、ドクロがもやのようにたくさん飛び回る */
    skullSwarm(target, color) {
      const g = new THREE.Group();
      const mats = [];
      const n = 16;
      const skulls = [];
      for (let i = 0; i < n; i++) {
        const m = spriteMat(skullTexture(), i % 3 ? color : hotOf(color, 0.4));
        const sp = new THREE.Sprite(m);
        g.add(sp);
        mats.push(m);
        skulls.push({ sp, m, a: Math.random() * 6.28, r: 0.5 + Math.random(), h: Math.random(), sp0: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 2), ph: Math.random() * 6 });
      }
      const mist = [];
      for (let i = 0; i < 8; i++) {
        const m = spriteMat(fillTexture(), color, 0.35);
        const sp = new THREE.Sprite(m);
        g.add(sp);
        mats.push(m);
        mist.push({ sp, m, a: Math.random() * 6.28, h: Math.random() });
      }
      add(g, 1.8, (k, dt) => {
        g.position.set(target.pos.x, 0, target.pos.z);
        const H = target.hpY ?? 2.5;
        const rad = target.radius ?? 1;
        const fade = k < 0.15 ? k / 0.15 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        for (const o2 of skulls) {
          o2.a += o2.sp0 * dt;
          const rr = rad + o2.r;
          o2.sp.position.set(Math.sin(o2.a) * rr, 0.4 + o2.h * H + Math.sin(k * 10 + o2.ph) * 0.25, Math.cos(o2.a) * rr);
          o2.sp.scale.setScalar(0.55 + 0.25 * Math.sin(k * 8 + o2.ph));
          o2.m.opacity = fade * (0.7 + 0.3 * Math.sin(k * 12 + o2.ph));
        }
        for (const o2 of mist) {
          o2.a += dt * 0.8;
          o2.sp.position.set(Math.sin(o2.a) * rad, 0.5 + o2.h * H, Math.cos(o2.a) * rad);
          o2.sp.scale.setScalar(2.4 + o2.h);
          o2.m.opacity = 0.35 * fade;
        }
      }, mats);
    },

    /** 生命吸収：相手から自分へ、掃除機のように吸い込む紫の風 */
    drainWind(p, target, color) {
      const tex = windTexture();
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 2);
      const g = new THREE.Group();
      const funG = geo('funnel', () => new THREE.CylinderGeometry(0.25, 1.5, 1, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5));
      const mF = glow(color, 0.75, tex);
      const mI = glow(hotOf(color, 0.4), 0.4, tex);
      const fun = mesh(funG, mF);
      const inner = mesh(funG, mI);
      inner.scale.set(0.55, 0.55, 1);
      g.add(fun, inner);
      const motes = [];
      for (let i = 0; i < 6; i++) {
        const m = spriteMat(starTexture(), hotOf(color, 0.5), 0.9);
        const sp = new THREE.Sprite(m);
        g.add(sp);
        motes.push({ sp, m, a: Math.random() * 6.28, ph: Math.random() });
      }
      add(g, 0.32, (k, dt) => {
        const dx = p.pos.x - target.pos.x;
        const dz = p.pos.z - target.pos.z;
        const L = Math.hypot(dx, dz) || 1;
        g.position.set(target.pos.x, 1.3, target.pos.z);
        g.rotation.y = Math.atan2(dx, dz);
        fun.scale.set(1, 1, L);
        inner.scale.z = L;
        tex.offset.y -= dt * 4; // 自分のほうへ流れる
        tex.offset.x += dt * 1.5; // ねじれながら
        const f = Math.sin(k * Math.PI);
        mF.opacity = 0.75 * f;
        mI.opacity = 0.4 * f;
        for (const o2 of motes) {
          const u = (o2.ph + k) % 1;
          const rr = 1.4 * (1 - u) + 0.2;
          const a = o2.a + u * 8;
          o2.sp.position.set(Math.cos(a) * rr, Math.sin(a) * rr, u * L);
          o2.sp.scale.setScalar(0.5);
          o2.m.opacity = f;
        }
      }, [mF, mI, ...motes.map((o2) => o2.m)]);
    },

  };
}
