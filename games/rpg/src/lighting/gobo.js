// 木漏れ日・雲の影（W1 ライティング担当）：太陽の影にだけ模様を入れる見えない板（ゴボ）
// 高い所に水平の板を置き、手続き生成の模様で穴を開けて（alphaTest）影を落とす。画面には描かない（colorWrite: false）。
// 模様はワールド座標に貼る（自分が動いても地面の模様は動かない）。影のカメラの中心（lights.js の placeSun）に合わせて板を動かす
// 値はエリアごとに lighting/area_light.js の gobo（{ kind: 'leaves' | 'clouds', cover, height }）。無いエリアは板を出さない。
// 影の地図をほぼ全面塗るので画質 high だけ。板は表（上）だけを描くので、下にいるカメラの画面には出ない
import * as THREE from 'three';

/** 模様の種類：tile＝模様がくり返す大きさ m、cells＝tile あたりの粗い格子の数、oct＝重ねる段数、sway・drift＝揺れと流れ */
const KINDS = {
  leaves: { tile: 24, cells: 16, oct: 3, sway: 0.08, drift: 0 },
  clouds: { tile: 220, cells: 4, oct: 4, sway: 0, drift: 0.9 },
};
const SIZE = 256; // 模様の解像度
// 板の大きさ＝影のカメラの半幅×この倍率。板の外側ほど模様をまばらにして（シェーダーで）、影の範囲の端で急に切れないようにする
const PLANE_K = 2.5;

/** くり返しのある値ノイズを重ねて、明るさの順位に並べ直した（＝0〜1 に均等に分布する）模様 */
function makePattern({ cells, oct }, seed) {
  const n = SIZE * SIZE;
  const v = new Float32Array(n);
  const hash = (x, y, p) => {
    let h = (((x % p) + p) % p) * 374761393 + (((y % p) + p) % p) * 668265263 + seed * 2246822519;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  let amp = 1;
  for (let o = 0; o < oct; o++) {
    const p = cells << o; // この段の格子の数（くり返しの周期）
    const k = p / SIZE;
    for (let y = 0; y < SIZE; y++) {
      const fy = y * k;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < SIZE; x++) {
        const fx = x * k;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const a = hash(x0, y0, p) + (hash(x0 + 1, y0, p) - hash(x0, y0, p)) * sx;
        const b = hash(x0, y0 + 1, p) + (hash(x0 + 1, y0 + 1, p) - hash(x0, y0 + 1, p)) * sx;
        v[y * SIZE + x] += (a + (b - a) * sy) * amp;
      }
    }
    amp *= 0.5;
  }
  // 順位に並べ直す：alphaTest の値＝影になる割合 になる
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.sort((a, b) => v[a] - v[b]);
  const data = new Uint8Array(n * 4);
  for (let r = 0; r < n; r++) {
    const q = Math.round((r / (n - 1)) * 255);
    const o = idx[r] * 4;
    data[o] = data[o + 1] = data[o + 2] = data[o + 3] = q;
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * @param {THREE.Scene} scene
 * @param {THREE.Vector3} sunDir 太陽の向き（lights.js が持っている。エリアごとに中身が変わる）
 * @param {number} sunDist 影のカメラ（太陽）を置く距離。板はそれより太陽側に出ると影に写らないので、高さを抑える
 */
export function createGobo(scene, sunDir, sunDist) {
  const textures = {};
  // 画面のパスでは何も描かない（表だけ・深度テストは常に不合格）。影のパスは表（太陽の側）を描く
  const mat = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthFunc: THREE.NeverDepth, alphaTest: 0.5, side: THREE.FrontSide, shadowSide: THREE.FrontSide,
  });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.FrontSide });
  // 板の中心から外へ行くほど影の模様を減らす（影のカメラの範囲の端で模様が急に途切れないように）。
  // 板は四隅の4頂点だけなので、中心からの距離は画素ごとに計算する（頂点で計算すると補間で全面が端の値になる）
  depthMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGoboP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGoboP = position.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGoboP;')
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.45, 0.9, length(vGoboP) * 2.0);');
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.castShadow = true;
  plane.receiveShadow = false;
  plane.frustumCulled = false;
  plane.customDepthMaterial = depthMat;
  plane.visible = false;
  plane.renderOrder = -1e5;
  scene.add(plane);
  let kind = null;
  let height = 14;
  let size = 100;

  return {
    /** エリアの模様（def.gobo）。無いエリアと画質 low では出さない */
    apply(def, shadowHalf, high) {
      const g = def.gobo;
      kind = g ? KINDS[g.kind] : null;
      plane.visible = !!kind && high;
      if (!kind) return;
      if (!textures[g.kind]) textures[g.kind] = makePattern(kind, g.kind === 'leaves' ? 7 : 13);
      const tex = textures[g.kind];
      mat.alphaMap = depthMat.alphaMap = tex;
      // 模様は 0〜1 に均等に並べ直してあるので、alphaTest＝1−cover で cover の割合が影になる
      mat.alphaTest = depthMat.alphaTest = 1 - THREE.MathUtils.clamp(g.cover ?? 0.4, 0.02, 0.98);
      mat.needsUpdate = depthMat.needsUpdate = true;
      height = g.height ?? 14;
      size = shadowHalf * PLANE_K;
      plane.scale.set(size, size, 1);
      tex.repeat.set(size / kind.tile, size / kind.tile);
    },
    /** 影のカメラの中心（地面の上の点）に合わせて板を動かす。模様はワールド座標に固定 */
    update(center, time) {
      if (!plane.visible) return;
      // 板の太陽側の端まで影のカメラ（太陽から sunDist）の near より奥に入るように、太陽の方へ出す距離 k を抑える
      const sy = Math.max(sunDir.y, 0.05);
      const reach = (size / 2) * (Math.abs(sunDir.x) + Math.abs(sunDir.z));
      const k = Math.max(0, Math.min(height / sy, sunDist - 2 - reach));
      const h = k * sy;
      const px = center.x + sunDir.x * k;
      const pz = center.z + sunDir.z * k;
      plane.position.set(px, h, pz);
      const tex = mat.alphaMap;
      const sway = kind.sway ? Math.sin(time * 1.3) * kind.sway + Math.sin(time * 2.9) * kind.sway * 0.5 : 0;
      const drift = time * kind.drift;
      tex.offset.set((px + drift + sway) / kind.tile - size / kind.tile / 2, (-pz + drift * 0.4) / kind.tile - size / kind.tile / 2);
    },
    dispose() {
      for (const t of Object.values(textures)) t.dispose();
      mat.dispose();
      depthMat.dispose();
      plane.geometry.dispose();
    },
  };
}
