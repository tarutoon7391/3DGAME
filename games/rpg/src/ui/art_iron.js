// ステージの絵（機械）：機械要塞（machine）
// 煙った夜空を探照灯が切り、段になった鉄の要塞が主砲を空へ向ける。煙突の煙・配管・歯車・水色のネオン・炉心の丸窓
// 色：鉄の灰青＋水色のネオン＋琥珀の明かり（空は煙った灰緑、地平だけ炉の照り返しで琥珀。ほかの11枚と色がかぶらないように）
// 見どころは真ん中（x 600〜1320・y 150〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
// 探照灯・工場の街並み・配管・ネオン・床・手前の鉄骨は art_works.js
import { TAU, rr, mix, sky, glow, soft, skyPass, lightPass, stars } from './art_kit.js';
import { puff, fog, streaks } from './art_air.js';
import { embers, mottle } from './art_fx.js';
import { poly, rect, rimFill } from './art_shapes.js';
import { gear, chimney, lights } from './art_build.js';
import { NEON, strokeLines, searchlights, factories, pipes, neon, deck, ironFrame } from './art_works.js';

const HZ = 650; // 地平
const FB = 716; // 要塞の足もと
const CORE = { x: 960, y: 380, r: 56 }; // 炉心の丸窓
const GUN = { x: 916, y: 236, ang: -2.74, L: 420, w: 20 }; // 主砲（根元・向き・長さ・太さ）

/** 主砲の砲身の座標（t＝根元から、k＝横。k が正なら上の縁）→ 画面の点 */
function gunAt(t, k) {
  const ca = Math.cos(GUN.ang);
  const sa = Math.sin(GUN.ang);
  return [GUN.x + ca * t - sa * k, GUN.y + sa * t + ca * k];
}

/** 主砲：根元の太い駐退機・砲身・先のマズルブレーキと、根元の防盾 */
function cannon(p) {
  const { L, w } = GUN;
  const seg = (t0, t1, k0, k1) => poly(p, [gunAt(t0, -k0), gunAt(t1, -k1), gunAt(t1, k1), gunAt(t0, k0)]);
  seg(-30, L * 0.3, w * 1.5, w * 1.35);
  seg(L * 0.28, L * 0.9, w, w * 0.78);
  seg(L * 0.88, L, w * 1.22, w * 1.22);
  seg(L * 0.995, L + 6, w * 0.9, w * 0.9);
  poly(p, [gunAt(-64, -w * 2.6), gunAt(36, -w * 2), gunAt(36, w * 2), gunAt(-64, w * 2.6)]);
}

/** 要塞の本体：土台の装甲壁・二段目・見張り塔・天守とドーム・主砲・煙突・歯車。明かりなどの位置を返す */
function fortressBody(P, r) {
  const g = P.g;
  const body = new Path2D();
  const wins = [];
  const cyan = [];
  const reds = [];
  const bands = [];
  poly(body, [[440, FB + 4], [540, 566], [1380, 566], [1480, FB + 4]]);
  poly(body, [[592, 572], [614, 472], [1306, 472], [1328, 572]]);
  poly(body, [[812, 478], [812, 318], [846, 272], [1074, 272], [1108, 318], [1108, 478]]);
  body.moveTo(864, 278);
  body.lineTo(864, 262);
  body.ellipse(960, 262, 96, 64, 0, Math.PI, 0);
  body.lineTo(1056, 278);
  body.closePath();
  rect(body, 948, 182, 24, 20);
  rect(body, 958, 120, 4, 64);
  reds.push([960, 118]);
  cannon(body);
  // 見張り塔（上に探照灯の台とアンテナ）
  for (const x of [580, 1340]) {
    rect(body, x - 30, 362, 60, 210);
    rect(body, x - 37, 354, 74, 12);
    poly(body, [[x - 26, 356], [x - 18, 332], [x + 18, 332], [x + 26, 356]]);
    rect(body, x - 2, 252, 4, 84);
    rect(body, x - 15, 280, 30, 3);
    rect(body, x - 9, 264, 18, 3);
    reds.push([x, 250]);
    for (let i = 0; i < 4; i++) wins.push([x + (i % 2 ? 12 : -12), 392 + i * 38, 5, 12]);
  }
  // 煙突（帯の位置は後で明るい線にする）
  for (const [x, w, h] of [[704, 40, 280], [756, 28, 206], [1182, 46, 306], [1238, 30, 222]]) {
    chimney(body, x, 476, w, h);
    for (let yy = 476 - h + 34; yy < 450; yy += 48) bands.push([[x - w * 0.46, yy], [x + w * 0.46, yy]]);
    reds.push([x, 476 - h - w * 0.25 - 5]);
  }
  gear(body, 786, 412, 70, 14);
  gear(body, 1136, 436, 46, 10);
  // 窓：二段目の列（琥珀が多く、ときどき水色）・土台の横長の窓・天守の縦の窓
  for (const y of [494, 522, 550]) {
    for (let x = 630; x < 1300; x += 22) {
      if ((x > 680 && x < 780) || (x > 800 && x < 1120) || (x > 1150 && x < 1260) || r() < 0.3) continue;
      (r() < 0.3 ? cyan : wins).push([x, y, 7, 11]);
    }
  }
  for (let x = 580; x < 1350; x += 38) if (r() < 0.75 && Math.abs(x - 960) > 90) wins.push([x, 640, 16, 5]);
  for (const x of [842, 874, 1046, 1078]) for (let y = 300; y < 460; y += 34) if (r() < 0.7) (r() < 0.5 ? cyan : wins).push([x, y, 4, 16]);
  // 後ろのにじむ光（シルエットを浮かせる）→ 本体（上の縁が光る）
  soft(P, { f: 0.25, blur: 14, mode: 'lighter', alpha: 0.45 }, (lg) => {
    lg.fillStyle = '#3aa8c8';
    lg.fill(body);
  });
  const fill = g.createLinearGradient(0, 120, 0, FB);
  fill.addColorStop(0, '#1c282e');
  fill.addColorStop(0.45, '#10181c');
  fill.addColorStop(1, '#070b0d');
  const rim = g.createLinearGradient(0, 120, 0, FB);
  rim.addColorStop(0, 'rgba(214,250,255,.9)');
  rim.addColorStop(1, 'rgba(120,200,230,.3)');
  rimFill(g, body, fill, rim, { dy: -2 });
  return { body, wins, cyan, reds, bands };
}

/** 本体の上の細部（本体の中だけ）：装甲板の継ぎ目・縦の肋・鋲・炉心の光の照り返し・下からの炉の光 */
function plating(P, body) {
  const g = P.g;
  g.save();
  g.clip(body);
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(0,0,0,.55)';
  strokeLines(g, [[[400, 604], [1520, 604]], [[400, 672], [1520, 672]], [[560, 512], [1360, 512]], [[800, 420], [1120, 420]], [[800, 350], [1120, 350]]]);
  g.strokeStyle = 'rgba(150,210,230,.12)';
  strokeLines(g, [[[400, 607], [1520, 607]], [[400, 675], [1520, 675]], [[560, 515], [1360, 515]]]);
  // 土台の縦の肋（左の縁を明るく）
  for (let x = 560; x < 1380; x += 70) {
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(x, 572, 14, FB - 572);
    g.fillStyle = 'rgba(150,215,235,.1)';
    g.fillRect(x - 2, 572, 2, FB - 572);
  }
  // 鋲（継ぎ目に沿った小さな点）
  g.fillStyle = 'rgba(170,220,235,.26)';
  for (const y of [598, 666, 506]) for (let x = 470; x < 1460; x += 16) g.fillRect(x, y, 2, 2);
  // 主砲の上の縁の照り返しと、砲身の帯
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(170,235,255,.35)';
  g.lineWidth = 2.4;
  strokeLines(g, [[gunAt(GUN.L * 0.3, GUN.w * 0.55), gunAt(GUN.L * 0.86, GUN.w * 0.45)]]);
  g.strokeStyle = 'rgba(0,0,0,.6)';
  g.lineWidth = 3;
  strokeLines(g, [0.45, 0.6, 0.74].map((t) => [gunAt(GUN.L * t, -GUN.w), gunAt(GUN.L * t, GUN.w)]));
  const lc = g.createRadialGradient(CORE.x, CORE.y, 30, CORE.x, CORE.y, 480);
  lc.addColorStop(0, 'rgba(80,215,255,.22)');
  lc.addColorStop(1, 'rgba(80,215,255,0)');
  g.fillStyle = lc;
  g.fillRect(380, 100, 1160, 640);
  const la = g.createLinearGradient(0, FB, 0, 540);
  la.addColorStop(0, 'rgba(255,150,70,.24)');
  la.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = la;
  g.fillRect(380, 540, 1160, 200);
  g.restore();
}

/** 歯車の飾り（明るい輪と輻）・煙突の帯 */
function trims(P, bands) {
  const g = P.g;
  g.strokeStyle = 'rgba(160,220,240,.32)';
  g.lineWidth = 2;
  for (const [x, y, R] of [[786, 412, 70], [1136, 436, 46]]) {
    g.beginPath();
    g.arc(x, y, R * 0.62, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(x, y, R * 0.2, 0, TAU);
    g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      strokeLines(g, [[[x + Math.cos(a) * R * 0.2, y + Math.sin(a) * R * 0.2], [x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62]]]);
    }
  }
  g.strokeStyle = 'rgba(150,210,230,.28)';
  g.lineWidth = 3;
  strokeLines(g, bands);
}

/** 炉心：鉄の輪の丸窓。奥が白く光り、6枚の羽根の影。輪に鋲、外に目盛りのネオン */
function core(P) {
  const g = P.g;
  const { x, y, r: R } = CORE;
  lightPass(P, [[x, y, 440, '#3ad8ff', 0.42, 0.9], [x, y, 160, '#c8faff', 0.45]]);
  const gr = g.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.22, '#d8fcff');
  gr.addColorStop(0.55, '#4ae0ff');
  gr.addColorStop(0.86, '#0a6a88');
  gr.addColorStop(1, '#06303e');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, R, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(6,34,44,.72)';
  const pt = (a, k) => [x + Math.cos(a) * R * k, y + Math.sin(a) * R * k];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    g.beginPath();
    g.moveTo(...pt(a, 0.2));
    g.quadraticCurveTo(...pt(a + 0.5, 0.7), ...pt(a + 0.36, 0.98));
    g.lineTo(...pt(a + 0.64, 0.98));
    g.quadraticCurveTo(...pt(a + 0.62, 0.5), ...pt(a + 0.5, 0.2));
    g.fill();
  }
  g.fillStyle = '#eafdff';
  g.beginPath();
  g.arc(x, y, R * 0.15, 0, TAU);
  g.fill();
  g.strokeStyle = '#1a252b';
  g.lineWidth = 16;
  g.beginPath();
  g.arc(x, y, R + 8, 0, TAU);
  g.stroke();
  g.strokeStyle = 'rgba(160,232,255,.6)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(x, y, R + 15, Math.PI * 0.95, Math.PI * 1.9);
  g.stroke();
  g.fillStyle = 'rgba(170,235,250,.65)';
  for (let i = 0; i < 12; i++) {
    const [bx, by] = pt((i / 12) * TAU, (R + 8) / R);
    g.fillRect(bx - 1.5, by - 1.5, 3, 3);
  }
  // 外の目盛り（短い線を輪に並べる）
  const ticks = [];
  for (let i = 0; i < 24; i++) {
    if (i % 6 === 5) continue;
    const a = (i / 24) * TAU;
    ticks.push([pt(a, (R + 24) / R), pt(a, (R + 32) / R)]);
  }
  neon(P, ticks, NEON, 1.6);
}

/** 門：半分開いたシャッターの奥が水色に光り、上に黄と黒の注意の帯、足もとに光がこぼれる */
function gate(P) {
  const g = P.g;
  const x0 = 904;
  const x1 = 1016;
  const top = 610;
  const shape = (o) => [[x0 - o, FB + 2], [x0 - o, top + 22 - o], [x0 + 22 - o, top - o], [x1 - 22 + o, top - o], [x1 + o, top + 22 - o], [x1 + o, FB + 2]];
  const fillShape = (pts, style) => {
    g.fillStyle = style;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  fillShape(shape(12), '#0a1014');
  const gr = g.createLinearGradient(0, top, 0, FB);
  gr.addColorStop(0, '#c8faff');
  gr.addColorStop(0.55, '#3ac8e8');
  gr.addColorStop(1, '#0c5068');
  fillShape(shape(0), gr);
  g.fillStyle = 'rgba(8,18,24,.92)';
  for (let i = 0; i < 6; i++) g.fillRect(x0, top + 6 + i * 9, x1 - x0, 6);
  g.save();
  g.beginPath();
  g.rect(x0 - 12, top - 26, x1 - x0 + 24, 10);
  g.clip();
  g.fillStyle = '#1a1a14';
  g.fillRect(x0 - 12, top - 26, x1 - x0 + 24, 10);
  g.fillStyle = '#c8a030';
  for (let x = x0 - 30; x < x1 + 20; x += 16) {
    g.beginPath();
    g.moveTo(x, top - 16);
    g.lineTo(x + 8, top - 16);
    g.lineTo(x + 18, top - 26);
    g.lineTo(x + 10, top - 26);
    g.fill();
  }
  g.restore();
  lightPass(P, [[960, FB, 320, '#5ae0ff', 0.36, 0.32], [960, 680, 90, '#d8fcff', 0.3, 0.8]]);
}

function paintMachine(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#04070a'], [0.2, '#0a1316'], [0.38, '#16222a'], [0.5, '#2a383a'], [0.56, '#4a5248'], [0.6, '#7a6c52'], [0.625, '#3a3a32'], [1, '#07090b']],
    [[CORE.x, CORE.y, 900, '#5ac0d8', 0.22, 0.8], [960, HZ, 1500, '#e09040', 0.3, 0.22], [CORE.x, CORE.y, 260, '#d8f8ff', 0.2]]);
  stars(P, r, { n: 90, y0: 0, y1: 260, a: 0.5, fade: 1, flare: 0, tints: ['#cfe6ff', '#ffffff'] });
  streaks(P, r, { y0: 40, y1: 420, n: 26, color: '#0c1518', lit: '#3a4a4c', ly: 0.4, a: 0.8, blur: 3, th: [8, 26], len: [300, 900] });
  P.mark('sky');
  // 遠くの工場の街（2層。奥ほど煙に霞む）
  const reds = [];
  for (const [yb, h, col, wa] of [[664, [30, 110], '#4a4c44', 0.5], [692, [40, 150], '#1c2426', 0.9]]) {
    const p = new Path2D();
    const wins = [];
    factories(p, r, { yb, h, wins, reds });
    g.fillStyle = col;
    g.fill(p);
    lights(P, wins, { color: '#ffa050', core: '#ffd8a0', a: wa, halo: 4 });
    fog(P, r, { y: yb - 20, h: 40, color: '#7a7058', a: 0.3 });
  }
  P.mark('city');
  // 煙突の煙（右へ流れて広がる。根元は炉の光で下から照らされる）
  soft(P, { f: 0.35, blur: 5 }, (lg) => {
    for (const [cx, cy, k] of [[704, 186, 1], [1182, 160, 1.15], [756, 262, 0.6], [1238, 246, 0.7]]) {
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        puff(lg, r, { x: cx + t * t * 540 * k + Math.sin(t * 3) * 16, y: cy - 20 - t * 260 * k, w: 70 + t * 440 * k, h: 50 + t * 120 * k, dark: mix('#2c3438', '#182024', t), lit: mix('#8a7258', '#4a5a60', Math.min(1, t * 1.6)), hi: t < 0.3 ? '#c09468' : '#6a7a7e', lx: 0.2, ly: t < 0.4 ? 1 : -1, litA: 0.75, n: 8 });
      }
    }
  });
  P.mark('smoke');
  // 探照灯（見張り塔から空へ、遠くの街からも）
  searchlights(P, [[580, 340, -1.98, 1100, 120, 0.3], [1340, 336, -1.12, 1100, 130, 0.3], [180, 640, -1.36, 900, 70, 0.14], [1760, 650, -1.86, 900, 70, 0.14]]);
  P.mark('beams');
  // 要塞
  const F = fortressBody(P, r);
  plating(P, F.body);
  trims(P, F.bands);
  pipes(P, [[14, [[470, 692], [1450, 692]]], [10, [[596, 590], [1324, 590]]], [8, [[722, 500], [812, 500]]], [8, [[1108, 508], [1162, 508]]], [7, [[830, 478], [830, 330]]], [7, [[1090, 478], [1090, 330]]], [9, [[1306, 530], [1420, 530], [1420, 640], [1450, 700]]], [9, [[614, 530], [500, 530], [500, 640], [470, 700]]]]);
  core(P);
  gate(P);
  lights(P, F.wins, { color: '#ffa850', core: '#ffe0b0', a: 0.9, halo: 4 });
  lights(P, F.cyan, { color: '#4ae0ff', core: '#e0fcff', a: 0.9, halo: 4 });
  neon(P, [[[540, 566], [1380, 566]], [[614, 472], [1306, 472]], [[812, 318], [846, 272], [1074, 272], [1108, 318]], [[470, 676], [1450, 676]]]);
  for (const [x, y] of [...reds, ...F.reds]) {
    glow(P, x, y, 14, '#ff3a2a', 0.75);
    g.fillStyle = '#ffd6c8';
    g.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  lightPass(P, [[580, 340, 70, '#e8fcff', 0.6], [1340, 336, 70, '#e8fcff', 0.6]]);
  P.mark('fortress');
  // 足もとの湯気・濡れた鉄の床（明かりが縦に映る）
  fog(P, r, { y: 700, h: 50, color: '#8aa8b0', a: 0.3 });
  const glints = [[960, 130, '#6ae8ff', 0.4, 380], [960, 60, '#e0fcff', 0.3, 300], [580, 40, '#d8f8ff', 0.16, 220], [1340, 40, '#d8f8ff', 0.16, 220]];
  for (let x = 600; x < 1330; x += 52) if (Math.abs(x - 960) > 80) glints.push([x + rr(r, -8, 8), 14, '#ffa850', 0.16, rr(r, 120, 200)]);
  deck(P, { top: 684, hz: HZ, gate: [904, 1016, FB], glints });
  fog(P, r, { y: 760, h: 60, color: '#4a6a72', a: 0.2 });
  P.mark('deck');
  ironFrame(P, r);
  embers(P, r, { n: 70, x0: 380, x1: 1540, y0: 260, y1: 980, color: '#ff9a3a', core: '#ffe0a0', size: [0.8, 2], streak: 0.5, a: 0.75 });
  embers(P, r, { n: 40, color: '#8ae8ff', core: '#e8fcff', size: [0.6, 1.4], streak: 0, a: 0.45 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.4 }, (lg, Q) => sky(Q, [[0, '#2a5a6a'], [0.55, '#808080'], [1, '#5a4a3a']]));
  mottle(P, r, { n: 28, a: 0.2, light: '#c0e8f0', dark: '#000000' });
  P.mark('fg');
  return { bloom: { a: 0.5, contrast: 2.1, blur: 30 }, vignette: { a: 0.66, inner: 0.42, cy: 0.46 } };
}

export const IRON = { machine: paintMachine };
