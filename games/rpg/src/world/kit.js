// ワールドの飾りの共通部品（W3 ワールド担当）：決まった乱数・ノイズ・形の組み立て・インスタンス配置・画質で出し分けるグループ
// 形はすべて手続き生成（外部アセットなし）。材質は ctx.mat（W2）を通す。光る物は ctx.extra.glows に載せる（光そのものは W1）
// 配置の乱数は Math.random を直接使わず、決まった種の乱数（makeRng）で作る（同じコードなら毎回同じ形と配置になる）。
// なお three.js は物を作るたびに Math.random を使う（uuid）ので、物の数が変わると Math.random の後の列はずれる
// （見た目だけ。ゲームの乱数 grand は別の列なので、ボスや敵の動きは変わらない。docs/visual-plan.md §4）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../util.js';
import { isHigh, onQualityChange } from '../quality.js';

/** 種つきの乱数と、よく使う引き方 */
export function makeRng(seed) {
  const r = seeded(seed);
  return {
    r,
    range: (a, b) => a + (b - a) * r(),
    int: (a, b) => a + Math.floor(r() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
    sign: () => (r() < 0.5 ? -1 : 1),
  };
}

// ---- 値ノイズ：位置だけで決まるので、同じ位置の頂点は同じだけ動く（形に割れ目ができない） ----
function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** -1〜1 のなめらかなノイズ */
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const w = smooth(z - zi);
  const a = mix(mix(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), mix(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v);
  const b = mix(mix(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), mix(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v);
  return mix(a, b, w) * 2 - 1;
}

/** 重ねたノイズ（細かい凸凹まで）。おおよそ -1〜1 */
export function fbm3(x, y, z, oct = 3) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x * f, y * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

// ---- 形の組み立て ----
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** 頂点を位置の関数で動かす（fn(v) が v を書き換える）。法線は計算し直す */
export function displace(geo, fn) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    fn(_v, i);
    p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** 形を置く（位置・回転・大きさ）。元の geometry を書き換えて返す */
export function place(geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  _m.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(s[0], s[1], s[2]));
  geo.applyMatrix4(_m);
  return geo;
}

/**
 * いくつもの形を1つにまとめる（描く回数を減らす）。parts は geometry の配列（place 済み）。
 * 位置・法線・UV だけにそろえ、添字なし（面ごとの頂点）にしてまとめる。元の geometry は捨てる。
 * indexed：全部が添字つき（BoxGeometry など）なら添字のまままとめる（頂点を共有するので描くのが軽い）
 */
export function merge(parts, { indexed = false } = {}) {
  const keep = indexed && parts.every((g) => g.index);
  const list = parts.map((g) => {
    const n = g.index && !keep ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    return n;
  });
  const out = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return out;
}

// ---- 配置 ----
const _o = new THREE.Object3D();
const _c = new THREE.Color();

/**
 * 同じ形を大量に置く（InstancedMesh）。items：{ x, y, z, rx, ry, rz, s, sx, sy, sz, c }
 *   s は全体の倍率、sx・sy・sz は軸ごとの倍率。c は色の掛け算（[r, g, b]。1 で材質の色そのまま）
 * 空なら何も作らない
 */
export function instances(parent, geometry, material, items, { cast = false, receive = false } = {}) {
  if (!items.length) {
    geometry.dispose();
    return null;
  }
  const im = new THREE.InstancedMesh(geometry, material, items.length);
  const colored = items.some((it) => it.c);
  items.forEach((it, i) => {
    _o.position.set(it.x, it.y ?? 0, it.z);
    _o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    const s = it.s ?? 1;
    _o.scale.set(s * (it.sx ?? 1), s * (it.sy ?? 1), s * (it.sz ?? 1));
    _o.updateMatrix();
    im.setMatrixAt(i, _o.matrix);
    if (colored) {
      const c = it.c || [1, 1, 1];
      im.setColorAt(i, _c.setRGB(c[0], c[1], c[2]));
    }
  });
  im.castShadow = cast;
  im.receiveShadow = receive;
  im.computeBoundingSphere();
  parent.add(im);
  return im;
}

/**
 * 並べる物を z の帯ごとに分けて置く（長いステージでカメラの後ろの帯を描かずに済むように）。band は帯の長さ
 * geometry は帯の数だけ使い回す（dispose はワールド破棄時に1回）
 */
export function bandedInstances(parent, geometry, material, items, { band = 160, cast = false, receive = false } = {}) {
  const groups = new Map();
  for (const it of items) {
    const k = Math.floor(it.z / band);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  if (!groups.size) {
    geometry.dispose();
    return [];
  }
  return [...groups.values()].map((list) => instances(parent, geometry, material, list, { cast, receive }));
}

/** 色を少しずらした掛け算の色（明るさ k ± v、色み ± h） */
export function tint(rng, v = 0.12, h = 0.04) {
  const k = 1 + rng.range(-v, v);
  return [k * (1 + rng.range(-h, h)), k * (1 + rng.range(-h, h)), k * (1 + rng.range(-h, h))];
}

// ---- 画質で出し分ける ----

/**
 * 画質で見せたり隠したりするグループ。'high' なら画質 high のときだけ、'low' なら low のときだけ見える。
 * 切り替えは即時（設定画面で変えたとき）。エリアを捨てるときに登録を解除する
 */
export function qualityGroup(ctx, level = 'high') {
  const g = new THREE.Group();
  const on = (lv) => (level === 'high' ? lv === 'high' : lv !== 'high');
  g.visible = on(isHigh() ? 'high' : 'low');
  ctx.group.add(g);
  ctx.extraDispose.push(onQualityChange((lv) => { g.visible = on(lv); }));
  return g;
}

/** 囲い（def.bounds）の内側か。pad だけ外側に広げて判定する */
export function insideBounds(b, x, z, pad = 0) {
  return x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;
}
