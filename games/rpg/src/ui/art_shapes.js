// 背景の絵のシルエット（形の道具・稜線・塗り・木・岩・尖塔・竜）。建物（塔・城・柱・神殿・火山・浮き島・機械）は art_build.js
// どれも設計の座標（1920x1080）で Path2D に形を足す。色は描く側（art_*.js）が決める
// poly は向きをそろえて足すので、同じ Path2D に重ねた形を一度に塗っても穴が空かない（nonzero）
import { DW, DH, TAU, rr, rgba } from './art_kit.js';

/** 多角形を Path2D に足す（時計回りにそろえる） */
export function poly(p, pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  const q = s < 0 ? pts.slice().reverse() : pts;
  p.moveTo(q[0][0], q[0][1]);
  for (let i = 1; i < q.length; i++) p.lineTo(q[i][0], q[i][1]);
  p.closePath();
}
export const rect = (p, x, y, w, h) => poly(p, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

/** 折れ線の各辺を seg 個に分けて、辺に直角の向きに amt だけずらす（岩肌・崖のぎざぎざ） */
export function jagged(r, pts, amt, seg = 4, closed = true) {
  const out = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < seg; k++) {
      const t = k / seg;
      const j = k ? rr(r, -amt, amt) : 0;
      out.push([a[0] + dx * t - (dy / L) * j, a[1] + dy * t + (dx / L) * j]);
    }
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

/**
 * 稜線（中点変位でぎざぎざ）。f(t, v)：形の調整（t＝左右の位置 0〜1、v＝高さ 0〜1 → 新しい高さ）
 * 戻り値 { path（下まで閉じた形）, line（稜線だけ）, pts, top（いちばん高い y） }
 */
export function ridge(r, { x0 = -40, x1 = DW + 40, base, amp, rough = 0.55, lv = 8, f = null, bottom = DH + 60 }) {
  const n = (1 << lv) + 1;
  const h = new Float32Array(n);
  h[0] = r();
  h[n - 1] = r();
  for (let step = n - 1, sc = 1; step > 1; step >>= 1, sc *= rough) {
    for (let i = 0; i < n - 1; i += step) h[i + (step >> 1)] = (h[i] + h[i + step]) / 2 + (r() - 0.5) * sc;
  }
  let mn = Infinity;
  let mx = -Infinity;
  for (const v of h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  const pts = [];
  let top = Infinity;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let v = (h[i] - mn) / (mx - mn || 1);
    if (f) v = f(t, v);
    const y = base - v * amp;
    top = Math.min(top, y);
    pts.push([x0 + (x1 - x0) * t, y]);
  }
  const path = new Path2D();
  path.moveTo(x0, bottom);
  for (const [x, y] of pts) path.lineTo(x, y);
  path.lineTo(x1, bottom);
  path.closePath();
  const line = new Path2D();
  pts.forEach(([x, y], i) => (i ? line.lineTo(x, y) : line.moveTo(x, y)));
  return { path, line, pts, top };
}

/** 形を塗る：上→下のグラデーション（下ほど霧の色）＋光源に近い所を明るく＋縁の光 */
export function paint(P, path, { top, bot, y0 = 0, y1 = DH, light = null, rim = null, line = null, rimW = 2, rule = 'nonzero' }) {
  const g = P.g;
  if (bot && bot !== top) {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bot);
    g.fillStyle = gr;
  } else g.fillStyle = top;
  g.fill(path, rule);
  if (light) {
    const lg = g.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.rad);
    lg.addColorStop(0, rgba(light.color, light.a));
    lg.addColorStop(0.5, rgba(light.color, light.a * 0.3));
    lg.addColorStop(1, rgba(light.color, 0));
    g.fillStyle = lg;
    g.fill(path, rule);
  }
  if (rim && light) {
    const lg = g.createRadialGradient(light.x, light.y, 0, light.x, light.y, rim.rad || light.rad);
    lg.addColorStop(0, rgba(rim.color, rim.a));
    lg.addColorStop(1, rgba(rim.color, 0));
    g.strokeStyle = lg;
    g.lineWidth = rimW;
    g.lineJoin = 'round';
    g.stroke(line || path);
  }
}

/** 多角形を塗る（1回きりの形） */
export function fillPts(g, pts, color) {
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
}

/** 縁だけ光るシルエット：光の色で (dx,dy) ずらして塗ってから本体を重ねる（重ねた形の内側に線が出ない） */
export function rimFill(g, path, color, rim, { dx = 0, dy = -2, rule = 'nonzero' } = {}) {
  g.save();
  g.translate(dx, dy);
  g.fillStyle = rim;
  g.fill(path, rule);
  g.restore();
  g.fillStyle = color;
  g.fill(path, rule);
}

// ---------------- 木 ----------------
/** 針葉樹（段々の枝が垂れる形） */
export function pine(p, r, x, y, h, { w = 0.3, lean = 0 } = {}) {
  const W = h * w * rr(r, 0.85, 1.15);
  const k = 7 + ((r() * 4) | 0);
  const tw = Math.max(0.8, W * 0.07);
  const left = [[x - tw, y], [x - tw, y - h * 0.1]];
  const right = [];
  for (let i = 0; i < k; i++) {
    const t = i / k;
    const yy = y - h * 0.1 - h * 0.86 * t;
    const ww = W * Math.pow(1 - t, 0.9) * rr(r, 0.78, 1.2) + W * 0.04;
    const th = (h * 0.86) / k;
    const sh = lean * h * t;
    left.push([x - ww + sh, yy + th * 0.2], [x - ww * 0.3 + sh, yy - th * 0.6]);
    right.unshift([x + ww * 0.3 + sh, yy - th * 0.6], [x + ww + sh, yy + th * 0.2]);
  }
  poly(p, [...left, [x + lean * h, y - h], ...right, [x + tw, y - h * 0.1], [x + tw, y]]);
}

/** 広葉樹（丸い葉の塊を重ねる） */
export function broadleaf(p, r, x, y, h, { w = 0.8 } = {}) {
  const tw = h * 0.045;
  poly(p, [[x - tw * 1.4, y], [x - tw * 0.6, y - h * 0.55], [x + tw * 0.6, y - h * 0.55], [x + tw * 1.4, y]]);
  const cy = y - h * 0.66;
  for (let i = 0; i < 11; i++) {
    const a = rr(r, 0, TAU);
    const d = Math.sqrt(r());
    const cx = x + Math.cos(a) * d * h * w * 0.36;
    const yy = cy + Math.sin(a) * d * h * 0.2 - (1 - d) * h * 0.06;
    const rad = h * rr(r, 0.12, 0.22);
    p.moveTo(cx + rad, yy);
    p.arc(cx, yy, rad, 0, TAU);
  }
}

/** 枯れ木（枝分かれをくり返す） */
export function deadTree(p, r, x, y, h, { lean = 0, spread = 0.62, depth = 5, w = 0.05 } = {}) {
  branch(p, r, x, y, h * 0.4, -Math.PI / 2 + lean, h * w, depth, spread);
}
function branch(p, r, x, y, len, ang, wid, d, spread) {
  const x2 = x + Math.cos(ang) * len;
  const y2 = y + Math.sin(ang) * len;
  const w2 = wid * 0.64;
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  poly(p, [[x + nx * wid, y + ny * wid], [x2 + nx * w2, y2 + ny * w2], [x2 - nx * w2, y2 - ny * w2], [x - nx * wid, y - ny * wid]]);
  if (d <= 0 || len < 2) return;
  const k = r() < 0.3 ? 3 : 2;
  for (let i = 0; i < k; i++) {
    const a2 = ang + (i - (k - 1) / 2) * spread * rr(r, 0.6, 1.3) + rr(r, -0.25, 0.25);
    branch(p, r, x2, y2, len * rr(r, 0.58, 0.8), a2, w2, d - 1, spread * 0.95);
  }
}

/** 木を横に並べる（kind：pine / broad / dead）。h：[最小,最大] */
export function treeRow(p, r, { x0 = -60, x1 = DW + 60, y, h, gap = [20, 60], kind = 'pine', dy = 0, w } = {}) {
  for (let x = x0; x < x1; x += rr(r, gap[0], gap[1])) {
    const th = rr(r, h[0], h[1]);
    const yy = y + rr(r, -dy, dy);
    if (kind === 'broad') broadleaf(p, r, x, yy, th, { w: w ?? 0.8 });
    else if (kind === 'dead') deadTree(p, r, x, yy, th, { lean: rr(r, -0.2, 0.2) });
    else pine(p, r, x, yy, th, { w: w ?? 0.3, lean: rr(r, -0.03, 0.03) });
  }
}

/** 葉の茂み：小さな楕円を楕円の範囲に散らす（縁がぎざぎざの塊になる）。size：葉の塊の半径 */
export function leafMass(p, r, x, y, rx, ry, n = 40, size = [8, 22]) {
  for (let i = 0; i < n; i++) {
    const a = rr(r, 0, TAU);
    const d = Math.sqrt(r());
    const cx = x + Math.cos(a) * d * rx;
    const cy = y + Math.sin(a) * d * ry;
    const s = rr(r, size[0], size[1]) * (1.2 - d * 0.5);
    p.moveTo(cx + s, cy);
    p.ellipse(cx, cy, s, s * rr(r, 0.6, 0.9), rr(r, 0, Math.PI), 0, TAU);
  }
}

/** 岩（上が尖りぎみの塊） */
export function rock(p, r, x, yb, w, h, { n = 9, jag = 0.22, lean = 0 } = {}) {
  const pts = [[x - w / 2, yb + 4]];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const a = Math.PI * (1 - t);
    const k = 1 - jag + rr(r, 0, jag * 2);
    pts.push([x + Math.cos(a) * (w / 2) * k + lean * h * Math.sin(a), yb - Math.sin(a) * h * k]);
  }
  pts.push([x + w / 2, yb + 4]);
  poly(p, pts);
}

/** 尖塔・とげの塔（横に小さなとげ） */
export function spire(p, r, x, yb, w, h, { spikes = 4, bend = 0 } = {}) {
  poly(p, [[x - w / 2, yb + 2], [x - w * 0.3, yb - h * 0.4], [x - w * 0.12 + bend * 0.5, yb - h * 0.78], [x + bend, yb - h], [x + w * 0.12 + bend * 0.5, yb - h * 0.78], [x + w * 0.3, yb - h * 0.4], [x + w / 2, yb + 2]]);
  for (let i = 0; i < spikes; i++) {
    const t = rr(r, 0.15, 0.7);
    const side = i % 2 ? 1 : -1;
    const sx = x + side * w * (0.5 - t * 0.45) + bend * t * 0.5;
    const sy = yb - h * t;
    const L = w * rr(r, 0.5, 1.1);
    poly(p, [[sx, sy + w * 0.08], [sx + side * L, sy - L * 1.1], [sx, sy - w * 0.12]]);
  }
}

/**
 * 竜の影（横向きに飛ぶ）。s＝翼を広げた幅、flip で左向き、wa＝翼の角度（0 で振り上げ、0.9 ほどで振り下ろし）
 * 体（首・頭・角・尾の棘）と、指の骨の間の膜が波打つ翼。奥の翼は少し薄く
 */
export function dragon(g, x, y, s, color, { flip = false, rot = 0, wa = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(flip ? -s : s, s);
  g.fillStyle = color;
  const wing = (k, ang, dx, dy) => {
    const w = new Path2D();
    w.moveTo(0.07, -0.05);
    w.quadraticCurveTo(0.09, -0.26 * k, -0.01, -0.4 * k);
    w.lineTo(-0.37 * k, -0.56 * k);
    w.quadraticCurveTo(-0.38 * k, -0.42 * k, -0.53 * k, -0.4 * k);
    w.quadraticCurveTo(-0.41 * k, -0.28 * k, -0.52 * k, -0.2 * k);
    w.quadraticCurveTo(-0.34 * k, -0.15 * k, -0.4 * k, -0.05 * k);
    w.quadraticCurveTo(-0.2, -0.06, -0.09, -0.02);
    w.closePath();
    g.save();
    g.translate(dx + 0.02, dy - 0.04);
    g.rotate(ang);
    g.translate(-0.02, 0.04);
    g.fill(w);
    g.restore();
  };
  g.globalAlpha = 0.82;
  wing(0.8, wa * 0.8, 0.06, -0.015);
  g.globalAlpha = 1;
  const p = new Path2D();
  p.moveTo(-0.62, 0.13);
  p.quadraticCurveTo(-0.45, 0.04, -0.3, 0.02);
  p.quadraticCurveTo(-0.2, -0.02, -0.12, -0.03);
  p.quadraticCurveTo(-0.03, -0.065, 0.06, -0.05);
  p.quadraticCurveTo(0.15, -0.065, 0.22, -0.12);
  p.quadraticCurveTo(0.28, -0.165, 0.34, -0.15);
  p.quadraticCurveTo(0.41, -0.15, 0.48, -0.112);
  p.lineTo(0.485, -0.098);
  p.lineTo(0.4, -0.086);
  p.quadraticCurveTo(0.32, -0.08, 0.26, -0.075);
  p.quadraticCurveTo(0.15, -0.03, 0.1, 0.03);
  p.quadraticCurveTo(0, 0.08, -0.12, 0.06);
  p.quadraticCurveTo(-0.22, 0.06, -0.32, 0.07);
  p.quadraticCurveTo(-0.48, 0.09, -0.62, 0.155);
  p.closePath();
  // 尾の先の棘・角・脚
  poly(p, [[-0.6, 0.13], [-0.71, 0.1], [-0.665, 0.145], [-0.71, 0.2], [-0.6, 0.16]]);
  poly(p, [[0.35, -0.148], [0.27, -0.205], [0.33, -0.138]]);
  poly(p, [[0.38, -0.142], [0.31, -0.215], [0.365, -0.135]]);
  poly(p, [[-0.1, 0.05], [-0.05, 0.06], [-0.1, 0.125], [-0.155, 0.135], [-0.14, 0.112], [-0.115, 0.104]]);
  poly(p, [[0.055, 0.03], [0.09, 0.028], [0.1, 0.08], [0.07, 0.092], [0.072, 0.062]]);
  for (let i = 0; i < 5; i++) poly(p, [[-0.2 - i * 0.07, 0.02 + i * 0.016], [-0.23 - i * 0.07, -0.01 + i * 0.016], [-0.25 - i * 0.07, 0.026 + i * 0.016]]);
  g.fill(p);
  wing(1, wa, 0, 0);
  g.restore();
}
