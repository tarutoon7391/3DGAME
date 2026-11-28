// タイトルのロゴ（「魔窟の主」）を canvas に描く：明朝 900 の大きな文字に、金属の金のグラデーション・暗い縁・面取りの光と影・ほのかな光
// 外部の画像・フォントは使わない（明朝は PC に入っている物：Noto Serif JP → 游明朝 …）
import { rng } from './art_kit.js';

const FONT = '"Noto Serif JP","Yu Mincho","YuMincho","游明朝","Hiragino Mincho ProN","BIZ UDPMincho","MS PMincho",serif';

function layer(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') };
}

/**
 * ロゴの canvas を作る
 * @param {string} text 文字（例 '魔窟の主'）
 * @param {number} size 文字の大きさ（CSS px）
 * @returns {HTMLCanvasElement} 表示の大きさは style に入れてある
 */
export function logoCanvas(text, size) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const s = size * dpr;
  const chars = [...text];
  const track = s * 0.07;
  const meas = layer(4, 4).g;
  meas.font = `900 ${s}px ${FONT}`;
  const widths = chars.map((ch) => meas.measureText(ch).width);
  const tw = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  const pad = Math.ceil(s * 0.34);
  const W = Math.ceil(tw + pad * 2);
  const H = Math.ceil(s * 1.22 + pad * 2);
  const cy = pad + s * 0.6; // 文字の真ん中の高さ
  const top = cy - s * 0.52;
  const bot = cy + s * 0.5;
  const xs = [];
  let x = pad;
  for (const w of widths) { xs.push(x); x += w + track; }

  /** 文字を全部描く（fill / stroke）。dx・dy でずらす */
  const draw = (g, mode, dx = 0, dy = 0) => {
    g.font = `900 ${s}px ${FONT}`;
    g.textBaseline = 'middle';
    chars.forEach((ch, i) => (mode === 'stroke' ? g.strokeText(ch, xs[i] + dx, cy + dy) : g.fillText(ch, xs[i] + dx, cy + dy)));
  };
  const vgrad = (g, stops) => {
    const gr = g.createLinearGradient(0, top, 0, bot);
    for (const [t, c] of stops) gr.addColorStop(t, c);
    return gr;
  };

  const { c, g } = layer(W, H);
  g.lineJoin = 'round';
  g.miterLimit = 2;
  // 1) ほのかな光（後ろの赤い光と、足元の暗い影）
  g.save();
  g.shadowColor = 'rgba(255,96,36,.55)';
  g.shadowBlur = s * 0.34;
  g.fillStyle = '#1a0b04';
  draw(g, 'fill');
  g.shadowColor = 'rgba(0,0,0,.9)';
  g.shadowBlur = s * 0.1;
  g.shadowOffsetY = s * 0.04;
  draw(g, 'fill');
  g.restore();
  // 2) 暗い太い縁 → 青銅の縁 → 細い明るい縁
  g.lineWidth = s * 0.14;
  g.strokeStyle = '#0a0503';
  draw(g, 'stroke');
  g.lineWidth = s * 0.085;
  g.strokeStyle = vgrad(g, [[0, '#6b4a1a'], [0.45, '#3a2408'], [0.55, '#8a6426'], [1, '#2a1804']]);
  draw(g, 'stroke');
  g.lineWidth = s * 0.032;
  g.strokeStyle = vgrad(g, [[0, '#fff2c4'], [0.48, '#a8781e'], [0.56, '#5a3a10'], [0.8, '#e8c470'], [1, '#fff0c0']]);
  draw(g, 'stroke');
  // 3) 面：磨いた金（上が白く、真ん中に暗い帯、下に照り返し）
  g.fillStyle = vgrad(g, [[0, '#fffbea'], [0.18, '#f9e4a4'], [0.4, '#dcae56'], [0.49, '#8a5e20'], [0.53, '#b68838'], [0.7, '#f0d48a'], [0.87, '#fff2c6'], [1, '#c89a48']]);
  draw(g, 'fill');
  // 4) 面取り：左上の縁に光、右下の縁に影（文字の形で切り抜いて重ねる）
  const o = s * 0.024;
  const edge = (dx, dy, color, alpha) => {
    const L = layer(W, H);
    L.g.fillStyle = '#fff';
    draw(L.g, 'fill');
    L.g.globalCompositeOperation = 'destination-out';
    draw(L.g, 'fill', dx, dy);
    L.g.globalCompositeOperation = 'source-in';
    L.g.fillStyle = color;
    L.g.fillRect(0, 0, W, H);
    g.globalAlpha = alpha;
    g.drawImage(L.c, 0, 0);
    g.globalAlpha = 1;
  };
  edge(o, o * 1.3, '#fffdf2', 0.85);
  edge(-o, -o * 1.3, '#3a2006', 0.7);
  // 5) 磨き目（横の細い筋）を文字の面だけに
  const T = layer(W, H);
  const r = rng(77);
  for (let y = 0; y < H; y += Math.max(1, dpr)) {
    T.g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${(r() * 0.22).toFixed(3)})` : `rgba(0,0,0,${(r() * 0.22).toFixed(3)})`;
    T.g.fillRect(0, y, W, Math.max(1, dpr));
  }
  T.g.globalCompositeOperation = 'destination-in';
  T.g.fillStyle = '#fff';
  draw(T.g, 'fill');
  g.globalCompositeOperation = 'overlay';
  g.drawImage(T.c, 0, 0);
  g.globalCompositeOperation = 'source-over';
  // 6) きらめき（小さな十字の光を2つ）
  const glint = (gx, gy, k) => {
    const R = s * 0.2 * k;
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, R);
    gr.addColorStop(0, 'rgba(255,250,225,.95)');
    gr.addColorStop(0.2, 'rgba(255,230,160,.35)');
    gr.addColorStop(1, 'rgba(255,220,140,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gr;
    g.fillRect(gx - R, gy - R, R * 2, R * 2);
    g.fillStyle = 'rgba(255,248,220,.9)';
    g.fillRect(gx - R * 1.6, gy - s * 0.004, R * 3.2, s * 0.008);
    g.fillRect(gx - s * 0.004, gy - R * 1.1, s * 0.008, R * 2.2);
    g.globalCompositeOperation = 'source-over';
  };
  glint(xs[0] + widths[0] * 0.2, top + s * 0.14, 1);
  glint(xs[chars.length - 1] + widths[chars.length - 1] * 0.78, top + s * 0.5, 0.7);

  c.style.width = `${W / dpr}px`;
  c.style.height = `${H / dpr}px`;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  return c;
}
