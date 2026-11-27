// 画質設定（見た目改善の共通の約束。manager 管理・ワーカーは読むだけ。docs/visual-plan.md 参照）
//
// level は 'high'（きれい）か 'low'（軽い）の2段階。決まり方の優先順：
//   1. URL の ?q=low / ?q=high（撮影・fps 計測用）
//   2. セーブの settings.opts.quality（設定画面で選んだ値。設定画面に項目を足すのは W5）
//   3. 既定は 'high'
// URL で決めているときは setQuality では変わらない（撮影・計測の画質を守るため）
//
// 目標：既定 GPU のノート PC（1920x1080）で 'low' なら 60fps 以上。
// それを下回る重い見た目は、必ず isHigh() のときだけ有効にする。
// 切り替えは onQualityChange で受け取って即時に反映するのが望ましい（次のエリア読み込みからの反映でもよい）。

export const LEVELS = ['low', 'high'];

const listeners = new Set();
const fromUrl = (() => {
  try {
    const q = new URLSearchParams(location.search).get('q');
    return LEVELS.includes(q) ? q : null;
  } catch {
    return null;
  }
})();

/** いまの画質。読むだけ（変えるときは setQuality） */
export const QUALITY = { level: fromUrl || 'high', fromUrl: !!fromUrl };

/** 起動時に1回（game.js）：セーブの値を反映する。URL の指定があればそちらが優先 */
export function initQuality(saved) {
  if (!QUALITY.fromUrl && LEVELS.includes(saved)) QUALITY.level = saved;
  return QUALITY.level;
}

/** 'high' のときだけ true。重い見た目はこれで分ける */
export const isHigh = () => QUALITY.level === 'high';

/**
 * 画質を変える（設定画面で人が切り替えたときだけ。W5）。変わったら onQualityChange の登録先を呼ぶ。
 * URL の ?q= で決めているとき（撮影・fps 計測）は変えない。戻り値は変えたかどうか
 */
export function setQuality(level) {
  if (QUALITY.fromUrl || !LEVELS.includes(level) || level === QUALITY.level) return false;
  QUALITY.level = level;
  for (const fn of listeners) fn(level);
  return true;
}

/** 画質が変わったときに呼ばれる関数を登録する。戻り値を呼ぶと解除 */
export function onQualityChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
