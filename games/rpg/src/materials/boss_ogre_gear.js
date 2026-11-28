// 人型ボスの手と武器（W2 材質担当 M）。boss_ogre.js から使う
// 手：右手は武器の柄を握った拳（指が柄に巻きつき、爪が見える）、左手は開いた鉤爪
// 武器（右手の先の club グループの中。-Y が先）：大剣は黒鉄の刃＋刃先の細い明るい縁（光らない）、大鎌は黒鉄の刃に魔力の光る縁、
//   杖は光る玉、槍は鋼の穂先、金棒・槌は鋲つき
import * as THREE from 'three';
import { cached, kit, tube, spikeGeo, shadeY, hornGeo, aim, peak } from './monster_parts.js';

const S4 = shadeY(spikeGeo(4), 0.55, 1.1);
const B = new THREE.SphereGeometry(1, 8, 6);
const B2 = new THREE.SphereGeometry(1, 10, 7);
const CLAW = 0.25; // 爪は体の形に入れて暗く塗る（頂点色の明るさ）。描画の回数を増やさないため

/** 右手：柄（原点の下 -0.7 を通る縦の線）を握った拳。手の甲は外（+X）、指は前を回って内側へ */
export function fist(K, M) {
  K.add('body', { g: B2, p: [0.03, -0.665, 0.0], s: [0.075, 0.085, 0.08], acc: peak([1, 0.2, 0.2], 0.5, 1, 0.5) }, M); // 手の甲
  for (let i = 0; i < 4; i++) {
    const y = -0.635 - i * 0.04;
    const r = 0.027 - i * 0.002;
    K.add('body', { g: tube([[0.05, y, -0.01, r, r], [0.055, y - 0.004, 0.055, r, r], [0.0, y - 0.008, 0.08, r * 0.95, r * 0.95], [-0.045, y - 0.01, 0.045, r * 0.85, r * 0.85]], { sides: 6, cap0: 0.01, cap1: 0.012 }), acc: i === 0 ? 0.3 : 0 }, M);
    K.add('body', { g: S4, p: [-0.055, y - 0.01, 0.03], dir: [-0.55, -0.1, -0.85], s: [0.016, 0.05, 0.014], c: CLAW }, M);
  }
  // 親指（後ろから柄を押さえる）
  K.add('body', { g: tube([[0.03, -0.62, -0.05, 0.03, 0.03], [-0.02, -0.64, -0.07, 0.027, 0.027], [-0.05, -0.665, -0.035, 0.024, 0.024]], { sides: 6, cap0: 0.01, cap1: 0.012 }) }, M);
  K.add('body', { g: S4, p: [-0.06, -0.67, -0.02], dir: [-0.4, -0.2, 0.9], s: [0.015, 0.045, 0.013], c: CLAW }, M);
}

/** 左手：少し開いて曲げた鉤爪の手（指先に黒い爪） */
export function claw(K, M) {
  K.add('body', { g: B2, p: [0.01, -0.68, 0.01], s: [0.07, 0.09, 0.085], acc: peak([1, 0.2, 0.2], 0.5, 1, 0.5) }, M);
  for (let i = 0; i < 4; i++) {
    const z = -0.05 + i * 0.034;
    const r = 0.025 - Math.abs(i - 1.5) * 0.002;
    const a = [0.0, -0.74, z];
    const b = [0.02, -0.82, z * 1.25 + 0.01];
    const c = [0.055, -0.88, z * 1.35 + 0.02];
    K.add('body', { g: tube([[...a, r, r], [...b, r * 0.92, r * 0.92], [...c, r * 0.8, r * 0.8]], { sides: 6, up: [0, 0, -1], cap0: 0.01, cap1: 0.01 }) }, M);
    K.add('body', { g: hornGeo(0.07, r * 0.75, 0.9, 4, 3), m: aim(c, [0.45, -0.5, z * 0.8], [-1, 0, 0], 1), c: CLAW }, M);
  }
  K.add('body', { g: tube([[-0.03, -0.66, 0.06, 0.028, 0.028], [-0.02, -0.74, 0.1, 0.025, 0.025], [0.01, -0.8, 0.11, 0.022, 0.022]], { sides: 6, up: [0, 0, -1], cap0: 0.01, cap1: 0.01 }) }, M);
  K.add('body', { g: hornGeo(0.06, 0.017, 0.9, 4, 3), m: aim([0.015, -0.81, 0.11], [0.4, -0.6, 0.2], [-1, 0, 0], 1), c: CLAW }, M);
}

/** 武器の形（材質ごと）。grip＝柄、blade＝刃の黒鉄、edge＝刃先の明るい縁、steel＝鍔・金具、stud＝鋲、glow＝光る所（杖の玉・大鎌の刃の縁） */
export function weaponKit(kind) {
  return cached(`ogreWpn2_${kind}`, () => {
    const K = kit();
    const { add } = K;
    if (kind === 'sword') {
      // 刃は菱形の断面（中央の稜と両側の刃）。刃先の縁だけ明るく磨いた鋼
      add('grip', { g: tube([[0, 0.12, 0, 0.038, 0.038], [0, -0.12, 0, 0.042, 0.042]], { sides: 6, up: [0, 0, -1] }) });
      add('blade', { g: tube([[0, -0.15, 0, 0.09, 0.026], [0, -0.5, 0, 0.088, 0.025], [0, -1.2, 0, 0.078, 0.022], [0, -1.48, 0, 0.05, 0.016], [0, -1.66, 0, 0.004, 0.004]], { sides: 4, up: [0, 0, -1], phase: 0, cap0: true, cap1: false }) });
      for (const sd of [-1, 1]) add('edge', { g: tube([[sd * 0.086, -0.17, 0, 0.011, 0.007], [sd * 0.08, -1.2, 0, 0.011, 0.007], [sd * 0.05, -1.48, 0, 0.009, 0.006], [sd * 0.004, -1.665, 0, 0.003, 0.003]], { sides: 4, up: [0, 0, -1], phase: 0, cap0: true, cap1: true }) });
      add('steel', { g: new THREE.BoxGeometry(0.4, 0.06, 0.1), p: [0, -0.14, 0] });
      for (const sd of [-1, 1]) add('steel', { g: S4, p: [sd * 0.2, -0.14, 0], dir: [sd, -0.35, 0], s: [0.035, 0.11, 0.035] });
      add('steel', { g: B, p: [0, 0.15, 0], s: [0.055, 0.055, 0.055] });
    } else if (kind === 'staff') {
      add('grip', { g: tube([[0, 0.55, 0, 0.035, 0.035], [0, -0.3, 0, 0.042, 0.042], [0, -0.95, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        add('steel', { g: hornGeo(0.42, 0.03, -0.9, 5, 5, [1, 1]), p: [Math.sin(a) * 0.06, -0.95, Math.cos(a) * 0.06], r: [Math.PI + 0.35, a, 0] });
      }
      add('steel', { g: tube([[0, -0.9, 0, 0.06, 0.06], [0, -1.0, 0, 0.07, 0.07]], { sides: 8, up: [0, 0, -1] }) });
      add('glow', { g: B2, p: [0, -1.17, 0], s: [0.15, 0.15, 0.15] });
    } else if (kind === 'scythe') {
      add('grip', { g: tube([[0, 0.5, 0, 0.035, 0.035], [0, -1.3, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      const arc = [];
      const rim = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const a = -0.2 + t * 1.9;
        const x = 0.05 + Math.sin(a) * 0.62;
        const y = -1.26 + (1 - Math.cos(a)) * 0.42;
        arc.push([x, y, 0, 0.11 * (1 - t) + 0.008, 0.022]);
        rim.push([x + Math.cos(a) * 0.0, y - (0.1 * (1 - t) + 0.004), 0, 0.012 * (1 - t * 0.6), 0.01]);
      }
      add('blade', { g: tube(arc, { sides: 4, up: [0, 0, 1] }) });
      add('glow', { g: tube(rim, { sides: 4, up: [0, 0, 1] }) }); // 刃の内側の縁（魔力で光る）
      add('steel', { g: tube([[0, -1.18, 0, 0.06, 0.06], [0, -1.34, 0, 0.06, 0.06]], { sides: 8, up: [0, 0, -1] }) });
      add('steel', { g: S4, p: [0, -1.45, 0], dir: [0, -1, 0], s: [0.04, 0.22, 0.04] });
    } else if (kind === 'spear') {
      add('grip', { g: tube([[0, 0.9, 0, 0.035, 0.035], [0, -1.5, 0, 0.04, 0.04]], { sides: 7, up: [0, 0, -1] }) });
      add('blade', { g: tube([[0, -1.55, 0, 0.05, 0.02], [0, -1.75, 0, 0.1, 0.026], [0, -2.0, 0, 0.06, 0.018], [0, -2.25, 0, 0.004, 0.004]], { sides: 4, up: [0, 0, -1], phase: 0, cap0: true, cap1: false }) });
      for (const sd of [-1, 1]) add('edge', { g: tube([[sd * 0.05, -1.56, 0, 0.008, 0.006], [sd * 0.098, -1.75, 0, 0.009, 0.006], [sd * 0.058, -2.0, 0, 0.008, 0.005], [sd * 0.004, -2.245, 0, 0.003, 0.003]], { sides: 4, up: [0, 0, -1], phase: 0 }) });
      add('steel', { g: tube([[0, -1.45, 0, 0.06, 0.06], [0, -1.56, 0, 0.05, 0.05]], { sides: 8, up: [0, 0, -1] }) });
    } else {
      // 金棒（mace は頭の大きな槌）。太い八角の棒に鋲を並べ、両端に鉄の輪
      const mace = kind === 'mace';
      add('grip', { g: tube([[0, 0.14, 0, 0.048, 0.048], [0, -0.28, 0, 0.05, 0.05]], { sides: 7, up: [0, 0, -1] }) });
      const len = mace ? 0.75 : 1.05;
      const rt = mace ? 0.07 : 0.09;
      const rb = mace ? 0.24 : 0.17;
      add('steel', { g: new THREE.CylinderGeometry(rt, rb, len, 8), p: [0, -0.28 - len / 2, 0] });
      const rows = mace ? 4 : 6;
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.5) / rows;
        const y = -0.28 - t * len;
        const rad = rt + (rb - rt) * t;
        for (let k = 0; k < 8; k++) {
          const a = ((k + (r % 2) * 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
          add('stud', { g: S4, p: [Math.sin(a) * rad, y, Math.cos(a) * rad], dir: [Math.sin(a), mace ? -0.2 : 0, Math.cos(a)], s: [0.032, mace ? 0.14 : 0.09, 0.032], c: 1 });
        }
      }
      add('stud', { g: new THREE.CylinderGeometry(rt + 0.025, rt + 0.03, 0.06, 10, 1, true), p: [0, -0.3, 0] });
      add('stud', { g: new THREE.CylinderGeometry(rb + 0.02, rb + 0.02, 0.07, 10, 1, true), p: [0, -0.28 - len + 0.04, 0] });
      add('stud', { g: S4, p: [0, -0.28 - len - 0.08, 0], dir: [0, -1, 0], s: [0.06, 0.18, 0.06], c: 1 });
    }
    return K.finish();
  });
}
