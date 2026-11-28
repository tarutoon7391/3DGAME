// スクショ撮影：node scripts/shots/shoot.mjs <出力フォルダ> [--only 01_forest,03_wilds] [--gpu high|default] [--set main|verify] [--q low|high]
// 例：node scripts/shots/shoot.mjs screenshots/before
// 評価用（screenshots/round-N）は --q を付けない＝ゲームの既定の画質（high）で撮る
// 場面は scenes.mjs で固定。時計を止めて 1/60 秒ずつ進めるので、同じコードなら同じ絵になる
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { startServer, launch, openGame, setupScene, runActions, VIEWPORT } from './lib.mjs';
import { SCENES, VERIFY_SCENES, FX_SCENES } from './scenes.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const outDir = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!outDir) {
  console.error('使い方: node scripts/shots/shoot.mjs <出力フォルダ> [--only id,id] [--gpu high|default]');
  process.exit(1);
}
const only = opt('only', '').split(',').filter(Boolean);
const gpu = opt('gpu', 'high');
const set = opt('set', 'main'); // main = 評価用の5場面、verify = 分割・統合の確認用（全エリアなど）、fx = 技と弾の見た目の確認用（14職×通常攻撃と Q）
const quality = opt('q', ''); // 画質を固定するとき（low / high）。省略時はゲームの既定
const scenes = (set === 'verify' ? VERIFY_SCENES : set === 'fx' ? FX_SCENES : SCENES).filter((s) => !only.length || only.includes(s.id));
mkdirSync(outDir, { recursive: true });

const { server, base } = await startServer();
const browser = await launch({ gpu });
const meta = { viewport: VIEWPORT, gpu, quality: quality || 'default', commit: '', renderer: '', scenes: [] };
try { meta.commit = execSync('git rev-parse --short HEAD').toString().trim(); } catch { /* git なしでも撮れる */ }
let failed = 0;
try {
  for (const sc of scenes) {
    const { ctx, page, errors } = await openGame(browser, base, { seed: sc.seed, gameSeed: sc.gameSeed, fakeClock: true, freezeCss: set === 'verify', quality });
    if (!meta.renderer) {
      meta.renderer = await page.evaluate(() => {
        const gl = window.rpg.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      });
    }
    await setupScene(page, sc);
    await runActions(page, sc, { fakeClock: true });
    // 最後に描いたフレームが画面に出るまで本物の時間で少し待つ（ゲームの時計は止まったまま）
    await page.waitForTimeout(400);
    const file = path.join(outDir, `${sc.id}.png`);
    await page.screenshot({ path: file, type: 'png' });
    const state = await page.evaluate(() => window.__shot?.dump?.() ?? null);
    const guard = await page.evaluate(() => (window.rpg.debug.guardLog?.() ?? []).slice?.(0, 5) ?? []);
    const errs = errors.filter((e) => !/favicon/.test(e));
    meta.scenes.push({ id: sc.id, title: sc.title, file: path.basename(file), state, errors: errs, guard });
    console.log(`${errs.length ? 'NG' : 'OK'}  ${file}${errs.length ? `  エラー: ${errs.slice(0, 3).join(' / ')}` : ''}`);
    if (errs.length) failed++;
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(path.join(outDir, 'shots.json'), JSON.stringify(meta, null, 2));
console.log(`GPU: ${meta.renderer}`);
if (failed) process.exitCode = 1;
