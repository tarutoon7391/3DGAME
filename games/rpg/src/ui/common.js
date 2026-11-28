// UI の画面で共通に使う小さな部品（W5 の土台）
// ・headerHtml：ステージ選択・職業選択の上の見出しの帯（左に戻るボタン、真ん中に明朝の見出し）
//   見た目は ui/theme.css の .rpg-hdr。戻るボタンは data-act="back"（menu.js・lobby.js が受け取る）
import { esc } from '../util.js';

/**
 * 見出しの帯の HTML
 * @param {string} title 見出し（明朝・金）
 * @param {string} backLabel 戻るボタンの文字
 * @param {object} [o] over：見出しの上の小さな英字（例 'SELECT CLASS'）
 */
export function headerHtml(title, backLabel, { over = '' } = {}) {
  return `<header class="rpg-hdr">
    <button type="button" class="rpg-b rpg-b-back" data-act="back"><i class="ui-back-ico" aria-hidden="true"></i>${esc(backLabel)}</button>
    <div class="rpg-hdr-title">${over ? `<span class="ui-over">${esc(over)}</span>` : ''}<h2 class="ui-title">${esc(title)}</h2></div>
    <span class="rpg-hdr-pad"></span>
  </header>`;
}
