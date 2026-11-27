// ステージの絵（遠い所）：星海の果て（space）・天空の城（sky）
// 見どころは真ん中（x 600〜1320・y 250〜600）に置く（カードは横長で下が文字に隠れ、職業選択の右の欄は縦長に切り取られるため）
import { DW, DH, TAU, rr, rgba, mix, sky, glow, disk, soft, stars, rays, skyPass, lightPass } from './art_kit.js';
import { fog, cumulus } from './art_air.js';
import { embers, mottle } from './art_fx.js';
import { poly, jagged, paint, fillPts, rimFill, leafMass, rock } from './art_shapes.js';
import { castle, island } from './art_build.js';

// ---------------- 星海の果て：星雲の帯と星の海、輪を持つ大きな惑星と小さな月、手前に漂う小惑星 ----------------
const PL = { x: 1090, y: 500, r: 196, tilt: -0.32 }; // 惑星

/** 星雲：大きくぼけた色の雲 → 細かい塊 → 暗い塵の筋 → 明るい星の生まれる所 */
function nebula(P, r) {
  const band = (t, k = 1) => [300 + t * 1400 + rr(r, -160, 160) * k, 860 - t * 700 + rr(r, -140, 140) * k];
  const cols = ['#c23a9a', '#7a3ae0', '#2ab0d0', '#e0507a', '#4a5ae8'];
  soft(P, { f: 0.125, blur: 44, mode: 'lighter' }, (lg) => {
    for (let i = 0; i < 18; i++) {
      const [x, y] = band(r());
      lg.fillStyle = rgba(cols[i % cols.length], 0.32);
      lg.beginPath();
      lg.ellipse(x, y, rr(r, 200, 420), rr(r, 120, 260), rr(r, -0.6, 0.2), 0, TAU);
      lg.fill();
    }
  });
  soft(P, { f: 0.25, blur: 10, mode: 'lighter' }, (lg) => {
    for (let i = 0; i < 70; i++) {
      const [x, y] = band(r(), 0.8);
      lg.fillStyle = rgba(cols[(r() * cols.length) | 0], rr(r, 0.06, 0.2));
      lg.beginPath();
      lg.ellipse(x, y, rr(r, 40, 160), rr(r, 24, 90), rr(r, -0.6, 0.6), 0, TAU);
      lg.fill();
    }
  });
  soft(P, { f: 0.25, blur: 8, alpha: 0.75 }, (lg) => {
    lg.strokeStyle = 'rgba(4,2,10,.55)';
    lg.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const [x, y] = band(r(), 0.7);
      lg.lineWidth = rr(r, 10, 40);
      lg.beginPath();
      lg.moveTo(x - 160, y + rr(r, -30, 30));
      lg.quadraticCurveTo(x, y + rr(r, -60, 60), x + 180, y + rr(r, -40, 40));
      lg.stroke();
    }
  });
  for (let i = 0; i < 7; i++) {
    const [x, y] = band(r(), 0.6);
    glow(P, x, y, rr(r, 60, 140), r() < 0.5 ? '#ffb0e0' : '#b0e8ff', 0.35);
  }
}

/** 輪の半分（back＝奥の上半分／手前の下半分）。輪は何本かの帯で、間に隙間 */
function ringHalf(g, back) {
  g.save();
  g.translate(PL.x, PL.y);
  g.rotate(PL.tilt);
  g.scale(1, 0.24);
  const a0 = back ? Math.PI : 0;
  for (const [rad, w, col, a] of [[300, 26, '#e8d2a8', 0.75], [336, 30, '#c8a880', 0.6], [372, 14, '#f0e0c0', 0.5], [398, 22, '#a88a6a', 0.45], [436, 8, '#d8c8b0', 0.35]]) {
    g.strokeStyle = rgba(col, a * (back ? 0.7 : 1));
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, rad, a0, a0 + Math.PI);
    g.stroke();
  }
  g.restore();
}

function paintSpace(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#020108'], [0.5, '#070420'], [1, '#030110']], [[1000, 520, 900, '#3a1a6a', 0.35]]);
  nebula(P, r);
  stars(P, r, { n: 700, y0: 0, y1: DH, a: 1, fade: 0.15, pow: 1, flare: 0.03, tints: ['#ffffff', '#cfe0ff', '#ffd8f0', '#d0fff8'] });
  P.mark('nebula');
  // 遠い渦巻銀河
  soft(P, { f: 0.5, blur: 2, mode: 'lighter' }, (lg) => {
    lg.save();
    lg.translate(330, 210);
    lg.rotate(-0.5);
    lg.scale(1, 0.45);
    for (let i = 0; i < 260; i++) {
      const arm = i % 2;
      const t = r() * 3.2;
      const rad = 8 + t * 34;
      const a = t * 1.9 + arm * Math.PI + rr(r, -0.25, 0.25);
      lg.fillStyle = rgba(i % 3 ? '#d8d0ff' : '#ffd0f0', 0.5 * (1 - t / 3.6));
      lg.beginPath();
      lg.arc(Math.cos(a) * rad, Math.sin(a) * rad, rr(r, 1, 2.6), 0, TAU);
      lg.fill();
    }
    lg.restore();
  });
  glow(P, 330, 210, 60, '#fff0ff', 0.5);
  // 小さな月
  disk(P, 650, 320, 44, '#d8e4ff', '#5a6a9a');
  soft(P, { f: 0.5, blur: 3 }, (lg) => {
    const sg = lg.createRadialGradient(630, 300, 20, 650, 320, 60);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(1, 'rgba(4,2,16,.85)');
    lg.fillStyle = sg;
    lg.beginPath();
    lg.arc(650, 320, 45, 0, TAU);
    lg.fill();
  });
  // 輪を持つ惑星：奥の輪 → 惑星（帯の模様・夜の側の影・大気の縁）→ 手前の輪
  glow(P, PL.x, PL.y, PL.r * 2.6, '#ff9a5a', 0.25);
  ringHalf(g, true);
  g.save();
  g.beginPath();
  g.arc(PL.x, PL.y, PL.r, 0, TAU);
  g.clip();
  const body = g.createRadialGradient(PL.x - PL.r * 0.45, PL.y - PL.r * 0.45, PL.r * 0.1, PL.x, PL.y, PL.r * 1.05);
  body.addColorStop(0, '#ffe2b0');
  body.addColorStop(0.45, '#e09a5a');
  body.addColorStop(1, '#6a3020');
  g.fillStyle = body;
  g.fillRect(PL.x - PL.r, PL.y - PL.r, PL.r * 2, PL.r * 2);
  g.translate(PL.x, PL.y);
  g.rotate(PL.tilt);
  for (let i = 0; i < 16; i++) {
    const y = rr(r, -PL.r, PL.r);
    g.fillStyle = rgba(r() < 0.5 ? '#7a3a1a' : '#fff0d0', rr(r, 0.08, 0.22));
    g.fillRect(-PL.r, y, PL.r * 2, rr(r, 6, 26));
  }
  g.rotate(-PL.tilt);
  const night = g.createLinearGradient(-PL.r * 0.6, -PL.r * 0.6, PL.r * 0.9, PL.r * 0.9);
  night.addColorStop(0, 'rgba(10,4,20,0)');
  night.addColorStop(0.55, 'rgba(10,4,20,.25)');
  night.addColorStop(1, 'rgba(6,2,14,.95)');
  g.fillStyle = night;
  g.fillRect(-PL.r, -PL.r, PL.r * 2, PL.r * 2);
  g.restore();
  g.strokeStyle = 'rgba(255,210,160,.6)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(PL.x, PL.y, PL.r, Math.PI * 0.75, Math.PI * 1.75);
  g.stroke();
  ringHalf(g, false);
  P.mark('planet');
  // 手前の小惑星（星雲の色の縁の光）
  const ast = new Path2D();
  for (const [x, y, s] of [[160, 980, 220], [380, 1060, 120], [1780, 950, 260], [1560, 1050, 110], [520, 760, 40], [1420, 720, 30], [300, 600, 26]]) {
    const pts = [];
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU;
      pts.push([x + Math.cos(a) * s * rr(r, 0.75, 1.05), y + Math.sin(a) * s * 0.7 * rr(r, 0.75, 1.05)]);
    }
    poly(ast, pts);
  }
  rimFill(g, ast, '#0a0614', 'rgba(255,140,220,.55)', { dx: 2.5, dy: -2.5 });
  embers(P, r, { n: 40, color: '#c8b0ff', core: '#ffffff', size: [0.6, 1.4], streak: 0, a: 0.6 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.35 }, (lg, Q) => sky(Q, [[0, '#4a3aaa'], [0.5, '#808080'], [1, '#8a3a7a']]));
  P.mark('fg');
  return { bloom: { a: 0.55, contrast: 2.0, blur: 30 }, vignette: { a: 0.6, inner: 0.45 } };
}

// ---------------- 天空の城：雲海に浮かぶ島と白い城、島から落ちる滝、まわりに浮かぶ岩 ----------------
const SUNS = { x: 380, y: 150 };

/** 浮き島：上は草、下は岩のつらら（日の当たる左を明るく）。上に置く物は描く側 */
function skyIsland(P, r, x, y, w, h, { haze = 0 } = {}) {
  const g = P.g;
  const p = new Path2D();
  island(p, r, x, y, w, h);
  const rg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  rg.addColorStop(0, mix('#b8b0a8', '#d8e8f6', haze));
  rg.addColorStop(0.5, mix('#7a7a8a', '#c0d4ea', haze));
  rg.addColorStop(1, mix('#4a4e66', '#a8c0dc', haze));
  g.fillStyle = rg;
  g.fill(p);
  const grass = new Path2D();
  grass.rect(x - w / 2, y - 12, w, 18);
  g.save();
  g.clip(p);
  g.fillStyle = mix('#6aa84a', '#c8e0d8', haze);
  g.fill(grass);
  g.strokeStyle = rgba('#3a3a4a', 0.25 * (1 - haze));
  g.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const sx = x + rr(r, -0.45, 0.45) * w;
    g.beginPath();
    g.moveTo(sx, y + 8);
    g.lineTo(sx + rr(r, -10, 10), y + h * rr(r, 0.3, 0.8));
    g.stroke();
  }
  g.restore();
  const tufts = new Path2D();
  for (let i = 0; i < w / 40; i++) leafMass(tufts, r, x + rr(r, -0.45, 0.45) * w, y - 4, rr(r, 8, 18), rr(r, 6, 10), 6, [4, 8]);
  g.fillStyle = mix('#4a8a3a', '#c8e0d8', haze);
  g.fill(tufts);
}

function paintSky(P) {
  const { g, r } = P;
  skyPass(P, [[0, '#164e92'], [0.22, '#2e78c0'], [0.45, '#78b4e4'], [0.58, '#c4e2f6'], [0.66, '#f0f8ff'], [1, '#e2eef8']],
    [[SUNS.x, SUNS.y, 1000, '#fff8e0', 0.45], [SUNS.x, SUNS.y, 260, '#ffffff', 0.6]]);
  disk(P, SUNS.x, SUNS.y, 50, '#ffffff', '#fffaf0', { halo: 0.3 });
  rays(P, r, { x: SUNS.x, y: SUNS.y, n: 16, len: 1400, ang: Math.PI * 0.18, spread: 1.4, w0: 14, w1: [20, 80], color: '#fffbe8', a: 0.13, blur: 8 });
  P.mark('sky');
  // 遠い浮き島（霞む）
  skyIsland(P, r, 300, 470, 180, 90, { haze: 0.7 });
  skyIsland(P, r, 1640, 420, 220, 110, { haze: 0.65 });
  skyIsland(P, r, 1460, 560, 90, 50, { haze: 0.75 });
  // 雲海（奥・中）
  soft(P, { f: 0.5, blur: 2.5 }, (lg) => {
    const c = { shade: '#b4c8e0', lit: '#ffffff', hi: '#fffdf6', lx: -0.5, ly: -0.86 };
    for (let i = 0; i < 12; i++) cumulus(lg, r, { ...c, x: -60 + i * 180 + rr(r, -30, 30), y: 700 + rr(r, -10, 14), w: rr(r, 240, 360), h: rr(r, 70, 120), n: 12, base: 0.35 });
  });
  fog(P, r, { y: 690, h: 40, color: '#f4faff', a: 0.6 });
  P.mark('clouds');
  // 主役の浮き島と白い城・滝
  const IX = 960;
  const IY = 470;
  lightPass(P, [[IX, IY - 120, 520, '#ffffff', 0.25, 0.8]]);
  // 滝（島の縁から雲海へ）
  soft(P, { f: 0.5, blur: 2 }, (lg) => {
    for (const [x, w] of [[IX - 190, 16], [IX + 120, 22], [IX + 214, 10]]) {
      const wg = lg.createLinearGradient(0, IY, 0, 760);
      wg.addColorStop(0, 'rgba(240,250,255,.95)');
      wg.addColorStop(0.7, 'rgba(220,240,255,.6)');
      wg.addColorStop(1, 'rgba(220,240,255,0)');
      lg.fillStyle = wg;
      lg.fillRect(x - w / 2, IY + 2, w, 760 - IY);
      lg.fillStyle = 'rgba(255,255,255,.5)';
      lg.fillRect(x - w * 0.15, IY + 2, w * 0.3, 760 - IY);
    }
  });
  skyIsland(P, r, IX, IY, 560, 300);
  const cs = new Path2D();
  const wins = castle(cs, r, IX, IY - 6, 0.62, { kind: 'white', n: 7, W: 440 });
  const cg = g.createLinearGradient(IX - 260, 0, IX + 260, 0);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.55, '#eef2fa');
  cg.addColorStop(1, '#a8b8d4');
  rimFill(g, cs, cg, 'rgba(120,150,200,.6)', { dx: 3, dy: 1 });
  g.fillStyle = 'rgba(60,110,190,.85)';
  for (const [x, y, w, h] of wins) g.fillRect(x - w / 2, y - h / 2, w, h);
  P.mark('castle');
  // まわりに浮かぶ小さな岩
  for (const [x, y, w] of [[640, 400, 70], [1300, 330, 90], [1270, 560, 50], [700, 600, 46], [560, 250, 40]]) skyIsland(P, r, x, y, w, w * 0.6, { haze: 0.25 });
  // 鳥
  g.strokeStyle = 'rgba(60,80,110,.7)';
  g.lineWidth = 2;
  g.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    const x = rr(r, 1150, 1500);
    const y = rr(r, 180, 300);
    const s = rr(r, 5, 10);
    g.beginPath();
    g.moveTo(x - s, y - s * 0.3);
    g.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y);
    g.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.3);
    g.stroke();
  }
  // 手前の雲海（大きくもくもく）
  soft(P, { f: 0.5, blur: 3 }, (lg) => {
    const c = { shade: '#a8bcd8', lit: '#ffffff', hi: '#ffffff', lx: -0.5, ly: -0.86 };
    for (let i = 0; i < 8; i++) cumulus(lg, r, { ...c, x: -120 + i * 300 + rr(r, -40, 40), y: 880 + rr(r, -20, 30), w: rr(r, 420, 560), h: rr(r, 160, 230), n: 16, base: 0.4 });
    for (let i = 0; i < 6; i++) cumulus(lg, r, { ...c, x: -100 + i * 420 + rr(r, -40, 40), y: DH + 80, w: rr(r, 560, 760), h: rr(r, 240, 320), n: 18, base: 0.3 });
  });
  fog(P, r, { y: 820, h: 60, color: '#ffffff', a: 0.3 });
  soft(P, { f: 0.125, mode: 'soft-light', alpha: 0.3 }, (lg, Q) => sky(Q, [[0, '#2a5aa8'], [0.5, '#808080'], [1, '#c0d8f0']]));
  P.mark('fg');
  return { bloom: { a: 0.3, contrast: 1.6, blur: 30 }, vignette: { a: 0.4, inner: 0.5, color: '#0a1830' }, grain: 0.03 };
}

export const FAR = { space: paintSpace, sky: paintSky };
