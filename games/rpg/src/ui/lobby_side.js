// 職業選択の右の欄の HTML（ui/lobby.js から使う。見た目は ui/lobby.css）
// ・ひとり用：挑むステージの絵と説明、なまえ、「ひとりで挑む」、ルームを作る・合言葉で参加
// ・ルームの中：合言葉（大きく・コピー）、人数・ボス HP の倍率・準備完了の数、参加者の札、準備完了／出発／ルームを出る
// 属性（data-act・data-copy、.rpg-name・.rpg-code）は lobby.js のクリック処理が読む
import { JOBS, RAID_SCALE } from '../data/jobs.js';
import { esc } from '../util.js';

/** ホストの印（王冠の形。絵文字は使わない） */
const CROWN = '<svg viewBox="0 0 20 14" aria-hidden="true"><path d="M1.2 3.6l4.5 3.7L10 .8l4.3 6.5 4.5-3.7-1.9 9.6H3.1z"/></svg>';
/** コピーの印（重なった2枚の紙） */
export const COPY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1"/><path d="M3 10.5V3a1 1 0 0 1 1-1h7.5"/></svg>';

/**
 * ひとり用（ルームに入る前）の欄
 * @param {object} o name・multi（ルームを出すか）・max（最大人数）・course（data/areas.js のコース）・theme（ui/art.js の THEMES の1つ）
 */
export function soloSideHtml({ name, multi, max, course, theme }) {
  return `<div class="ui-plate rpg-side-act">
    <figure class="rpg-dest" style="--sc:${theme.accent}">
      <div class="rpg-dest-art"></div>
      <figcaption>
        <span class="ui-over">${esc(theme.en)}</span>
        <span class="rpg-dest-label">${esc(course.label)}</span>
        <b class="rpg-dest-name">${esc(course.name)}</b>
        <span class="rpg-dest-desc">${esc(course.desc)}</span>
      </figcaption>
      <i class="rpg-dest-tag">${multi ? `1〜${max}人` : 'ひとり用'}</i>
    </figure>
    <label class="rpg-field"><span>なまえ</span><input class="rpg-name" maxlength="12" value="${esc(name)}" autocomplete="off"></label>
    <button type="button" class="rpg-b rpg-b-main rpg-go-solo" data-act="solo">ひとりで挑む</button>
    ${multi ? `<div class="rpg-or"><span>みんなで挑む（最大${max}人）</span></div>
    <button type="button" class="rpg-b rpg-b-sub" data-act="create">ルームを作る</button>
    <div class="rpg-join"><input class="rpg-code" maxlength="12" placeholder="合言葉" autocomplete="off"><button type="button" class="rpg-b rpg-b-sub no-orn" data-act="join">参加</button></div>` : ''}
  </div>`;
}

/**
 * ルームの中の欄
 * @param {object} o net・info（id → { name, job, ready }）・ready（自分の準備完了）・max・mine（自分の職業が選べない理由）・prob（ルーム全体の制限の理由）・allReady
 */
export function roomSideHtml({ net, info, ready, max, mine, prob, allReady }) {
  const players = net.players;
  const nReady = players.filter((p) => info.get(p.id)?.ready).length;
  const canGo = allReady && !prob;
  const members = players.map((p) => {
    const i = info.get(p.id) || {};
    const J = JOBS[i.job] || null;
    const host = p.id === net.room.hostId;
    const me = p.id === net.myId;
    return `<div class="rpg-mem ${i.ready ? 'ready' : ''} ${me ? 'me' : ''}" style="--c:${J?.color || '#7f7667'}">
      <span class="rpg-mem-name">${host ? `<i class="rpg-host" title="ホスト">${CROWN}</i>` : ''}<b>${esc(i.name || p.name)}</b>${me ? '<em>あなた</em>' : ''}</span>
      <span class="rpg-mem-job">${J ? esc(J.name) : '選択中…'}</span>
      ${i.ready ? '<i class="rpg-check" title="準備完了">✓</i>' : '<i class="rpg-wait" title="準備中"></i>'}
    </div>`;
  }).join('');
  return `<div class="ui-plate rpg-side-act rpg-roomp">
    <div class="rpg-room-head">
      <span class="ui-over">Room Code</span>
      <div class="rpg-room-row">
        <b class="rpg-room-code">${esc(net.room.code)}</b>
        <button type="button" class="rpg-b rpg-b-plain rpg-copy" data-copy="${esc(net.room.code)}" title="合言葉をコピー">${COPY_ICON}<span>コピー</span></button>
      </div>
      <span class="rpg-room-hint">この合言葉を仲間に伝えると、同じルームに入れます</span>
    </div>
    <div class="rpg-room-stats">
      <span><i>人数</i><b class="ui-num">${players.length}<small>/${max}</small></b></span>
      <span><i>ボス HP</i><b class="ui-num"><small>×</small>${RAID_SCALE(players.length).toFixed(2)}</b></span>
      <span class="${nReady === players.length ? 'all' : ''}"><i>準備完了</i><b class="ui-num">${nReady}<small>/${players.length}</small></b></span>
    </div>
    <div class="rpg-members ${players.length > 4 ? 'many' : ''}">${members}</div>
    ${mine ? `<div class="rpg-lobby-msg">いまの職業は選べません（${esc(mine)}）。別の職業にしてください</div>` : ''}
    <div class="rpg-room-btns">
      <button type="button" class="rpg-b ${ready ? 'rpg-b-sub' : 'rpg-b-main'}" data-act="ready" ${mine && !ready ? 'disabled' : ''}>${ready ? '準備完了を取り消す' : '準備完了'}</button>
      ${net.isHost
        ? `<button type="button" class="rpg-b rpg-b-main rpg-go ${prob ? 'warn' : ''}" data-act="go" ${canGo ? '' : 'disabled'}>${canGo ? '出発！' : prob ? `職業の制限：${esc(prob)}` : '全員の準備完了を待っています'}</button>`
        : `<div class="rpg-room-wait">${allReady ? 'ホストの「出発！」を待っています…' : '全員が準備完了するとホストが出発できます'}</div>`}
      <button type="button" class="rpg-b rpg-b-plain" data-act="leave">ルームを出る</button>
    </div>
  </div>`;
}
