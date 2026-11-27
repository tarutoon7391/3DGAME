// ワールド（地面・壁・柱・床・飾り）の材質（W2 材質担当）。world/build.js が ctx.mat として使う
//
// 同じ「色＋opts」なら同じ材質を使い回し、エリアを捨てるときにまとめて dispose する。
// role は「何の面か」（'ground'・'wall'・'pillar'・'leaf' など。world 側の呼び出しが渡す。一覧は docs/visual-plan.md）。
// 今は role をキャッシュのキーに入れていないので、同じ色＋opts の別の物（例：森の迷路の壁と木の葉）は同じ材質を共有している。
// role ごとに質感を分けるなら、キーに role を足すこと（材質の数と作る順番が変わるので絵も変わる）
import * as THREE from 'three';

/**
 * @param area { id, def }：作っているエリア（id は data/areas.js のキー、def はエリア定義）。今は使っていない
 * テクスチャは UV ではなくワールド座標で貼ること（箱・地面・迷路の壁の UV は大きさに関係なく 0〜1 で、
 * 同じ色の材質を大小の物が共有しているため。docs/visual-plan.md §2 W2）
 */
export function createWorldMats(area) { // eslint-disable-line no-unused-vars
  const cache = new Map();
  return {
    /** エリア内で使い回す material（dispose はエリア破棄時にまとめて） */
    mat(color, opts = null, role = null) { // eslint-disable-line no-unused-vars
      const key = color + (opts ? JSON.stringify(opts) : '');
      let m = cache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...(opts || {}) });
        cache.set(key, m);
      }
      return m;
    },
    /** エリアを捨てるとき（world/build.js の dispose から） */
    dispose() {
      cache.forEach((m) => m.dispose());
    },
  };
}
