// 背景の絵の道具（ui/art.js とテーマごとの絵 art_*.js が使う）
// 乱数・色・ぼかした層・空・光・星・雲・光の筋・霧・粒・仕上げ（ブルーム・色調・周辺減光・ノイズ）
// 絵は「設計の座標」1920x1080 で描く。P.g には設計の座標 → 実際の canvas の変換が入っている（art.js の paintScene）
// P = { c, g, w, h, S, ox, oy, r, small }：c/g＝描く canvas、w/h＝実際の大きさ、S＝縮尺、ox/oy＝ずらし、r＝種つき乱数、small＝小さな絵（カード）

export const DW = 1920;
export const DH = 1080;
export const TAU = Math.PI * 2;

/** 種つき乱数（mulberry32）。0〜1。Math.random は使わない（毎回同じ絵にするため） */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (str) => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** a〜b の乱数 */
export const rr = (r, a, b) => a + (b - a) * r();

// ---------------- 色 ----------------
const rgbCache = new Map();
/** '#rgb' / '#rrggbb' → [r,g,b] */
export function rgb(hex) {
  let v = rgbCache.get(hex);
  if (v) return v;
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, v);
  return v;
}
export function rgba(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
/** 2色を混ぜる（t=0 で a、1 で b）。'#rrggbb' を返す */
export function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `#${((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1)}`;
}

// ---------------- canvas と層 ----------------
export function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return { c, g: c.getContext('2d') };
}

/** 描く状態を戻す（設計の座標・不透明・普通の重ね方） */
export function reset(P) {
  const g = P.g;
  g.setTransform(P.S, 0, 0, P.S, P.ox, P.oy);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.filter = 'none';
  g.shadowBlur = 0;
  g.shadowColor = 'rgba(0,0,0,0)';
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
}

/**
 * ぼかした層：小さな canvas に設計の座標で描き、ぼかしてから画面いっぱいに引き伸ばして重ねる（大きな canvas をぼかすより速い）
 * o.f：解像度の倍率（.25 なら 1/4）。o.fx・o.fy：横と縦で別の倍率（横を小さくすると横に流れるぼけ）
 * o.blur：ぼかし（設計の px。縦の量）。o.mode・o.alpha：重ね方
 */
export function soft(P, o, draw) {
  const fx = o.fx ?? o.f ?? 0.25;
  const fy = o.fy ?? o.f ?? 0.25;
  const bl = (o.blur || 0) * P.S; // 縦のぼけ（実際の px）
  const mx = Math.ceil(bl * (fy / fx) * 2 + 2);
  const my = Math.ceil(bl * 2 + 2);
  const a = cv((P.w + mx * 2) * fx, (P.h + my * 2) * fy);
  a.g.setTransform(P.S * fx, 0, 0, P.S * fy, (P.ox + mx) * fx, (P.oy + my) * fy);
  draw(a.g, { ...P, c: a.c, g: a.g, S: P.S * Math.min(fx, fy) });
  let src = a.c;
  if (bl > 0) {
    const b = cv(a.c.width, a.c.height);
    b.g.filter = `blur(${(bl * fy).toFixed(2)}px)`;
    b.g.drawImage(a.c, 0, 0);
    src = b.c;
  }
  const g = P.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = o.mode || 'source-over';
  g.globalAlpha = o.alpha ?? 1;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, -mx, -my, P.w + mx * 2, P.h + my * 2);
  g.restore();
}

// ---------------- 空と光 ----------------
/** 縦のグラデーションの空。stops：[[0〜1, 色], …] */
export function sky(P, stops, y0 = 0, y1 = DH) {
  const g = P.g;
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  g.fillStyle = gr;
  g.fillRect(-20, -20, DW + 40, DH + 40);
}

/** 丸い光（sy で縦につぶす）。mode='lighter' で足し算の光 */
export function glow(P, x, y, rad, color, a = 1, mode = 'lighter', sy = 1) {
  const g = P.g;
  g.save();
  g.translate(x, y);
  g.scale(1, sy);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
  gr.addColorStop(0, rgba(color, a));
  gr.addColorStop(0.1, rgba(color, a * 0.66));
  gr.addColorStop(0.25, rgba(color, a * 0.32));
  gr.addColorStop(0.5, rgba(color, a * 0.1));
  gr.addColorStop(0.75, rgba(color, a * 0.025));
  gr.addColorStop(1, rgba(color, 0));
  g.globalCompositeOperation = mode;
  g.fillStyle = gr;
  g.fillRect(-rad, -rad, rad * 2, rad * 2);
  g.restore();
}

/** 太陽・月の円盤（縁が少しにじむ）。crescent：欠け具合（0 で満月） */
export function disk(P, x, y, rad, inner, outer, { crescent = 0, tilt = -0.6, halo = 0 } = {}) {
  const g = P.g;
  if (halo) glow(P, x, y, rad * 7, outer, halo);
  const { c, g: d } = cv(rad * 2 * P.S + 8, rad * 2 * P.S + 8);
  const k = P.S;
  const cx = c.width / 2;
  const gr = d.createRadialGradient(cx - rad * k * 0.25, cx - rad * k * 0.25, 0, cx, cx, rad * k);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.8, inner);
  gr.addColorStop(1, outer);
  d.fillStyle = gr;
  d.beginPath();
  d.arc(cx, cx, rad * k, 0, TAU);
  d.fill();
  if (crescent > 0) {
    d.globalCompositeOperation = 'destination-out';
    d.filter = `blur(${Math.max(0.5, rad * k * 0.06).toFixed(2)}px)`;
    d.beginPath();
    d.arc(cx + Math.cos(tilt) * rad * k * crescent * 1.1, cx + Math.sin(tilt) * rad * k * crescent * 1.1, rad * k * 1.02, 0, TAU);
    d.fill();
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.drawImage(c, x - c.width / 2 / k, y - c.height / 2 / k, c.width / k, c.height / k);
  g.restore();
}

/** 星。y が下がるほど薄く（fade）。明るい星には十字の光 */
export function stars(P, r, { n = 300, x0 = 0, x1 = DW, y0 = 0, y1 = 620, a = 1, fade = 0.9, tints = ['#ffffff', '#d4e2ff', '#ffe9cf'], flare = 0.012, pow = 1.25 } = {}) {
  const g = P.g;
  const px = 1 / P.S;
  const cnt = Math.round(n * (P.small ? 0.55 : 1));
  for (let i = 0; i < cnt; i++) {
    const x = rr(r, x0, x1);
    const t = Math.pow(r(), pow);
    const y = y0 + (y1 - y0) * t;
    const al = a * (0.2 + 0.8 * r() * r()) * (1 - fade * t);
    if (al <= 0.02) continue;
    const s = Math.max(px, (r() < 0.05 ? 2.2 : rr(r, 0.9, 1.6)));
    g.globalAlpha = al;
    g.fillStyle = tints[(r() * tints.length) | 0];
    g.fillRect(x, y, s, s);
    if (r() < flare) {
      const col = tints[(r() * tints.length) | 0];
      glow(P, x, y, rr(r, 10, 22), col, 0.5 * al + 0.2);
      g.globalCompositeOperation = 'lighter';
      const L = rr(r, 14, 34);
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const lg = g.createLinearGradient(x - dx * L, y - dy * L, x + dx * L, y + dy * L);
        lg.addColorStop(0, rgba(col, 0));
        lg.addColorStop(0.5, rgba(col, 0.85 * al));
        lg.addColorStop(1, rgba(col, 0));
        g.fillStyle = lg;
        g.fillRect(x - dx * L, y - dy * L, dx ? L * 2 : Math.max(px, 1), dy ? L * 2 : Math.max(px, 1));
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  g.globalAlpha = 1;
}

/** 光の筋（ゴッドレイ）。(x,y) から ang の向きに扇形に広がる */
export function rays(P, r, { x, y, n = 12, len = 1500, ang = Math.PI / 2, spread = 1, w0 = 6, w1 = [30, 110], color = '#ffffff', a = 0.2, blur = 8, mode = 'lighter' }) {
  soft(P, { f: 0.25, blur, mode }, (lg) => {
    for (let i = 0; i < n; i++) {
      const an = ang + (r() - 0.5) * spread;
      const W = rr(r, w1[0], w1[1]);
      const L = len * rr(r, 0.55, 1);
      const ca = Math.cos(an);
      const sa = Math.sin(an);
      const al = a * rr(r, 0.3, 1);
      const gr = lg.createLinearGradient(x, y, x + ca * L, y + sa * L);
      gr.addColorStop(0, rgba(color, al));
      gr.addColorStop(0.45, rgba(color, al * 0.45));
      gr.addColorStop(1, rgba(color, 0));
      lg.fillStyle = gr;
      lg.beginPath();
      lg.moveTo(x - sa * w0, y + ca * w0);
      lg.lineTo(x + ca * L - sa * W, y + sa * L + ca * W);
      lg.lineTo(x + ca * L + sa * W, y + sa * L - ca * W);
      lg.lineTo(x + sa * w0, y - ca * w0);
      lg.fill();
    }
  });
}

// ---------------- 雲・霧 ----------------
/**
 * もくもくした雲の塊を層の中に描く：暗い地に、光の側（lx,ly の向き）だけ明るい色を重ねる
 * x,y＝底の真ん中、w・h＝大きさ
 */
export function puff(lg, r, { x, y, w, h, dark, lit, lx = 0, ly = -1, litA = 0.85, darkA = 1, n = 9, hi = null }) {
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const env = Math.pow(Math.sin(Math.PI * t), 0.8);
    const ry = (h * 0.5) * (0.4 + 0.75 * env) * rr(r, 0.78, 1.15);
    blobs.push([x + (t - 0.5) * w + rr(r, -0.04, 0.04) * w, y - ry * rr(r, 0.35, 0.8) * (0.4 + env), ry * rr(r, 1.1, 1.7), ry]);
  }
  lg.globalAlpha = darkA;
  lg.fillStyle = dark;
  for (const b of blobs) {
    lg.beginPath();
    lg.ellipse(b[0], b[1], b[2], b[3], 0, 0, TAU);
    lg.fill();
  }
  lg.globalAlpha = litA;
  lg.fillStyle = lit;
  for (const b of blobs) {
    lg.beginPath();
    lg.ellipse(b[0] + lx * b[3] * 0.34, b[1] + ly * b[3] * 0.34, b[2] * 0.74, b[3] * 0.64, 0, 0, TAU);
    lg.fill();
  }
  if (hi) {
    lg.fillStyle = hi;
    for (const b of blobs) {
      if (r() < 0.5) continue;
      lg.globalAlpha = litA * rr(r, 0.4, 0.9);
      lg.beginPath();
      lg.ellipse(b[0] + lx * b[3] * 0.55, b[1] + ly * b[3] * 0.55, b[2] * 0.42, b[3] * 0.34, 0, 0, TAU);
      lg.fill();
    }
  }
  lg.globalAlpha = 1;
}

/** 雲の帯：puff を横に並べて、ぼかした層で重ねる */
export function cloudBand(P, r, { y, dy = 60, n = 8, x0 = -200, x1 = DW + 200, w = [260, 520], h = [80, 160], dark, lit, hi = null, lx = 0, ly = -1, litA = 0.85, blur = 5, f = 0.5, a = 1, mode }) {
  soft(P, { f, blur, alpha: a, mode }, (lg) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + rr(r, 0.1, 0.9)) / n) * (x1 - x0);
      puff(lg, r, { x, y: y + rr(r, -dy, dy), w: rr(r, w[0], w[1]), h: rr(r, h[0], h[1]), dark, lit, hi, lx, ly, litA, n: 7 + ((r() * 5) | 0) });
    }
  });
}

/** 横に流れる筋雲（横に強くぼける層） */
export function streaks(P, r, { y0, y1, n = 30, x0 = -200, x1 = DW + 200, len = [200, 700], th = [6, 26], color, a = 1, blur = 4, mode, lit = null, ly = -0.35 }) {
  soft(P, { fx: 1 / 12, fy: 1 / 3, blur, alpha: a, mode }, (lg) => {
    for (let i = 0; i < n; i++) {
      const x = rr(r, x0, x1);
      const y = rr(r, y0, y1);
      const L = rr(r, len[0], len[1]);
      const T = rr(r, th[0], th[1]);
      lg.globalAlpha = rr(r, 0.35, 1);
      lg.fillStyle = color;
      lg.beginPath();
      lg.ellipse(x, y, L / 2, T / 2, 0, 0, TAU);
      lg.fill();
      if (lit) {
        lg.fillStyle = lit;
        lg.globalAlpha *= 0.8;
        lg.beginPath();
        lg.ellipse(x + L * 0.05, y + T * ly, L * 0.36, T * 0.3, 0, 0, TAU);
        lg.fill();
      }
    }
  });
}

/** 霧の帯（むらのある、強くぼかした帯） */
export function fog(P, r, { y, h, color, a = 0.6, n = 14, x0 = -150, x1 = DW + 150, blur = 26, mode, rx = [160, 460] }) {
  soft(P, { f: 0.125, blur, alpha: a, mode }, (lg) => {
    const gr = lg.createLinearGradient(0, y - h, 0, y + h);
    gr.addColorStop(0, rgba(color, 0));
    gr.addColorStop(0.5, rgba(color, 0.75));
    gr.addColorStop(1, rgba(color, 0));
    lg.fillStyle = gr;
    lg.fillRect(x0, y - h, x1 - x0, h * 2);
    lg.fillStyle = color;
    for (let i = 0; i < n; i++) {
      lg.globalAlpha = rr(r, 0.15, 0.6);
      lg.beginPath();
      lg.ellipse(rr(r, x0, x1), y + rr(r, -0.45, 0.45) * h, rr(r, rx[0], rx[1]), h * rr(r, 0.18, 0.42), 0, 0, TAU);
      lg.fill();
    }
  });
}

// ---------------- 粒 ----------------
/** 火の粉・光の粒（足し算の光）。streak の割合で短い尾を引く */
export function embers(P, r, { n, x0 = 0, x1 = DW, y0 = 0, y1 = DH, color = '#ff9a40', core = '#ffe2a0', size = [1, 3], halo = 5, streak = 0.25, ang = -Math.PI / 2, pow = 1, a = 1 }) {
  const g = P.g;
  const px = 1 / P.S;
  const cnt = Math.round(n * (P.small ? 0.4 : 1));
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let i = 0; i < cnt; i++) {
    const x = rr(r, x0, x1);
    const y = y0 + (y1 - y0) * Math.pow(r(), pow);
    const s = Math.max(px * 0.9, rr(r, size[0], size[1]));
    const al = a * rr(r, 0.3, 1);
    const R = s * halo;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, rgba(color, al * 0.5));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    if (r() < streak) {
      const L = s * rr(r, 4, 10);
      const an = ang + rr(r, -0.45, 0.45);
      const lg = g.createLinearGradient(x, y, x - Math.cos(an) * L, y - Math.sin(an) * L);
      lg.addColorStop(0, rgba(core, al));
      lg.addColorStop(1, rgba(color, 0));
      g.strokeStyle = lg;
      g.lineWidth = s * 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - Math.cos(an) * L, y - Math.sin(an) * L);
      g.stroke();
    } else {
      g.fillStyle = rgba(core, al);
      g.beginPath();
      g.arc(x, y, s * 0.6, 0, TAU);
      g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over';
}

/** 雪：遠くは小さな点、近くは大きくぼけた粒 */
export function snow(P, r, { n = 160, x0 = 0, x1 = DW, y0 = 0, y1 = DH, color = '#ffffff', near = 0.1, size = [1, 2.4], a = 0.9 }) {
  const g = P.g;
  const px = 1 / P.S;
  const cnt = Math.round(n * (P.small ? 0.4 : 1));
  for (let i = 0; i < cnt; i++) {
    const x = rr(r, x0, x1);
    const y = rr(r, y0, y1);
    if (r() < near) {
      const R = rr(r, 6, 16);
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      const al = a * rr(r, 0.25, 0.55);
      gr.addColorStop(0, rgba(color, al));
      gr.addColorStop(0.55, rgba(color, al * 0.5));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    } else {
      g.globalAlpha = a * rr(r, 0.35, 1);
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, Math.max(px * 0.6, rr(r, size[0], size[1])), 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
  }
}

/** 泡：輪と光る点 */
export function bubbles(P, r, { n = 60, x0 = 0, x1 = DW, y0 = 0, y1 = DH, color = '#c8f6ff', size = [2, 10], a = 0.7 }) {
  const g = P.g;
  const cnt = Math.round(n * (P.small ? 0.4 : 1));
  for (let i = 0; i < cnt; i++) {
    const x = rr(r, x0, x1);
    const y = rr(r, y0, y1);
    const s = Math.pow(r(), 2.2) * (size[1] - size[0]) + size[0];
    const al = a * rr(r, 0.35, 1);
    const gr = g.createRadialGradient(x, y, s * 0.4, x, y, s);
    gr.addColorStop(0, rgba(color, al * 0.08));
    gr.addColorStop(0.85, rgba(color, al * 0.35));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, s, 0, TAU);
    g.fill();
    g.strokeStyle = rgba(color, al * 0.6);
    g.lineWidth = Math.max(1 / P.S, s * 0.12);
    g.stroke();
    g.fillStyle = rgba('#ffffff', al * 0.9);
    g.beginPath();
    g.arc(x - s * 0.35, y - s * 0.38, Math.max(0.6 / P.S, s * 0.18), 0, TAU);
    g.fill();
  }
}

// ---------------- 仕上げ ----------------
// 大きな画面に重い処理をそのままかけると遅い（ソフトウェアの描画だと 1 回 10ms 前後）ので、小さな canvas で作って引き伸ばす

/** 小さな canvas に描いた物を、画面いっぱいに引き伸ばして重ねる */
function stretch(P, c, mode, a) {
  const g = P.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = mode;
  g.globalAlpha = a;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, P.w, P.h);
  g.restore();
}

/** ブルーム：縮めた絵から明るい所だけを取り出して大きくぼかし、足す（フィルタは小さな canvas にだけかける） */
export function bloom(P, { a = 0.45, contrast = 2.3, bright = 1, blur = 28, mode = 'screen' } = {}) {
  if (!a) return;
  const f = 1 / 8;
  const lw = Math.ceil(P.w * f);
  const lh = Math.ceil(P.h * f);
  const A = cv(lw, lh);
  A.g.imageSmoothingQuality = 'medium';
  A.g.drawImage(P.c, 0, 0, lw, lh);
  const B = cv(lw, lh);
  B.g.filter = `contrast(${contrast}) brightness(${bright}) blur(${Math.max(0.5, blur * P.S * f).toFixed(2)}px)`;
  B.g.drawImage(A.c, 0, 0);
  stretch(P, B.c, mode, a);
}

/** 色調：縦のグラデーションを soft-light などで重ねる。stops：[[0〜1, 色], …]（設計の座標の上端〜下端） */
export function grade(P, stops, mode = 'soft-light', a = 1) {
  const L = cv(8, Math.max(8, Math.ceil(P.h / 8)));
  const k = L.c.height / P.h; // 画面の px → 小さな canvas の px
  const gr = L.g.createLinearGradient(0, P.oy * k, 0, (DH * P.S + P.oy) * k);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  L.g.fillStyle = gr;
  L.g.fillRect(0, 0, 8, L.c.height);
  stretch(P, L.c, mode, a);
}

/** 周辺減光（画面の形に合わせた楕円） */
export function vignette(P, { a = 0.6, inner = 0.5, cx = 0.5, cy = 0.5, color = '#000000' } = {}) {
  if (!a) return;
  const L = cv(96, 64);
  const g = L.g;
  g.translate(96 * cx, 64 * cy);
  g.scale(48, 32);
  const gr = g.createRadialGradient(0, 0, inner, 0, 0, 1.45);
  gr.addColorStop(0, rgba(color, 0));
  gr.addColorStop(0.45, rgba(color, a * 0.35));
  gr.addColorStop(1, rgba(color, a));
  g.fillStyle = gr;
  g.fillRect(-1.2, -1.2, 2.4, 2.4);
  stretch(P, L.c, 'source-over', 1);
}

let noiseTile = null;
function noise() {
  if (noiseTile) return noiseTile;
  const { c, g } = cv(128, 128);
  const id = g.createImageData(128, 128);
  const r = rng(90210);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = (r() * 255) | 0;
    id.data[i] = v;
    id.data[i + 1] = v;
    id.data[i + 2] = v;
    id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  noiseTile = c;
  return c;
}

/** 細かいノイズ（暗いグラデーションの縞を消し、絵の肌理を出す） */
export function grain(P, a = 0.05) {
  if (!a) return;
  const g = P.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = g.createPattern(noise(), 'repeat');
  g.globalAlpha = a;
  g.fillRect(0, 0, P.w, P.h);
  g.restore();
}

/** 絵の具のむら：大きくぼけた明暗の斑を soft-light で重ねる（平らなグラデーションを崩す） */
export function mottle(P, r, { n = 36, a = 0.35, y0 = 0, y1 = DH, light = '#ffffff', dark = '#000000', rx = [80, 260] } = {}) {
  soft(P, { f: 1 / 16, blur: 30, mode: 'soft-light', alpha: a }, (lg) => {
    for (let i = 0; i < n; i++) {
      lg.globalAlpha = rr(r, 0.2, 0.7);
      lg.fillStyle = r() < 0.5 ? light : dark;
      lg.beginPath();
      lg.ellipse(rr(r, -100, DW + 100), rr(r, y0, y1), rr(r, rx[0], rx[1]), rr(r, rx[0], rx[1]) * 0.6, 0, 0, TAU);
      lg.fill();
    }
  });
}
