// 松明の明かり（W1 ライティング担当）：PointLight とその揺らぎ
// 松明の形（柱・炎）は world 担当の world/castle.js・world/dungeon.js が作り、光だけこの関数で足す
import * as THREE from 'three';

/** 松明の光（kind ごと）。color は城系ならエリアの torchLight（lighting/area_light.js）で上書きする */
const TORCH = {
  castle: { color: 0xc77dff, intensity: 24, distance: 16, decay: 1.4, base: 22 },
  dungeon: { color: 0xff9a3c, intensity: 22, distance: 15, decay: 1.4, base: 20 },
};

/**
 * エリアの松明の光をまとめて作る（エリアの組み立て中に1回）。
 * 戻り値の add(x, y, z) で光を1つ足し、揺らぎの位相を返す（炎の揺れも同じ位相で動かすため）。
 * 位相は Math.random を1回だけ使う。撮影ツールは乱数の種を固定して画素を比べるので、呼ぶ順と回数を変えないこと
 * @param ctx world/build.js のエリア組み立ての ctx（def・group・updaters を使う）
 * @param {'castle'|'dungeon'} kind
 */
export function createTorchLights(ctx, kind) {
  const T = TORCH[kind];
  const color = kind === 'castle' ? ctx.def.torchLight ?? T.color : T.color;
  const lights = [];
  ctx.updaters.push((dt, t) => {
    for (const o of lights) o.l.intensity = T.base + Math.sin(t * 9 + o.p) * 3 + Math.sin(t * 23 + o.p) * 2;
  });
  return {
    add(x, y, z) {
      const l = new THREE.PointLight(color, T.intensity, T.distance, T.decay);
      l.position.set(x, y, z);
      ctx.group.add(l);
      const p = Math.random() * 10;
      lights.push({ l, p });
      return p;
    },
  };
}
