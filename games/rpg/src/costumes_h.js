// 衣装スキン その8（重騎士、ブーメラン使い〜献身者）。部品は costume_kit.js
import { metal, glow, surf } from './costume_kit.js';
import { mat, geo, part } from './models.js';
import { arcBandGeometry } from './materials/char_shapes.js';
import { greatHelmGeometry, plumeGeometry } from './materials/char_gear.js';

const LEATHER = 0x6b4423;
const GOLD = 0xffcc33;
const SKIN = 0xf1c27d;

/**
 * 重騎士（画質 high）：筒形の兜（前から頭頂を越える稜線・真鍮の帯と鋲・目のすき間）に扇に広がる赤い房飾り、えり当て、
 * 胸と背の稜線、真鍮の縁取り、3枚重ねの肩当て（首を守る立てた板つき）、腰の草摺と太ももの板、ひざ当て・鉄靴。
 * 腕の見えるすき間は鎖かたびら（bodyLook）
 */
function knightHi(k) {
  const R = k.R;
  // 板金：暗い鋼（紫の城の光でもラベンダー色のプラスチックに見えないよう、地色は暗く少し暖かい灰色・金属感は高め）。
  // くすみの汚れ（マスクの所に茶色）を足す。光は真鍮の縁と板のふちに細く出る
  // 地色は少し暖かい灰色（金属は映り込みに地色が掛かるので、紫・青の空や光を映しても灰色に寄る）
  const steel = (c, flat = true) => mat(c, { metalness: 0.75, roughness: 0.44, flatShading: flat, surface: { kind: 'metal', tint: 0x4a3c30, tintAmt: 0.28 } });
  const plate = steel(0x8c8a86);
  const dark = steel(0x5a5855);
  const plateS = steel(0x8c8a86, false);
  // 肩当ては真上のランタンの照り返しが丸く白く出ないよう、少し粗く
  const plateR = mat(0x8c8a86, { metalness: 0.75, roughness: 0.58, flatShading: false, surface: { kind: 'metal', tint: 0x4a3c30, tintAmt: 0.28 } }); // なめらかな陰影（兜・肩当て）
  const trim = mat(0xa8863e, { metalness: 0.85, roughness: 0.4, flatShading: false, surface: { kind: 'metal' } }); // 真鍮の縁
  const black = 0x15161a;
  // ---- 兜 ----
  const H = geo('kn2_helm', () => greatHelmGeometry());
  part(H.shell, plateS, 0, 0, 0, R);
  part(H.trim, trim, 0, 0, 0, R);
  part(geo('kn_slit', () => arcBandGeometry(0.3, 0.045, -1.05, 2.1, 12)), mat(black, { surface: null, roughness: 0.6 }), 0, 1.9, 0, R); // 目のすき間（稜線が左右に分ける）
  for (const y of [1.74, 1.68]) for (const a of [-0.5, -0.3, 0.3, 0.5]) k.b(0.026, 0.026, 0.02, black, Math.sin(a) * 0.3, y, Math.cos(a) * 0.3, R, 0, a, 0); // 息の穴
  k.cy(0.032, 0.042, 0.06, trim, 0, 2.255, -0.025); // 房飾りの台
  // 房飾り：頭頂の後ろから扇に広がって背中へ垂れる馬の毛（細い平たい毛の束。根元は暗く毛先は明るい。つやは控えめ）
  part(geo('kn2_plume', () => plumeGeometry()), mat(0x6c181d, { flatShading: false, roughness: 0.9, surface: { kind: 'hair' } }), 0, 0, 0, R);
  k.bx(0.5, 0.1, 0.46, dark, 0, 1.575, 0, R, { r: 0.03 }); // えり当て
  // ---- 胸当て・背当て（稜線と真鍮の縁） ----
  k.bx(0.82, 0.76, 0.54, plate, 0, 1.22, 0, R, { r: 0.05, top: [1.03, 1.02], bot: [0.92, 0.94] });
  k.b(0.06, 0.7, 0.04, dark, 0, 1.24, 0.268);
  k.b(0.05, 0.62, 0.03, dark, 0, 1.27, -0.27); // 背の稜線
  k.b(0.8, 0.03, 0.5, trim, 0, 0.865, 0); // 胸当てのすその縁
  for (const x of [-0.26, 0.26]) for (const y of [1.48, 1.3]) k.b(0.035, 0.035, 0.02, trim, x, y, -0.275); // 背中の鋲
  // ---- 草摺（3段）と太ももの板 ----
  for (let i = 0; i < 3; i++) k.bx(0.78, 0.1, 0.5 + i * 0.02, i % 2 ? plate : dark, 0, 0.82 - i * 0.09, 0, R, { r: 0.02, top: [1, 1], bot: [1.03, 1.03] });
  for (const x of [-0.17, 0.17]) {
    k.bx(0.26, 0.22, 0.05, plate, x, 0.6, 0.27, R, { r: 0.02, top: [1, 1], bot: [1.08, 1], rx: 0.12 });
    k.bx(0.26, 0.22, 0.05, plate, x, 0.6, -0.27, R, { r: 0.02, top: [1, 1], bot: [1.08, 1], rx: -0.12 });
    k.b(0.27, 0.025, 0.05, trim, x, 0.5, 0.282, R, 0.12);
    k.b(0.27, 0.025, 0.05, trim, x, 0.5, -0.282, R, -0.12);
  }
  // ---- 肩当て（丸い肩の板の下に3枚の板を重ね、真鍮の縁と鋲。内側に首を守る立てた板）・ひじ当て・籠手 ----
  k.pauldrons(plateR, trim, 1.1, 3, true, 0.01, 0.26);
  for (const a of k.arms) {
    k.bx(0.27, 0.2, 0.29, plate, 0, -0.32, 0, a, { r: 0.05 }); // ひじ当て
    k.bx(0.16, 0.12, 0.06, dark, 0, -0.32, -0.16, a, { r: 0.02 }); // ひじの扇
  }
  k.gloves(plate, 0.34);
  // ---- すね当て・ひざ当て・鉄靴 ----
  k.shins(plate, -0.1, -0.7);
  for (const l of k.legs) k.b(0.3, 0.03, 0.33, trim, 0, -0.7, 0.01, l);
  k.boots(dark, 0.16);
}

export const COSTUMES_H = {
  // 重騎士：西洋甲冑を基調とした重装備の鎧（盾はそのまま持つ）
  knight: {
    body: 0x999999, cape: 0x6a1c22, pants: 0x5a5a5a,
    bodyLook: { kind: 'chain', metalness: 0.55, roughness: 0.55 }, // 腕のすき間に見える鎖かたびら
    capeLook: { clasp: 0xb8994a, hem: 0x3a0c10, z: -0.325, wide: 0.06 },
    make(k) {
      if (k.hi) return knightHi(k);
      const plate = metal(0xa8a8a8);
      const dark = metal(0x6e6e6e);
      // 兜（グレートヘルム：目のすき間と通気穴、頭頂の飾り）
      k.b(0.58, 0.6, 0.58, plate, 0, 1.87, 0);
      k.b(0.46, 0.05, 0.02, 0x1a1a1a, 0, 1.9, 0.295);
      k.b(0.04, 0.42, 0.04, dark, 0, 1.86, 0.3);
      for (const y of [1.74, 1.68]) for (const x of [-0.14, -0.08, 0.08, 0.14]) k.b(0.025, 0.025, 0.02, 0x1a1a1a, x, y, 0.295);
      k.b(0.06, 0.12, 0.4, dark, 0, 2.2, 0);
      k.b(0.1, 0.2, 0.44, 0x999999, 0, 2.34, -0.04);
      // 胸当て（中央の稜線）・腰の草摺
      k.b(0.82, 0.76, 0.54, plate, 0, 1.22, 0);
      k.b(0.06, 0.7, 0.04, dark, 0, 1.24, 0.27);
      for (let i = 0; i < 3; i++) k.b(0.8, 0.1, 0.52, i % 2 ? plate : dark, 0, 0.86 - i * 0.1, 0);
      // 大きな肩当て（重ねた板）・籠手
      for (const a of k.arms) {
        k.b(0.44, 0.22, 0.44, plate, 0, 0.04, 0, a);
        k.b(0.42, 0.1, 0.42, dark, 0, -0.1, 0, a);
        k.b(0.26, 0.2, 0.28, plate, 0, -0.3, 0, a); // ひじ当て
      }
      k.gloves(plate, 0.34);
      // すね当て・ひざ当て・鉄靴
      k.shins(plate, -0.1, -0.7);
      for (const l of k.legs) k.b(0.3, 0.14, 0.12, dark, 0, -0.38, 0.14, l);
      k.boots(dark, 0.16);
    },
  },
  // ブーメラン使い：サファリハット、探検家風の半袖シャツと短パン
  boomeranger: {
    body: 0xffcc80, pants: SKIN,
    make(k) {
      k.hair(0xa0522d, 'short');
      // サファリハット
      const hat = 0xc8b07a;
      k.cy(0.46, 0.46, 0.04, hat, 0, 2.14, 0, k.R, -0.06, 0, 0, 12);
      k.cy(0.27, 0.3, 0.24, hat, 0, 2.26, 0, k.R, 0, 0, 0, 10);
      k.cy(0.305, 0.305, 0.06, 0x6d4c41, 0, 2.18, 0, k.R, 0, 0, 0, 10);
      // 半袖シャツ（胸ポケット・肩のフラップ）
      for (const a of k.arms) k.b(0.21, 0.36, 0.23, SKIN, 0, -0.42, 0, a);
      for (const x of [-0.17, 0.17]) {
        k.b(0.18, 0.16, 0.03, 0xe8b060, x, 1.36, 0.225);
        k.b(0.18, 0.04, 0.035, 0xc89040, x, 1.43, 0.225);
      }
      k.b(0.5, 0.1, 0.48, 0xe8b060, 0, 1.6, 0);
      k.b(0.04, 0.6, 0.02, 0xc89040, 0, 1.2, 0.215);
      k.belt(0x5d4037, metal(0xc0c0c0), 0.94);
      // 短パン・靴下・ブーツ
      for (const l of k.legs) k.b(0.27, 0.34, 0.31, 0x8d7b4a, 0, -0.17, 0, l);
      for (const l of k.legs) k.b(0.26, 0.16, 0.3, 0xfafafa, 0, -0.6, 0, l);
      k.boots(0x5d4037, 0.2);
      k.b(0.4, 0.08, 0.06, 0xd84315, 0, 1.54, 0.23); // 首のスカーフ
    },
  },
  // 鎧砕き：腰に下げた鎧のかけら、重い籠手に簡単な鎧
  shredder: {
    body: 0x5d6a72, pants: 0x3a4248,
    make(k) {
      k.hair(0x3e2723, 'messy');
      const iron = metal(0x90a4ae);
      k.chest(iron, 1.58, 1.18, 0.47); // 胸だけの簡単な鎧
      k.b(0.08, 0.86, 0.46, LEATHER, 0, 1.22, 0, k.R, 0, 0, 0.55);
      // 重い籠手（大きく、とげ付き）
      for (const a of k.arms) {
        k.b(0.32, 0.4, 0.34, iron, 0, -0.5, 0, a);
        k.b(0.34, 0.06, 0.36, metal(0x546e7a), 0, -0.32, 0, a);
        for (const z of [-0.08, 0.08]) k.cn(0.03, 0.1, metal(0x546e7a), 0.17, -0.5, z, a, 0, 0, -Math.PI / 2, 4);
      }
      k.belt(LEATHER, metal(0x9e9e9e));
      // 腰に下げた鎧のかけら（割れた板をひもで）
      for (const [x, z, r] of [[-0.26, 0.22, 0.3], [0.04, 0.26, -0.2], [0.3, 0.16, 0.5], [-0.1, -0.26, 0.1]]) {
        k.b(0.02, 0.1, 0.02, 0x3e2723, x, 0.88, z);
        const p = k.b(0.14, 0.16, 0.03, iron, x, 0.76, z, k.R, 0, 0, r);
        p.add(k.cn(0.05, 0.08, iron, 0.06, -0.08, 0, p, Math.PI, 0, 0, 3));
      }
      k.shins(metal(0x78909c), -0.4, -0.72);
      k.boots(0x3e2723, 0.14);
    },
  },
  // エクソシスト：黒い神父服に白いストール、十字架
  exorcist: {
    body: 0x1a1a1e, pants: 0x1a1a1e,
    make(k) {
      k.hair(0xd7ccc8, 'short');
      k.b(0.5, 0.1, 0.48, 0x1a1a1e, 0, 1.6, 0); // 立ち襟
      k.b(0.1, 0.06, 0.02, 0xffffff, 0, 1.6, 0.245); // 白いカラー
      k.skirt(0x1a1a1e, 1.0, 0.08, 0.14);
      for (let i = 0; i < 6; i++) k.sp(0.025, 0x424242, 0, 1.5 - i * 0.12, 0.215); // 前のボタン
      // 白いストール（金の十字の刺繍）
      for (const x of [-0.14, 0.14]) {
        k.b(0.1, 1.4, 0.02, 0xfffde7, x, 0.88, 0.235 + (x > 0 ? 0 : 0.001));
        k.b(0.04, 0.12, 0.012, metal(GOLD), x, 0.36, 0.25);
        k.b(0.1, 0.04, 0.012, metal(GOLD), x, 0.38, 0.25);
      }
      k.b(0.6, 0.12, 0.5, 0xfffde7, 0, 1.58, 0);
      k.belt(0x2a2a2e, null, 1.0);
      // 銀の十字架（首から胸へ）
      const silver = metal(0xe0e0e0);
      k.b(0.02, 0.3, 0.02, silver, 0, 1.46, 0.24);
      k.b(0.06, 0.24, 0.03, silver, 0, 1.2, 0.25);
      k.b(0.18, 0.06, 0.03, silver, 0, 1.25, 0.25);
      k.boots(0x0d0d0d, 0.12);
    },
  },
  // 吸着爆弾魔：ツナギに小さな爆弾をいくつも貼り付ける、粘着テープ
  stickybomber: {
    body: 0xff7043, pants: 0xff7043,
    make(k) {
      k.hair(0x212121, 'spiky');
      k.b(0.56, 0.06, 0.56, 0x616161, 0, 2.0, 0); // ゴーグルのバンド
      // ツナギの胸当て
      k.b(0.08, 0.3, 0.02, 0xd84315, -0.18, 1.48, 0.215);
      k.b(0.08, 0.3, 0.02, 0xd84315, 0.18, 1.48, 0.215);
      k.b(0.4, 0.3, 0.03, 0xd84315, 0, 1.2, 0.22);
      // 貼り付けた小さな爆弾（黒い玉に灰色のテープ×）
      const bomb = (x, y, z, parent = k.R) => {
        k.sp(0.065, 0x212121, x, y, z, parent);
        k.b(0.12, 0.025, 0.01, 0x9e9e9e, x, y, z + (z > 0 ? 0.06 : -0.06), parent, 0, 0, 0.6);
        k.b(0.12, 0.025, 0.01, 0x9e9e9e, x, y, z + (z > 0 ? 0.06 : -0.06), parent, 0, 0, -0.6);
        k.sp(0.02, glow(0xff1744), x + 0.04, y + 0.05, z + (z > 0 ? 0.04 : -0.04), parent);
      };
      for (const [x, y, z] of [[-0.2, 1.42, 0.24], [0.16, 1.06, 0.24], [-0.1, 0.96, 0.24], [0.18, 1.4, -0.24], [-0.16, 1.1, -0.24]]) bomb(x, y, z);
      bomb(0, -0.3, 0.13, k.arms[0]);
      bomb(0, -0.3, 0.17, k.legs[1]);
      // 腰の粘着テープ（灰色の輪）
      k.belt(0x3e2723, metal(0x9e9e9e), 0.94);
      k.cy(0.12, 0.12, 0.08, 0x9e9e9e, 0.38, 0.84, 0.06, k.R, 0, 0, Math.PI / 2, 12);
      k.cy(0.06, 0.06, 0.09, 0x5d4037, 0.38, 0.84, 0.06, k.R, 0, 0, Math.PI / 2, 10);
      k.gloves(0x424242, 0.18);
      k.boots(0x3e2723, 0.24);
    },
  },
  // 鐘撞き：修道士の茶色いローブ、腰の小さな鐘
  bellringer: {
    body: 0x6d4c41, pants: 0x4e342e,
    make(k) {
      k.hair(0x8d6e63, 'short');
      k.b(0.3, 0.06, 0.3, SKIN, 0, 2.205, -0.02); // 頭頂の剃り
      k.hood(0x6d4c41, true);
      k.skirt(0x6d4c41, 1.0, 0.08, 0.16);
      k.sleeves(0x6d4c41, true, 0.54);
      // 縄の帯（結び目の垂れ）
      k.belt(0xd7ccc8, null);
      k.b(0.05, 0.4, 0.05, 0xd7ccc8, 0.12, 0.76, 0.25);
      k.sp(0.04, 0xd7ccc8, 0.12, 0.56, 0.25);
      // 腰の小さな鐘（金色）
      k.b(0.02, 0.1, 0.02, 0x5d4037, -0.24, 0.9, 0.25);
      k.cy(0.05, 0.11, 0.16, metal(0xffe082), -0.24, 0.78, 0.25, k.R, 0, 0, 0, 10);
      k.cy(0.115, 0.115, 0.02, metal(0xe6b422), -0.24, 0.7, 0.25, k.R, 0, 0, 0, 10);
      k.sp(0.03, metal(0xe6b422), -0.24, 0.66, 0.25);
      k.b(0.08, 0.14, 0.02, metal(0xffe082), 0, 1.38, 0.22); // 胸の鐘の印
      k.boots(0x3e2723, 0.08);
    },
  },
  // 庭師：麦わら帽子とオーバーオール、じょうろ
  gardener: {
    body: 0xf8bbd0, pants: 0x5c7cb0,
    make(k) {
      k.hair(0x8d5a2b, 'tied');
      // 麦わら帽子（ピンクのリボン）
      const straw = 0xe8cf7a;
      k.cy(0.48, 0.48, 0.04, straw, 0, 2.14, 0, k.R, 0, 0, 0, 12);
      k.cy(0.26, 0.29, 0.2, straw, 0, 2.25, 0, k.R, 0, 0, 0, 10);
      k.cy(0.295, 0.295, 0.06, 0xf06292, 0, 2.18, 0, k.R, 0, 0, 0, 10);
      // オーバーオール（デニムの胸当てと肩ひも・ポケット）
      const den = 0x5c7cb0;
      k.b(0.44, 0.36, 0.03, den, 0, 1.18, 0.22);
      k.b(0.08, 0.36, 0.02, den, -0.18, 1.44, 0.215);
      k.b(0.08, 0.36, 0.02, den, 0.18, 1.44, 0.215);
      for (const x of [-0.18, 0.18]) k.sp(0.03, metal(GOLD), x, 1.32, 0.235);
      k.b(0.74, 0.18, 0.46, den, 0, 0.92, 0);
      k.b(0.16, 0.12, 0.03, 0x4a68a0, 0, 1.18, 0.24);
      k.sp(0.04, 0xf06292, 0, 1.2, 0.26); // 胸ポケットの花
      k.gloves(0x8bc34a, 0.18);
      k.boots(0x6d4c41, 0.26);
      // 背中のじょうろ
      const can = 0x7cb342;
      k.cy(0.14, 0.15, 0.3, can, 0.08, 1.2, -0.36, k.R, 0, 0, 0, 10);
      k.cy(0.03, 0.04, 0.36, can, 0.28, 1.32, -0.36, k.R, 0, 0, -0.9);
      k.cy(0.06, 0.03, 0.06, can, 0.42, 1.42, -0.36, k.R, 0, 0, -0.9);
      k.tor(0.1, 0.02, can, -0.06, 1.3, -0.36, k.R);
    },
  },
  // 残響術士：波紋模様のローブ、音符の飾り
  echomage: {
    body: 0xb388ff, pants: 0x4a2f80,
    make(k) {
      k.hair(0x311b92, 'long');
      k.skirt(0xb388ff, 1.0, 0.1, 0.14);
      k.sleeves(0xb388ff, true, 0.52);
      // 波紋（半円の輪を重ねる）
      const wv = glow(0xe1bee7);
      for (const [x, y, z] of [[0, 0.32, 0.29], [0, 1.3, -0.22]]) for (let i = 0; i < 3; i++) k.tor(0.08 + i * 0.07, 0.01, wv, x, y, z, k.R, 0, 0, 0);
      for (const a of k.arms) k.tor(0.14, 0.012, wv, 0, -0.5, 0, a, Math.PI / 2);
      k.belt(0x4a2f80, null);
      // 音符の飾り（髪とローブ）
      const note = (x, y, z, s = 1, c = glow(0xffd54f)) => {
        k.sp(0.04 * s, c, x, y, z).scale.z = 0.5;
        k.b(0.015 * s, 0.14 * s, 0.015, c, x + 0.035 * s, y + 0.07 * s, z);
        k.b(0.05 * s, 0.02 * s, 0.015, c, x + 0.055 * s, y + 0.13 * s, z, k.R, 0, 0, -0.4);
      };
      note(0.2, 2.06, 0.22, 1.4);
      note(-0.18, 1.3, 0.225);
      note(0.14, 0.62, 0.285, 1.2, glow(0xffffff));
    },
  },
  // 先駆け：背中の旗、軽い鎧に赤いはちまき（突撃隊長）
  vanguard: {
    body: 0x8d3a2a, pants: 0x3e2723,
    make(k) {
      k.hair(0x1a1a1a, 'spiky');
      k.headband(0xef5350);
      const ar = metal(0x9e9e9e);
      k.chest(ar, 1.56, 1.06, 0.47);
      k.b(0.2, 0.2, 0.02, 0xef5350, 0, 1.32, 0.245, k.R, 0, 0, Math.PI / 4);
      k.pads(ar, 0.32, 0.14);
      for (const a of k.arms) k.b(0.33, 0.04, 0.33, 0xef5350, 0, -0.06, 0, a);
      k.gloves(ar, 0.24);
      k.belt(0x3e2723, metal(GOLD));
      k.loincloth(0xef5350, 0.38);
      k.shins(ar, -0.36, -0.7);
      k.boots(0x3e2723, 0.14);
      // 背中の旗（竿と赤い旗、白い印）
      k.b(0.04, 1.5, 0.04, 0x5d4037, 0.12, 1.7, -0.32);
      k.b(0.4, 0.04, 0.04, 0x5d4037, 0.3, 2.42, -0.32);
      const flag = k.b(0.4, 0.62, 0.02, 0xef5350, 0.32, 2.1, -0.32);
      k.cy(0.09, 0.09, 0.025, 0xfafafa, 0.32, 2.12, -0.32, k.R, Math.PI / 2, 0, 0, 12);
      k.tick((t) => { flag.rotation.y = Math.sin(t * 4) * 0.12; });
    },
  },
  // 指揮者：燕尾服、指揮棒（左手）
  conductor: {
    body: 0x1a1a1e, pants: 0x1a1a1e,
    make(k) {
      k.hair(0xeeeeee, 'messy');
      // 燕尾服（白いシャツ・藤色の蝶ネクタイ・長い燕尾）
      k.b(0.3, 0.6, 0.02, 0xfafafa, 0, 1.28, 0.215);
      k.b(0.06, 0.6, 0.03, 0x1a1a1e, -0.16, 1.28, 0.22, k.R, 0, 0, -0.25);
      k.b(0.06, 0.6, 0.03, 0x1a1a1e, 0.16, 1.28, 0.22, k.R, 0, 0, 0.25);
      k.cn(0.06, 0.1, 0xce93d8, -0.06, 1.54, 0.23, k.R, 0, 0, Math.PI / 2, 4);
      k.cn(0.06, 0.1, 0xce93d8, 0.06, 1.54, 0.23, k.R, 0, 0, -Math.PI / 2, 4);
      k.b(0.14, 0.12, 0.02, 0xce93d8, 0.2, 1.42, 0.225); // 胸のハンカチ
      k.b(0.3, 0.7, 0.04, 0x1a1a1e, -0.15, 0.6, -0.23, k.R, -0.08);
      k.b(0.3, 0.7, 0.04, 0x1a1a1e, 0.15, 0.6, -0.23, k.R, -0.08);
      k.b(0.75, 0.06, 0.47, 0xce93d8, 0, 0.98, 0); // 腰のカマーバンド
      for (const a of k.arms) k.b(0.23, 0.06, 0.25, 0xfafafa, 0, -0.58, 0, a); // シャツの袖口
      k.gloves(0xfafafa, 0.12);
      k.boots(0x0d0d0d, 0.12);
      // 左手の指揮棒
      k.b(0.025, 0.5, 0.025, 0xfafafa, 0, -0.92, 0.08, k.arms[0], -0.4);
      k.b(0.05, 0.1, 0.05, 0x5d4037, 0, -0.74, 0.02, k.arms[0], -0.4);
    },
  },
  // 献身者：白い修道服に赤いストール、包帯
  sacrifice: {
    body: 0xfafafa, pants: 0xeeeeee,
    make(k) {
      // 白いヴェール（頭巾）
      k.hood(0xfafafa);
      k.b(0.6, 0.6, 0.1, 0xfafafa, 0, 1.6, -0.3);
      k.b(0.52, 0.06, 0.04, 0xef9a9a, 0, 2.1, 0.27);
      k.skirt(0xfafafa, 1.0, 0.06, 0.16);
      k.sleeves(0xfafafa, true, 0.52);
      // 赤いストール
      for (const x of [-0.14, 0.14]) k.b(0.1, 1.4, 0.02, 0xef9a9a, x, 0.86, 0.235);
      k.b(0.6, 0.12, 0.5, 0xef9a9a, 0, 1.58, 0);
      k.belt(0xef9a9a, null, 1.0);
      // 包帯（手と首）
      for (const a of k.arms) for (let i = 0; i < 4; i++) k.b(0.2, 0.03, 0.22, 0xf5f0e6, 0, -0.56 - i * 0.04, 0, a, 0, 0, (i % 2 ? 0.1 : -0.1));
      k.b(0.36, 0.05, 0.36, 0xf5f0e6, 0, 1.64, 0, k.R, 0, 0, 0.08);
      k.b(0.08, 0.06, 0.02, 0xd32f2f, 0.16, 1.66, 0.19); // にじんだ血
      k.b(0.05, 0.16, 0.03, metal(GOLD), 0, 1.32, 0.245);
      k.b(0.12, 0.05, 0.03, metal(GOLD), 0, 1.36, 0.245);
    },
  },
};
