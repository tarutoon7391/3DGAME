// 背景の絵の雲と霧（もくもくした雲・雲の帯・筋雲・霧の帯）。どれもぼかした層（art_kit.js の soft）に描いて重ねる
import { DW, TAU, rr, rgba, soft } from './art_kit.js';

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

/**
 * 積雲：丸い塊をドームの形に寄せて底を平らに切る。影の色 → 光の側へ少しずらした明るい色 → てっぺんの白、の順に重ね、底を影の色で締める
 * 層（soft の中の lg）に描く。x,y＝底の真ん中、w・h＝大きさ、lx,ly＝光の向き
 */
export function cumulus(lg, r, { x, y, w, h, shade, lit, hi = null, n = 16, lx = 0.35, ly = -1, base = 0.55 }) {
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const t = r();
    const env = Math.sin(Math.PI * (0.06 + t * 0.88)) ** 0.9;
    const rad = h * (0.2 + 0.34 * env) * rr(r, 0.8, 1.2);
    blobs.push([x + (t - 0.5) * w, y - rad * 0.5 - env * h * rr(r, 0.2, 0.62), rad]);
  }
  blobs.sort((a, b) => b[1] - a[1]);
  const circles = (dx, dy, k) => {
    for (const [bx, by, rad] of blobs) {
      lg.beginPath();
      lg.arc(bx + dx * rad, by + dy * rad, rad * k, 0, TAU);
      lg.fill();
    }
  };
  lg.save();
  lg.beginPath();
  lg.rect(x - w, y - h * 3, w * 2, h * 3);
  lg.clip();
  lg.fillStyle = shade;
  circles(0, 0, 1);
  lg.fillStyle = lit;
  circles(lx * 0.16, ly * 0.16, 0.86);
  if (hi) {
    lg.fillStyle = hi;
    lg.globalAlpha = 0.75;
    circles(lx * 0.32, ly * 0.32, 0.5);
    lg.globalAlpha = 1;
  }
  // 底の影（塊の上にだけ重ねる）
  lg.globalCompositeOperation = 'source-atop';
  const bg = lg.createLinearGradient(0, y - h * 0.45, 0, y);
  bg.addColorStop(0, rgba(shade, 0));
  bg.addColorStop(1, rgba(shade, base));
  lg.fillStyle = bg;
  lg.fillRect(x - w, y - h * 0.45, w * 2, h * 0.45);
  lg.restore();
}
