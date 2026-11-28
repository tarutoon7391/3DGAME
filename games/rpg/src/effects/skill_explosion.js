// 爆発（skillFx.explosion の中身）と、地面の跡（slam のひび割れ・爆発の焦げ跡）・土ぼこり
//   爆発 = 一瞬の閃光 → もこもこの火の玉（熱い色から冷めて赤く、ふちから欠けて消える）→ 黒い煙が昇って残る
//          ＋ 火の粉・ただよう残り火 ＋ 地面の焦げ跡（ひびに残り火）と照り返し ＋ 衝撃の輪（enemyFx.impact）
//   色から属性を決めて見た目を変える（氷は霜と冷気、聖は光の輪と昇る光、毒は緑の煙、魔は紫の輪）。黒い煙は炎・毒・砂ぼこりだけ
//   画質 low：火の玉と火の粉を減らし、煙・残り火・土ぼこりは出さない（描画の回数は high と同じ：粒1回・地面の跡1回）
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { skillDecals, DECAL } from './skill_decals.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';

/** 属性ごとの爆発のつくり（数は high の基準に掛ける倍率） */
const THEME = {
  fire: { puffs: 1, alpha: 0.95, occl: 0.42, heat: 0, buoy: 2.6, smoke: 1.3, smokeA: 0.8, sparks: 1, embers: 1, mark: 'scorch', ring: 0, star: 0, char: [0.02, 0.015, 0.012] },
  ice: { puffs: 0.75, alpha: 0.7, occl: 0.08, heat: 0.08, buoy: 0.5, smoke: 0.9, smokeA: 0.4, sparks: 1.2, embers: 0.3, mark: 'frost', ring: 1, star: 0 },
  holy: { puffs: 0.6, alpha: 0.65, occl: 0, heat: 0.18, buoy: 3.2, smoke: 0, smokeA: 0, sparks: 0.8, embers: 1.4, mark: 'light', ring: 1, star: 1 },
  poison: { puffs: 0.8, alpha: 0.8, occl: 0.16, heat: 0, buoy: 1.2, smoke: 1.2, smokeA: 0.5, sparks: 0.6, embers: 0.4, mark: 'scorch', ring: 0, star: 0, char: [0.008, 0.02, 0.006] },
  arcane: { puffs: 0.85, alpha: 0.85, occl: 0.1, heat: 0.05, buoy: 1.6, smoke: 0.6, smokeA: 0.36, sparks: 1, embers: 0.8, mark: 'crack', ring: 1, star: 0, char: [0.012, 0.006, 0.02] },
  dust: { puffs: 0.4, alpha: 0.55, occl: 0.1, heat: 0, buoy: 1.0, smoke: 1.3, smokeA: 0.45, sparks: 0.8, embers: 0.2, mark: 'crack', ring: 0, star: 0 },
};
const DUST = 0x8a8076; // 土ぼこりの色

const o = scratchOpt();
const dir = [0, 0, 0];

/**
 * @param core { game, column(x, z, r, h, color, dur) }
 * 戻り値：{ explosion, groundMark, dust }
 */
export function createExplosionFx({ game, column }) {
  const P = () => skillParticles(game.scene);
  const D = () => skillDecals(game.scene);

  /** 地面の跡。kind：'crack' ひび割れ / 'scorch' 焦げ跡 / 'frost' 霜 / 'light' 光の跡。r は半径 */
  function groundMark(kind, x, z, r, color, life = 1.6, extra = null) {
    const st = fxStyle(color);
    const d = D();
    if (kind === 'scorch') {
      d.place(DECAL.SCORCH, x, z, r, life, st.pal, { glow: 1.1, dark: 0.78, light: 0.3, char: extra?.char });
    } else if (kind === 'frost') {
      d.place(DECAL.FROST, x, z, r, life, st.pal, { glow: 0.9, dark: 0.6, light: 0.25 });
    } else if (kind === 'light') {
      d.place(DECAL.CRACK, x, z, r * 0.9, life, st.pal, { glow: 1.1, dark: 0.15, light: 0.35 });
    } else {
      const earthy = st.el === 'dust'; // 土・鉄の色の叩きつけは、割れ目を光らせすぎない（魔法陣に見えないように）
      d.place(DECAL.CRACK, x, z, r, life, st.pal, { glow: earthy ? 0.4 : 1.0, dark: earthy ? 0.78 : 0.62, light: earthy ? 0.08 : 0.18, char: extra?.char });
    }
  }

  /** 地面を照らす丸い光（爆発・着地の瞬間）。fade：秒 */
  function groundLight(x, z, r, color, fade = 0.22, glow = 1) {
    D().place(DECAL.LIGHT, x, z, r, Math.max(0.3, fade * 4), fxStyle(color).pal, { glow, light: fade, rot: 0 });
  }

  /** 土ぼこり（着地・叩きつけ）：輪の内側から外へ低く広がる煙。high だけ */
  function dust(x, z, r, n = 8) {
    if (!isHigh()) return;
    const p = P();
    const pal = fxStyle(DUST).pal;
    const s = Math.min(1.8, 0.45 + r * 0.22);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const rr = r * (0.25 + Math.random() * 0.35);
      const sp = 1.5 + Math.random() * 2.5;
      o.reset();
      o.drag = 2.4;
      o.acc = 0.35;
      o.alpha = 0.26 + Math.random() * 0.12;
      o.lit = 0;
      o.fadeIn = 0.1;
      p.emit(KIND.SMOKE, x + Math.sin(a) * rr, 0.35 + s * 0.3, z + Math.cos(a) * rr, Math.sin(a) * sp, 0.4 + Math.random() * 0.6, Math.cos(a) * sp, 0.8 + Math.random() * 0.5, s * 0.6, s * (1.6 + Math.random() * 0.6), pal, o);
    }
  }

  /** (x,z) のそばに大きな相手（ボス）がいるか */
  function bigTargetNear(x, z, R) {
    for (const b of game.bosses || []) {
      if (!b.alive || (b.radius ?? 0) < 1.2) continue;
      if (Math.hypot(b.pos.x - x, b.pos.z - z) < b.radius + R * 0.6) return true;
    }
    return false;
  }

  /** 爆発：火の玉がふくらみ、光って、衝撃の輪が広がる。big は大爆発（大砲・大爆発フラスコ） */
  function explosion(x, z, r, color, big = false, slam = null) {
    const st = fxStyle(color);
    const T = THEME[st.theme] || THEME.fire;
    const pal = st.pal;
    const hi = isHigh();
    const p = P();
    const R = Math.max(1, r) * (big ? 1.15 : 0.85);
    const y0 = 0.45 + R * 0.22;
    const bigK = big ? 1.3 : 1;
    // 大きな相手（ボス）の足元で爆ぜたら、火の玉と煙を細く・低くして体を埋めない（相手が見えるように）
    const bury = bigTargetNear(x, z, R) ? 0.72 : 1;

    // 一瞬の閃光（真っ白な塊にはしない：熱い色の丸い光が広がって消える）
    o.reset();
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.85;
    o.pull = 0.35;
    p.emit(KIND.GLOW, x, y0, z, 0, 0, 0, big ? 0.3 : 0.2, R * 0.9, R * 2.3, pal, o);
    if (T.star) {
      o.tile = GLOW_TILE.star;
      o.alpha = 0.9;
      p.emit(KIND.GLOW, x, y0 + 0.3, z, 0, 0, 0, 0.32 * bigK, R * 1.2, R * 2.6, pal, o);
    }
    if (T.ring) {
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.75;
      o.pull = 0.1;
      p.emit(KIND.GLOW, x, y0, z, 0, 0, 0, 0.38 * bigK, R * 0.6, R * 3.4, pal, o);
    }

    // 煙：少し遅れて火の玉の上の方から湧き、昇りながら広がって残る（high だけ）。炎より先に並べる＝炎が煙の手前で光る
    if (hi && T.smoke > 0) {
      // 煙は低く薄く：遅れて湧き、横へ広がりながらゆっくり昇る（相手の体を隠しきらない）
      const n = Math.round((big ? 8 : 5) * T.smoke * (bury < 1 ? 0.6 : 1));
      for (let i = 0; i < n; i++) {
        randDir(dir, 0.35);
        const sp = R * (0.5 + Math.random() * 0.5);
        o.reset();
        o.delay = 0.08 + Math.random() * 0.14;
        o.drag = 2.2;
        o.acc = T.buoy * 0.25 + 0.4;
        o.alpha = T.smokeA * 0.62 * bury * (0.7 + Math.random() * 0.3);
        o.lit = st.theme === 'fire' ? 0.4 : 0.25;
        o.fadeIn = 0.1;
        p.emit(KIND.SMOKE, x + dir[0] * R * 0.4, y0 + R * 0.05 + Math.abs(dir[1]) * R * 0.15, z + dir[2] * R * 0.4,
          dir[0] * sp, Math.abs(dir[1]) * sp * 0.6 + R * 0.15, dir[2] * sp,
          (1.0 + Math.random() * 0.5) * bigK, R * 0.35 * bury, R * (0.85 + Math.random() * 0.3) * bury, pal, o);
      }
    }

    // 火の玉：もこもこの炎のかたまりが外へ広がり、浮きながら冷める
    const nPuff = Math.max(3, Math.round((hi ? (big ? 22 : 14) : big ? 9 : 6) * T.puffs));
    for (let i = 0; i < nPuff; i++) {
      randDir(dir, 0.35);
      const rr = R * 0.28 * Math.cbrt(Math.random());
      const sp = R * (1.8 + Math.random() * 1.5);
      o.reset();
      o.drag = 5.5;
      o.acc = T.buoy;
      o.alpha = T.alpha * (0.8 + Math.random() * 0.2) * (bury < 1 ? 0.85 : 1);
      o.occl = T.occl * 0.75 * bury;
      o.heat = T.heat + (i < nPuff * 0.3 ? 0.2 : 0);
      o.spin = (Math.random() - 0.5) * 1.6;
      // ボスの足元では火の玉を早く冷まして消す（爆ぜた勢いは残し、0.3 秒後には体が見える）
      p.emit(KIND.FIRE, x + dir[0] * rr, y0 + dir[1] * rr * 0.6, z + dir[2] * rr,
        dir[0] * sp, dir[1] * sp * 0.75 + R * 0.35, dir[2] * sp,
        (0.36 + Math.random() * 0.22) * bigK * (bury < 1 ? 0.8 : 1), R * (0.42 + Math.random() * 0.12) * bury, R * (0.78 + Math.random() * 0.24) * bury * (bury < 1 ? 0.88 : 1), pal, o);
    }
    // 大爆発（炎）：上へ昇る火柱
    if (big && st.theme === 'fire') {
      const n = hi ? 8 : 3;
      for (let i = 0; i < n; i++) {
        o.reset();
        o.drag = 2.2;
        o.acc = 3.5;
        o.alpha = 0.9;
        o.occl = T.occl;
        o.heat = 0.1;
        o.delay = i * 0.03;
        const a = Math.random() * 6.283;
        p.emit(KIND.FIRE, x + Math.sin(a) * R * 0.15, y0 + R * 0.2, z + Math.cos(a) * R * 0.15,
          Math.sin(a) * R * 0.4, R * (1.6 + i * 0.35), Math.cos(a) * R * 0.4, 0.75 + Math.random() * 0.3, R * 0.45, R * 0.95, pal, o);
      }
    }

    // 火の粉：勢いよく飛び散って落ちる
    const nSpark = Math.round((hi ? (big ? 28 : 18) : 6) * T.sparks);
    for (let i = 0; i < nSpark; i++) {
      randDir(dir, 0.55);
      const sp = (6 + Math.random() * 9) * (big ? 1.25 : 1) * Math.min(1.3, 0.55 + R * 0.18);
      o.reset();
      o.drag = 1.3;
      o.acc = st.theme === 'holy' ? -2.5 : -10;
      o.stretch = 0.045;
      o.flicker = 0.35;
      o.alpha = 1;
      const s = (0.07 + Math.random() * 0.06) * bigK;
      p.emit(KIND.SPARK, x + dir[0] * 0.3, y0 + dir[1] * 0.3, z + dir[2] * 0.3, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.35 + Math.random() * 0.5, s, s * 0.7, pal, o);
    }
    // 残り火：ゆっくり舞い上がって瞬きながら消える（high だけ）
    if (hi && T.embers > 0) {
      const n = Math.round((big ? 14 : 8) * T.embers);
      for (let i = 0; i < n; i++) {
        randDir(dir, 0.2);
        const rr = R * 0.6 * Math.random();
        o.reset();
        o.drag = 1.4;
        o.acc = st.theme === 'holy' ? 1.6 : 0.5;
        o.stretch = 0.012;
        o.flicker = 1;
        o.alpha = 0.9;
        o.delay = Math.random() * 0.2;
        const s = 0.07 + Math.random() * 0.05;
        p.emit(KIND.SPARK, x + dir[0] * rr, y0 + dir[1] * rr * 0.5, z + dir[2] * rr,
          dir[0] * 2.2, 1.4 + Math.random() * 2.2, dir[2] * 2.2, 1.0 + Math.random() * 1.0, s, s * 0.6, pal, o);
      }
    }

    // 地面：焦げ跡（ひびに残り火）と照り返し、衝撃の輪
    groundMark(T.mark, x, z, R * 0.85, color, (big ? 3.0 : 2.3), T);
    groundLight(x, z, R * 2.1, color, big ? 0.3 : 0.22, 1.1);
    if (slam) slam(x, z, R * 1.2, color, 0, 'none');
    else game.enemyFx?.impact(x, z, R * 1.2, color, 'default');
    if (big) {
      if (st.theme !== 'fire') column?.(x, z, R * 0.55, 7, color, 0.6);
      game.fx?.shake?.(0.7);
    }
  }

  return { explosion, groundMark, groundLight, dust };
}
