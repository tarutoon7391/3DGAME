// ゲーム全体：初期化・メインループ・タイトル／ポーズ／全滅／クリアの流れ
// 状態の正本は game.state.progress（JSON 化可能）。入力は readIntent() でデータにしてから更新処理へ渡す
// ステージ2 はレイド（1〜8人）：準備画面（ui/lobby.js）で職業を選び、ひとりで、またはルームで協力して挑む。通信は raid.js
import { createApp } from '/shared/engine.js';
import { createInput } from '/shared/input.js';
import { createAudio } from '/shared/audio.js';
import { showPause, hidePause, isPaused, showResult, toast, isOverlayOpen, closeAll } from '/shared/ui.js';
import { createSave } from '/shared/save.js';
import { createState, newProgress, migrateProgress } from './state.js';
import { createPlayer, emptyIntent } from './player.js';
import { createEnemies } from './enemies.js';
import { createProjectiles } from './projectiles.js';
import { createAuras } from './auras.js';
import { createEnemyFx } from './enemyfx.js';
import { createSkillFx } from './skillfx.js';
import { createAllies } from './allies.js';
import { createHazards } from './hazards.js';
import { createBossVfx } from './bossvfx.js';
import { createEffects } from './effects.js';
import { createSound } from './sound.js';
import { createSettings } from './ui/settings.js';
import { guard, guardLog } from './guard.js';
import { createCameraRig } from './camera.js';
import { createViewModel } from './viewmodel.js';
import { VIEW } from './data/view.js';
import { createHudView } from './ui/hudview.js';
import { createModalHost, createDialog } from './ui/dialog.js';
import { openLobby } from './ui/lobby.js';
import { openTitleMenu, openStageSelect, closeMenu } from './ui/menu.js';
import { getChat, mountGame } from './ui/chat.js';
import { openJobPicker } from './ui/jobpick.js';
import { createNameplates } from './ui/nameplates.js';
import { loadArea, updateAreaLogic, checkSeals, bossDown, makeRoom } from './area.js';
// 見た目改善の担当ごとの入口（docs/visual-plan.md）：ライト・描画（W1）、エリアの空気の演出（W4）、画質の設定
import { createLights } from './lighting/lights.js';
import { renderOptions, installPipeline } from './lighting/pipeline.js';
import { createAmbientFx } from './effects/ambient.js';
import { initQuality } from './quality.js';
import { AREAS, AREA_ORDER, COURSES, courseOf } from './data/areas.js';
import { JOBS, JOB_ORDER, REVIVE, DEFAULT_JOB } from './data/jobs.js';
import { updateJobZones, inAegis, scaleSupport } from './jobs.js';
import { hurtPlayer } from './combat.js';
import { createEraser } from './erase.js';
import { createRaid } from './raid.js';
import { createTouch, isTouchDevice } from './ui/touch.js';
import { fmtTime, clamp, grand } from './util.js';

const TITLE = '3DRPG 〜魔窟の主〜';
const CONTROLS = [
  'WASD：移動　Shift：ダッシュ　マウス：視点（画面クリックで視点ロック／右ドラッグでも可）',
  'V：一人称／三人称の切り替え（はじめは一人称）',
  '左クリック：通常攻撃（長押しで出し続ける）　Space：回避（無敵時間あり）　F：看板を調べる',
  'Q・E：スキル（クールダウン）　R：必殺技（攻撃を当てて溜める。近接ほど早く溜まる）',
  'ダッシュと回避はスタミナを使う。0 になるとバテて、満タンに戻るまで使えない',
  'ホイール：カメラ距離（三人称）　Esc：ポーズ　M：ミュート',
  '右上の ⚙：音量・ミュート・マウス感度',
  'Enter：チャット（協力プレイ中。定型文もある）',
].join('\n');
/** スマホ（横持ち）の操作説明 */
const TOUCH_CONTROLS = [
  '左側をドラッグ：移動（いっぱいに倒すとダッシュ）　右側をドラッグ：視点',
  '攻撃ボタン：通常攻撃（長押しで出し続ける。押したままドラッグで狙いも動く）',
  '回避・Q・E：スキル　R：必殺技（攻撃を当てて溜める）　調べる：看板の前で出る',
  '上のボタン：視点の切り替え（一人称／三人称）・全画面・ポーズ　右上の ⚙：音量・ミュート・感度',
  '💬：チャット（協力プレイ中。定型文もある）',
].join('\n');

export function createGame() {
  // セーブは先に読む（画質の設定をレンダラーを作る前に決めるため。読むだけで画面には何も出さない）
  const store = createSave('rpg');
  const saveData = store.load({ records: { clears: 0, bestTime: 0 }, progress: null });
  if (!saveData.records) saveData.records = { clears: 0, bestTime: 0 }; // ステージ1 の記録
  if (!saveData.records2) saveData.records2 = { clears: 0, bestTime: 0 }; // ステージ2 の記録
  if (!saveData.records3) saveData.records3 = { clears: 0, bestTime: 0 }; // ステージ3 の記録
  for (const c of COURSES) if (!saveData[c.recKey]) saveData[c.recKey] = { clears: 0, bestTime: 0 }; // 以降のステージも
  saveData.progress = migrateProgress(saveData.progress); // 旧形式（レベル制）は到達エリアだけ引き継ぐ
  // 設定（視点・名前・職業）は進行とは別に保存する（クリアしても消えない）
  if (!saveData.settings || !['fps', 'tps'].includes(saveData.settings.view)) saveData.settings = { ...(saveData.settings || {}), view: VIEW.defaultMode };
  const saveSettings = () => store.save(saveData);
  initQuality(saveData.settings.opts?.quality); // 画質（src/quality.js。URL の ?q= が優先）

  const { renderer, scene, camera, start } = createApp({ canvas: document.getElementById('game'), ...renderOptions() });
  const input = createInput(renderer.domElement);
  // スマホ（横持ち）：タッチ操作の画面を重ねる。PC は ?touch で試せる
  const touch = isTouchDevice() ? createTouch({
    allowMouse: new URLSearchParams(location.search).has('touch'),
    onPause: () => pause(),
    onView: () => { if (!game.down) game.setView(game.cam.fps ? 'tps' : 'fps', true); },
  }) : null;
  const audio = createAudio();

  const game = {
    scene, camera, renderer, input, audio, touch,
    sound: createSound(audio),
    state: createState(newProgress()),
    world: null,
    players: [],
    localIndex: 0, // 自分のプレイヤー番号
    bosses: [], // いまの部屋のボス（2体同時の部屋もある）
    /** 代表のボス（生きている最初の1体）。代入するとその1体だけの部屋になる */
    get boss() { return this.bosses.find((b) => b.alive) || this.bosses[0] || null; },
    set boss(b) { this.bosses = b ? [b] : []; },
    playing: false,
    down: null, // ひとりプレイの全滅演出中 { t }
    trans: null, // エリア遷移中 { t, phase, to }
    raid: null, // 協力プレイの通信（ひとりなら null）
    isClient: false, // 協力プレイの参加者（ホストでない）なら true：ボス・雑魚は見た目だけ
    mirroring: false, // ホストで演出を参加者へ送る記録中
    toast,
    me() { return game.players[game.localIndex]; },
  };
  game.fx = createEffects(scene, camera);
  game.cam = createCameraRig(camera);
  scene.add(camera); // ビューモデルをカメラの子として描くため
  game.vm = createViewModel(renderer, camera);
  game.lights = createLights(scene, game); // ライト（lighting/lights.js）
  game.pipeline = installPipeline(game); // 描画の設定・ポストプロセス（lighting/pipeline.js）
  game.enemies = createEnemies(game);
  game.projectiles = createProjectiles(game);
  game.eraser = createEraser(game); // 敵の攻撃を消す技の範囲（src/erase.js）
  game.auras = createAuras(game); // 回復・強化のオーラとエリアの見た目
  game.enemyFx = createEnemyFx(game); // 敵の攻撃の見た目（弾の形・衝撃波・壁）
  game.skillFx = createSkillFx(game); // 味方の技エフェクト（斬撃・突進・光線・強化など）
  game.allies = createAllies(game);
  game.hazards = createHazards(game);
  game.bossVfx = createBossVfx(game); // ボスの固有技・必殺技の見た目
  game.hudView = createHudView(game);
  game.plates = createNameplates(game); // 頭上の名前と HP バー（味方・ボス）
  game.ambient = createAmbientFx(game); // エリアの空気の演出（effects/ambient.js）
  game.modal = createModalHost(game);
  game.dialog = createDialog(game, game.modal);
  game.ui = { dialog: game.dialog };
  game.inAegis = inAegis;
  setPlayers([{ id: 'local', job: DEFAULT_JOB, name: saveData.settings.name || '' }], 'local');

  // 同じ文を短時間に何度も出さないトースト
  const toastTimes = new Map();
  game.toastOnce = (msg, ms = 2000) => {
    const now = performance.now();
    if (now - (toastTimes.get(msg) || 0) < ms + 400) return;
    toastTimes.set(msg, now);
    game.toast(msg, ms);
  };
  game.onEnemyKilled = () => checkSeals(game);
  game.onBossDown = (b) => bossDown(game, b);
  game.onPlayerHurt = (p, dirX, dirZ) => {
    if (p === game.me()) game.hudView.hurt(dirX, dirZ);
  };

  // ---- プレイヤー（職業）を作り直す ----
  function setPlayers(roster, myId) {
    for (const p of game.players) scene.remove(p.model.group);
    game.players = roster.map((r, i) => createPlayer(game, i, { job: r.job, remote: r.id !== myId, id: r.id, name: r.name }));
    game.localIndex = Math.max(0, game.players.findIndex((p) => !p.remote));
    const me = game.me();
    if (me.jobId === 'shifter') me.shift = { t: JOBS.shifter.shiftEvery };
    game.vm.setLook(me.job.look, me.jobId, me.job.color);
    game.setView?.(saveData.settings.view);
  }

  /** 自分の職業を変える（全滅したときの選び直し）。協力プレイでは 'ps' の job で他の人の画面も作り直される */
  function changeMyJob(job, { shift = false } = {}) {
    const old = game.me();
    if (!old || old.jobId === job || !JOBS[job]) return;
    scene.remove(old.model.group);
    const np = createPlayer(game, game.localIndex, { job, remote: false, id: old.id, name: old.name, shifted: shift });
    np.pos.copy(old.pos);
    np.yaw = old.yaw;
    game.players[game.localIndex] = np;
    if (shift) {
      // 変化師：HP の割合・必殺ゲージ・バフはそのまま、職業だけ入れ替わる
      np.hp = Math.max(1, np.maxHp * (old.hp / old.maxHp));
      np.gauge = old.gauge;
      np.buffs = old.buffs;
      np.alive = old.alive;
      np.downed = old.downed;
      np.invuln = old.invuln;
      np.shift = old.shift;
    } else {
      saveData.settings.job = job;
      store.save(saveData);
      if (job === 'shifter') np.shift = { t: JOBS.shifter.shiftEvery };
    }
    game.vm.setLook(np.job.look, np.jobId, np.job.color);
    game.setView(saveData.settings.view);
    game.toast(shift ? `変化！ ${np.job.name}になった` : `${np.job.name}に転職した！`, 1800);
  }
  game.changeMyJob = changeMyJob;
  /** 変化師：決まった時間ごとに、ランダムな職業に入れ替わる（変化師そのものには戻らない） */
  function updateShift(dt) {
    const me = game.me();
    if (!me?.shift || !me.alive) return;
    me.shift.t -= dt;
    if (me.shift.t <= 5 && me.shift.t + dt > 5) game.toastOnce('あと5秒で変化する……', 1500);
    if (me.shift.t > 0) return;
    me.shift.t = JOBS.shifter.shiftEvery;
    const pool = JOB_ORDER.filter((j) => j !== 'shifter' && j !== me.jobId);
    changeMyJob(pool[Math.floor(grand() * pool.length)], { shift: true });
  }
  /** 職業を選べるステージか（ステージ1 は剣士固定） */
  const canChangeJob = () => courseOf(game.state.progress.area) !== COURSES[0];

  // ---- 視点（一人称／三人称）。V で切り替え、選んだ方を保存 ----
  game.setView = (mode, announce = false) => {
    const fps = mode === 'fps';
    game.cam.setMode(mode);
    game.players.forEach((p) => { p.hideBody = fps && p === game.me(); });
    game.hudView.setFps(fps);
    game.fx.setTeleOpacity(fps ? VIEW.teleBoost : null);
    if (saveData.settings.view !== mode) {
      saveData.settings.view = mode;
      store.save(saveData);
    }
    if (announce) game.toastOnce(fps ? '一人称視点（V で三人称）' : '三人称視点（V で一人称）', 1600);
  };
  game.setView(saveData.settings.view);

  // ---- セーブ（到達したエリアと記録だけ。つづきからはそのエリアの入口から）。ルームでの協力プレイ中は保存しない ----
  game.autosave = () => {
    if (!game.playing || game.raid) return;
    saveData.progress = game.state.progress;
    store.save(saveData);
  };
  // ハブへ戻る・タブを閉じる・裏に回ったときもプレイ時間などを保存
  addEventListener('pagehide', () => game.autosave());
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.autosave(); });

  // ---- 味方への効果（回復・強化・蘇生）：全員に配り、各自が自分に当てはまるか見て適用 ----
  game.teamEffect = (eff) => {
    // 支援係数：効果を出した自分の職業の support を掛けてから配る（受け取った側では掛けない）
    eff = scaleSupport(eff, game.me()?.job.support ?? 1);
    countHeal(eff);
    applyTeamEffect(eff);
    game.raid?.sendTeam(eff);
  };
  /** 召喚物などの回復：支援係数も自分の集計も通さずに配る（credit：順位表で回復量を付ける人の id） */
  game.teamEffectRaw = (eff) => {
    applyTeamEffect(eff);
    game.raid?.sendTeam(eff);
  };
  /** 撃破後の順位表用：自分の出した回復で、みんなが実際に回復しそうな量を足す */
  function countHeal(eff) {
    const me = game.me();
    if (!me?.fight || (eff.kind !== 'heal' && eff.kind !== 'prayer')) return;
    for (const o of game.players) {
      if (!o.alive || o.downed) continue;
      if (eff.r && Math.hypot(o.pos.x - eff.x, o.pos.z - eff.z) > eff.r) continue;
      const lack = Math.max(0, o.maxHp - o.hp);
      if (eff.kind === 'prayer') me.fight.h += lack;
      else {
        const self = eff.from === me.id && o === me ? eff.selfMul ?? 1 : 1;
        me.fight.h += Math.min(lack, o.maxHp * eff.amount * self);
      }
    }
  }
  function applyTeamEffect(eff) {
    const me = game.me();
    if (!me) return;
    // 自分の召喚物（癒しの精霊）の回復は、自分の回復量として数える
    if (eff.credit && eff.credit === me.id) countHeal({ ...eff, credit: undefined });
    const near = eff.r ? Math.hypot(me.pos.x - eff.x, me.pos.z - eff.z) <= eff.r : true;
    switch (eff.kind) {
      case 'heal':
        if (me.alive && near) {
          const self = eff.from === me.id ? eff.selfMul ?? 1 : 1; // 治癒拳士：自分への回復は減らす
          if (self <= 0) break;
          me.hp = Math.min(me.maxHp, me.hp + me.maxHp * eff.amount * self);
          game.fx.burst(me.pos.x, 1.5, me.pos.z, eff.quiet ? 0xce93d8 : 0xfff59d, eff.quiet ? 3 : 16, { speed: 2, up: 4, life: 0.7 });
          if (!eff.quiet) game.toastOnce('癒しの光で回復した！', 1200);
        }
        break;
      case 'buff':
        if (me.alive && near) {
          // 結界師のバリア：最大 HP の割合 → 吸収できる量
          if (eff.vals?.shield) me.buff(eff.name, eff.dur, { hp: me.maxHp * eff.vals.shield, big: eff.vals.shield >= 0.5 }); // big：大結界（画面の枠を青く）
          else me.buff(eff.name, eff.dur, { ...eff.vals });
          if (eff.msg) game.toastOnce(eff.msg, 1600);
        }
        break;
      case 'prayer':
        if (me.downed) me.revive(1);
        me.hp = me.maxHp;
        me.invuln = Math.max(me.invuln, eff.invuln);
        game.toastOnce('女神の祈り：全回復＆無敵！', 1600);
        break;
      case 'gauge':
        // 盗賊の大盤振る舞い：必殺ゲージを配る
        if (me.alive && near && eff.from !== me.id) {
          me.addGauge(eff.amount);
          game.toastOnce(`必殺ゲージをもらった！（+${eff.amount}）`, 1400);
        }
        break;
      case 'cdreset':
        // 指揮者：みんなの Q・E がすぐ使えるようになる
        if (me.alive) {
          me.cd.q = 0;
          me.cd.e = 0;
          me.cd.c = 0;
          game.toastOnce('指揮者の号令：Q・E がすぐ使える！', 1600);
        }
        break;
      case 'reviveall':
        // 献身者：倒れた仲間を全員蘇生
        if (me.downed) {
          me.revive(eff.hp);
          game.toast('献身者に救われた！', 1600);
        }
        break;
      case 'revive':
        if (eff.id === me.id && me.downed) {
          me.revive();
          game.toast('仲間に助け起こされた！', 1600);
        }
        break;
      default:
        break;
    }
  }

  // ---- ボスへの命令（挑発・召喚）：ホストが処理 ----
  game.bossCommand = (cmd) => {
    // 支援係数：腐食（被ダメ増）と鎧砕きの効き目に、命令を出した自分の職業の support を掛ける
    const sup = game.me()?.job.support ?? 1;
    if (sup !== 1 && cmd.type === 'debuff' && cmd.name === 'vuln' && cmd.mul > 1) cmd = { ...cmd, mul: 1 + (cmd.mul - 1) * sup };
    if (sup !== 1 && cmd.type === 'shred') cmd = { ...cmd, per: cmd.per * sup };
    if (game.isClient) game.raid.sendCommand(cmd);
    else game.withMirror ? game.withMirror(() => handleCommand(cmd)) : handleCommand(cmd);
  };
  function handleCommand(cmd) {
    // 挑発・鈍化・時間停止は部屋のボス全員に、腐食は当てた1体に（sub で指定）
    const alive = game.bosses.filter((b) => b.alive);
    if (cmd.type === 'taunt') alive.forEach((b) => b.setTaunt(cmd.id, cmd.dur));
    else if (cmd.type === 'unseen') (game.unseenUntil ||= {})[cmd.id] = performance.now() + cmd.dur * 1000; // 敵に気づかれない（combat.js の nearestPlayer）
    else if (cmd.type === 'debuff') alive.filter((b) => cmd.sub === undefined || b.sub === cmd.sub).forEach((b) => b.setDebuff(cmd.name, cmd.dur, cmd.mul));
    else if (cmd.type === 'pull') {
      // 重力術師：近くのボスを (x,z) の方へ引き寄せる（壁は越えない）
      for (const b of alive) {
        const dx = cmd.x - b.pos.x;
        const dz = cmd.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > cmd.r || d < 1) continue;
        const k = Math.min(cmd.dist, d - 1) / d;
        b.pos.x += dx * k;
        b.pos.z += dz * k;
        game.world.collide(b.pos, b.radius);
        game.fx.burst(b.pos.x, 2, b.pos.z, 0x7c4dff, 20, { speed: 4, up: 2, life: 0.5 });
      }
    } else if (cmd.type === 'shred') {
      alive.filter((b) => b.sub === cmd.sub).forEach((b) => b.addShred(cmd.per, cmd.max));
    } else if (cmd.type === 'detonate') game.allies.detonate(cmd.owner, cmd.mult, cmd.radius);
    else if (cmd.type === 'freeze') alive.forEach((b) => b.freeze(cmd.dur, cmd.immune));
    else if (cmd.type === 'summon') {
      if (cmd.kind === 'spirit') {
        // 上限を超えたら古い精霊から消える
        const mine = game.allies.list.filter((a) => a.owner === cmd.owner && a.kind === 'spirit');
        if (mine.length >= JOBS.summoner.q.max) mine[0].life = 0;
      }
      if (cmd.kind === 'healspirit') {
        // 癒しの精霊は1人1体まで（出し直すと古い方が消える）
        for (const a of game.allies.list) if (a.owner === cmd.owner && a.kind === 'healspirit') a.life = 0;
      }
      game.allies.spawn(cmd.kind, cmd.x, cmd.z, cmd.owner);
    }
  }

  /** 聖騎士の近く（6m）にいるか（被ダメ -10%） */
  game.paladinAura = (p) => game.players.some((o) => o.alive && o.jobId === 'paladin' && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) <= 6);

  /** 吟遊詩人の近くでは Q のクールダウンが速く戻る */
  game.bardAura = (p) => {
    const J = JOBS.bard;
    return game.players.some((o) => o.alive && o.jobId === 'bard' && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) <= J.auraRadius) ? J.auraCd : 1;
  };

  /** 中ボスを倒して次の部屋へ：自分を全回復（倒れていたら蘇生） */
  game.onBossStep = (stepN) => {
    const me = game.me();
    if (me.downed) me.revive(1);
    me.hp = me.maxHp;
    game.state.progress.bossStep = stepN;
  };
  /** 扉の外に残っている自分を部屋の中へ */
  game.gatherLocal = (toZ, doorZ) => {
    const me = game.me();
    if (me.pos.z > doorZ - 0.6) {
      me.pos.set(clamp(me.pos.x, -3, 3), 0, toZ);
      game.toastOnce('ボス部屋へ呼び寄せられた！', 1400);
    }
  };

  // ---- ポインタロックとモーダル ----
  let expectUnlock = false;
  let gameChat = null; // 協力プレイ中のチャット（ui/chat.js）
  // 右上の ⚙（音量・感度）。遊んでいる間に開いたらポーズする
  const settingsUi = createSettings({
    settings: saveData.settings, save: saveSettings, sound: game.sound, touch,
    onOpen: () => { if (game.playing && !game.down && !game.modal.open && !isOverlayOpen()) pause(); },
  });
  game.settingsUi = settingsUi;
  const canLock = () => !touch && game.playing && !game.modal.open && !isOverlayOpen() && !game.down && !gameChat?.isOpen() && !settingsUi.isOpen();
  renderer.domElement.addEventListener('click', () => {
    if (canLock()) input.lockPointer();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    if (locked) return;
    if (expectUnlock) {
      expectUnlock = false;
      return;
    }
    // Esc でブラウザがロックを外した → ポーズ
    if (game.playing && !game.modal.open && !isOverlayOpen() && !game.down && !game.noAutoPause) pause();
  });
  game.onModalOpen = () => {
    if (document.pointerLockElement) {
      expectUnlock = true;
      input.unlockPointer();
    }
    game.hudView.setPrompt('');
  };
  game.onModalClose = () => {
    input.endFrame(); // 閉じたキーで再度開かないように
    setTimeout(() => { if (canLock()) input.lockPointer(); }, 0);
  };

  document.addEventListener('visibilitychange', () => {
    if (touch && document.hidden && game.playing && !game.modal.open && !isOverlayOpen() && !game.down) pause();
  });
  let pausedAt = 0;
  function pause() {
    if (isPaused()) return;
    pausedAt = performance.now();
    if (document.pointerLockElement) {
      expectUnlock = true;
      input.unlockPointer();
    }
    showPause({
      onResume: () => { if (!touch) input.lockPointer(); },
      extra: `${game.world?.def.name || ''}　プレイ時間 ${fmtTime(game.state.progress.stats.time)}${game.raid ? '　（協力プレイ中はポーズしても時間は止まりません）' : ''}`,
    });
  }

  // ---- 暗転・遷移（次のステージへ） ----
  game.startTransition = (to) => {
    if (game.trans) return;
    game.trans = { t: 0, phase: 'out', to };
    game.sound.se('gate');
  };

  // ---- やられた・全滅・クリア ----
  game.onPlayerDown = (pl) => {
    // 不死鳥使い：1回の挑戦で一度だけ、倒れてもその場で復活する
    const pr0 = game.state.progress;
    if (pl.job.autoRevive && !pr0.usedOnce?.phoenixrise) {
      pr0.usedOnce = { ...(pr0.usedOnce || {}), phoenixrise: true };
      pl.hp = Math.round(pl.maxHp * pl.job.autoRevive);
      pl.invuln = Math.max(pl.invuln, 2.5);
      game.fx.burst(pl.pos.x, 1.5, pl.pos.z, 0xff7043, 70, { speed: 8, up: 9, life: 1.1, size: 0.3 });
      game.sound.se('roar');
      game.toast('不死鳥の炎で蘇った！（この挑戦では一度だけ）', 2400);
      return;
    }
    if (game.raid) {
      // 協力プレイ：その場で倒れて、仲間の蘇生を待つ（全員倒れたら全滅）
      pl.knockDown();
      game.sound.se('fall');
      game.toast('倒れた！ 仲間がそばに立つと蘇生できる', 2600);
      return;
    }
    if (game.down) return;
    pl.alive = false;
    game.down = { t: 0 };
    game.sound.bgm('');
    game.sound.se('fall');
  };

  /** 職業の選び直しをやめたとき：やられた画面を出し直す（やられた回数は増やさない） */
  function finishDownAgain() {
    game.state.progress.stats.deaths--;
    finishDown();
  }
  function finishDown() {
    const pr = game.state.progress;
    pr.stats.deaths++;
    game.autosave();
    expectUnlock = true;
    input.unlockPointer();
    game.hudView.show(false);
    const retry = () => {
      resetOnceOnWipe();
      game.down = null;
      loadArea(game, pr.area);
      game.hudView.show(true);
      input.lockPointer();
    };
    const extra = [];
    if (canChangeJob()) {
      // 職業を選び直してからやり直す（やめたら元の画面に戻る）
      extra.push({ label: '職業を変えてやり直す', onClick: () => openJobPicker({
        current: game.me().jobId,
        title: 'やられてしまった…… 職業を選び直す',
        onPick: (job, done) => {
          if (!done) return;
          changeMyJob(job);
          retry();
        },
        onClose: () => { if (game.down) finishDownAgain(); },
      }) });
    }
    extra.push({ label: 'タイトルへ', onClick: () => title() });
    showResult({
      title: 'やられてしまった……',
      lines: [pr.bossStep ? `${AREAS[pr.area].name}：倒したボスの次の部屋の前からやり直す（HP は全快）。` : `${AREAS[pr.area].name} の入口からやり直す（HP は全快、魔物は元に戻る）。`, `プレイ時間 ${fmtTime(pr.stats.time)}　やられた回数 ${pr.stats.deaths}`],
      retryLabel: pr.bossStep ? '部屋の前からやり直す' : '入口からやり直す',
      onRetry: retry,
      extraButtons: extra,
    });
  }

  /**
   * 協力プレイ：全員倒れたら（ホストが判定）全員に職業の選び直しを出す。時間制限はなく、
   * 全員が「準備OK」を押すとホストが「再開」を押せて、部屋の前から選んだ職業でやり直す
   */
  let wiped = false;
  const wipeReady = new Map(); // id → { ready, job }
  function checkWipe() {
    if (!game.raid || game.isClient || wiped) return;
    if (game.players.length && game.players.every((p) => !p.alive)) {
      game.raid.broadcast('wipe', {});
      onWipe();
    }
  }
  /** 全滅：職業を選び直せる（決まった職業はやり直すときに反映） */
  let pendingJob = null;
  let picker = null;
  function onWipe() {
    wiped = true;
    wipeReady.clear();
    game.toast('全滅…… 職業を選び直して「準備OK」。全員そろったらホストが再開', 3200);
    if (document.pointerLockElement) {
      expectUnlock = true;
      input.unlockPointer();
    }
    pendingJob = null;
    picker?.close();
    picker = openJobPicker({
      current: game.me().jobId,
      title: '全滅…… 職業を選び直す',
      onPick: (job) => { pendingJob = job; },
      onClose: () => { picker = null; },
      ready: {
        isHost: () => !game.isClient,
        members: () => game.players.map((p) => ({
          name: p.name, me: p === game.me(),
          job: wipeReady.get(p.id)?.job || p.jobId,
          ready: !!wipeReady.get(p.id)?.ready,
        })),
        onReady: (job, ready) => {
          wipeReady.set(game.me().id, { job, ready });
          game.raid?.broadcast('wipeready', { job, ready });
          picker?.refresh();
        },
        onStart: () => {
          const d = { step: game.state.progress.bossStep || 0 };
          game.raid.broadcast('restart', d);
          onRestart(d);
        },
      },
    });
  }
  /** 仲間の準備OK が届いた */
  function onWipeReady(d, from) {
    wipeReady.set(from, { job: d.job, ready: d.ready });
    picker?.refresh();
  }
  /** 全滅してやり直すとき：僧侶の女神の祈り（一度きりの R）は使えるように戻す */
  function resetOnceOnWipe() {
    const u = game.state.progress.usedOnce;
    if (u?.prayer) {
      delete u.prayer;
      if (game.me()?.jobId === 'priest') game.toastOnce('全滅したので「女神の祈り」がまた使える', 1800);
    }
    if (u?.lastrites) delete u.lastrites; // 献身者の身代わりの儀も同じく戻る
  }
  function onRestart(d) {
    resetOnceOnWipe();
    wiped = false;
    wipeReady.clear();
    closeAll();
    picker?.close();
    if (pendingJob) changeMyJob(pendingJob);
    pendingJob = null;
    const pr = game.state.progress;
    pr.bossStep = d.step;
    pr.stats.deaths++;
    game.playing = true;
    loadArea(game, pr.area);
    game.hudView.show(true);
  }

  game.onBossDefeated = () => {
    if (game.raid && !game.isClient) game.raid.broadcast('clear', { time: game.state.progress.stats.time });
    showClear();
  };
  function showClear() {
    const pr = game.state.progress;
    const course = courseOf(pr.area);
    game.playing = false;
    expectUnlock = true;
    input.unlockPointer();
    game.sound.bgm('clear');
    const time = pr.stats.time;
    const rec = saveData[course.recKey];
    rec.clears++;
    const best = !rec.bestTime || time < rec.bestTime;
    if (best) rec.bestTime = time;
    if (!game.raid) saveData.progress = null; // クリアしたら「つづきから」は消える
    store.save(saveData);
    game.hudView.show(false);
    const party = game.players.length > 1 ? `仲間：${game.players.filter((p) => p !== game.me()).map((p) => `${p.name}（${p.job.name}）`).join('、')}` : '';
    const lines = [
      `プレイ時間 ${fmtTime(time)}${best ? '（ベスト更新！）' : `（ベスト ${fmtTime(rec.bestTime)}）`}`,
      `撃破数 ${pr.stats.kills}　やられた回数 ${pr.stats.deaths}`,
      `クリア回数 ${rec.clears}`,
    ];
    if (party) lines.push(party);
    const raidHost = game.raid && !game.isClient;
    showResult({
      title: `${course.label} クリア！ ${course.clearMsg}`,
      lines,
      retryLabel: game.raid ? (raidHost ? '同じメンバーでもう一度' : undefined) : `${course.label}をもう一度`,
      onRetry: game.raid
        ? (raidHost ? () => { const d = { step: 0, again: true }; game.raid.broadcast('restart', d); againRaid(d); } : undefined)
        : () => startSolo(newProgress(course.start), game.me()?.jobId || saveData.settings.job || DEFAULT_JOB),
      extraButtons: [{ label: 'タイトルへ', onClick: () => title() }],
    });
  }
  /** 同じメンバーでもう一度（記録はリセット） */
  function againRaid(d) {
    game.state = createState(newProgress(game.state.progress.area));
    onRestart(d);
    game.state.progress.stats.deaths = 0;
  }

  // ---- 開始 ----
  function begin(progress) {
    game.state = createState(progress);
    game.down = null;
    game.trans = null;
    game.playing = true;
    wiped = false;
    homeToTitle();
    const pr = game.state.progress;
    loadArea(game, pr.area);
    game.hudView.show(true);
    game.autosave();
    input.lockPointer();
    if (pr.area === AREA_ORDER[0]) setTimeout(() => toast('迷路を抜けて北の出口へ。赤い結界は番人を全部倒すと消える', 4000), 800);
    if (pr.area === COURSES[1].start && !pr.bossStep) setTimeout(() => toast('中ボス2体を倒して、最奥の冥王を討て。近接で殴るとボスがブレイク（気絶）する', 4000), 800);
    if (pr.area === 'dusk' && !pr.bossStep) setTimeout(() => toast('夕暮れの5連戦。最後は黄昏竜ラグナ', 4000), 800);
    if (pr.area === 'sky' && !pr.bossStep) setTimeout(() => toast('天空の城：どの部屋もボス2体（最後は3体）。巨大なので大きく逃げろ', 4000), 800);
    if (pr.area === 'machine' && !pr.bossStep) setTimeout(() => toast('機械要塞：どの区画もボス2体（最後は3体）。弾が多い', 4000), 800);
    if (pr.area === 'hell' && !pr.bossStep) setTimeout(() => toast('冥界：どの部屋もボス2体（最後は3体）', 4000), 800);
    if (pr.area === 'sea' && !pr.bossStep) setTimeout(() => toast('海底神殿の5連戦。最後は2倍の広間で巨大クラーケン', 4000), 800);
    if (pr.area === 'lava' && !pr.bossStep) setTimeout(() => toast('火山の5連戦。溶岩溜まりはしばらく残る。最後は巨神ムスペル', 4000), 800);
    if (pr.area === 'space' && !pr.bossStep) setTimeout(() => toast('宇宙の5連戦。4戦目は3体同時、最後は宇宙怪獣ギャラクトス', 4000), 800);
    if (pr.area === 'frost' && !pr.bossStep) setTimeout(() => toast('夜の雪原の5連戦。最後は星喰いの竜アストラル', 4000), 800);
    if (pr.area === 'wilds' && !pr.bossStep) setTimeout(() => toast('屋外の5連戦。竜や魔獣が相手。最後は古竜エルドラード', 4000), 800);
    if (pr.area === COURSES[2].start && !pr.bossStep) setTimeout(() => toast('5連戦。4戦目と5戦目はボスが2体同時に出る。攻撃は重い、油断するな', 4000), 800);
  }

  /** ひとりで遊ぶ（ステージ1 は剣士固定、ステージ2・3 は選んだ職業） */
  function startSolo(progress, job = DEFAULT_JOB) {
    leaveRaid();
    closeAll();
    setPlayers([{ id: 'local', job, name: saveData.settings.name || '' }], 'local');
    begin(progress);
  }
  /** 職業選択（準備画面）。ステージ1 はひとり用なのでルームは出さない */
  function lobby(course = COURSES[1]) {
    leaveRaid();
    closeMenu();
    openLobby({
      multi: course.key !== COURSES[0].key,
      settings: saveData.settings,
      save: saveSettings,
      area: course.start,
      heading: `${course.label}　${course.name}`,
      headingOf: (a) => { const c = courseOf(a); return `${c.label}　${c.name}`; },
      onSolo: ({ job }) => startSolo(newProgress(course.start), job),
      onBack: () => stageSelect(),
      onStart: ({ net, roster, step, area }) => startRaid(net, roster, step, area),
    });
  }

  /** ルームで協力プレイを始める */
  function startRaid(net, roster, stepN, area = 'castle') {
    leaveRaid();
    if (!roster.some((r) => r.id === net.myId)) {
      // 途中参加：自分を足す
      roster = [...roster, { id: net.myId, name: saveData.settings.name || '', job: saveData.settings.job || DEFAULT_JOB }];
    }
    setPlayers(roster, net.myId);
    game.isClient = !net.isHost;
    game.raid = createRaid(game, net, raidHandlers);
    // チャット（準備画面から引き継ぐ）
    const chat = getChat(net, () => { const me = game.me(); return { name: me?.name || saveData.settings.name || '???', color: JOBS[me?.jobId]?.color || '#cfd8dc' }; });
    gameChat = mountGame(chat, {
      touch: !!touch,
      onOpen: () => {
        if (document.pointerLockElement) {
          expectUnlock = true;
          input.unlockPointer();
        }
      },
      onClose: () => {
        input.endFrame();
        setTimeout(() => { if (canLock()) input.lockPointer(); }, 0);
      },
    });
    gameChat.chat = chat;
    const pr = newProgress(AREAS[area] ? area : 'castle');
    pr.bossStep = stepN || 0;
    begin(pr);
    game.toast(game.isClient ? '協力プレイ開始！（ボスはホストの画面と同期）' : '協力プレイ開始！ あなたがホスト', 2600);
  }

  function leaveRaid() {
    if (gameChat) {
      gameChat.destroy();
      gameChat.chat.dispose();
      gameChat = null;
    }
    if (!game.raid) return;
    const r = game.raid;
    game.raid = null;
    game.isClient = false;
    r.dispose();
    r.net.leaveRoom();
  }

  const raidHandlers = {
    hurtLocal: (me, frac, fx, fz) => hurtPlayer(game, me, frac, fx, fz),
    applyTeamEffect,
    handleCommand,
    applyWorld(ws) {
      const pr = game.state.progress;
      const def = game.world?.def;
      if (!def?.bosses) return;
      if (ws.step !== (pr.bossStep || 0)) game.onBossStep(ws.step);
      // ボス（1体または2体）：部屋が変わっていたら作り直してから、それぞれに状態を当てる
      const list = ws.bosses || [];
      if (list.length) {
        const sig = (arr) => arr.map((o) => `${o.idx}:${o.sub}:${o.key}`).join(',');
        if (sig(game.bosses) !== sig(list)) {
          for (const b of game.bosses) b.dispose();
          game.bosses = makeRoom(game, def.bosses[list[0].idx], list[0].idx);
        }
        for (const s of list) game.bosses.find((b) => b.sub === s.sub)?.applyNet(s);
      }
      game.enemies.applyNet(ws.enemies);
      game.allies.applyNet(ws.allies);
      pr.stats.kills = ws.kills;
    },
    onEvent(type, a) {
      if (type === 'door') game.world.extra.doors?.[a[0]]?.(a[1]);
      else if (type === 'gather') game.gatherLocal(a[0], a[1]);
      else if (type === 'rank') game.hudView.ranking(a[0]);
      else if (type === 'step') {
        game.onBossStep(a[0]);
        game.projectiles.clearEnemyShots();
      }
    },
    onRestart: (d) => (d.again ? againRaid(d) : onRestart(d)),
    onWipe: () => onWipe(),
    onWipeReady,
    onClear: () => showClear(),
    onBecomeHost() {
      game.isClient = false;
      // ボスを本物として作り直し、全員で部屋の前からやり直す
      const d = { step: game.state.progress.bossStep || 0 };
      game.raid.broadcast('restart', d);
      onRestart(d);
    },
    onLateJoin(id) {
      const roster = game.players.map((p) => ({ id: p.id, name: p.name, job: p.jobId }));
      game.raid.net.send('start', { roster, step: game.state.progress.bossStep || 0, area: game.state.progress.area }, { to: id });
      game.withMirror(() => game.toast('仲間が参加した！', 2000));
    },
    onDisconnect() {
      if (!game.raid) return;
      game.raid.dispose();
      game.raid = null;
      game.isClient = false;
      game.toast('接続が切れました。タイトルに戻ります', 3000);
      title();
    },
  };

  /** タイトル（→ ステージ選択 → 職業選択）。画面は ui/menu.js・ui/lobby.js */
  function title() {
    leaveRaid();
    closeAll();
    game.playing = false;
    game.hudView.show(false);
    const has = !!saveData.progress;
    const cont = has ? courseOf(saveData.progress.area) : null;
    openTitleMenu({
      subtitle: TITLE.replace(/^\S+\s*〜?|〜$/g, ''),
      controls: touch ? TOUCH_CONTROLS : CONTROLS,
      onPlay: () => stageSelect(),
      onContinue: has ? () => startSolo(saveData.progress, saveData.settings.job || DEFAULT_JOB) : undefined,
      continueLabel: has ? `${cont.label}：${AREAS[saveData.progress.area].name.replace(/^\S+\s+/, '')}` : '',
    });
  }

  /** ステージ選択 */
  function stageSelect() {
    openStageSelect({
      courses: COURSES.map((c, i) => {
        const r = saveData[c.recKey];
        return { ...c, multi: i > 0, record: { clears: r.clears, best: r.clears ? fmtTime(r.bestTime) : '' } };
      }),
      onPick: (c) => lobby(c),
      onBack: () => title(),
    });
  }

  // ---- 入力 → intent（データ） ----
  const myIntent = emptyIntent();
  const idleIntent = emptyIntent(); // 操作していないとき（ポーズ中の協力プレイなど）
  function readIntent() {
    const k = (c) => input.isDown(c);
    let right = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    let fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    const ts = touch?.state;
    if (ts && (ts.mx || ts.my)) {
      right = ts.mx;
      fwd = ts.my;
    }
    const v = game.cam.toWorld(right, fwd);
    const it = myIntent;
    it.moveX = v.x;
    it.moveZ = v.z;
    it.aimYaw = game.cam.forwardYaw();
    it.lockYaw = game.cam.fps; // 一人称：体の向き＝視点の水平方向
    // 左クリックは押しっぱなしで通常攻撃を出し続ける（近接はコンボが続き、飛び道具は撃てる間隔ごとに撃つ）
    it.attack = input.isDown('Mouse0') || input.wasPressed('Mouse0');
    it.dodge = input.wasPressed('Space');
    it.dash = k('ShiftLeft') || k('ShiftRight');
    it.skillQ = input.wasPressed('KeyQ');
    it.skillE = input.wasPressed('KeyE');
    it.holdE = k('KeyE');
    it.skillC = input.wasPressed('KeyC');
    it.skillR = input.wasPressed('KeyR');
    it.interact = input.wasPressed('KeyF');
    if (ts) {
      it.attack ||= ts.attack || ts.pressed.has('attack');
      it.dodge ||= ts.pressed.has('dodge');
      it.dash ||= ts.dash;
      it.skillQ ||= ts.pressed.has('skillQ');
      it.skillE ||= ts.pressed.has('skillE');
      it.holdE ||= ts.held?.has('skillE');
      it.skillC ||= ts.pressed.has('skillC');
      it.skillR ||= ts.pressed.has('skillR');
      it.interact ||= ts.pressed.has('interact');
    }
    return it;
  }

  /** 倒れた仲間のそばに立つと蘇生（だれでも同じ速さ） */
  const reviving = new Map();
  function updateRevive(dt, me) {
    game.reviveProgress = null; // { id, k }：自分がいま蘇生している仲間と進み（HUD と 'ps' で使う）
    if (!me.alive) return;
    for (const p of game.players) {
      if (p === me || !p.downed) {
        reviving.delete(p.id);
        continue;
      }
      if (Math.hypot(p.pos.x - me.pos.x, p.pos.z - me.pos.z) > REVIVE.radius) {
        reviving.delete(p.id);
        continue;
      }
      const t = (reviving.get(p.id) || 0) + dt;
      reviving.set(p.id, t);
      const k = Math.min(1, t / REVIVE.time);
      if (!game.reviveProgress || k > game.reviveProgress.k) game.reviveProgress = { id: p.id, k };
      if (t >= REVIVE.time) {
        reviving.delete(p.id);
        game.teamEffect({ kind: 'revive', id: p.id });
        game.toast(`${p.name || '仲間'}を助け起こした！`, 1600);
      }
    }
  }

  /** 僧侶の近くにいると少しずつ回復 */
  function priestAura(dt, me) {
    if (!me.alive || me.hp >= me.maxHp) return;
    const J = JOBS.priest;
    if (game.players.some((o) => o.alive && o.jobId === 'priest' && Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) <= J.auraRadius)) {
      me.hp = Math.min(me.maxHp, me.hp + me.maxHp * J.auraRegen * (J.support ?? 1) * dt);
    }
  }

  /** 2体同時の部屋：ボス同士が重ならないように押し離す */
  function separateBosses() {
    const bs = game.bosses;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i];
        const c = bs[j];
        if (!a.alive || !c.alive || a.pos.y > 0 || c.pos.y > 0) continue;
        const dx = c.pos.x - a.pos.x;
        const dz = c.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz) || 0.01;
        const min = a.radius + c.radius;
        if (d < min) {
          const push = (min - d) / 2;
          a.pos.x -= (dx / d) * push;
          a.pos.z -= (dz / d) * push;
          c.pos.x += (dx / d) * push;
          c.pos.z += (dz / d) * push;
        }
      }
    }
  }

  // ---- 1フレームのゲーム更新 ----
  let saveTimer = 0;
  function step(dt, time, controlling, forced = null) {
    const intent = forced || (controlling ? readIntent() : idleIntent);
    const pr = game.state.progress;
    const me = game.me();

    if (!game.raid && game.fx.consumeStop(dt)) return; // ヒットストップ（協力プレイでは止めない）
    pr.stats.time += dt;
    // ボス戦が始まったら、自分の与ダメージ・回復量の集計を0から（撃破後の順位表）
    const fighting = game.bosses.some((b) => b.active && b.alive);
    if (fighting && !game.wasFighting && me) me.fight = { d: 0, h: 0 };
    game.wasFighting = fighting;
    // 部品ごとに保険（src/guard.js）をかける：どこかでエラーが出ても、ほかは止めない
    for (const p of game.players) guard(`プレイヤー ${p.name || p.jobId}`, () => p.update(dt, p === me ? intent : idleIntent));
    guard('ステージ', () => game.world.update(dt, time));
    /** ボス1体ずつ。エラーが出たボスは今の技をやめて休みに戻す */
    const bossStep = (b) => guard(`ボス ${b.key || ''}`, () => b.update(dt, time), () => b.recover?.());
    if (game.isClient) {
      // 参加者：ボス・雑魚・召喚物は見た目だけ
      guard('雑魚', () => game.enemies.update(dt, time));
      for (const b of game.bosses) bossStep(b);
      guard('召喚', () => game.allies.update(dt, time));
    } else {
      const sim = () => {
        guard('雑魚', () => game.enemies.update(dt, time));
        for (const b of game.bosses) bossStep(b);
        guard('ボスの押し合い', separateBosses);
        guard('召喚', () => game.allies.update(dt, time));
        if (!game.down) guard('エリア', () => updateAreaLogic(game, intent));
      };
      if (game.withMirror && game.raid) game.withMirror(sim);
      else sim();
    }
    if (game.isClient && !game.down) guard('エリア', () => updateAreaLogic(game, intent)); // 看板だけ
    guard('弾', () => game.projectiles.update(dt));
    guard('オーラ', () => game.auras.update(dt));
    guard('敵の見た目', () => game.enemyFx.update(dt));
    guard('スキルの見た目', () => game.skillFx.update(dt));
    guard('炎の壁・渦', () => game.hazards.update(dt));
    guard('ボスの技の見た目', () => game.bossVfx.update(dt));
    guard('設置スキル', () => updateJobZones(game, dt));
    guard('攻撃を消す範囲', () => game.eraser.update(dt));
    if (game.raid) {
      guard('蘇生', () => updateRevive(dt, me));
      guard('全滅判定', checkWipe);
      guard('通信', () => game.raid.update(dt));
    }
    guard('祈り', () => priestAura(dt, me));
    guard('変身', () => updateShift(dt));
    // 祈祷師の近くにいると必殺ゲージが少しずつ溜まる
    if (me.alive && game.players.some((o) => o !== me && o.alive && o.jobId === 'shaman' && Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) <= 8)) me.addGauge(1.5 * dt);
    saveTimer += dt;
    if (saveTimer > 45 && !game.bosses.some((b) => b.active)) {
      saveTimer = 0;
      game.autosave();
    }
  }

  start((dt, time) => {
    // 1フレームまるごとにも保険をかける（入力の締め・タッチの締めは必ず通す）
    guard('フレーム', () => frame(dt, time));
    input.endFrame();
    touch?.endFrame();
  });

  function frame(dt, time) {
    const ui = game.hudView;
    if (game.playing && !game.modal.open && !game.down && !game.trans && input.wasPressed('Escape')) {
      if (isPaused()) {
        // ロック解除で開いた直後の同じ Esc では閉じない
        if (performance.now() - pausedAt > 300) {
          hidePause();
          input.lockPointer();
        }
      } else pause();
    }
    const active = game.playing && !isPaused() && !game.modal.open && !isOverlayOpen();
    gameChat?.update(dt);
    if (active && gameChat && !gameChat.isOpen() && input.wasPressed('Enter')) gameChat.open(); // Enter：チャット
    if (active && !game.down && input.wasPressed('KeyV')) game.setView(game.cam.fps ? 'tps' : 'fps', true);
    if (active && !gameChat?.isOpen() && input.wasPressed('KeyM')) game.toast(settingsUi.toggleMute() ? '🔇 ミュート（M で戻す）' : '🔊 音を戻しました', 1400); // M：ミュート

    // カメラ操作（ロック中、または右ドラッグ）
    if (active && (input.mouse.locked || input.isDown('Mouse2'))) {
      game.cam.input({ dx: input.mouse.dx, dy: input.mouse.dy, wheel: input.mouse.wheel });
    } else if (active) game.cam.input({ wheel: input.mouse.wheel });
    if (touch) {
      if (active && (touch.state.lookDx || touch.state.lookDy)) game.cam.input({ dx: touch.state.lookDx, dy: touch.state.lookDy });
      touch.setVisible(active && !game.down && !game.trans);
      if (active) touch.update(game, game.me());
    }

    if (active && game.trans) {
      const tr = game.trans;
      tr.t += dt;
      if (tr.phase === 'out') {
        ui.fade(Math.min(1, tr.t / 0.35));
        if (tr.t >= 0.4) {
          loadArea(game, tr.to); // 次のステージ：HP・スタミナ全回復
          tr.phase = 'in';
          tr.t = 0;
          game.autosave();
        }
      } else {
        ui.fade(Math.max(0, 1 - tr.t / 0.4));
        if (tr.t >= 0.4) game.trans = null;
      }
    } else if (active && game.down) {
      game.down.t += dt;
      const me = game.me();
      me.model.root.rotation.x = -Math.min(1.5, game.down.t * 3);
      game.enemies.update(dt * 0.3, time);
      if (game.down.t > 1.8 && !game.down.shown) {
        game.down.shown = true;
        finishDown();
      }
    } else if (active) {
      step(dt, time, true);
    } else if (game.playing && game.raid && !game.modal.open) {
      // 協力プレイはポーズ中も世界が進む（操作だけ止める）
      step(dt, time, false);
    }

    if (game.playing) {
      if (active || game.raid) guard('エフェクト', () => game.fx.update(dt));
      const me = game.me();
      game.lights.follow(me.pos);
      guard('カメラ', () => game.cam.update(dt, me, game.world, game.fx.shakeOffset));
      guard('手元の武器', () => {
        game.vm.setVisible(game.cam.fps && me.alive);
        game.vm.update(dt, me, game.cam);
      });
      guard('画面の表示', () => ui.update(dt));
      guard('名前の表示', () => game.plates.update());
      if (active || game.raid) guard('エリアの空気', () => game.ambient.update(dt, time)); // effects/ambient.js
    }
  }

  // タイトル背景用に村を表示しておく
  loadArea(game, AREA_ORDER[0]);
  game.vm.setVisible(false);
  game.cam.update(0.016, game.me(), game.world, game.fx.shakeOffset);
  /** 右上の「ハブへ戻る」（shared が置くリンク）は、遊んでいる間はこのゲームのタイトルへ戻るボタンにする */
  function homeToTitle() {
    const a = document.querySelector('.g3-home');
    if (a && a.textContent !== '← タイトルへ') a.textContent = '← タイトルへ';
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.g3-home')) return;
    e.preventDefault();
    e.stopPropagation();
    title();
  }, true);

  title();
  // ?debug：自動テスト用（ロック解除でポーズしない・window.rpg で操作できる）
  if (new URLSearchParams(location.search).has('debug')) {
    window.rpg = game;
    game.noAutoPause = true;
    // stepWith：入力を指定して1フレーム進める（自動テスト用）
    let dbgT = 0;
    game.debug = {
      startRaid, startSolo, lobby, title, newProgress, applyTeamEffect, guardLog,
      stepWith(it, dt = 1 / 60) {
        dbgT += dt;
        step(dt, dbgT, false, Object.assign(emptyIntent({}), it));
        game.fx.update(dt);
      },
    };
  }
  return game;
}
