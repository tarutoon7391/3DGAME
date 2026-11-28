// 背景の絵（タイトル・ステージ選択・職業選択の後ろに敷く）。外部の画像は使わず、canvas 2D でその場で描く
// ・テーマは 'title' とステージのキー（cave・castle・abyss・wilds・dusk・frost・sea・lava・space・sky・machine・hell）
// ・絵は設計の座標 1920x1080（16:9）で描き、実際の大きさには「覆う」ように合わせる（はみ出す側は切る。どこを残すかは THEMES の fy）
// ・同じテーマ・大きさの絵は1回だけ描いてキャッシュする。乱数は種つき（毎回同じ絵になる。撮影の比較のため Math.random は使わない）
// ・描き方：道具は art_kit.js（空・光）・art_air.js（雲・霧）・art_fx.js（粒・仕上げ）・art_shapes.js／art_build.js（シルエット・建物）
//   テーマごとの絵は art_title.js（＋art_citadel.js）・art_forest.js・art_land.js・art_cold.js・art_fire.js（＋art_river.js）・art_dark.js・art_far.js・art_iron.js（＋art_works.js）
//
// 使い方（API。名前と引数は変えない）：
//   backdropEl(theme)          → <div class="rpg-bg"><canvas>…<div class="rpg-bg-veil"></div></div>（画面の最初の子に入れる。見た目は theme.css の .rpg-bg）
//   sceneCanvas(theme, w, h)   → 描いた canvas（キャッシュそのもの。DOM に入れるときは copyCanvas で写す）
//   copyCanvas(src)            → 写した新しい canvas
//   themeOfArea(area)          → エリアのキー（forest など）からテーマのキーへ
//   THEMES[theme]              → { name, en, accent, … }（色の指定。カードの帯などにも使ってよい）
import { DW, DH, rng, hash, reset } from './art_kit.js';
import { bloom, vignette, grain } from './art_fx.js';
import { paintTitle } from './art_title.js';
import { FOREST } from './art_forest.js';
import { LAND } from './art_land.js';
import { COLD } from './art_cold.js';
import { FIRE } from './art_fire.js';
import { DARK } from './art_dark.js';
import { FAR } from './art_far.js';
import { IRON } from './art_iron.js';

/**
 * テーマ：name・en＝名前、accent＝飾りの色、sky＝空の上・中・地平の色、glow＝光の色、ridge＝遠い順の山の色、fog＝もや、stars＝星
 * fy＝横長に切るとき縦のどこを残すか（0＝上・1＝下）
 */
export const THEMES = {
  title: { name: '魔窟の主', en: 'Lord of the Abyss', accent: '#d2ad62', sky: ['#07060f', '#2a1030', '#8e3424'], glow: '#ff9c52', ridge: ['#2c1524', '#1b0c17', '#0b0509'], fog: 'rgba(190,80,60,.22)', stars: true, fy: 0.6 },
  cave: { name: '迷いの森', en: 'Forest Maze', accent: '#6fb27a', sky: ['#081612', '#17392c', '#6e9e7c'], glow: '#eaf4c6', ridge: ['#1a3a2a', '#10261b', '#07130d'], fog: 'rgba(160,210,175,.16)', fy: 0.55 },
  castle: { name: '冥王の城', en: 'Castle of the Netherlord', accent: '#a17ad8', sky: ['#06051a', '#1f1038', '#542552'], glow: '#d9a8ff', ridge: ['#25163a', '#170d26', '#0a0612'], fog: 'rgba(150,100,200,.18)', stars: true, fy: 0.45 },
  abyss: { name: '深淵の回廊', en: 'Corridor of the Abyss', accent: '#4f8ccc', sky: ['#02050c', '#0a1830', '#1c3a58'], glow: '#86d4ff', ridge: ['#13263c', '#0b1828', '#050b14'], fog: 'rgba(90,150,210,.16)', stars: true, fy: 0.5 },
  wilds: { name: '竜の高原', en: 'Dragon Highlands', accent: '#d48f3e', sky: ['#24466e', '#6e9cc2', '#efd59e'], glow: '#fff2c6', ridge: ['#6a7d88', '#3d4f45', '#1c2a1e'], fog: 'rgba(255,236,200,.22)', fy: 0.4 },
  dusk: { name: '黄昏の古戦場', en: 'Twilight Battlefield', accent: '#e06a3e', sky: ['#160c26', '#702846', '#f08a4c'], glow: '#ffd27e', ridge: ['#4a2236', '#2a1222', '#120810'], fog: 'rgba(255,140,90,.2)', fy: 0.55 },
  frost: { name: '星降る氷原', en: 'Starfall Tundra', accent: '#72c4ea', sky: ['#030816', '#0e2448', '#36668a'], glow: '#c4f2ff', ridge: ['#2a4a66', '#172d44', '#0a1626'], fog: 'rgba(190,230,255,.16)', stars: true, fy: 0.4 },
  sea: { name: '蒼海の神殿', en: 'Temple of the Blue Deep', accent: '#2eaabc', sky: ['#010d14', '#053444', '#0e6676'], glow: '#9cf4ff', ridge: ['#0a3a48', '#06242e', '#03141a'], fog: 'rgba(120,220,240,.16)', fy: 0.5 },
  lava: { name: '灼熱の火山', en: 'Scorching Volcano', accent: '#ea5a2e', sky: ['#100303', '#380b05', '#a6300d'], glow: '#ffb24c', ridge: ['#3a1208', '#220905', '#0e0402'], fog: 'rgba(255,120,50,.2)', fy: 0.5 },
  space: { name: '星海の果て', en: 'Edge of the Star Sea', accent: '#9070e6', sky: ['#010107', '#100828', '#2a1350'], glow: '#e4c6ff', ridge: ['#1a1238', '#100a24', '#060410'], fog: 'rgba(160,120,255,.14)', stars: true, fy: 0.45 },
  sky: { name: '天空の城', en: 'Castle in the Sky', accent: '#5eaee4', sky: ['#2a68a6', '#7ab6e6', '#eaf6ff'], glow: '#ffffff', ridge: ['#c8dcef', '#9ab8d6', '#6d8eb0'], fog: 'rgba(255,255,255,.3)', fy: 0.5 },
  machine: { name: '機械要塞', en: 'Iron Fortress', accent: '#86a4b2', sky: ['#080c0e', '#1c282e', '#4a5a5e'], glow: '#c6f2ff', ridge: ['#2a363c', '#1a2328', '#0c1114'], fog: 'rgba(170,200,210,.14)', fy: 0.5 },
  hell: { name: '冥界', en: 'Underworld', accent: '#c82a44', sky: ['#070103', '#28050e', '#6a0e18'], glow: '#ff5a40', ridge: ['#2e0a12', '#1c050a', '#0b0204'], fog: 'rgba(220,40,50,.16)', fy: 0.5 },
};

/** エリアのキー → テーマのキー（ステージ1 の森・谷・魔窟は cave） */
export function themeOfArea(area) {
  if (area === 'forest' || area === 'canyon' || area === 'dungeon') return 'cave';
  return THEMES[area] ? area : 'title';
}

/** テーマごとの描き方。戻り値は仕上げの指定 { bloom, vignette, grain } */
const PAINTERS = { title: paintTitle, ...FOREST, ...LAND, ...COLD, ...FIRE, ...DARK, ...FAR, ...IRON };

const cache = new Map();

/** テーマの絵を描いた canvas（キャッシュ）。w・h は描く大きさ（px） */
export function sceneCanvas(theme, w, h) {
  const key = PAINTERS[theme] && THEMES[theme] ? theme : 'title';
  w = Math.max(64, Math.round(w));
  h = Math.max(64, Math.round(h));
  const ck = `${key}|${w}|${h}`;
  let c = cache.get(ck);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paintScene(c, key);
  cache.set(ck, c);
  return c;
}

/** 設計の座標（16:9）の絵を、canvas を覆うように縮めて描く */
function paintScene(c, theme) {
  const w = c.width;
  const h = c.height;
  const T = THEMES[theme];
  const S = Math.max(w / DW, h / DH);
  const P = {
    c, g: c.getContext('2d'), w, h, S,
    ox: (w - DW * S) * 0.5,
    oy: (h - DH * S) * (T.fy ?? 0.5),
    r: rng(hash(theme)),
    small: S < 0.4,
    T,
    // 重さを測るときだけ（確認用のスクリプトが globalThis.__artMark を置く）。普段は何もしない
    mark: globalThis.__artMark ? (name) => globalThis.__artMark(name, c) : () => {},
  };
  reset(P);
  const post = PAINTERS[theme](P) || {};
  reset(P);
  bloom(P, post.bloom);
  P.mark('bloom');
  vignette(P, post.vignette);
  grain(P, post.grain ?? 0.05);
  P.mark('finish');
  reset(P);
}

/** 設計の座標（1920x1080 の点）を、その大きさの絵の上の位置（px）に直す（タイトルの光る所に動く飾りを重ねるため） */
export function scenePoint(theme, w, h, x, y) {
  const T = THEMES[theme] || THEMES.title;
  const S = Math.max(w / DW, h / DH);
  return { x: x * S + (w - DW * S) * 0.5, y: y * S + (h - DH * S) * (T.fy ?? 0.5), s: S };
}

/** canvas を写す（キャッシュの canvas は DOM に入れない） */
export function copyCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

/** 画面いっぱいの絵の大きさ（px）。大きくても 1920 幅まで（重さを抑える） */
export function backdropSize() {
  const vw = Math.max(320, window.innerWidth);
  const vh = Math.max(240, window.innerHeight);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const k = Math.min(dpr, 1920 / vw, 1440 / vh);
  return { w: Math.round(vw * Math.max(k, 640 / vw)), h: Math.round(vh * Math.max(k, 640 / vw)) };
}

/** 全画面の背景の要素（.rpg-bg）。画面の要素の最初の子に入れて使う */
export function backdropEl(theme, { veil = true } = {}) {
  const el = document.createElement('div');
  el.className = 'rpg-bg';
  const { w, h } = backdropSize();
  el.appendChild(copyCanvas(sceneCanvas(theme, w, h)));
  if (veil) {
    const v = document.createElement('div');
    v.className = 'rpg-bg-veil';
    el.appendChild(v);
  }
  return el;
}
