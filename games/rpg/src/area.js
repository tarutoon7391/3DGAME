// エリアの読み込み・ゲート遷移・調べる・ボス部屋の開始（ライトは lighting/lights.js、空気の演出は effects/ambient.js）
import { AREAS, COURSES, courseOf } from './data/areas.js';
import { createWorld } from './world/build.js';
import { createBoss } from './boss.js';
import { RAID_SCALE, STAGE1_SCALE } from './data/jobs.js';
import { clearJobZones } from './jobs.js';

/**
 * 部屋のボスを作る（参加者のブラウザでは見た目だけの puppet。人数で HP を増やす）
 * 部屋の定義 bd に pair（[{ key, x, z }, ...]）があれば2体同時。戻り値はボスの配列
 */
export function makeRoom(game, bd, idx) {
  // 新しいボス：双子の入れ替わりの印は消して、また青から
  for (const p of game.players) {
    p.swapMark = null;
    p.swapN = 0;
  }
  game.skillFx?.twinMarkClear?.();
  const o = { puppet: !!game.isClient, scale: courseOf(game.state.progress.area) === COURSES[0] ? STAGE1_SCALE : RAID_SCALE(game.players.length) };
  const list = bd.pair || [{ key: bd.key, x: bd.x, z: bd.z }];
  return list.map((m, sub) => createBoss(game, m.key, m.x, m.z, idx, { ...o, sub }));
}

function disposeBosses(game) {
  for (const b of game.bosses) b.dispose();
  game.bosses = [];
}

/**
 * エリアを作り直してプレイヤーを入口に置く（HP・スタミナは全回復）
 * ボスが複数いるエリアでは progress.bossStep（倒したボスの数）から再開する：倒したボスは出さず、その次のボスの部屋の前から
 */
export function loadArea(game, id) {
  const pr = game.state.progress;
  if (pr.area !== id) pr.bossStep = 0; // 別のステージに入ったら最初のボスから
  const step = pr.bossStep || 0;
  game.enemies.clear();
  game.projectiles.clear();
  game.allies?.clear();
  game.hazards?.clear();
  game.bossVfx?.clear();
  clearJobZones();
  game.eraser?.clear();
  game.fx.clear();
  disposeBosses(game);
  game.ambient?.clear(); // エリアの空気の演出（effects/ambient.js）
  if (game.world) game.world.dispose();

  const def = AREAS[id];
  game.world = createWorld(id, game);
  game.lights.apply(def);
  if (step === 0 && !game.isClient) for (const [type, ex, ez] of def.enemies || []) game.enemies.spawn(type, ex, ez);
  // 迷路：番人と雑魚
  const seals = game.world.extra.seals || [];
  for (const [type, ex, ez, sealId] of game.world.extra.spawns || []) {
    const e = game.enemies.spawn(type, ex, ez, sealId);
    if (sealId >= 0) seals[sealId].guards.push(e);
  }
  const bd = def.bosses?.[step];
  if (bd) {
    game.bosses = makeRoom(game, bd, step);
    // 途中から：その部屋の扉だけ開けておく
    if (step > 0) game.world.extra.doors?.forEach((set, i) => set(i === bd.door, true));
  }
  // 自分以外のプレイヤーも入口（再開地点）の近くへ
  const sp = (step > 0 && bd?.respawn) || def.spawn;
  // 4人ずつ横に並べる（8人なら2列。入口通路の幅に収まるように）
  game.players.forEach((p, i) => {
    const row = Math.floor(i / 4);
    const inRow = Math.min(4, game.players.length - row * 4);
    p.reset(sp.x + ((i % 4) - (inRow - 1) / 2) * 1.6, sp.z + row * 1.8, Math.PI);
  });
  game.state.progress.area = id;
  game.cam.snapBehind(Math.PI);
  if (def.camPitch) game.cam.setTpsPitch(def.camPitch);
  game.sound.bgm(def.bgm);
  game.hudView.banner(def.name);
  game.hudView.refresh();
  game.ambient?.area(id, def); // エリアの空気の演出（effects/ambient.js）
}

/** 結界：番人が全滅したら開く（雑魚を倒すたびに呼ぶ） */
export function checkSeals(game) {
  for (const s of game.world.extra.seals || []) {
    if (s.open || s.guards.some((e) => e.alive)) continue;
    s.open = true;
    s.col.off = true;
    game.sound.se('seal');
    game.fx.burst(s.x, 1.5, s.z, 0xff8a80, 30, { speed: 5, up: 4, life: 0.8 });
    const left = game.world.extra.seals.filter((o) => !o.open).length;
    game.toast(left ? `結界が消えた！（残り ${left}）` : '最後の結界が消えた！ 出口へ急げ', 2400);
  }
}

/** 次の結界（まだ閉じているもののうち、正解ルートで一番手前）と残りの番人の数 */
export function nextSeal(game) {
  const seals = game.world?.extra.seals;
  if (!seals) return null;
  const s = seals.find((o) => !o.open);
  if (!s) return { done: true, total: seals.length };
  return { done: false, left: s.guards.filter((e) => e.alive).length, opened: seals.filter((o) => o.open).length, total: seals.length };
}

/** 毎フレーム：ゲート・調べる・ボス部屋 */
export function updateAreaLogic(game, intent) {
  const me = game.me();
  const w = game.world;
  // ゲート（次のステージへ）
  for (const g of w.gates) {
    if (Math.hypot(me.pos.x - g.x, me.pos.z - g.z) > 2.1) continue;
    game.startTransition(g.to);
    return;
  }
  // 調べる（看板）
  let best = null;
  let bd = Infinity;
  for (const it of w.interactables) {
    if (!it.active) continue;
    const d = Math.hypot(me.pos.x - it.x, me.pos.z - it.z);
    if (d < it.r && d < bd) {
      bd = d;
      best = it;
    }
  }
  game.hudView.setPrompt(best ? best.label : '');
  if (best && intent.interact) best.action(game);

  // ボス部屋に誰かが入ったら戦闘開始（後ろの扉を閉じる）。参加者はホストの合図を待つ
  if (game.isClient) return;
  const b = game.bosses[0];
  const room = b && w.def.bosses?.[b.idx];
  if (room && !b.active && game.bosses.some((o) => o.alive) && game.players.some((p) => p.alive && p.pos.z < room.triggerZ)) {
    for (const o of game.bosses) o.wake(); // 2体同時の部屋は両方いっぺんに目覚める
    setDoor(game, room.door, false);
    // 扉の外に残っている人は部屋の中へ呼び寄せる
    const dz = w.def.doors?.[room.door]?.z;
    if (dz !== undefined) gather(game, room.triggerZ - 1, dz);
    const last = b.idx === w.def.bosses.length - 1;
    const names = game.bosses.map((o) => o.name).join(' ＆ ');
    game.sound.bgm(last && w.def.castle ? 'lastboss' : 'boss');
    game.hudView.banner(last ? names : `${room.label || '中ボス'}　${names}`);
  }
}

/**
 * ボスが倒れきったとき（boss.js から）。まだ次のボスがいれば奥の扉を開けて次へ、
 * 最後のボスなら次のステージへ（なければクリア）
 */
export function bossDown(game, b) {
  game.withMirror ? game.withMirror(() => bossDownInner(game, b)) : bossDownInner(game, b);
}
function bossDownInner(game, b) {
  const w = game.world;
  const def = w.def;
  const list = def.bosses || [];
  const pr = game.state.progress;
  const next = list[b.idx + 1];
  // 2体同時の部屋：もう1体が残っていればまだ続く
  const rest = game.bosses.filter((o) => o.alive);
  if (rest.length) {
    game.toast(`${b.name}を倒した！ 残るは ${rest.map((o) => o.name).join('・')}`, 2600);
    return;
  }
  game.projectiles.clearEnemyShots(); // 残った弾は消す
  showRanking(game, game.bosses.map((o) => o.name).join('・'));
  if (next) {
    pr.bossStep = b.idx + 1;
    for (const e of game.enemies.list) if (e.alive) e.takeHit(game, 9999, 0, 0, 0); // 手下も消える
    setDoor(game, next.door, true);
    game.raid?.event('step', pr.bossStep);
    game.onBossStep(pr.bossStep); // 全回復・蘇生（自分）
    disposeBosses(game);
    game.bosses = makeRoom(game, next, b.idx + 1);
    game.sound.bgm(def.bgm);
    game.sound.se('seal');
    const left = list.length - (b.idx + 1);
    game.toast(`${b.name}を倒した！ HP が全回復した。奥の扉が開いた（残り ${left} 部屋）`, 3200);
    game.autosave();
    return;
  }
  if (def.next) {
    game.toast(`${b.name}を倒した！ さらに奥へ……`, 2600);
    game.startTransition(def.next);
    return;
  }
  game.onBossDefeated();
}

/**
 * 撃破後の順位表：与えたダメージと回復量の上位3人（ホストが作って参加者にも出す）
 * 自分の分は手元の集計、ほかの人の分は 'ps' で届いた値（sd・sh）
 */
function showRanking(game, title) {
  const rows = game.players.map((p) => {
    const f = p.remote ? { d: p.net?.sd || 0, h: p.net?.sh || 0 } : p.fight || { d: 0, h: 0 };
    return { name: p.name || p.job.name, job: p.name ? p.job.name : '', d: Math.round(f.d), h: Math.round(f.h) }; // 名前が無ければ職業名だけ
  });
  const top = (k) => rows.filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 3).map((r) => [r.name, r.job, r[k]]);
  const data = { title, dmg: top('d'), heal: top('h') };
  game.hudView.ranking(data);
  game.raid?.event('rank', data);
}

/** 扉の開け閉め（ホスト。参加者にも伝える） */
export function setDoor(game, i, open) {
  game.world.extra.doors?.[i]?.(open);
  game.raid?.event('door', i, open);
}

/** z が doorZ より手前（入口側）にいる人を (0, toZ) へ呼び寄せる（ホスト。参加者にも伝える） */
export function gather(game, toZ, doorZ) {
  game.raid?.event('gather', toZ, doorZ);
  game.gatherLocal(toZ, doorZ);
}
