// 稲妻の見た目（skillfx_d.js から分けたもの。名前と引数は前と同じ）
//   bolt 空から落ちる稲妻 / groundZap 足元から小さな雷 / zapHit 連鎖雷が当たってスパーク → 近くの敵へ雷が走る / crackle 魔法陣にイナヅマが走る
// 1本の稲妻 = 折れ線を「どこから見ても見える十字の帯」にして、色のにじむ帯（断面がやわらかい）＋白く熱い細い芯で描く。
//   空からの稲妻は、まわりに薄いもや（太い帯）も足す（high）。枝は先ほど細くなる
// 落ちた所：閃光・地面の光る輪・はじける火花（GPU の粒）。帯の断面の模様は1回だけ作る
import * as THREE from 'three';
import { glow } from '../fxkit.js';
import { isHigh } from '../quality.js';
import { glowFlash, sparks, pal, groundRing, RING_STYLE } from './area_fx.js';
import { quietly } from './core_rng.js';

const V3 = THREE.Vector3;

/** 帯の断面（横方向に v=0..1）：soft＝なめらかにぼける色の帯、core＝細く白い芯。白で描き、材質の色で塗る */
const bandTex = {};
function bandTexture(kind) {
  if (bandTex[kind]) return bandTex[kind];
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 64;
  const c = cv.getContext('2d');
  const img = c.createImageData(4, 64);
  for (let y = 0; y < 64; y++) {
    const v = (y + 0.5) / 64 - 0.5; // -0.5..0.5
    const a = kind === 'core' ? Math.exp(-((v / 0.2) ** 2)) : Math.exp(-((v / 0.3) ** 2)) * 0.85 + Math.exp(-((v / 0.1) ** 2)) * 0.15;
    for (let x = 0; x < 4; x++) {
      const o = (y * 4 + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      img.data[o + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  c.putImageData(img, 0, 0);
  const t = quietly(() => new THREE.CanvasTexture(cv));
  t.colorSpace = THREE.NoColorSpace;
  bandTex[kind] = t;
  return t;
}

/** ぎざぎざの折れ線：from → to を segs 個に分け、途中の点を amp だけ横へずらす */
function jag(from, to, segs, amp) {
  const pts = [from.clone()];
  for (let i = 1; i < segs; i++) {
    const p = from.clone().lerp(to, i / segs);
    p.x += (Math.random() - 0.5) * 2 * amp;
    p.y += (Math.random() - 0.5) * amp * 0.6;
    p.z += (Math.random() - 0.5) * 2 * amp;
    pts.push(p);
  }
  pts.push(to.clone());
  return pts;
}

/** 折れ線を、どこから見ても見える十字の帯にする（線ごとに作る。消えるときに dispose）。v＝帯の横方向 0..1、taper＝先ほど細く */
const _d = new V3();
const _s1 = new V3();
const _s2 = new V3();
function stripGeo(lines, w) {
  const pos = [];
  const uv = [];
  const quad = (a, b, wa, wb, s) => {
    pos.push(a.x - s.x * wa, a.y - s.y * wa, a.z - s.z * wa, a.x + s.x * wa, a.y + s.y * wa, a.z + s.z * wa, b.x + s.x * wb, b.y + s.y * wb, b.z + s.z * wb);
    pos.push(a.x - s.x * wa, a.y - s.y * wa, a.z - s.z * wa, b.x + s.x * wb, b.y + s.y * wb, b.z + s.z * wb, b.x - s.x * wb, b.y - s.y * wb, b.z - s.z * wb);
    uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
  };
  for (const { pts, w: lw = 1, taper = 0 } of lines) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      _d.subVectors(b, a);
      if (_d.lengthSq() < 1e-8) continue;
      _d.normalize();
      _s1.set(0, 1, 0).cross(_d);
      if (_s1.lengthSq() < 1e-4) _s1.set(1, 0, 0);
      _s1.normalize();
      _s2.crossVectors(_d, _s1).normalize();
      const wa = ((w * lw) / 2) * (1 - (taper * i) / n);
      const wb = ((w * lw) / 2) * (1 - (taper * (i + 1)) / n);
      quad(a, b, wa, wb, _s1);
      quad(a, b, wa, wb, _s2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** 稲妻の帯の色：明るすぎて白く飛ばないよう、技の色を少し濃くする */
const _c = new THREE.Color();
function deep(color) {
  _c.set(color);
  const m = Math.max(_c.r, _c.g, _c.b, 1e-3);
  return _c.setRGB((_c.r / m) ** 1.6 * m, (_c.g / m) ** 1.6 * m, (_c.b / m) ** 1.6 * m).getHex();
}

/** core：{ game, add } */
export function createBoltFx({ game, add }) {
  /** 稲妻を1本出す：lines（折れ線と太さ）を色のにじむ帯＋白い芯（＋もや）で描き、ちらつきながら消える */
  function lightning(lines, color, dur, w, core = 0xffffff, haze = false) {
    const g = new THREE.Group();
    const gOuter = stripGeo(lines, w * 1.8);
    const gCore = stripGeo(lines, w * 0.45);
    const mO = glow(deep(color), 1, bandTexture('soft'));
    const mC = glow(core, 1, bandTexture('core')); // 芯の色（闇の雷は薄紫）
    const mats = [mO, mC, gOuter, gCore];
    g.add(new THREE.Mesh(gOuter, mO), new THREE.Mesh(gCore, mC));
    let mH = null;
    if (haze && isHigh()) {
      const gHaze = stripGeo(lines.slice(0, 1), w * 5);
      mH = glow(color, 0.3, bandTexture('soft'));
      g.add(new THREE.Mesh(gHaze, mH));
      mats.push(mH, gHaze);
    }
    g.traverse((o) => {
      o.frustumCulled = false;
      o.renderOrder = 4;
    });
    add(g, dur, (k) => {
      // ぱっと光って、ちらつきながら消える（途中でもう一度光る）
      const re = k > 0.32 && k < 0.42 ? 1.25 : 1;
      const f = (1 - k) * (Math.sin(k * 70) > -0.3 ? 1 : 0.3) * re;
      mO.opacity = Math.min(1, 0.95 * f);
      mC.opacity = Math.min(1, f * 1.2);
      if (mH) mH.opacity = 0.3 * f;
    }, mats);
    return g;
  }
  function flash(x, y, z, color, size, dur) {
    glowFlash(game, x, y, z, color, size * 0.55, dur, { grow: 1.5 });
  }
  /** 地面の光る輪（落ちた所） */
  function groundFlash(x, z, r, color) {
    const ring = groundRing(color, r, RING_STYLE);
    ring.group.position.set(x, 0, z);
    add(ring.group, 0.4, (k) => {
      const e = 1 - (1 - k) * (1 - k);
      ring.set(Math.max(0.3, r * (0.3 + 0.8 * e)), (1 - k) * (1 - k), (1 - e) * 1.2, 0.7 * (1 - k));
    }, ring.mats);
  }
  const elec = (color) => pal(`elec${color}`, 0xffffff, color, deep(color));

  /** 空から稲妻が落ちる（落雷）。枝わかれつき */
  function bolt(x, z, color, size = 1, core = 0xffffff) {
    const top = new V3(x + (Math.random() - 0.5) * 3, 22, z + (Math.random() - 0.5) * 3);
    const main = jag(top, new V3(x, 0, z), 14, 0.9 * size);
    const lines = [{ pts: main, w: 1 }];
    for (let b = 0; b < 3; b++) {
      const from = main[3 + Math.floor(Math.random() * 8)];
      const to = from.clone().add(new V3((Math.random() - 0.5) * 6, -3 - Math.random() * 4, (Math.random() - 0.5) * 6));
      lines.push({ pts: jag(from, to, 5, 0.5), w: 0.5, taper: 0.8 });
    }
    // 地面で放射状に散る小さな雷
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 2 * size;
      lines.push({ pts: jag(new V3(x, 0.1, z), new V3(x + Math.sin(a) * r, 0.15, z + Math.cos(a) * r), 4, 0.35), w: 0.4, taper: 0.85 });
    }
    lightning(lines, color, 0.45, 0.5 * size, core, true);
    flash(x, 0.8, z, color, 7 * size, 0.4);
    flash(x, 0.8, z, core, 3.5 * size, 0.25);
    groundFlash(x, z, 2.6 * size, color);
    sparks(game, x, 0.3, z, color, Math.round(18 * size), { speed: 9, up: 0.6, grav: 9, life: 0.4, size: 0.055, palette: elec(color) });
  }

  /** 足元から小さな雷がはじける（雷嵐を踏んでいる敵） */
  function groundZap(x, z, color) {
    const lines = [];
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const base = new V3(x + Math.sin(a) * 0.6, 0.05, z + Math.cos(a) * 0.6);
      lines.push({ pts: jag(base, base.clone().add(new V3((Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 1.2, (Math.random() - 0.5) * 0.8)), 5, 0.3), w: i ? 0.6 : 1, taper: 0.7 });
    }
    lightning(lines, color, 0.22, 0.22);
    flash(x, 0.3, z, color, 2, 0.22);
    sparks(game, x, 0.3, z, color, 5, { speed: 6, up: 0.8, grav: 8, life: 0.3, size: 0.045, palette: elec(color) });
  }

  /** 連鎖雷が当たった：その敵の所でスパークしながら弾け、近くの敵へ雷が走る（見た目だけ。全員の画面で出す） */
  function zapHit(t, color, range = 8) {
    const y = Math.min(2.2, (t.hpY ?? 2.5) * 0.55);
    const c = new V3(t.pos.x, y, t.pos.z);
    const lines = [];
    for (let i = 0; i < 9; i++) {
      const d = new V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(1.2 + Math.random() * 1.6 + (t.radius ?? 1) * 0.5);
      lines.push({ pts: jag(c, c.clone().add(d), 4, 0.3), w: 0.5 + Math.random() * 0.5, taper: 0.8 });
    }
    lightning(lines, color, 0.32, 0.4);
    flash(c.x, c.y, c.z, color, 5.5, 0.38);
    flash(c.x, c.y, c.z, 0xffffff, 2.2, 0.2);
    sparks(game, c.x, c.y, c.z, color, 18, { speed: 10, up: 0.4, grav: 6, life: 0.35, size: 0.05, palette: elec(color) });
    // 近くの敵へ走る雷
    const others = [...(game.bosses || []), ...(game.enemies?.list || [])];
    for (const e of others) {
      if (!e || e === t || e.alive === false || e.active === false || !e.pos) continue;
      if (Math.hypot(e.pos.x - t.pos.x, e.pos.z - t.pos.z) > range) continue;
      const to = new V3(e.pos.x, Math.min(2.2, (e.hpY ?? 2.5) * 0.55), e.pos.z);
      lightning([{ pts: jag(c, to, 9, 0.5), w: 1 }], color, 0.3, 0.3);
      flash(to.x, to.y, to.z, color, 3, 0.3);
    }
  }

  /** 魔法陣にイナヅマが走る（落雷の予告・雷嵐）。z が消えるまで続く */
  const crackles = [];
  function crackle(z) {
    crackles.push({ z, cd: 0 });
  }
  function update(dt) {
    for (let i = crackles.length - 1; i >= 0; i--) {
      const c = crackles[i];
      if (c.z.t <= 0 || c.z.removed) {
        crackles.splice(i, 1);
        continue;
      }
      c.cd -= dt;
      if (c.cd > 0) continue;
      c.cd = 0.09 + Math.random() * 0.1;
      const z = c.z;
      // 輪の上の2点を、地面すれすれのぎざぎざで結ぶ
      const a = Math.random() * Math.PI * 2;
      const b = a + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 1.6);
      const r1 = z.r * (0.35 + Math.random() * 0.65);
      const r2 = z.r * (0.35 + Math.random() * 0.65);
      const p1 = new V3(z.x + Math.sin(a) * r1, 0.12, z.z + Math.cos(a) * r1);
      const p2 = new V3(z.x + Math.sin(b) * r2, 0.12, z.z + Math.cos(b) * r2);
      const pts = jag(p1, p2, 6, 0.35);
      for (const p of pts) p.y = 0.12 + Math.random() * 0.15;
      lightning([{ pts, w: 1 }], z.color, 0.14, 0.12);
    }
  }

  return { bolt, groundZap, zapHit, crackle, update, lightning };
}
