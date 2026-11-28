// 時魔導士の技の見た目（skillfx_b.js から分けたもの。名前と引数は前と同じ）
//   clock ボスの頭の上の時計（針がゆっくり回る・逆に回る・止まる） / rewindScreen 時戻しの画面枠 / timeStop 時間停止のモノクロ
import * as THREE from 'three';
import { hotOf } from '../fxkit.js';
import { clockFaceTexture, clockHandTexture } from '../fxtex.js';
import { glowFlash } from './area_fx.js';

const spriteMat = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

/** core：{ game, add } */
export function createTimeFx({ game, add }) {
  /** 時計の文字盤と針（スプライト3枚）。spin：針の回る速さ（正で反時計回り＝逆行、0 で止まる） */
  function makeClock(color, spin) {
    const g = new THREE.Group();
    const mFace = spriteMat(clockFaceTexture(), color, 0.95);
    const mHour = spriteMat(clockHandTexture('hour'), hotOf(color, 0.5), 1);
    const mMin = spriteMat(clockHandTexture('min'), hotOf(color, 0.6), 1);
    const face = new THREE.Sprite(mFace);
    const hour = new THREE.Sprite(mHour);
    const min = new THREE.Sprite(mMin);
    mHour.rotation = -0.9;
    mMin.rotation = 1.6;
    g.add(face, hour, min);
    return {
      g, mats: [mFace, mHour, mMin],
      tick(dt, size, a) {
        for (const s of [face, hour, min]) s.scale.setScalar(size);
        mMin.rotation += spin * dt;
        mHour.rotation += (spin / 12) * dt;
        for (const m of [mFace, mHour, mMin]) m.opacity = a;
      },
    };
  }

  // 時戻しの画面枠：画面の縁に並ぶ時計（canvas）
  let rewindEl = null;
  function rewindDom() {
    if (rewindEl || typeof document === 'undefined') return rewindEl;
    rewindEl = document.createElement('div');
    rewindEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;box-shadow:inset 0 0 90px 24px rgba(179,136,255,.55)';
    const spots = [];
    for (let i = 0; i < 6; i++) spots.push([8 + i * 16.8, 4], [8 + i * 16.8, 88]);
    for (let i = 0; i < 3; i++) spots.push([2, 22 + i * 22], [92, 22 + i * 22]);
    rewindEl.clocks = spots.map(([x, y], i) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 96;
      const s = 64 + (i % 3) * 14;
      cv.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:${s}px;height:${s}px;filter:drop-shadow(0 0 6px #b388ff)`;
      rewindEl.appendChild(cv);
      return { cv, ctx: cv.getContext('2d'), a: Math.random() * 6, sp: 5 + Math.random() * 5 };
    });
    document.body.appendChild(rewindEl);
    return rewindEl;
  }
  function drawDomClock(o) {
    const c = o.ctx;
    const R = 48;
    c.clearRect(0, 0, 96, 96);
    c.save();
    c.translate(R, R);
    c.strokeStyle = 'rgba(209,196,233,.95)';
    c.fillStyle = 'rgba(179,136,255,.25)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, R * 0.82, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    for (let i = 0; i < 12; i++) {
      c.save();
      c.rotate((i / 12) * Math.PI * 2);
      c.fillStyle = '#ede7f6';
      c.fillRect(-2, -R * 0.74, 4, i % 3 ? 6 : 11);
      c.restore();
    }
    c.lineCap = 'round';
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.sin(o.a / 12) * R * 0.4, -Math.cos(o.a / 12) * R * 0.4);
    c.stroke();
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.sin(o.a) * R * 0.62, -Math.cos(o.a) * R * 0.62);
    c.stroke();
    c.restore();
  }

  // 時間停止中のボス：材質を灰色の複製に差し替え、終わったら戻す
  function grayBoss(b) {
    const saved = [];
    b.model?.group?.traverse((o) => {
      if (!o.isMesh || !o.material || o.userData.grayed) return;
      const orig = o.material;
      const gm = orig.clone();
      if (gm.color) {
        const l = gm.color.r * 0.3 + gm.color.g * 0.59 + gm.color.b * 0.11;
        gm.color.setRGB(l, l, l);
      }
      if (gm.emissive) gm.emissive.setRGB(0, 0, 0);
      o.material = gm;
      o.userData.grayed = true;
      saved.push([o, orig, gm]);
    });
    return () => {
      for (const [o, orig, gm] of saved) {
        o.material = orig;
        o.userData.grayed = false;
        gm.dispose();
      }
    };
  }

  /** ボスの頭の上の時計。mode：'slow'（針がゆっくり順に回る）／'reverse'（逆に回る）／'stop'（止まっている） */
  function clock(target, dur, mode = 'slow') {
    const C = makeClock(0xb388ff, mode === 'reverse' ? 7 : mode === 'slow' ? -1.6 : 0);
    add(C.g, dur, (k, dt) => {
      C.g.position.set(target.pos.x, (target.hpY ?? 2.5) + 1.7, target.pos.z);
      const a = k < 0.08 ? k / 0.08 : k > 0.9 ? 1 - (k - 0.9) / 0.1 : 1;
      const size = 2.2 * (k < 0.08 ? 0.6 + 0.4 * (k / 0.08) : 1);
      C.tick(mode === 'stop' ? 0 : dt, size, a * (mode === 'stop' && k > 0.85 ? (Math.sin(k * 80) > 0 ? 1 : 0.3) : 1));
    }, C.mats);
    glowFlash(game, target.pos.x, (target.hpY ?? 2.5) + 1.7, target.pos.z, 0xb388ff, 1.6, 0.35, { tile: 'ring', grow: 2.2 });
  }

  return {
    clock,
    /** 時戻し：画面の縁にたくさんの時計が出て、針が逆に回る */
    rewindScreen() {
      const el = rewindDom();
      if (!el) return;
      add(new THREE.Group(), 1.3, (k, dt) => {
        el.style.opacity = (k < 0.15 ? k / 0.15 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1).toFixed(2);
        for (const o of el.clocks) {
          o.a -= o.sp * dt; // 反時計回り
          drawDomClock(o);
        }
        if (k >= 1) el.style.opacity = '0';
      }, []);
    },
    /** 時間停止：画面が一瞬（0.5秒）モノクロ、止まっている間はボスがモノクロで、頭の上に止まった時計 */
    timeStop(dur) {
      const cv = game.renderer?.domElement;
      if (cv) {
        add(new THREE.Group(), 0.5, (k) => {
          cv.style.filter = k < 1 ? `grayscale(${Math.min(1, (1 - k) * 2.5).toFixed(2)})` : '';
        }, []);
      }
      for (const b of game.bosses || []) {
        if (!b.alive) continue;
        const restore = grayBoss(b);
        add(new THREE.Group(), dur, (k) => {
          if (k >= 1) restore();
        }, []);
        clock(b, dur, 'stop');
      }
    },
  };
}
