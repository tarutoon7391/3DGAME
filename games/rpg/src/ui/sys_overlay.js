// ポーズ・リザルトの自前の表示（shared/ui.js の .g3-overlay の上に重ねる層）。初期化は ui/settings.js から1回だけ
// shared/ui.js は凍結なので、その DOM には触らない：shared のパネルは CSS で見えなくし（body.sys-ovl-on）、
// 同じ中身を自前のパネルで組み直して上に重ねる。自前のボタンは shared のボタンの click() を呼ぶだけなので、
// 「つづける」「やり直す」「ハブへ戻る」の動きは shared・game.js のまま変わらない
//   ポーズ：つづける／設定／タイトルへ／ハブへ戻る。タイトルへ・ハブへ戻るは確認をはさむ
//     （遊んでいる間は右上の「← タイトルへ」を出さない代わりにここへ置いた。押すと shared のリンク .g3-home を押す＝game.js の title()）
//   リザルト：見出しを「ステージN クリア！」（大）と撃破の文（小）に分け、成績は「項目｜数字」の表。ベスト更新は NEW RECORD の札
// 見た目は ui/system.css（.sys-*）。DOM は開いている間だけ。遊んでいる間は body の子の出入りを見るだけで何もしない
import { isPaused } from '/shared/ui.js';
import { esc } from '../util.js';

const SP = '　'; // game.js が shared に渡す文の項目の区切り（全角の空白）
/** 確認の文：[問い, 補足, 進むボタン] */
const ASK = {
  title: ['タイトルへ戻りますか？', 'いまのエリアの途中経過は失われます。', 'タイトルへ戻る'],
  hub: ['ハブへ戻りますか？', 'ゲームを終えて、ゲームの一覧へ戻ります。', 'ハブへ戻る'],
};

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

function statHtml(st) {
  if (st.text !== undefined) return `<div class="sys-st sys-st-text"><dt>${esc(st.label)}</dt><dd>${esc(st.text)}</dd></div>`;
  const tag = st.isNew
    ? '<em class="sys-new">New Record</em>'
    : st.best ? `<em class="sys-best">ベスト<b class="ui-num">${esc(st.best)}</b></em>`
      : st.note ? `<em class="sys-best">${esc(st.note)}</em>` : '';
  return `<div class="sys-st${st.isNew ? ' is-new' : ''}"><dt>${esc(st.label)}</dt><dd>${tag}<b class="sys-st-v ui-num">${esc(st.num)}</b></dd></div>`;
}

/** ボタン1つ（shared のボタンの代わり。data-i＝shared のボタンの番号） */
function proxyHtml(b, i, ask) {
  const label = b.textContent.trim();
  const hub = /ハブ/.test(label);
  const cls = !b.classList.contains('sub') ? 'rpg-b-main' : hub ? 'rpg-b-plain' : 'rpg-b-sub';
  return `<button type="button" class="rpg-b ${cls}" data-i="${i}"${ask && hub ? ' data-ask="hub"' : ''}>${esc(label)}</button>`;
}

/** ポーズの「ステージ2　冥王の城　プレイ時間 0:01（協力プレイの注意）」を、エリア名・プレイ時間・注意に分けて並べる */
function pauseInfoHtml(text) {
  if (!text || /^Esc/.test(text)) return '';
  const items = text.split(SP).map((x) => x.trim()).filter(Boolean);
  const i = items.findIndex((x) => /^プレイ時間\s/.test(x));
  if (i < 0) return `<p class="sys-note">${esc(text)}</p>`;
  const area = items.slice(0, i);
  const areaHtml = area.length > 1 ? `<small>${esc(area[0])}</small>${esc(area.slice(1).join(SP))}` : esc(area.join(''));
  const notes = items.slice(i + 1).map((n) => n.replace(/^（(.+)）$/, '$1'));
  return `<div class="sys-pz-info">${area.length ? `<span class="sys-pz-area">${areaHtml}</span><i class="sys-pz-sep" aria-hidden="true"></i>` : ''}
      <span class="sys-pz-time">プレイ時間<b class="ui-num">${esc(items[i].replace(/^プレイ時間\s*/, ''))}</b></span></div>
    ${notes.map((n) => `<p class="sys-pz-note">${esc(n)}</p>`).join('')}`;
}

function pauseHtml(title, info, btns, { touch, home }) {
  // 自前の2つ（設定・タイトルへ）は「ハブへ戻る」の前に入れる
  const list = btns.map((b, i) => proxyHtml(b, i, true));
  const hubAt = btns.findIndex((b) => /ハブ/.test(b.textContent));
  const extra = ['<button type="button" class="rpg-b rpg-b-sub" data-sys="settings">設定</button>'];
  if (home) extra.push('<button type="button" class="rpg-b rpg-b-sub" data-sys="title">タイトルへ</button>');
  list.splice(hubAt < 0 ? list.length : hubAt, 0, ...extra);
  return `<div class="sys-panel sys-pause" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sys-head"><span class="ui-over">Pause</span><h2 class="sys-ttl ui-title">${esc(title)}</h2></div>
    <div class="ui-rule"></div>
    ${pauseInfoHtml(info)}
    <div class="sys-menu">${list.join('')}</div>
    ${touch ? '' : '<p class="sys-esc"><span class="ui-key">Esc</span>でもつづけられます</p>'}
    <div class="sys-ask">
      <p class="sys-ask-q"></p><p class="sys-ask-sub"></p>
      <div class="sys-row"><button type="button" class="rpg-b rpg-b-sub" data-sys="yes"></button><button type="button" class="rpg-b rpg-b-main" data-sys="no">やめる</button></div>
    </div>
  </div>`;
}

function resultHtml(title, lines, btns) {
  const [main, sub] = splitTitle(title);
  const clear = /クリア/.test(main);
  const { stats, notes } = parseLines(lines);
  const mains = btns.map((b, i) => (b.classList.contains('sub') ? '' : proxyHtml(b, i, false))).join('');
  const subs = btns.map((b, i) => (b.classList.contains('sub') ? proxyHtml(b, i, false) : '')).join('');
  return `<div class="sys-panel sys-res ${clear ? 'sys-res-clear' : 'sys-res-down'}" role="dialog" aria-modal="true" aria-label="${esc(main)}">
    <div class="sys-head"><span class="ui-over">${clear ? 'Stage Clear' : /やられ/.test(main) ? 'Defeated' : 'Result'}</span>
      <h2 class="sys-ttl ui-title">${esc(main)}</h2>${sub ? `<p class="sys-sub">${esc(sub)}</p>` : ''}</div>
    <div class="ui-rule"></div>
    ${notes.map((n) => `<p class="sys-note">${esc(n)}</p>`).join('')}
    ${stats.length ? `<dl class="sys-stats">${stats.map(statHtml).join('')}</dl>` : ''}
    <div class="sys-btns">${mains}${subs ? `<div class="sys-row">${subs}</div>` : ''}</div>
  </div>`;
}

let started = false;

/**
 * @param {object} o openSettings()：設定を開く, touch：スマホ操作か（Esc の案内を出さない）
 */
export function initSysOverlay({ openSettings, touch = false }) {
  if (started) return;
  started = true;
  const body = document.body;
  let cur = null; // { src: shared の暗幕, root: 自前の層（扱わない暗幕なら null）, box, asking }

  function drop() {
    if (!cur) return;
    cur.root?.remove();
    cur = null;
    body.classList.remove('sys-ovl-on');
  }
  /** body の子が出入りしたとき：shared の暗幕が変わっていたら作り直す（自前の層を足したときにも呼ばれるが、同じ暗幕なら何もしない） */
  function sync() {
    const ov = body.querySelector(':scope > .g3-overlay');
    if (cur && cur.src === ov) return;
    drop();
    if (ov) build(ov);
  }

  function build(ov) {
    cur = { src: ov, root: null, box: null, asking: null };
    const panel = ov.querySelector(':scope > .g3-panel');
    const h = panel?.querySelector(':scope > h2');
    if (!h) return; // タイトル（h1）など、ポーズ・リザルト以外は shared の見た目のまま
    const btns = [...panel.querySelectorAll(':scope > .g3-btns > .g3-btn')];
    const lines = [...panel.querySelectorAll(':scope > p')].map((p) => p.textContent.trim());
    const home = !!document.querySelector('.g3-home');
    const root = document.createElement('div');
    root.className = 'sys-ovl';
    root.innerHTML = isPaused() ? pauseHtml(h.textContent.trim(), lines[0], btns, { touch, home }) : resultHtml(h.textContent.trim(), lines, btns);
    const box = root.firstElementChild;
    const ask = (kind, fn, from) => {
      const [q, sub, yes] = ASK[kind];
      box.querySelector('.sys-ask-q').textContent = q;
      box.querySelector('.sys-ask-sub').textContent = sub;
      box.querySelector('[data-sys="yes"]').textContent = yes;
      cur.asking = { fn, from };
      box.classList.add('asking');
      box.querySelector('[data-sys="no"]').focus({ preventScroll: true });
    };
    cur.unask = () => {
      const from = cur?.asking?.from;
      if (cur) cur.asking = null;
      box.classList.remove('asking');
      from?.focus({ preventScroll: true });
    };
    root.addEventListener('click', (e) => {
      const b = e.target.closest?.('button');
      if (!b) return;
      e.stopPropagation();
      const act = b.dataset.sys;
      if (b.dataset.i !== undefined) {
        const src = btns[Number(b.dataset.i)];
        if (b.dataset.ask) ask(b.dataset.ask, () => src.click(), b);
        else src.click(); // shared のボタン（閉じると暗幕が消えて、この層も sync で消える）
      } else if (act === 'settings') openSettings?.();
      else if (act === 'title') ask('title', () => document.querySelector('.g3-home')?.click(), b); // game.js が拾って title()
      else if (act === 'yes') cur?.asking?.fn();
      else if (act === 'no') cur?.unask();
    });
    cur.root = root;
    cur.box = box;
    body.appendChild(root);
    body.classList.add('sys-ovl-on');
    root.querySelector('[data-i]')?.focus({ preventScroll: true }); // shared と同じく、最初のボタンにフォーカス
  }

  // 確認の途中の Esc は確認だけを閉じる（ゲームの Esc＝ポーズを閉じるより先に受け取る）
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !cur?.asking) return;
    e.stopImmediatePropagation();
    cur.unask();
  }, true);
  new MutationObserver(sync).observe(body, { childList: true });
  sync();
}
