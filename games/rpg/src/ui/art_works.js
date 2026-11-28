// 背景の絵の工場まわりの部品（機械要塞 art_iron.js が使う）：探照灯・遠くの工場の街並み・配管・ネオン・濡れた鉄の床・手前の鉄骨
// どれも設計の座標（1920x1080）で描く。色はここで決める（機械要塞の鉄の灰青・水色のネオン・琥珀の明かり）
import { DW, DH, rr, rgba, mix, glow, soft } from './art_kit.js';
import { poly, rect, rimFill } from './art_shapes.js';
import { gear } from './art_build.js';

export const NEON = '#62f0ff';

/** 線の並び（[[x,y],…] の配列）を今の線の設定でなぞる */
export function strokeLines(g, lines) {
  for (const pts of lines) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
}

/** 探照灯の光の帯（足し算のぼかした層）。list：[x, y, 向き, 長さ, 先の半幅, 強さ] */
export function searchlights(P, list) {
  soft(P, { f: 0.25, blur: 5, mode: 'lighter' }, (lg) => {
    for (const [x, y, ang, len, w, a] of list) {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const ex = x + ca * len;
      const ey = y + sa * len;
      // 広い帯と細い芯
      for (const [k, c0, c1, al] of [[1, '#e8fcff', '#80d4ff', a], [0.3, '#ffffff', '#d8f6ff', a * 0.9]]) {
        const gr = lg.createLinearGradient(x, y, ex, ey);
        gr.addColorStop(0, rgba(c0, al));
        gr.addColorStop(0.3, rgba(c1, al * 0.5));
        gr.addColorStop(1, rgba(c1, 0));
        lg.fillStyle = gr;
        lg.beginPath();
        lg.moveTo(x - sa * 4 * k, y + ca * 4 * k);
        lg.lineTo(ex - sa * w * k, ey + ca * w * k);
        lg.lineTo(ex + sa * w * k, ey - ca * w * k);
        lg.lineTo(x + sa * 4 * k, y - ca * 4 * k);
        lg.fill();
      }
    }
  });
}

/** 遠くの工場の街並み：工場（平屋根・のこぎり屋根）・冷却塔・細い煙突・丸いタンク。窓と赤い灯の位置を wins・reds に足す */
export function factories(p, r, { x0 = -60, x1 = DW + 60, yb, h, wins, reds }) {
  for (let x = x0; x < x1;) {
    const k = r();
    const H = rr(r, h[0], h[1]);
    if (k < 0.14) {
      // 冷却塔（腰のくびれた筒）。左の辺から上を通って右へ（poly と同じ向き）
      const w = H * 0.9;
      p.moveTo(x, yb + 2);
      p.quadraticCurveTo(x + w * 0.3, yb - H * 0.55, x + w * 0.18, yb - H);
      p.lineTo(x + w * 0.82, yb - H);
      p.quadraticCurveTo(x + w * 0.7, yb - H * 0.55, x + w, yb + 2);
      p.closePath();
      x += w + rr(r, 6, 24);
    } else if (k < 0.34) {
      // 細い煙突（てっぺんに赤い灯）と根元の建屋
      const cw = rr(r, 7, 13);
      const ch = H * rr(r, 1.5, 2.3);
      rect(p, x + 22, yb - ch, cw, ch + 2);
      rect(p, x, yb - H * 0.45, 60, H * 0.45 + 2);
      reds.push([x + 22 + cw / 2, yb - ch - 3]);
      x += 66 + rr(r, 0, 20);
    } else if (k < 0.44) {
      // 丸いタンク
      const R = H * 0.42;
      p.moveTo(x, yb + 2);
      p.lineTo(x, yb - R);
      p.arc(x + R, yb - R, R, Math.PI, 0);
      p.lineTo(x + R * 2, yb + 2);
      p.closePath();
      x += R * 2 + rr(r, 6, 20);
    } else {
      // 工場（のこぎり屋根か平屋根）と窓の列
      const w = rr(r, 50, 130);
      rect(p, x, yb - H, w, H + 2);
      if (r() < 0.45) {
        const n = Math.max(2, Math.round(w / 20));
        const sw = w / n;
        for (let i = 0; i < n; i++) poly(p, [[x + i * sw, yb - H + 1], [x + (i + 1) * sw, yb - H + 1], [x + (i + 1) * sw, yb - H - sw * 0.55]]);
      }
      for (let yy = yb - H + 10; yy < yb - 8; yy += 14) {
        for (let xx = x + 6; xx < x + w - 6; xx += 12) if (r() < 0.2) wins.push([xx, yy, 3, 4]);
      }
      x += w + rr(r, 0, 14);
    }
  }
}

/** 配管：暗い太い線＋左上の照り返し＋継ぎ手。routes：[[太さ, [[x,y],…]], …] */
export function pipes(P, routes) {
  const g = P.g;
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  for (const [w, pts] of routes) {
    g.strokeStyle = '#0a1013';
    g.lineWidth = w;
    strokeLines(g, [pts]);
    g.strokeStyle = 'rgba(120,190,215,.4)';
    g.lineWidth = Math.max(1.2, w * 0.22);
    g.save();
    g.translate(-w * 0.22, -w * 0.22);
    strokeLines(g, [pts]);
    g.restore();
    // 継ぎ手（辺ごとに2つ）
    g.fillStyle = '#1c282e';
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const hor = Math.abs(bx - ax) > Math.abs(by - ay);
      for (const t of [0.3, 0.75]) {
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        g.fillRect(x - (hor ? 3 : w * 0.7), y - (hor ? w * 0.7 : 3), hor ? 6 : w * 1.4, hor ? w * 1.4 : 6);
      }
    }
  }
}

/** ネオンの線（ぼかしたにじみ＋細い芯） */
export function neon(P, lines, color = NEON, w = 2) {
  soft(P, { f: 0.5, blur: 5, mode: 'lighter' }, (lg) => {
    lg.strokeStyle = rgba(color, 0.75);
    lg.lineWidth = w * 5;
    lg.lineCap = 'round';
    lg.lineJoin = 'round';
    strokeLines(lg, lines);
  });
  const g = P.g;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = rgba(mix(color, '#ffffff', 0.6), 0.95);
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  strokeLines(g, lines);
  g.restore();
}

/**
 * 濡れた鉄の床：奥の一点へ集まる継ぎ目・門から手前への道・映り込み（縦に流れる光）・両脇の誘導灯
 * o.top：床の奥の端、o.hz：地平、o.gate：[左, 右, 下の y]、o.glints：映り込み [[x, 幅, 色, 強さ, 長さ], …]
 */
export function deck(P, { top, hz, gate: [gx0, gx1, gy], glints }) {
  const g = P.g;
  const gr = g.createLinearGradient(0, top, 0, DH);
  gr.addColorStop(0, '#26302e');
  gr.addColorStop(0.3, '#121a1c');
  gr.addColorStop(1, '#040607');
  g.fillStyle = gr;
  g.fillRect(-20, top, DW + 40, DH - top + 20);
  const road = new Path2D();
  road.moveTo(gx0 - 4, gy);
  road.lineTo(gx1 + 4, gy);
  road.lineTo(1330, DH + 20);
  road.lineTo(590, DH + 20);
  road.closePath();
  const rg = g.createLinearGradient(0, gy, 0, DH);
  rg.addColorStop(0, 'rgba(120,220,240,.26)');
  rg.addColorStop(0.4, 'rgba(60,120,140,.1)');
  rg.addColorStop(1, 'rgba(30,60,70,.05)');
  g.fillStyle = rg;
  g.fill(road);
  // 映り込み（横に強くぼかした縦の光）
  soft(P, { fx: 1 / 8, fy: 1 / 2, blur: 3, mode: 'lighter' }, (lg) => {
    for (const [x, w, col, a, len] of glints) {
      const lgr = lg.createLinearGradient(0, gy, 0, gy + len);
      lgr.addColorStop(0, rgba(col, a));
      lgr.addColorStop(1, rgba(col, 0));
      lg.fillStyle = lgr;
      lg.fillRect(x - w / 2, gy, w, len);
    }
  });
  g.save();
  g.beginPath();
  g.rect(-20, top, DW + 40, DH - top + 20);
  g.clip();
  g.lineWidth = 2;
  const vx = (gx0 + gx1) / 2;
  for (const [col, dy] of [['rgba(0,0,0,.5)', 0], ['rgba(140,210,230,.06)', 2]]) {
    g.strokeStyle = col;
    for (let i = -16; i <= 16; i++) {
      const bx = vx + i * 150;
      const k = (top - hz) / (DH - hz);
      g.beginPath();
      g.moveTo(vx + (bx - vx) * k, top + dy);
      g.lineTo(bx, DH + dy);
      g.stroke();
    }
    for (let j = 1; j < 9; j++) {
      const y = top + (DH - top) * (j / 9) ** 1.8 + dy;
      g.beginPath();
      g.moveTo(-20, y);
      g.lineTo(DW + 20, y);
      g.stroke();
    }
  }
  g.restore();
  // 誘導灯（手前ほど大きく、間も広い）
  for (let k = 0; k < 9; k++) {
    const t = (k / 8) ** 1.7;
    const y = gy + 8 + (DH - gy) * t;
    const s = 1.4 + t * 5;
    for (const side of [-1, 1]) {
      const x = vx + side * (64 + 300 * t);
      glow(P, x, y, s * 9, NEON, 0.55);
      g.fillStyle = '#e8feff';
      g.fillRect(x - s / 2, y - s / 3, s, s * 0.66);
    }
  }
}

/** 手前の枠：左に太い配管の束と大きな歯車、右に鉄骨の塔とクレーンの腕（吊った鉄骨）。縁は真ん中の側が光る */
export function ironFrame(P, r) {
  const g = P.g;
  const L = new Path2D();
  for (const [x, w] of [[34, 74], [126, 46], [186, 26]]) {
    rect(L, x - w / 2, -20, w, DH + 40);
    for (let y = rr(r, 30, 140); y < DH; y += rr(r, 170, 260)) rect(L, x - w / 2 - 8, y, w + 16, 16);
  }
  gear(L, 250, 1020, 220, 20);
  rimFill(g, L, '#05080a', 'rgba(110,220,250,.5)', { dx: 2.5, dy: -1 });
  const R = new Path2D();
  for (const x of [1716, 1862]) rect(R, x - 9, -20, 18, DH + 40);
  for (let y = 0; y < DH; y += 124) {
    rect(R, 1716, y, 146, 10);
    for (const [ax, bx] of [[1716, 1862], [1862, 1716]]) poly(R, [[ax, y + 8], [bx, y + 124], [bx, y + 116], [ax, y]]);
  }
  // クレーンの腕（上と下の弦材と斜材）・ワイヤー・鉤・吊った鉄骨
  rect(R, 1380, 94, 480, 9);
  rect(R, 1410, 124, 450, 8);
  for (let x = 1390; x < 1850; x += 40) poly(R, [[x, 100], [x + 20, 128], [x + 26, 128], [x + 6, 100]]);
  rect(R, 1449, 130, 3, 300);
  poly(R, [[1444, 428], [1458, 428], [1462, 452], [1446, 470], [1432, 462], [1442, 456], [1450, 446]]);
  rect(R, 1384, 468, 132, 12);
  rect(R, 1380, 462, 140, 4);
  rect(R, 1380, 480, 140, 4);
  rimFill(g, R, '#05080a', 'rgba(110,220,250,.45)', { dx: -2.5, dy: -1 });
}
