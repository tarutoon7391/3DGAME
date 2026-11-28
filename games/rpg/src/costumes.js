// 職業ごとの衣装スキン（周りから見える三人称の体だけ。一人称の腕と手に持つ武器は変えない）
// COSTUMES[職業id] = { body: 服の色（体と腕。被弾の赤い光る色はこの材質に乗る）, cape: マントの色（省くとなし）, pants, skin, build(h) }
// 中身は costumes_*.js の make(k, h)（k は costume_kit.js の道具）。髪とはちまきは衣装側で描くので、標準のものは付けない
import * as THREE from 'three';
import { box, cone, mat, part, pleat, geo } from './models.js';
import { kit, metal, surf, smooth } from './costume_kit.js';
import { headbandGeometry } from './materials/char_hair.js';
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
  const leather = surf(0x6b4423, 'leather');
  // ---- 髪（頭に沿って後ろへなでつけた金髪の房。根元は濃い金、毛先は明るい。額の石は前髪の分け目から見せる） ----
  k.hairHi(0xe9c25a, 'hero'); // 眉も付く
  part(geo('hband2_circlet', () => headbandGeometry(2.0, 0.042)).g, smooth(gold), 0, 0, 0, R); // 金のサークレット（髪の上を回る）
  k.bx(0.085, 0.085, 0.03, metal(0x4fc3f7), 0, 2.0, 0.272, R, { r: 0.015 }); // 額の石
  // ---- 胴：鉛の胸当て（金の縁）・えり・ベルト・ひだのある上着のすそ ----
  k.bx(0.74, 0.42, 0.47, lead, 0, 1.38, 0, R, { top: [1.02, 1.02], bot: [0.94, 0.95] });
  k.b(0.5, 0.05, 0.025, leadDark, 0, 1.3, 0.243); // 胸当ての段
  k.b(0.1, 0.36, 0.025, gold, 0, 1.39, 0.25); // 胸の金のライン
  k.b(0.72, 0.035, 0.46, gold, 0, 1.172, 0); // 胸当てのすその縁
  k.bx(0.44, 0.065, 0.36, leadDark, 0, 1.6, 0, R, { r: 0.02 }); // えり
  k.belt(0x6b4423, gold, 0.98);
  k.skirt(0xf7dc3c, 0.95, 0.64, 0.07, true, 0x9a6f12); // 上着のすそ（すその縁取りつき）
  // ---- 背中：短いマントの下に見える腰の小物入れ2つと、左の腰から後ろへ下げた鞘 ----
  const dark = surf(0x3e2716, 'leather');
  for (const x of [-0.16, 0.16]) {
    k.bx(0.14, 0.13, 0.08, leather, x, 0.88, -0.3, R, { r: 0.025, top: [1, 1], bot: [0.9, 0.9], rx: 0.12 }); // 上着のすその外に下げる
    k.bx(0.15, 0.05, 0.09, dark, x, 0.935, -0.297, R, { r: 0.015, rx: 0.12 }); // ふた
    k.b(0.03, 0.03, 0.02, gold, x, 0.912, -0.345); // 留め具
  }
  const sc = new THREE.Group();
  sc.position.set(0.34, 0.99, -0.15);
  sc.rotation.set(0.42, 0, 0.1);
  R.add(sc);
  k.bx(0.06, 0.78, 0.12, dark, 0, -0.39, 0, sc, { r: 0.02, top: [1, 1], bot: [0.7, 0.75] }); // 鞘
  k.bx(0.075, 0.07, 0.14, gold, 0, -0.02, 0, sc, { r: 0.015 }); // 鞘の口金
  k.bx(0.07, 0.035, 0.13, gold, 0, -0.3, 0, sc, { r: 0.01 }); // 帯の金具
  k.bx(0.05, 0.08, 0.1, gold, 0, -0.76, 0, sc, { r: 0.015, top: [1, 1], bot: [0.6, 0.6] }); // こじり
  // ---- 肩当て（丸い肩の板に2枚の板を重ね、金の縁と鋲）・籠手・革の手袋（腕と一緒に動く） ----
  k.pauldrons(lead, gold, 0.92, 2);
  for (const a of k.arms) {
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
  // 剣士：黄色の服に鉛色の軽い鎧。金髪。マントは紺（後ろから見て金髪・黄色の服と分かれるように）に金の縁
  // 画質 high：ひだのある上着のすそ・重ねた肩当てと金の縁・革の手袋・底のあるブーツ・髪の房・腰までの短いマントの下の小物入れと鞘
  swordsman: {
    body: 0xf7dc3c,
    cape: 0x26386a,
    capeLook: { clasp: 0xffd23a, hem: 0xc49a2c, len: 0.62, flare: 0.05 }, // 腰までの短いマント（腰の小物入れと鞘を見せる）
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
