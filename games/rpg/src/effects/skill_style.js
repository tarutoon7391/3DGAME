// 技の色から「属性」（炎・氷・聖・毒・魔・砂ぼこり）と、粒に使う色の組（熱い→まん中→冷めた・煙）を決める
// 技の色の値は変えない（色は弾の形を選ぶキーも兼ねている）。ここで作るのは見た目に使う色だけ
import * as THREE from 'three';
import { makePalette } from './skill_particles.js';

const cache = new Map();

/** 0xRRGGBB → [色相 0..360, 彩度, 明るさ]（sRGB のまま計算） */
function hsl(hex) {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, l];
}

/** 色 → 属性の名前 */
export function themeOfColor(hex) {
  const [h, s, l] = hsl(hex);
  if (s < 0.22) return l > 0.55 ? 'holy' : 'dust';
  if (h < 48 || h >= 345) return 'fire';
  if (h < 70) return l > 0.68 ? 'holy' : 'fire';
  if (h < 165) return 'poison';
  if (h < 250) return 'ice';
  return 'arcane';
}

/**
 * 色 → 細かい属性（技の部品の味付け用。爆発の theme は変えない）
 *   fire 炎 / blood 暗い赤 / electric 雷（明るい黄） / holy 聖（白・淡い金） / ice 氷・水 / poison 毒（濃い黄緑） / nature 癒し・草（明るい緑）
 *   arcane 魔（紫・桃） / dark 闇（とても暗い色・濃い紫） / dust 砂・鉄（灰色・茶色）
 */
export function elementOfColor(hex) {
  const [h, s, l] = hsl(hex);
  if (l < 0.2 || (l < 0.33 && s > 0.3 && h >= 230 && h < 345)) return 'dark';
  if (s < 0.22) return l > 0.82 ? 'holy' : 'dust';
  if (h >= 38 && h < 70 && l >= (h < 48 ? 0.74 : 0.8)) return 'holy';
  if (h >= 48 && h < 70) return l >= 0.55 ? 'electric' : 'fire';
  if (h < 48 || h >= 345) return l < 0.42 && (h < 12 || h >= 345) ? 'blood' : 'fire';
  if (h < 165) return s > 0.9 && l < 0.6 ? 'poison' : 'nature';
  if (h < 250) return 'ice';
  return 'arcane';
}

const mixHex = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

/** 色 → { theme, el（細かい属性）, pal（粒の色の組）, hex } 。同じ色は使い回す */
export function fxStyle(hex) {
  hex = hex >>> 0;
  let st = cache.get(hex);
  if (st) return st;
  const theme = themeOfColor(hex);
  let pal;
  switch (theme) {
    case 'fire':
      pal = makePalette(mixHex(hex, 0xfff3c8, 0.8), mixHex(hex, 0xffa53a, 0.22), mixHex(hex, 0x6e0c00, 0.7), 0x231b17);
      break;
    case 'ice':
      pal = makePalette(mixHex(hex, 0xffffff, 0.8), hex, mixHex(hex, 0x0a2a6b, 0.65), mixHex(hex, 0xeaf8ff, 0.8));
      break;
    case 'holy':
      pal = makePalette(mixHex(hex, 0xffffff, 0.75), mixHex(hex, 0xffe39a, 0.3), mixHex(hex, 0xc76a00, 0.6), mixHex(hex, 0xfffbe8, 0.7));
      break;
    case 'poison':
      pal = makePalette(mixHex(hex, 0xf4ffc8, 0.7), hex, mixHex(hex, 0x143d0c, 0.65), 0x1f2b14);
      break;
    case 'arcane':
      pal = makePalette(mixHex(hex, 0xffffff, 0.72), hex, mixHex(hex, 0x22075a, 0.65), 0x1a1028);
      break;
    default: // 砂ぼこり（灰色・茶色）
      pal = makePalette(mixHex(hex, 0xffffff, 0.7), hex, mixHex(hex, 0x2e2a26, 0.6), mixHex(hex, 0x9a8f80, 0.55));
      break;
  }
  st = { theme, el: elementOfColor(hex), pal, hex };
  cache.set(hex, st);
  return st;
}

/** 決まった色の組（銃口の炎・煙・薬莢など、技の色に関係なく使うもの）。キーごとに1回だけ作る */
const fixed = new Map();
export function fixedPal(key, hot, mid, cool, smoke = cool) {
  let p = fixed.get(key);
  if (!p) fixed.set(key, (p = makePalette(hot, mid, cool, smoke)));
  return p;
}

/** 使い回しの設定オブジェクト（粒を出すたびに new しない）。reset してから値を入れて渡す */
export function scratchOpt() {
  const o = {};
  o.reset = () => {
    for (const k of KEYS) o[k] = undefined;
    return o;
  };
  return o.reset();
}
const KEYS = ['delay', 'drag', 'acc', 'rot', 'spin', 'stretch', 'alpha', 'tile', 'heat', 'occl', 'fadeIn', 'lit', 'flicker', 'pull', 'flat'];

/** 単位球の中のばらばらな向き（out に入れる）。up：上向きのかたより */
export function randDir(out, up = 0) {
  let x;
  let y;
  let z;
  let d;
  do {
    x = Math.random() * 2 - 1;
    y = Math.random() * 2 - 1;
    z = Math.random() * 2 - 1;
    d = x * x + y * y + z * z;
  } while (d > 1 || d < 1e-4);
  d = Math.sqrt(d);
  out[0] = x / d;
  out[1] = y / d + up;
  out[2] = z / d;
  return out;
}
