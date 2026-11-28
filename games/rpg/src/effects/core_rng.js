// 見た目の乱数のきまり（W4 CORE）
//
// three のオブジェクト（形・材質・メッシュ・テクスチャ）は作るたびに UUID のため Math.random を4回使う。
// 作る物の数が前の実装と変わると、全体の乱数の列（松明の揺らぎの位相や、ほかのエフェクトの乱数）がずれてしまうので、
// 前の実装より多く作る物は quietly() の中で作る（そのあいだだけ Math.random を自前の種つき乱数に差し替える）。
// 初期化では、前の実装が使っていたのと同じ回数だけ skipRandom() で全体の乱数を進める
import { seeded } from '../util.js';

const rng = seeded(0x9e3779b9);

/** fn の中で作る three のオブジェクトが、全体の Math.random を使わないようにする */
export function quietly(fn) {
  const orig = Math.random;
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

/** 全体の Math.random を n 回だけ進める（前の実装が使っていた回数に合わせる） */
export function skipRandom(n) {
  for (let i = 0; i < n; i++) Math.random();
}
