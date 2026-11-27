// 職業の選び直し（全滅したとき）。ゲームの上に出る札で、準備画面と同じロールごとのタブ（ui/jobgrid.js）と 3D 表示（ui/preview.js）で選ぶ
// 協力プレイでは準備画面と同じ職業の制限（data/partyrules.js）をかける
// 協力プレイ（ready を渡す）：選んだら「準備OK」。全員そろうとホストが「再開」を押せる。時間制限はない
// 見た目は ui/lobby.css（ボタンは shared の .g3-btn。theme.css で金のボタンになる）
import { JOBS } from '../data/jobs.js';
import { jobGridParts, tabOf, slotsFor } from './jobgrid.js';
import { pickBlock, partyProblem } from '../data/partyrules.js';
import { createPreview } from './preview.js';
import { esc } from '../util.js';

/**
 * @param {object} o { current, title, seconds, onPick(job), onClose(), ready }
 *   ready（協力プレイ）：{ isHost(), members() → [{ name, job, ready, me }], onReady(job, ready), onStart() }
 * @returns {{ close(): void, refresh(): void }}
 */
export function openJobPicker({ current, title = '職業を選び直す', seconds = 0, onPick, onClose, ready = null }) {
  let iAmReady = false;
  let picked = current;
  let tab = tabOf(current);
  let left = seconds;
  let closed = false;
  const el = document.createElement('div');
  el.className = 'rpg-lobby rpg-jobpick';
  document.body.appendChild(el);
  const preview = createPreview({ shift: 0.2, zoom: 1.18 }); // 舞台が低いので少し寄せる

  /** 協力プレイ：みんなの準備状態（準備OK の人は緑のチェック） */
  function readyHtml() {
    const list = ready.members();
    const n = list.filter((m) => m.ready).length;
    return `<div class="rpg-room"><div class="rpg-room-stats"><span class="${n === list.length ? 'all' : ''}"><i>準備OK</i><b class="ui-num">${n}<small>/${list.length}</small></b></span></div>
      <div class="rpg-members">${list.map((m) => `<div class="rpg-mem ${m.ready ? 'ready' : ''} ${m.me ? 'me' : ''}" style="--c:${JOBS[m.job]?.color || '#7f7667'}">
        <span class="rpg-mem-name"><b>${esc(m.name || '仲間')}</b>${m.me ? '<em>あなた</em>' : ''}</span>
        <span class="rpg-mem-job">${esc(JOBS[m.job]?.name || '')}</span>
        ${m.ready ? '<i class="rpg-check" title="準備OK">✓</i>' : '<i class="rpg-wait" title="選択中"></i>'}</div>`).join('')}</div></div>`;
  }
  /** 協力プレイ：ほかの人の職業 */
  const others = () => (ready ? ready.members().filter((m) => !m.me).map((m) => m.job).filter(Boolean) : null);
  const myBlock = () => (ready ? pickBlock(picked, others()) : null);
  const problem = () => (ready ? partyProblem(ready.members().map((m) => (m.me ? picked : m.job))) : null);
  function readyBtns() {
    const all = ready.members().every((m) => m.ready);
    const mine = myBlock();
    const prob = problem();
    return `<div class="rpg-lobby-btns">
      ${mine ? `<span class="rpg-lobby-msg">いまの職業は選べません（${esc(mine)}）。別の職業にしてください</span>` : ''}
      <button type="button" class="g3-btn ${iAmReady ? 'sub' : ''}" data-act="ready" ${mine && !iAmReady ? 'disabled' : ''}>${iAmReady ? '準備OKを取り消す' : '準備OK'}</button>
      ${ready.isHost()
        ? `<button type="button" class="g3-btn rpg-go ${prob ? 'warn' : ''}" data-act="start" ${all && !prob ? '' : 'disabled'}>${all && !prob ? '再開！（部屋の前から）' : prob ? `職業の制限：${esc(prob)}` : '全員の準備OKを待っています'}</button>`
        : `<span class="rpg-room-wait">${all ? 'ホストの「再開」を待っています…' : '全員が準備OKするとホストが再開できます'}</span>`}
    </div>`;
  }

  function render() {
    const panel = el.querySelector('.rpg-lobby-panel');
    const keep = panel ? panel.scrollTop : 0;
    const wrap = el.querySelector('.rpg-jobgrid-wrap');
    const keepGrid = wrap ? wrap.scrollTop : 0;
    const J = JOBS[picked];
    const parts = jobGridParts(picked, tab, others(), slotsFor(4)); // PC の札は4列
    el.innerHTML = `<div class="rpg-lobby-panel ui-plate">
      <header class="rpg-jp-head">
        <span class="ui-over">Choose Again</span>
        <h2 class="ui-title">${esc(title)}</h2>
        <p class="rpg-jp-now">いまの職業<b style="color:${J.color}">${esc(J.name)}</b>
        ${seconds ? `<br>あと<b class="rpg-pick-left">${Math.ceil(left)}</b>秒でやり直し（選ばなければ今の職業のまま）` : ''}</p>
      </header>
      ${ready ? readyHtml() : ''}
      <div class="rpg-jp-body">
        <div class="rpg-jp-left">${parts.tabs}<div class="rpg-jobgrid-wrap">${parts.grid}</div>${parts.note}</div>
        <div class="rpg-jp-right" style="--c:${J.color}">
          <div class="rpg-pv-stage">${parts.deco}<div class="rpg-pv-slot"></div>${parts.head}</div>
          <div class="rpg-jobsel-skills">${parts.skills}</div>
        </div>
      </div>
      ${ready ? readyBtns() : seconds ? '' : '<div class="rpg-lobby-btns"><button type="button" class="g3-btn sub" data-act="cancel">やめる</button><button type="button" class="g3-btn" data-act="ok">この職業でやり直す</button></div>'}
    </div>`;
    preview.setJob(picked);
    preview.attach(el.querySelector('.rpg-pv-slot'));
    el.querySelector('.rpg-lobby-panel').scrollTop = keep;
    el.querySelector('.rpg-jobgrid-wrap').scrollTop = keepGrid;
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = Number(t.dataset.tab);
      render();
      return;
    }
    const card = e.target.closest('[data-job]');
    if (card) {
      if (card.dataset.block) return; // 協力プレイの制限で選べない
      picked = card.dataset.job;
      onPick?.(picked, false);
      if (ready) ready.onReady(picked, iAmReady); // 職業を変えたことも伝える
      render();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (ready && act === 'ready') {
      if (!iAmReady && myBlock()) return;
      iAmReady = !iAmReady;
      ready.onReady(picked, iAmReady);
      render();
      return;
    }
    if (ready && act === 'start') {
      if (ready.isHost() && ready.members().every((m) => m.ready) && !problem()) ready.onStart();
      return;
    }
    if (act === 'ok') {
      onPick?.(picked, true); // 先に決定を伝える（閉じたときの「やめた」扱いにならないように）
      close();
    } else if (act === 'cancel') close();
  });

  let timer = null;
  if (seconds) {
    timer = setInterval(() => {
      left -= 0.25;
      const t = el.querySelector('.rpg-pick-left');
      if (t) t.textContent = String(Math.max(0, Math.ceil(left)));
      if (left <= 0) close();
    }, 250);
  }

  function close() {
    if (closed) return;
    closed = true;
    if (timer) clearInterval(timer);
    preview.destroy();
    el.remove();
    onClose?.();
  }

  render();
  /** 仲間の職業が届いたとき：かぶっていたら自分の準備OKは取り消す */
  function refresh() {
    if (closed) return;
    if (ready && iAmReady && myBlock()) {
      iAmReady = false;
      ready.onReady(picked, false);
      return; // onReady から refresh がもう一度呼ばれる
    }
    render();
  }
  return { close, refresh };
}
