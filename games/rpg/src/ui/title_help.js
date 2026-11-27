// タイトルの「あそびかた」：操作説明の文（game.js の CONTROLS / TOUCH_CONTROLS。凍結なので文は変えない）を読みやすく並べる
// 文の形：改行で行、全角空白「　」で項目、各項目は「キー：説明」。キーは「・」で複数（例 'Q・E'）
// キーは .ui-key の札、説明は本文（かっこの中は小さな補足）。読み取れない形の行は、そのまま文で出す
import { esc } from '../util.js';

/** 「キー：説明」を読む。読めないときは null */
function parseItem(s) {
  const i = s.indexOf('：');
  if (i <= 0 || i > 14) return null;
  const key = s.slice(0, i).trim();
  const desc = s.slice(i + 1).trim();
  if (!key || !desc) return null;
  const m = desc.match(/^(.*?)（(.+)）$/);
  return { keys: key.split('・').map((k) => k.trim()).filter(Boolean), main: m ? m[1] : desc, sub: m ? m[2] : '' };
}

/** 操作説明の文 → { rows: [{ keys, main, sub }], notes: [文] } */
export function parseControls(controls) {
  const rows = [];
  const notes = [];
  for (const line of String(controls || '').split('\n')) {
    const items = line.split('　').map((t) => t.trim()).filter(Boolean);
    if (!items.length) continue;
    const parsed = items.map(parseItem);
    if (parsed.some((p) => !p)) notes.push(line.trim());
    else rows.push(...parsed);
  }
  return { rows, notes };
}

/** あそびかたの中身の HTML（表と補足の文） */
export function helpBodyHtml(controls) {
  const { rows, notes } = parseControls(controls);
  const row = (it) => `<div class="ttl-help-row">
      <span class="ttl-help-keys">${it.keys.map((k) => `<kbd class="ui-key">${esc(k)}</kbd>`).join('')}</span>
      <span class="ttl-help-desc">${esc(it.main)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
    </div>`;
  return `<div class="ttl-help-list">${rows.map(row).join('')}</div>
    ${notes.length ? `<ul class="ttl-help-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
}
