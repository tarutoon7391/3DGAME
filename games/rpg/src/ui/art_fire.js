// ステージの絵（炎）：灼熱の火山（lava）・冥界（hell）
// 見どころは真ん中（x 600〜1320・y 250〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, rgba, mix, sky, glow, disk, soft, rays, skyPass, lightPass } from './art_kit.js';
import { puff, streaks, fog } from './art_air.js';
import { embers, flame, mottle } from './art_fx.js';
import { poly, rect, jagged, ridge, paint, fillPts, rimFill, deadTree, rock, spire } from './art_shapes.js';

/** 曲がりくねった帯（川）：中心線 pts（[x, y, 幅]）の両側を結ぶ */
function ribbon(pts) {
  const L = [];
  const R = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y, w] = pts[i];
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const [x1, y1] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    L.push([x - (dy / len) * w, y + (dx / len) * w]);
    R.unshift([x + (dy / len) * w, y - (dx / len) * w]);
  }
  return [...L, ...R];
}
/** なめらかな中心線（ベジェの点を並べる） */
function curvePts(a, b, c, d, n, w0, w1) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1], w0 + (w1 - w0) * t * t]);
  }
  return out;
}

/**
 * 光る川：外のにじみ（ぼかした足し算）→ 川の面（奥ほど明るい）→ ぼかした明るい芯 → 固まりかけた岩の板（板の間が光る割れ目になる）→ 暗い岸の縁
 * center：中心線 [x, y, 半幅]。colors：far・near（川の面の奥と手前）、core（芯）、glowC（にじみ）、crust（岩の板）、bank（岸）
 */
function glowRiver(P, r, center, { far, near, core, glowC, crust, bank, plate = 1, cols = 4 }) {
  const g = P.g;
  const shape = ribbon(center);
  const y0 = center[0][1];
  const y1 = center[center.length - 1][1];
  soft(P, { f: 0.25, blur: 16, mode: 'lighter', alpha: 0.9 }, (lg) => {
    lg.fillStyle = glowC;
    lg.beginPath();
    ribbon(center.map(([x, y, w]) => [x, y, w * 2.4])).forEach(([x, y], i) => (i ? lg.lineTo(x, y) : lg.moveTo(x, y)));
    lg.fill();
  });
  const body = g.createLinearGradient(0, y0, 0, y1);
  body.addColorStop(0, far);
  body.addColorStop(1, near);
  fillPts(g, shape, body);
  soft(P, { f: 0.5, blur: 4 }, (lg) => {
    lg.fillStyle = core;
    lg.beginPath();
    ribbon(center.map(([x, y, w]) => [x, y, w * 0.38])).forEach(([x, y], i) => (i ? lg.lineTo(x, y) : lg.moveTo(x, y)));
    lg.fill();
  });
  // 岩の板：中心線に沿って、川の幅に合わせた大きさで並べる（奥ほど小さい）
  const cr = new Path2D();
  for (let i = 1; i < center.length; i++) {
    const [x, y, w] = center[i];
    const [px, py] = center[i - 1];
    const dx = x - px;
    const dy = y - py;
    const len = Math.hypot(dx, dy) || 1;
    for (let j = 0; j < cols; j++) {
      if (r() < 0.18) continue;
      const off = ((j + 0.5) / cols - 0.5) * 1.7 + rr(r, -0.12, 0.12);
      const cx = x - (dy / len) * w * off;
      const cy = y + (dx / len) * w * off * 0.5 + rr(r, -0.04, 0.04) * w;
      const s = w * rr(r, 0.2, 0.34) * (Math.abs(off) > 0.5 ? 1.15 : 0.9) * plate;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const an = (k / 6) * TAU + rr(r, -0.3, 0.3);
        pts.push([cx + Math.cos(an) * s * rr(r, 0.7, 1.1), cy + Math.sin(an) * s * 0.45 * rr(r, 0.7, 1.1)]);
      }
      poly(cr, pts);
    }
  }
  g.save();
  g.beginPath();
  shape.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.clip();
  g.fillStyle = crust;
  g.fill(cr);
  g.restore();
  // 岸の縁（両側だけ。端は閉じない）
  g.strokeStyle = bank;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  const n = center.length;
  for (const side of [shape.slice(0, n), shape.slice(n)]) {
    g.beginPath();
    side.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
}

// ---------------- 灼熱の火山：噴き上がる溶岩と噴煙の大きな火山、斜面を下る溶岩の筋、手前を流れる溶岩の川 ----------------
function paintLava(P) {
  const { g, r } = P;
  const CR = { x: 960, y: 330 }; // 火口
  skyPass(P, [[0, '#080202'], [0.16, '#160504'], [0.34, '#3a0c06'], [0.48, '#7a220a'], [0.56, '#b0400e'], [0.62, '#6a1a08'], [1, '#100302']],
    [[CR.x, CR.y, 800, '#ff6a1a', 0.45, 0.8], [CR.x, 640, 1300, '#ff4a10', 0.35, 0.3]]);
  // 噴煙：火口から立ちのぼり、上で右へ広がる（下から火に照らされる）
  soft(P, { f: 0.35, blur: 5 }, (lg) => {
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const x = CR.x + Math.sin(t * 2.2) * 60 + t * t * 420;
      const y = CR.y - 20 - t * 360;
      const near = 1 - t;
      puff(lg, r, { x, y, w: 200 + t * 700, h: 110 + t * 160, dark: mix('#2a120e', '#120806', t), lit: mix('#5a1e10', '#ff7a2a', near * near), hi: mix('#7a2a14', '#ffc070', near ** 3), lx: 0, ly: 1, litA: 0.85, n: 9 });
    }
    for (let i = 0; i < 8; i++) puff(lg, r, { x: rr(r, -100, 700), y: rr(r, 60, 260), w: rr(r, 300, 600), h: rr(r, 80, 140), dark: '#1a0a08', lit: '#4a160c', lx: 0, ly: 1, litA: 0.7, n: 8 });
  });
  P.mark('smoke');
  // 遠い山（左右）
  const far = ridge(r, { base: 700, amp: 220, rough: 0.6, f: (t, v) => v * Math.min(1, Math.abs(t - 0.5) * 2.6) ** 0.8 });
  paint(P, far.path, { top: '#2a0c08', bot: '#4a1408', y0: far.top, y1: 720, light: { x: CR.x, y: CR.y, rad: 900, color: '#ff5a1a', a: 0.3 }, rim: { color: '#ff7a3a', a: 0.6 }, line: far.line, rimW: 1.2 });
  fog(P, r, { y: 690, h: 50, color: '#a8300c', a: 0.5 });
  // 火山：ごつごつした円錐
  const cone = new Path2D();
  poly(cone, jagged(r, [[360, 760], [520, 640], [660, 540], [760, 450], [850, 380], [894, 340], [930, 336], [960, 346], [994, 336], [1030, 340], [1078, 384], [1170, 460], [1270, 552], [1400, 650], [1560, 760]], 12, 4));
  paint(P, cone, { top: '#1c0806', bot: '#0e0403', y0: 330, y1: 760, light: { x: CR.x, y: CR.y + 40, rad: 520, color: '#ff5a1a', a: 0.35 }, rim: { color: '#ffa050', a: 0.8, rad: 600 }, rimW: 2.2 });
  // 斜面の岩の筋
  g.save();
  g.clip(cone);
  g.strokeStyle = 'rgba(0,0,0,.4)';
  g.lineWidth = 2;
  for (let i = 0; i < 30; i++) {
    const t = rr(r, -1, 1);
    g.beginPath();
    g.moveTo(CR.x + t * 60, CR.y + 20);
    g.lineTo(CR.x + t * 620 + rr(r, -40, 40), 760);
    g.stroke();
  }
  g.restore();
  // 斜面を下る溶岩の筋（ぼかした光 → 線）
  const flows = [];
  for (const [ex, k] of [[620, 1], [760, 0.8], [1120, 0.9], [1300, 1], [880, 0.6]]) {
    const pts = [[CR.x + (ex - CR.x) * 0.05, CR.y + 14]];
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      pts.push([CR.x + (ex - CR.x) * t + rr(r, -14, 14), CR.y + 14 + (720 - CR.y) * t ** 0.9 * k]);
    }
    flows.push(pts);
  }
  const strokeFlows = (lg, w, color) => {
    lg.strokeStyle = color;
    lg.lineWidth = w;
    lg.lineJoin = 'round';
    lg.lineCap = 'round';
    for (const pts of flows) {
      lg.beginPath();
      pts.forEach(([x, y], i) => (i ? lg.lineTo(x, y) : lg.moveTo(x, y)));
      lg.stroke();
    }
  };
  soft(P, { f: 0.25, blur: 8, mode: 'lighter' }, (lg) => strokeFlows(lg, 30, 'rgba(255,90,20,.6)'));
  const fg = g.createLinearGradient(0, CR.y, 0, 760);
  fg.addColorStop(0, '#fff0b0');
  fg.addColorStop(0.3, '#ffa030');
  fg.addColorStop(1, '#c02808');
  strokeFlows(g, 6, fg);
  strokeFlows(g, 2, 'rgba(255,250,210,.8)');
  // 火口の噴き上げ
  lightPass(P, [[CR.x, CR.y, 360, '#ff8a2a', 0.6], [CR.x, CR.y - 30, 140, '#fff0b0', 0.6, 1.4]]);
  const jet = new Path2D();
  for (let i = 0; i < 7; i++) {
    const w = rr(r, 10, 24);
    const h = rr(r, 60, 170);
    const x = CR.x + rr(r, -40, 40);
    jet.moveTo(x - w, CR.y + 10);
    jet.quadraticCurveTo(x - w * 0.3, CR.y - h * 0.6, x + rr(r, -14, 14), CR.y - h);
    jet.quadraticCurveTo(x + w * 0.3, CR.y - h * 0.6, x + w, CR.y + 10);
    jet.closePath();
  }
  soft(P, { f: 0.5, blur: 3, mode: 'lighter' }, (lg) => {
    const jg = lg.createLinearGradient(0, CR.y - 170, 0, CR.y + 10);
    jg.addColorStop(0, 'rgba(255,140,40,0)');
    jg.addColorStop(0.45, 'rgba(255,160,60,.7)');
    jg.addColorStop(1, 'rgba(255,244,192,1)');
    lg.fillStyle = jg;
    lg.fill(jet);
  });
  embers(P, r, { n: 80, x0: CR.x - 220, x1: CR.x + 220, y0: CR.y - 260, y1: CR.y + 40, color: '#ff8a2a', core: '#fff0b0', size: [1.4, 3.6], streak: 0.6, ang: -Math.PI / 2, a: 1 });
  P.mark('volcano');
  // 溶岩の川（火山のふもとから手前へ）と黒い岸
  const plain = ridge(r, { base: 790, amp: 50, rough: 0.5 });
  paint(P, plain.path, { top: '#2a0a06', bot: '#120403', y0: 740, y1: DH, light: { x: 900, y: 900, rad: 800, color: '#ff4a10', a: 0.25 }, rim: { color: '#ff8a40', a: 0.6 }, line: plain.line });
  glowRiver(P, r, curvePts([1000, 772], [1100, 850], [760, 930], [600, DH + 60], 26, 16, 160), { far: '#ffb848', near: '#ff5a12', core: 'rgba(255,244,190,.9)', glowC: 'rgba(255,90,20,.7)', crust: 'rgba(30,6,3,.92)', bank: '#120302', plate: 1.3, cols: 5 });
  // 手前の黒い岩
  const rk = new Path2D();
  rock(rk, r, 160, DH, 640, 280, { n: 12, jag: 0.3 });
  rock(rk, r, 1760, DH, 720, 300, { n: 12, jag: 0.3 });
  rock(rk, r, 1360, DH, 360, 140, { n: 8 });
  rimFill(g, rk, '#0c0302', 'rgba(255,120,50,.6)', { dx: 2, dy: -2 });
  embers(P, r, { n: 130, y0: 200, y1: DH, color: '#ff6a1a', core: '#ffd080', size: [0.8, 2.4], streak: 0.4, a: 0.85 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.45 }, (lg, Q) => sky(Q, [[0, '#4a2a2a'], [0.5, '#a06040'], [1, '#6a2010']]));
  mottle(P, r, { n: 26, a: 0.22, light: '#ffb070', dark: '#000000' });
  P.mark('fg');
  return { bloom: { a: 0.6, contrast: 2.2, blur: 34 }, vignette: { a: 0.7, inner: 0.42, cy: 0.46 } };
}

// ---------------- 冥界：巨大な赤い月、黒い尖塔の城、門から流れ出る炎の川、昇る魂 ----------------
function paintHell(P) {
  const { g, r } = P;
  const MOON = { x: 960, y: 400 };
  skyPass(P, [[0, '#030001'], [0.2, '#10020a'], [0.38, '#280410'], [0.52, '#560a16'], [0.6, '#821418'], [0.66, '#3a0610'], [1, '#080103']],
    [[MOON.x, MOON.y, 1000, '#d01828', 0.5, 0.8], [MOON.x, 660, 1300, '#ff3a1a', 0.3, 0.3]]);
  // 赤い月（模様と、暗い縁の輪）
  glow(P, MOON.x, MOON.y, 600, '#ff2a2a', 0.35);
  disk(P, MOON.x, MOON.y, 250, '#ff7a5a', '#b01a1e');
  soft(P, { f: 0.5, blur: 6 }, (lg) => {
    lg.fillStyle = 'rgba(90,0,10,.4)';
    for (const [dx, dy, rx, ry] of [[-80, -60, 90, 56], [60, 30, 70, 50], [-20, 110, 60, 30], [110, -110, 40, 30], [-140, 60, 40, 60]]) {
      lg.beginPath();
      lg.ellipse(MOON.x + dx, MOON.y + dy, rx, ry, 0.4, 0, TAU);
      lg.fill();
    }
  });
  streaks(P, r, { y0: 260, y1: 520, n: 18, x0: 300, x1: 1620, color: '#1a0208', lit: '#a0202a', ly: 0.4, a: 0.85, blur: 2.5, th: [4, 12], len: [260, 700] });
  streaks(P, r, { y0: 60, y1: 240, n: 14, color: '#1a020a', lit: '#5a0a18', ly: 0.4, a: 0.7, blur: 3, th: [6, 16] });
  P.mark('moon');
  // 遠い山並み（とがった岩）
  const far = ridge(r, { base: 700, amp: 160, rough: 0.68 });
  paint(P, far.path, { top: '#2a0610', bot: '#4a0a14', y0: far.top, y1: 720, light: { x: MOON.x, y: MOON.y, rad: 900, color: '#ff3a3a', a: 0.25 }, rim: { color: '#ff5a4a', a: 0.6 }, line: far.line, rimW: 1.2 });
  fog(P, r, { y: 700, h: 50, color: '#9a1a20', a: 0.5 });
  // 黒い尖塔の城（月を背に）
  const cit = new Path2D();
  spire(cit, r, MOON.x, 680, 74, 500, { spikes: 2 });
  for (const [dx, w, h, bend] of [[-110, 50, 360, -14], [110, 54, 380, 16], [-200, 42, 270, -20], [210, 40, 290, 18], [-290, 34, 190, -10], [300, 34, 210, 12], [-40, 34, 320, -6], [50, 34, 340, 8]]) {
    spire(cit, r, MOON.x + dx, 690 - Math.abs(dx) * 0.1, w, h, { spikes: Math.abs(dx) > 250 ? 2 : 0, bend });
  }
  // 尖塔の立つ岩山と、低い城壁
  poly(cit, jagged(r, [[MOON.x - 460, 760], [MOON.x - 360, 700], [MOON.x - 260, 664], [MOON.x - 130, 640], [MOON.x, 632], [MOON.x + 140, 642], [MOON.x + 270, 668], [MOON.x + 360, 704], [MOON.x + 470, 760]], 12, 4));
  poly(cit, [[MOON.x - 310, 680], [MOON.x - 300, 632], [MOON.x + 300, 632], [MOON.x + 310, 680]]);
  for (let x = MOON.x - 300; x < MOON.x + 290; x += 26) poly(cit, [[x, 634], [x + 9, 614], [x + 18, 634]]);
  const wins = [];
  for (let i = 0; i < 16; i++) wins.push([MOON.x + rr(r, -280, 280), rr(r, 470, 670), 3, rr(r, 7, 12)]);
  soft(P, { f: 0.25, blur: 12, mode: 'lighter', alpha: 0.6 }, (lg) => {
    lg.fillStyle = '#ff2a2a';
    lg.fill(cit);
  });
  rimFill(g, cit, '#070103', 'rgba(255,90,80,.75)', { dy: -2 });
  for (const [x, y, w, h] of wins) {
    glow(P, x, y, 14, '#ff3a20', 0.6);
    g.fillStyle = '#ffb070';
    g.fillRect(x - w / 2, y - h / 2, w, h);
  }
  // 左右の高い尖塔
  const side = new Path2D();
  spire(side, r, 170, DH, 140, 900, { spikes: 7, bend: 40 });
  spire(side, r, 330, DH, 80, 560, { spikes: 4, bend: 20 });
  spire(side, r, 1760, DH, 150, 960, { spikes: 7, bend: -40 });
  spire(side, r, 1590, DH, 84, 520, { spikes: 4, bend: -16 });
  P.mark('citadel');
  // 炎の川：門から手前へ（橋がかかる）
  const ground = ridge(r, { base: 780, amp: 40, rough: 0.5 });
  paint(P, ground.path, { top: '#1e0408', bot: '#0a0103', y0: 740, y1: DH, light: { x: MOON.x, y: 900, rad: 800, color: '#ff2a1a', a: 0.3 }, rim: { color: '#ff4a3a', a: 0.6 }, line: ground.line });
  const river = curvePts([MOON.x, 724], [MOON.x + 150, 810], [MOON.x - 230, 930], [MOON.x - 20, DH + 80], 26, 14, 170);
  glowRiver(P, r, river, { far: '#ffa060', near: '#d01818', core: 'rgba(255,200,120,.8)', glowC: 'rgba(255,30,30,.75)', crust: 'rgba(24,2,6,.9)', bank: '#0a0103' });
  // 岸の炎
  for (let i = 0; i < 18; i++) {
    const t = rr(r, 0.12, 0.92);
    const [x, y, w] = river[Math.round(t * 26)];
    const s = r() < 0.5 ? -1 : 1;
    flame(P, x + s * w * rr(r, 0.7, 1), y, 8 + t * 26);
  }
  // 石の橋
  const br = new Path2D();
  br.moveTo(780, 808);
  br.lineTo(1140, 808);
  br.lineTo(1150, 858);
  br.lineTo(1104, 858);
  br.quadraticCurveTo(962, 778, 818, 858);
  br.lineTo(770, 858);
  br.closePath();
  for (let x = 786; x < 1134; x += 24) rect(br, x, 794, 8, 16);
  rimFill(g, br, '#0c0204', 'rgba(255,110,70,.7)', { dy: -1.6 });
  rimFill(g, side, '#050102', 'rgba(255,60,60,.5)', { dx: 2, dy: -1 });
  // 枯れ木
  const dt = new Path2D();
  deadTree(dt, r, 470, 1000, 300, { lean: 0.2, depth: 6 });
  deadTree(dt, r, 1460, 990, 280, { lean: -0.25, depth: 6 });
  const fgr = new Path2D();
  rock(fgr, r, 560, DH, 520, 120, { n: 10 });
  rock(fgr, r, 1380, DH, 560, 130, { n: 10 });
  fgr.addPath(dt);
  rimFill(g, fgr, '#060102', 'rgba(255,70,50,.45)', { dy: -1.6 });
  P.mark('river');
  // 昇る魂（青白い光）と火の粉
  embers(P, r, { n: 46, x0: 300, x1: 1620, y0: 300, y1: 1000, color: '#9ad8ff', core: '#f0faff', size: [1.4, 3], halo: 6, streak: 0.8, ang: -Math.PI / 2, a: 0.75 });
  embers(P, r, { n: 120, y0: 200, y1: DH, color: '#ff3a1a', core: '#ffb070', size: [0.8, 2.2], streak: 0.3, a: 0.8 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.45 }, (lg, Q) => sky(Q, [[0, '#2a0a2a'], [0.5, '#a04040'], [1, '#4a0a10']]));
  mottle(P, r, { n: 24, a: 0.2, light: '#ff8080', dark: '#000000' });
  P.mark('fg');
  return { bloom: { a: 0.55, contrast: 2.2, blur: 34 }, vignette: { a: 0.72, inner: 0.42, cy: 0.46 } };
}

export const FIRE = { lava: paintLava, hell: paintHell };
