// 置いたエリアのまわりで出し続ける見た目（レシピの zone.loop。src/skillvis.js から）
//   type：fall 上から降るマーク / rise 地面から湧くマーク / swirl 中心へ吸い込まれる（out で外へ）渦 / bolt 稲妻 / zap 地面のはぜ
//   文字・花びらのマークと渦は、使い回しのスプライト（材質を毎回作らない）。光（★）・煙は GPU の粒
//     （炎の色の煙は本物の炎、ほかの色の煙は足し算のもや、normal の煙は下を隠す煙）
//   出す数は every 秒に1つ（時間でためる。フレームの速さで変わらない。1フレームに多くても4つ）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { starTexture, glyphTexture, smokeTexture, petalTexture } from '../fxtex.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';

const o = scratchOpt();
const POOL_MAX = 96;

/** core：{ game, add } */
export function createZoneLoops({ game, add }) {
  const fx = () => game.skillFx;
  const recs = [];
  const pool = [];

  /** 使い回しのスプライト（地図・色・重ね方を入れ替えて使う） */
  function takeSprite(map, color, additive) {
    let s = pool.pop();
    if (!s) {
      const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
      s = { sp: new THREE.Sprite(m), m };
    }
    const m = s.m;
    m.map = map;
    m.color.setHex(color);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.opacity = 0;
    m.rotation = 0;
    return s;
  }
  function giveBack(s) {
    if (pool.length < POOL_MAX) pool.push(s);
    else s.m.dispose();
  }

  function glowRise(x, z, o2, color, fall) {
    const P = skillParticles(game.scene);
    const st = fxStyle(color);
    const life = o2.life ?? (fall ? 0.5 : 1);
    const h = o2.h ?? (fall ? 6 : 2);
    const size = o2.size ?? 0.5;
    o.reset();
    if (o2.tex === 'smoke') {
      if (o2.normal) {
        // 下を隠す煙（ブラックホールの闇など）
        o.drag = 0.6;
        o.alpha = (o2.opacity ?? 0.8) * 0.8;
        o.lit = 0;
        o.fadeIn = 0.25;
        P.emit(KIND.SMOKE, x, 0.3, z, 0, h / life, 0, life, size * 0.8, size * (1 + (o2.grow ?? 0.6)), st.pal, o);
      } else if (st.theme === 'fire') {
        // 炎の色の煙は本物の炎（ナパームの燃える床など）
        o.drag = 0.8;
        o.acc = 1.5;
        o.alpha = 0.85 * (o2.opacity ?? 1);
        o.heat = 0.15;
        o.occl = 0.25;
        P.emit(KIND.FIRE, x, 0.25, z, (Math.random() - 0.5) * 0.4, h / life * 0.7, (Math.random() - 0.5) * 0.4, life, size * 0.7, size * (1.1 + (o2.grow ?? 0.5) * 0.6), st.pal, o);
      } else {
        // ほかの色の煙は光るもや
        o.tile = GLOW_TILE.wisp;
        o.alpha = 0.7 * (o2.opacity ?? 1);
        o.drag = 0.6;
        o.fadeIn = 0.3;
        P.emit(KIND.GLOW, x, 0.3, z, 0, h / life, 0, life, size * 0.9, size * (1.2 + (o2.grow ?? 0.4)), st.pal, o);
      }
      return;
    }
    // ★ の光：昇る（降る）光の星
    o.tile = GLOW_TILE.star;
    o.alpha = 0.95 * (o2.opacity ?? 1);
    o.spin = o2.spin ?? 0.8;
    o.fadeIn = fall ? 0.05 : 0.3;
    o.pull = 0.2;
    if (fall) P.emit(KIND.GLOW, x, h + 0.2, z, 0, -h / life, 0, life, size * 1.1, size * 0.9, st.pal, o);
    else P.emit(KIND.GLOW, x, 0.3, z, 0, h / life, 0, life, size * 0.8, size * (o2.grow ? 0.5 + o2.grow : 1.1), st.pal, o);
  }

  function spawn(R) {
    const { z, o: o2 } = R;
    const a = Math.random() * Math.PI * 2;
    const rr = z.r * Math.sqrt(Math.random()) * 0.92;
    const x = z.x + Math.sin(a) * rr;
    const zz = z.z + Math.cos(a) * rr;
    const color = o2.color ?? z.color;
    if (o2.type === 'bolt') fx().bolt?.(x, zz, z.color, 0.6);
    else if (o2.type === 'zap') fx().groundZap?.(x, zz, z.color);
    else if (o2.type === 'fall') {
      if (!o2.glyph && o2.tex !== 'petal') {
        glowRise(x, zz, o2, color, true);
        if (o2.splash) game.fx?.burst?.(x, 0.2, zz, color, 3, { speed: 2, up: 1.5, life: 0.3, size: 0.08 });
        return;
      }
      // 上から降ってくるマーク（雨・ナイフ・花びら・雪）
      const s = takeSprite(o2.glyph ? glyphTexture(o2.glyph) : petalTexture(), color, !o2.normal);
      const h = o2.h ?? 6;
      add(s.sp, o2.life ?? 0.5, (k) => {
        s.sp.position.set(x, h * (1 - k) + 0.2, zz);
        s.sp.scale.setScalar(o2.size ?? 0.6);
        s.m.rotation = o2.spin ? k * o2.spin : Math.PI;
        s.m.opacity = k > 0.85 ? (1 - k) / 0.15 : 1;
      }, [], () => giveBack(s));
      if (o2.splash) game.fx?.burst?.(x, 0.2, zz, color, 3, { speed: 2, up: 1.5, life: 0.3, size: 0.08 });
    } else if (o2.type === 'rise') {
      if (!o2.glyph && o2.tex !== 'petal') {
        glowRise(x, zz, o2, color, false);
        return;
      }
      // 地面から湧き上がるマーク（回復・音符・花びら）
      const s = takeSprite(o2.glyph ? glyphTexture(o2.glyph) : petalTexture(), color, !o2.normal);
      add(s.sp, o2.life ?? 1, (k) => {
        s.sp.position.set(x, 0.3 + k * (o2.h ?? 2), zz);
        s.sp.scale.setScalar((o2.size ?? 0.5) * (o2.grow ? 0.5 + k * o2.grow : 1));
        s.m.opacity = Math.sin(k * Math.PI) * (o2.opacity ?? 1);
        s.m.rotation = k * (o2.spin ?? 0);
      }, [], () => giveBack(s));
      // 湧いたマークのうしろにやわらかい光（high）：昼の明るい地面でもマークが沈まない
      if (isHigh() && !o2.normal) {
        o.reset();
        o.tile = GLOW_TILE.soft;
        o.alpha = 0.45 * (o2.opacity ?? 1);
        o.fadeIn = 0.35;
        o.pull = 0.3;
        skillParticles(game.scene).emit(KIND.GLOW, x, 0.3, zz, 0, (o2.h ?? 2) / (o2.life ?? 1), 0, o2.life ?? 1, (o2.size ?? 0.5) * 1.6, (o2.size ?? 0.5) * 1.9, fxStyle(color).pal, o);
      }
    } else if (o2.type === 'swirl') {
      // 中心へ吸い込まれる渦（ブラックホール・重力・大嵐）
      const s = takeSprite(o2.tex === 'smoke' ? smokeTexture() : starTexture(), color, !o2.normal);
      const r0 = z.r;
      const a0 = a;
      const dir = o2.out ? -1 : 1;
      add(s.sp, o2.life ?? 0.9, (k) => {
        const rr2 = dir > 0 ? r0 * (1 - k) : r0 * k;
        const aa = a0 + k * (o2.turn ?? 4);
        s.sp.position.set(z.x + Math.sin(aa) * rr2, (o2.y ?? 0.4) + (o2.lift ? k * o2.lift : 0), z.z + Math.cos(aa) * rr2);
        s.sp.scale.setScalar((o2.size ?? 0.6) * (dir > 0 ? 1 - k * 0.6 : 0.5 + k));
        s.m.opacity = Math.sin(k * Math.PI) * (o2.opacity ?? 1);
      }, [], () => giveBack(s));
    }
  }

  return {
    /** エリア z のまわりで o（レシピの loop の1つ）を出し続ける */
    loop(z, o2) {
      recs.push({ z, o: o2, cd: 0 });
    },
    update(dt) {
      for (let i = recs.length - 1; i >= 0; i--) {
        const R = recs[i];
        const { z, o: o2 } = R;
        if (z.fake) z.t -= dt; // 技の一瞬だけの渦（吸い込みなど）
        if (z.removed || z.t <= 0) {
          recs.splice(i, 1);
          continue;
        }
        R.cd -= dt;
        const every = Math.max(0.005, o2.every ?? 0.15);
        for (let n = 0; R.cd <= 0 && n < 4; n++) {
          R.cd += every;
          spawn(R);
        }
        if (R.cd < 0) R.cd = 0; // 止まっていた分はためない
      }
    },
  };
}
