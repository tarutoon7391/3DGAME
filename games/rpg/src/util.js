// 汎用関数（乱数・補間・角度・時間表示）

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * ゲーム（ロジック）用の乱数 0〜1。見た目のコードが使う Math.random とは別の列にしてある。
 * ボスの技選び・敵の動き・技の散らばりなどはこれを使う（凍結のファイル）。見た目の担当が Math.random の使い方
 * （粒の数など）を変えても、ゲームの動きはずれない＝撮影の場面が同じになる（docs/visual-plan.md §4）。
 * 種は起動ごとにばらばら。撮影ツール（scripts/shots/lib.mjs）は window.__rpgSeed を先に置いて固定する
 */
export const grand = seeded(typeof window !== 'undefined' && Number.isFinite(window.__rpgSeed) ? window.__rpgSeed : Math.floor(Math.random() * 4294967296));
export const rand = (a, b) => a + grand() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));

/** a→b の最短の角度差（-π〜π） */
export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function lerpAngle(a, b, t) {
  return a + angleDiff(a, b) * t;
}

/** (fx,fz) から (tx,tz) を向くヨー角。正面ベクトルは (sin, cos) */
export function yawTo(fx, fz, tx, tz) {
  return Math.atan2(tx - fx, tz - fz);
}

export function dist2(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/** シード付き乱数（mulberry32）。同じ見た目のフィールドを毎回作るため */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 秒 → m:ss（1時間以上は h:mm:ss） */
export function fmtTime(sec) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** HTML エスケープ */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
