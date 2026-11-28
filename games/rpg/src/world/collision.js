// エリアの当たり判定（ロジック・凍結。見た目担当は触らない）：円の押し出し・壁の中か・見通し
// world/build.js がエリアの組み立てを終えたあと1回作る（あとから足した当たり判定は効かない）
import { clamp } from '../util.js';
import { createGrid } from './grid.js';

/**
 * @param b エリアの範囲（def.bounds）
 * @param colliders 当たり判定の箱の配列（扉・結界は off を後から切り替える）
 */
export function createCollision(b, colliders) {
  const grid = createGrid(b, colliders);

  /** 円（半径 r）を壁の外へ押し出す。p は x,z を持つ（Vector3 可） */
  function collide(p, r) {
    p.x = clamp(p.x, b.minX + r, b.maxX - r);
    p.z = clamp(p.z, b.minZ + r, b.maxZ - r);
    grid.each(p.x - r, p.z - r, p.x + r, p.z + r, (c) => {
      if (c.off) return;
      const nx = clamp(p.x, c.minX, c.maxX);
      const nz = clamp(p.z, c.minZ, c.maxZ);
      const dx = p.x - nx;
      const dz = p.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * r;
        p.z = nz + (dz / d) * r;
      } else {
        // 中心が箱の中：一番近い辺へ出す
        const l = p.x - c.minX;
        const rr = c.maxX - p.x;
        const t = p.z - c.minZ;
        const bt = c.maxZ - p.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) p.x = c.minX - r;
        else if (m === rr) p.x = c.maxX + r;
        else if (m === t) p.z = c.minZ - r;
        else p.z = c.maxZ + r;
      }
    });
  }

  /** 点が壁の中か（弾・カメラ用）。ignoreLow で低い障害物を無視 */
  function blocked(x, z, ignoreLow = false) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return true;
    const list = grid.at(x, z);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.off || (ignoreLow && c.low)) continue;
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
    }
    return false;
  }

  /** a から b が壁にさえぎられずに見えるか（0.5m 刻みで調べる） */
  function sight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.5);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (blocked(ax + (bx - ax) * k, az + (bz - az) * k, true)) return false;
    }
    return true;
  }

  return { collide, blocked, sight };
}
