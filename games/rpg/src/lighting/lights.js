// シーン共通のライト（W1 ライティング担当）：半球ライト・影付きの太陽・手元のランタンと、エリアごとの空色・霧
// 作るのは game.js の初期化で1回。エリアを読み込むたびに apply(def)（area.js）、毎フレーム follow(自分の位置)（game.js）
// エリアごとの値は lighting/area_light.js（data/areas.js がエリア定義に合流させるので def.sky・def.fog・def.sun で読める）
import * as THREE from 'three';

/** 暗いエリアの明るさの補正（大きくすると明るくなる） */
const DARK_BOOST = {
  hemi: 2.6, // 全体の明るさ（空の光）の倍率
  sun: 1.8, // 太陽の光の倍率
  lantern: 75, // 手元のランタンの強さ（元は 30）
  lanternRange: 28, // ランタンが届く距離（元は 16）
  fogNear: 10, // 霧が始まる距離を遠くへ
  fogFar: 35, // 霧で見えなくなる距離を遠くへ
};

/**
 * シーン共通のライト（エリアごとに色・強さを変える）
 * @param {THREE.Scene} scene
 * @param {object} game ゲーム本体（game.renderer・game.camera などが要るとき用。今は使っていない）
 */
export function createLights(scene, game) { // eslint-disable-line no-unused-vars
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -32; c.right = 32; c.top = 32; c.bottom = -32; c.near = 1; c.far = 120;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
  // ダンジョン用の手持ちランタン
  const lantern = new THREE.PointLight(0xffd8a0, 0, 16, 1.3);
  let sunOff = { x: 18, y: 32, z: 12 };
  scene.add(lantern);
  return {
    hemi, sun, lantern,
    apply(def) {
      // 暗いエリア（魔窟・城・回廊）は見やすさのため明るめに補正する（DARK_BOOST）
      const B = def.dark ? DARK_BOOST : null;
      scene.background = new THREE.Color(def.sky);
      scene.fog = new THREE.Fog(def.sky, def.fog[0] + (B ? B.fogNear : 0), def.fog[1] + (B ? B.fogFar : 0));
      sun.color.setHex(def.sun.color);
      sun.intensity = def.sun.intensity * (B ? B.sun : 1);
      hemi.intensity = def.sun.hemi * (B ? B.hemi : 1);
      hemi.color.setHex(def.sun.sky ?? (def.dark ? 0xb8b0d8 : 0xffffff));
      hemi.groundColor.setHex(def.sun.ground ?? (def.dark ? 0x4a4058 : 0x445533));
      lantern.intensity = B ? B.lantern : 0;
      lantern.distance = B ? B.lanternRange : 16;
      // 太陽の位置（プレイヤーからのずれ）。夕方は低く横から当てて影を長くする
      sunOff = def.sun.offset || { x: 18, y: 32, z: 12 };
    },
    follow(p) {
      sun.position.set(p.x + sunOff.x, sunOff.y, p.z + sunOff.z);
      sun.target.position.set(p.x, 0, p.z);
      lantern.position.set(p.x, 3.2, p.z);
    },
  };
}
