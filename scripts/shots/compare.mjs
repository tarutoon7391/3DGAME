// 2つのフォルダのスクショを画素単位で比べる：node scripts/shots/compare.mjs <A> <B> [--diff 差分の出力フォルダ]
// 分割などで「見た目が変わっていない」ことの確認に使う（全部 identical なら終了コード 0）
import { readdirSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { readPng, writePng } from './png.mjs';

const args = process.argv.slice(2);
const di = args.indexOf('--diff');
const diffDir = di >= 0 ? args[di + 1] : null;
const [a, b] = args.filter((x, i) => !x.startsWith('--') && !(i > 0 && args[i - 1] === '--diff'));
if (!a || !b) {
  console.error('使い方: node scripts/shots/compare.mjs <フォルダA> <フォルダB> [--diff 出力フォルダ]');
  process.exit(1);
}
if (diffDir) mkdirSync(diffDir, { recursive: true });
let changed = 0;
for (const name of readdirSync(a).filter((f) => f.endsWith('.png')).sort()) {
  const pb = path.join(b, name);
  if (!existsSync(pb)) { console.log(`MISSING  ${name}（${b} に無い）`); changed++; continue; }
  const A = readPng(path.join(a, name));
  const B = readPng(pb);
  if (A.width !== B.width || A.height !== B.height) { console.log(`SIZE     ${name} ${A.width}x${A.height} vs ${B.width}x${B.height}`); changed++; continue; }
  let diffPx = 0, maxD = 0, sumD = 0;
  const out = diffDir ? new Uint8Array(A.data.length) : null;
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
    if (d) { diffPx++; sumD += d; if (d > maxD) maxD = d; }
    if (out) { const g = (A.data[i] + A.data[i + 1] + A.data[i + 2]) / 12; out[i] = d ? 255 : g; out[i + 1] = d ? Math.max(0, 255 - d * 4) : g; out[i + 2] = d ? 0 : g; out[i + 3] = 255; }
  }
  const total = A.width * A.height;
  if (!diffPx) console.log(`SAME     ${name}`);
  else {
    changed++;
    console.log(`DIFF     ${name}  違う画素 ${diffPx}（${(diffPx / total * 100).toFixed(3)}%）最大差 ${maxD} 平均差 ${(sumD / diffPx).toFixed(1)}`);
    if (out) writePng(path.join(diffDir, name), { width: A.width, height: A.height, data: out });
  }
}
process.exitCode = changed ? 1 : 0;
