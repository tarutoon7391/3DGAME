// 背景の絵（タイトル・ステージ選択・職業選択の後ろに敷く）。外部の画像は使わず、canvas 2D でその場で描く
// ・テーマは 'title' とステージのキー（cave・castle・abyss・wilds・dusk・frost・sea・lava・space・sky・machine・hell）
// ・同じテーマ・大きさの絵は1回だけ描いてキャッシュする。乱数は種つき（毎回同じ絵になる。撮影の比較のため Math.random は使わない）
//
// 使い方（API。名前と引数は変えない）：
//   backdropEl(theme)          → <div class="rpg-bg"><canvas>…<div class="rpg-bg-veil"></div></div>（画面の最初の子に入れる。見た目は theme.css の .rpg-bg）
//   sceneCanvas(theme, w, h)   → 描いた canvas（キャッシュそのもの。DOM に入れるときは copyCanvas で写す）
//   copyCanvas(src)            → 写した新しい canvas
//   themeOfArea(area)          → エリアのキー（forest など）からテーマのキーへ
//   THEMES[theme]              → { name, en, accent, … }（色の指定。カードの帯などにも使ってよい）

/** テーマ：sky＝空の上・中・地平の色、glow＝太陽・月・光の色、ridge＝遠い順の山の色、fog＝山の間のもや、stars＝星を出すか */
export const THEMES = {
  title: { name: '魔窟の主', en: 'Lord of the Abyss', accent: '#d2ad62', sky: ['#07060f', '#2a1030', '#8e3424'], glow: '#ff9c52', ridge: ['#2c1524', '#1b0c17', '#0b0509'], fog: 'rgba(190,80,60,.22)', stars: true },
  cave: { name: '迷いの森', en: 'Forest Maze', accent: '#6fb27a', sky: ['#081612', '#17392c', '#6e9e7c'], glow: '#eaf4c6', ridge: ['#1a3a2a', '#10261b', '#07130d'], fog: 'rgba(160,210,175,.16)' },
  castle: { name: '冥王の城', en: 'Castle of the Netherlord', accent: '#a17ad8', sky: ['#06051a', '#1f1038', '#542552'], glow: '#d9a8ff', ridge: ['#25163a', '#170d26', '#0a0612'], fog: 'rgba(150,100,200,.18)', stars: true },
  abyss: { name: '深淵の回廊', en: 'Corridor of the Abyss', accent: '#4f8ccc', sky: ['#02050c', '#0a1830', '#1c3a58'], glow: '#86d4ff', ridge: ['#13263c', '#0b1828', '#050b14'], fog: 'rgba(90,150,210,.16)', stars: true },
  wilds: { name: '竜の高原', en: 'Dragon Highlands', accent: '#d48f3e', sky: ['#24466e', '#6e9cc2', '#efd59e'], glow: '#fff2c6', ridge: ['#6a7d88', '#3d4f45', '#1c2a1e'], fog: 'rgba(255,236,200,.22)' },
  dusk: { name: '黄昏の古戦場', en: 'Twilight Battlefield', accent: '#e06a3e', sky: ['#160c26', '#702846', '#f08a4c'], glow: '#ffd27e', ridge: ['#4a2236', '#2a1222', '#120810'], fog: 'rgba(255,140,90,.2)' },
  frost: { name: '星降る氷原', en: 'Starfall Tundra', accent: '#72c4ea', sky: ['#030816', '#0e2448', '#36668a'], glow: '#c4f2ff', ridge: ['#2a4a66', '#172d44', '#0a1626'], fog: 'rgba(190,230,255,.16)', stars: true },
  sea: { name: '蒼海の神殿', en: 'Temple of the Blue Deep', accent: '#2eaabc', sky: ['#010d14', '#053444', '#0e6676'], glow: '#9cf4ff', ridge: ['#0a3a48', '#06242e', '#03141a'], fog: 'rgba(120,220,240,.16)' },
  lava: { name: '灼熱の火山', en: 'Scorching Volcano', accent: '#ea5a2e', sky: ['#100303', '#380b05', '#a6300d'], glow: '#ffb24c', ridge: ['#3a1208', '#220905', '#0e0402'], fog: 'rgba(255,120,50,.2)' },
  space: { name: '星海の果て', en: 'Edge of the Star Sea', accent: '#9070e6', sky: ['#010107', '#100828', '#2a1350'], glow: '#e4c6ff', ridge: ['#1a1238', '#100a24', '#060410'], fog: 'rgba(160,120,255,.14)', stars: true },
  sky: { name: '天空の城', en: 'Castle in the Sky', accent: '#5eaee4', sky: ['#2a68a6', '#7ab6e6', '#eaf6ff'], glow: '#ffffff', ridge: ['#c8dcef', '#9ab8d6', '#6d8eb0'], fog: 'rgba(255,255,255,.3)' },
  machine: { name: '機械要塞', en: 'Iron Fortress', accent: '#86a4b2', sky: ['#080c0e', '#1c282e', '#4a5a5e'], glow: '#c6f2ff', ridge: ['#2a363c', '#1a2328', '#0c1114'], fog: 'rgba(170,200,210,.14)' },
  hell: { name: '冥界', en: 'Underworld', accent: '#c82a44', sky: ['#070103', '#28050e', '#6a0e18'], glow: '#ff5a40', ridge: ['#2e0a12', '#1c050a', '#0b0204'], fog: 'rgba(220,40,50,.16)' },
};

/** エリアのキー → テーマのキー（ステージ1 の森・谷・魔窟は cave） */
export function themeOfArea(area) {
  if (area === 'forest' || area === 'canyon' || area === 'dungeon') return 'cave';
  return THEMES[area] ? area : 'title';
}

/** 種つき乱数（mulberry32） */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (str) => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** 1次元のなめらかなノイズ（0〜1）。値ノイズを何段か重ねる */
function noise1(r, octaves = 4) {
  const tables = Array.from({ length: octaves }, () => Array.from({ length: 64 }, r));
  return (x) => {
    let v = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      const t = tables[o];
      const p = x * f * 8;
      const i = Math.floor(p);
      const k = p - i;
      const s = k * k * (3 - 2 * k);
      v += amp * (t[i & 63] * (1 - s) + t[(i + 1) & 63] * s);
      amp *= 0.5;
      f *= 2.1;
    }
    return v / (1 - Math.pow(0.5, octaves));
  };
}

const cache = new Map();

/** テーマの絵を描いた canvas（キャッシュ）。w・h は描く大きさ（px） */
export function sceneCanvas(theme, w, h) {
  const T = THEMES[theme] || THEMES.title;
  w = Math.max(64, Math.round(w));
  h = Math.max(64, Math.round(h));
  const key = `${theme}|${w}|${h}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h, T, rng(hash(theme)));
  cache.set(key, c);
  return c;
}

function paint(g, w, h, T, r) {
  const horizon = h * 0.62;
  // 空
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, T.sky[0]);
  sky.addColorStop(0.55, T.sky[1]);
  sky.addColorStop(1, T.sky[2]);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // 星
  if (T.stars) {
    for (let i = 0; i < (w * h) / 2600; i++) {
      const y = r() * horizon * 0.8;
      g.globalAlpha = (0.25 + r() * 0.75) * (1 - y / horizon);
      g.fillStyle = '#fff';
      const s = r() < 0.06 ? 2 : 1;
      g.fillRect(r() * w, y, s, s);
    }
    g.globalAlpha = 1;
  }
  // 光（太陽・月）
  const gx = w * (0.3 + r() * 0.4);
  const gy = horizon * 0.72;
  g.globalCompositeOperation = 'lighter';
  const glow = g.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.55);
  glow.addColorStop(0, T.glow);
  glow.addColorStop(0.08, `${T.glow}aa`);
  glow.addColorStop(0.35, `${T.glow}22`);
  glow.addColorStop(1, `${T.glow}00`);
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // 山並み（遠い順）。間にもやを挟んで奥行きを出す
  T.ridge.forEach((col, i) => {
    const n = noise1(r, 5);
    const base = horizon + (i - 0.6) * h * 0.11;
    const amp = h * (0.16 - i * 0.03);
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const v = n(x / w + i * 0.37);
      g.lineTo(x, base - Math.pow(v, 1.6) * amp);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillStyle = col;
    g.fill();
    const fog = g.createLinearGradient(0, base - amp * 0.6, 0, base + h * 0.12);
    fog.addColorStop(0, 'rgba(0,0,0,0)');
    fog.addColorStop(1, T.fog);
    g.fillStyle = fog;
    g.fillRect(0, base - amp * 0.6, w, h * 0.2 + amp * 0.6);
  });
  // 周りを暗く
  const vig = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.7)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
}

/** canvas を写す（キャッシュの canvas は DOM に入れない） */
export function copyCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

/** 全画面の背景の要素（.rpg-bg）。画面の要素の最初の子に入れて使う */
export function backdropEl(theme, { veil = true } = {}) {
  const el = document.createElement('div');
  el.className = 'rpg-bg';
  const w = Math.min(1920, Math.max(640, window.innerWidth));
  const h = Math.round(w * (Math.max(360, window.innerHeight) / Math.max(640, window.innerWidth)));
  el.appendChild(copyCanvas(sceneCanvas(theme, w, h)));
  if (veil) {
    const v = document.createElement('div');
    v.className = 'rpg-bg-veil';
    el.appendChild(v);
  }
  return el;
}
