// 基本操作の確認（統合のたびに manager が回す）：node scripts/shots/playtest.mjs [--areas forest,castle] [--q low|high] [--gpu default|high]
// 全エリアで、ひとりプレイを始めて「歩く・通常攻撃・Q/E/C/R・回避・視点の切り替え」を偽の時計で数秒ずつ行い、
// コンソールエラー・毎フレームの処理の保険（guard）に引っかかったエラー・自分が動けたかを確かめる。全部 OK なら終了コード 0
import { startServer, launch, openGame, setupScene } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const ALL = ['forest', 'canyon', 'dungeon', 'castle', 'abyss', 'wilds', 'dusk', 'frost', 'sea', 'lava', 'space', 'sky', 'machine', 'hell'];
const areas = opt('areas', '').split(',').filter(Boolean);
const quality = opt('q', '');
const gpu = opt('gpu', 'default');
const JOBS = ['swordsman', 'mage', 'knight', 'lancer', 'gunner', 'samurai']; // エリアごとに順に使う（いろいろな技を通す）

const { server, base } = await startServer();
const browser = await launch({ gpu });
let failed = 0;
try {
  for (const [i, area] of (areas.length ? areas : ALL).entries()) {
    const job = JOBS[i % JOBS.length];
    const { ctx, page, errors } = await openGame(browser, base, { seed: 800 + i, fakeClock: true, quality });
    const sc = { area, step: 0, job, view: 'tps', seed: 800 + i, cam: { yaw: Math.PI } };
    await setupScene(page, sc);
    const run = (ms) => page.clock.runFor(ms);
    const pos = () => page.evaluate(() => { const me = window.rpg.me(); return { x: me.pos.x, z: me.pos.z, hp: me.hp, alive: me.alive }; });
    await run(500);
    const p0 = await pos();
    await page.mouse.move(960, 540);
    // 歩く（前へ 1.5 秒、右へ 0.5 秒）
    await page.keyboard.down('KeyW'); await run(1500); await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyD'); await run(500); await page.keyboard.up('KeyD');
    const p1 = await pos();
    // 通常攻撃（クリック4回）
    for (let k = 0; k < 4; k++) { await page.mouse.down(); await run(150); await page.mouse.up(); await run(150); }
    // 技・回避
    for (const key of ['KeyQ', 'KeyE', 'KeyC', 'Space', 'KeyR']) { await page.keyboard.press(key); await run(700); }
    // 視点の切り替え（一人称 → 三人称）
    await page.keyboard.press('KeyV'); await run(600);
    await page.keyboard.press('KeyV'); await run(600);
    const p2 = await pos();
    const guard = await page.evaluate(() => (window.rpg.debug.guardLog?.() ?? []).slice?.(0, 5) ?? []);
    const errs = errors.filter((e) => !/favicon/.test(e));
    const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const ng = errs.length || guard.length || moved < 0.5;
    if (ng) failed++;
    console.log(`${ng ? 'NG' : 'OK'}  ${area.padEnd(8)} ${job.padEnd(10)} 移動 ${moved.toFixed(1)}m  HP ${Math.round(p2.hp)}${errs.length ? `  エラー: ${errs.slice(0, 3).join(' / ')}` : ''}${guard.length ? `  guard: ${JSON.stringify(guard).slice(0, 300)}` : ''}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `NG ${failed} 件` : '全エリア OK');
if (failed) process.exitCode = 1;
