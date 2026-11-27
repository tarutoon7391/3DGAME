// ステージの絵（冷たい青）：星降る氷原（frost）・蒼海の神殿（sea）
// 見どころは真ん中（x 600〜1320・y 250〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, rgba, mix, sky, glow, soft, stars, rays, skyPass, lightPass } from './art_kit.js';
import { fog } from './art_air.js';
import { embers, snow, bubbles, mottle } from './art_fx.js';
import { poly, jagged, ridge, paint, fillPts, rimFill, deadTree, rock } from './art_shapes.js';
import { temple, column, arcade } from './art_build.js';

/** 3次ベジェの点 */
const bez = (a, b, c, d, t) => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};

// ---------------- 星降る氷原：オーロラと流れ星の夜空、青白く光る氷の峰、凍った湖と氷の結晶 ----------------
/** オーロラ：曲線に沿って縦の光の筋を並べる（下が緑、上ほど青から紫へ消える）。ぼかした足し算の層に描く */
function aurora(P, r, curve, { h = 260, a = 0.6, low = '#7affc4', mid = '#36d8c0', top = '#9a6aff', n = 260 } = {}) {
  for (const [f, blur, k] of [[0.25, 10, 0.9], [0.5, 1.5, 0.55]]) {
    soft(P, { f, blur, mode: 'lighter' }, (lg) => {
      const ph = rr(r, 0, TAU);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const [x, y] = bez(...curve, t);
        const hh = h * (0.55 + 0.3 * Math.sin(t * 17 + ph) + 0.15 * Math.sin(t * 43 + ph * 2)) * rr(r, 0.85, 1.1);
        const al = a * k * (0.45 + 0.55 * Math.sin(t * 29 + ph) ** 2) * Math.sin(Math.PI * t) ** 0.4;
        const gr = lg.createLinearGradient(0, y, 0, y - hh);
        gr.addColorStop(0, rgba(low, 0));
        gr.addColorStop(0.06, rgba(low, al));
        gr.addColorStop(0.35, rgba(mid, al * 0.6));
        gr.addColorStop(0.75, rgba(top, al * 0.25));
        gr.addColorStop(1, rgba(top, 0));
        lg.fillStyle = gr;
        lg.fillRect(x - 3, y - hh, 6, hh + 4);
      }
    });
  }
}

/** 氷の峰：稜線の左（月の側）を明るく、右を影に。雪の筋を入れる。outline を返す */
function icePeak(P, r, x, yb, w, h, { lit = '#d8f0ff', shade = '#2a5a8a', base = '#6a9ac4', a = 1 } = {}) {
  const g = P.g;
  const pk = [x + rr(r, -0.08, 0.08) * w, yb - h];
  const L = jagged(r, [[x - w / 2, yb + 4], [x - w * 0.3, yb - h * 0.42], [x - w * 0.12, yb - h * 0.8], pk], 8, 3, false);
  const R = jagged(r, [pk, [x + w * 0.16, yb - h * 0.7], [x + w * 0.32, yb - h * 0.36], [x + w / 2, yb + 4]], 8, 3, false);
  const outline = [...L, ...R.slice(1)];
  const mid = jagged(r, [pk, [x + w * 0.04, yb - h * 0.55], [x - w * 0.06, yb - h * 0.25], [x + w * 0.02, yb + 4]], 6, 3, false);
  g.save();
  g.globalAlpha = a;
  const sg = g.createLinearGradient(0, yb - h, 0, yb);
  sg.addColorStop(0, shade);
  sg.addColorStop(1, mix(shade, '#0a1830', 0.5));
  fillPts(g, outline, sg);
  const lg = g.createLinearGradient(0, yb - h, 0, yb);
  lg.addColorStop(0, lit);
  lg.addColorStop(0.6, base);
  lg.addColorStop(1, mix(base, '#1a3050', 0.6));
  fillPts(g, [...L, ...mid.slice(1).reverse()], lg);
  // 雪の筋（斜め）
  g.strokeStyle = rgba('#ffffff', 0.35);
  g.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const t = rr(r, 0.15, 0.7);
    const sx = pk[0] + (x + w * 0.3 - pk[0]) * t;
    const sy = pk[1] + h * t;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + rr(r, 10, 30), sy + rr(r, 30, 70));
    g.stroke();
  }
  g.restore();
  return outline;
}

/** 氷の結晶の群れ（細長い六角柱の先がとがる）。光る縁 */
function crystals(P, r, x, yb, n, s, lean = 0) {
  const g = P.g;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + lean + rr(r, -0.55, 0.55);
    const L = s * rr(r, 0.4, 1) * (i === 0 ? 1.3 : 1);
    const w = L * rr(r, 0.12, 0.18);
    const bx = x + rr(r, -s * 0.3, s * 0.3);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const nx = -sa * w;
    const ny = ca * w;
    const tip = [bx + ca * L, yb + sa * L];
    const sh = [bx + ca * L * 0.78, yb + sa * L * 0.78];
    const pts = [[bx - nx, yb - ny], [sh[0] - nx, sh[1] - ny], tip, [sh[0] + nx, sh[1] + ny], [bx + nx, yb + ny]];
    const gr = g.createLinearGradient(bx, yb, tip[0], tip[1]);
    gr.addColorStop(0, '#0c2a4a');
    gr.addColorStop(0.7, '#3a8ac0');
    gr.addColorStop(1, '#c8f4ff');
    fillPts(g, pts, gr);
    fillPts(g, [[bx, yb], [sh[0], sh[1]], tip, [sh[0] + nx, sh[1] + ny], [bx + nx, yb + ny]], 'rgba(200,240,255,.22)');
    g.strokeStyle = 'rgba(210,245,255,.6)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(sh[0] - nx, sh[1] - ny);
    g.lineTo(tip[0], tip[1]);
    g.lineTo(sh[0] + nx, sh[1] + ny);
    g.stroke();
  }
}

function paintFrost(P) {
  const { g, r } = P;
  const HZ = 650;
  skyPass(P, [[0, '#01040e'], [0.2, '#041028'], [0.42, '#0a2448'], [0.56, '#16406a'], [0.6, '#2a5e86'], [0.62, '#9cc4dc'], [0.7, '#5a86ac'], [1, '#1c3456']],
    [[960, 280, 1100, '#2ad8a0', 0.16, 0.45], [960, HZ, 1100, '#5aa8d8', 0.3, 0.25]]);
  // 天の川（斜めの淡い帯と、帯に寄った細かい星）
  soft(P, { f: 0.25, blur: 22, mode: 'lighter', alpha: 0.5 }, (lg) => {
    lg.save();
    lg.translate(1100, 300);
    lg.rotate(-0.42);
    const gr = lg.createRadialGradient(0, 0, 0, 0, 0, 900);
    gr.addColorStop(0, 'rgba(150,170,255,.55)');
    gr.addColorStop(0.5, 'rgba(120,140,220,.2)');
    gr.addColorStop(1, 'rgba(100,120,200,0)');
    lg.scale(1, 0.16);
    lg.fillStyle = gr;
    lg.fillRect(-900, -900, 1800, 1800);
    lg.restore();
  });
  stars(P, r, { n: 520, y0: 0, y1: HZ - 20, a: 1, fade: 0.55, flare: 0.02, tints: ['#ffffff', '#cfe6ff', '#e6dcff'] });
  for (let i = 0; i < 360; i++) {
    const t = rr(r, -1, 1);
    const x = 1100 + t * 1000 * Math.cos(-0.42) + rr(r, -60, 60);
    const y = 300 + t * 1000 * Math.sin(-0.42) + rr(r, -70, 70);
    g.globalAlpha = rr(r, 0.2, 0.8);
    g.fillStyle = '#e8eeff';
    g.fillRect(x, y, 1.2, 1.2);
  }
  g.globalAlpha = 1;
  P.mark('stars');
  // オーロラ（2本の幕）
  aurora(P, r, [[-100, 420], [600, 150], [1100, 520], [2020, 230]], { h: 300, a: 0.62 });
  aurora(P, r, [[200, 300], [700, 120], [1300, 300], [1900, 90]], { h: 200, a: 0.32, low: '#8affb0', top: '#ff6ac8' });
  // 流れ星
  for (const [x, y, L, a] of [[1460, 120, 260, 2.5], [1220, 220, 160, 2.45], [700, 90, 200, 2.6], [1660, 300, 120, 2.4]]) {
    const ex = x + Math.cos(a) * L;
    const ey = y + Math.sin(a) * L;
    const lg = g.createLinearGradient(x, y, ex, ey);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(1, 'rgba(230,250,255,.95)');
    g.strokeStyle = lg;
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(ex, ey);
    g.stroke();
    glow(P, ex, ey, 26, '#c8f4ff', 0.7);
  }
  P.mark('aurora');
  // 遠い氷の峰（霞む）と、真ん中の高い峰
  const far = ridge(r, { base: HZ + 4, amp: 150, rough: 0.6, lv: 7 });
  paint(P, far.path, { top: '#4a7aa4', bot: '#8ab4d4', y0: far.top, y1: HZ, rim: { color: '#d8f4ff', a: 0.6 }, light: { x: 960, y: 200, rad: 900, color: '#a0ffe0', a: 0.18 }, line: far.line, rimW: 1.2 });
  fog(P, r, { y: HZ - 10, h: 40, color: '#a8d0ea', a: 0.5 });
  const peaks = [[520, 180, 360, 0.8], [1420, 200, 400, 0.85], [760, 330, 300, 1], [1190, 300, 270, 1], [960, 420, 410, 1]];
  for (const [x, h, w, a] of peaks) icePeak(P, r, x, HZ + 6, w, h, { a });
  fog(P, r, { y: HZ + 10, h: 36, color: '#c4e4f4', a: 0.55 });
  P.mark('peaks');
  // 雪原：凍った湖（峰とオーロラを映す）となだらかな雪の起伏
  const snowG = g.createLinearGradient(0, HZ, 0, DH);
  snowG.addColorStop(0, '#b8d8ec');
  snowG.addColorStop(0.3, '#7aa4c8');
  snowG.addColorStop(1, '#1e3a5e');
  g.fillStyle = snowG;
  g.fillRect(-20, HZ + 8, DW + 40, DH - HZ);
  // 凍った湖：岸は不揃いな楕円。氷の面（奥ほど暗い）に峰が映り、斜めの光沢とひび、岸に雪の縁
  const lakeP = new Path2D();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const k = 1 + Math.sin(a * 3 + 1.3) * 0.05 + Math.sin(a * 7) * 0.03;
    const x = 960 + Math.cos(a) * 540 * k;
    const y = 742 + Math.sin(a) * 60 * k;
    if (i) lakeP.lineTo(x, y);
    else lakeP.moveTo(x, y);
  }
  lakeP.closePath();
  g.save();
  g.clip(lakeP);
  const lake = g.createLinearGradient(0, 678, 0, 808);
  lake.addColorStop(0, '#16365a');
  lake.addColorStop(0.5, '#2e5e8a');
  lake.addColorStop(1, '#6a9cc4');
  g.fillStyle = lake;
  g.fillRect(400, 676, 1120, 136);
  g.save();
  g.translate(0, (HZ + 30) * 2);
  g.scale(1, -1);
  g.globalAlpha = 0.4;
  for (const [x, h, w] of peaks.slice(2)) icePeak(P, r, x, HZ + 30, w * 0.9, h * 0.35, { lit: '#a8d8f0', shade: '#1a3a60', base: '#3a6a94' });
  g.restore();
  g.globalCompositeOperation = 'lighter';
  for (const [x0, w] of [[600, 150], [900, 90], [1170, 170]]) {
    const sg = g.createLinearGradient(x0 - 40, 0, x0 + w + 60, 0);
    sg.addColorStop(0, 'rgba(200,240,255,0)');
    sg.addColorStop(0.5, 'rgba(200,240,255,.13)');
    sg.addColorStop(1, 'rgba(200,240,255,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(x0 + 60, 680);
    g.lineTo(x0 + w + 60, 680);
    g.lineTo(x0 + w - 40, 808);
    g.lineTo(x0 - 40, 808);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(220,245,255,.42)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    let x = rr(r, 560, 1360);
    let y = rr(r, 714, 790);
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += rr(r, -60, 60);
      y += rr(r, -7, 7);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(236,248,255,.7)';
  g.lineWidth = 3;
  g.stroke(lakeP);
  soft(P, { f: 0.25, blur: 6, mode: 'lighter', alpha: 0.6 }, (lg) => {
    lg.fillStyle = 'rgba(90,255,190,.4)';
    for (let i = 0; i < 26; i++) {
      const x = rr(r, 520, 1400);
      lg.fillRect(x, 700 + rr(r, 0, 20), rr(r, 3, 10), rr(r, 20, 60));
    }
  });
  const dunes = new Path2D();
  for (const [base, amp] of [[840, 60], [950, 80]]) {
    const d = ridge(r, { base, amp, rough: 0.45, lv: 7 });
    dunes.addPath(d.path);
    paint(P, d.path, { top: '#a4c8e2', bot: '#3a5e86', y0: base - amp, y1: base + 120, rim: { color: '#f0fbff', a: 0.8 }, light: { x: 960, y: 300, rad: 1200, color: '#c0ffe8', a: 0.15 }, line: d.line, rimW: 1.6 });
  }
  P.mark('snow');
  // 手前の氷の結晶・雪
  crystals(P, r, 140, DH + 10, 7, 320, 0.15);
  crystals(P, r, 1790, DH + 10, 8, 360, -0.15);
  crystals(P, r, 420, 1000, 3, 120, 0.3);
  crystals(P, r, 1540, 990, 3, 140, -0.3);
  lightPass(P, [[160, 900, 300, '#6ad8ff', 0.2, 0.8], [1780, 880, 320, '#6ad8ff', 0.2, 0.8]]);
  snow(P, r, { n: 180, color: '#eaf6ff', near: 0.08, a: 0.8 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.4 }, (lg, Q) => sky(Q, [[0, '#3a6aa0'], [0.5, '#808080'], [1, '#2a4a8a']]));
  P.mark('fg');
  return { bloom: { a: 0.5, contrast: 2.0, blur: 30 }, vignette: { a: 0.6, inner: 0.45, cy: 0.45 } };
}

// ---------------- 蒼海の神殿：水面から射す光の筋、海の底の神殿と光る扉、海藻・魚・泡、遠くにクラーケンの腕 ----------------
/** 海藻：揺れる茎に交互の葉 */
function kelp(p, r, x, yb, h, { sway = 40, w = 10 } = {}) {
  const ph = rr(r, 0, TAU);
  const n = 18;
  const left = [];
  const right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const cx = x + Math.sin(t * 3.2 + ph) * sway * t;
    const cy = yb - h * t;
    const ww = w * (1 - t * 0.7);
    left.push([cx - ww / 2, cy]);
    right.unshift([cx + ww / 2, cy]);
    if (i > 1 && i < n && i % 2 === 0) {
      const s = i % 4 ? 1 : -1;
      const L = w * rr(r, 2.4, 4) * (1 - t * 0.5);
      poly(p, [[cx, cy], [cx + s * L * 0.6, cy - L * 0.9], [cx + s * L, cy - L * 0.5], [cx + s * w * 0.3, cy + 6]]);
    }
  }
  poly(p, [...left, ...right]);
}

/** 先へ細くなる腕（クラーケン）。pts はベジェの4点 */
function tentacle(p, c, w0, n = 40) {
  const L = [];
  const R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = bez(...c, t);
    const [x2, y2] = bez(...c, Math.min(1, t + 0.01));
    const dx = x2 - x || 0.001;
    const dy = y2 - y;
    const len = Math.hypot(dx, dy);
    const w = w0 * (1 - t) ** 0.9 + 1;
    L.push([x - (dy / len) * w, y + (dx / len) * w]);
    R.unshift([x + (dy / len) * w, y - (dx / len) * w]);
  }
  poly(p, [...L, ...R]);
}

function paintSea(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#7ae4ea'], [0.06, '#2ab4c8'], [0.2, '#11809a'], [0.42, '#0a5a74'], [0.62, '#06384e'], [1, '#021824']],
    [[960, -60, 1100, '#c8ffff', 0.45, 0.5], [960, 520, 700, '#40d0e0', 0.25, 0.7]]);
  // 水面のゆらぎ（明るい網目）
  soft(P, { f: 0.5, blur: 2, mode: 'lighter', alpha: 0.7 }, (lg) => {
    lg.strokeStyle = 'rgba(220,255,255,.5)';
    lg.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      const y0 = 10 + k * 14;
      lg.beginPath();
      for (let x = -20; x <= DW + 20; x += 20) {
        const y = y0 + Math.sin(x * 0.012 + k * 1.7) * 8 + Math.sin(x * 0.031 + k) * 4;
        if (x === -20) lg.moveTo(x, y);
        else lg.lineTo(x, y);
      }
      lg.globalAlpha = 1 - k / 8;
      lg.stroke();
    }
  });
  rays(P, r, { x: 980, y: -260, n: 18, len: 1300, ang: Math.PI / 2 + 0.05, spread: 0.95, w0: 80, w1: [20, 70], color: '#d0ffff', a: 0.16, blur: 10 });
  P.mark('water');
  // 遠くの遺跡（霞む柱とアーチ）と、クラーケンの腕
  const farR = new Path2D();
  for (const [x, h] of [[160, 300], [250, 220], [1700, 330], [1800, 250], [1600, 180]]) column(farR, r, x, 700, 34, h, { broken: r() < 0.5 ? 1 : 0 });
  farR.addPath(arcade(r, 280, 520, 700, 200, 3, { broken: 0.8 }));
  g.fillStyle = '#0e5468';
  g.fill(farR, 'evenodd');
  const kr = new Path2D();
  tentacle(kr, [[1420, 760], [1360, 520], [1600, 420], [1540, 260]], 34);
  tentacle(kr, [[1560, 760], [1640, 560], [1480, 470], [1520, 360]], 26);
  tentacle(kr, [[340, 760], [420, 600], [260, 520], [330, 400]], 24);
  g.fillStyle = '#0c4a5e';
  g.fill(kr);
  fog(P, r, { y: 640, h: 140, color: '#0e6a80', a: 0.55 });
  P.mark('far');
  // 神殿：段の上の柱廊と三角の屋根、扉の奥が光る
  const TX = 960;
  const TB = 690;
  lightPass(P, [[TX, 520, 520, '#4af0ff', 0.3, 0.8]]);
  const tp = new Path2D();
  temple(tp, r, TX, TB, 640, 420, { cols: 8, broken: 0.22 });
  rimFill(g, tp, '#083444', 'rgba(150,250,255,.7)', { dy: -2.4 });
  const door = g.createLinearGradient(0, TB - 300, 0, TB - 70);
  door.addColorStop(0, '#bfffff');
  door.addColorStop(1, '#2ad0e8');
  fillPts(g, [[TX - 44, TB - 70], [TX - 44, TB - 250], [TX, TB - 290], [TX + 44, TB - 250], [TX + 44, TB - 70]], door);
  lightPass(P, [[TX, TB - 170, 260, '#7affff', 0.5, 1.2], [TX, TB - 170, 80, '#ffffff', 0.5, 1.4]]);
  rays(P, r, { x: TX, y: TB - 170, n: 10, len: 600, ang: Math.PI / 2, spread: 1.6, w0: 30, w1: [20, 50], color: '#9affff', a: 0.1, blur: 8 });
  P.mark('temple');
  // 海の底：砂の起伏、珊瑚、岩
  const bed = ridge(r, { base: 790, amp: 70, rough: 0.5, f: (t, v) => v * 0.5 + 0.5 * Math.abs(t - 0.5) * 1.6 });
  paint(P, bed.path, { top: '#1a6a78', bot: '#082e3c', y0: bed.top, y1: 900, rim: { color: '#7af0f0', a: 0.5 }, line: bed.line, light: { x: 960, y: 200, rad: 900, color: '#a0ffff', a: 0.15 } });
  const coral = new Path2D();
  for (const [x, y, h] of [[560, 800, 110], [620, 812, 80], [1330, 806, 120], [1400, 816, 70], [820, 790, 60], [1120, 794, 70]]) deadTree(coral, r, x, y, h, { spread: 0.7, depth: 4, w: 0.07 });
  g.fillStyle = '#6a3a56';
  g.fill(coral);
  P.mark('bed');
  // 手前の海藻・岩
  const kp = new Path2D();
  for (const [x, h, s] of [[40, 820, 60], [130, 640, 40], [230, 900, 50], [320, 520, 30], [1620, 560, 34], [1720, 860, 56], [1820, 700, 44], [1900, 900, 60]]) kelp(kp, r, x, DH + 10, h, { sway: s, w: 14 });
  const rk = new Path2D();
  rock(rk, r, 140, DH, 520, 200, { n: 10 });
  rock(rk, r, 1800, DH, 560, 220, { n: 10 });
  g.fillStyle = '#04222a';
  g.fill(kp);
  paint(P, rk, { top: '#06303a', bot: '#021218', y0: 860, y1: DH, rim: { color: '#5ad8e0', a: 0.4 }, light: { x: 960, y: 0, rad: 1400, color: '#80f0ff', a: 0.12 } });
  // 魚の群れ
  const fish = new Path2D();
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const x = 420 + Math.cos(t * TAU * 1.3) * 180 + rr(r, -40, 40) + t * 260;
    const y = 300 + Math.sin(t * TAU * 1.3) * 60 + rr(r, -20, 20);
    const s = rr(r, 6, 11);
    fish.moveTo(x + s, y);
    fish.ellipse(x, y, s, s * 0.38, 0, 0, TAU);
    poly(fish, [[x - s * 0.8, y], [x - s * 1.5, y - s * 0.45], [x - s * 1.4, y + s * 0.45]]);
  }
  g.fillStyle = '#0a4a5e';
  g.fill(fish);
  bubbles(P, r, { n: 70, x0: 300, x1: 1620, y0: 120, y1: 1000, size: [2, 9], a: 0.7 });
  embers(P, r, { n: 80, color: '#bff8ff', core: '#ffffff', size: [0.6, 1.6], streak: 0, a: 0.5 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.4 }, (lg, Q) => sky(Q, [[0, '#6af0ff'], [0.5, '#808080'], [1, '#1a3a6a']]));
  mottle(P, r, { n: 24, a: 0.2, light: '#bff8ff', dark: '#001820' });
  P.mark('fg');
  return { bloom: { a: 0.5, contrast: 2.0, blur: 30 }, vignette: { a: 0.62, inner: 0.45, cy: 0.45 } };
}

export const COLD = { frost: paintFrost, sea: paintSea };
