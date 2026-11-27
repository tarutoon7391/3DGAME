// 敵の攻撃の見た目：テーマ（炎・氷・冥界…）に合わせた弾の形・衝撃波・着地の衝撃・壁とドーナツの飾り
// 当たり判定には関わらない（見た目だけ）。数値とテーマの割り当ては src/data/enemyfx.js
// 輪の材質は src/effects/wave_*.js、壁は effects/boss_wall.js、ドーナツは effects/boss_donut.js、火の粉は effects/boss_embers.js
import * as THREE from 'three';
import { BOSSES, ENEMIES } from './data/enemies.js';
import { BOSS_THEME, ENEMY_THEME, THEMES, NOVA, IMPACT } from './data/enemyfx.js';
import { onQualityChange } from './quality.js';
import { createWaveFx } from './effects/wave_ring.js';
import { createEmbers } from './effects/boss_embers.js';
import { createWallFx } from './effects/boss_wall.js';
import { createDonutFx } from './effects/boss_donut.js';

// ---------------- テーマを決める ----------------
/** obj の中の color・shotColor をすべて集める */
function collectColors(obj, out = new Set()) {
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    if ((k === 'color' || k === 'shotColor') && typeof v === 'number') out.add(v);
    else if (typeof v === 'object') collectColors(v, out);
  }
  return out;
}
const PALETTE = {}; // ボス → その技の色
for (const key of Object.keys(BOSSES)) PALETTE[key] = collectColors(BOSSES[key]);
const FALLBACK = new Map(); // 色 → テーマ（今いるボスで決まらないとき）
for (const [k, th] of Object.entries(ENEMY_THEME)) if (ENEMIES[k]?.shotColor !== undefined) FALLBACK.set(ENEMIES[k].shotColor, th);
for (const [key, cols] of Object.entries(PALETTE)) for (const c of cols) if (!FALLBACK.has(c)) FALLBACK.set(c, BOSS_THEME[key] || 'default');

/** 色の系統：はっきりした赤橙〜橙（炎の色）なら 'fire'。それ以外は null */
const HSL = { h: 0, s: 0, l: 0 };
const TMPC = new THREE.Color();
export function colorFamily(color) {
  TMPC.setHex(color).getHSL(HSL, THREE.SRGBColorSpace);
  const h = HSL.h * 360;
  if (h >= 4 && h <= 36 && HSL.s >= 0.75 && HSL.l >= 0.38 && HSL.l <= 0.7) return 'fire';
  return null;
}
/** 炎の色でも炎の見た目にしないテーマ（もともと赤い・炎に近いテーマ） */
const WARM = new Set(['fire', 'demon', 'blood', 'dark']);

export function createEnemyFx(game) {
  const root = new THREE.Group();
  game.scene.add(root);
  const embers = createEmbers(game);
  const waveFx = createWaveFx(root, embers);
  const waves = new Set(); // 衝撃波・衝撃の handle
  const wallFx = createWallFx(game, embers, (c) => themeFor(c, true));
  const donutFx = createDonutFx(game, embers);
  let time = 0;
  let world = null;
  onQualityChange(() => waveFx.drop());

  /** 色からテーマ。今いるボスの技の色なら、そのボスのテーマ */
  function themeOf(color) {
    for (const b of game.bosses || []) if (PALETTE[b.key]?.has(color)) return BOSS_THEME[b.key] || 'default';
    return FALLBACK.get(color) || 'default';
  }
  /** 壁など「炎の色なら炎」のもの：ボスのテーマが炎に近くなければ、色の系統で炎にする */
  function themeFor(color, byFamily) {
    const th = themeOf(color);
    if (byFamily && !WARM.has(th) && colorFamily(color) === 'fire') return 'fire';
    return th;
  }

  function clear() {
    for (const h of waves) h.kill();
    waves.clear();
    wallFx.clear();
    donutFx.clear();
    embers.clear();
  }

  return {
    themeOf,
    embers, // ボス技の見た目（bossvfx.js）も同じ火の粉を使う

    /** 敵の弾の形と大きさの倍率 */
    shotLook(color) {
      const T = THEMES[themeOf(color)] || THEMES.default;
      return { look: T.shot, scale: T.shotScale };
    },

    /** 衝撃波（boss.js の spawnNova から）。set(r, width) を毎フレーム、remove() で消す（そのあと少しだけ広がりながら薄れる） */
    nova(x, z, color) {
      const T = THEMES[themeOf(color)] || THEMES.default;
      const w = waveFx.make(x, z, color, T);
      let fade = -1;
      let width = 0.5;
      const h = {
        set(r, wd) {
          if (fade >= 0) return;
          width = wd;
          w.set(r, wd, 1);
        },
        remove() {
          if (fade < 0) fade = 0;
        },
        tick(dt) {
          w.tick(dt);
          if (fade < 0) return;
          fade += dt;
          const k = fade / NOVA.fade;
          if (k >= 1) h.kill();
          else w.set(w.r + Math.max(0, w.speed) * dt, width * (1 + k * 0.6), (1 - k) * (1 - k * 0.5));
        },
        kill() {
          w.release();
          waves.delete(h);
        },
      };
      waves.add(h);
      w.set(0.5, 0.5, 1);
      return h;
    },

    /** 着地・地割れ・火柱・爆発の衝撃：半径 r まで一気に広がって消える（見た目だけ）。theme を渡すとそのテーマ（味方の技は 'default'） */
    impact(x, z, r, color, theme = null) {
      const th = theme || themeOf(color);
      const T = THEMES[th] || THEMES.default;
      const w = waveFx.make(x, z, color, T, { impact: r });
      const width = Math.max(0.3, r * 0.1);
      let t = 0;
      const h = {
        tick(dt) {
          t += dt;
          w.tick(dt);
          const k = Math.min(1, t / IMPACT.time);
          const e = 1 - (1 - k) * (1 - k) * (1 - k);
          const alpha = t < IMPACT.time ? 1 : Math.max(0, 1 - (t - IMPACT.time) / IMPACT.fade);
          w.set(Math.max(0.3, r * IMPACT.over * e), width * (1 + 0.5 * k), alpha * (2 - alpha));
          if (alpha <= 0) h.kill();
        },
        remove() {
          h.kill();
        },
        kill() {
          w.release();
          waves.delete(h);
        },
      };
      waves.add(h);
      if (th === 'fire') embers.rise(x, 0.25, z, Math.round(6 + r * 5), { spread: r * 0.5, up: 3.2, out: r * 1.1, life: 0.9, size: 0.08 });
      h.tick(0);
    },

    /** 炎の壁など（hazards.js の wall から）：炎の幕（色の系統が炎なら炎）。壁の材質は隠して、こちらの幕を wl.group に足す */
    dressWall(wl) {
      wallFx.dress(wl);
    },

    /** ドーナツ型の範囲（hazards.js の donut から）：外の縁の炎・外へ流れる模様・安全な内側の縁の光 */
    dressDonut(entry) {
      const n = nearestTheme(entry);
      donutFx.dress(entry, n.theme, n.color);
    },

    update(dt) {
      if (game.world !== world) {
        // エリアが変わった：残っている見た目はすぐ消す（area.js からは clear が呼ばれないため）
        world = game.world;
        clear();
      }
      time += dt;
      for (const h of waves) h.tick(dt);
      wallFx.update(dt, time);
      donutFx.update(dt, time);
      embers.update(dt);
    },

    clear,
  };

  /** ドーナツ（色を持たない）のテーマ：いちばん近いボスのテーマ */
  function nearestTheme(entry) {
    let best = null;
    let bd = Infinity;
    for (const b of game.bosses || []) {
      const d = Math.hypot(b.pos.x - entry.x, b.pos.z - entry.z);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    const th = best ? BOSS_THEME[best.key] : null;
    return { theme: th || 'default', color: best ? bossColor(best) : 0xff3d00 };
  }
}

/** ドーナツを出したボスの技の色（今の技 → ドーナツの技 → 技の色のどれか → 赤） */
function bossColor(b) {
  const P = BOSSES[b.key]?.patterns || {};
  const c = P[b.pattern]?.color ?? P.donut?.color;
  if (typeof c === 'number') return c;
  for (const x of PALETTE[b.key] || []) return x;
  return 0xff3d00;
}
