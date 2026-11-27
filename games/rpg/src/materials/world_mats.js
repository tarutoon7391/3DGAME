// ワールド（地面・壁・柱・床・飾り）の材質（W2 材質担当）。world/build.js が ctx.mat として使う
//
// 同じ「色＋opts＋role」なら同じ材質を使い回し、エリアを捨てるときにまとめて dispose する。
// role は「何の面か」（'ground'・'wall'・'pillar'・'leaf' など。world 側の呼び出しが渡す。一覧は docs/visual-plan.md）。
// role ごとに質感（surface.js の手続きテクスチャ・粗さ・金属感）を決める。W3 が足した知らない role は、色から決める既定の質感にする。
// テクスチャは UV ではなくワールド座標で貼る（箱・地面・迷路の壁の UV は大きさに関係なく 0〜1 のため）
import { SurfaceMaterial, hasSurface } from './surface.js';
import './world_tex.js';

/**
 * エリア × role → 質感。'*' はどのエリアにも効く既定。値は { kind, ...surface の指定, mat: 材質の数値 }
 * mat の数値（roughness・metalness・emissiveIntensity など）は ctx.mat に渡る opts より優先する（W2 の値が勝つ）
 */
const ROLE_LOOK = {
  '*': {
    ground: { kind: 'grass' },
    wall: { kind: 'brick' },
    wallTop: { kind: 'brick' },
    rock: { kind: 'brick' },
    pillar: { kind: 'brick' },
    trim: { kind: 'brick' },
    tile: { kind: 'flagstone' },
    tileA: { kind: 'flagstone' },
    tileB: { kind: 'flagstone' },
    gateStone: { kind: 'brick' },
    leaf: { kind: 'hedge', scale: 0.6 },
  },
  forest: {
    wall: { kind: 'hedge', tint: 0x9ccc65, tintAmt: 0.35, baseAO: [0.45, 2.2] },
    wallTop: { kind: 'hedge', tint: 0xc5e1a5, tintAmt: 0.4 },
    ground: { kind: 'grass', tint: 0xc0b060, tintAmt: 0.45 },
  },
};

function lookFor(areaId, role) {
  if (!role) return null;
  const a = ROLE_LOOK[areaId];
  const l = (a && a[role]) || ROLE_LOOK['*'][role] || null;
  if (!l || !hasSurface(l.kind)) return null;
  return l;
}

/**
 * @param area { id, def }：作っているエリア（id は data/areas.js のキー、def はエリア定義）
 */
export function createWorldMats(area) {
  const cache = new Map();
  const areaId = area && area.id;
  return {
    /** エリア内で使い回す material（dispose はエリア破棄時にまとめて） */
    mat(color, opts = null, role = null) {
      const key = `${color}|${opts ? JSON.stringify(opts) : ''}|${role || ''}`;
      let m = cache.get(key);
      if (!m) {
        const look = lookFor(areaId, role);
        const { mat: over = null, ...surface } = look || {};
        m = new SurfaceMaterial({
          color, roughness: 0.9, flatShading: true, ...(opts || {}), ...(over || {}),
          surface: look ? surface : null,
        });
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
