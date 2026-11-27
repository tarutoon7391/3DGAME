// 背景の絵のシルエット（山並み・木・城・塔・遺跡・柱・岩・尖塔・竜・神殿・火山・浮き島・機械）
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

// ---------------- 建物 ----------------
/** 塔：本体＋屋根（cone＝とんがり／spire＝細い尖塔／flat＝胸壁）。窓 [x,y,w,h] の並びを返す */
export function tower(p, r, x, yb, w, h, { roof = 'cone', rh = null, win = 2, flare = 0.14 } = {}) {
  const top = yb - h;
  rect(p, x - w / 2, top, w, h + 2);
  if (roof === 'flat') {
    const o = w * 0.08;
    rect(p, x - w / 2 - o, top - w * 0.06, w + o * 2, w * 0.16);
    const n = Math.max(2, Math.round(w / 12));
    const mw = (w + o * 2) / (n * 2 - 1);
    for (let i = 0; i < n; i++) rect(p, x - w / 2 - o + i * mw * 2, top - w * 0.06 - mw * 1.1, mw, mw * 1.2);
  } else if (roof === 'needle') {
    // 少しくびれた細い尖塔と、肩の小さなとがり（ゴシック）
    const R = rh ?? w * 3;
    p.moveTo(x - w / 2 - w * 0.1, top + 3);
    p.quadraticCurveTo(x - w * 0.16, top - R * 0.45, x, top - R);
    p.quadraticCurveTo(x + w * 0.16, top - R * 0.45, x + w / 2 + w * 0.1, top + 3);
    p.closePath();
    for (const s of [-1, 1]) poly(p, [[x + s * w * 0.5, top + 2], [x + s * w * 0.6, top - w * 0.85], [x + s * w * 0.3, top + 2]]);
  } else {
    const R = rh ?? w * (roof === 'spire' ? 2.8 : 1.5);
    const o = w * flare;
    poly(p, [[x - w / 2 - o, top + w * 0.1], [x - w * 0.08, top - R * 0.92], [x, top - R], [x + w * 0.08, top - R * 0.92], [x + w / 2 + o, top + w * 0.1]]);
    poly(p, [[x - w * 0.025, top - R * 0.95], [x, top - R - w * 0.7], [x + w * 0.025, top - R * 0.95]]);
  }
  const wins = [];
  for (let i = 0; i < win; i++) wins.push([x + rr(r, -0.28, 0.28) * w, top + h * rr(r, 0.12, 0.75), Math.max(1.5, w * 0.08), Math.max(3, w * 0.2)]);
  return wins;
}

/** 幕壁（上に胸壁） */
export function wall(p, x0, x1, yb, h) {
  rect(p, x0, yb - h, x1 - x0, h + 2);
  const mw = Math.max(3, h * 0.12);
  for (let x = x0; x < x1 - mw; x += mw * 2) rect(p, x, yb - h - mw, mw, mw + 1);
}

/** 城：真ん中ほど高い塔を並べ、主塔を立てる。kind：dark（とげ）／gothic（尖塔）／white（天空）。窓を返す */
export function castle(p, r, x, yb, s, { kind = 'gothic', n = 7, W = 560 } = {}) {
  const wins = [];
  const ww = W * s;
  wall(p, x - ww / 2, x + ww / 2, yb, 64 * s);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const c = 1 - Math.abs(t - 0.5) * 2;
    const tx = x + (t - 0.5) * ww + rr(r, -12, 12) * s;
    const th = s * (100 + 190 * Math.pow(c, 1.4)) * rr(r, 0.8, 1.2);
    const tw = s * (30 + 26 * c) * rr(r, 0.85, 1.15);
    const roof = kind === 'white' ? (r() < 0.6 ? 'cone' : 'spire') : kind === 'dark' ? (r() < 0.7 ? 'spire' : 'flat') : (r() < 0.8 ? 'needle' : 'flat');
    wins.push(...tower(p, r, tx, yb - rr(r, 0, 20) * s, tw, th, { roof, win: 2 + ((r() * 2) | 0), rh: roof === 'needle' ? tw * rr(r, 2.4, 3.4) : null }));
    // 控え壁（斜めの支え）
    if (kind === 'gothic' && r() < 0.6) {
      const side = tx < x ? 1 : -1;
      poly(p, [[tx + side * tw * 0.5, yb - th * 0.62], [tx + side * tw * 1.6, yb], [tx + side * tw * 0.5, yb]]);
    }
    // 小さな張り出しの小塔
    if (r() < 0.5) {
      const side = r() < 0.5 ? -1 : 1;
      const sy = yb - th * rr(r, 0.55, 0.85);
      tower(p, r, tx + side * tw * 0.62, sy, tw * 0.42, tw * 0.7, { roof: 'cone', win: 0, rh: tw * 1.1 });
      poly(p, [[tx + side * tw * 0.4, sy], [tx + side * tw * 0.83, sy], [tx + side * tw * 0.5, sy + tw * 0.5]]);
    }
  }
  // 主塔
  const kr = kind === 'white' ? 'cone' : kind === 'gothic' ? 'needle' : 'spire';
  wins.push(...tower(p, r, x, yb, 86 * s, 330 * s, { roof: kr, rh: (kind === 'gothic' ? 190 : 210) * s, win: 4 }));
  tower(p, r, x - 52 * s, yb - 240 * s, 26 * s, 60 * s, { roof: kr === 'cone' ? 'spire' : kr, win: 0, rh: 90 * s });
  tower(p, r, x + 52 * s, yb - 240 * s, 26 * s, 60 * s, { roof: kr === 'cone' ? 'spire' : kr, win: 0, rh: 90 * s });
  if (kind === 'dark') {
    // とげ（斜めに突き出る杭）
    for (let i = 0; i < 9; i++) {
      const bx = x + rr(r, -0.5, 0.5) * ww;
      const by = yb - rr(r, 20, 150) * s;
      const a = bx < x ? -Math.PI + rr(r, 0.1, 0.75) : -rr(r, 0.1, 0.75); // 外向き・少し上向き
      const L = rr(r, 40, 90) * s;
      const wd = 4 * s;
      poly(p, [[bx, by - wd], [bx + Math.cos(a) * L, by + Math.sin(a) * L], [bx, by + wd]]);
    }
  }
  return wins;
}

/** 窓の明かり（小さな四角＋にじみ） */
export function lights(P, wins, { color = '#ffb060', core = '#ffe6b0', a = 1, halo = 6 } = {}) {
  const g = P.g;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, w, h] of wins) {
    const R = Math.max(w, h) * halo * 0.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, rgba(color, 0.45 * a));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    g.fillStyle = rgba(core, 0.9 * a);
    g.fillRect(x - w / 2, y - h / 2, w, h);
  }
  g.restore();
}

/** 遺跡の連続アーチ（evenodd で塗る Path2D を返す）。broken：上の縁の欠け具合 */
export function arcade(r, x0, x1, yb, h, n, { thick = 0.24, broken = 0.5 } = {}) {
  const p = new Path2D();
  const bw = (x1 - x0) / n;
  const archTop = yb - h * 0.72;
  p.moveTo(x0, yb + 2);
  const steps = n * 6;
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    // 上の縁の欠け（アーチの頂より下には欠かない：穴が外に抜けないように）
    p.lineTo(x, yb - h + Math.min(rr(r, 0, broken) * h * 0.22, h * 0.22));
  }
  p.lineTo(x1, yb + 2);
  p.closePath();
  for (let i = 0; i < n; i++) {
    const cx = x0 + bw * (i + 0.5);
    const half = (bw * (1 - thick)) / 2;
    const spring = archTop + half;
    p.moveTo(cx - half, yb + 2);
    p.lineTo(cx - half, spring);
    p.arc(cx, spring, half, Math.PI, 0);
    p.lineTo(cx + half, yb + 2);
    p.closePath();
  }
  return p;
}

/** 柱（台座・柱頭つき）。broken：折れて上がぎざぎざ（0〜1） */
export function column(p, r, x, yb, w, h, { broken = 0 } = {}) {
  rect(p, x - w * 0.75, yb - w * 0.34, w * 1.5, w * 0.36);
  rect(p, x - w * 0.62, yb - w * 0.56, w * 1.24, w * 0.24);
  const top = yb - h;
  if (broken) {
    const pts = [[x - w / 2, yb - w * 0.5]];
    for (let i = 0; i <= 5; i++) pts.push([x - w / 2 + (w * i) / 5, top + rr(r, 0, 1) * broken * h * 0.3]);
    pts.push([x + w / 2, yb - w * 0.5]);
    poly(p, pts);
  } else {
    rect(p, x - w / 2, top, w, h - w * 0.5);
    rect(p, x - w * 0.72, top - w * 0.28, w * 1.44, w * 0.3);
    rect(p, x - w * 0.58, top, w * 1.16, w * 0.2);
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

/** 竜の影（横向き・翼を上げて飛ぶ）。s＝翼の幅、flip で左向き */
export function dragon(g, x, y, s, color, { flip = false, rot = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(flip ? -s : s, s);
  g.fillStyle = color;
  const p = new Path2D();
  // 体・首・頭
  p.moveTo(-0.14, 0.02);
  p.quadraticCurveTo(-0.02, -0.07, 0.14, -0.03);
  p.quadraticCurveTo(0.26, -0.05, 0.34, -0.12);
  p.lineTo(0.42, -0.13);
  p.lineTo(0.47, -0.105);
  p.lineTo(0.41, -0.09);
  p.quadraticCurveTo(0.3, -0.04, 0.18, 0.03);
  p.quadraticCurveTo(0.02, 0.07, -0.14, 0.05);
  // 尾
  p.quadraticCurveTo(-0.36, 0.06, -0.52, 0.16);
  p.lineTo(-0.6, 0.15);
  p.lineTo(-0.55, 0.19);
  p.lineTo(-0.5, 0.18);
  p.quadraticCurveTo(-0.34, 0.09, -0.14, 0.02);
  p.closePath();
  // 角
  p.moveTo(0.4, -0.125);
  p.lineTo(0.36, -0.18);
  p.lineTo(0.385, -0.125);
  p.closePath();
  g.fill(p);
  const wing = (k, dx, dy) => {
    const w = new Path2D();
    w.moveTo(0.06 + dx, -0.03 + dy);
    w.quadraticCurveTo(0.08 + dx, -0.3 * k + dy, -0.02 + dx, -0.46 * k + dy);
    w.lineTo(-0.3 + dx, -0.52 * k + dy);
    w.quadraticCurveTo(-0.26 + dx, -0.4 * k + dy, -0.4 + dx, -0.36 * k + dy);
    w.quadraticCurveTo(-0.33 + dx, -0.24 * k + dy, -0.44 + dx, -0.16 * k + dy);
    w.quadraticCurveTo(-0.3 + dx, -0.1 * k + dy, -0.36 + dx, -0.02 * k + dy);
    w.quadraticCurveTo(-0.2 + dx, -0.02 + dy, -0.08 + dx, 0.02 + dy);
    w.closePath();
    g.fill(w);
  };
  wing(0.82, 0.05, -0.01);
  wing(1, 0, 0);
  g.restore();
}

/** 神殿（段・柱・梁・三角の屋根）。broken：崩れた柱の割合 */
export function temple(p, r, x, yb, w, h, { cols = 7, broken = 0.3 } = {}) {
  rect(p, x - w / 2, yb - h * 0.06, w, h * 0.06 + 2);
  rect(p, x - w * 0.47, yb - h * 0.11, w * 0.94, h * 0.06);
  rect(p, x - w * 0.44, yb - h * 0.16, w * 0.88, h * 0.06);
  const ch = h * 0.56;
  const cw = (w * 0.8) / (cols * 1.9);
  for (let i = 0; i < cols; i++) {
    const cx = x - w * 0.4 + cw / 2 + (i * (w * 0.8 - cw)) / (cols - 1);
    const br = r() < broken;
    column(p, r, cx, yb - h * 0.16, cw, br ? ch * rr(r, 0.3, 0.7) : ch, { broken: br ? 1 : 0 });
  }
  const top = yb - h * 0.16 - ch;
  rect(p, x - w * 0.43, top - h * 0.09, w * 0.6, h * 0.09);
  poly(p, [[x - w * 0.45, top - h * 0.09], [x - w * 0.12, top - h * 0.3], [x + w * 0.05, top - h * 0.2], [x + w * 0.08, top - h * 0.09]]);
}

/** 火山（へこんだ斜面と火口）。火口の真ん中 { x, y } を返す */
export function volcano(p, r, x, yb, w, h) {
  const cw = w * 0.09;
  p.moveTo(x - w / 2, yb + 2);
  p.quadraticCurveTo(x - w * 0.2, yb - h * 0.25, x - cw, yb - h);
  p.lineTo(x - cw * 0.4, yb - h * 0.96);
  p.lineTo(x + cw * 0.2, yb - h * 0.985);
  p.lineTo(x + cw, yb - h * 0.995);
  p.quadraticCurveTo(x + w * 0.22, yb - h * 0.22, x + w / 2, yb + 2);
  p.closePath();
  return { x, y: yb - h };
}

/** 浮き島（上は平ら、下は岩のつらら） */
export function island(p, r, x, y, w, h) {
  const pts = [[x - w / 2, y]];
  for (let i = 1; i < 8; i++) pts.push([x - w / 2 + (w * i) / 8, y - rr(r, 0, h * 0.06)]);
  pts.push([x + w / 2, y]);
  const k = 9;
  for (let i = 1; i < k; i++) {
    const t = i / k;
    const env = Math.sin(Math.PI * t);
    pts.push([x + w / 2 - w * t + rr(r, -0.03, 0.03) * w, y + h * env * rr(r, 0.4, 1) * (0.4 + 0.6 * env)]);
  }
  poly(p, pts);
}

/** 歯車 */
export function gear(p, x, y, R, teeth = 12) {
  const pts = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * TAU;
    const out = i % 4 === 1 || i % 4 === 2;
    pts.push([x + Math.cos(a) * R * (out ? 1 : 0.84), y + Math.sin(a) * R * (out ? 1 : 0.84)]);
  }
  poly(p, pts);
}

/** 煙突（上に縁、途中に帯） */
export function chimney(p, x, yb, w, h) {
  poly(p, [[x - w / 2, yb + 2], [x - w * 0.42, yb - h], [x + w * 0.42, yb - h], [x + w / 2, yb + 2]]);
  rect(p, x - w * 0.55, yb - h - w * 0.25, w * 1.1, w * 0.28);
}
