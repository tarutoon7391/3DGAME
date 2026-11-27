// 一時的：castle を何回も撮って「状態のハッシュ」と「画像のハッシュ」を並べる
import { createHash } from 'node:crypto';
import { startServer, launch, openGame, setupScene, runActions } from './lib.mjs';
import { SCENES } from './scenes.mjs';
const id = process.argv[2] || '02_castle';
const N = +(process.argv[3] || 6);
const sc = SCENES.find((s) => s.id === id);
const { server, base } = await startServer();
const browser = await launch({ gpu: 'high' });
for (let run = 0; run < N; run++) {
  const { ctx, page } = await openGame(browser, base, { seed: sc.seed });
  await page.evaluate(() => { const r = Math.random; let n = 0; Math.random = () => { n++; return r(); }; window.__rn = () => n; });
  await setupScene(page, sc);
  await runActions(page, sc);
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => {
    const g = window.rpg; const a = [];
    g.scene.traverse((o) => { if (o.isLight) a.push(o.intensity.toFixed(9), o.position.toArray().join(',')); if (o.isMesh && o.visible) a.push(o.matrixWorld.elements.map((v) => v.toFixed(6)).join(',')); });
    a.push(g.camera.matrixWorld.elements.join(','));
    return { rn: window.__rn(), s: a.join('|'), info: JSON.stringify(g.renderer.info.render), now: performance.now() };
  });
  const img = await page.screenshot({ type: 'png' });
  const h = (x) => createHash('sha1').update(x).digest('hex').slice(0, 10);
  console.log(`run${run} rn=${st.rn} now=${st.now} state=${h(st.s)} info=${st.info} img=${h(img)}`);
  await ctx.close();
}
await browser.close();
server.close();
