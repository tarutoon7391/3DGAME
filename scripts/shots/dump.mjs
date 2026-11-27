// 場面の位置関係を調べる（開発用）：node scripts/shots/dump.mjs [area ...]
import { startServer, launch, openGame, setupScene } from './lib.mjs';
import { SCENES } from './scenes.mjs';

const want = process.argv.slice(2);
const { server, base } = await startServer();
const browser = await launch({ gpu: 'high' });
try {
  for (const sc of SCENES.filter((s) => !want.length || want.includes(s.id) || want.includes(s.area))) {
    const { ctx, page, errors } = await openGame(browser, base, { seed: sc.seed });
    await setupScene(page, sc);
    await page.clock.runFor(100);
    console.log(sc.id, JSON.stringify(await page.evaluate(() => window.__shot.dump())));
    if (errors.length) console.log('  errors:', errors.slice(0, 5));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
