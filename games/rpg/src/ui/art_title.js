// タイトルの絵「魔窟の主」：黄昏から夜へ移る空、渦を巻く雲の下の崖の上の城塞、崖の腹に口を開けた魔窟（奥が赤く光る）
// 構図：真ん中（ロゴとメニューの後ろ）は暗く落ち着かせ、見どころは右（城塞と魔窟）と左（地平の残照・廃墟・枯れ木）に置く
// 重さ：なめらかな物（空・光・雲・霧・色調）は小さな canvas に描いて引き伸ばす（art_kit.js の soft）
import { DW, DH, TAU, rr, rgba, mix, sky, glow, disk, stars, soft, puff, fog, embers, mottle, rays } from './art_kit.js';
import { poly, rect, jagged, ridge, paint, deadTree, rock, lights, column, spire, arcade } from './art_shapes.js';

/** 魔窟の口の真ん中（設計の座標）。menu.js が光の揺らぎの飾りを重ねる位置にも使う */
export const TITLE_CAVE = { x: 1450, y: 820 };
const HZ = 668; // 地平（遠い山のふもと）
const SUN = { x: 380, y: HZ + 12 }; // 沈んだ日の名残
const EYE = { x: 1556, y: 150 }; // 渦の目（城塞の上）

/** 空・地平の光・渦の目の光（小さな canvas に描いて1回で引き伸ばす） */
function skyLayer(P) {
  soft(P, { f: 0.25 }, (lg, Q) => {
    sky(Q, [[0, '#040208'], [0.16, '#0b0512'], [0.32, '#1a0918'], [0.44, '#2e0e1d'], [0.53, '#521620'], [0.585, '#7e241c'], [0.615, '#ad3f1b'], [0.645, '#d0621f'], [0.68, '#6e2014'], [0.8, '#260a0c'], [1, '#0a0305']]);
    glow(Q, SUN.x, SUN.y, 1300, '#ff4c14', 0.5, 'lighter', 0.3);
    glow(Q, SUN.x, SUN.y, 560, '#ffb060', 0.55, 'lighter', 0.28);
    glow(Q, 1580, 330, 820, '#8c1a2a', 0.55, 'lighter', 0.72);
    glow(Q, EYE.x, EYE.y + 20, 300, '#ff6030', 0.35, 'lighter', 0.6);
    glow(Q, 300, 118, 240, '#ffd8b0', 0.13);
  });
}

/** 雲：渦（城塞の上）・ロゴの後ろの暗い雲・地平の近くの照らされた雲。同じ層にまとめて描く */
function cloudLayer(P, r) {
  soft(P, { fx: 1 / 12, fy: 1 / 3, blur: 3 }, (lg) => {
    // 高い所の筋雲（下の縁がほのかに赤い）
    for (let i = 0; i < 34; i++) {
      const x = rr(r, -200, DW + 200);
      const y = rr(r, 30, 330);
      const L = rr(r, 260, 760);
      const T = rr(r, 5, 18);
      lg.globalAlpha = rr(r, 0.3, 0.9);
      lg.fillStyle = '#1c0b18';
      lg.beginPath();
      lg.ellipse(x, y, L / 2, T / 2, 0, 0, TAU);
      lg.fill();
      lg.fillStyle = y > 200 ? '#6a2a34' : '#3a1a2e';
      lg.beginPath();
      lg.ellipse(x + L * 0.06, y + T * 0.35, L * 0.34, T * 0.28, 0, 0, TAU);
      lg.fill();
    }
    // 地平の近くの赤く焼けた筋雲
    for (let i = 0; i < 30; i++) {
      const x = rr(r, -200, 1300);
      const y = rr(r, 520, 640);
      const L = rr(r, 200, 640);
      const T = rr(r, 4, 13);
      lg.globalAlpha = rr(r, 0.4, 0.95);
      lg.fillStyle = '#3a1016';
      lg.beginPath();
      lg.ellipse(x, y, L / 2, T / 2, 0, 0, TAU);
      lg.fill();
      lg.fillStyle = mix('#c4502a', '#ffb070', Math.max(0, 1 - Math.abs(x - SUN.x) / 700));
      lg.beginPath();
      lg.ellipse(x + L * 0.05, y + T * 0.4, L * 0.36, T * 0.3, 0, 0, TAU);
      lg.fill();
    }
  });
  soft(P, { f: 0.35, blur: 5 }, (lg) => {
    // 渦：楕円につぶした弧をたくさん重ねる
    lg.save();
    lg.translate(EYE.x, EYE.y);
    lg.scale(1, 0.38);
    lg.lineCap = 'round';
    for (let i = 0; i < 80; i++) {
      const rad = 40 + Math.pow(r(), 0.7) * 1000;
      const a0 = rr(r, 0, TAU);
      const sweep = rr(r, 0.25, 0.85) * (260 / (rad + 140) + 0.35);
      const near = Math.max(0, 1 - rad / 560);
      lg.strokeStyle = r() < 0.5 ? rgba('#12060e', rr(r, 0.4, 0.85)) : rgba(mix('#3a1220', '#d0502e', near), rr(r, 0.2, 0.55) * (0.35 + near));
      lg.lineWidth = rad * rr(r, 0.035, 0.1) + 6;
      lg.beginPath();
      lg.arc(0, 0, rad, a0, a0 + sweep);
      lg.stroke();
    }
    lg.restore();
    // 月のそばの雲（上の縁が月明かりで白む）
    for (let i = 0; i < 5; i++) {
      puff(lg, r, { x: 100 + i * 150 + rr(r, -30, 30), y: 262 + rr(r, -20, 30), w: rr(r, 220, 380), h: rr(r, 50, 90), dark: '#100812', lit: '#2c2036', hi: '#5c4a66', lx: 0.2, ly: -1, litA: 0.7, n: 8 });
    }
    // ロゴの後ろの暗い雲（下から赤く照らされる）
    for (let i = 0; i < 9; i++) {
      puff(lg, r, { x: 260 + (i + rr(r, 0.1, 0.9)) * 120, y: 330 + rr(r, -60, 60), w: rr(r, 360, 620), h: rr(r, 90, 160), dark: '#0e050c', lit: '#2a0e18', hi: '#4a1820', lx: -0.2, ly: 1, litA: 0.75, n: 9 });
    }
    // 地平の近くの雲（下が赤い）
    for (let i = 0; i < 10; i++) {
      const x = -100 + (i + rr(r, 0.1, 0.9)) * 150;
      const near = Math.max(0, 1 - Math.abs(x - SUN.x) / 800);
      puff(lg, r, { x, y: 488 + rr(r, -40, 40), w: rr(r, 300, 560), h: rr(r, 70, 130), dark: '#1a0810', lit: mix('#4a161c', '#9a3822', near), hi: mix('#7a2a22', '#f08a48', near), lx: -0.3, ly: 1, litA: 0.82, n: 9 });
    }
  });
}

/** 城塞：細く高い尖塔の塔を不揃いに並べ、とげを生やす。窓 [x,y,w,h] を返す */
function citadel(p, r, yb) {
  const wins = [];
  const needle = (x, top, w, rh) => {
    // 少しくびれた細い尖塔
    p.moveTo(x - w / 2 - w * 0.1, top + 4);
    p.quadraticCurveTo(x - w * 0.18, top - rh * 0.45, x, top - rh);
    p.quadraticCurveTo(x + w * 0.18, top - rh * 0.45, x + w / 2 + w * 0.1, top + 4);
    p.closePath();
    for (const s of [-1, 1]) poly(p, [[x + s * w * 0.5, top + 2], [x + s * w * 0.62, top - w * 0.9], [x + s * w * 0.3, top + 2]]);
  };
  const tw = (x, top, w, rh, n = 2) => {
    rect(p, x - w / 2, top, w, yb - top + 4);
    rect(p, x - w / 2 - 3, top + (yb - top) * 0.3, w + 6, 5);
    needle(x, top, w, rh);
    for (let i = 0; i < n; i++) wins.push([x + rr(r, -0.25, 0.25) * w, top + (yb - top) * rr(r, 0.12, 0.7), Math.max(2, w * 0.08), Math.max(5, w * 0.2)]);
  };
  // 幕壁
  rect(p, 1286, yb - 62, 640, 66);
  for (let x = 1286; x < DW + 20; x += 14) rect(p, x, yb - 72, 7, 12);
  // 塔（奥から）
  tw(1350, yb - 128, 42, 104, 2);
  tw(1416, yb - 196, 50, 150, 2);
  tw(1700, yb - 226, 64, 176, 3);
  tw(1800, yb - 148, 46, 116, 2);
  tw(1872, yb - 104, 38, 86, 1);
  tw(1470, yb - 256, 44, 164, 2);
  // 主塔：太く高い。肩に小塔、脇に控え壁
  rect(p, 1500, yb - 280, 112, 284);
  rect(p, 1492, yb - 286, 128, 12);
  for (let x = 1492; x < 1620; x += 12) rect(p, x, yb - 298, 6, 14);
  needle(1556, yb - 286, 84, 116);
  tw(1508, yb - 330, 26, 60, 0);
  tw(1604, yb - 330, 26, 60, 0);
  for (const s of [-1, 1]) poly(p, [[1556 + s * 56, yb - 240], [1556 + s * 98, yb], [1556 + s * 56, yb]]);
  tw(1640, yb - 182, 40, 104, 1);
  for (let i = 0; i < 6; i++) wins.push([1556 + rr(r, -34, 34), yb - rr(r, 50, 250), 4, 10]);
  // 塔と塔をつなぐ渡り橋（アーチの下は空く）
  const bridge = (x0, x1, y) => {
    rect(p, x0, y, x1 - x0, 9);
    poly(p, [[x0, y + 9], [x0 + (x1 - x0) * 0.2, y + 9], [x0, y + 30]]);
    poly(p, [[x1, y + 9], [x1 - (x1 - x0) * 0.2, y + 9], [x1, y + 30]]);
  };
  bridge(1493, 1500, yb - 214);
  bridge(1612, 1667, yb - 168);
  bridge(1373, 1390, yb - 104);
  // とげ（外向きに突き出る杭）
  for (let i = 0; i < 16; i++) {
    const bx = rr(r, 1300, 1900);
    const by = yb - rr(r, 30, 200);
    const a = bx < 1556 ? -Math.PI + rr(r, 0.15, 0.8) : -rr(r, 0.15, 0.8);
    const L = rr(r, 30, 70);
    poly(p, [[bx, by - 3], [bx + Math.cos(a) * L, by + Math.sin(a) * L], [bx, by + 3]]);
  }
  return wins;
}

/** 崖（右）と城塞と岩の柱。崖の面に岩の面（明暗の斑）とひびを入れる */
function cliffAndCitadel(P, r) {
  const g = P.g;
  const top = 452;
  const cliff = new Path2D();
  poly(cliff, jagged(r, [[1236, DH + 40], [1190, 1010], [1216, 940], [1180, 866], [1226, 780], [1208, 690], [1252, 612], [1238, 540], [1284, 476], [1300, top],
    [1400, top - 6], [1520, top - 4], [1660, top - 10], [1800, top - 2], [DW + 40, top - 4], [DW + 40, DH + 40]], 8, 4));
  const castle = new Path2D();
  const wins = citadel(castle, r, top);
  // 岩の柱と見張りの小塔・橋
  const pin = new Path2D();
  poly(pin, jagged(r, [[1148, 780], [1162, 580], [1178, 430], [1200, 404], [1226, 412], [1246, 520], [1262, 780]], 6, 3));
  rect(pin, 1186, 352, 34, 60);
  p2needle(pin, 1203, 352, 34, 110);
  rect(pin, 1220, top + 2, 84, 7);
  wins.push([1203, 380, 4, 9]);
  // 城塞の後ろのにじむ赤い光（シルエットを浮かび上がらせる）
  soft(P, { f: 0.25, blur: 14, mode: 'lighter', alpha: 0.55 }, (lg) => {
    lg.fillStyle = '#c03a2c';
    lg.fill(castle);
    lg.fill(pin);
  });
  g.fillStyle = '#0c0509';
  g.fill(pin);
  g.fill(castle);
  paint(P, cliff, { top: '#0e0609', bot: '#1a080a', y0: 400, y1: DH });
  // 岩の面とひび（崖の中だけ）
  g.save();
  g.clip(cliff);
  // 縦に長い岩の面（暗い面と、ほのかに照らされた面）
  const dark = new Path2D();
  const litF = new Path2D();
  for (let i = 0; i < 40; i++) {
    const x = rr(r, 1180, DW);
    const y = rr(r, 440, 1040);
    const w = rr(r, 24, 90);
    const h = rr(r, 120, 320);
    poly(r() < 0.62 ? dark : litF, jagged(r, [[x, y], [x + w * 0.7, y + h * 0.05], [x + w, y + h * 0.6], [x + w * 0.2, y + h]], 5, 3));
  }
  g.fillStyle = 'rgba(0,0,0,.32)';
  g.fill(dark);
  const lf = g.createRadialGradient(1300, 820, 40, 1300, 820, 520);
  lf.addColorStop(0, 'rgba(190,60,36,.16)');
  lf.addColorStop(1, 'rgba(120,40,40,.03)');
  g.fillStyle = lf;
  g.fill(litF);
  g.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const sx = rr(r, 1190, DW);
    const sy = rr(r, 470, 1050);
    const L = rr(r, 40, 150);
    const a = rr(r, 1.25, 1.9);
    g.strokeStyle = r() < 0.65 ? 'rgba(0,0,0,.5)' : 'rgba(150,50,40,.18)';
    g.lineWidth = rr(r, 1, 2.6);
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + Math.cos(a) * L * 0.4 + rr(r, -10, 10), sy + Math.sin(a) * L * 0.5);
    g.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L);
    g.stroke();
  }
  // 左の面には地平の残照、下は魔窟の光
  const lit = g.createLinearGradient(1170, 0, 1360, 0);
  lit.addColorStop(0, 'rgba(255,110,60,.22)');
  lit.addColorStop(1, 'rgba(255,110,60,0)');
  g.fillStyle = lit;
  g.fillRect(1140, 400, 240, 700);
  // 岩の割れ目から漏れる赤い光（魔窟の上から崖を這う）
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const pts = [[TITLE_CAVE.x + rr(r, -110, 110), TITLE_CAVE.y - rr(r, 140, 170)]];
    for (let k = 0; k < 5; k++) {
      const [px, py] = pts[pts.length - 1];
      pts.push([px + rr(r, -12, 12), py - rr(r, 18, 36)]);
    }
    const vein = new Path2D();
    pts.forEach(([px, py], k) => (k ? vein.lineTo(px, py) : vein.moveTo(px, py)));
    const vg = g.createLinearGradient(0, pts[0][1], 0, pts[pts.length - 1][1]);
    vg.addColorStop(0, 'rgba(255,120,50,.32)');
    vg.addColorStop(1, 'rgba(255,80,40,0)');
    g.strokeStyle = vg;
    g.lineWidth = 1.4;
    g.stroke(vein);
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(255,70,30,.08)';
    g.stroke(vein);
  }
  g.globalCompositeOperation = 'source-over';
  g.restore();
  // 崖の縁だけに細い光（重ねた形の内側の線は描かない）
  const edge = g.createLinearGradient(0, 420, 0, 1000);
  edge.addColorStop(0, 'rgba(255,140,90,.55)');
  edge.addColorStop(1, 'rgba(255,90,50,.12)');
  g.strokeStyle = edge;
  g.lineWidth = 1.6;
  g.stroke(cliff);
  lights(P, wins, { color: '#ff6a28', core: '#ffd08a', a: 0.95 });
}
function p2needle(p, x, top, w, rh) {
  p.moveTo(x - w / 2 - 3, top + 3);
  p.quadraticCurveTo(x - w * 0.16, top - rh * 0.45, x, top - rh);
  p.quadraticCurveTo(x + w * 0.16, top - rh * 0.45, x + w / 2 + 3, top + 3);
  p.closePath();
}

/** 魔窟の口：自然な岩の裂け目。奥から赤い光が漏れ、谷へ下る石段と両脇の篝火 */
function caveMouth(P, r) {
  const g = P.g;
  const { x, y } = TITLE_CAVE;
  const mp = new Path2D();
  poly(mp, jagged(r, [[x - 152, y + 106], [x - 160, y + 44], [x - 144, y - 16], [x - 122, y - 64], [x - 86, y - 104], [x - 52, y - 118], [x - 18, y - 150],
    [x + 14, y - 126], [x + 54, y - 116], [x + 94, y - 82], [x + 124, y - 34], [x + 142, y + 26], [x + 158, y + 106]], 12, 3));
  const gr = g.createRadialGradient(x + 6, y + 84, 0, x, y + 30, 270);
  gr.addColorStop(0, '#fff4c8');
  gr.addColorStop(0.08, '#ffc760');
  gr.addColorStop(0.24, '#ff6820');
  gr.addColorStop(0.48, '#a81e0c');
  gr.addColorStop(0.74, '#3a0609');
  gr.addColorStop(1, '#140305');
  g.fillStyle = gr;
  g.fill(mp);
  // 奥行き：左右の岩の張り出し（光の手前の影）と、奥へ下る石段、垂れた鍾乳石
  g.save();
  g.clip(mp);
  const inner = new Path2D();
  poly(inner, jagged(r, [[x - 170, y + 112], [x - 160, y - 40], [x - 116, y - 80], [x - 96, y - 10], [x - 66, y + 50], [x - 50, y + 112]], 9, 3));
  poly(inner, jagged(r, [[x + 40, y + 112], [x + 58, y + 40], [x + 92, y - 40], [x + 130, y - 70], [x + 170, y - 10], [x + 170, y + 112]], 9, 3));
  g.fillStyle = 'rgba(20,4,7,.8)';
  g.fill(inner);
  const st = new Path2D();
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    const w = 34 + t * 120;
    rect(st, x - w / 2 + 4, y + 30 + t * 70, w, 4 + t * 4);
  }
  g.fillStyle = 'rgba(30,6,8,.55)';
  g.fill(st);
  const tips = new Path2D();
  for (const [tx, L, w] of [[x - 64, 58, 12], [x - 30, 34, 8], [x + 22, 70, 14], [x + 70, 40, 9]]) {
    const ty = y - 140;
    poly(tips, jagged(r, [[tx - w, ty], [tx + rr(r, -3, 3), ty + 30 + L], [tx + w, ty]], 3, 2));
  }
  g.fillStyle = '#12050a';
  g.fill(tips);
  g.restore();
  // 縁の照り返し（下ほど明るい）
  const edge = g.createLinearGradient(0, y - 150, 0, y + 110);
  edge.addColorStop(0, 'rgba(255,110,50,0)');
  edge.addColorStop(1, 'rgba(255,140,70,.6)');
  g.strokeStyle = edge;
  g.lineWidth = 2.2;
  g.stroke(mp);
  // 谷へ下る石段（手前ほど広い）
  const steps = new Path2D();
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    const w = 140 + t * 190;
    rect(steps, x - w / 2 - t * 30, y + 108 + i * 10, w, 5);
  }
  const sg = g.createLinearGradient(0, y + 100, 0, y + 200);
  sg.addColorStop(0, 'rgba(190,70,36,.6)');
  sg.addColorStop(1, 'rgba(90,26,20,.35)');
  g.fillStyle = sg;
  g.fill(steps);
  // 篝火（両脇の柱の上）
  for (const s of [-1, 1]) {
    const bx = x + s * 196;
    const by = y + 96;
    const b = new Path2D();
    poly(b, [[bx - 6, by + 44], [bx - 4, by], [bx + 4, by], [bx + 6, by + 44]]);
    poly(b, [[bx - 14, by - 2], [bx + 14, by - 2], [bx + 9, by + 9], [bx - 9, by + 9]]);
    g.fillStyle = '#0a0306';
    g.fill(b);
    flame(P, bx, by - 2, 18);
  }
  P.mark('cave');
}

/** 小さな炎（しずく形）＋にじみ */
function flame(P, x, y, h) {
  const g = P.g;
  glow(P, x, y - h * 0.4, h * 3.6, '#ff6a24', 0.75);
  const f = new Path2D();
  f.moveTo(x, y - h);
  f.quadraticCurveTo(x + h * 0.42, y - h * 0.3, x + h * 0.22, y);
  f.lineTo(x - h * 0.22, y);
  f.quadraticCurveTo(x - h * 0.42, y - h * 0.3, x, y - h);
  const fg = g.createLinearGradient(0, y - h, 0, y);
  fg.addColorStop(0, 'rgba(255,150,60,.2)');
  fg.addColorStop(0.5, 'rgba(255,190,90,.95)');
  fg.addColorStop(1, 'rgba(255,245,210,1)');
  g.fillStyle = fg;
  g.fill(f);
}

/** 谷を魔窟へ向かう道沿いの松明（手前ほど大きい） */
function torches(P) {
  const g = P.g;
  const path = [[640, 1000], [820, 962], [980, 940], [1120, 930], [1230, 928]];
  path.forEach(([x, y], i) => {
    const k = 1 - i / path.length;
    const h = 8 + k * 16;
    for (const dx of [-30 - k * 50, 30 + k * 50]) {
      g.fillStyle = '#0a0306';
      g.fillRect(x + dx - 1.5 - k, y - h, 3 + k * 2, h);
      flame(P, x + dx, y - h, 6 + k * 8);
    }
  });
}

export function paintTitle(P) {
  const { g, r } = P;
  skyLayer(P);
  stars(P, r, { n: 300, y0: 0, y1: 560, a: 0.85, fade: 1, tints: ['#ffffff', '#ffd9c8', '#d8d0ff'] });
  disk(P, 300, 118, 30, '#fff3dc', '#e8b088', { crescent: 0.66, tilt: -2.05 });
  P.mark('sky');
  rays(P, r, { x: SUN.x, y: SUN.y + 40, n: 9, len: 900, ang: -Math.PI / 2 + 0.1, spread: 1.6, w1: [20, 70], color: '#ff9a60', a: 0.1, blur: 10 });
  cloudLayer(P, r);
  P.mark('clouds');
  // ---- 遠い山並み（奥ほど霞む）。左の遠い尾根には廃城 ----
  const light = { x: SUN.x, y: SUN.y, rad: 760, color: '#ff8a4a', a: 0.42 };
  const R1 = ridge(r, { base: HZ + 4, amp: 150, rough: 0.58, f: (t, v) => v * (0.5 + 0.5 * Math.sin(t * 4 + 0.6) ** 2) });
  const far = new Path2D();
  for (const [x, w, h] of [[150, 18, 70], [190, 26, 110], [232, 16, 60]]) {
    rect(far, x - w / 2, HZ - 70 - h, w, h + 80);
    p2needle(far, x, HZ - 70 - h, w, w * 2.2);
  }
  g.fillStyle = '#4a1d2a';
  g.fill(far);
  paint(P, R1.path, { top: '#4a1d2a', bot: '#8a3422', y0: R1.top, y1: HZ + 30, light, rim: { color: '#ffb072', a: 0.75 }, line: R1.line, rimW: 1.6 });
  fog(P, r, { y: HZ + 22, h: 56, color: '#b0442a', a: 0.42 });
  const R2 = ridge(r, { base: HZ + 74, amp: 190, rough: 0.6, f: (t, v) => v * (0.35 + 0.65 * Math.max(0, 1 - Math.abs(t - 0.32) * 1.6)) });
  const wood = new Path2D();
  R2.pts.forEach(([x, y]) => { if (x > 540 && x < 1240 && r() < 0.32) deadTree(wood, r, x + rr(r, -4, 4), y + 5, rr(r, 10, 40) * (r() < 0.2 ? 1.6 : 1), { depth: 3, lean: rr(r, -0.3, 0.3), spread: rr(r, 0.4, 0.8) }); });
  g.fillStyle = '#2a0e1a';
  g.fill(wood);
  paint(P, R2.path, { top: '#2a0e1a', bot: '#521c1e', y0: R2.top, y1: HZ + 120, light: { ...light, a: 0.26 }, rim: { color: '#ff9a5c', a: 0.55 }, line: R2.line, rimW: 1.4 });
  fog(P, r, { y: HZ + 100, h: 70, color: '#7a2624', a: 0.42 });
  P.mark('ridges');
  // ---- 左の丘：崩れたアーチ・柱・枯れ木 ----
  const hill = ridge(r, { base: 905, amp: 210, rough: 0.5, x1: 1300, f: (t, v) => v * 0.3 + Math.max(0, 1 - t * 1.9) * 0.7 });
  const ruins = new Path2D();
  column(ruins, r, 120, 742, 24, 170, { broken: 1 });
  column(ruins, r, 470, 786, 22, 120, { broken: 1 });
  spire(ruins, r, 560, 836, 26, 120, { spikes: 2 });
  for (let i = 0; i < 6; i++) deadTree(ruins, r, rr(r, 600, 960), rr(r, 850, 880), rr(r, 60, 120), { lean: rr(r, -0.25, 0.25), depth: 4 });
  g.fillStyle = '#1c0a12';
  g.fill(ruins);
  const arch = arcade(r, 190, 420, 770, 150, 3, { broken: 0.8 });
  g.fill(arch, 'evenodd');
  paint(P, hill.path, { top: '#1c0b12', bot: '#2a0f14', y0: hill.top, y1: 980, light: { ...light, a: 0.18, rad: 600 }, rim: { color: '#ff8a50', a: 0.5 }, line: hill.line });
  fog(P, r, { y: 880, h: 70, color: '#4a1820', a: 0.5, x1: 1250 });
  P.mark('left');
  // ---- 崖・城塞・魔窟 ----
  cliffAndCitadel(P, r);
  P.mark('cliff');
  caveMouth(P, r);
  // ---- 谷の霧・道・魔窟の光 ----
  fog(P, r, { y: 940, h: 90, color: '#4a161c', a: 0.6 });
  torches(P);
  soft(P, { f: 0.25, mode: 'lighter' }, (lg, Q) => {
    glow(Q, TITLE_CAVE.x, TITLE_CAVE.y + 50, 680, '#ff3c14', 0.42, 'lighter', 0.7);
    glow(Q, TITLE_CAVE.x, TITLE_CAVE.y + 66, 240, '#ffaa50', 0.3, 'lighter', 0.8);
    glow(Q, TITLE_CAVE.x - 80, 950, 520, '#e0542a', 0.22, 'lighter', 0.25);
  });
  rays(P, r, { x: TITLE_CAVE.x, y: TITLE_CAVE.y + 30, n: 10, len: 620, ang: Math.PI * 0.62, spread: 0.9, w0: 30, w1: [30, 90], color: '#ff7a3a', a: 0.14, blur: 9 });
  P.mark('valley');
  // ---- 手前（暗い岩・枯れ木・旗の残る槍） ----
  const fgp = new Path2D();
  rock(fgp, r, 150, DH, 720, 250, { n: 12, jag: 0.3 });
  rock(fgp, r, -40, DH, 420, 420, { n: 9, jag: 0.25 });
  deadTree(fgp, r, 70, 905, 560, { lean: 0.32, spread: 0.55, depth: 6, w: 0.05 });
  rock(fgp, r, 1790, DH, 560, 210, { n: 10, jag: 0.3 });
  rock(fgp, r, 1990, DH, 420, 340, { n: 8 });
  for (const [sx, sy, a, L, flag] of [[560, 1040, -1.42, 210, 1], [604, 1030, -1.74, 150, 0], [652, 1046, -1.3, 186, 1], [512, 1056, -1.9, 110, 0], [1712, 1020, -1.6, 150, 0]]) {
    const ex = sx + Math.cos(a) * L;
    const ey = sy + Math.sin(a) * L;
    poly(fgp, [[sx - 3, sy], [ex - 1.5, ey], [ex + 1.5, ey], [sx + 3, sy]]);
    poly(fgp, [[ex - 5, ey + 4], [ex + Math.cos(a) * 18, ey + Math.sin(a) * 18], [ex + 5, ey + 4]]);
    if (flag) {
      // ぼろぼろの旗
      const fx = ex + Math.cos(a) * -10;
      const fy = ey + Math.sin(a) * -10;
      const pts = [[fx, fy], [fx + 70, fy + 8], [fx + 62, fy + 30], [fx + 74, fy + 46], [fx + 52, fy + 58], [fx + 60, fy + 82], [fx + 30, fy + 70], [fx + 18, fy + 92], [fx + 4, fy + 70]];
      poly(fgp, jagged(r, pts, 3, 2));
    }
  }
  const ground = ridge(r, { base: DH - 34, amp: 44, rough: 0.6 });
  paint(P, ground.path, { top: '#0c0508', bot: '#050204', y0: DH - 80, y1: DH });
  paint(P, fgp, { top: '#08030a', bot: '#030103', y0: 600, y1: DH, light: { x: TITLE_CAVE.x, y: TITLE_CAVE.y + 60, rad: 720, color: '#ff4a1c', a: 0.16 } });
  P.mark('fg');
  // ---- 火の粉 ----
  embers(P, r, { n: 120, x0: 1230, x1: 1700, y0: 420, y1: 930, pow: 0.7, color: '#ff6a28', core: '#ffd48a', size: [1, 2.8], streak: 0.35 });
  embers(P, r, { n: 70, x0: 0, x1: DW, y0: 80, y1: 1040, size: [0.8, 2], color: '#ff5a24', core: '#ffc070', a: 0.6 });
  P.mark('embers');
  // ---- 仕上げ：ロゴの後ろを落ち着かせる・色調・むら ----
  soft(P, { f: 0.125 }, (lg, Q) => glow(Q, DW / 2, 330, 780, '#000000', 0.44, 'source-over', 0.42));
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.5 }, (lg, Q) => sky(Q, [[0, '#5a4a9a'], [0.45, '#808080'], [1, '#c8703a']]));
  mottle(P, r, { n: 40, a: 0.26 });
  P.mark('grade');
  return { bloom: { a: 0.5, contrast: 2.1, blur: 34 }, vignette: { a: 0.72, inner: 0.42, cy: 0.5 }, grain: 0.05 };
}
