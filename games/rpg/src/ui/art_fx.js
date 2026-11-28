// 背景の絵の粒（火の粉・雪・泡・炎）と仕上げ（ブルーム・色調・周辺減光・ノイズ・むら）
import { DW, DH, TAU, rng, rr, rgba, cv, soft, glow } from './art_kit.js';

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

/** 小さな炎（しずく形）＋にじみ */
export function flame(P, x, y, h) {
  const g = P.g;
  glow(P, x, y - h * 0.4, h * 3.6, '#ff6a24', 0.75);
  const f = new Path2D();
  f.moveTo(x, y - h);
  f.quadraticCurveTo(x + h * 0.42, y - h * 0.3, x + h * 0.22, y);
  f.lineTo(x - h * 0.22, y);
  f.quadraticCurveTo(x - h * 0.42, y - h * 0.3, x, y - h);
  const fg = g.createLinearGradient(0, y - h, 0, y);
  fg.addColorStop(0, 'rgba(255,150,60,.2)');
  fg.addColorStop(0.5, 'rgba(255,190,90,.95)');
  fg.addColorStop(1, 'rgba(255,245,210,1)');
  g.fillStyle = fg;
  g.fill(f);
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
