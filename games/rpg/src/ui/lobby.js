// 職業選択（タイトル → ステージ選択 → ここ）：左に職業の一覧、右に説明と「ひとりで挑む」／ルームを作る・合言葉で参加
// ルームの中では参加者・職業・準備完了の一覧を見せ、全員が「準備完了」を押すとホストが「出発！」できる
// 職業はロールごとのタブに分けて（ui/jobgrid.js）並べる。ルームでは職業の制限（data/partyrules.js）をかける。ステージ1 はひとり用（multi=false）なのでルームは出さない
import { createNet } from '/shared/net.js';
import { JOBS, MAX_RAID_PLAYERS, RAID_SCALE } from '../data/jobs.js';
import { jobGridParts, tabOf } from './jobgrid.js';
import { pickBlock, partyProblem } from '../data/partyrules.js';
import { fillPixelText } from './menu.js';
import { headerHtml } from './common.js';
import { installTextures } from './pixelart.js';
import { esc } from '../util.js';
import { getChat, mountLobby } from './chat.js';

const MAX_PLAYERS = MAX_RAID_PLAYERS;
const JOBS_COUNT = Object.keys(JOBS).length;

/**
 * @param {object} o
 *   settings: セーブの settings（name・job を読み書き）, save(): 設定を保存
 *   onSolo({job,name}), onStart({net, roster, step, area}), onBack()
 *   area: 挑むエリア（castle / abyss）。headingOf(area)：そのエリアの見出し
 *   ルームは作った人（ホスト）のステージのもの。別のステージの準備画面から合言葉で入ると、ホストのステージに切り替わる
 */
export function openLobby({ settings, save, onSolo, onStart, onBack, area = 'castle', heading = 'ステージ2　冥王の城', headingOf = null, multi = true, backLabel = 'ステージ' }) {
  let job = JOBS[settings.job] ? settings.job : 'swordsman';
  let tab = tabOf(job);
  let name = settings.name || `ぼうけんしゃ${Math.floor(Math.random() * 900 + 100)}`;
  let ready = false;
  let net = null;
  const info = new Map(); // id → { name, job, ready }（ルーム内の職業と準備完了）
  const offs = [];
  let closed = false;
  let msg = '';
  let chat = null; // ルームのチャット（ui/chat.js）
  let chatView = null;

  installTextures();
  const el = document.createElement('div');
  el.className = 'rpg-scr rpg-jobsel';
  document.body.appendChild(el);
  document.body.classList.add('rpg-menu-on');

  const allReady = () => !!net?.room && net.players.every((p) => info.get(p.id)?.ready);
  /** ルームのほかの人の職業（まだ届いていない人は数えない） */
  const othersJobs = () => (net?.room ? net.players.filter((p) => p.id !== net.myId).map((p) => info.get(p.id)?.job).filter(Boolean) : null);
  /** いまの自分の職業が制限にかかっているか（同時に選んだときなど） */
  const myBlock = () => (net?.room ? pickBlock(job, othersJobs()) : null);
  /** ルーム全員の職業が制限を守っているか */
  const roomProblem = () => (net?.room ? partyProblem(net.players.map((p) => info.get(p.id)?.job)) : null);
  // 自分の職業・準備完了を配る。ホストはルームのステージ（area）も一緒に配る
  const announce = () => {
    info.set(net.myId, { name, job, ready });
    net.send('lobby', { name, job, ready, area: net.isHost ? area : undefined });
  };
  /** ホストのステージに合わせる（ステージ2 の画面からステージ3 のルームに入った、など） */
  function matchHostArea(hostArea) {
    if (!hostArea || hostArea === area) return;
    area = hostArea;
    heading = headingOf?.(area) || heading;
    msg = `このルームは「${heading}」です。ステージをホストに合わせました`;
  }

  function render() {
    if (closed) return;
    const inRoom = net?.room;
    // 職業欄・説明・右の欄はスクロール位置を残して描き直す
    const keep = [...el.querySelectorAll('[data-keep]')].map((n) => n.scrollTop);
    const parts = jobGridParts(job, tab, othersJobs());
    let side;
    if (!inRoom) {
      side = `<div class="rpg-sheet rpg-side-act">
          <label class="rpg-field">なまえ<input class="rpg-name" maxlength="12" value="${esc(name)}"></label>
          <button type="button" class="rpg-b rpg-b-main" data-act="solo">ひとりで挑む</button>
          ${multi ? `<div class="rpg-or">— みんなで挑む（最大${MAX_PLAYERS}人） —</div>
          <button type="button" class="rpg-b rpg-b-sub" data-act="create">ルームを作る</button>
          <div class="rpg-join"><input class="rpg-code" maxlength="12" placeholder="合言葉"><button type="button" class="rpg-b rpg-b-sub" data-act="join">参加</button></div>` : ''}
        </div>`;
    } else {
      // 参加者は小さな札で並べる（8人でも高さを取らない）。準備完了の人には緑のチェック
      const members = net.players.map((p) => {
        const i = info.get(p.id) || {};
        const J = JOBS[i.job] || null;
        return `<span class="rpg-mem ${i.ready ? 'ready' : ''}">${p.id === net.room.hostId ? '👑' : ''}<b>${esc(i.name || p.name)}</b>${p.id === net.myId ? '（あなた）' : ''}
          <span style="color:${J?.color || '#9fb1c2'}">${J ? esc(J.name) : '選択中…'}</span>${i.ready ? '<i class="rpg-check">✔</i>' : ''}</span>`;
      }).join('');
      const nReady = net.players.filter((p) => info.get(p.id)?.ready).length;
      const mine = myBlock();
      const prob = roomProblem();
      const canGo = allReady() && !prob;
      side = `<div class="rpg-sheet rpg-side-act">
          <div class="rpg-room-head">合言葉 <b class="rpg-room-code">${esc(net.room.code)}</b><button type="button" class="rpg-b rpg-b-plain rpg-copy" data-copy="${esc(net.room.code)}" title="合言葉をコピー">📋 コピー</button></div>
          <div class="rpg-small">${net.players.length}/${MAX_PLAYERS} 人・ボス HP ×${RAID_SCALE(net.players.length).toFixed(2)}・準備完了 ${nReady}/${net.players.length}</div>
          <div class="rpg-members">${members}</div>
          ${mine ? `<div class="rpg-lobby-msg">いまの職業は選べません（${esc(mine)}）。別の職業にしてください</div>` : ''}
          <button type="button" class="rpg-b ${ready ? 'rpg-b-sub' : 'rpg-b-main'}" data-act="ready" ${mine && !ready ? 'disabled' : ''}>${ready ? '準備完了を取り消す' : '準備完了'}</button>
          ${net.isHost
            ? `<button type="button" class="rpg-b rpg-b-main" data-act="go" ${canGo ? '' : 'disabled'}>${canGo ? '出発！' : prob ? `職業の制限：${esc(prob)}` : '全員の準備完了を待っています'}</button>`
            : `<div class="rpg-small">${allReady() ? 'ホストの「出発！」を待っています…' : '全員が準備完了するとホストが出発できます'}</div>`}
          <button type="button" class="rpg-b rpg-b-plain" data-act="leave">ルームを出る</button>
        </div>`;
    }
    el.innerHTML = `${headerHtml(heading, inRoom ? 'ルームを出る' : backLabel)}
      <main class="rpg-jobsel-body">
        <section class="rpg-jobsel-left">
          <div class="rpg-sec-title">職業をえらぶ <span class="rpg-small">（全${JOBS_COUNT}職）</span></div>
          ${parts.tabs}
          <div class="rpg-jobgrid-wrap" data-keep>${parts.grid}</div>
        </section>
        <section class="rpg-jobsel-right" data-keep>
          ${msg ? `<p class="rpg-lobby-msg">${esc(msg)}</p>` : ''}
          ${inRoom ? '<div class="rpg-chat-slot"></div>' : ''}
          ${parts.info}
          ${side}
        </section>
      </main>`;
    fillPixelText(el);
    if (inRoom) chatView?.attach(el.querySelector('.rpg-chat-slot'));
    el.querySelectorAll('[data-keep]').forEach((n, i) => { n.scrollTop = keep[i] || 0; });
  }

  el.addEventListener('input', (e) => {
    if (e.target.classList.contains('rpg-name')) {
      name = e.target.value.trim().slice(0, 12) || name;
      settings.name = name;
      save();
    }
  });
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = Number(t.dataset.tab);
      render();
      return;
    }
    const card = e.target.closest('[data-job]');
    if (card) {
      if (card.dataset.block) {
        msg = `${JOBS[card.dataset.job].name}は選べません（${card.dataset.block}）`;
        render();
        return;
      }
      msg = '';
      job = card.dataset.job;
      settings.job = job;
      save();
      if (net?.room) announce();
      render();
      return;
    }
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      const ok = await copyText(cp.dataset.copy);
      cp.textContent = ok ? '✔ コピーした' : 'コピーできませんでした';
      clearTimeout(cp._t);
      cp._t = setTimeout(() => { cp.textContent = '📋 コピー'; }, 1500);
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    try {
      if (act === 'solo') {
        close();
        onSolo({ job, name });
      } else if (act === 'back' && net?.room) {
        leave();
        msg = 'ルームを出ました';
        render();
      } else if (act === 'back') {
        close();
        onBack();
      } else if (act === 'create' || act === 'join') {
        const code = el.querySelector('.rpg-code')?.value.trim();
        if (act === 'join' && !code) {
          msg = '合言葉を入れてください';
          render();
          return;
        }
        msg = act === 'create' ? 'ルームを作っています…' : '参加しています…';
        render();
        net = createNet('rpg', { name });
        listen();
        chat = getChat(net, () => ({ name, color: JOBS[job]?.color || '#cfd8dc' }));
        chatView = mountLobby(chat);
        if (act === 'create') await net.createRoom({ maxPlayers: MAX_PLAYERS });
        else await net.joinRoom(code);
        ready = false;
        msg = '';
        announce();
        render();
      } else if (act === 'ready') {
        if (!ready && myBlock()) return;
        ready = !ready;
        announce();
        render();
      } else if (act === 'leave') {
        leave();
        msg = 'ルームを出ました';
        render();
      } else if (act === 'go') {
        if (!net?.isHost || !allReady() || roomProblem()) return;
        const roster = net.players.map((p) => ({ id: p.id, name: info.get(p.id)?.name || p.name, job: info.get(p.id)?.job || 'swordsman' }));
        net.send('start', { roster, step: 0, area });
        startWith({ roster, step: 0, area });
      }
    } catch (err) {
      leave();
      msg = `うまくいきませんでした：${err.message}`;
      render();
    }
  });

  function listen() {
    offs.push(net.onMessage('lobby', (d, from) => {
      info.set(from, d);
      if (from === net.room?.hostId) matchHostArea(d.area);
      // 同時に同じ職業（ロール）を選んでいたら、自分の準備完了は取り消す（どちらかが選び直す）
      if (ready && myBlock()) {
        ready = false;
        announce();
        msg = `職業がかぶりました（${myBlock()}）。選び直してください`;
      }
      render();
    }));
    offs.push(net.onRoomChange(() => render()));
    offs.push(net.onPlayerJoin(() => {
      // 新しく来た人に自分の職業と準備完了（ホストはステージも）を教える
      net.send('lobby', { name, job, ready, area: net.isHost ? area : undefined });
    }));
    offs.push(net.onMessage('start', (d) => startWith(d)));
    offs.push(net.onDisconnect(() => {
      if (closed) return;
      dropChat();
      net = null;
      msg = '接続が切れました';
      render();
    }));
  }

  function startWith(d) {
    if (closed) return;
    const n = net;
    close(false);
    onStart({ net: n, roster: d.roster, step: d.step || 0, area: d.area || area });
  }

  /** チャットをやめる（ルームを出た・切れた） */
  function dropChat() {
    chatView?.destroy();
    chat?.dispose();
    chatView = chat = null;
  }

  function leave() {
    dropChat();
    offs.forEach((f) => f());
    offs.length = 0;
    info.clear();
    ready = false;
    net?.leaveRoom();
    net = null;
  }

  function close(leaveRoom = true) {
    if (closed) return;
    closed = true;
    offs.forEach((f) => f());
    offs.length = 0;
    if (leaveRoom) dropChat();
    else chatView?.destroy(); // 出発するときはチャットを遊んでいる間へ引き継ぐ
    if (leaveRoom && net) net.leaveRoom();
    el.remove();
    document.body.classList.remove('rpg-menu-on');
  }

  render();
  return { close };
}

/** 文字をクリップボードへ（http でも動くよう、だめなら昔の方法で） */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}
