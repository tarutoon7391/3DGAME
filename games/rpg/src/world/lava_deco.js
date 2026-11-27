// 灼熱の火山（ステージ8）の作り込み（W3 ワールド担当）：囲いの中から溶岩と火山が見えるようにする
//   床の光る割れ目（細い線。丸い溶岩溜まりの技とは形で見分けられるように。高さ 0.015）… low・high 共通
//   岩盤の上の尖った岩・溶岩の滝の崖・横の火山（画質 high）。光る物は ctx.extra.glows に載せる（光は W1）
// 当たり判定は無い（岩盤の上と囲いの外だけに置く。床の上は割れ目だけ）
import * as THREE from 'three';
import { makeRng, instances, bandedInstances, qualityGroup, tint } from './kit.js';
import { isHigh } from '../quality.js';
import { spireGeo, mountainGeo, rockGeo } from './shapes_nature.js';

const CRACK = 0xffc45a; // 割れ目の芯の色（飾り。魔法陣のオレンジより黄色）
const CRACK_GLOW = 0xff8a1a;
const ROCK = 0x1c1411; // 黒い岩
const FALL_GLOW = 0xff5a00;

/** 点が岩盤（入口通路の両脇・狭い部屋の横）の中か */
const inSolid = (solids, x, z, pad = 0) => solids.some((s) => x > s.minX - pad && x < s.maxX + pad && z > s.minZ - pad && z < s.maxZ + pad);

/** z の位置での部屋の右の縁（その z にある右側の岩盤の内側の面。無ければ囲いの端）と、岩盤の外側の端 */
function edgesAt(solids, b, z) {
  const right = solids.filter((s) => s.minX > 0 && z >= s.minZ && z <= s.maxZ);
  if (!right.length) return { inner: b.maxX, outer: b.maxX, solid: false };
  return { inner: Math.min(...right.map((s) => s.minX)), outer: Math.max(...right.map((s) => s.maxX)), solid: true };
}

/**
 * 床の光る割れ目：部屋の縁（岩盤ぞいの 6m 以内）だけから、細かく折れ曲がりながら先細りに伸ばす。
 * 通り道の真ん中・ボスの魔法陣のまわり・入口通路には置かない（光る線が予兆や技の目印に見えないように）。
 * 色は芯が黄色、縁が暗い赤（魔法陣のオレンジとは別の色み）。全部を2枚（芯・縁）にまとめる
 */
function buildCracks(ctx, b, solids) {
  const R = makeRng(8808);
  const pos = [];
  const Y = 0.015; // 床のまだら（0.003・0.006）・灰（0.009）・焼けた縁（0.012）より上、予兆（0.02〜）より下
  const circles = (ctx.def.bosses || []).map((bd, i, a) => ({ x: bd.x, z: bd.z, r: (i === a.length - 1 ? ctx.def.big || 1 : 1) * 8.6 + 1.5 }));
  const ok = (x, z) => {
    if (!(x > b.minX + 0.3 && x < b.maxX - 0.3 && z > b.minZ + 0.3 && z < b.maxZ - 0.3) || inSolid(solids, x, z, 0.1)) return false;
    const e = edgesAt(solids, b, z);
    if (e.inner < 8) return false; // 入口通路
    if (Math.abs(x) < e.inner - 6) return false; // 縁から 6m より内側
    return !circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  };
  const walk = (x, z, ang, w, steps, depth) => {
    let px = x;
    let pz = z;
    let pw = w;
    for (let i = 0; i < steps; i++) {
      ang += R.range(-0.7, 0.7);
      const len = R.range(0.25, 0.55);
      const nx = px + Math.cos(ang) * len;
      const nz = pz + Math.sin(ang) * len;
      if (!ok(nx, nz)) break;
      const nw = Math.max(0.012, pw * R.range(0.78, 0.94)); // 先細り
      // 線分 → 太さのある帯（上から見て反時計回り）
      const dx = (nx - px) / len;
      const dz = (nz - pz) / len;
      const ax = -dz;
      const az = dx;
      const l0 = [px + ax * pw, pz + az * pw];
      const r0 = [px - ax * pw, pz - az * pw];
      const l1 = [nx + ax * nw, nz + az * nw];
      const r1 = [nx - ax * nw, nz - az * nw];
      // 並びは [l0, l1, r0, r0, l1, r1]（面が上を向く順）
      pos.push(l0[0], Y, l0[1], l1[0], Y, l1[1], r0[0], Y, r0[1], r0[0], Y, r0[1], l1[0], Y, l1[1], r1[0], Y, r1[1]);
      if (depth < 2 && R.chance(0.2)) walk(nx, nz, ang + R.sign() * R.range(0.6, 1.3), nw * 0.75, Math.floor(steps * 0.45), depth + 1);
      px = nx;
      pz = nz;
      pw = nw;
    }
  };
  // 始まりの点：岩盤の内側の面ぞい（部屋の縁）。幅は半分の値（帯の太さはこの2倍）
  for (let z = b.maxZ - 2; z > b.minZ + 2; z -= R.range(2.5, 5)) {
    const wallX = edgesAt(solids, b, z).inner;
    for (const sd of [-1, 1]) {
      if (!R.chance(0.7)) continue;
      const x = sd * (wallX - R.range(0.2, 1.2));
      if (ok(x, z)) walk(x, z, sd > 0 ? Math.PI + R.range(-0.9, 0.9) : R.range(-0.9, 0.9), R.range(0.06, 0.12), R.int(8, 18), 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, ctx.mat(CRACK, { emissive: CRACK_GLOW, emissiveIntensity: 1.4 }, 'lavaCrack'));
  ctx.group.add(mesh);
  // 割れ目のまわりの焼けた縁（同じ線を 2.6 倍の太さで、少し下に暗い赤で）
  const halo = g.clone();
  const p = halo.attributes.position;
  for (let i = 0; i < p.count; i += 6) {
    // 並び [l0, l1, r0, r0, l1, r1] の始まりの3つ（0・2・3）と終わりの3つ（1・4・5）を、それぞれの中心から広げる
    const cx0 = (p.getX(i) + p.getX(i + 2)) / 2;
    const cz0 = (p.getZ(i) + p.getZ(i + 2)) / 2;
    const cx1 = (p.getX(i + 1) + p.getX(i + 5)) / 2;
    const cz1 = (p.getZ(i + 1) + p.getZ(i + 5)) / 2;
    const k2 = 2.6;
    for (const k of [0, 2, 3]) p.setXYZ(i + k, cx0 + (p.getX(i + k) - cx0) * k2, Y - 0.003, cz0 + (p.getZ(i + k) - cz0) * k2);
    for (const k of [1, 4, 5]) p.setXYZ(i + k, cx1 + (p.getX(i + k) - cx1) * k2, Y - 0.003, cz1 + (p.getZ(i + k) - cz1) * k2);
  }
  const haloMesh = new THREE.Mesh(halo, ctx.mat(0x3a0802, { emissive: 0x7a1200, emissiveIntensity: 0.55 }, 'lavaCrack'));
  ctx.group.add(haloMesh);
}

/** 溶岩の滝の模様（縦の筋。下へ流れるように updaters で動かす）。エリアごとに1枚 */
function fallTexture() {
  const W = 64;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#ff5a10';
  g.fillRect(0, 0, W, H);
  const R = makeRng(4321);
  for (let i = 0; i < 70; i++) {
    const x = R.range(0, W);
    const w = R.range(1.5, 6);
    const y = R.range(0, H);
    const h = R.range(30, 140);
    const hot = R.chance(0.5);
    g.fillStyle = hot ? `rgba(255,${200 + R.int(0, 55)},${90 + R.int(0, 80)},${R.range(0.35, 0.8)})` : `rgba(${120 + R.int(0, 60)},20,0,${R.range(0.3, 0.6)})`;
    // 上下につながるように2回描く（繰り返しの継ぎ目を消す）
    g.fillRect(x, y, w, h);
    g.fillRect(x, y - H, w, h);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 滝の帯（上が少し前へ張り出す）。幅 w・高さ h、原点は下の真ん中、前は +z */
function fallGeo(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 2, 10);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h;
    p.setZ(i, Math.pow(t, 3) * 1.2 + Math.sin(p.getX(i) * 2.1 + t * 5) * 0.08);
    p.setX(i, p.getX(i) * (0.75 + 0.25 * t));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * 火山の飾り（castle.js の buildLavaDeco の後に呼ぶ）。b は囲い、solids は岩盤
 */
export function buildLavaExtras(ctx, b, solids) {
  buildCracks(ctx, b, solids);
  const hq = qualityGroup(ctx, 'high');
  // 滝と横の火山の glows は、エリアを読み込んだ時の画質が high のときだけ載せる（low では見えない物なので）
  const high = isHigh();
  const R = makeRng(6060);
  const H = ctx.def.wallH;
  // 岩盤の上の縁：尖った黒い岩を並べる（部屋の横の壁の上に、空を背にぎざぎざの影）
  const spikes = [];
  for (const s of solids) {
    const inner = s.minX > 0 ? s.minX : s.maxX; // 部屋側の面
    const sd = s.minX > 0 ? 1 : -1;
    for (let z = s.minZ + 1.5; z < s.maxZ - 1; z += R.range(2.6, 4.4)) {
      const x = inner + sd * R.range(0.8, 4.5);
      spikes.push({ x, y: H, z, s: R.range(0.5, 1.05), sy: R.range(0.7, 1.5), ry: R.range(0, 6), c: tint(R, 0.12, 0.03) });
    }
  }
  for (let v = 0; v < 3; v++) {
    bandedInstances(hq, spireGeo(70 + v, { h: 4 + v * 1.6, r: 1.3, top: 0.18, lean: 0.5, jag: 0.45 }), ctx.mat(ROCK, null, 'lavaRock'), spikes.filter((_, i) => i % 3 === v), { cast: false, band: 160 }); // 影は落とさない（長い影が床の穴に見えるため）
  }
  // 壁ぎわの黒い岩（部屋の中の縁。床から 1m 以内）
  const boulders = [];
  for (const s of solids) {
    const inner = s.minX > 0 ? s.minX : s.maxX;
    const sd = s.minX > 0 ? 1 : -1;
    for (let z = s.minZ + 1; z < s.maxZ - 1; z += R.range(3, 7)) {
      boulders.push({ x: inner - sd * R.range(0.05, 0.2), y: 0.08, z, s: R.range(0.3, 0.42), sy: R.range(0.6, 1.1), ry: R.range(0, 6), c: tint(R, 0.1, 0.03) });
    }
  }
  bandedInstances(hq, rockGeo(81, { detail: 1, jag: 0.4 }), ctx.mat(ROCK, null, 'lavaRock'), boulders, { cast: true, band: 160 });
  // 岩盤の部屋側の縁の上の岩（まっすぐな上の線を崩す。縁から張り出さないよう岩の大きさぶん内側）と、
  // 面に半分うまった縦長の岩（平らな面を崩す。部屋の側へは 0.6m まで）
  const rim = [];
  const facing = [];
  for (const s of solids) {
    const inner = s.minX > 0 ? s.minX : s.maxX;
    const sd = s.minX > 0 ? 1 : -1;
    for (let z = s.minZ + 1.5; z < s.maxZ - 1.5; z += R.range(2.2, 4)) {
      const sc = R.range(0.7, 1.5);
      rim.push({ x: inner + sd * (sc * 0.95 + 0.1), y: H - 0.25, z, s: sc, sy: R.range(0.9, 1.6), ry: R.range(0, 6), c: tint(R, 0.1, 0.03) });
      if (R.chance(0.7)) facing.push({ x: inner - sd * 0.1, y: R.range(0.3, 1.2), z: z + R.range(-1, 1), sx: R.range(0.35, 0.45), sy: R.range(1.4, 2.4), sz: R.range(1.0, 2.0), ry: R.range(-0.3, 0.3), c: tint(R, 0.1, 0.03) });
    }
  }
  bandedInstances(hq, rockGeo(83, { detail: 1, jag: 0.38 }), ctx.mat(ROCK, null, 'lavaRock'), rim, { cast: false, band: 160 });
  bandedInstances(hq, rockGeo(85, { detail: 1, jag: 0.3, squash: 1 }), ctx.mat(ROCK, null, 'lavaRock'), facing, { cast: false, band: 160 });

  // 溶岩の滝の崖：岩盤の上（部屋の左右）に大きな岩の柱と、その前を落ちる滝
  const tex = fallTexture();
  const fallMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.6, 1.0, 0.6), side: THREE.DoubleSide });
  ctx.extraDispose.push(() => {
    tex.dispose();
    fallMat.dispose();
  });
  ctx.updaters.push((dt) => {
    tex.offset.y += dt * 0.35;
  });
  const cliffs = [];
  const falls = [];
  const zs = [-14, -48, -84, -126, -175];
  zs.forEach((z, i) => {
    if (z < b.minZ + 10) return;
    // 岩盤のある所は岩盤の上（部屋の縁から 11〜14m 奥）、無い所（広い最後の部屋）は囲いの外
    const e = edgesAt(solids, b, z);
    const base = e.solid ? H : 0;
    for (const sd of [-1, 1]) {
      const x = sd * (e.solid ? Math.min(e.outer - 4, e.inner + 11 + (i % 2) * 3) : b.maxX + 12);
      const h = 15 + ((i + (sd > 0 ? 1 : 0)) % 3) * 4;
      cliffs.push({ x, y: base - 0.7, z, s: 1, sy: h / 16, ry: R.range(0, 6) });
      // 滝は崖の部屋側の面、上から足もと（岩盤の上）まで
      const fw = i === 0 && sd > 0 ? 6.5 : R.range(3, 4.8); // いちばん手前の右の滝を主役に大きく
      const fh = h * 0.85 - 1;
      const fx = x - sd * 5.6;
      const fz = z + R.range(-1, 1);
      falls.push({ x: fx, y: base, z: fz, sx: fw / 3, sy: fh / 12, ry: sd > 0 ? -Math.PI / 2 : Math.PI / 2 });
      // 滝は z の向きに幅 fw の縦の帯（x の厚みは 1m とする）。高い所にある lava。画質 high のときだけ（滝は high だけで見える）
      if (high) ctx.extra.glows.push({ kind: 'lava', x: fx, y: base + fh / 2, z: fz, color: FALL_GLOW, w: 1, d: fw, r: 0 });
    }
  });
  instances(hq, spireGeo(91, { h: 16, r: 7, top: 0.55, lean: 0.8, jag: 0.35 }), ctx.mat(ROCK, null, 'lavaRock'), cliffs, { cast: false });
  instances(hq, fallGeo(3, 12), fallMat, falls, { cast: false });

  // 横の火山（遠景。頂が光る）。正面奥の火山（castle.js）は遠すぎて霧に消えるので、左右の手前に2つ足す
  const vols = [
    { x: -(b.maxX + 55), z: (b.minZ + b.maxZ) / 2 - 10, h: 46, r: 42 },
    { x: b.maxX + 48, z: (b.minZ + b.maxZ) / 2 + 25, h: 38, r: 36 },
  ];
  for (const [i, v] of vols.entries()) {
    const geo = mountainGeo(30 + i, { r: v.r, h: v.h, seg: 22 });
    // 頂を切って火口にする（高さ 0.88 より上を押し下げる）
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) > v.h * 0.88) p.setY(k, v.h * 0.88 - (p.getY(k) - v.h * 0.88) * 0.3);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, ctx.mat(0x2a1a15, null, 'volcano'));
    m.position.set(v.x, 0, v.z);
    hq.add(m);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(v.r * 0.12, v.r * 0.16, 2.5, 10), ctx.mat(0xff6d00, { emissive: 0xff3d00, emissiveIntensity: 2 }, 'volcanoGlow'));
    cap.position.set(v.x, v.h * 0.86, v.z);
    hq.add(cap);
    // 山肌を流れる溶岩：山の面から、決めた向きの筋にかかる三角形を写して少し浮かせる（面にぴったり沿う）
    const streams = new THREE.Mesh(streamsFrom(geo, v.h, [0.6 + i, 2.3 + i, 4.4 + i], i), fallMat);
    streams.position.copy(m.position);
    hq.add(streams);
    if (high) ctx.extra.glows.push({ kind: 'volcano', x: v.x, y: v.h * 0.86, z: v.z, color: 0xff3d00, w: 0, d: 0, r: v.r * 0.16 });
  }
}

/** 山の形から、向き angles の筋（上ほど細い）にかかる三角形を抜き出して、面の外へ 0.25 浮かせた形を返す */
function streamsFrom(geo, H, angles, seed) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const p = src.attributes.position;
  const uv = src.attributes.uv;
  const pos = [];
  const uvs = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const cx = (a.x + b.x + c.x) / 3;
    const cy = (a.y + b.y + c.y) / 3;
    const cz = (a.z + b.z + c.z) / 3;
    const t = cy / H;
    if (t < 0.12 || t > 0.86) continue;
    const ang = Math.atan2(cz, cx);
    const hit = angles.some((k) => {
      const wig = Math.sin(t * 9 + k * 3 + seed) * 0.12;
      let d = ang - (k + wig);
      d = Math.atan2(Math.sin(d), Math.cos(d));
      return Math.abs(d) < 0.05 + (1 - t) * 0.1;
    });
    if (!hit) continue;
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize().multiplyScalar(0.25);
    for (const [v, k] of [[a, i], [b, i + 1], [c, i + 2]]) {
      pos.push(v.x + n.x, v.y + n.y, v.z + n.z);
      uvs.push(uv ? uv.getX(k) * 4 : 0, uv ? uv.getY(k) * 3 : 0);
    }
  }
  if (src !== geo) src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}
