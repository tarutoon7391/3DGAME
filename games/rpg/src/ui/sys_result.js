// リザルト（クリア・やられた）の自前のパネルの中身。組み立ては ui/sys_overlay.js（shared のリザルトの上に重ねる）
//   見出し：「ステージN クリア！」（大）と撃破の文（小）に分ける
//   成績：game.js が shared に渡す文（「プレイ時間 12:34（ベスト更新！）」「撃破数 42　やられた回数 1」）を読んで、
//         1行に1項目の「項目（灰）｜数字（金・右揃え）」の表にする。ベスト更新は数字の横に NEW RECORD の札、
//         クリアでやられた回数 0 なら NO DEATH の札（縁だけの控えめな札）
//   出すとき：数字を 0 から数え上げ（約 0.3 秒）、ベスト更新の札を押す（数え終わりに小さく跳ねる）
// 見た目は ui/system.css（.sys-res・.sys-st・.sys-new）
import { esc } from '../util.js';

const SP = '　'; // game.js が shared に渡す文の項目の区切り（全角の空白）
const COUNT_MS = 300; // 数え上げの長さ（撮影は出してから 0.4 秒後に撮るので、それより短く）
const COUNT_STEP = 25; // 行ごとのずれ

/** 成績の1項目を読む：「プレイ時間 12:34（ベスト更新！）」→ 数字の項目、「仲間：…」→ 文の項目。読めなければ null */
function parseStat(s) {
  const m = s.match(/^(\S+?)\s+(\d[\d:.,]*)\s*(.*)$/);
  if (m) {
    const rest = m[3].trim();
    const isNew = /ベスト更新/.test(rest);
    const best = !isNew && rest.match(/^（ベスト\s*(.+)）$/);
    return { label: m[1], num: m[2], isNew, best: best ? best[1] : '', note: isNew || best ? '' : rest };
  }
  const t = s.match(/^([^：\s]{1,6})：(.+)$/);
  return t ? { label: t[1], text: t[2] } : null;
}

/** リザルトの行 → { stats: 表の項目, notes: 説明の文 }。「。」で終わる行（やられた画面の「…からやり直す。」）と読めない行は文のまま */
function parseLines(lines) {
  const stats = [];
  const notes = [];
  for (const line of lines) {
    if (!line) continue;
    const items = /。$/.test(line) ? [] : line.split(SP).map((x) => x.trim()).filter(Boolean);
    const parsed = items.map(parseStat);
    if (parsed.length && parsed.every(Boolean)) stats.push(...parsed);
    else notes.push(line);
  }
  return { stats, notes };
}

/** 「ステージ4 クリア！ 古竜エルドラードを打ち倒した！」→ ['ステージ4 クリア！', '古竜エルドラードを打ち倒した！'] */
function splitTitle(t) {
  const m = t.match(/^(.+?[！!])\s+(.+)$/);
  return m ? [m[1], m[2]] : [t, ''];
}

function statHtml(st, clear) {
  if (st.text !== undefined) return `<div class="sys-st sys-st-text"><dt>${esc(st.label)}</dt><dd>${esc(st.text)}</dd></div>`;
  const tag = st.isNew
    ? '<em class="sys-new">New Record</em>'
    : st.best ? `<em class="sys-best">ベスト<b class="ui-num">${esc(st.best)}</b></em>`
      : st.note ? `<em class="sys-best">${esc(st.note)}</em>`
        : clear && /やられ/.test(st.label) && st.num === '0' ? '<em class="sys-new sys-new-q">No Death</em>' : ''; // 一度もやられずにクリア
  return `<div class="sys-st${st.isNew ? ' is-new' : ''}"><dt>${esc(st.label)}</dt><dd>${tag}<b class="sys-st-v ui-num">${esc(st.num)}</b></dd></div>`;
}

/**
 * リザルトのパネルの HTML
 * @param {string} title shared の見出し
 * @param {string[]} lines shared の文の行
 * @param {(b: HTMLElement, i: number) => string} btnHtml shared のボタン → 自前のボタンの HTML
 */
export function resultHtml(title, lines, btns, btnHtml) {
  const [main, sub] = splitTitle(title);
  const clear = /クリア/.test(main);
  const { stats, notes } = parseLines(lines);
  // ボタン：主（やり直す・もう一度）は1段まるごと、ほかの次点（職業を変えてやり直す など）も1段ずつ、抜ける2つ（タイトルへ・ハブへ戻る）は最後に横並び
  const exit = (b) => /タイトル|ハブ/.test(b.textContent);
  const pick = (f) => btns.map((b, i) => (f(b) ? btnHtml(b, i) : '')).join('');
  const mains = pick((b) => !b.classList.contains('sub'));
  const others = pick((b) => b.classList.contains('sub') && !exit(b));
  const exits = pick((b) => b.classList.contains('sub') && exit(b));
  return `<div class="sys-panel sys-res ${clear ? 'sys-res-clear' : 'sys-res-down'}" role="dialog" aria-modal="true" aria-label="${esc(main)}">
    ${clear ? '<i class="sys-rays" aria-hidden="true"><i></i></i>' : ''}
    <div class="sys-head"><span class="ui-over">${clear ? 'Stage Clear' : /やられ/.test(main) ? 'Defeated' : 'Result'}</span>
      <h2 class="sys-ttl ui-title">${esc(main)}</h2>${sub ? `<p class="sys-sub">${esc(sub)}</p>` : ''}</div>
    <div class="ui-rule"></div>
    ${notes.map((n) => `<p class="sys-note">${esc(n)}</p>`).join('')}
    ${stats.length ? `<dl class="sys-stats">${stats.map((st) => statHtml(st, clear)).join('')}</dl>` : ''}
    <div class="sys-btns">${mains}${others}${exits ? `<div class="sys-row">${exits}</div>` : ''}</div>
  </div>`;
}

/** 数字の文字（「12:34」「1:02:03」「42」）→ { total, fmt(v) }。数え上げられない形なら null */
function numFormat(s) {
  if (/^\d+$/.test(s)) return { total: Number(s), fmt: (v) => String(Math.round(v)) };
  if (!/^\d+(:\d{2}){1,2}$/.test(s)) return null;
  const parts = s.split(':').map(Number);
  const long = parts.length === 3;
  const total = parts.reduce((a, b) => a * 60 + b, 0);
  return {
    total,
    fmt(v) {
      const t = Math.round(v);
      const ss = String(t % 60).padStart(2, '0');
      const m = Math.floor(t / 60);
      return long ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
    },
  };
}

/**
 * 成績の数字を 0 から数え上げる（requestAnimationFrame。開いている間の約 0.3 秒だけ）。
 * 数字の幅は最後の値の幅で先に決めておく（数えている間に札や項目名が動かないように）。
 * ベスト更新の行は、数え終わったときに札を押す（.stamp）
 */
export function countUp(box) {
  const items = [];
  box.querySelectorAll('.sys-st-v').forEach((el, i) => {
    const f = numFormat(el.textContent);
    if (!f || f.total <= 0) return;
    el.style.minWidth = `${Math.ceil(el.getBoundingClientRect().width)}px`;
    items.push({ el, f, end: el.textContent, delay: i * COUNT_STEP, tag: el.parentElement.querySelector('.sys-new'), done: false });
  });
  if (!items.length) return;
  for (const it of items) it.el.textContent = it.f.fmt(0);
  const finish = (it) => {
    if (it.done) return;
    it.done = true;
    it.el.textContent = it.end;
    it.tag?.classList.add('stamp');
  };
  const t0 = performance.now();
  const tick = () => {
    if (!box.isConnected) return;
    const t = performance.now() - t0;
    let left = 0;
    for (const it of items) {
      if (it.done) continue;
      const k = (t - it.delay) / COUNT_MS;
      if (k >= 1) { finish(it); continue; }
      left++;
      const s = it.f.fmt(it.f.total * (1 - (1 - Math.max(0, k)) ** 3)); // 終わりにかけてゆっくり
      if (it.el.textContent !== s) it.el.textContent = s;
    }
    if (left) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // 保険：描画が止まっている（裏のタブなど）ときも、最後の値は必ず出す
  setTimeout(() => items.forEach(finish), COUNT_MS + COUNT_STEP * items.length + 400);
}
