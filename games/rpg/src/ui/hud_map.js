// HUD 右下：ミニマップ（金の縁の枠・北の印・エリア名の札）
// ・北が上。狭いエリア（迷路）は全体（枠の内側に INSET px の余白）、長いエリア（ボスの部屋が続く）は幅いっぱい（VIEW_MIN〜VIEW_MAX m）を映して、自分について動く
// ・壁・床は動かないので、エリアごとに1回だけ下絵に描く。囲いの外は岩盤と同じ「ほぼ黒に細い斜線」で埋める
//   （迷路の左右の余り・ボスの部屋の岩盤と同じ見た目。黒い帯が残らない）。0.1 秒ごとに下絵を切り抜いて、
//   （通れる床は暖かい灰で少し明るく、通れない大きな岩盤はほぼ黒に細い斜線と金の縁。迷路の細い壁は明るい線）
//   扉・結界（赤）・看板（琥珀のひし形）・雑魚（赤い点）・ボス（大きめの赤いひし形）・出口（水色の門。ゆっくり明滅）・
//   仲間（水色）・自分（白い矢印）・一人称の視野の扇を重ねる
// ・北の印（N の札）は枠の上の縁に載せ、地図はその下から（札が出口などの印を隠さない）
import { el, setText, splitName } from './hud_util.js';

const SIZE = 200; // 表示する canvas の大きさ（px）
const VIEW_M = 74; // 縦横ともこれ以下のエリア（迷路）は全体を映す（m）
const INSET = 8; // 全体を映すエリアの、枠の内側の余白（px）
const VIEW_MIN = 40; // 長いエリアは幅いっぱいに合わせる。ただし映す範囲はこれ以上（m）
const VIEW_MAX = 100; // 広いエリアでも映すのはここまで（m）
const AHEAD = 0.2; // 長いエリアでは、映す範囲の真ん中を自分よりこの割合だけ奥（北）に
const ROCK = 'rgba(14,12,11,.96)'; // 岩盤・囲いの外の地
const HATCH = 'rgba(210,173,98,.13)'; // 岩盤の斜線

/** 出口の門のまわりの光（1回だけ作る小さな下絵。毎回 shadowBlur を使わない） */
function glowSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(140,226,255,.85)');
  gr.addColorStop(0.45, 'rgba(100,200,255,.35)');
  gr.addColorStop(1, 'rgba(100,200,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return c;
}

/** 0xRRGGBB を暗く沈めた CSS の色に（床の下地。add で暖かい灰を足す） */
function tint(hex, k, a, add = 0) {
  if (typeof hex !== 'number') return `rgba(${43 + add},${38 + add},${34 + add},${a})`;
  const r = Math.round(((hex >> 16) & 255) * k + 14 + add * 1.1);
  const g = Math.round(((hex >> 8) & 255) * k + 13 + add);
  const b = Math.round((hex & 255) * k + 16 + add * 0.8);
  return `rgba(${r},${g},${b},${a})`;
}

export function createMinimap(root, game) {
  const wrap = el('rpg-map hud-map', root);
  wrap.innerHTML = `<div class="hud-map-n"><i></i><b>N</b></div><canvas width="${SIZE}" height="${SIZE}"></canvas><i class="hud-map-veil"></i><div class="hud-map-name"><span></span></div>`;
  const canvas = wrap.querySelector('canvas');
  const g2 = canvas.getContext('2d');
  const nameEl = wrap.querySelector('.hud-map-name span');
  // 下絵（エリア全体を同じ縮尺で。まわりに半画面ぶんの余白）
  const base = document.createElement('canvas');
  const b2 = base.getContext('2d');
  let baseWorld = null;
  let M = null; // 縮尺と位置 { s, pad, b, view }
  const dyn = []; // 開け閉めする当たり判定（扉）
  const glow = glowSprite();
  let fps = false;

  /** 下絵の今の範囲（clip）に、岩盤の細い斜線を引く */
  function hatch() {
    b2.strokeStyle = HATCH;
    b2.lineWidth = 1;
    b2.beginPath();
    for (let d = -base.height; d < base.width; d += 7) { b2.moveTo(d, 0); b2.lineTo(d + base.height, base.height); }
    b2.stroke();
  }

  function drawBase(w) {
    baseWorld = w;
    const b = w.def.bounds;
    const bw = b.maxX - b.minX;
    const bh = b.maxZ - b.minZ;
    const whole = Math.max(bw, bh) <= VIEW_M;
    const s = whole ? (SIZE - INSET * 2) / Math.max(bw, bh) : SIZE / Math.max(VIEW_MIN, Math.min(VIEW_MAX, bw));
    const view = SIZE / s; // 映す範囲（m）
    const pad = view / 2;
    M = { s, pad, b, view };
    base.width = Math.ceil((bw + pad * 2) * s);
    base.height = Math.ceil((bh + pad * 2) * s);
    const X = (x) => (x - b.minX + pad) * s;
    const Z = (z) => (z - b.minZ + pad) * s;
    // 囲いの外：岩盤と同じ地に細い斜線（迷路の左右の余り・ボスの部屋の外側）
    b2.fillStyle = ROCK;
    b2.fillRect(0, 0, base.width, base.height);
    hatch();
    // 床（エリアの地面の色を暗く沈め、暖かい灰を少し足す）
    b2.fillStyle = tint(w.def.ground, w.def.dark ? 0.4 : 0.3, 1, 10);
    b2.fillRect(X(b.minX), Z(b.minZ), bw * s, bh * s);
    // 方眼（8m ごと）
    b2.strokeStyle = 'rgba(236,228,211,.055)';
    b2.lineWidth = 1;
    b2.beginPath();
    for (let x = Math.ceil(b.minX / 8) * 8; x <= b.maxX; x += 8) { b2.moveTo(Math.round(X(x)) + 0.5, Z(b.minZ)); b2.lineTo(Math.round(X(x)) + 0.5, Z(b.maxZ)); }
    for (let z = Math.ceil(b.minZ / 8) * 8; z <= b.maxZ; z += 8) { b2.moveTo(X(b.minX), Math.round(Z(z)) + 0.5); b2.lineTo(X(b.maxX), Math.round(Z(z)) + 0.5); }
    b2.stroke();
    // 壁（開け閉めする扉と結界は別。毎回重ねる）
    dyn.length = 0;
    const walls = [];
    for (const c of w.colliders) {
      if (c.seal) continue;
      if ('off' in c) { dyn.push(c); continue; }
      walls.push(c);
    }
    const rect = (c, d) => [X(c.minX) + d, Z(c.minZ) + d, Math.max(1.5, (c.maxX - c.minX) * s), Math.max(1.5, (c.maxZ - c.minZ) * s)];
    const thin = (c) => Math.min((c.maxX - c.minX) * s, (c.maxZ - c.minZ) * s) < 5;
    // 影（右下に1px ずらした黒）→ 壁の面（細い壁は明るい線、大きな岩盤はほぼ黒）→ 岩盤に細い斜線 → 岩盤の金の縁
    b2.fillStyle = 'rgba(0,0,0,.6)';
    for (const c of walls) b2.fillRect(...rect(c, 1));
    for (const c of walls) {
      b2.fillStyle = thin(c) ? 'rgba(226,212,182,.9)' : ROCK;
      b2.fillRect(...rect(c, 0));
    }
    b2.save();
    b2.beginPath();
    for (const c of walls) if (!thin(c)) b2.rect(...rect(c, 0));
    b2.clip();
    hatch();
    b2.restore();
    b2.strokeStyle = 'rgba(210,173,98,.6)';
    for (const c of walls) {
      const [x, z, ww, hh] = rect(c, 0);
      if (ww < 5 || hh < 5) continue;
      b2.strokeRect(Math.round(x) + 0.5, Math.round(z) + 0.5, Math.round(ww) - 1, Math.round(hh) - 1);
    }
    // 囲いの縁（細い金）
    b2.strokeStyle = 'rgba(210,173,98,.5)';
    b2.strokeRect(Math.round(X(b.minX)) + 0.5, Math.round(Z(b.minZ)) + 0.5, Math.round(bw * s) - 1, Math.round(bh * s) - 1);
    setText(nameEl, splitName(w.def.name)[1] || w.def.name || '');
  }

  /** 出口：水色の門（2本の柱と笠木）。まわりの光と門の中の幕がゆっくり明滅する（k：0〜1） */
  function gate(x, y, k) {
    g2.globalAlpha = 0.4 + 0.6 * k;
    g2.drawImage(glow, x - 16, y - 16);
    g2.globalAlpha = 1;
    g2.fillStyle = 'rgba(0,0,0,.85)'; // 黒い縁
    g2.fillRect(x - 8, y - 8, 16, 4);
    g2.fillRect(x - 7, y - 5, 4, 12);
    g2.fillRect(x + 3, y - 5, 4, 12);
    g2.fillStyle = `rgba(170,238,255,${(0.3 + 0.4 * k).toFixed(2)})`; // 門の中の光の幕
    g2.fillRect(x - 3, y - 4, 6, 10);
    g2.fillStyle = '#9ce9ff';
    g2.fillRect(x - 7, y - 7, 14, 2); // 笠木
    g2.fillRect(x - 6, y - 5, 2, 11); // 柱
    g2.fillRect(x + 4, y - 5, 2, 11);
  }

  /** ひし形 */
  function diamond(x, y, r) {
    g2.beginPath();
    g2.moveTo(x, y - r);
    g2.lineTo(x + r, y);
    g2.lineTo(x, y + r);
    g2.lineTo(x - r, y);
    g2.closePath();
  }

  /** 向きつきの矢印（自分・仲間） */
  function arrow(x, y, yaw, fill, size) {
    g2.save();
    g2.translate(x, y);
    g2.rotate(-yaw + Math.PI);
    g2.beginPath();
    g2.moveTo(0, -size * 1.25);
    g2.lineTo(size, size);
    g2.lineTo(0, size * 0.45);
    g2.lineTo(-size, size);
    g2.closePath();
    g2.lineWidth = 2.5;
    g2.strokeStyle = 'rgba(0,0,0,.85)';
    g2.stroke();
    g2.fillStyle = fill;
    g2.fill();
    g2.restore();
  }

  /** 横の視野角（ラジアン） */
  function hfov() {
    const c = game.camera;
    return 2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect);
  }

  function update() {
    const w = game.world;
    if (!w) return;
    if (baseWorld !== w) drawBase(w);
    const me = game.me();
    const { s, pad, b, view } = M;
    // 映す範囲の中心：自分の少し先（どのエリアも北＝奥へ進む）。囲いの外へは出さない。囲いが狭ければ真ん中
    const half = view / 2;
    const cx = b.maxX - b.minX <= view ? (b.minX + b.maxX) / 2 : Math.max(b.minX + half, Math.min(b.maxX - half, me.pos.x));
    const cz = b.maxZ - b.minZ <= view ? (b.minZ + b.maxZ) / 2 : Math.max(b.minZ + half, Math.min(b.maxZ - half, me.pos.z - view * AHEAD));
    const x0 = cx - half;
    const z0 = cz - half;
    const X = (x) => (x - x0) * s;
    const Z = (z) => (z - z0) * s;
    g2.clearRect(0, 0, SIZE, SIZE);
    g2.drawImage(base, (x0 - b.minX + pad) * s, (z0 - b.minZ + pad) * s, SIZE, SIZE, 0, 0, SIZE, SIZE);
    // 閉じている扉（琥珀の細い帯）
    g2.fillStyle = '#c98a3a';
    for (const c of dyn) {
      if (c.off) continue;
      g2.fillRect(X(c.minX), Z(c.minZ) - 0.5, Math.max(2, (c.maxX - c.minX) * s), Math.max(2, (c.maxZ - c.minZ) * s + 1));
    }
    // 結界（閉じているものだけ。赤）
    for (const sl of w.extra.seals || []) {
      if (sl.open) continue;
      const c = sl.col;
      const x = X(c.minX) - 1.5;
      const z = Z(c.minZ) - 1.5;
      const ww = Math.max(4, (c.maxX - c.minX) * s + 3);
      const hh = Math.max(4, (c.maxZ - c.minZ) * s + 3);
      g2.fillStyle = 'rgba(80,6,6,.9)';
      g2.fillRect(x - 1, z - 1, ww + 2, hh + 2);
      g2.fillStyle = '#ff4b3a';
      g2.fillRect(x, z, ww, hh);
    }
    // 看板（琥珀のひし形）
    for (const it of w.interactables) {
      if (!it.active) continue;
      diamond(X(it.x), Z(it.z), 4);
      g2.fillStyle = 'rgba(0,0,0,.8)';
      g2.fill();
      diamond(X(it.x), Z(it.z), 2.8);
      g2.fillStyle = '#f2b44c';
      g2.fill();
    }
    // 雑魚（赤い点）
    g2.fillStyle = 'rgba(0,0,0,.75)';
    for (const e of game.enemies.list) if (e.alive) g2.fillRect(X(e.pos.x) - 2.5, Z(e.pos.z) - 2.5, 5, 5);
    g2.fillStyle = '#ff5a4a';
    for (const e of game.enemies.list) if (e.alive) g2.fillRect(X(e.pos.x) - 1.5, Z(e.pos.z) - 1.5, 3, 3);
    // ボス（大きめの赤いひし形。映す範囲の外なら縁に寄せて小さく＝その向きにいる）
    for (const bs of game.bosses) {
      if (!bs.alive) continue;
      let x = X(bs.pos.x);
      let z = Z(bs.pos.z);
      if (x < 0 || x > SIZE || z < 0 || z > SIZE) {
        x = Math.max(7, Math.min(SIZE - 7, x));
        z = Math.max(7, Math.min(SIZE - 7, z));
        diamond(x, z, 6);
        g2.fillStyle = 'rgba(0,0,0,.85)';
        g2.fill();
        diamond(x, z, 4.2);
        g2.fillStyle = bs.active ? '#e8382b' : '#9c2a22';
        g2.fill();
        continue;
      }
      diamond(x, z, 8);
      g2.fillStyle = 'rgba(0,0,0,.85)';
      g2.fill();
      diamond(x, z, 6.2);
      g2.fillStyle = bs.active ? '#e8382b' : '#9c2a22';
      g2.fill();
      diamond(x, z - 1.2, 2.4);
      g2.fillStyle = 'rgba(255,210,190,.85)';
      g2.fill();
    }
    // 出口（雑魚・ボスの印より上に。約 1.6 秒でゆっくり明滅）
    if (w.gates.length) {
      const k = 0.5 + 0.5 * Math.sin((performance.now() / 1000) * 4);
      for (const gt of w.gates) gate(X(gt.x), Z(gt.z), k);
    }
    // 一人称：見ている範囲（扇）
    if (fps) {
      const hv = hfov() / 2;
      const a = -me.yaw + Math.PI - Math.PI / 2;
      g2.fillStyle = 'rgba(244,236,216,.16)';
      g2.beginPath();
      g2.moveTo(X(me.pos.x), Z(me.pos.z));
      g2.arc(X(me.pos.x), Z(me.pos.z), 30, a - hv, a + hv);
      g2.closePath();
      g2.fill();
    }
    // 仲間（水色）→ 自分（白）
    for (const p of game.players) if (p !== me) arrow(X(p.pos.x), Z(p.pos.z), p.yaw, p.downed ? '#7d8b93' : '#7fd3ff', 4.6);
    arrow(X(me.pos.x), Z(me.pos.z), me.yaw, '#fffaf0', 5.4);
  }

  return {
    update,
    setFps(v) { fps = v; },
    /** エリアが変わったら下絵を描き直す */
    refresh() { baseWorld = null; },
  };
}
