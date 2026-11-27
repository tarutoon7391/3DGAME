// 衝撃波・壁に並ぶ「形のある飾り」（氷の棘・岩・羽根…）。炎と火花は板の材質（wave_sprites.js）で描く
// glow：加算で光る／solid：陰影のある固体。mix：色に混ぜる固定色（岩の茶色など）
import * as THREE from 'three';

export const DECOR = {
  flame: { geo: () => new THREE.ConeGeometry(0.32, 1.25, 6).translate(0, 0.62, 0), glow: true, flicker: 1 },
  icespike: { geo: () => new THREE.ConeGeometry(0.24, 1.3, 4).translate(0, 0.65, 0), mix: 0xffffff, mixK: 0.45, tilt: 0.35, rise: true },
  wisp: { geo: () => new THREE.ConeGeometry(0.22, 1.5, 5).translate(0, 0.75, 0), glow: true, flicker: 1.4, tilt: -0.25 },
  spike: { geo: () => new THREE.ConeGeometry(0.17, 1.0, 4).translate(0, 0.5, 0), mix: 0x1a0000, mixK: 0.55, tilt: 0.3, rise: true },
  shard: { geo: () => new THREE.OctahedronGeometry(0.5, 0).scale(0.45, 1.5, 0.22).translate(0, 0.55, 0), mix: 0xcfd8dc, mixK: 0.5, tilt: 0.45, rise: true },
  rock: { geo: () => new THREE.DodecahedronGeometry(0.42, 0).translate(0, 0.3, 0), mix: 0x6d4c41, mixK: 0.7, tumble: true },
  streak: { geo: () => new THREE.BoxGeometry(0.07, 1.0, 0.55).translate(0, 0.6, 0), glow: true, tilt: 0.6 },
  bubble: { geo: () => new THREE.SphereGeometry(0.24, 8, 6).translate(0, 0.35, 0), glow: true, bob: true },
  splash: { geo: () => new THREE.ConeGeometry(0.16, 1.0, 5).translate(0, 0.5, 0), glow: true, tilt: 0.55 },
  feather: { geo: () => new THREE.SphereGeometry(0.3, 6, 5).scale(0.4, 1.8, 0.15).translate(0, 0.55, 0), mix: 0xffffff, mixK: 0.3, tilt: 0.5 },
  spark: { geo: () => new THREE.OctahedronGeometry(0.26, 0).scale(1, 1.6, 1).translate(0, 0.45, 0), glow: true, flicker: 0.6 },
};
const decorGeo = {};
export const getDecorGeo = (k) => (decorGeo[k] ||= DECOR[k].geo());

const TMPC = new THREE.Color();
export function decorMat(kind, color) {
  const D = DECOR[kind];
  if (D.glow) return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const c = new THREE.Color(color);
  if (D.mix !== undefined) c.lerp(TMPC.setHex(D.mix), D.mixK);
  return new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: c.clone().multiplyScalar(0.35), transparent: true });
}

const tmpO = new THREE.Object3D();

/**
 * 輪に沿って n 個の飾り（InstancedMesh）。set(r, alpha, age) で並べ直す
 * rise の形は、輪が通ったあとも少しの間だけ地面から突き出して残る見た目（大きさを age で出し入れ）
 */
export function ringDecor(kind, color, n, rnd) {
  const D = DECOR[kind] ? kind : 'spark';
  const DD = DECOR[D];
  const mat = decorMat(D, color);
  const mesh = new THREE.InstancedMesh(getDecorGeo(D), mat, n);
  mesh.frustumCulled = false;
  const phase = rnd() * Math.PI * 2;
  const seeds = new Float32Array(n);
  for (let i = 0; i < n; i++) seeds[i] = rnd();
  return {
    mesh,
    set(r, alpha, age, size) {
      if (DD.glow) mat.opacity = 0.85 * alpha;
      else mat.opacity = Math.min(1, alpha * 1.5);
      const grow = Math.min(1, r / 1.5);
      for (let i = 0; i < n; i++) {
        const a = phase + (i / n) * Math.PI * 2;
        const sd = seeds[i];
        let s = size * (0.7 + sd * 0.6) * grow;
        if (DD.flicker) s *= 0.75 + 0.35 * Math.sin(age * 18 * DD.flicker + sd * 20);
        const y = DD.bob ? Math.abs(Math.sin(age * 6 + sd * 9)) * 0.5 : 0;
        tmpO.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
        tmpO.rotation.set((DD.tilt || 0) + (DD.tumble ? age * 5 + sd * 6 : 0), a, DD.tumble ? sd * 3 : 0);
        tmpO.scale.setScalar(s * Math.max(0.01, DD.glow ? alpha : Math.sqrt(alpha)));
        tmpO.updateMatrix();
        mesh.setMatrixAt(i, tmpO.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mat.dispose();
      mesh.dispose();
    },
  };
}
