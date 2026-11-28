// 味方の技エフェクト（見た目だけ）。jobs.js・player.js・combat.js から呼ぶ
//   slash 扇の斬撃 / swing 通常攻撃の軌跡 / spin 回転斬り / dash 突進の残像 / slam 着地・叩きつけ
//   beam 光線 / powerUp 自分を強化 / pillar 大きな光の柱 / curse ボスにかかる紋 / summon 召喚陣
//   blink 瞬間移動 / execute とどめの十字斬り / hit 当たったときの光 / zoneAdded メテオ・矢の雨・落雷
//   バフ中の味方の足元には、効果の種類ごとの模様の輪が出る（update で自動。src/effects/kit_buff.js）
// 部品の中身は src/effects/kit_*.js（斬撃・柱・筋・陣・光線＝kit_prims.js、粒の小さな演出＝kit_burst.js、材質＝kit_shader.js）
// 数値は src/data/skillfx.js
import * as THREE from 'three';
import { DUR, HIT, BUFF_COLOR, BUFF_IGNORE } from './data/skillfx.js';
import { skillParticles } from './effects/skill_particles.js';
import { skillDecals } from './effects/skill_decals.js';
import { createExplosionFx } from './effects/skill_explosion.js';
import { createHitFx } from './effects/skill_hit.js';
import { createCastFx } from './effects/skill_cast.js';
import { createBurstKit } from './effects/kit_burst.js';
import { createKitPrims } from './effects/kit_prims.js';
import { createBuffFx, makeVignette, vignetteOpacity, setOpacity } from './effects/kit_buff.js';
import { createZoneMarks } from './effects/kit_zone.js';
import { createGunKit } from './effects/kit_gun.js';
import { fxStyle } from './effects/skill_style.js';
import { isHigh } from './quality.js';
import { WEAPONS } from './weaponmodel.js';
import { createSkillFxB } from './skillfx_b.js';
import { createSkillFxC } from './skillfx_c.js';
import { createSkillFxD } from './skillfx_d.js';
import { createSkillFxE } from './skillfx_e.js';
import { createSkillFxF } from './skillfx_f.js';
import { createSkillFxG } from './skillfx_g.js';
import { createSkillVis } from './skillvis.js';

/** 叩きつけで跳ねる土のかけらの色（暗い色なので core の粒が「陰の付く破片」にする） */
const DEBRIS = 0x4e4035;

export function createSkillFx(game) {
  const root = new THREE.Group();
  game.scene.add(root);
  const fxs = []; // { t, dur, tick(k, dt), obj, mats, onEnd }
  // 粒（炎・煙・火の粉・光）と地面の跡は GPU でまとめて描く（src/effects/skill_particles.js・skill_decals.js）。模様は起動時に1回だけ作る
  const particles = skillParticles(game.scene);
  const decals = skillDecals(game.scene);

  /** エフェクトを1つ足す。tick(k, dt) は 0→1 で呼ばれる。obj は消すときに外す。onEnd：消えたとき（clear でも）に1回 */
  function add(obj, dur, tick, mats, onEnd = null) {
    obj.traverse((o) => {
      o.frustumCulled = false;
      o.renderOrder = 3;
    });
    root.add(obj);
    const f = { t: 0, dur, tick, obj, mats, onEnd };
    fxs.push(f);
    tick(0, 0);
    return f;
  }
  const mesh = (g, m) => new THREE.Mesh(g, m);

  const kit = createBurstKit(game); // 粒でできた小さな演出（光・地面の輪・昇る粒・火花・煙）
  const { slash, column, sigil, streak, beam } = createKitPrims({ game, add, mesh, kit });

  /**
   * 着地・叩きつけ：衝撃の輪（敵の衝撃と同じ部品）と、地面のひび割れ（割れ目から光が漏れて冷める）・照り返し・土ぼこり・跳ねる破片・地面の光の輪。
   * delay 秒後に出すこともできる。mark：地面の跡（'crack' ひび割れ／'scorch' 焦げ跡／'frost' 霜／'none' 跡なし）
   */
  function slam(x, z, r, color, delay = 0, mark = 'crack') {
    if (delay > 0) {
      add(new THREE.Group(), delay, (k) => {
        if (k >= 1) slam(x, z, r, color, 0, mark);
      }, []);
      return;
    }
    game.enemyFx?.impact(x, z, r, color, 'default');
    if (mark === 'none') return;
    const earthy = fxStyle(color).el === 'dust'; // 土・鉄の色は光らせすぎない
    X.groundMark(mark, x, z, r * 0.9, color, DUR.crack);
    X.groundLight(x, z, r * 1.3, color, 0.14, earthy ? 0.3 : 0.7);
    kit.groundRing(x, z, r * 0.95, color, 0.4, earthy ? 0.3 : 0.5);
    if (mark === 'crack') {
      X.dust(x, z, r, Math.round(Math.min(12, 5 + r)));
      game.fx?.burst?.(x, 0.25, z, DEBRIS, Math.round(Math.min(14, 5 + r * 1.6)), { speed: 2.5 + r * 0.6, up: 4.5 + r * 0.6, life: 0.8, size: 0.12, grav: 16 });
    }
  }

  /** 瞬間移動の出入り口：体の高さの光、地面の輪、細く昇る光の粒 */
  function warpAt(x, z, color) {
    kit.flash(x, 1.1, z, color, 2.6, 0.3, { rays: 2, sparks: 0.5, accent: 0.6 });
    kit.groundRing(x, z, 1.3, color, 0.35, 0.65);
    kit.motes(x, z, 0.6, color, isHigh() ? 10 : 4, { tile: 'spark', rise: 3.2, life: 0.5, spread: 0.12, size: 0.08 });
  }

  // ---------------- メテオ・矢の雨・落雷の地面の印（src/effects/kit_zone.js） ----------------
  const zones = createZoneMarks({ root, mesh, hidesColumn: (id) => V.hidesColumn(id) });

  // ---------------- バフ中の足元の輪（src/effects/kit_buff.js） ----------------
  const buffs = createBuffFx({ game, root, kit }, BUFF_COLOR, BUFF_IGNORE);

  // ---------------- 影分身中の紫の縁（画面の縁のやわらかい光） ----------------
  let cloneFrame = null;
  let frameT = 0;
  function updateCloneFrame(dt) {
    if (typeof document === 'undefined') return;
    const me = game.me?.();
    const b = me?.alive ? me.buffs?.clone : null;
    if (!b && !cloneFrame) return;
    if (!cloneFrame) cloneFrame = makeVignette('179,136,255');
    frameT += dt;
    setOpacity(cloneFrame, vignetteOpacity(!!(b && b.t > 0), b?.t ?? 0, frameT));
  }

  const X = createExplosionFx({ game, column }); // 爆発・地面の跡・土ぼこり（src/effects/skill_explosion.js）
  const hitFx = createHitFx(game, HIT); // 当たったときの光（src/effects/skill_hit.js）
  const castKit = createCastFx({ game, add, mesh }); // 詠唱の光と足元の魔法陣（src/effects/skill_cast.js）
  const gun = createGunKit({ game, kit, add, streak }); // 銃の技の銃口の火・煙・薬莢・照準の光・弾の雨・弾道（src/effects/kit_gun.js）
  const explosion = (x, z, r, color, big = false) => X.explosion(x, z, r, color, big, slam);
  const B = createSkillFxB({ game, root, add, mesh, column, sigil, streak, slash, slam, explosion });
  const Cx = createSkillFxC({ game, root, add, mesh, column, slash, streak });
  const D = createSkillFxD({ game, root, add, mesh });
  const E = createSkillFxE({ game, root, add, mesh, slash, streak, column });
  const F = createSkillFxF({ game, root, add, mesh });
  const G = createSkillFxG({ game, root, add, mesh, slash, column, slam });
  const V = createSkillVis({ game, add, mesh, slash, column, slam, streak, kit, gun }); // レシピで出す演出（data/skillvis.js）

  return {
    ...B,
    ...Cx,
    ...D,
    ...E,
    ...F,
    ...G,
    /** 技を使った瞬間（jobs.js の run から。全員の画面で）。レシピがあれば出す */
    skillCast(p, sk, d) {
      V.cast(p, sk, d);
    },
    /** ほかの人の周囲攻撃（1回ごとの処理は自分の画面でしか進まない）：レシピの1回ごとを時間どおりに出す */
    visTicks(p, sk, windup = 0) {
      if (!V.hasTick(sk.id)) return false;
      const ticks = sk.ticks || 1;
      for (let n = 1; n <= ticks; n++) setTimeout(() => V.tick(p, sk, n, ticks), (windup + (n - 1) * (sk.every || 0.2)) * 1000);
      return true;
    },
    /** 時間差の一撃が落ちた */
    strikeHit(z) {
      D.strikeHit(z);
      V.land(z);
    },
    /** 跳ぶ技の着地 */
    leapLand(p, sk) {
      F.leapLand(p, sk);
      V.landing(p, sk);
    },
    /** 自分強化の技ごとの見た目。true を返すと、いつもの光の柱は出さない */
    selfBuffFx(p, sk) {
      if (sk.id === 'enchant') E.enchantFx(p);
      if (sk.id === 'dragonform') {
        F.dragonFormFx(p, sk); // 空から雷 → 赤い竜に変身
        return true;
      }
      return D.selfBuffFx(p, sk);
    },
    /** 扇の技（竜の息吹は前へ吐き出す炎） */
    coneFx(p, yaw, sk) {
      if (sk.id === 'breath') F.breath(p, sk);
      else Cx.coneFx(p, yaw, sk);
    },
    /** 周囲攻撃の始まり（結界の衝撃はバリアを張る） */
    burstStart(p, sk) {
      if (sk.id === 'wardburst') D.wardStart(p, sk);
      else if (sk.id === 'firewhirl') F.fireWhirl(p, (sk.ticks || 1) * (sk.every || 0.2) + 0.8); // 炎の竜巻
      else if (sk.id === 'bigbang') return;
      else if (sk.id === 'holysmite') G.smiteStart(p, sk); // 振りかぶる
      else if (sk.id === 'chainstorm') G.stormStart(p, sk); // 鎖が高速で回る
      else Cx.burstStart(p, sk);
    },
    /** 周囲攻撃の1回ごと（結界の衝撃はバリアが砕ける） */
    burstTick(p, sk, n, ticks) {
      if (sk.id === 'wardburst') D.wardShatter(p, sk);
      else if (sk.id === 'bigbang') F.bigBang(p, sk); // 手品の大爆発（派手に）
      else if (sk.id === 'holysmite') G.smiteHit(p, sk); // 聖なる縦斬り
      else if (sk.id === 'chainstorm') G.stormTick(p, sk, n); // ×字の高速斬り
      else if (!V.tick(p, sk, n, ticks)) Cx.burstTick(p, sk, n, ticks); // レシピの1回ごと（noSpin ならいつもの輪は出さない）
    },
    teamBuffFx(p, sk) {
      Cx.teamBuffFx(p, sk);
      D.teamBuffD(p, sk);
      if (sk.id === 'divineshield') G.divineFx(p, sk); // 天使の翼・大きな盾・羽マークの金の輪
      if (sk.id === 'ovation') B.songRing(p.pos.x, p.pos.z, 12, 0xf48fb1, 'hype'); // 大道芸の全員強化は吟遊詩人の楽譜の輪
    },
    slash(x, z, yaw, range, arc, color, o) {
      slash(x, z, yaw, range, arc, color, o);
    },
    /** 通常攻撃の剣の軌跡。combo：何段目、last：最後の段（縦斬り） */
    swing(p, combo, last, range, arc, color) {
      const style = WEAPONS[p.jobId]?.style;
      if (style === 'thrust' || style === 'fist2') {
        B.thrust(p, last, range, color, style === 'fist2'); // 槍・拳は前への突き
        return;
      }
      const roll = last ? Math.PI / 2 * 0.9 : combo % 2 ? -0.5 : 0.5;
      slash(p.pos.x, p.pos.z, p.yaw, range * 0.95, Math.min(arc, 2.4), color, { y: 1.15, roll, dur: DUR.swing, sweep: combo % 2 ? -0.9 : 0.9 });
    },
    /** 回転斬り（周囲の範囲攻撃） */
    spin(x, z, r, color) {
      slash(x, z, Math.random() * 6, r, Math.PI * 2, color, { y: 0.95, dur: DUR.spin, sweep: 2.5 });
      slash(x, z, Math.random() * 6, r * 0.8, Math.PI * 2, color, { y: 1.35, dur: DUR.spin, sweep: -2.5 });
      game.enemyFx?.impact(x, z, r, color, 'default');
    },
    /** 突進：出発点から dist 先まで残像の筋 */
    dash(p, yaw, dist, width, color) {
      const x0 = p.pos.x;
      const z0 = p.pos.z;
      streak(x0, z0, x0 + Math.sin(yaw) * dist, z0 + Math.cos(yaw) * dist, Math.max(0.8, width * 1.2), color, DUR.dash);
      streak(x0, z0, x0 + Math.sin(yaw) * dist, z0 + Math.cos(yaw) * dist, 0.25, 0xffffff, DUR.dash * 0.8, 1.5, { flash: false });
    },
    slam,
    /** 光線：(x,z) から yaw 向きへ。壁で止まる */
    beam(x, z, yaw, len, width, color) {
      beam(x, z, yaw, len, width, color, DUR.beam);
    },
    /** 自分を強化：足元から光の柱 */
    powerUp(p, color, big = false) {
      column(p.pos.x, p.pos.z, big ? 1.4 : 0.95, big ? 4 : 2.8, color, DUR.powerUp, p);
    },
    /** 大きな光の柱（女神の祈り・全員蘇生など） */
    pillar(x, z, color, r = 1.8) {
      column(x, z, r, 14, color, DUR.pillar, null, 0.95);
      kit.flash(x, 1.2, z, color, r * 3, 0.45);
    },
    /** ボスにかかる紋（弱体化・時間停止・印）：足元の陣と影のたまり、頭の上の陣、陣から昇る文字の印 */
    curse(target, color) {
      const r = (target.radius || 1.5) + 1.8;
      sigil(target.pos.x, target.pos.z, r, color, DUR.curse, target, true);
      kit.flash(target.pos.x, (target.hpY ?? 2.5) * 0.6, target.pos.z, color, Math.min(6, 2.5 + r * 0.5), 0.3, { rays: 2, sparks: 0.5 });
      kit.motes(target.pos.x, target.pos.z, r * 0.7, color, isHigh() ? 14 : 5, { tile: 'rune', rise: 1.4, life: 1.1, spread: 0.8, size: 0.32 });
    },
    /** 召喚陣 */
    summon(x, z, color) {
      sigil(x, z, 2, color, DUR.summon);
      column(x, z, 1.1, 3, color, DUR.summon * 0.8);
    },
    /** 瞬間移動：出発点で消え（光と輪と昇る粒）、到着点に現れ、間に筋 */
    blink(x0, z0, x1, z1, color) {
      warpAt(x0, z0, color);
      warpAt(x1, z1, color);
      streak(x0, z0, x1, z1, 0.5, color, 0.35, 1.2);
    },
    /** とどめの一撃：相手の上で大きく交差する斬撃 */
    execute(p, target, color) {
      const yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
      const y = (target.hpY || 2.5) * 0.55;
      const bx = target.pos.x - Math.sin(yaw) * 2;
      const bz = target.pos.z - Math.cos(yaw) * 2;
      slash(bx, bz, yaw, 4.5, 1.6, color, { y, roll: 0.9, dur: 0.45, sweep: 1.2 });
      slash(bx, bz, yaw, 4.5, 1.6, color, { y, roll: -0.9, dur: 0.45, sweep: -1.2 });
    },
    /** 当たったときの光。from（撃った人）があれば、相手の体の手前（その人の側）に出す（src/effects/skill_hit.js） */
    hit(target, color, crit, from = null) {
      hitFx(target, color, crit, from);
    },
    /** 詠唱の光と足元の魔法陣（レシピの castfx から。src/effects/skill_cast.js）。o：{ color, r, dur, sigil, yaw } */
    castFx(p, o) {
      castKit.castFx(p, o);
    },
    /** 光（レシピの flash と同じ部品。粒でできた星と光の筋）。ほかの演出からも使える */
    glint(x, y, z, color, size = 3, dur = 0.3) {
      kit.flash(x, y, z, color, size, dur);
    },
    /** メテオ・矢の雨・落雷（auras.js の zoneAdded から回ってくる） */
    zoneAdded(z) {
      if (z.kind === 'meteor' || z.kind === 'arrowrain' || z.kind === 'strike') zones.add(z);
      if (z.skill === 'thunder' || z.skill === 'tempest') D.crackle(z); // 魔法陣にイナヅマが走る
      if (z.skill === 'starfall' || z.skill === 'meteorshower') E.meteors(z); // 光る隕石が降る
      else if (z.kind === 'trap') Cx.trapFx(z); // トラバサミ・地雷
      V.zone(z); // レシピの見た目（爆撃・槍の雨・時限爆弾など）
    },
    /** 置いたエリア（auras.js から。field・totem・aegis）にレシピの見た目を足す */
    zoneVis(z) {
      V.zone(z);
    },

    update(dt) {
      particles.update(dt);
      decals.update(dt);
      for (let i = fxs.length - 1; i >= 0; i--) {
        const f = fxs[i];
        f.t += dt;
        let k = Math.min(1, f.t / f.dur);
        if (f.tick(k, dt) === 'done') k = 1; // tick が 'done' を返したら早めに終わる（入れ替わりのハートなど）
        if (k >= 1) {
          root.remove(f.obj);
          f.mats.forEach((m) => m.dispose());
          fxs.splice(i, 1);
          f.onEnd?.();
        }
      }
      zones.update(dt);
      Cx.updateTraps(dt);
      buffs.update(dt);
      updateCloneFrame(dt);
      D.updateD(dt);
      V.update(dt);
      F.updateF(dt);
    },

    clear() {
      for (const f of fxs) {
        root.remove(f.obj);
        f.mats.forEach((m) => m.dispose());
        f.onEnd?.();
      }
      fxs.length = 0;
      particles.clear();
      decals.clear();
      buffs.clear();
      F.dragonForm.clear(); // 竜化を解く
    },
  };
}
