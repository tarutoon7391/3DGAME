// エリアの空気の演出（W4 エフェクト担当）：舞う塵・火の粉・蛍・雪・泡・光の粒など、エリアにずっと漂うもの
//
// 呼ばれる所（どれも凍結のファイルにもう置いてある。中身はここだけで書ける）：
//   createAmbientFx(game)：初期化で1回（game.js）
//   area(id, def)：エリアの読み込みの最後（area.js の loadArea。プレイヤーの配置・カメラの向きが決まった後）
//   clear()：エリアを捨てる前（area.js の loadArea。world.dispose の前）
//   update(dt, time)：毎フレーム（game.js。遊んでいる間、エフェクトの更新と同じ条件。カメラの位置が決まった後）
// 見た目専用の乱数は自前の種つき乱数を使うこと（Math.random を使うと、その後の敵の動きなどの乱数の列がずれる）
//
// 作り：エリアごとの中身は ambient_presets.js、描画の層は ambient_layers.js、シェーダは ambient_glsl.js
//   粒の配置はエリアの読み込み時に1回だけ決め（種つき乱数）、動きは全部シェーダで計算する（CPU は毎フレーム時間を進めるだけ）
//   描画の回数：画質 low は最大3回（漂う粒の通常・加算、出どころの粒）、high は最大5回（＋光の筋・熱気、霧・煙）

import * as THREE from 'three';
import { seeded } from '../util.js';
import { isHigh, onQualityChange } from '../quality.js';
import { AMBIENT_PRESETS } from './ambient_presets.js';
import { buildField, buildEmit, buildQuads, sourcesOf, makeShafts, makePuffTexture } from './ambient_layers.js';

const DEFAULT_SUN = { x: 18, y: 32, z: 12 }; // lighting/lights.js の太陽の既定の位置（プレイヤーからのずれ）

/** エリアの id と番号 → 乱数の種（FNV-1a）。層ごとに別の列にする */
function seedOf(str, salt) {
  let h = (2166136261 ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 霧で見えなくなる距離（出どころの粒をそれより先で描かない） */
function fogReach(fog) {
  if (!fog) return 200;
  if (fog.isFogExp2) return Math.min(240, 2 / Math.max(fog.density, 0.001));
  return Math.min(240, fog.far || 200);
}

export function createAmbientFx(game) {
  // 全部の層で共有する uniform（時間・描画先の高さ）
  const shared = { uTime: { value: 0 }, uViewH: { value: 1080 } };
  let cur = null; // いまのエリア { id, def }
  let objs = [];
  let tex = null;

  // 点の大きさ（画素）は描画先の高さで決まる。ポストプロセスの RenderTarget に描くときはその高さ
  function syncView(renderer) {
    const rt = renderer.getRenderTarget();
    shared.uViewH.value = rt ? rt.height : renderer.domElement.height;
  }

  function add(obj, order) {
    if (!obj) return;
    obj.frustumCulled = false; // 位置はシェーダで決めるので、three の視野の判定は使えない
    obj.matrixAutoUpdate = false;
    obj.renderOrder = order;
    obj.onBeforeRender = syncView;
    game.scene.add(obj);
    objs.push(obj);
  }

  function build(id, def) {
    const P = AMBIENT_PRESETS[id];
    if (!P) return;
    const high = isHigh();
    const mul = high ? 1 : P.lowMul ?? 0.4;
    const glows = game.world?.extra?.glows || [];
    const rng = (salt) => seeded(seedOf(id, salt));
    const species = P.species || [];
    // 光の筋（画質 high）：太陽の向き（def.sun.offset。dir で上書き）に沿う。塵の層もこの並びを使い、筋の中の塵を光らせる
    const sh = high ? P.shafts : null;
    const off = sh?.dir ? null : def.sun?.offset || DEFAULT_SUN;
    const light = sh?.dir ? new THREE.Vector3(...sh.dir).normalize() : new THREE.Vector3(-off.x, -off.y, -off.z).normalize();
    const shafts = sh ? makeShafts(rng(6), sh, light) : null;
    const field = { ...(P.field || { box: 36 }), beams: shafts && { list: shafts, box: sh.box ?? 40, ahead: sh.ahead ?? [3, 12], light, gain: sh.gain } };
    // 漂う粒：通常（葉・灰・雪）と加算（光る粒）。予兆（renderOrder 2・3）より後に描く
    add(buildField(rng(1), species.filter((s) => s.layer === 'norm'), field, false, shared, mul), 4);
    add(buildField(rng(2), species.filter((s) => s.layer !== 'norm'), field, true, shared, mul), 5);
    // 出どころの粒（松明・魔法陣・溶岩の川・結晶・ゲート）
    const r3 = rng(3);
    const emits = Object.entries(P.emit || {})
      .map(([kind, spec]) => ({ spec, sources: sourcesOf(r3, glows, kind, spec) }))
      .filter((e) => e.sources.length);
    if (emits.length) add(buildEmit(r3, emits, { wind: P.wind, maxDist: fogReach(game.scene.fog) }, shared, mul), 5);
    if (!high) return;

    // ここから画質 high だけ：大きな板（光の筋・熱気は加算、霧・煙は通常）。予兆より先に描く（予兆が上に重なる）
    const r5 = rng(5);
    const plumes = (layer) => (P.plumes || [])
      .filter((p) => p.layer === layer)
      .map((p) => ({ ...p, mode: 'plume', sources: sourcesOf(r5, glows, p.on, { ...p, ext: p.jit }) }))
      .filter((p) => p.sources.length);
    const addItems = [...(sh ? [{ mode: 'shaft', list: shafts }] : []), ...plumes('add')];
    const normItems = [...(P.mist ? [{ ...P.mist, mode: 'mist' }] : []), ...plumes('norm')];
    if (!addItems.length && !normItems.length) return;
    tex = makePuffTexture(rng(9));
    const conf = (o, floorFade) => ({ box: o?.box ?? 40, ahead: o?.ahead ?? [3, 12], refY: 1, light, floorFade });
    add(buildQuads(r5, normItems, conf(P.mist, 0.5), false, shared, tex), -2);
    add(buildQuads(r5, addItems, conf(sh, 1.5), true, shared, tex), -1);
  }

  function clear() {
    for (const o of objs) {
      game.scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
    objs = [];
    if (tex) tex.dispose();
    tex = null;
  }

  // 画質を切り替えたら、いまのエリアの層を作り直す（low は数を減らし、大きな板を出さない）
  onQualityChange(() => {
    if (!cur) return;
    clear();
    build(cur.id, cur.def);
  });

  return {
    area(id, def) {
      clear();
      cur = { id, def };
      build(id, def);
    },
    update(dt) {
      shared.uTime.value += dt; // ポーズ中は呼ばれない＝粒も止まる
    },
    clear() {
      clear();
      cur = null;
    },
  };
}
