// fps 計測：node scripts/shots/fps.mjs [--gpu high|default|both] [--seconds 4] [--repeat 3] [--json 出力ファイル] [--only id,id]
// 撮影と同じ場面を本物の時間で動かし、垂直同期とフレーム上限を外して「描画の重さ」を測る（1920x1080・DPR1）
// high = RTX 4050（目標の端末：60fps 以上）、default = Chrome が普段選ぶ GPU（このPCでは Intel UHD。参考値）
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { startServer, launch, openGame, setupScene, runActions, sleep } from './lib.mjs';
import { SCENES } from './scenes.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const gpuOpt = opt('gpu', 'both');
const seconds = Number(opt('seconds', '4'));
const repeat = Number(opt('repeat', '3'));
const jsonOut = opt('json', '');
const only = opt('only', '').split(',').filter(Boolean);
const gpus = gpuOpt === 'both' ? ['high', 'default'] : [gpuOpt];
const scenes = SCENES.filter((s) => !only.length || only.includes(s.id));

const { server, base } = await startServer();
const result = { seconds, repeat, viewport: '1920x1080', vsync: false, commit: '', gpus: {} };
try { result.commit = execSync('git rev-parse --short HEAD').toString().trim(); } catch { /* なくてもよい */ }
try {
  for (const gpu of gpus) {
    const browser = await launch({ gpu, uncapped: true });
    const rows = [];
    let renderer = '';
    for (const sc of scenes) {
      const { ctx, page, errors } = await openGame(browser, base, { seed: sc.seed, fakeClock: false });
      if (!renderer) {
        renderer = await page.evaluate(() => {
          const gl = window.rpg.renderer.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        });
      }
      await setupScene(page, sc);
      await runActions(page, sc, { fakeClock: false });
      await sleep(1000); // シェーダーのコンパイルなどが落ち着くまで
      // seconds 秒ずつ repeat 回測って中央値（ノートPCの電源状態などで揺れるため）
      const samples = [];
      let m = null;
      for (let k = 0; k < repeat; k++) {
        m = await page.evaluate(async (sec) => {
          const ts = [];
          await new Promise((res) => {
            const f = (t) => { ts.push(t); if (t - ts[0] < sec * 1000) requestAnimationFrame(f); else res(); };
            requestAnimationFrame(f);
          });
          const info = window.rpg.renderer.info.render;
          return { fps: (ts.length - 1) / ((ts[ts.length - 1] - ts[0]) / 1000), calls: info.calls, triangles: info.triangles };
        }, seconds);
        samples.push(m.fps);
      }
      samples.sort((a, b) => a - b);
      const median = samples[Math.floor(samples.length / 2)];
      const errs = errors.filter((e) => !/favicon/.test(e));
      rows.push({ id: sc.id, fps: +median.toFixed(1), samples: samples.map((v) => +v.toFixed(1)), calls: m.calls, triangles: m.triangles, errors: errs.length });
      await ctx.close();
    }
    await browser.close();
    result.gpus[gpu] = { renderer, rows };
    console.log(`\n[${gpu}] ${renderer}`);
    console.log('場面             平均fps（中央値）  draw  三角形   （各回）');
    for (const r of rows) console.log(`${r.id.padEnd(14)} ${String(r.fps).padStart(12)} ${String(r.calls).padStart(9)} ${String(r.triangles).padStart(7)}   ${r.samples.join(' / ')}${r.errors ? `  エラー${r.errors}件` : ''}`);
    const min = Math.min(...rows.map((r) => r.fps));
    console.log(`最低: ${min} fps（垂直同期なしの値。目標は high で 60 以上）`);
  }
} finally {
  server.close();
}
if (jsonOut) {
  mkdirSync(path.dirname(jsonOut), { recursive: true });
  writeFileSync(jsonOut, JSON.stringify(result, null, 2));
}
