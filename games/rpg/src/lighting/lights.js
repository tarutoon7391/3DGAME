// シーン共通のライト（W1 ライティング担当）：太陽（影）・半球ライト・空（sky.js）・環境マップ・霧・光る物の照り返し・手元のランタン
// 作るのは game.js の初期化で1回。エリアを読み込むたびに apply(def)（area.js）、遊んでいる間の毎フレーム follow(自分の位置)（game.js）
// エリアごとの値は lighting/area_light.js（data/areas.js がエリア定義に合流させるので def.sky・def.fog・def.sun などで読める）
// 画質（quality.js）：high＝環境マップ・高解像度の影・光る物の照り返し・空の雲・木漏れ日（gobo.js）・ポストプロセス（pipeline.js）。low＝今と同じ重さ
// 環境マップは MeshStandardMaterial にしか効かないので、high でも半球ライトを半分は残す（Lambert などの弾・召喚・技が暗くならないように）
import * as THREE from 'three';
import { isHigh, onQualityChange } from '../quality.js';
import { createSky } from './sky.js';
import { createGobo } from './gobo.js';

/** 太陽の影：画質ごとの影の解像度、範囲（影のカメラの半幅 m）、プレイヤーの前へずらす距離 m */
const SHADOW = {
  low: { size: 2048, half: 32, ahead: 6 },
  high: { size: 3072, half: 40, ahead: 12 },
};
const SUN_DIST = 70; // 太陽（影のカメラ）を置く距離。背の高いボスも影に入るように
const SUN_OFFSET = { x: 18, y: 32, z: 12 }; // 太陽の向きの既定（def.sun.offset）
/**
 * 暗いエリア（def.dark）の手元のランタン。自分の真上の近くに置くと自分のキャラだけ白く飛ぶので、
 * 高め・少し後ろ（カメラ側）に置き、距離で弱まりにくく（decay 小さめ）して足もとから先まで照らす
 */
const LANTERN = { color: 0xffd8a0, intensity: 22, range: 34, decay: 1.0, y: 6, back: 2 };
/** 光る物（world.extra.glows）の照り返し：画質 high だけ。ライトの数・届く範囲・kind ごとの強さ（松明は torch.js が光を足すので除く） */
const GLOW = {
  count: 2, // 点光源は数だけ全画素の計算が増えるので少なめに
  range: 36,
  kinds: {
    lava: { intensity: 70, distance: 26, decay: 1.4, y: 2.5 },
    circle: { intensity: 18, distance: 0, decay: 1.6, y: 1.2 }, // distance 0 → 半径から決める
    portal: { intensity: 14, distance: 10, decay: 1.6, y: 1.8 },
    crystal: { intensity: 22, distance: 14, decay: 1.5, y: 0 },
    other: { intensity: 14, distance: 10, decay: 1.6, y: 0 },
  },
};
/** 画質 low は環境マップを使わないので、その分を半球ライトに足す（環境マップの強さ×空の明るさ×この倍率） */
const LOW_ENV_TO_HEMI = 2.4;
/** 画質 high で環境マップに任せる割合（残りは半球ライトのまま。Standard 以外の材質は環境マップを受けないため） */
const HIGH_ENV_SHARE = 0.5;

const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * シーン共通のライト（エリアごとに色・強さを変える）
 * @param {THREE.Scene} scene
 * @param {object} game ゲーム本体（renderer・camera・world・pipeline を使う）
 */
export function createLights(scene, game) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  // 暗いエリア用の手持ちランタン
  const lantern = new THREE.PointLight(LANTERN.color, 0, LANTERN.range, LANTERN.decay);
  scene.add(lantern);
  // 光る物の照り返し（high だけ見せる。数は固定＝シェーダーを作り直さない）
  const pool = [];
  for (let i = 0; i < GLOW.count; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.6);
    l.visible = false;
    scene.add(l);
    pool.push(l);
  }
  const sky = createSky(scene, game.renderer);

  const sunDir = new THREE.Vector3(0, 1, 0);
  const axX = new THREE.Vector3(); // 影のカメラの横軸（影の画素の格子にそろえる用）
  const axY = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3();
  const center = new THREE.Vector3();
  const groundBounce = new THREE.Color();
  const gobo = createGobo(scene, sunDir, SUN_DIST); // 木漏れ日・雲の影（gobo.js）
  let shadowQ = SHADOW.low;
  let texel = 1;
  let cur = null; // いまのエリア定義
  let high = null;
  let hemiBase = 1; // high のときの半球ライトの強さ
  let hemiLow = 1; // low のときの半球ライトの強さ（環境マップの分を足す）
  // 照り返しの候補：{ x, y, z, len（z 方向の半分の長さ。川など）, color, intensity, distance, decay }
  let glows = [];
  const pick = new Int32Array(GLOW.count);
  const pickD = new Float32Array(GLOW.count);

  function setShadowQuality() {
    shadowQ = high ? SHADOW.high : SHADOW.low;
    if (sun.shadow.mapSize.x !== shadowQ.size) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(shadowQ.size, shadowQ.size);
    }
    const c = sun.shadow.camera;
    c.left = -shadowQ.half;
    c.right = shadowQ.half;
    c.top = shadowQ.half;
    c.bottom = -shadowQ.half;
    c.near = 1;
    c.far = SUN_DIST + 80;
    c.updateProjectionMatrix();
    texel = (shadowQ.half * 2) / shadowQ.size;
  }

  /** 画質を反映（起動時・切り替え時） */
  function setQuality(h) {
    if (high === h) return;
    high = h;
    setShadowQuality();
    if (cur) gobo.apply(cur, shadowQ.half, h);
    sky.setQuality(h);
    showPool();
    if (cur) applyEnv();
  }

  /** 環境マップ（high）か、その分を足した半球ライト（low） */
  function applyEnv() {
    if (high) {
      sky.bakeEnv(groundBounce);
      scene.environmentIntensity = (cur.env ?? 0.6) * HIGH_ENV_SHARE;
      hemi.intensity = hemiBase + (hemiLow - hemiBase) * (1 - HIGH_ENV_SHARE);
    } else {
      sky.clearEnv();
      hemi.intensity = hemiLow;
    }
  }

  /** 太陽を置く：影の画素の格子にそろえる（動いても影の縁がちらつかない） */
  function placeSun(x, z) {
    center.set(x, 0, z);
    const px = center.dot(axX);
    const py = center.dot(axY);
    center.addScaledVector(axX, Math.round(px / texel) * texel - px).addScaledVector(axY, Math.round(py / texel) * texel - py);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, SUN_DIST);
    gobo.update(center, performance.now() / 1000);
  }

  /** 照り返しのライトを出す数：画質 high で、そのエリアの光る物の数まで */
  function showPool() {
    for (let i = 0; i < pool.length; i++) pool[i].visible = !!high && i < glows.length;
  }

  /** 光る物の一覧（world.extra.glows）から照り返しの候補を作る */
  function buildGlows() {
    glows = [];
    for (const g of game.world?.extra?.glows || []) {
      if (g.kind === 'torch' || g.kind === 'volcano') continue; // 松明は torch.js が光を足す。火山は遠すぎる（空の色で表す）
      const k = GLOW.kinds[g.kind] || GLOW.kinds.other;
      const strip = g.kind === 'lava' && g.d > 0;
      glows.push({
        x: g.x, y: (g.y || 0) + k.y, z: g.z,
        len: strip ? g.d / 2 : 0,
        color: new THREE.Color(g.color ?? 0xffffff),
        intensity: k.intensity,
        distance: k.distance || Math.max(8, (g.r || 3) * 2.2),
        decay: k.decay,
      });
    }
  }

  /** いちばん近い光る物から順にライトを当てる（川は自分にいちばん近い所へライトを動かす） */
  function updateGlows(p) {
    if (!high) return;
    let n = 0;
    for (let i = 0; i < glows.length; i++) {
      const g = glows[i];
      const gz = g.len ? Math.min(g.z + g.len, Math.max(g.z - g.len, p.z)) : g.z;
      const d = Math.hypot(g.x - p.x, gz - p.z);
      if (d > GLOW.range) continue;
      // 近い順に GLOW.count 個まで（挿入ソート）
      let j = Math.min(n, GLOW.count - 1);
      if (n === GLOW.count && d >= pickD[j]) continue;
      while (j > 0 && pickD[j - 1] > d) {
        pick[j] = pick[j - 1];
        pickD[j] = pickD[j - 1];
        j--;
      }
      pick[j] = i;
      pickD[j] = d;
      if (n < GLOW.count) n++;
    }
    for (let i = 0; i < pool.length; i++) {
      const l = pool[i];
      if (i >= n) {
        l.intensity = 0;
        continue;
      }
      const g = glows[pick[i]];
      const gz = g.len ? Math.min(g.z + g.len, Math.max(g.z - g.len, p.z)) : g.z;
      l.position.set(g.x, g.y, gz);
      l.color.copy(g.color);
      l.distance = g.distance;
      l.decay = g.decay;
      // 届く範囲の端では弱める（入れ替わりのちらつきを目立たせない）
      const fade = 1 - THREE.MathUtils.smoothstep(pickD[i], GLOW.range * 0.55, GLOW.range);
      l.intensity = g.intensity * fade;
    }
  }

  setQuality(isHigh());
  onQualityChange(() => setQuality(isHigh()));

  return {
    hemi, sun, lantern, sky,
    apply(def) {
      cur = def;
      const s = def.sun;
      // 空・霧（地平線の色＝霧の色。遠くの物は空に溶ける）
      scene.background = null;
      scene.fog = new THREE.FogExp2(def.sky, typeof def.fog === 'number' ? def.fog : 0.01);
      // 太陽の向きと色
      const off = s.offset || SUN_OFFSET;
      sunDir.set(off.x, off.y, off.z).normalize();
      axX.crossVectors(UP, sunDir).normalize();
      axY.crossVectors(sunDir, axX);
      sun.color.setHex(s.color);
      sun.intensity = s.intensity;
      sun.shadow.intensity = s.shadow ?? 1;
      // 半球ライト（空と地面の照り返し）。low は環境マップの分を足す
      hemi.color.setHex(s.sky ?? 0xffffff);
      hemi.groundColor.setHex(s.ground ?? 0x445533);
      hemiBase = s.hemi;
      sky.apply(def, sunDir);
      gobo.apply(def, shadowQ.half, high);
      const top = sky.dome.material.uniforms.uTop.value;
      const hor = sky.dome.material.uniforms.uHorizon.value;
      hemiLow = s.hemi + (def.env ?? 0.6) * LOW_ENV_TO_HEMI * (lum(top) + lum(hor)) * 0.5 / Math.max(lum(hemi.color), 0.05);
      // 環境マップの地平線より下：地面の照り返しの色（半球ライトの地面の色）
      groundBounce.copy(hemi.groundColor).multiplyScalar(0.35 + 0.1 * s.intensity);
      // 手元のランタン（暗いエリアだけ）
      const lt = def.lantern || {};
      lantern.intensity = def.dark ? lt.intensity ?? LANTERN.intensity : 0;
      lantern.visible = !!def.dark; // 強さ 0 でも数に入ると全画素で計算されるので、暗くないエリアでは消す
      lantern.distance = lt.range ?? LANTERN.range;
      lantern.decay = LANTERN.decay;
      if (lt.color) lantern.color.setHex(lt.color);
      else lantern.color.setHex(LANTERN.color);
      applyEnv();
      buildGlows();
      showPool();
      game.pipeline?.area?.(def);
      // タイトル画面では follow が呼ばれないので、入口のあたりで太陽を置いておく
      placeSun(def.spawn?.x ?? 0, def.spawn?.z ?? 0);
    },
    follow(p) {
      // 影の範囲はカメラの向いている方へずらす（見えている所に影を多く使う）
      game.camera.getWorldDirection(fwd);
      const len = Math.hypot(fwd.x, fwd.z) || 1;
      const fx = fwd.x / len;
      const fz = fwd.z / len;
      placeSun(p.x + fx * shadowQ.ahead, p.z + fz * shadowQ.ahead);
      lantern.position.set(p.x - fx * LANTERN.back, LANTERN.y, p.z - fz * LANTERN.back);
      updateGlows(p);
    },
  };
}
