// 職業ごとの衣装スキン（周りから見える三人称の体だけ。一人称の腕と手に持つ武器は変えない）
// COSTUMES[職業id] = { body: 服の色（体と腕。被弾の赤い光る色はこの材質に乗る）, cape: マントの色（省くとなし）, pants, skin, build(h) }
// 中身は costumes_*.js の make(k, h)（k は costume_kit.js の道具）。髪とはちまきは衣装側で描くので、標準のものは付けない
import { box, cone, mat, part, pleat } from './models.js';
import { kit, metal, surf } from './costume_kit.js';
import { COSTUMES_A } from './costumes_a.js';
import { COSTUMES_B } from './costumes_b.js';
import { COSTUMES_C } from './costumes_c.js';
import { COSTUMES_D } from './costumes_d.js';
import { COSTUMES_E } from './costumes_e.js';
import { COSTUMES_F } from './costumes_f.js';
import { COSTUMES_G } from './costumes_g.js';
import { COSTUMES_H } from './costumes_h.js';
import { COSTUMES_I } from './costumes_i.js';

/** 剣士（画質 high）：low と同じ配色で、形と小物を作り込む */
function swordsmanHi(k, h) {
  const R = h.root;
  const lead = metal(0x8c97a3); // 鉛色の鎧
  const leadDark = metal(0x5f6973);
  const gold = metal(0xe8b923);
  const hair = surf(0xf2cf5e, 'hair'); // 金髪
  const hairDark = surf(0xc99a32, 'hair');
  const leather = surf(0x6b4423, 'leather');
  // ---- 髪（丸い髪のふくらみから後ろへはねる金髪の毛束・えり足の房・額にかかる前髪） ----
  const cap = k.hairCap(0xf2cf5e);
  const tufts = [[0.15, 0.9, 0.27], [0.32, 2.3, 0.3], [0.4, 3.2, 0.32], [0.36, 4.1, 0.3], [0.3, 5.3, 0.27], [0.62, 1.6, 0.25], [0.7, 2.5, 0.28], [0.78, 3.3, 0.28], [0.74, 4.2, 0.27], [0.6, 5.1, 0.24], [0.45, 0.25, 0.22], [0.98, 2.9, 0.22], [1.0, 3.6, 0.21]];
  tufts.forEach(([th, ph, len], i) => k.tuftAt(cap, i % 3 ? hair : hairDark, th, ph, len, 0.1, 0.55));
  k.bx(0.52, 0.22, 0.13, hair, 0, 1.86, -0.24, R, { r: 0.04, top: [1.04, 1], bot: [0.9, 0.85] }); // えり足
  for (const s of [-1, 1]) k.bx(0.05, 0.2, 0.13, hair, s * 0.272, 1.91, 0.02, R, { r: 0.015, top: [1, 1], bot: [0.8, 0.6] }); // もみあげ
  for (const [x, len, rz] of [[-0.17, 0.16, 0.16], [0, 0.19, 0], [0.17, 0.15, -0.16]]) k.lock(hairDark, x, 1.82, -0.26, 0.19, len, 0.25, rz, 0.1);
  for (const [x, rz, len] of [[-0.2, 0.3, 0.13], [-0.09, 0.1, 0.15], [0.09, -0.1, 0.14], [0.2, -0.3, 0.12]]) k.lock(x < 0 ? hair : hairDark, x, 2.11, 0.285, 0.12, len, -0.3, rz, 0.06); // 前髪（額の石は見せる）
  k.brows(0xc99a32, 1.945);
  k.b(0.5, 0.045, 0.05, gold, 0, 2.0, 0.258); // 金のサークレット
  k.b(0.08, 0.08, 0.02, metal(0x4fc3f7), 0, 2.0, 0.288); // 額の石
  // ---- 胴：鉛の胸当て（金の縁）・えり・ベルト・ひだのある上着のすそ ----
  k.bx(0.74, 0.42, 0.47, lead, 0, 1.38, 0, R, { top: [1.02, 1.02], bot: [0.94, 0.95] });
  k.b(0.5, 0.05, 0.025, leadDark, 0, 1.3, 0.243); // 胸当ての段
  k.b(0.1, 0.36, 0.025, gold, 0, 1.39, 0.25); // 胸の金のライン
  k.b(0.72, 0.035, 0.46, gold, 0, 1.172, 0); // 胸当てのすその縁
  k.bx(0.44, 0.065, 0.36, leadDark, 0, 1.6, 0, R, { r: 0.02 }); // えり
  k.belt(0x6b4423, gold, 0.98);
  k.skirt(0xf7dc3c, 0.95, 0.64, 0.07);
  const hm = part(pleat(0.478, 0.482, 0.045, 16, 0.07, 0.07), surf(0x9a6f12, 'cloth'), 0, 0.662, 0, R); // すその縁（すそを外から包む）
  hm.rotation.y = Math.PI / 8;
  hm.scale.z = 0.7;
  // ---- 肩当て（2枚重ね・金の縁）・籠手・革の手袋（腕と一緒に動く） ----
  for (const a of k.arms) {
    k.bx(0.34, 0.15, 0.34, lead, 0, 0.03, 0, a, { top: [0.8, 0.82], bot: [1, 1] });
    k.bx(0.32, 0.09, 0.33, lead, 0, -0.075, 0, a, { top: [0.96, 0.96], bot: [1.05, 1.03] });
    k.b(0.35, 0.025, 0.35, gold, 0, -0.035, 0, a);
    k.b(0.34, 0.02, 0.35, gold, 0, -0.118, 0, a);
    k.bx(0.24, 0.24, 0.26, lead, 0, -0.49, 0, a, { top: [1.06, 1.06], bot: [0.96, 0.96] });
    k.b(0.25, 0.035, 0.27, gold, 0, -0.38, 0, a);
    k.bx(0.185, 0.14, 0.205, leather, 0, -0.69, 0, a, { r: 0.04 });
    k.b(0.07, 0.1, 0.07, leather, 0, -0.665, 0.1, a); // 親指
  }
  // ---- すね当て・ひざの金具・ブーツ（脚と一緒に動く） ----
  for (const l of k.legs) {
    k.bx(0.28, 0.3, 0.32, lead, 0, -0.55, 0.01, l, { top: [1.04, 1.04], bot: [0.94, 0.96] });
    k.bx(0.16, 0.12, 0.08, gold, 0, -0.41, 0.17, l, { r: 0.025 });
  }
  k.boots(0x6b4423, 0.16);
}

const DEFS = {
  // 剣士：黄色の服に鉛色の軽い鎧。金髪
  // 画質 high：ひだのある上着のすそ・重ねた肩当てと金の縁・革の手袋・底のあるブーツ・髪の房（後ろ上からの見た目を作り込む）
  swordsman: {
    body: 0xf7dc3c,
    cape: 0xe9c72e,
    capeLook: { clasp: 0xffd23a, hem: 0x9a6f12, flare: 0.1 }, // すそを後ろへ張り出して上着のすその上にかぶせる
    make(k, h) {
      if (k.hi) return swordsmanHi(k, h);
      const lead = metal(0x8c97a3); // 鉛色の鎧
      const leadDark = metal(0x5f6973);
      const gold = metal(0xffd23a);
      const hair = mat(0xf6d465, { surface: { kind: 'hair' } }); // 金髪
      const hairDark = mat(0xd9a93a, { surface: { kind: 'hair' } });
      const leather = mat(0x6b4423);
      const tunic = mat(0xf7dc3c);
      const R = h.root;
      // ---- 髪（金髪・前髪とはねた毛先） ----
      part(box(0.56, 0.16, 0.56), hair, 0, 2.13, -0.02, R);
      part(box(0.56, 0.4, 0.14), hair, 0, 1.94, -0.22, R); // 後ろ髪
      part(box(0.06, 0.28, 0.42), hair, -0.27, 1.96, -0.04, R); // もみあげ
      part(box(0.06, 0.28, 0.42), hair, 0.27, 1.96, -0.04, R);
      for (const [x, ry] of [[-0.16, 0.25], [0, 0], [0.16, -0.25]]) {
        const b = part(box(0.17, 0.13, 0.07), hair, x, 2.03, 0.24, R); // 前髪
        b.rotation.z = ry;
      }
      for (const [x, z, rz, rx] of [[-0.14, 0.05, 0.5, 0.2], [0.1, 0.1, -0.4, 0.3], [0, -0.12, 0.1, -0.5], [-0.2, -0.18, 0.7, -0.4], [0.2, -0.16, -0.7, -0.3]]) {
        const s = part(cone(0.09, 0.22, 4), x < 0 ? hair : hairDark, x, 2.25, z, R); // はねた毛
        s.rotation.set(rx, 0, rz);
      }
      part(box(0.5, 0.05, 0.06), gold, 0, 2.08, 0.255, R); // 金のサークレット
      part(box(0.08, 0.08, 0.02), metal(0x4fc3f7), 0, 2.08, 0.29, R); // 額の石
      // ---- 胴：鉛の胸当て・ベルト・腰の布 ----
      part(box(0.73, 0.4, 0.46), lead, 0, 1.38, 0, R);
      part(box(0.5, 0.06, 0.02), leadDark, 0, 1.3, 0.245, R); // 胸当ての段
      part(box(0.1, 0.36, 0.02), metal(0xffff33), 0, 1.38, 0.25, R); // 胸の黄色いライン
      part(box(0.74, 0.09, 0.47), leather, 0, 0.98, 0, R); // ベルト
      part(box(0.13, 0.11, 0.03), gold, 0, 0.98, 0.25, R); // バックル
      part(box(0.72, 0.26, 0.45), tunic, 0, 0.8, 0, R); // 腰の布（チュニックの裾）
      part(box(0.72, 0.04, 0.46), mat(0xc9a000), 0, 0.68, 0, R); // 裾のふち
      // ---- 肩当て・籠手（腕と一緒に動く） ----
      for (const arm of [h.armL, h.armR]) {
        part(box(0.32, 0.14, 0.32), lead, 0, 0.02, 0, arm);
        part(box(0.33, 0.04, 0.33), metal(0xf7dc3c), 0, -0.06, 0, arm);
        part(box(0.23, 0.22, 0.25), lead, 0, -0.5, 0, arm);
      }
      // ---- すね当て・ブーツ（脚と一緒に動く） ----
      for (const leg of [h.legL, h.legR]) {
        if (!leg) continue;
        part(box(0.27, 0.3, 0.31), lead, 0, -0.56, 0.01, leg);
        part(box(0.12, 0.1, 0.03), metal(0xffff33), 0, -0.44, 0.17, leg); // ひざの金具
        part(box(0.27, 0.13, 0.36), leather, 0, -0.77, 0.03, leg);
      }
    },
  },
  ...COSTUMES_A,
  ...COSTUMES_B,
  ...COSTUMES_C,
  ...COSTUMES_D,
  ...COSTUMES_E,
  ...COSTUMES_F,
  ...COSTUMES_G,
  ...COSTUMES_H,
  ...COSTUMES_I,
};

export const COSTUMES = {};
for (const [id, d] of Object.entries(DEFS)) {
  // build(h) → { ticks：毎フレーム動かす処理（浮かぶ小石・魂の炎など）, onShot：弾を撃ったとき（双子） }
  COSTUMES[id] = { ...d, build: (h) => { const k = kit(h); d.make(k, h); return { ticks: k.ticks, onShot: k.onShot }; } };
}
