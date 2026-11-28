// 背景の絵の光る川（溶岩・冥界の炎の川）と、火山まわりの岩（玄武岩の柱・地面の光る割れ目）。art_fire.js が使う
// 川は中心線 [x, y, 半幅] の並びで表す。設計の座標（1920x1080）で描く
import { TAU, rr, soft } from './art_kit.js';
import { poly, rimFill } from './art_shapes.js';

/** 曲がりくねった帯（川）：中心線 pts（[x, y, 半幅]）の両側を結んだ点の並び */
export function ribbon(pts) {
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

/** なめらかな中心線（3次ベジェの点を n+1 個。幅は w0 → w1 へ手前ほど急に広がる） */
export function curvePts(a, b, c, d, n, w0, w1) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1], w0 + (w1 - w0) * t * t]);
  }
  return out;
}

/** 川の上の点：ti＝中心線の小数の番号、v＝横の位置（-1 と 1 が岸） */
function riverAt(center, ti, v) {
  const n = center.length;
  const i = Math.max(0, Math.min(n - 2, Math.floor(ti)));
  const f = Math.max(0, Math.min(1, ti - i));
  const [x0, y0, w0] = center[i];
  const [x1, y1, w1] = center[i + 1];
  const [px, py] = center[Math.max(0, i - 1)];
  const [qx, qy] = center[Math.min(n - 1, i + 2)];
  const len = Math.hypot(qx - px, qy - py) || 1;
  const w = (w0 + (w1 - w0) * f) * v;
  return [x0 + (x1 - x0) * f - ((qy - py) / len) * w, y0 + (y1 - y0) * f + ((qx - px) / len) * w];
}

/**
 * 光る川：外のにじみ → 川の面（奥ほど明るい）→ 流れの筋と明るい芯 → 固まりかけた岩の板（岸の近くほど多く、板の間が光る割れ目）→ 暗い岸の縁
 * center：中心線 [x, y, 半幅]。colors：far・near（川の面の奥と手前）、core（芯）、glowC（にじみ）、crust（岩の板）、bank（岸）
 * cols：横に並ぶ板の数、gap：板の縮み（小さいほど割れ目が太い）
 */
export function glowRiver(P, r, center, { far, near, core, glowC, crust, bank, cols = 5, gap = [0.6, 0.86] }) {
  const g = P.g;
  const shape = ribbon(center);
  const path = (pts) => {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  };
  const river = path(shape);
  soft(P, { f: 0.25, blur: 16, mode: 'lighter', alpha: 0.9 }, (lg) => {
    lg.fillStyle = glowC;
    lg.fill(path(ribbon(center.map(([x, y, w]) => [x, y, w * 2.4]))));
  });
  const body = g.createLinearGradient(0, center[0][1], 0, center[center.length - 1][1]);
  body.addColorStop(0, far);
  body.addColorStop(1, near);
  g.fillStyle = body;
  g.fill(river);
  // 板の格子の行（手前ほど間が広い：奥行き）
  const n = center.length;
  const K = Math.round(n * 1.1);
  const rows = [];
  for (let k = 0; k <= K; k++) rows.push((k / K) ** 1.35 * (n - 1));
  soft(P, { f: 0.5, blur: 3 }, (lg) => {
    lg.fillStyle = core;
    lg.fill(path(ribbon(center.map(([x, y, w]) => [x, y, w * 0.34]))));
    // 流れの筋（川に沿った細い明るい線）
    lg.strokeStyle = core;
    lg.lineWidth = 1.6;
    for (let s = 0; s < 5; s++) {
      const v = rr(r, -0.55, 0.55);
      const t0 = rr(r, 0, n * 0.4);
      lg.beginPath();
      for (let ti = t0; ti < Math.min(n - 1, t0 + n * 0.5); ti += 0.5) {
        const [x, y] = riverAt(center, ti, v + Math.sin(ti * 0.9 + s) * 0.06);
        if (ti === t0) lg.moveTo(x, y);
        else lg.lineTo(x, y);
      }
      lg.stroke();
    }
  });
  // 岩の板：格子の角をずらして共有し、少し縮めて隙間を空ける。辺の真ん中にも点を足して不揃いな形に
  const V = rows.map((ti, k) => {
    const sp = (rows[Math.min(K, k + 1)] - rows[Math.max(0, k - 1)]) / 2;
    const row = [];
    for (let j = 0; j <= cols; j++) {
      const v = j === 0 ? -1.2 : j === cols ? 1.2 : -1 + (2 * j) / cols + rr(r, -0.8, 0.8) / cols;
      row.push(riverAt(center, ti + (k === 0 || k === K ? 0 : rr(r, -0.42, 0.42) * sp), v));
    }
    return row;
  });
  const plates = new Path2D();
  const mid = (a, b, s) => [(a[0] + b[0]) / 2 + rr(r, -s, s), (a[1] + b[1]) / 2 + rr(r, -s, s) * 0.5];
  for (let k = 0; k < K; k++) {
    for (let j = 0; j < cols; j++) {
      const vm = Math.abs(-1 + (2 * (j + 0.5)) / cols);
      if (r() > 0.12 + 0.76 * vm ** 1.3) continue;
      const q = [V[k][j], V[k + 1][j], V[k + 1][j + 1], V[k][j + 1]];
      const s = Math.hypot(q[2][0] - q[0][0], q[2][1] - q[0][1]) * 0.14;
      const pts = [q[0], mid(q[0], q[1], s), q[1], mid(q[1], q[2], s), q[2], mid(q[2], q[3], s), q[3], mid(q[3], q[0], s)];
      const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
      const cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      const sh = rr(r, gap[0], gap[1]);
      poly(plates, pts.map(([x, y]) => [cx + (x - cx) * sh, cy + (y - cy) * sh]));
    }
  }
  g.save();
  g.clip(river);
  rimFill(g, plates, crust, 'rgba(255,190,110,.5)', { dy: -1.4 });
  g.restore();
  // 岸の縁（両側だけ。端は閉じない）
  g.strokeStyle = bank;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  for (const side of [shape.slice(0, n), shape.slice(n)]) {
    g.beginPath();
    side.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
}

/**
 * 玄武岩の柱の群れ：六角の柱を高さ違いで並べる（上の面は斜めから見た六角）
 * body（柱）・tops（上の面）の Path2D に足し、柱の境目の線を seams に足す。hf(t)：x0〜x1 の位置 t での高さ
 */
export function basalt(body, tops, seams, r, x0, x1, yb, hf) {
  for (let x = x0; x < x1;) {
    const w = rr(r, 34, 58);
    const h = hf((x - x0) / (x1 - x0)) * rr(r, 0.8, 1.15);
    const top = yb - h;
    const d = w * 0.16;
    poly(body, [[x, yb + 4], [x, top], [x + w * 0.25, top - d], [x + w * 0.75, top - d], [x + w, top], [x + w, yb + 4]]);
    poly(tops, [[x, top], [x + w * 0.25, top - d], [x + w * 0.75, top - d], [x + w, top], [x + w * 0.75, top + d], [x + w * 0.25, top + d]]);
    seams.push([[x + w * 0.25, top + d], [x + w * 0.25, yb]], [[x + w * 0.75, top + d], [x + w * 0.75, yb]]);
    x += w * rr(r, 0.9, 1);
  }
}

/** 地面の光る割れ目（横に這う折れ線。ぼかしたにじみ＋細い芯）。y0〜y1 の範囲、手前ほど太い */
export function cracks(P, r, { n = 14, x0 = 0, x1 = 1920, y0, y1, color = 'rgba(255,90,20,.6)', core = 'rgba(255,214,140,.85)' }) {
  const lines = [];
  for (let i = 0; i < n; i++) {
    let x = rr(r, x0, x1);
    let y = rr(r, y0, y1);
    let a = rr(r, 0, TAU);
    const k = 0.4 + ((y - y0) / (y1 - y0 || 1)) * 0.8;
    const pts = [[x, y]];
    for (let s = 0; s < 7; s++) {
      a += rr(r, -0.7, 0.7);
      x += Math.cos(a) * rr(r, 24, 64) * k;
      y += Math.sin(a) * rr(r, 4, 16) * k;
      pts.push([x, y]);
    }
    lines.push([pts, k]);
  }
  soft(P, { f: 0.25, blur: 4, mode: 'lighter' }, (lg) => {
    lg.strokeStyle = color;
    lg.lineJoin = 'round';
    for (const [pts, k] of lines) {
      lg.lineWidth = 9 * k;
      lg.beginPath();
      pts.forEach(([x, y], i) => (i ? lg.lineTo(x, y) : lg.moveTo(x, y)));
      lg.stroke();
    }
  });
  const g = P.g;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = core;
  g.lineJoin = 'round';
  for (const [pts, k] of lines) {
    g.lineWidth = 1.6 * k;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  g.restore();
}
