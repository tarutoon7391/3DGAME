// ステージの絵（地上の風景）：竜の高原（wilds）・黄昏の古戦場（dusk）
// 見どころは真ん中（x 600〜1320・y 250〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, mix, sky, glow, disk, soft, rays, skyPass } from './art_kit.js';
import { puff, streaks, fog, cumulus } from './art_air.js';
import { embers } from './art_fx.js';
import { poly, rect, ridge, paint, fillPts, rimFill, jagged, leafMass, rock, dragon } from './art_shapes.js';
import { arcade } from './art_build.js';

// ---------------- 竜の高原：晴れた空と積雲、雪の峰、岩山の間の金色の高原を竜が渡る ----------------
const SUNW = { x: 1490, y: 196 };

/** 切り立った岩山：岩の柱を寄せ、日の当たる右の面を明るく、左の面を暗く塗り分ける。上には草 */
function crag(P, r, x, yb, w, h, { n = 4, lit = '#d8bc8a', mid = '#8a7462', dark = '#4a3e3a', grass = '#9aa84a', a = 1 } = {}) {
  const g = P.g;
  g.save();
  g.globalAlpha = a;
  const cols = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    cols.push({ t, px: x + (t - 0.5) * w * 0.78 + rr(r, -8, 8), pw: (w / n) * rr(r, 1.1, 1.6), ph: h * (0.5 + 0.5 * Math.sin(Math.PI * t) ** 0.7) * rr(r, 0.84, 1.08) });
  }
  cols.sort((A, B) => A.ph - B.ph);
  for (const { px, pw, ph } of cols) {
    const top = yb - ph;
    const pk = px + rr(r, -0.12, 0.12) * pw;
    const outline = jagged(r, [[px - pw / 2, yb + 4], [px - pw * 0.46, yb - ph * 0.55], [px - pw * 0.34, top + ph * 0.07], [pk, top], [px + pw * 0.34, top + ph * 0.06], [px + pw * 0.46, yb - ph * 0.5], [px + pw / 2, yb + 4]], 7, 3, false);
    fillPts(g, outline, mid);
    const mx = px + pw * rr(r, 0.02, 0.12);
    const litF = jagged(r, [[pk, top], [px + pw * 0.34, top + ph * 0.06], [px + pw * 0.46, yb - ph * 0.5], [px + pw / 2, yb + 4], [mx, yb + 4], [mx - pw * 0.06, yb - ph * 0.45]], 5, 3);
    fillPts(g, litF, lit);
    const darkF = jagged(r, [[px - pw / 2, yb + 4], [px - pw * 0.46, yb - ph * 0.55], [px - pw * 0.34, top + ph * 0.07], [px - pw * 0.22, yb - ph * 0.5], [px - pw * 0.3, yb + 4]], 5, 3);
    fillPts(g, darkF, dark);
    // 割れ目と岩棚
    g.strokeStyle = 'rgba(40,28,24,.45)';
    g.lineWidth = 1.6;
    for (let k = 0; k < 5; k++) {
      const yy = top + ph * rr(r, 0.15, 0.9);
      g.beginPath();
      g.moveTo(px - pw * rr(r, 0.1, 0.4), yy);
      g.lineTo(px + pw * rr(r, 0.1, 0.4), yy + rr(r, -6, 6));
      g.stroke();
    }
    // 上の草
    const gr = new Path2D();
    leafMass(gr, r, pk, top + 6, pw * 0.3, 10, 12, [5, 10]);
    g.fillStyle = grass;
    g.fill(gr);
  }
  g.restore();
}

function paintWilds(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#123566'], [0.26, '#2f6aa4'], [0.44, '#72a2c8'], [0.55, '#b4c8d2'], [0.61, '#f0dcae'], [0.69, '#e4c48a'], [1, '#5a6232']],
    [[SUNW.x, SUNW.y, 1000, '#fff2c8', 0.4], [SUNW.x, SUNW.y, 240, '#ffffff', 0.55], [900, 660, 1300, '#ffe2a8', 0.3, 0.28]]);
  disk(P, SUNW.x, SUNW.y, 44, '#ffffff', '#fff4d0', { halo: 0.25 });
  rays(P, r, { x: SUNW.x, y: SUNW.y, n: 14, len: 900, ang: Math.PI * 0.75, spread: 1.6, w0: 10, w1: [20, 60], color: '#fff6d8', a: 0.12, blur: 8 });
  // 高い筋雲と積雲（真ん中の空は竜のために空ける）
  streaks(P, r, { y0: 60, y1: 230, n: 16, color: '#bcd0e4', lit: '#ffffff', a: 0.5, blur: 3, th: [5, 14], len: [260, 700] });
  soft(P, { f: 0.5, blur: 2.5 }, (lg) => {
    const c = { shade: '#a4b6cc', lit: '#f7f9fb', hi: '#ffffff', lx: 0.5, ly: -0.86 };
    cumulus(lg, r, { ...c, x: 1180, y: 560, w: 320, h: 90, n: 10 });
    cumulus(lg, r, { ...c, x: 720, y: 548, w: 300, h: 100, n: 10 });
    cumulus(lg, r, { ...c, x: 280, y: 470, w: 720, h: 270, n: 22 });
    cumulus(lg, r, { ...c, x: 1680, y: 452, w: 760, h: 300, n: 22 });
  });
  P.mark('sky');
  // 雪の峰（遠く・青く霞む）
  const R1 = ridge(r, { base: 652, amp: 230, rough: 0.62, f: (t, v) => v * (0.45 + 0.55 * Math.sin(t * 3.4 + 0.4) ** 2) });
  const snow = g.createLinearGradient(0, R1.top, 0, 652);
  for (const [t, c] of [[0, '#f6f9fc'], [0.3, '#e0e9f2'], [0.42, '#8a9eb6'], [0.7, '#7e92aa'], [1, '#a6b8c8']]) snow.addColorStop(t, c);
  paint(P, R1.path, { top: snow, y0: R1.top, y1: R1.top + 150, light: { x: SUNW.x, y: SUNW.y, rad: 900, color: '#fff2d0', a: 0.3 }, rim: { color: '#ffffff', a: 0.75 }, line: R1.line, rimW: 1.4 });
  fog(P, r, { y: 640, h: 50, color: '#dfe6e0', a: 0.55 });
  const R2 = ridge(r, { base: 704, amp: 110, rough: 0.55 });
  paint(P, R2.path, { top: '#6e8c84', bot: '#8a9a7a', y0: R2.top, y1: 720, light: { x: SUNW.x, y: SUNW.y, rad: 1100, color: '#fff0c0', a: 0.25 } });
  fog(P, r, { y: 702, h: 40, color: '#efe2bc', a: 0.5 });
  P.mark('ridges');
  // 竜（真ん中の空を渡る。遠いほど霞む）
  dragon(g, 1000, 330, 330, '#243048', { rot: -0.1, wa: 0.15 });
  dragon(g, 1300, 236, 130, '#485a78', { rot: -0.12, wa: 0.7 });
  dragon(g, 700, 290, 92, '#5a6c8a', { flip: true, rot: 0.08, wa: 0.4 });
  dragon(g, 1440, 392, 52, '#7a8ca8', { rot: -0.04, wa: 0.9 });
  dragon(g, 560, 410, 38, '#8496b0', { flip: true, wa: 0.2 });
  // 岩山（左右）と、遠くの岩の柱
  crag(P, r, 960, 728, 120, 190, { n: 2, a: 0.55, lit: '#e0d6c0', mid: '#a8a296', dark: '#8a8a88', grass: '#b8c08a' });
  crag(P, r, 250, 790, 400, 540, { n: 5 });
  crag(P, r, 1680, 790, 440, 580, { n: 5 });
  fog(P, r, { y: 760, h: 60, color: '#f0e2b8', a: 0.4 });
  P.mark('crags');
  // 金色の高原（なだらかな起伏、手前ほど濃い）・遠くの湖・木立
  const H1 = ridge(r, { base: 770, amp: 64, rough: 0.5, f: (t, v) => v * 0.6 + 0.4 * Math.sin(t * TAU * 1.5) ** 2 });
  paint(P, H1.path, { top: '#d0be6a', bot: '#8e8e42', y0: H1.top, y1: 830, light: { x: SUNW.x, y: 500, rad: 900, color: '#fff0b0', a: 0.35 }, rim: { color: '#fff4c0', a: 0.65 }, line: H1.line, rimW: 1.2 });
  const lake = g.createLinearGradient(0, 782, 0, 806);
  lake.addColorStop(0, '#dfeef6');
  lake.addColorStop(1, '#7aa6c8');
  g.fillStyle = lake;
  g.beginPath();
  g.ellipse(1190, 794, 120, 11, 0, 0, TAU);
  g.fill();
  const grove = new Path2D();
  for (const [cx, n] of [[640, 6], [1330, 5], [1520, 4]]) {
    for (let i = 0; i < n; i++) leafMass(grove, r, cx + i * 16 + rr(r, -6, 6), 790 + rr(r, -4, 4), 12, 9, 7, [4, 8]);
  }
  g.fillStyle = '#4a5a2a';
  g.fill(grove);
  const st = new Path2D();
  for (const [x, h] of [[760, 46], [790, 64], [822, 40], [1050, 50], [1076, 34]]) poly(st, [[x - 9, 800], [x - 7, 800 - h], [x + 3, 800 - h - 6], [x + 9, 800]]);
  g.fillStyle = '#4e4636';
  g.fill(st);
  // 雲の影（地面に落ちる大きな暗い斑）
  soft(P, { f: 0.125, blur: 18, alpha: 0.3 }, (lg) => {
    lg.fillStyle = '#20301a';
    for (const [x, y, rx] of [[400, 860, 300], [1300, 900, 360], [900, 1010, 260]]) {
      lg.beginPath();
      lg.ellipse(x, y, rx, rx * 0.16, 0, 0, TAU);
      lg.fill();
    }
  });
  const H2 = ridge(r, { base: 910, amp: 110, rough: 0.5, f: (t, v) => v * 0.5 + 0.5 * Math.max(0, 1 - Math.abs(t - 0.2) * 2.2) });
  paint(P, H2.path, { top: '#8e9c46', bot: '#56602a', y0: H2.top, y1: 970, light: { x: SUNW.x, y: 600, rad: 1000, color: '#fff0b0', a: 0.25 }, rim: { color: '#e8f0a0', a: 0.55 }, line: H2.line, rimW: 1.2 });
  const road = g.createLinearGradient(0, 800, 0, DH);
  road.addColorStop(0, 'rgba(236,216,160,.55)');
  road.addColorStop(1, 'rgba(200,170,110,.7)');
  g.fillStyle = road;
  g.beginPath();
  g.moveTo(950, 802);
  g.bezierCurveTo(1040, 870, 820, 950, 900, DH + 10);
  g.lineTo(1070, DH + 10);
  g.bezierCurveTo(960, 950, 1080, 870, 962, 802);
  g.fill();
  // 手前の草の丘と岩、草の筋
  const mound = new Path2D();
  rock(mound, r, 160, DH + 30, 760, 170, { n: 12, jag: 0.12 });
  rock(mound, r, 1780, DH + 30, 820, 200, { n: 12, jag: 0.12 });
  paint(P, mound, { top: '#56602c', bot: '#262c12', y0: 880, y1: DH, light: { x: SUNW.x, y: 700, rad: 1300, color: '#f0e890', a: 0.25 } });
  crag(P, r, 120, DH + 6, 420, 170, { n: 3, lit: '#c8ae84', mid: '#7a6a58', dark: '#3e342e', grass: '#7a8a3a' });
  crag(P, r, 1810, DH + 6, 460, 210, { n: 3, lit: '#c8ae84', mid: '#7a6a58', dark: '#3e342e', grass: '#7a8a3a' });
  const fg = new Path2D();
  for (let i = 0; i < 200; i++) {
    const x = r() < 0.5 ? rr(r, -40, 540) : rr(r, 1380, 1960);
    const y = DH - rr(r, 0, 150) * (1 - Math.min(1, Math.abs(x < 960 ? x - 160 : x - 1780) / 380));
    const h = rr(r, 14, 44);
    poly(fg, [[x - 2.2, y + 4], [x + rr(r, -10, 10), y - h], [x + 2.2, y + 4]]);
  }
  paint(P, fg, { top: '#3a4420', bot: '#161c0c', y0: 840, y1: DH, light: { x: SUNW.x, y: 700, rad: 1300, color: '#e8e090', a: 0.22 } });
  g.strokeStyle = 'rgba(230,236,150,.22)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 140; i++) {
    const x = rr(r, 300, 1620);
    const y = rr(r, 900, DH);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rr(r, -4, 6), y - rr(r, 6, 16));
    g.stroke();
  }
  fog(P, r, { y: 860, h: 80, color: '#f0e0b0', a: 0.16 });
  P.mark('fg');
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.35 }, (lg, Q) => { glow(Q, SUNW.x, SUNW.y, 1500, '#fff0c0', 0.6, 'source-over'); });
  return { bloom: { a: 0.32, contrast: 1.8, blur: 30 }, vignette: { a: 0.45, inner: 0.5 }, grain: 0.035 };
}

// ---------------- 黄昏の古戦場：地平に沈む大きな日、崩れた城壁、戦場に残る槍と旗 ----------------
const SUND = { x: 960, y: 600 };

/** 旗：少し傾いた竿と、風で右へなびくぼろぼろの布 */
function banner(p, r, x, yb, h, { lean = 0, w = 70, fh = 46, wave = 1, cloth = p } = {}) {
  const sx = Math.sin(lean);
  const cy = Math.cos(lean);
  const tx = x + sx * h;
  const ty = yb - cy * h;
  poly(p, [[x - 2.6, yb + 2], [tx - 1.4, ty], [tx + 1.4, ty], [x + 2.6, yb + 2]]);
  poly(p, [[tx - 4, ty + 3], [tx + sx * 14, ty - cy * 14], [tx + 4, ty + 3]]);
  const ax = tx - sx * 10;
  const ay = ty + cy * 10;
  const top = [];
  const bot = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const wv = Math.sin(t * Math.PI * 1.7 + wave) * 8 * t;
    top.push([ax + w * t, ay + wv + t * 8]);
    bot.push([ax - sx * fh + w * t * 0.9, ay + cy * fh + wv + t * 6 - (i % 2 ? rr(r, 6, 18) * t : 0)]);
  }
  const ex = ax + w;
  const ey = ay + 8;
  poly(cloth, [...top, [ex - rr(r, 4, 12), ey + fh * 0.3], [ex + rr(r, 0, 6), ey + fh * 0.5], [ex - rr(r, 8, 16), ey + fh * 0.7], ...bot.reverse()]);
}

/** 崩れた城壁：胸壁の欠けた壁が続き、ところどころ崩れて低い */
function ruinWall(p, r, x0, x1, yb, h) {
  for (let x = x0; x < x1;) {
    const sw = rr(r, 40, 120);
    if (r() < 0.38) {
      const hh = h * rr(r, 0.2, 0.6);
      const pts = [[x, yb + 2]];
      for (let k = 0; k <= 4; k++) pts.push([x + (sw * k) / 4, yb - hh * rr(r, 0.55, 1.1)]);
      pts.push([x + sw, yb + 2]);
      poly(p, pts);
    } else {
      const hh = h * rr(r, 0.85, 1.05);
      rect(p, x, yb - hh, sw + 1, hh + 2);
      for (let cx = x + 2; cx < x + sw - 9; cx += 18) if (r() < 0.8) rect(p, cx, yb - hh - 9, 9, 10);
    }
    x += sw;
  }
}

/** 崩れた塔（上が斜めに欠ける） */
function ruinTower(p, r, x, yb, w, h, dir = 1) {
  const pts = [[x - w / 2, yb + 2]];
  for (let k = 0; k <= 6; k++) {
    const t = k / 6;
    pts.push([x - w / 2 + w * t, yb - h * (1 - 0.32 * (dir > 0 ? t : 1 - t)) + (k % 2 ? rr(r, 4, 16) : 0)]);
  }
  pts.push([x + w / 2, yb + 2]);
  poly(p, pts);
  rect(p, x - w / 2 - 6, yb - h * 0.52, w + 12, 8);
}

/** 地平の近くの雲（下から日に照らされる） */
function puffLow(lg, r, x, y, near) {
  puff(lg, r, { x, y, w: rr(r, 300, 520), h: rr(r, 60, 120), dark: '#3a1830', lit: mix('#8a3048', '#ff9a5a', near), hi: mix('#c05040', '#ffd090', near), lx: (SUND.x - x) / 2000, ly: 1, litA: 0.85, n: 9 });
}

/** 剣（刃・鍔・柄）を地面に刺す。a＝刃の向き、k＝大きさ */
function sword(p, x, y, a, k) {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const ex = x + ca * 40 * k;
  const ey = y + sa * 40 * k;
  poly(p, [[x - 2 * k, y], [ex - 2.4 * k, ey], [ex + 2.4 * k, ey], [x + 2 * k, y]]);
  const nx = -sa * 9 * k;
  const ny = ca * 9 * k;
  poly(p, [[ex - nx, ey - ny], [ex + nx, ey + ny], [ex + nx + ca * 3 * k, ey + ny + sa * 3 * k], [ex - nx + ca * 3 * k, ey - ny + sa * 3 * k]]);
  poly(p, [[ex - 1.4 * k, ey], [ex + ca * 14 * k - 1.4 * k, ey + sa * 14 * k], [ex + ca * 14 * k + 1.4 * k, ey + sa * 14 * k], [ex + 1.4 * k, ey]]);
}

function paintDusk(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#160c28'], [0.16, '#2c1440'], [0.3, '#5a2050'], [0.42, '#a23a54'], [0.5, '#dc6044'], [0.555, '#f8a052'], [0.58, '#ffd27c'], [0.62, '#c4583a'], [0.72, '#4a1c2c'], [1, '#160a14']],
    [[SUND.x, SUND.y, 1300, '#ff7a3a', 0.5, 0.42], [SUND.x, SUND.y, 520, '#ffd890', 0.55, 0.6], [SUND.x, SUND.y - 160, 900, '#ff6a6a', 0.18, 0.7]]);
  disk(P, SUND.x, SUND.y, 108, '#fff8e0', '#ffc868', { halo: 0.2 });
  rays(P, r, { x: SUND.x, y: SUND.y, n: 18, len: 1100, ang: -Math.PI / 2, spread: 2.6, w0: 20, w1: [20, 70], color: '#ffc080', a: 0.12, blur: 9 });
  // 夕焼けの雲：高い筋雲、日にかかる細い雲、地平の近くの下から照らされた雲
  streaks(P, r, { y0: 90, y1: 420, n: 30, color: '#3a1838', lit: '#ff8c6a', ly: 0.42, a: 0.85, blur: 3, th: [6, 20], len: [300, 900] });
  streaks(P, r, { y0: 540, y1: 600, n: 10, x0: 600, x1: 1320, color: '#7a2a3a', lit: '#ffb070', ly: 0.4, a: 0.8, blur: 2, th: [3, 8], len: [160, 420] });
  soft(P, { f: 0.35, blur: 4 }, (lg) => {
    for (let i = 0; i < 9; i++) {
      const x = -60 + (i + rr(r, 0.1, 0.9)) * 230;
      if (Math.abs(x - SUND.x) < 180) continue;
      puffLow(lg, r, x, 520 + rr(r, -40, 30), Math.max(0, 1 - Math.abs(x - SUND.x) / 900));
    }
  });
  // 烏
  g.strokeStyle = '#1c0c18';
  g.lineWidth = 2.2;
  g.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    const x = rr(r, 620, 1400);
    const y = rr(r, 200, 420);
    const s = rr(r, 6, 14);
    g.beginPath();
    g.moveTo(x - s, y - s * 0.4);
    g.quadraticCurveTo(x - s * 0.4, y - s * 0.5, x, y);
    g.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s, y - s * 0.4);
    g.stroke();
  }
  P.mark('sky');
  // 遠い丘
  const light = { x: SUND.x, y: SUND.y, rad: 900, color: '#ffb060', a: 0.4 };
  const R1 = ridge(r, { base: 646, amp: 60, rough: 0.55 });
  paint(P, R1.path, { top: '#6a2a3c', bot: '#8a3a3a', y0: R1.top, y1: 660, light, rim: { color: '#ffd08a', a: 0.8 }, line: R1.line, rimW: 1.4 });
  fog(P, r, { y: 650, h: 40, color: '#ff9a5a', a: 0.45 });
  // 崩れた城壁と塔・門（日を背にしたシルエット。縁が金色に光る）
  const ruin = new Path2D();
  ruinWall(ruin, r, 180, 820, 712, 96);
  ruinWall(ruin, r, 1110, 1760, 716, 104);
  ruinWall(ruin, r, 820, 1110, 716, 30);
  ruinTower(ruin, r, 470, 716, 110, 300, 1);
  ruinTower(ruin, r, 700, 716, 70, 190, -1);
  ruinTower(ruin, r, 1500, 720, 120, 270, -1);
  const gate = arcade(r, 1250, 1400, 720, 230, 1, { thick: 0.42, broken: 0.7 });
  soft(P, { f: 0.25, blur: 10, mode: 'lighter', alpha: 0.45 }, (lg) => {
    lg.fillStyle = '#ff9a50';
    lg.fill(ruin);
    lg.fill(gate, 'evenodd');
  });
  const rim = g.createRadialGradient(SUND.x, SUND.y, 80, SUND.x, SUND.y, 800);
  rim.addColorStop(0, 'rgba(255,214,150,1)');
  rim.addColorStop(1, 'rgba(255,150,90,.35)');
  rimFill(g, ruin, '#2a1222', rim, { dy: -2.2 });
  rimFill(g, gate, '#2a1222', rim, { dy: -2.2, rule: 'evenodd' });
  for (const [x, y, w, h] of [[470, 520, 10, 24], [470, 600, 10, 24], [1500, 560, 10, 24], [700, 600, 8, 18]]) {
    fillPts(g, [[x - w / 2, y + h / 2], [x - w / 2, y - h / 4], [x, y - h / 2], [x + w / 2, y - h / 4], [x + w / 2, y + h / 2]], '#e2783e');
  }
  fog(P, r, { y: 720, h: 50, color: '#d8603a', a: 0.4 });
  P.mark('ruins');
  // 戦場：起伏のある野、刺さった槍と剣、立ち並ぶ旗
  const field = ridge(r, { base: 790, amp: 70, rough: 0.5, f: (t, v) => v * 0.5 + 0.5 * Math.sin(t * Math.PI * 2.2) ** 2 });
  paint(P, field.path, { top: '#3a1a28', bot: '#24101a', y0: field.top, y1: 900, light: { ...light, a: 0.3 }, rim: { color: '#ffb070', a: 0.7 }, line: field.line, rimW: 1.4 });
  const arms = new Path2D();
  const cloths = new Path2D();
  for (let i = 0; i < 70; i++) {
    const x = rr(r, 60, 1860);
    const y = rr(r, 780, 900);
    const a = -Math.PI / 2 + rr(r, -0.5, 0.5);
    const L = rr(r, 30, 90) * (y / 840);
    if (r() < 0.45) poly(arms, [[x - 1.6, y], [x + Math.cos(a) * L - 1, y + Math.sin(a) * L], [x + Math.cos(a) * L + 1, y + Math.sin(a) * L], [x + 1.6, y]]);
    else sword(arms, x, y, a, L / 60);
  }
  for (const [x, yb, h, lean, w] of [[640, 820, 330, -0.06, 84], [790, 800, 270, 0.08, 66], [1160, 812, 360, 0.05, 90], [1300, 800, 250, -0.1, 60], [480, 830, 220, 0.12, 56], [1480, 826, 230, -0.04, 58], [990, 790, 180, 0.15, 44]]) {
    banner(arms, r, x, yb, h, { lean, w, fh: w * 0.62, wave: rr(r, 0, 3), cloth: cloths });
  }
  rimFill(g, arms, '#1e0c16', 'rgba(255,170,100,.55)', { dy: -1.4 });
  rimFill(g, cloths, '#3e0e1c', 'rgba(255,150,90,.6)', { dy: -1.6 });
  P.mark('field');
  // 手前：暗い地面、大きな旗と剣、盾
  const fg = new Path2D();
  const ground = ridge(r, { base: DH - 60, amp: 90, rough: 0.55, f: (t, v) => v * 0.4 + 0.6 * Math.abs(t - 0.5) ** 1.5 * 2.8 });
  fg.addPath(ground.path);
  const fgc = new Path2D();
  banner(fg, r, 180, DH, 760, { lean: 0.07, w: 190, fh: 130, wave: 0.5, cloth: fgc });
  banner(fg, r, 1790, DH, 560, { lean: -0.12, w: 130, fh: 90, wave: 2, cloth: fgc });
  sword(fg, 330, 1040, -1.25, 3.2);
  sword(fg, 1630, 1030, -1.9, 2.8);
  for (const [x, y, rx] of [[430, 1050, 46], [1500, 1062, 40]]) {
    fg.moveTo(x + rx, y);
    fg.ellipse(x, y, rx, rx * 0.7, -0.3, 0, TAU);
  }
  paint(P, fg, { top: '#140810', bot: '#0a0408', y0: 700, y1: DH, light: { x: SUND.x, y: SUND.y, rad: 1100, color: '#ff8a50', a: 0.12 } });
  rimFill(g, fgc, '#2a0812', 'rgba(255,140,80,.5)', { dx: 1.5, dy: -1.5 });
  embers(P, r, { n: 90, x0: 100, x1: 1820, y0: 300, y1: 1000, color: '#ffb060', core: '#ffe6b0', size: [0.8, 2.2], streak: 0.2, a: 0.7 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.45 }, (lg, Q) => sky(Q, [[0, '#4a3a9a'], [0.5, '#a08070'], [1, '#6a2a4a']]));
  P.mark('fg');
  return { bloom: { a: 0.5, contrast: 2.0, blur: 34 }, vignette: { a: 0.6, inner: 0.45, cy: 0.52 } };
}

export const LAND = { wilds: paintWilds, dusk: paintDusk };
