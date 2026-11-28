// 背景の絵の道具（ui/art.js とテーマごとの絵 art_*.js が使う）：乱数・色・ぼかした層・空・光・星・光の筋
// 雲と霧は art_air.js、粒（火の粉・雪・泡・炎）と仕上げ（ブルーム・色調・周辺減光・ノイズ）は art_fx.js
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
