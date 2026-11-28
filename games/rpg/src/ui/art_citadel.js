// タイトルの絵「魔窟の主」の右側：崖の上の城塞・岩の柱・崖の腹に口を開けた魔窟（奥が赤く光る）・谷の松明
// 空・雲・遠景・手前と仕上げは art_title.js
import { DW, DH, rr, soft } from './art_kit.js';
import { flame } from './art_fx.js';
import { poly, rect, jagged, paint } from './art_shapes.js';
import { lights } from './art_build.js';

/** 魔窟の口の真ん中（設計の座標）。menu.js が光の揺らぎの飾りを重ねる位置にも使う */
export const TITLE_CAVE = { x: 1450, y: 820 };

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
export function cliffAndCitadel(P, r) {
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
export function p2needle(p, x, top, w, rh) {
  p.moveTo(x - w / 2 - 3, top + 3);
  p.quadraticCurveTo(x - w * 0.16, top - rh * 0.45, x, top - rh);
  p.quadraticCurveTo(x + w * 0.16, top - rh * 0.45, x + w / 2 + 3, top + 3);
  p.closePath();
}

/** 魔窟の口：自然な岩の裂け目。奥から赤い光が漏れ、谷へ下る石段と両脇の篝火 */
export function caveMouth(P, r) {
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

/** 谷を魔窟へ向かう道沿いの松明（手前ほど大きい） */
export function torches(P) {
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

