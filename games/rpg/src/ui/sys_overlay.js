// ポーズ・リザルトの自前の表示（shared/ui.js の .g3-overlay の上に重ねる層）。初期化は ui/settings.js から1回だけ
// shared/ui.js は凍結なので、その DOM には触らない：shared のパネルは CSS で見えなくし（body.sys-ovl-on）、
// 同じ中身を自前のパネルで組み直して上に重ねる。自前のボタンは shared のボタンの click() を呼ぶだけなので、
// 「つづける」「やり直す」「ハブへ戻る」の動きは shared・game.js のまま変わらない
//   ポーズ：つづける／設定／操作説明／タイトルへ／ハブへ戻る。タイトルへ・ハブへ戻るは確認をはさむ
//     （遊んでいる間は右上の「← タイトルへ」を出さない代わりにここへ置いた。押すと shared のリンク .g3-home を押す＝game.js の title()）
//     操作説明は、タイトルの「あそびかた」と同じ表（game.js の操作説明の文から ui/title_help.js が作った物）を、
//     タイトルが出ている間に写しておいて出す（文は game.js の中にしか無いため）。写せていなければボタンを出さない
//   リザルト：中身は ui/sys_result.js（大見出し＋副題・項目｜数字の表・NEW RECORD の札・数え上げ）
// 見た目は ui/system.css（.sys-*）。DOM は開いている間だけ。遊んでいる間は body の子の出入りを見るだけで何もしない
import { isPaused } from '/shared/ui.js';
import { esc } from '../util.js';
import { resultHtml, countUp } from './sys_result.js';

const SP = '　'; // game.js が shared に渡す文の項目の区切り（全角の空白）
/** 確認の文：[問い, 補足（ひとり）, 補足（協力プレイ）, 進むボタン]。ひとりのときは進み具合が残り、タイトルの「つづきから」で再開できる。\n で改行 */
const ASK = {
  title: ['タイトルへ戻りますか？', '進み具合は残ります。\n「つづきから」で、このエリアから再開できます。', '協力プレイの部屋から抜けて、タイトルへ戻ります。', 'タイトルへ戻る'],
  hub: ['ハブへ戻りますか？', 'ゲームを終えて、ゲームの一覧へ戻ります。\n進み具合は残ります（「つづきから」で再開）。', '協力プレイの部屋から抜けて、ゲームの一覧へ戻ります。', 'ハブへ戻る'],
};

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

function pauseHtml(title, info, btns, { touch, home, help }) {
  // 自前のボタン（設定・操作説明・タイトルへ）は「ハブへ戻る」の前に入れる
  const list = btns.map((b, i) => proxyHtml(b, i, true));
  const hubAt = btns.findIndex((b) => /ハブ/.test(b.textContent));
  const extra = ['<button type="button" class="rpg-b rpg-b-sub" data-sys="settings">設定</button>'];
  if (help) extra.push('<button type="button" class="rpg-b rpg-b-sub" data-sys="help">操作説明</button>');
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
    ${help ? `<div class="sys-help">${help}
      <div class="sys-help-foot"><button type="button" class="rpg-b rpg-b-main" data-sys="back">もどる</button>${touch ? '' : '<span class="sys-esc"><span class="ui-key">Esc</span>でもどる</span>'}</div></div>` : ''}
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
  let cur = null; // { src: shared の暗幕, root: 自前の層（扱わない暗幕なら null）, mode: null | 'ask' | 'help', back() }
  let helpHtml = ''; // タイトルの「あそびかた」の表（写し）

  function drop() {
    if (!cur) return;
    cur.root?.remove();
    cur = null;
    body.classList.remove('sys-ovl-on');
  }
  /** body の子が出入りしたとき：タイトルの表を写す・shared の暗幕が変わっていたら作り直す（同じ暗幕なら何もしない） */
  function sync() {
    const list = body.querySelector(':scope > .rpg-title .ttl-help-list');
    if (list) helpHtml = list.outerHTML + (list.parentElement.querySelector(':scope > .ttl-help-notes')?.outerHTML || '');
    const ov = body.querySelector(':scope > .g3-overlay');
    if (cur && cur.src === ov) return;
    drop();
    if (ov) build(ov);
  }

  function build(ov) {
    cur = { src: ov, root: null, mode: null, back: null };
    const panel = ov.querySelector(':scope > .g3-panel');
    const h = panel?.querySelector(':scope > h2');
    if (!h) return; // タイトル（h1）など、ポーズ・リザルト以外は shared の見た目のまま
    const btns = [...panel.querySelectorAll(':scope > .g3-btns > .g3-btn')];
    const lines = [...panel.querySelectorAll(':scope > p')].map((p) => p.textContent.trim());
    const paused = isPaused();
    const home = !!document.querySelector('.g3-home');
    const root = document.createElement('div');
    root.className = 'sys-ovl';
    root.innerHTML = paused
      ? pauseHtml(h.textContent.trim(), lines[0], btns, { touch, home, help: helpHtml })
      : resultHtml(h.textContent.trim(), lines, btns, (b, i) => proxyHtml(b, i, false));
    const box = root.firstElementChild;
    const over = box.querySelector('.sys-head .ui-over');
    const ttl = box.querySelector('.sys-ttl');
    const head = [over.textContent, ttl.textContent];
    /** 確認・操作説明に切り替える（from：戻ったときにフォーカスを返すボタン） */
    const enter = (mode, from, focus) => {
      cur.mode = mode;
      box.classList.add(mode === 'ask' ? 'asking' : 'helping');
      cur.back = () => {
        cur.mode = null;
        box.classList.remove('asking', 'helping');
        over.textContent = head[0];
        ttl.textContent = head[1];
        from?.focus({ preventScroll: true });
      };
      box.querySelector(focus)?.focus({ preventScroll: true });
    };
    const coop = paused && /協力プレイ/.test(lines[0] || ''); // ポーズの文に協力プレイの注意が入っている
    const ask = (kind, fn, from) => {
      const [q, solo, multi, yes] = ASK[kind];
      box.querySelector('.sys-ask-q').textContent = q;
      box.querySelector('.sys-ask-sub').textContent = coop ? multi : solo;
      box.querySelector('[data-sys="yes"]').textContent = yes;
      cur.yes = fn;
      enter('ask', from, '[data-sys="no"]');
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
      else if (act === 'help') {
        over.textContent = 'How to Play';
        ttl.textContent = '操作説明';
        enter('help', b, '[data-sys="back"]');
      } else if (act === 'title') ask('title', () => document.querySelector('.g3-home')?.click(), b); // game.js が拾って title()
      else if (act === 'yes') cur?.yes?.();
      else if (act === 'no' || act === 'back') cur?.back?.();
    });
    cur.root = root;
    body.appendChild(root);
    body.classList.add('sys-ovl-on');
    root.querySelector('[data-i]')?.focus({ preventScroll: true }); // shared と同じく、最初のボタンにフォーカス
    if (!paused) countUp(box);
  }

  // 確認・操作説明の途中の Esc は、それだけを閉じてメニューへ戻る（ゲームの Esc＝ポーズを閉じるより先に受け取る）
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !cur?.mode) return;
    e.stopImmediatePropagation();
    cur.back?.();
  }, true);
  new MutationObserver(sync).observe(body, { childList: true });
  sync();
}
