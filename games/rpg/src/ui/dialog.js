// 会話ウィンドウ（看板の文。自前の DOM モーダル）。開いている間はゲームが止まる
// 見た目は ui/system.css（.rpg-talk）。画面下の真ん中に出し、左下のスキル欄・右下の地図とは重ならない幅にする
// 開いている間は body.sys-modal-on（HUD を暗くし、帯・トースト・視点操作の案内を隠して、目を会話へ集める）
import { esc } from '../util.js';

/** モーダルの土台：開閉とキー入力の付け外し */
export function createModalHost(game) {
  let el = null;
  let keyFn = null;
  const host = {
    get open() { return !!el; },
    show(className, html, onKey) {
      host.close(true);
      el = document.createElement('div');
      el.className = 'rpg-modal ' + className;
      el.innerHTML = html;
      document.body.appendChild(el);
      document.body.classList.add('sys-modal-on');
      keyFn = (e) => {
        if (e.repeat) return;
        onKey?.(e);
      };
      window.addEventListener('keydown', keyFn);
      game.onModalOpen();
      return el;
    },
    close(silent = false) {
      if (!el) return;
      el.remove();
      el = null;
      document.body.classList.remove('sys-modal-on');
      window.removeEventListener('keydown', keyFn);
      keyFn = null;
      if (!silent) game.onModalClose();
    },
    get el() { return el; },
  };
  return host;
}

/** 会話の札がよける HUD（左下のスキル欄・右下の地図。HUD 担当の新しいクラス名も見る。同じ要素を2回測っても結果は同じ） */
const AVOID = ['.rpg-skills', '.rpg-map', '.hud-skills', '.hud-map'];
const TALK_MAX = 900; // 札のいちばん広い幅
const TALK_MIN = 520; // これより狭くなるなら、横に避けずに HUD の上へ持ち上げる

/**
 * 会話の札の幅と高さを決める：画面下の真ん中で、左右の HUD に届かない幅にする。
 * 足りないときは HUD の上へ持ち上げる。開くたび（1行ごと）に1回だけ測る（毎フレームは測らない）
 */
function fitTalk(el) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const cx = W / 2;
  const gap = 32; // 左右の HUD との間（詰まって見えないように）
  let half = Math.min(TALK_MAX / 2, cx - 12);
  let lift = 0;
  for (const sel of AVOID) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2 || r.bottom < H * 0.6) continue; // 出ていない・下に無い物は気にしない
    const room = r.right <= cx ? cx - r.right - gap : r.left >= cx ? r.left - cx - gap : -1;
    if (room * 2 >= TALK_MIN) half = Math.min(half, room);
    else lift = Math.max(lift, H - r.top + 26); // 上にはみ出すキーの札（Q・E・R…）の分も空ける
  }
  el.style.width = `${Math.floor(half * 2)}px`;
  if (lift) el.style.bottom = `${Math.ceil(lift)}px`;
}

export function createDialog(game, host) {
  /** 会話：lines を1行ずつ。終わったら after() */
  function talk(name, lines, after) {
    let i = 0;
    const render = () => {
      game.sound.se('talk');
      const last = i >= lines.length - 1;
      const tap = document.body.classList.contains('rpg-touch-on');
      // キーの札は「F / Space」と区切る（並べるだけだと同時に押すように読める）
      const how = tap ? '<span class="rpg-talk-how">タップで</span>' : '<span class="ui-key">F</span><span class="rpg-talk-or">/</span><span class="ui-key">Space</span>';
      const el = host.show('rpg-talk', `
        <div class="rpg-talk-name">${esc(name)}</div>
        <div class="rpg-talk-text">${esc(lines[i])}</div>
        <div class="rpg-talk-foot">
          <span class="rpg-talk-page ui-num">${lines.length > 1 ? `${i + 1}<small>/</small>${lines.length}` : ''}</span>
          <span class="rpg-talk-next">${how}<b>${last ? '閉じる' : '次へ'}</b><i aria-hidden="true"></i></span>
        </div>`, (e) => {
        if (['KeyF', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); next(); }
        else if (e.code === 'Escape') { i = lines.length - 1; next(); }
      });
      fitTalk(el);
      el.addEventListener('click', next);
    };
    const next = () => {
      if (!host.open) return; // 二重に閉じない
      i++;
      if (i >= lines.length) {
        host.close();
        after?.();
      } else render();
    };
    render();
  }

  return { talk };
}
