// 松明の明かり（W1 ライティング担当）：PointLight とその揺らぎ
// 松明の形（柱・炎）は world 担当の world/castle.js・world/dungeon.js が作り、光だけこの関数で足す
//
// 点光源は数だけ全画素の計算が増える（強さ 0 でも数に入る）。松明は多いエリアで 22 本あるので、
// 光は自分に近い MAX 本ぶんだけ作り、毎フレームいちばん近い松明へ動かして当てる（光の届く距離は 16m なので、遠い松明の光は見えない）
import * as THREE from 'three';

/** 松明の光（kind ごと）。color は城系ならエリアの torchLight（lighting/area_light.js）で上書きする */
const TORCH = {
  castle: { color: 0xc77dff, intensity: 24, distance: 16, decay: 1.4, base: 22 },
  dungeon: { color: 0xff9a3c, intensity: 22, distance: 15, decay: 1.4, base: 20 },
};
const MAX = 6; // 同時に光らせる松明の数

/**
 * エリアの松明の光をまとめて作る（エリアの組み立て中に1回）。
 * 戻り値の add(x, y, z) で松明を1つ足し、揺らぎの位相を返す（炎の揺れも同じ位相で動かすため）。
 * 位相は Math.random を1回だけ使う
 * @param ctx world/build.js のエリア組み立ての ctx（def・group・updaters・game を使う）
 * @param {'castle'|'dungeon'} kind
 */
export function createTorchLights(ctx, kind) {
  const T = TORCH[kind];
  const color = kind === 'castle' ? ctx.def.torchLight ?? T.color : T.color;
  const torches = []; // { x, y, z, p }
  const lights = [];
  const pick = new Int32Array(MAX);
  const pickD = new Float32Array(MAX);

  /** (px, pz) に近い松明から順に光を当てる（挿入ソート。光より松明が少なければ全部） */
  function assign(px, pz, t) {
    let n = 0;
    for (let i = 0; i < torches.length; i++) {
      const o = torches[i];
      const d = (o.x - px) * (o.x - px) + (o.z - pz) * (o.z - pz);
      let j = Math.min(n, MAX - 1);
      if (n === MAX && d >= pickD[j]) continue;
      while (j > 0 && pickD[j - 1] > d) {
        pick[j] = pick[j - 1];
        pickD[j] = pickD[j - 1];
        j--;
      }
      pick[j] = i;
      pickD[j] = d;
      if (n < MAX) n++;
    }
    for (let k = 0; k < lights.length; k++) {
      const l = lights[k];
      const o = torches[pick[k]];
      l.position.set(o.x, o.y, o.z);
      l.intensity = T.base + Math.sin(t * 9 + o.p) * 3 + Math.sin(t * 23 + o.p) * 2;
    }
  }

  ctx.updaters.push((dt, t) => {
    const me = ctx.game?.me?.();
    if (me && lights.length) assign(me.pos.x, me.pos.z, t);
  });
  return {
    add(x, y, z) {
      const p = Math.random() * 10;
      torches.push({ x, y, z, p });
      // 光は MAX 本まで。最初は足した順の松明に置く（入口に近い順に並んでいる）。遊び始めたら updaters が近い順に置き直す
      if (lights.length < MAX) {
        const l = new THREE.PointLight(color, T.intensity, T.distance, T.decay);
        l.position.set(x, y, z);
        ctx.group.add(l);
        lights.push(l);
      }
      return p;
    },
  };
}
