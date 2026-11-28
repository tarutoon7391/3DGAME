// ステージの絵：迷いの森（cave）。霧の森の奥、生け垣の迷路の先に口を開けた苔むした魔窟
// 見どころは真ん中（x 600〜1320・y 250〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, rgba, mix, sky, soft, rays, skyPass, lightPass } from './art_kit.js';
import { fog } from './art_air.js';
import { embers, flame, mottle } from './art_fx.js';
import { poly, rect, jagged, paint, fillPts, pine, deadTree, leafMass } from './art_shapes.js';

const MZ = { hz: 470, F: 520, hc: 8, wh: 1.7, vx: 960 }; // 迷路の透視（地平・焦点・目の高さ・生け垣の高さ）
const pj = (X, Z, Y) => [MZ.vx + (X * MZ.F) / Z, MZ.hz + ((MZ.hc - Y) * MZ.F) / Z];

/** 生け垣の迷路：地面の格子に壁の箱を置き、奥から手前・外から内の順に描く。真ん中の通路は魔窟まで空ける */
function hedgeMaze(P, r, fogC) {
  const g = P.g;
  const T = 0.34;
  const boxes = [];
  for (let z = 8; z <= 28; z += 2) {
    for (let c = -6; c <= 6; c++) if (c && r() < 0.42) boxes.push([c * 2 - 1 - T, c * 2 + 1 + T, z - T, z + T]);
  }
  for (let z = 6; z < 30; z += 2) {
    for (let c = -7; c <= 6; c++) {
      const x = c * 2 + 1;
      if (r() < (Math.abs(x) === 1 ? 0.8 : 0.5)) boxes.push([x - T, x + T, z - T, z + 2 + T]);
    }
  }
  boxes.sort((a, b) => b[3] - a[3] || Math.abs(b[0] + b[1]) - Math.abs(a[0] + a[1]));
  // 地面：遠くは霧に溶ける。真ん中の土の道は魔窟の光で明るい
  const far = pj(0, 40, 0)[1];
  const near = pj(0, 4.5, 0)[1];
  const gg = g.createLinearGradient(0, far, 0, near);
  gg.addColorStop(0, rgba(fogC, 0));
  gg.addColorStop(0.05, fogC);
  gg.addColorStop(0.14, mix('#3a5a40', fogC, 0.6));
  gg.addColorStop(0.45, '#1c3020');
  gg.addColorStop(1, '#06100a');
  fillPts(g, [pj(-60, 40, 0), pj(60, 40, 0), pj(80, 4.5, 0), pj(-80, 4.5, 0)], gg);
  const pg = g.createLinearGradient(0, pj(0, 40, 0)[1], 0, near);
  pg.addColorStop(0, '#d8b07a');
  pg.addColorStop(0.3, mix('#6a6248', fogC, 0.3));
  pg.addColorStop(1, '#1e1c12');
  fillPts(g, [pj(-0.7, 40, 0), pj(0.7, 40, 0), pj(0.9, 4.5, 0), pj(-0.9, 4.5, 0)], pg);
  const { wh } = MZ;
  for (const [x0, x1, z0, z1] of boxes) {
    const k = Math.min(1, Math.max(0, ((z0 + z1) / 2 - 7) / 24)) ** 0.8;
    const side = x0 > 0 ? x0 : x1 < 0 ? x1 : null;
    if (side !== null) fillPts(g, [pj(side, z0, 0), pj(side, z1, 0), pj(side, z1, wh), pj(side, z0, wh)], mix('#1c3c22', fogC, k * 0.82));
    fillPts(g, [pj(x0, z0, 0), pj(x1, z0, 0), pj(x1, z0, wh), pj(x0, z0, wh)], mix('#0e2414', fogC, k * 0.8));
    fillPts(g, [pj(x0, z0, wh), pj(x1, z0, wh), pj(x1, z1, wh), pj(x0, z1, wh)], mix('#36683a', fogC, k * 0.75));
    // 上の縁の明るい葉（手前ほど太い）
    const [ax, ay] = pj(x0, z0, wh);
    const [bx, by] = pj(x1, z0, wh);
    g.strokeStyle = mix('#7cb45c', fogC, k * 0.7);
    g.lineWidth = Math.max(0.8, 22 / z0);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  // 手前の生け垣の葉の凹凸（上の縁に小さな葉の塊）
  const leaves = new Path2D();
  for (const [x0, x1, z0] of boxes) {
    if (z0 > 13) continue;
    const [ax, ay] = pj(x0, z0, wh);
    const [bx] = pj(x1, z0, wh);
    const s = 70 / z0;
    for (let x = ax; x < bx; x += s * rr(r, 1.2, 2)) {
      leaves.moveTo(x + s, ay);
      leaves.ellipse(x, ay + s * 0.2, s, s * 0.7, 0, 0, TAU);
    }
  }
  g.fillStyle = '#2e5a30';
  g.fill(leaves);
}

/** 苔むした岩の丘と魔窟の口（奥に赤い光、牙のような鍾乳石、垂れた苔、両脇の石柱と篝火） */
function caveHill(P, r, fogC) {
  const g = P.g;
  const hill = new Path2D();
  poly(hill, jagged(r, [[520, 610], [566, 530], [600, 500], [640, 450], [700, 420], [742, 372], [806, 352], [860, 318], [930, 312], [990, 296], [1046, 318], [1116, 330], [1170, 372], [1236, 400], [1272, 450], [1330, 498], [1360, 540], [1400, 610]], 14, 4));
  // 丘の上の木（霧で淡い）
  const trees = new Path2D();
  for (let x = 620; x < 1310; x += rr(r, 22, 46)) {
    const t = (x - 620) / 690;
    const y = 480 - Math.sin(Math.PI * t) * 168 + rr(r, -6, 6);
    if (r() < 0.3) leafMass(trees, r, x, y - 40, rr(r, 30, 50), rr(r, 30, 46), 14, [8, 16]);
    else pine(trees, r, x, y + 16, rr(r, 90, 190), { w: 0.3 });
  }
  g.fillStyle = mix('#2c4a3a', fogC, 0.48);
  g.fill(trees);
  fog(P, r, { y: 320, h: 70, color: fogC, a: 0.35, x0: 520, x1: 1400 });
  paint(P, hill, { top: '#20362a', bot: '#101c14', y0: 300, y1: 620, light: { x: 900, y: 180, rad: 560, color: '#cfe8b0', a: 0.24 }, rim: { color: '#b8e090', a: 0.6 }, rimW: 2 });
  // 岩の面・苔（丘の中だけ。苔はぼかした層で柔らかく）
  g.save();
  g.clip(hill);
  const faces = new Path2D();
  for (let i = 0; i < 30; i++) {
    const x = rr(r, 540, 1380);
    const y = rr(r, 330, 600);
    const w = rr(r, 30, 90);
    const h = rr(r, 40, 110);
    poly(faces, jagged(r, [[x, y], [x + w, y + h * 0.1], [x + w * 0.8, y + h], [x - w * 0.1, y + h * 0.8]], 5, 3));
  }
  g.fillStyle = 'rgba(0,0,0,.26)';
  g.fill(faces);
  soft(P, { f: 0.5, blur: 3, alpha: 0.85 }, (lg) => {
    lg.clip(hill);
    for (let i = 0; i < 40; i++) {
      const x = rr(r, 540, 1380);
      const y = rr(r, 300, 560);
      lg.fillStyle = r() < 0.6 ? 'rgba(96,150,70,.45)' : 'rgba(150,200,100,.35)';
      lg.beginPath();
      lg.ellipse(x, y, rr(r, 20, 70), rr(r, 6, 16), rr(r, -0.25, 0.25), 0, TAU);
      lg.fill();
    }
  });
  g.restore();
  // 魔窟の口
  const mouth = new Path2D();
  poly(mouth, jagged(r, [[846, 580], [842, 508], [860, 450], [892, 412], [934, 388], [978, 382], [1020, 396], [1054, 428], [1074, 482], [1080, 580]], 7, 3));
  const mg = g.createRadialGradient(962, 572, 0, 962, 548, 210);
  mg.addColorStop(0, '#ffe8b0');
  mg.addColorStop(0.1, '#ffa848');
  mg.addColorStop(0.3, '#b8441a');
  mg.addColorStop(0.58, '#3a120a');
  mg.addColorStop(1, '#0a0604');
  g.fillStyle = mg;
  g.fill(mouth);
  g.save();
  g.clip(mouth);
  const st = new Path2D();
  for (let i = 0; i < 7; i++) rect(st, 962 - (30 + i * 16), 510 + i * 10, 60 + i * 32, 4 + i * 0.6);
  g.fillStyle = 'rgba(40,12,6,.5)';
  g.fill(st);
  const teeth = new Path2D();
  for (let i = 0; i < 9; i++) {
    const tx = 870 + i * 24 + rr(r, -6, 6);
    const L = rr(r, 26, 70) * (1 - Math.abs(i - 4) / 7);
    poly(teeth, [[tx - 9, 378], [tx + rr(r, -2, 2), 388 + L], [tx + 9, 378]]);
  }
  for (const [tx, L] of [[866, 50], [892, 30], [1040, 44], [1062, 62]]) poly(teeth, [[tx - 10, 588], [tx, 588 - L], [tx + 10, 588]]);
  g.fillStyle = '#100604';
  g.fill(teeth);
  g.restore();
  g.strokeStyle = 'rgba(255,170,90,.45)';
  g.lineWidth = 2;
  g.stroke(mouth);
  // 口の上から垂れる苔
  g.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const x = rr(r, 850, 1076);
    const y0 = 392 + Math.abs(x - 962) * 0.42 - 6;
    const L = rr(r, 16, 66);
    g.strokeStyle = r() < 0.5 ? '#2a5426' : '#4e8a3c';
    g.lineWidth = rr(r, 1.6, 3.4);
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + rr(r, -6, 6), y0 + L * 0.5, x + rr(r, -4, 4), y0 + L);
    g.stroke();
  }
  // 両脇の石柱と篝火
  const pil = new Path2D();
  for (const x of [796, 1128]) {
    poly(pil, jagged(r, [[x - 22, 598], [x - 18, 478], [x - 8, 458], [x + 10, 462], [x + 20, 484], [x + 24, 598]], 3, 2));
    rect(pil, x - 16, 450, 32, 9);
  }
  g.fillStyle = '#14221a';
  g.fill(pil);
  g.strokeStyle = 'rgba(150,200,110,.35)';
  g.lineWidth = 1.4;
  g.stroke(pil);
  flame(P, 796, 450, 26);
  flame(P, 1128, 450, 26);
  lightPass(P, [[962, 560, 380, '#ff7a30', 0.42, 0.7], [962, 584, 150, '#ffd08a', 0.38, 0.6]]);
}

/** 手前の大木（左右の縁）と、上の葉の天井・垂れたつる */
function frameTrees(P, r) {
  const g = P.g;
  const p = new Path2D();
  for (const [x, w, lean] of [[70, 86, 0.02], [250, 40, -0.03], [1690, 48, 0.03], [1860, 96, -0.02]]) {
    poly(p, [[x - w * 0.75, DH + 20], [x - w * 0.5, DH - 120], [x - w * 0.42 + lean * 900, -40], [x + w * 0.42 + lean * 900, -40], [x + w * 0.5, DH - 120], [x + w * 0.85, DH + 20]]);
    for (const s of [-1, 1]) poly(p, [[x + s * w * 0.4, DH - 140], [x + s * w * 1.6, DH + 20], [x + s * w * 0.3, DH + 20]]);
  }
  // 枝（枝分かれ）と葉の塊
  deadTree(p, r, 120, 300, 520, { lean: 0.9, spread: 0.55, depth: 5, w: 0.03 });
  deadTree(p, r, 1810, 260, 560, { lean: -0.9, spread: 0.55, depth: 5, w: 0.03 });
  for (let i = 0; i < 34; i++) {
    const left = i % 2 === 0;
    const x = left ? rr(r, -80, 640) : rr(r, 1280, DW + 80);
    const edge = left ? 1 - x / 640 : (x - 1280) / 640;
    leafMass(p, r, x, rr(r, -40, 60 + edge * 160), rr(r, 60, 130), rr(r, 36, 70), 26, [10, 26]);
  }
  for (let i = 0; i < 10; i++) leafMass(p, r, rr(r, 560, 1360), rr(r, -70, -20), rr(r, 80, 140), 40, 20, [10, 24]);
  const fg = g.createLinearGradient(0, 0, 0, DH);
  fg.addColorStop(0, '#06100a');
  fg.addColorStop(1, '#030805');
  g.fillStyle = fg;
  g.fill(p);
  // 幹の左の縁に霧の光
  g.strokeStyle = 'rgba(170,210,180,.12)';
  g.lineWidth = 3;
  for (const [x, w, lean] of [[70, 86, 0.02], [1690, 48, 0.03]]) {
    g.beginPath();
    g.moveTo(x + w * 0.5, DH - 120);
    g.lineTo(x + w * 0.42 + lean * 900, 200);
    g.stroke();
  }
  // 垂れたつる
  g.strokeStyle = '#08120c';
  g.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const x = r() < 0.5 ? rr(r, 0, 640) : rr(r, 1280, DW);
    const L = rr(r, 60, 320);
    g.lineWidth = rr(r, 1.5, 4);
    g.beginPath();
    g.moveTo(x, 0);
    g.quadraticCurveTo(x + rr(r, -20, 20), L * 0.5, x + rr(r, -14, 14), L);
    g.stroke();
  }
}

function paintCave(P) {
  const { g, r } = P;
  const fogC = '#a6c8ae';
  skyPass(P, [[0, '#0a1810'], [0.2, '#1e3a2c'], [0.36, '#4e7664'], [0.46, '#8cb49c'], [0.53, '#a8caae'], [0.62, '#7a9e84'], [1, '#14241a']],
    [[960, 400, 900, '#e4f6d0', 0.32, 0.55], [700, 120, 520, '#f4fad8', 0.2], [962, 560, 520, '#ff9a50', 0.14, 0.5]]);
  // 奥の森（2層。奥ほど霧で白い）。手前の層は真ん中（丘）を空ける
  for (const [y, h, col, gap] of [[540, [220, 420], mix('#5e8a74', fogC, 0.45), [24, 56]], [610, [280, 560], '#355a46', [30, 70]]]) {
    const p = new Path2D();
    for (let x = -60; x < DW + 60; x += rr(r, gap[0], gap[1])) {
      if (y > 580 && x > 560 && x < 1360) continue;
      pine(p, r, x, y + rr(r, -10, 10), rr(r, h[0], h[1]), { w: 0.26, lean: rr(r, -0.02, 0.02) });
    }
    g.fillStyle = col;
    g.fill(p);
    fog(P, r, { y: y - 70, h: 130, color: fogC, a: 0.5 });
  }
  P.mark('forest');
  caveHill(P, r, fogC);
  P.mark('cave');
  fog(P, r, { y: 560, h: 60, color: fogC, a: 0.5 });
  hedgeMaze(P, r, fogC);
  fog(P, r, { y: 584, h: 44, color: fogC, a: 0.6 });
  fog(P, r, { y: 640, h: 60, color: fogC, a: 0.3 });
  P.mark('maze');
  // 木漏れ日・手前の木・蛍
  rays(P, r, { x: 380, y: -220, n: 10, len: 1300, ang: Math.PI / 2 - 0.42, spread: 0.32, w0: 60, w1: [24, 80], color: '#eef8c8', a: 0.15, blur: 10 });
  frameTrees(P, r);
  embers(P, r, { n: 80, x0: 160, x1: 1760, y0: 260, y1: 1000, color: '#c8f070', core: '#f4ffc8', size: [1, 2.6], streak: 0, a: 0.8 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.4 }, (lg, Q) => sky(Q, [[0, '#3a7a6a'], [0.5, '#808080'], [1, '#2a4a22']]));
  mottle(P, r, { n: 30, a: 0.22, light: '#d8f0c0', dark: '#001008' });
  P.mark('fg');
  return { bloom: { a: 0.42, contrast: 2.1, blur: 30 }, vignette: { a: 0.62, inner: 0.42, cy: 0.48 } };
}

export const FOREST = { cave: paintCave };
