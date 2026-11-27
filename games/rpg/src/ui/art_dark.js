// ステージの絵（暗い場所）：冥王の城（castle）・深淵の回廊（abyss）・機械要塞（machine）・冥界（hell）
// どの絵も見どころを真ん中（x 600〜1320）に置く（カードは横長、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, rgba, mix, sky, glow, disk, stars, soft, puff, streaks, fog, embers, mottle, rays, snow } from './art_kit.js';
import { poly, rect, jagged, ridge, paint, deadTree, rock, castle, lights, column, spire, gear, chimney, tower, arcade } from './art_shapes.js';

/** 空と大きな光を小さな canvas に描いて1回で重ねる。glows：[[x, y, 半径, 色, 強さ, 縦のつぶれ], …] */
export function skyPass(P, stops, glows = []) {
  soft(P, { f: 0.25 }, (lg, Q) => {
    sky(Q, stops);
    for (const [x, y, rad, color, a, sy] of glows) glow(Q, x, y, rad, color, a, 'lighter', sy ?? 1);
  });
}
/** 光だけを足す層 */
export function lightPass(P, glows) {
  soft(P, { f: 0.25, mode: 'lighter' }, (lg, Q) => {
    for (const [x, y, rad, color, a, sy] of glows) glow(Q, x, y, rad, color, a, 'lighter', sy ?? 1);
  });
}

/** 蝙蝠の影（小さな M 字） */
function bats(P, r, n, x0, x1, y0, y1, color) {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    const x = rr(r, x0, x1);
    const y = rr(r, y0, y1);
    const s = rr(r, 6, 16);
    const f = rr(r, -0.3, 0.3);
    poly(p, [[x - s, y - s * (0.35 + f)], [x - s * 0.45, y - s * 0.05], [x - s * 0.18, y - s * 0.22], [x, y + s * 0.12], [x + s * 0.18, y - s * 0.22], [x + s * 0.45, y - s * 0.05], [x + s, y - s * (0.35 - f)], [x + s * 0.4, y + s * 0.18], [x, y + s * 0.32], [x - s * 0.4, y + s * 0.18]]);
  }
  P.g.fillStyle = color;
  P.g.fill(p);
}

// ---------------- 冥王の城：満月を背にした尖塔の城、手前に崖へ渡る石橋 ----------------
function paintCastle(P) {
  const { g, r } = P;
  const MOON = { x: 960, y: 300 };
  skyPass(P, [[0, '#04031a'], [0.25, '#0c0828'], [0.45, '#1c1040'], [0.6, '#33184e'], [0.7, '#4e2258'], [0.8, '#2a1238'], [1, '#0a0614']],
    [[MOON.x, MOON.y, 900, '#7a5ad0', 0.4], [MOON.x, MOON.y, 360, '#d8c8ff', 0.35], [960, 760, 1100, '#9a3a8a', 0.3, 0.3]]);
  stars(P, r, { n: 320, y0: 0, y1: 620, a: 0.9, tints: ['#ffffff', '#d8d0ff', '#c8e0ff'] });
  disk(P, MOON.x, MOON.y, 150, '#f4efff', '#b8a4f0');
  // 月の模様（うっすら）
  soft(P, { f: 0.5, blur: 4 }, (lg) => {
    lg.fillStyle = 'rgba(120,100,180,.28)';
    for (const [dx, dy, rx, ry] of [[-40, -30, 52, 34], [36, 20, 40, 30], [-10, 60, 30, 18], [60, -56, 22, 16]]) {
      lg.beginPath();
      lg.ellipse(MOON.x + dx, MOON.y + dy, rx, ry, 0.3, 0, TAU);
      lg.fill();
    }
  });
  // 月にかかる筋雲・遠い雲
  streaks(P, r, { y0: 200, y1: 420, n: 22, color: '#1a1036', lit: '#8a78c8', a: 0.75, blur: 3, ly: -0.4, th: [6, 18], len: [300, 800] });
  soft(P, { f: 0.35, blur: 5 }, (lg) => {
    for (let i = 0; i < 12; i++) puff(lg, r, { x: -100 + i * 190 + rr(r, -40, 40), y: 640 + rr(r, -40, 30), w: rr(r, 320, 560), h: rr(r, 70, 140), dark: '#170c2a', lit: '#3c2a66', hi: '#7a68b0', lx: 0, ly: -1, litA: 0.75, n: 9 });
  });
  bats(P, r, 14, 640, 1300, 140, 420, '#0a0614');
  // 遠い山並み
  const light = { x: MOON.x, y: MOON.y, rad: 900, color: '#a890f0', a: 0.3 };
  const R1 = ridge(r, { base: 700, amp: 170, rough: 0.6 });
  paint(P, R1.path, { top: '#2a1a48', bot: '#3a2252', y0: R1.top, y1: 760, light, rim: { color: '#c8b8ff', a: 0.5 }, line: R1.line, rimW: 1.4 });
  fog(P, r, { y: 730, h: 60, color: '#5a3a7a', a: 0.45 });
  // 城の立つ岩山と城
  const rockP = new Path2D();
  poly(rockP, jagged(r, [[640, DH + 40], [690, 880], [740, 760], [800, 700], [860, 664], [1060, 660], [1120, 690], [1190, 770], [1240, 880], [1290, DH + 40]], 14, 4));
  const crag = new Path2D(rockP);
  const wins = castle(crag, r, 960, 668, 1.0, { kind: 'gothic', n: 7, W: 470 });
  soft(P, { f: 0.25, blur: 16, mode: 'lighter', alpha: 0.55 }, (lg) => {
    lg.fillStyle = '#8a6ae0';
    lg.fill(crag);
  });
  paint(P, crag, { top: '#0c0818', bot: '#0a0612', y0: 300, y1: DH });
  lights(P, wins, { color: '#b890ff', core: '#f0e0ff', a: 0.8, halo: 3 });
  lights(P, wins.filter((_, i) => i % 3 === 0), { color: '#ffb060', core: '#ffe0a8', a: 0.9, halo: 3 });
  // 岩山の上の縁に月の光
  const cg = g.createRadialGradient(MOON.x, MOON.y, 200, MOON.x, MOON.y, 560);
  cg.addColorStop(0, 'rgba(200,180,255,.5)');
  cg.addColorStop(1, 'rgba(200,180,255,0)');
  g.save();
  g.clip(rockP);
  g.strokeStyle = cg;
  g.lineWidth = 3;
  g.stroke(rockP);
  for (let i = 0; i < 26; i++) {
    const x = rr(r, 660, 1260);
    const y = rr(r, 690, 1060);
    g.strokeStyle = r() < 0.6 ? 'rgba(0,0,0,.4)' : 'rgba(140,110,220,.12)';
    g.lineWidth = rr(r, 1, 2.4);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rr(r, -20, 20), y + rr(r, 40, 120));
    g.stroke();
  }
  g.restore();
  // 石橋（左の崖から城へ）
  const br = new Path2D();
  rect(br, 0, 766, 700, 16);
  for (let x = 0; x < 700; x += 14) rect(br, x, 758, 5, 10);
  for (let i = 0; i < 5; i++) {
    const x = 40 + i * 140;
    poly(br, [[x - 14, 782], [x + 14, 782], [x + 22, DH + 40], [x - 22, DH + 40]]);
  }
  // 橋のアーチ：橋桁の下の壁（上向きの弧で下が空く）
  const ba = new Path2D();
  for (let i = 0; i < 4; i++) {
    const x0 = 40 + i * 140 + 14;
    const x1 = x0 + 112;
    ba.moveTo(x0, 780);
    ba.lineTo(x1, 780);
    ba.lineTo(x1, 870);
    ba.quadraticCurveTo((x0 + x1) / 2, 770, x0, 870);
    ba.closePath();
  }
  g.fillStyle = '#0f0a1e';
  g.fill(br);
  g.fill(ba);
  // 谷の霧（紫）
  fog(P, r, { y: 900, h: 110, color: '#4a2a6a', a: 0.6 });
  // 手前：岩と枯れ木
  const fg = new Path2D();
  rock(fg, r, 120, DH, 520, 220, { n: 10, jag: 0.3 });
  rock(fg, r, 1800, DH, 600, 260, { n: 10, jag: 0.3 });
  deadTree(fg, r, 1760, 900, 420, { lean: -0.35, spread: 0.6, depth: 6 });
  deadTree(fg, r, 160, 930, 300, { lean: 0.3, spread: 0.6, depth: 5 });
  paint(P, fg, { top: '#06040c', bot: '#030206', y0: 600, y1: DH });
  embers(P, r, { n: 50, y0: 300, y1: 1000, color: '#a080ff', core: '#e8dcff', size: [0.8, 2], streak: 0, a: 0.55 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.45 }, (lg, Q) => sky(Q, [[0, '#3a3a9a'], [0.5, '#808080'], [1, '#6a3a8a']]));
  return { bloom: { a: 0.45, contrast: 2.2, blur: 30 }, vignette: { a: 0.7, inner: 0.45 } };
}

// ---------------- 深淵の回廊：奥の青い光へ続く柱の回廊、両側は底の見えない闇 ----------------
function paintAbyss(P) {
  const { g, r } = P;
  const VP = { x: 960, y: 520 };
  skyPass(P, [[0, '#010309'], [0.4, '#06122a'], [0.5, '#0c2448'], [0.58, '#06132a'], [1, '#010208']],
    [[VP.x, VP.y, 900, '#2a7ad0', 0.55, 0.7], [VP.x, VP.y, 260, '#bfeaff', 0.6], [VP.x, VP.y, 90, '#ffffff', 0.7]]);
  stars(P, r, { n: 160, y0: 0, y1: 1080, a: 0.45, fade: 0.2, tints: ['#a8d8ff', '#ffffff'] });
  // 上から射す冷たい光の筋
  rays(P, r, { x: VP.x, y: -200, n: 9, len: 1300, ang: Math.PI / 2, spread: 0.7, w0: 60, w1: [40, 120], color: '#6ab8ff', a: 0.12, blur: 12 });
  rays(P, r, { x: VP.x, y: VP.y, n: 16, len: 1100, ang: Math.PI / 2, spread: TAU, w0: 8, w1: [20, 70], color: '#8ad0ff', a: 0.1, blur: 10 });
  // 奥の門（光の輪）
  soft(P, { f: 0.5, blur: 2, mode: 'lighter' }, (lg) => {
    lg.strokeStyle = 'rgba(150,220,255,.85)';
    lg.lineWidth = 6;
    lg.beginPath();
    lg.ellipse(VP.x, VP.y - 40, 86, 120, 0, 0, TAU);
    lg.stroke();
    lg.strokeStyle = 'rgba(90,170,255,.35)';
    lg.lineWidth = 22;
    lg.stroke();
  });
  // 通路（奥へ細くなる）と、縁の光
  const walk = new Path2D();
  poly(walk, [[VP.x - 26, VP.y + 6], [VP.x + 26, VP.y + 6], [VP.x + 520, DH + 20], [VP.x - 520, DH + 20]]);
  const wg = g.createLinearGradient(0, VP.y, 0, DH);
  wg.addColorStop(0, '#6ab8f0');
  wg.addColorStop(0.1, '#1e4672');
  wg.addColorStop(0.5, '#0c2038');
  wg.addColorStop(1, '#050c18');
  g.fillStyle = wg;
  g.fill(walk);
  g.strokeStyle = 'rgba(120,190,255,.14)';
  g.lineWidth = 1.2;
  for (let i = 1; i < 12; i++) {
    const k = Math.pow(0.78, i);
    const y = VP.y + 6 + (DH - VP.y) * k;
    const hw = 26 + 494 * k;
    g.beginPath();
    g.moveTo(VP.x - hw, y);
    g.lineTo(VP.x + hw, y);
    g.stroke();
  }
  for (const s of [-1, 1]) {
    const eg = g.createLinearGradient(0, VP.y, 0, DH);
    eg.addColorStop(0, 'rgba(160,220,255,.9)');
    eg.addColorStop(1, 'rgba(80,160,255,.15)');
    g.strokeStyle = eg;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(VP.x + s * 26, VP.y + 6);
    g.lineTo(VP.x + s * 520, DH + 20);
    g.stroke();
  }
  fog(P, r, { y: 800, h: 160, color: '#0c264a', a: 0.5, x0: -150, x1: 700 });
  fog(P, r, { y: 800, h: 160, color: '#0c264a', a: 0.5, x0: 1220, x1: DW + 150 });
  // 回廊：両側の柱（奥ほど小さく、霞む）と尖ったアーチ。内側の面は奥の光で明るい
  const N = 9;
  for (let i = N - 1; i >= 0; i--) {
    const k = Math.pow(0.72, i);
    const off = 120 + 820 * k;
    const yb = VP.y + 520 * k;
    const h = 900 * k;
    const w = 70 * k;
    const haze = Math.min(1, i / (N - 1));
    const col = mix('#08111f', '#2a5a8a', haze * 0.85);
    if (r() < 0.85) {
      g.strokeStyle = col;
      g.lineWidth = 34 * k;
      g.beginPath();
      g.ellipse(VP.x, yb - h, off + w * 0.2, 330 * k, 0, Math.PI, TAU);
      g.stroke();
      g.strokeStyle = `rgba(140,210,255,${(0.32 - haze * 0.2).toFixed(2)})`;
      g.lineWidth = 3 * k + 0.6;
      g.beginPath();
      g.ellipse(VP.x, yb - h, off + w * 0.2 - 17 * k, 330 * k - 17 * k, 0, Math.PI, TAU);
      g.stroke();
    }
    for (const s of [-1, 1]) {
      const cp = new Path2D();
      const broken = r() < 0.2 && i > 0 && i < 6;
      column(cp, r, VP.x + s * off, yb, w, h, { broken: broken ? 1 : 0 });
      g.fillStyle = col;
      g.fill(cp);
      // 内側の縁の光
      const ix = VP.x + s * (off - w / 2);
      const lg = g.createLinearGradient(0, yb - h, 0, yb);
      lg.addColorStop(0, 'rgba(120,200,255,0)');
      lg.addColorStop(0.45, `rgba(140,210,255,${(0.55 - haze * 0.3).toFixed(2)})`);
      lg.addColorStop(1, 'rgba(120,200,255,.05)');
      g.fillStyle = lg;
      g.fillRect(s < 0 ? ix - w * 0.16 : ix, broken ? yb - h * 0.6 : yb - h, w * 0.16, broken ? h * 0.6 - w * 0.5 : h - w * 0.5);
    }
  }
  fog(P, r, { y: VP.y + 40, h: 120, color: '#2a6aa8', a: 0.35, x0: 500, x1: 1420, mode: 'lighter' });
  lightPass(P, [[VP.x, VP.y + 120, 420, '#4aa8ff', 0.3, 0.45], [VP.x, VP.y + 30, 120, '#d8f4ff', 0.35, 0.6]]);
  // 手前の崩れた柱
  const fg = new Path2D();
  rock(fg, r, 140, DH, 460, 150, { n: 9 });
  rock(fg, r, 1800, DH, 520, 170, { n: 9 });
  column(fg, r, 300, DH - 60, 70, 180, { broken: 1 });
  paint(P, fg, { top: '#03070e', bot: '#020408', y0: 700, y1: DH });
  embers(P, r, { n: 110, x0: 300, x1: 1620, y0: 200, y1: 1050, color: '#5ab8ff', core: '#e0f4ff', size: [0.8, 2.4], streak: 0.3, a: 0.75 });
  return { bloom: { a: 0.55, contrast: 2.0, blur: 34 }, vignette: { a: 0.75, inner: 0.4, cy: 0.48 } };
}

export const DARK = { castle: paintCastle, abyss: paintAbyss };
