// 職業選択（タイトル → ステージ選択 → ここ）：左に職業の一覧、真ん中に選んだ職業の 3D 表示と説明、
// 右に挑むステージ・なまえ・「ひとりで挑む」／ルームを作る・合言葉で参加
// ルームの中では右に合言葉・参加者・準備完了の一覧とチャットを出す。全員が「準備完了」を押すとホストが「出発！」できる
// 職業はロールごとのタブに分けて（ui/jobgrid.js）並べる。ルームでは職業の制限（data/partyrules.js）をかける。ステージ1 はひとり用（multi=false）なのでルームは出さない
// 見た目は ui/lobby.css。背景の絵は ui/art.js、3D 表示は ui/preview.js、右の欄の HTML は ui/lobby_side.js
import { createNet } from '/shared/net.js';
import { JOBS, MAX_RAID_PLAYERS } from '../data/jobs.js';
import { courseOf } from '../data/areas.js';
import { jobGridParts, tabOf } from './jobgrid.js';
import { pickBlock, partyProblem } from '../data/partyrules.js';
import { headerHtml } from './common.js';
import { backdropEl, sceneCanvas, copyCanvas, themeOfArea, THEMES } from './art.js';
import { createPreview } from './preview.js';
import { soloSideHtml, roomSideHtml } from './lobby_side.js';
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
  let bgTheme = null; // いま敷いている背景の絵
  let destArt = null; // 右の欄のステージの絵（描き直しのたびに入れ直す）

  const el = document.createElement('div');
  el.className = 'rpg-scr rpg-jobsel';
  const view = document.createElement('div'); // 描き直す中身（背景の絵は描き直さない）
  view.className = 'rpg-jobsel-view';
  el.appendChild(view);
  document.body.appendChild(el);
  document.body.classList.add('rpg-menu-on');
  const preview = createPreview({ shift: 0.2 }); // 3D のキャラ（左に名前とステータスを重ねるので右へずらす）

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

  /** 背景の絵（画面の最初の子）。ステージが変わったら差し替える */
  function syncBackdrop() {
    const th = themeOfArea(area);
    if (th === bgTheme) return;
    bgTheme = th;
    destArt = null;
    const bg = backdropEl(th);
    if (el.firstChild?.classList?.contains('rpg-bg')) el.firstChild.replaceWith(bg);
    else el.prepend(bg);
  }

  function render() {
    if (closed) return;
    const inRoom = net?.room;
    syncBackdrop();
    // 職業欄・説明・右の欄はスクロール位置を残して描き直す。合言葉の入力も残す
    const keep = [...view.querySelectorAll('[data-keep]')].map((n) => n.scrollTop);
    const code = view.querySelector('.rpg-code')?.value || '';
    const parts = jobGridParts(job, tab, othersJobs());
    const side = inRoom
      ? roomSideHtml({ net, info, ready, max: MAX_PLAYERS, mine: myBlock(), prob: roomProblem(), allReady: allReady() })
      : soloSideHtml({ name, multi, max: MAX_PLAYERS, course: courseOf(area), theme: THEMES[bgTheme] || THEMES.title });
    view.innerHTML = `${headerHtml(heading, inRoom ? 'ルームを出る' : backLabel, { over: 'SELECT CLASS' })}
      <main class="rpg-jobsel-body ${inRoom ? 'in-room' : ''}">
        <section class="rpg-jobsel-left ui-plate">
          <div class="rpg-jobsel-lhead"><span class="ui-over">Class</span><h3>職業をえらぶ</h3><span class="rpg-count">全<b class="ui-num">${JOBS_COUNT}</b>職</span></div>
          ${parts.tabs}
          <div class="rpg-jobgrid-wrap" data-keep>${parts.grid}</div>
          ${parts.note}
        </section>
        <div class="rpg-jobsel-rest" data-keep>
          <section class="rpg-jobsel-mid ui-plate" style="--c:${JOBS[job].color}">
            <div class="rpg-pv-stage"><div class="rpg-pv-deco" aria-hidden="true"><i></i><i></i></div><div class="rpg-pv-slot"></div>${parts.head}</div>
            <div class="rpg-jobsel-skills" data-keep>${parts.skills}</div>
          </section>
          <section class="rpg-jobsel-right" data-keep>
            ${msg ? `<p class="rpg-lobby-msg">${esc(msg)}</p>` : ''}
            ${side}
            ${inRoom ? '<div class="rpg-chat-slot"></div>' : ''}
          </section>
        </div>
      </main>`;
    // 描き直しで消える物（3D 表示・チャット・ステージの絵）は同じ要素を入れ直す
    preview.setJob(job);
    preview.attach(view.querySelector('.rpg-pv-slot'));
    if (inRoom) chatView?.attach(view.querySelector('.rpg-chat-slot'));
    const art = view.querySelector('.rpg-dest-art');
    if (art) {
      destArt ||= copyCanvas(sceneCanvas(bgTheme, 400, 600));
      art.appendChild(destArt);
    }
    const codeIn = view.querySelector('.rpg-code');
    if (codeIn) codeIn.value = code;
    view.querySelectorAll('[data-keep]').forEach((n, i) => { n.scrollTop = keep[i] || 0; });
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
      const label = cp.querySelector('span') || cp;
      label.textContent = ok ? 'コピーした' : 'コピーできませんでした';
      cp.classList.toggle('done', ok);
      clearTimeout(cp._t);
      cp._t = setTimeout(() => {
        label.textContent = 'コピー';
        cp.classList.remove('done');
      }, 1500);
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
    preview.destroy();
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
