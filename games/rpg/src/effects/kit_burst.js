// 技の部品が共通で使う「粒でできた小さな演出」（skill_particles.js の GPU の粒。材質を作らない・描画は粒全部で1回）
//   flash      … 光：やわらかい光の玉＋回る十字の星＋短い光の筋＋（大きいときは）光の輪＋飛び散る火花＋属性の味付け
//   groundRing … 地面に寝かせた光の輪が広がる（着地・柱の根元・爆発の足元）
//   groundGlow … 地面のやわらかい光の円
//   motes      … 地面・体のまわりから昇る光の粒（文字の印・火の粉・光）
//   sparks     … 決まった向きへ飛ぶ火花
//   smoke      … 煙のかたまり
//   accent     … 属性ごとの味付け（氷のかけら・雷のはぜ・聖の昇る光・闇の煙・毒の泡・炎の小さな火・魔の文字）
// 数は画質 high が基準。low は光だけ（数を減らし、煙・かけら・火花はほぼ出さない）
import { isHigh } from '../quality.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt, randDir } from './skill_style.js';

const o = scratchOpt();
const dir = [0, 0, 0];

export function createBurstKit(game) {
  const P = () => skillParticles(game.scene);

  /** 属性ごとの味付け。s：大きさの目安（m）、n：数の倍率 */
  function accent(el, x, y, z, s, pal, n = 1) {
    const p = P();
    const hi = isHigh();
    if (!hi && n < 2) return;
    const k = hi ? n : n * 0.4;
    if (el === 'ice') {
      // 氷のかけら：外へはじけて落ちる
      const c = Math.round(5 * k);
      for (let i = 0; i < c; i++) {
        randDir(dir, 0.5);
        const sp = 2.5 + Math.random() * 3.5;
        o.reset();
        o.tile = GLOW_TILE.shard;
        o.drag = 2;
        o.acc = -9;
        o.alpha = 0.95;
        o.spin = (Math.random() - 0.5) * 8;
        const ss = (0.18 + Math.random() * 0.14) * Math.min(1.6, 0.6 + s * 0.15);
        p.emit(KIND.GLOW, x, y, z, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.45 + Math.random() * 0.3, ss, ss * 0.7, pal, o);
      }
    } else if (el === 'electric') {
      // 雷のはぜ：速く短い光の線
      const c = Math.round(7 * k);
      for (let i = 0; i < c; i++) {
        randDir(dir, 0.1);
        const sp = 11 + Math.random() * 9;
        o.reset();
        o.drag = 9;
        o.stretch = 0.09;
        o.flicker = 1;
        p.emit(KIND.SPARK, x, y, z, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.1 + Math.random() * 0.1, 0.05, 0.03, pal, o);
      }
    } else if (el === 'holy' || el === 'nature') {
      // 昇るやわらかい光（聖）・小さな泡のような光（癒し）
      const c = Math.round(6 * k);
      for (let i = 0; i < c; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = s * 0.25 * Math.random();
        o.reset();
        o.tile = el === 'holy' ? GLOW_TILE.soft : GLOW_TILE.ring;
        o.alpha = 0.8;
        o.drag = 1.5;
        o.delay = Math.random() * 0.15;
        o.fadeIn = 0.15;
        const ss = 0.14 + Math.random() * 0.12;
        p.emit(KIND.GLOW, x + Math.sin(a) * rr, y, z + Math.cos(a) * rr, Math.sin(a) * 0.8, 1.6 + Math.random() * 1.6, Math.cos(a) * 0.8, 0.6 + Math.random() * 0.4, ss, ss * 0.6, pal, o);
      }
    } else if (el === 'dark' || el === 'poison' || el === 'dust') {
      // 闇の煙・毒の煙・砂ぼこり：ふわっと広がる
      if (!hi) return;
      const c = Math.round(3 * k);
      for (let i = 0; i < c; i++) {
        randDir(dir, 0.3);
        o.reset();
        o.drag = 2.5;
        o.acc = 0.6;
        o.alpha = el === 'dark' ? 0.55 : 0.35;
        o.lit = 0.2;
        o.fadeIn = 0.12;
        const sp = 1 + Math.random() * 1.5;
        p.emit(KIND.SMOKE, x, y, z, dir[0] * sp, dir[1] * sp * 0.5, dir[2] * sp, 0.6 + Math.random() * 0.4, s * 0.12, s * 0.35, pal, o);
      }
    } else if (el === 'arcane') {
      // 魔：回りながら昇る文字の印
      const c = Math.round(4 * k);
      for (let i = 0; i < c; i++) {
        randDir(dir, 0.6);
        o.reset();
        o.tile = GLOW_TILE.rune;
        o.alpha = 0.9;
        o.drag = 2.5;
        o.acc = 1.2;
        o.spin = (Math.random() - 0.5) * 4;
        o.fadeIn = 0.1;
        const sp = 1.5 + Math.random() * 2;
        p.emit(KIND.GLOW, x, y, z, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.5 + Math.random() * 0.3, 0.32, 0.18, pal, o);
      }
    } else {
      // 炎・血：小さな火がはじける
      if (!hi) return;
      const c = Math.round(3 * k);
      for (let i = 0; i < c; i++) {
        randDir(dir, 0.4);
        o.reset();
        o.drag = 4;
        o.acc = 2;
        o.alpha = 0.85;
        o.heat = 0.25;
        o.occl = 0.1;
        const sp = 2 + Math.random() * 2;
        p.emit(KIND.FIRE, x, y, z, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.25 + Math.random() * 0.15, s * 0.08, s * 0.2, pal, o);
      }
    }
  }

  /** 光。size：見た目の大きさ（m）、dur：長さ（秒）。opt：{ rays 光の筋の数, sparks 火花の数の倍率, accent 属性の味付けの倍率, ring 光の輪を出すか } */
  function flash(x, y, z, color, size = 4, dur = 0.35, opt = null) {
    const st = fxStyle(color);
    const pal = st.pal;
    const p = P();
    const hi = isHigh();
    const s = size;
    // やわらかい光の玉
    o.reset();
    o.tile = GLOW_TILE.soft;
    o.alpha = 0.5;
    o.pull = 0.5;
    o.rot = 0;
    o.spin = 0;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * 1.15, s * 0.4, s * 1.1, pal, o);
    // 回る十字の星
    o.tile = GLOW_TILE.star;
    o.alpha = 0.95;
    o.rot = Math.random() * 0.6;
    o.spin = (Math.random() < 0.5 ? -1 : 1) * 1.4;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * 0.85, s * 0.35, s * 1.05, pal, o);
    // 短い光の筋（向きはばらばら）
    const nr = opt?.rays ?? (hi ? 3 : 1);
    for (let i = 0; i < nr; i++) {
      o.tile = GLOW_TILE.flare;
      o.alpha = 0.75;
      o.rot = (i / Math.max(1, nr)) * Math.PI + Math.random() * 0.8;
      o.spin = 0;
      p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * (0.45 + Math.random() * 0.3), s * 0.3, s * (1.2 + Math.random() * 0.5), pal, o);
    }
    // 大きな光は輪がはじける
    if ((opt?.ring ?? s >= 3) && s > 0) {
      o.tile = GLOW_TILE.ring;
      o.alpha = 0.45;
      o.rot = 0;
      p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur * 1.1, s * 0.15, s * 1.2, pal, o);
    }
    // 飛び散る火花
    if (hi) {
      const ns = Math.round(Math.min(10, Math.max(3, s * 1.4)) * (opt?.sparks ?? 1));
      for (let i = 0; i < ns; i++) {
        randDir(dir, 0.25);
        const sp = (5 + Math.random() * 6) * Math.min(1.5, 0.5 + s * 0.12);
        o.reset();
        o.drag = 3.2;
        o.acc = -6;
        o.stretch = 0.05;
        o.flicker = 0.4;
        const ss = 0.05 + Math.random() * 0.03;
        p.emit(KIND.SPARK, x, y, z, dir[0] * sp, dir[1] * sp, dir[2] * sp, 0.2 + Math.random() * 0.25, ss, ss * 0.6, pal, o);
      }
    }
    const ak = opt?.accent ?? 1;
    if (ak > 0) accent(st.el, x, y, z, s, pal, ak);
  }

  /** 地面に寝かせた光の輪が広がる（r：広がりきった半径）。y は地面の少し上、delay：何秒後に出すか */
  function groundRing(x, z, r, color, dur = 0.45, alpha = 0.7, y = 0.06, delay = 0) {
    const pal = fxStyle(color).pal;
    const p = P();
    o.reset();
    o.flat = true;
    o.tile = GLOW_TILE.ring;
    o.alpha = alpha;
    o.rot = 0;
    o.spin = 0;
    o.delay = delay;
    // 輪の模様は板の半分の 0.66 の所にあるので、半径 r の輪は板の大きさ 3r
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, dur, r * 0.45, r * 3.0, pal, o);
  }

  /** 地面のやわらかい光の円（r：半径）。delay：何秒後に出すか */
  function groundGlow(x, z, r, color, dur = 0.5, alpha = 0.5, y = 0.05, delay = 0) {
    const pal = fxStyle(color).pal;
    o.reset();
    o.flat = true;
    o.tile = GLOW_TILE.soft;
    o.alpha = alpha;
    o.rot = 0;
    o.spin = 0;
    o.fadeIn = 0.08;
    o.delay = delay;
    P().emit(KIND.GLOW, x, y, z, 0, 0, 0, dur, r * 1.6, r * 2.3, pal, o);
  }

  /**
   * 昇る光の粒。(x,z) のまわり半径 r から。opt：{ y 出る高さ, rise 昇る速さ, life, tile 'rune'|'spark'|'soft', size, spread 出る時間のばらつき（秒） }
   * spread で時間をばらして一度に出す（毎フレーム出さない）
   */
  function motes(x, z, r, color, n, opt = {}) {
    const pal = fxStyle(color).pal;
    const p = P();
    const tile = opt.tile ?? 'spark';
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r * (0.35 + 0.65 * Math.sqrt(Math.random()));
      const px = x + Math.sin(a) * rr;
      const pz = z + Math.cos(a) * rr;
      const py = (opt.y ?? 0.15) + Math.random() * (opt.yJit ?? 0.3);
      const vy = (opt.rise ?? 1.8) * (0.6 + Math.random() * 0.8);
      const life = (opt.life ?? 0.9) * (0.7 + Math.random() * 0.6);
      o.reset();
      o.delay = Math.random() * (opt.spread ?? 0);
      if (tile === 'spark') {
        o.drag = 0.8;
        o.stretch = 0.02;
        o.flicker = 0.8;
        const ss = (opt.size ?? 0.09) * (0.7 + Math.random() * 0.6);
        p.emit(KIND.SPARK, px, py, pz, (Math.random() - 0.5) * 0.4, vy, (Math.random() - 0.5) * 0.4, life, ss, ss * 0.5, pal, o);
      } else {
        o.tile = tile === 'rune' ? GLOW_TILE.rune : tile === 'shard' ? GLOW_TILE.shard : GLOW_TILE.soft;
        o.alpha = opt.alpha ?? 0.9;
        o.drag = 0.6;
        o.spin = (Math.random() - 0.5) * 3;
        o.fadeIn = 0.15;
        const ss = (opt.size ?? 0.34) * (0.7 + Math.random() * 0.6);
        p.emit(KIND.GLOW, px, py, pz, 0, vy, 0, life, ss, ss * 0.55, pal, o);
      }
    }
  }

  /** 決まった向き（nx,ny,nz）へ飛ぶ火花。spread：向きのばらつき（0〜1） */
  function sparks(x, y, z, nx, ny, nz, color, n, speed = 8, spread = 0.35, opt = null) {
    const pal = opt?.pal ?? fxStyle(color).pal;
    const p = P();
    for (let i = 0; i < n; i++) {
      randDir(dir, 0);
      const sp = speed * (0.6 + Math.random() * 0.7);
      o.reset();
      o.drag = opt?.drag ?? 2.5;
      o.acc = opt?.acc ?? -9;
      o.stretch = opt?.stretch ?? 0.045;
      o.flicker = 0.4;
      o.delay = opt?.delay ?? 0;
      const ss = (opt?.size ?? 0.055) * (0.7 + Math.random() * 0.6);
      p.emit(KIND.SPARK, x, y, z, (nx + dir[0] * spread) * sp, (ny + dir[1] * spread) * sp, (nz + dir[2] * spread) * sp,
        (opt?.life ?? 0.35) * (0.6 + Math.random() * 0.8), ss, ss * 0.6, pal, o);
    }
  }

  /** 煙のかたまり（pal：粒の色の組。灰色の煙なら fixedPal で作った組） */
  function smoke(x, y, z, pal, n, size = 0.6, opt = null) {
    if (!isHigh() && !opt?.always) return;
    const p = P();
    for (let i = 0; i < n; i++) {
      randDir(dir, 0.35);
      const sp = (opt?.speed ?? 1.2) * (0.5 + Math.random());
      o.reset();
      o.drag = opt?.drag ?? 2.2;
      o.acc = opt?.acc ?? 0.8;
      o.alpha = (opt?.alpha ?? 0.4) * (0.7 + Math.random() * 0.3);
      o.lit = opt?.lit ?? 0.15;
      o.fadeIn = 0.1;
      o.delay = (opt?.delay ?? 0) + Math.random() * (opt?.spread ?? 0.05);
      p.emit(KIND.SMOKE, x + dir[0] * size * 0.2, y + dir[1] * size * 0.1, z + dir[2] * size * 0.2,
        dir[0] * sp + (opt?.vx ?? 0), Math.abs(dir[1]) * sp * 0.5 + (opt?.vy ?? 0.3), dir[2] * sp + (opt?.vz ?? 0),
        (opt?.life ?? 0.9) * (0.75 + Math.random() * 0.5), size * 0.45, size * (1.1 + Math.random() * 0.5), pal, o);
    }
  }

  return { flash, groundRing, groundGlow, motes, sparks, smoke, accent };
}

/** 時間あたりの数で出す（毎フレームの確率ではなく rate x dt をためる）。st：{ acc } を持つ入れ物。戻り値は今回出す数 */
export function dueCount(st, rate, dt) {
  st.acc = (st.acc || 0) + rate * dt;
  const n = Math.floor(st.acc);
  st.acc -= n;
  return n;
}
