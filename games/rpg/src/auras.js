// 回復・強化のオーラとエリアの見た目（範囲がひと目でわかるように）
//   ・いつも出ているオーラ（僧侶・吟遊詩人の特性）… 持ち主の足元についていく
//   ・設置エリア（聖別・お弁当・トーテム・守護結界・氷原・ナパームなど）… jobs.js の addZone から zoneAdded(z) で登録
//   ・範囲回復・範囲強化を使った瞬間の波紋 … jobs.js の ringFx から pulse()
// 当たり判定や効果には関わらない（見た目だけ）。系統と数値は src/data/auras.js、描き方は src/effects/area_*.js
//   1つのエリア = 地面の板（シェーダ）＋縁の光の壁＋粒（GPU の粒に出すだけ）＋置き物（トーテム・ドーム・氷の結晶）＋真ん中のマーク
//   置いた瞬間は縁が広がって光り、消えるときはしぼんで薄れる。残り時間が減ると壁が低くなり、もうすぐ消えるときは点滅する
import * as THREE from 'three';
import { JOBS } from './data/jobs.js';
import { ZONE_STYLE, ZONE_SKILL, WARD_COLOR, PASSIVE_AURAS, PASSIVE_DIM, INSIDE_BOOST, BLINK_BEFORE_END, DEPLOY } from './data/auras.js';
import { emblemTexture } from './auratex.js';
import { floorMeshes, mixColor } from './effects/area_floor.js';
import { zoneEmitter } from './effects/area_emit.js';
import { shieldMaterial, domeGeo } from './effects/area_shield.js';
import { makeTotem, makeLinks, makeCrystals } from './effects/area_props.js';
import { AREA_SHARED } from './effects/area_glsl.js';
import { createPulses } from './effects/area_pulse.js';
import { createPlaced } from './effects/area_placed.js';
import { isHigh, onQualityChange } from './quality.js';
import { quietly } from './effects/core_rng.js';

/** 設置エリアをどの見た目にするか（大きな分け方） */
export function zoneType(z) {
  if (z.kind === 'aegis') return 'ward';
  if (z.heal) return 'heal';
  if (z.kind === 'totem' || z.buff) return 'buff';
  if (z.mult) return 'hazard';
  return 'ward';
}
/** 系統（data/auras.js の ZONE_STYLE のキー）。技ごとの指定が無ければ大きな分け方 */
export function zoneStyle(z) {
  return ZONE_SKILL[z.skill] || zoneType(z);
}

const ease = (k) => 1 - (1 - k) * (1 - k);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * 1つのエリアの見た目を作る。style：ZONE_STYLE のキー、emblem：真ん中のマークを出すか、dim：明るさの倍率（常時オーラは控えめ）
 * kind：設置物の種類（totem ならトーテムの柱、aegis なら光のドーム）
 */
function makeArea(game, parent, { style, color, r, emblem = true, dim = 1, kind = null, seed = 0 }) {
  const st = ZONE_STYLE[style] || ZONE_STYLE.heal;
  const group = quietly(() => new THREE.Group());
  const { floor, wall } = floorMeshes(st, color, r, seed);
  const fu = floor.material.uniforms;
  const wu = wall?.material.uniforms;
  const passive = dim < 1;
  if (passive) {
    fu.uFill.value *= dim;
    fu.uEdge.value *= dim;
    fu.uRim.value *= 0.55 + 0.45 * dim;
    fu.uRuneA.value *= 0.45 + 0.55 * dim;
    fu.uPP.value.z *= dim;
    if (wu) wu.uWallA.value *= dim;
  }
  const wallH = st.wall * (passive ? 0.55 : 1);
  group.add(floor);
  if (wall) group.add(wall);
  // 真ん中に浮かぶマーク
  let sprite = null;
  if (emblem && st.emblem) {
    sprite = quietly(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: emblemTexture(st.emblem), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    sprite.scale.setScalar(Math.min(1.25, 0.55 + r * 0.1));
    sprite.renderOrder = 3;
    group.add(sprite);
  }
  // 置き物
  let dome = null;
  if (st.props === 'dome' && kind === 'aegis') {
    const n = Math.max(12, Math.round((Math.PI * 2 * r) / 0.85));
    const dc = mixColor(new THREE.Color(), st.base, color, st.tint).getHex();
    const dh = mixColor(new THREE.Color(), st.hot, color, st.tint * 0.3).getHex();
    dome = quietly(() => new THREE.Mesh(domeGeo(), shieldMaterial('dome', dc, { hex: n, prism: style === 'mirror' ? 0.6 : 0, fres: 2.2, fill: 0.025, hot: dh })));
    dome.renderOrder = 3;
    dome.frustumCulled = false;
    group.add(dome);
  }
  let crystals = null;
  if (st.props === 'crystals') {
    crystals = makeCrystals(r, seed * 1000);
    group.add(crystals.mesh);
  }
  let totem = null;
  let links = null;
  if (kind === 'totem') {
    totem = makeTotem(color);
    links = makeLinks(8, color);
    group.add(totem.group);
    parent.add(links.mesh); // つながる光は世界の座標で描く（親は原点）
  }
  const emitter = zoneEmitter(game, st.emit, st, color, dim);
  for (const o of group.children) o.frustumCulled = false;
  parent.add(group);

  let age = 0;
  let dying = -1; // 消え始めてからの秒（-1 は生きている）
  const linkAnchors = [0, 2.1, 4.2];

  return {
    group,
    /** 消え始める（DEPLOY.fade 秒でしぼんで消える） */
    kill() {
      if (dying < 0) dying = 0;
    },
    get dead() {
      return dying >= DEPLOY.fade;
    },
    /** frac：残り時間の割合（1＝いっぱい）、left：残り秒、inside：自分が中にいるか。消え終わったら false */
    update(dt, x, z, { frac = 1, left = Infinity, inside = false } = {}) {
      age += dt;
      if (dying >= 0) dying += dt;
      group.position.set(x, 0, z);
      const grow = passive ? 1 : ease(Math.min(1, age / DEPLOY.grow));
      const fade = dying < 0 ? 1 : Math.max(0, 1 - dying / DEPLOY.fade);
      // 置いた瞬間：縁が内から広がり、光ってから落ち着く。消えるとき：少し外へ広がりながら薄れる
      const R = r * (passive ? 1 : 0.55 + 0.45 * grow) * (1 + (1 - fade) * 0.12);
      let k = inside ? INSIDE_BOOST : 1;
      let blink = 1;
      if (left < BLINK_BEFORE_END && dying < 0) blink = Math.sin(age * 20) > 0 ? 1 : 0.35; // もうすぐ消える
      fu.uR.value = R;
      fu.uExt.value = R + 0.8;
      fu.uBoost.value = k;
      fu.uAlpha.value = (passive ? 1 : Math.min(1, 0.25 + grow)) * fade * blink;
      fu.uFlash.value = passive ? 0 : Math.max(0, 1 - age / 0.5) ** 2;
      if (wall) {
        wu.uR.value = R;
        wu.uH.value = wallH * (0.4 + 0.6 * frac) * grow;
        wu.uAlpha.value = fade * blink * (inside ? 1.25 : 1);
      }
      if (sprite) {
        sprite.position.y = 2.1 + Math.sin(age * 2.2) * 0.12;
        sprite.material.opacity = Math.min(1, 0.7 * k) * fade * grow * blink;
      }
      if (dome) {
        dome.scale.set(R, R * (0.25 + 0.75 * grow), R);
        const du = dome.material.uniforms;
        du.uRipple.value = age < 0.9 ? age / 0.75 : 2;
        du.uAlpha.value = fade * blink * (0.85 + 0.15 * Math.sin(age * 3)) * (inside ? 1.2 : 1);
      }
      if (crystals) crystals.update(age, fade);
      if (totem) {
        totem.update(dt, age, fade);
        updateLinks(R, x, z, fade);
      }
      if (emitter && dying < 0) emitter.tick(dt, x, z, R, grow);
      return dying < DEPLOY.fade;
    },
    remove() {
      parent.remove(group);
      floor.material.dispose();
      wall?.material.dispose();
      sprite?.material.dispose();
      dome?.material.dispose();
      crystals?.dispose();
      if (totem) {
        totem.dispose();
        parent.remove(links.mesh);
        links.dispose();
      }
    },
  };

  /** トーテムの宝玉から、縁の3か所（ゆっくり回る）と、範囲の中の味方へ光をつなぐ */
  function updateLinks(R, x, z, fade) {
    const o = totem.orbPos;
    _a.set(x + o.x, o.y, z + o.z);
    let n = 0;
    const turn = age * 0.35;
    for (const a0 of linkAnchors) {
      const a = a0 + turn;
      _b.set(x + Math.sin(a) * R * 0.97, 0.06, z + Math.cos(a) * R * 0.97);
      links.set(n++, _a, _b, 0.05, 0.6, 0.55 * fade);
    }
    for (const p of game.players || []) {
      if (n >= 8) break;
      if (!p.alive || (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2 > R * R) continue;
      _b.set(p.pos.x, 1.15 + (p.model?.root?.position.y || 0), p.pos.z);
      links.set(n++, _a, _b, 0.075, 0.9, 1.0 * fade);
    }
    links.count(n);
  }
}

export function createAuras(game) {
  const root = quietly(() => new THREE.Group());
  game.scene.add(root);
  const zoneAreas = new Set(); // { z, area, t0 }
  const dyingAreas = new Set(); // 消えている途中のエリア
  const passive = new Map(); // player → area
  const seen = new Set(); // 毎フレーム使い回す
  const pulses = createPulses(root);
  const placed = createPlaced(game, root); // 地雷・タレット・人形・札・吸着爆弾の形（effects/area_placed.js）
  AREA_SHARED.uHigh.value = isHigh() ? 1 : 0;
  onQualityChange((level) => {
    AREA_SHARED.uHigh.value = level === 'high' ? 1 : 0;
  });

  /** 自分（このブラウザのプレイヤー）が (x,z) から r 以内にいるか */
  const meInside = (x, z, r) => {
    const me = game.me?.();
    return !!me?.alive && (me.pos.x - x) ** 2 + (me.pos.z - z) ** 2 <= r * r;
  };
  let seedN = 0;
  /** 持ち主がいなくなった常時オーラを消す（毎フレーム関数を作らないよう、外に置く） */
  const sweepPassive = (area, p) => {
    if (seen.has(p)) return;
    area.remove();
    passive.delete(p);
  };

  return {
    /** 設置エリアを登録（jobs.js の addZone から）。z.aura.remove() で消える */
    zoneAdded(z) {
      if (z.kind !== 'field' && z.kind !== 'totem' && z.kind !== 'aegis') {
        placed.add(z);
        game.skillFx?.zoneAdded(z); // メテオ・矢の雨・落雷・罠は src/skillfx.js
        return;
      }
      if (z.skill === 'tempest') game.skillFx?.crackle?.(z); // 雷嵐：魔法陣にイナヅマが走る
      game.skillFx?.zoneVis?.(z); // レシピの見た目（ブラックホールの渦・雷雨など。data/skillvis.js）
      const style = zoneStyle(z);
      const color = z.kind === 'aegis' ? z.color ?? WARD_COLOR : z.color ?? 0xffffff;
      const type = zoneType(z);
      const seed = ((seedN++ * 0.618034) % 1);
      const area = makeArea(game, root, { style, color, r: z.r, emblem: type !== 'hazard', kind: z.kind, seed });
      if (z.mesh) z.mesh.visible = false; // 前の細い輪・ドームはシェーダの板とドームに置きかえる
      if (z.rock && z.kind === 'totem') z.rock.visible = false; // トーテムの柱は彫った柱に置きかえる
      const rec = { z, area, type, x: z.x, zz: z.z, t0: Math.max(0.01, z.t) };
      zoneAreas.add(rec);
      z.aura = {
        remove() {
          zoneAreas.delete(rec);
          area.kill();
          dyingAreas.add(rec);
        },
      };
      area.update(0, z.x, z.z);
      // 置いた瞬間に縁まで広がる波紋（範囲の大きさを見せる）
      pulses.add(z.x, z.z, z.r, color, type === 'hazard' ? 0.6 : 0.8);
    },

    /** 範囲回復・範囲強化を使った瞬間：中心から輪が広がって範囲の大きさを見せる */
    pulse(x, z, r, color = 0xffffff) {
      pulses.add(x, z, r, color, 1);
    },

    update(dt) {
      AREA_SHARED.uTime.value = (AREA_SHARED.uTime.value + dt) % 1000;
      // 設置エリア
      for (const rec of zoneAreas) {
        const { z } = rec;
        rec.x = z.x;
        rec.zz = z.z;
        rec.area.update(dt, z.x, z.z, {
          frac: Math.max(0, Math.min(1, z.t / rec.t0)), left: z.t,
          inside: rec.type !== 'hazard' && meInside(z.x, z.z, z.r),
        });
      }
      for (const rec of dyingAreas) {
        if (!rec.area.update(dt, rec.x, rec.zz, { frac: 0, left: 0 })) {
          rec.area.remove();
          dyingAreas.delete(rec);
        }
      }
      // いつも出ているオーラ：持ち主についていく
      seen.clear();
      for (const p of game.players || []) {
        const def = PASSIVE_AURAS[p.jobId];
        const r = JOBS[p.jobId]?.auraRadius;
        if (!def || !r || !p.alive) continue;
        seen.add(p);
        let area = passive.get(p);
        if (!area) {
          area = makeArea(game, root, { style: def.type, color: def.color, r, emblem: false, dim: PASSIVE_DIM, seed: 0.37 });
          passive.set(p, area);
        }
        area.update(dt, p.pos.x, p.pos.z, { inside: !p.remote ? false : meInside(p.pos.x, p.pos.z, r) });
      }
      passive.forEach(sweepPassive);
      // 波紋・置いた物
      pulses.update(dt);
      placed.update(dt);
    },

    /** 波紋と常時オーラを全部消す（設置エリアは jobs.js の clearJobZones で消える） */
    clear() {
      pulses.clear();
      placed.clear();
      for (const area of passive.values()) area.remove();
      passive.clear();
      for (const rec of dyingAreas) rec.area.remove();
      dyingAreas.clear();
    },
  };
}
