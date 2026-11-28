// 投げ物の残像（画質 high だけ）：弾の形をそのまま使い、少し前の位置と回転に色の光の影を重ねる（加算）
//   形ごとに InstancedMesh 1つ（残像のある形だけ・初めて使うときに作る）。材質は全部の形で1つ
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { quietly } from './core_rng.js';

let ghostMat = null;
/** 残像の材質（加算・色はインスタンスの色） */
function material() {
  if (!ghostMat) {
    ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  return ghostMat;
}

/** 層の形（光る層は除く）を1つにまとめた残像の InstancedMesh。cap：最大数 */
export function makeGhostMesh(scene, layers, cap) {
  return quietly(() => {
    const geos = layers.filter((ly) => !ly.glow).map((ly) => ly.geo);
    if (!geos.length) return null;
    const geo = mergeGeometries(geos, false);
    if (!geo) return null;
    const mesh = new THREE.InstancedMesh(geo, material(), cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(0, 0, 0));
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4; // 弾の光る層と同じくらい。一人称の手（10000）より前
    mesh.name = 'shotGhost';
    scene.add(mesh);
    return mesh;
  });
}
