// 技の演出をレシピ（data/skillvis.js）から組み立てて出す。鎖鎌使いより後の職業の技と、前からの職業の技の上乗せはこれで動く
//   cast(p, sk, d) … 技を使った瞬間（jobs.js の run から。全員の画面で）
//   tick(p, sk, n, ticks) … 周囲攻撃の1回ごと / zone(z) … 置いたエリア・時間差の一撃の見た目
//   frames … バフ中の画面の縁の光（自分にかかっているバフ。effects/kit_buff.js の makeVignette）
// 部品：skillvis_kit.js（光・回るマーク・膜・投げる物・落ちてくる物）、effects/kit_gun.js（銃口の火・硝煙・照準の光・弾の雨）、
//       effects/kit_burst.js（地面の光の輪・昇る粒・火花・煙）、effects/kit_zoneloop.js（エリアで出し続けるマーク）
import * as THREE from 'three';
import { starTexture, glyphTexture, shieldIconTexture, coinIconTexture, wingIconTexture } from './fxtex.js';
import { SKILL_VIS, BUFF_FRAMES } from './data/skillvis.js';
import { createVisKit } from './skillvis_kit.js';
import { createZoneLoops } from './effects/kit_zoneloop.js';
import { makeVignette, vignetteOpacity, setOpacity } from './effects/kit_buff.js';
import { fxStyle, fixedPal } from './effects/skill_style.js';

const later = (sec, fn) => (sec > 0 ? setTimeout(fn, sec * 1000) : fn());
const grayPal = () => fixedPal('gunsmoke', 0xffffff, 0xc9c2b8, 0x77716a, 0x9b958d);
/** burst に属性の味付けを足す属性（炎・血・土は火花で足りるので足さない） */
const ACCENT_EL = new Set(['ice', 'electric', 'holy', 'nature', 'arcane', 'dark', 'poison']);

export function createSkillVis({ game, add, mesh, slash, column, slam, streak, kit, gun }) {
  const fx = () => game.skillFx;

  // ---------------- 場所 ----------------
  function nearestBoss(p, max = 30) {
    let best = null;
    let bd = max;
    for (const b of game.bosses || []) {
      if (!b.alive || b.active === false) continue;
      const d = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  /** at：self（足元）/ front（前 dist m）/ target（一番近いボス。いなければ前）/ aim（狙った場所） */
  function where(c, at = 'self', dist = 2.5) {
    const { p, d } = c;
    const yaw = c.yaw;
    if (at === 'target') {
      const b = c.target || nearestBoss(p);
      if (b) return { x: b.pos.x, z: b.pos.z, y: Math.min(2.6, (b.hpY ?? 2.5) * 0.55), obj: b };
      if (d?.bx !== undefined) return { x: d.bx, z: d.bz, y: 1.3 }; // 技が狙ったボス（まだ起きていなくても弾はそこへ飛ぶ）
      at = 'front';
      dist = 6;
    }
    if (at === 'aim' && d?.tx !== undefined) return { x: d.tx, z: d.tz, y: 1 };
    if (at === 'front') {
      const side = c.side ?? 0; // 横へのずれ（m。正で画面の右）
      return { x: p.pos.x + Math.sin(yaw) * dist - Math.cos(yaw) * side, z: p.pos.z + Math.cos(yaw) * dist + Math.sin(yaw) * side, y: 1.2 };
    }
    return { x: p.pos.x, z: p.pos.z, y: 1.2 };
  }

  const { flash, orbit, scatter, dome, net, lob, fallers } = createVisKit({ game, add, mesh, where, nearestBoss, kit });
  const loops = createZoneLoops({ game, add });

  // ---------------- レシピを実行 ----------------
  function step(c, s) {
    const [type, o = {}] = s;
    if (typeof o.at === 'number' && o.at > 0) return later(o.at, () => step(c, [type, { ...o, at: 0 }])); // at：何秒後に出すか
    const { p } = c;
    if (o.side !== undefined) c = { ...c, side: o.side }; // front の横ずれ
    const col = o.color ?? c.sk.color ?? 0xffffff;
    switch (type) {
      case 'vm':
        p.vmAnim = { kind: o.kind, t: 0, dur: o.dur ?? 0.5, ...(o.extra || {}) };
        break;
      case 'slash': {
        const yaw = c.yaw + (o.yawOff ?? 0);
        const r = o.r ?? c.sk.range ?? c.sk.radius ?? 3.5;
        if (o.white !== false) slash(p.pos.x, p.pos.z, yaw, r * 0.92, o.arc ?? 2.4, 0xffffff, { y: o.y ?? 1.2, roll: o.roll ?? 0, dur: (o.dur ?? 0.3) * 0.85, sweep: o.sweep ?? 1 });
        slash(p.pos.x, p.pos.z, yaw, r, o.arc ?? 2.4, col, { y: o.y ?? 1.2, roll: o.roll ?? 0, dur: o.dur ?? 0.3, sweep: o.sweep ?? 1 });
        break;
      }
      case 'ring': {
        const w = where(c, o.where ?? 'self', o.dist);
        const rr = o.r ?? c.sk.radius ?? 8;
        fx().iconRing?.(o.where && o.where !== 'self' ? { pos: { x: w.x, z: w.z } } : p, rr, col, o.tex === 'shield' ? shieldIconTexture() : o.tex === 'coin' ? coinIconTexture() : o.tex === 'wing' ? wingIconTexture() : o.glyph ? glyphTexture(o.glyph) : starTexture(), o.n ?? 10, o.dur ?? 1.2, o.rise ?? 0.5);
        // 効く範囲を地面に知らせる光の輪（広がって消える）
        if (rr >= 3) kit.groundRing(w.x, w.z, rr, col, 0.55, 0.45);
        break;
      }
      case 'song':
        fx().songRing?.(p.pos.x, p.pos.z, o.r ?? c.sk.radius ?? 10, col, o.mood ?? 'hype');
        break;
      case 'scatter':
        scatter(c, { ...o, r: o.r ?? c.sk.radius });
        break;
      case 'explode': {
        const n = o.n ?? 1;
        for (let i = 0; i < n; i++) {
          later((o.gap ?? 0.1) * i, () => {
            const w = where(c, o.where ?? 'self', o.dist);
            const a = Math.random() * Math.PI * 2;
            const sp = n > 1 ? (o.spread ?? 2) * Math.random() : 0;
            fx().explosion?.(w.x + Math.sin(a) * sp, w.z + Math.cos(a) * sp, o.r ?? 2.5, col, !!o.big);
          });
        }
        break;
      }
      case 'bolt': {
        const n = o.n ?? 1;
        for (let i = 0; i < n; i++) {
          later((o.gap ?? 0.07) * i, () => {
            const w = where(c, o.where ?? 'target');
            const a = Math.random() * Math.PI * 2;
            const sp = n > 1 ? (o.spread ?? 2.5) * Math.random() : 0;
            fx().bolt?.(w.x + Math.sin(a) * sp, w.z + Math.cos(a) * sp, col, o.size ?? 1, o.core ?? 0xffffff);
          });
        }
        break;
      }
      case 'column': {
        const w = where(c, o.where ?? 'self', o.dist);
        column(w.x, w.z, o.r ?? 1.2, o.h ?? 5, col, o.dur ?? 0.6, o.where === 'self' || !o.where ? p : null, o.opacity ?? 0.6);
        break;
      }
      case 'slam': {
        const w = where(c, o.where ?? 'self', o.dist);
        slam(w.x, w.z, o.r ?? c.sk.radius ?? 3, col);
        break;
      }
      case 'flash': {
        const w = where(c, o.where ?? 'self', o.dist);
        flash(w.x, o.y ?? w.y ?? 1.2, w.z, col, o.size ?? 4, o.dur ?? 0.35);
        break;
      }
      case 'streak': {
        const w = where(c, o.where ?? 'target', o.dist);
        streak(p.pos.x, p.pos.z, w.x, w.z, o.w ?? 0.7, col, o.dur ?? 0.3, o.y ?? 1.3);
        break;
      }
      case 'orbit': {
        const w = o.where === 'target' ? where(c, 'target').obj : p;
        if (w) orbit(w, { ...o, color: col, dur: o.dur ?? c.sk.dur ?? 3 });
        break;
      }
      case 'dome':
        dome(p, { ...o, color: col, r: o.r ?? 2, dur: o.dur ?? 1 });
        break;
      case 'burst': {
        const w = where(c, o.where ?? 'self', o.dist);
        const y = o.y ?? w.y ?? 1.2;
        game.fx?.burst?.(w.x, y, w.z, col, o.n ?? 30, { speed: o.speed ?? 7, up: o.up ?? 4, life: o.life ?? 0.6, size: o.size ?? 0.16 });
        // 色が属性を言うときは味付け（氷のかけら・雷のはぜ・聖の昇る光・魔の文字・闇と毒の煙）。炎・土は火花だけで足りる
        const st = fxStyle(col);
        if (ACCENT_EL.has(st.el)) kit.accent(st.el, w.x, y, w.z, Math.min(5, 1.5 + (o.n ?? 30) * 0.06), st.pal, 0.8);
        break;
      }
      case 'shake':
        game.fx?.shake?.(o.amt ?? 0.4);
        break;
      case 'confetti': {
        const w = where(c, o.where ?? 'self');
        fx().confetti?.(w.x, w.z, o.n ?? 80, o.h ?? 3, o.spread ?? 5);
        break;
      }
      case 'fire':
        fx().breath?.(p, { range: o.range ?? c.sk.range ?? 6, arc: o.arc ?? c.sk.arc ?? 1.2 });
        break;
      case 'bind': {
        const b = where(c, 'target').obj;
        if (b) fx().chainBind?.(p, b, o.dur ?? 4);
        break;
      }
      case 'net':
        net(c, { ...o, dur: o.dur ?? 4 });
        break;
      case 'skulls': {
        const b = where(c, 'target').obj;
        if (b) fx().skullSwarm?.(b, col);
        break;
      }
      case 'drain': {
        const b = where(c, 'target').obj;
        if (b) fx().drainWind?.(p, b, col);
        break;
      }
      case 'lob':
        lob(c, { ...o, color: col });
        break;
      case 'pillar': {
        const w = where(c, o.where ?? 'target', o.dist);
        column(w.x, w.z, o.r ?? 1.5, o.h ?? 9, col, o.dur ?? 0.5, null, 0.85);
        flash(w.x, 1, w.z, col, o.size ?? 6, 0.4);
        kit.groundRing(w.x, w.z, (o.r ?? 1.5) * 2.2, col, 0.5, 0.6);
        break;
      }
      case 'clock': {
        const b = where(c, 'target').obj;
        if (b) fx().clock?.(b, o.dur ?? 4, o.mode ?? 'slow');
        break;
      }
      case 'suck': {
        // まわりから吸い込む渦（dur 秒）
        const w = where(c, o.where ?? 'self');
        loops.loop({ fake: true, x: w.x, z: w.z, r: o.r ?? c.sk.radius ?? 5, t: o.dur ?? 1, color: col }, { type: 'swirl', every: o.every ?? 0.03, turn: o.turn ?? 3, life: o.life ?? 0.6, size: o.size ?? 0.5, y: 1.2, out: !!o.out });
        break;
      }
      case 'shieldwall':
        fx().shieldWall?.(p, o.dur ?? c.sk.dur ?? 1, col);
        break;
      case 'castfx': // 詠唱：杖・手の先の閃光と、足元に一瞬広がる魔法陣（src/effects/skill_cast.js）
        fx().castFx?.(p, { color: col, r: o.r, dur: o.dur, sigil: o.sigil, yaw: c.yaw, reach: o.reach, y: o.y });
        break;
      case 'akimbo':
        p.akimboT = o.dur ?? 4; // 左手にも同じ武器（viewmodel.js）
        break;
      case 'rewind':
        if (p === game.me?.()) fx().rewindScreen?.();
        break;
      case 'whiteout':
        if (p === game.me?.()) {
          // 画面が光る：縁ほど濃く、まん中は薄い（光っている間も相手と予兆が見える）
          const el = document.createElement('div');
          const mask = 'radial-gradient(ellipse 72% 68% at 50% 52%,rgba(0,0,0,.38) 0%,rgba(0,0,0,.55) 45%,#000 100%)';
          el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:6;background:${o.css ?? '#fff'};opacity:0;-webkit-mask-image:${mask};mask-image:${mask}`;
          document.body.appendChild(el);
          add(new THREE.Group(), o.dur ?? 0.35, (k) => {
            el.style.opacity = ((k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8) * (o.max ?? 0.8)).toFixed(2);
            if (k >= 1) el.remove();
          }, [], () => el.remove());
        }
        break;
      // ---- 銃の部品（effects/kit_gun.js） ----
      case 'muzzle': // 銃口の火（n・every で連射、dual で左右交互、casing 薬莢、smoke 煙）。color を省くと火薬の色
        gun.muzzle(p, { ...o, yaw: c.yaw, color: o.color });
        break;
      case 'gunsmoke': // 撃ったあとの硝煙
        gun.gunsmoke(p, { ...o, yaw: c.yaw });
        break;
      case 'glint': { // 照準・溜めの光。where があればその場所（ボスの頭の上など）
        if (o.where) {
          const w = where(c, o.where, o.dist);
          gun.glintAt(w.x, o.y ?? (w.obj ? (w.obj.hpY ?? 2.5) * 0.8 : w.y), w.z, col, o.size ?? 2, o.dur ?? 0.45);
        } else gun.glint(p, { ...o, yaw: c.yaw, color: col });
        break;
      }
      case 'tracers': { // 弾の雨（空から斜めに降る曳光弾）。color を省くと火薬の色
        const w = where(c, o.where ?? 'target', o.dist);
        gun.tracers(w.x, w.z, o.r ?? 3, o.color ?? null, o.n ?? 12, o.dur ?? 0.6, o);
        break;
      }
      case 'tracer': { // 狙撃の弾道（銃口から相手まで光の線と、残る弾道の煙）
        const w = where(c, o.where ?? 'target', o.dist ?? 14);
        gun.tracer(p, w.x, w.z, o.color ?? null, { ...o, yaw: c.yaw });
        break;
      }
      // ---- 粒の小さな演出（effects/kit_burst.js） ----
      case 'shock': { // 地面に広がる光の輪
        const w = where(c, o.where ?? 'self', o.dist);
        kit.groundRing(w.x, w.z, o.r ?? c.sk.radius ?? 3, col, o.dur ?? 0.45, o.alpha ?? 0.65);
        break;
      }
      case 'glow': { // 地面のやわらかい光
        const w = where(c, o.where ?? 'self', o.dist);
        kit.groundGlow(w.x, w.z, o.r ?? 2, col, o.dur ?? 0.6, o.alpha ?? 0.5);
        break;
      }
      case 'motes': { // 昇る光の粒（tile：rune 文字の印 / spark 火の粉 / soft 光 / shard かけら）
        const w = where(c, o.where ?? 'self', o.dist);
        kit.motes(w.x, w.z, o.r ?? 1.2, col, o.n ?? 14, { tile: o.tile, rise: o.rise, life: o.life, spread: o.spread ?? 0.4, size: o.size, y: o.y });
        break;
      }
      case 'sparks': { // 前（up で上）へ飛ぶ火花
        const w = where(c, o.where ?? 'front', o.dist ?? 1.2);
        const up = o.up ?? 0.3;
        kit.sparks(w.x, o.y ?? w.y, w.z, Math.sin(c.yaw) * (o.fwd ?? 1), up, Math.cos(c.yaw) * (o.fwd ?? 1), col, o.n ?? 12, o.speed ?? 9, o.spread ?? 0.5, { life: o.life ?? 0.4 });
        break;
      }
      case 'smoke': { // 煙（gray：灰色の煙、ほかは技の色の煙）
        const w = where(c, o.where ?? 'self', o.dist);
        kit.smoke(w.x, o.y ?? 0.4, w.z, o.gray ? grayPal() : fxStyle(col).pal, o.n ?? 6, o.size ?? 1.2, { alpha: o.alpha ?? 0.4, speed: o.speed ?? 1.5, vy: o.vy ?? 0.6, life: o.life ?? 1.2, spread: o.spread ?? 0.15 });
        break;
      }
      default:
        break;
    }
  }

  // ---------------- 画面の縁（バフ中） ----------------
  let frameT = 0;
  const frameEls = {};
  function updateFrames(dt) {
    if (typeof document === 'undefined') return;
    frameT += dt;
    const me = game.me?.();
    for (const buff in BUFF_FRAMES) {
      const b = me?.alive ? me.buffs?.[buff] : null;
      if (!b && !frameEls[buff]) continue;
      let el = frameEls[buff];
      if (!el) el = frameEls[buff] = makeVignette(BUFF_FRAMES[buff]);
      setOpacity(el, vignetteOpacity(!!(b && b.t > 0), b?.t ?? 0, frameT));
    }
  }

  return {
    has: (id) => !!SKILL_VIS[id],
    hasTick: (id) => !!SKILL_VIS[id]?.tick,
    /** 技を使った瞬間 */
    cast(p, sk, d) {
      const R = SKILL_VIS[sk?.id];
      if (!R?.cast) return;
      // 自動で狙う技は、弾と同じくボスの方へ向けて出す（銃口の火・弾道）
      const yaw = sk.aim && d?.bx !== undefined ? Math.atan2(d.bx - p.pos.x, d.bz - p.pos.z) : d?.yaw ?? p.yaw;
      const c = { p, sk, d, yaw };
      for (const s of R.cast) step(c, s);
    },
    /** 周囲攻撃の1回ごと。true を返すと、いつもの輪は出さない */
    tick(p, sk, n, ticks) {
      const R = SKILL_VIS[sk?.id];
      if (!R?.tick) return false;
      const c = { p, sk, yaw: p.yaw, n, ticks };
      const list = typeof R.tick === 'function' ? R.tick(n, ticks) : R.tick;
      for (const s of list) step(c, s);
      return !!R.noSpin;
    },
    /** エリア・時間差の一撃の見た目 */
    zone(z) {
      const R = SKILL_VIS[z.skill];
      if (!R?.zone) return;
      if (R.zone.fall) fallers(z, R.zone.fall);
      if (R.zone.loop) for (const o of [].concat(R.zone.loop)) loops.loop(z, o);
    },
    /** 時間差の一撃が落ちた（レシピの land） */
    land(z) {
      const R = SKILL_VIS[z.skill];
      if (!R?.land) return;
      const c = { p: { pos: { x: z.x, z: z.z }, yaw: 0 }, sk: { color: z.color, radius: z.r }, yaw: 0 };
      for (const s of R.land) step(c, s);
    },
    /** 跳ぶ技の着地（レシピの landing） */
    landing(p, sk) {
      const R = SKILL_VIS[sk?.id];
      if (!R?.landing) return;
      const c = { p, sk, yaw: p.yaw };
      for (const s of R.landing) step(c, s);
    },
    /** 時間差の一撃：いつもの柱を出すか */
    hidesColumn: (id) => !!SKILL_VIS[id]?.zone?.fall,
    update(dt) {
      loops.update(dt);
      updateFrames(dt);
    },
  };
}
