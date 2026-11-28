// 撮影・計測の共通部品：サーバー起動、Chrome 起動、毎回同じ条件でのページ準備、場面の組み立て
// 同じ条件 = 画面 1920x1080・DPR1・Math.random の種を固定・（撮影時は）時計を止めて 1/60 秒ずつ進める
import { chromium } from 'playwright-core';
import { createServer } from '../../server.js';

export const VIEWPORT = { width: 1920, height: 1080 };
// GPU：high = 高性能 GPU を優先して起動（学校 PC では RTX 4050）、default = Chrome が普段選ぶ方（学校 PC は Intel UHD、家 PC は Radeon 860M）
// 目標の端末は「既定 GPU のノート PC」＝ default。画質 q=low で 60fps 以上（docs/visual-plan.md）
export const GPU_ARGS = {
  high: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'],
  default: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
};
// fps 計測用：垂直同期とフレーム上限を外して、描画の重さそのものを測る
export const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
// 偽の時計の開始時刻（Date を使うコードがあっても毎回同じになるように）
const CLOCK_START = new Date('2026-11-27T12:00:00+09:00');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** ゲームのサーバーを空いているポートで起動する */
export async function startServer() {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

/** ヘッドレス Chrome（インストール済みのもの）を起動する */
export function launch({ gpu = 'high', uncapped = false } = {}) {
  return chromium.launch({ channel: 'chrome', headless: true, args: [...GPU_ARGS[gpu], ...(uncapped ? UNCAPPED : [])] });
}

/** 撮影時だけ使う：WebGL の描画バッファを保持する（描いた絵そのものは変わらない） */
const PRESERVE_SCRIPT = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
    return orig.call(this, type, attrs);
  };
})();`;

/** 撮影時だけ使う：偽の時計の performance.now() を 16ms 単位に丸める（rAF の時刻はもともと 16ms 刻み） */
const QUANTIZE_SCRIPT = `(() => {
  const now = performance.now.bind(performance);
  performance.now = () => Math.floor(now() / 16) * 16;
})();`;

/**
 * Math.random（見た目用）を種つきの乱数（mulberry32）に置き換え、ゲーム用の乱数（util.js の grand）の種も固定するスクリプト
 * 見た目用とゲーム用は別の列なので、見た目のコードの乱数の使い方が変わっても、ボスや敵の動き（＝撮る場面）は変わらない
 */
function seedScript(seed, gameSeed) {
  return `(() => {
    window.__rpgSeed = ${(gameSeed ?? (seed ^ 0x5bd1e995)) >>> 0};
    let s = ${seed >>> 0};
    Math.random = function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();`;
}

/**
 * ゲームを開く（?debug で window.rpg を使えるようにする）
 * fakeClock = true なら時計を止めた状態で開き、page.clock.runFor() で進めた分だけゲームが動く
 * quality = 'low' | 'high' なら ?q= を付けて画質を固定する（省略時はゲームの既定＝high）
 * gameSeed：ゲーム用の乱数（ボスの技選び・敵の動き）の種。省略時は seed から決める（場面ごとに scenes.mjs で指定できる）
 */
export async function openGame(browser, base, { seed = 1, gameSeed, fakeClock = true, freezeCss = false, quality = '' } = {}) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  if (freezeCss) {
    // 確認用の撮影だけ：CSS のアニメーションは本物の時間で動くので、最初の状態で止めて毎回同じにする
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  }
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  // ファビコンは無いので 404 をコンソールに出さない（ゲームの見た目には関係ない）
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204, body: '' }));
  await page.addInitScript(seedScript(seed, gameSeed));
  if (fakeClock) {
    // 撮影時だけ：WebGL の描画バッファを保持して、最後に描いたフレームが確実に写るようにする（描画結果そのものは変わらない）
    await page.addInitScript(PRESERVE_SCRIPT);
    // install だけだと時間は普通に流れるので、すぐ止める（以後は runFor で進めた分だけ動く）
    await page.clock.install({ time: CLOCK_START });
    await page.clock.pauseAt(new Date(CLOCK_START.getTime() + 1000));
    // 止める前に本物の時間が 1〜2ms 漏れるので、performance.now() を 16ms 単位に丸めてそろえる
    // （偽の時計の後に入れる必要があるので install の後で追加する）
    await page.addInitScript(QUANTIZE_SCRIPT);
  }
  await page.goto(`${base}/games/rpg/?debug${quality ? `&q=${quality}` : ''}`, { waitUntil: 'load' });
  // 偽の時計だと rAF が動かないので、準備完了は Node 側で待つ
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => !!(window.rpg && window.rpg.debug))) break;
    await sleep(100);
  }
  return { ctx, page, errors };
}

/** 場面を組み立てる：ステージ・ボスの部屋・職業・視点・立ち位置・カメラ */
export async function setupScene(page, sc) {
  await page.evaluate(async (sc) => {
    const g = window.rpg;
    if (sc.ui === 'title') return; // タイトル画面のまま撮る
    if (sc.ui === 'lobby') { g.debug.lobby(); return; } // 準備画面（ステージ2の職業選択）
    // タイトルの画面を閉じてから、ひとりプレイでそのステージを始める
    const menu = await import('/games/rpg/src/ui/menu.js');
    menu.closeMenu();
    const pr = g.debug.newProgress(sc.area);
    pr.bossStep = sc.step || 0;
    g.debug.startSolo(pr, sc.job || 'swordsman');
    g.setView(sc.view || 'tps');
    g.me().invuln = 1e9; // 撮影中にやられて画面が変わらないように（見た目には出ない）
    window.__shot = {
      place(p) {
        const me = g.me();
        if (p.x !== undefined) me.pos.x = p.x;
        if (p.z !== undefined) me.pos.z = p.z;
        if (p.yaw !== undefined) me.yaw = p.yaw;
      },
      cam(c) {
        const r = g.cam;
        if (c.yaw !== undefined) r.yaw = c.yaw;
        if (c.look !== undefined) r.look = c.look;
        if (c.pitch !== undefined) r.tps.pitch = c.pitch;
        if (c.dist !== undefined) { r.tps.dist = c.dist; r.tps.curDist = c.dist; }
      },
      dump() {
        const me = g.me();
        const def = g.world?.def;
        return {
          area: g.state.progress.area, step: g.state.progress.bossStep,
          me: { x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), yaw: +me.yaw.toFixed(3) },
          bosses: g.bosses.map((b) => ({ key: b.key, x: +b.pos.x.toFixed(2), z: +b.pos.z.toFixed(2), active: !!b.active })),
          room: def?.bosses?.[g.state.progress.bossStep || 0] ? { triggerZ: def.bosses[g.state.progress.bossStep || 0].triggerZ } : null,
          spawn: def?.spawn, cam: { yaw: g.cam.yaw, pitch: g.cam.tps.pitch, dist: g.cam.tps.dist, fps: g.cam.fps },
        };
      },
    };
    if (sc.player) window.__shot.place(sc.player);
    if (sc.cam) window.__shot.cam(sc.cam);
  }, sc);
}

/** 場面の台本（actions）を時刻順に実行する。偽の時計なら runFor、本物の時計なら待つ */
export async function runActions(page, sc, { fakeClock = true } = {}) {
  let now = 0;
  const advance = async (ms) => {
    if (ms <= 0) return;
    if (fakeClock) await page.clock.runFor(ms);
    else await sleep(ms);
    now += ms;
  };
  for (const a of sc.actions || []) {
    await advance(a.at - now);
    if (a.player) await page.evaluate((p) => window.__shot.place(p), a.player);
    if (a.cam) await page.evaluate((c) => window.__shot.cam(c), a.cam);
    if (a.key) await page.keyboard.press(a.key);
    if (a.mouse === 'down') { await page.mouse.move(960, 540); await page.mouse.down(); } // 通常攻撃（押しっぱなしで出し続ける）
    if (a.mouse === 'up') await page.mouse.up();
  }
  await advance(sc.shotAt - now);
}
