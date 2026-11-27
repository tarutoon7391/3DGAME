// キャラの形の道具（W2 キャラ担当）：面取りした箱・ひだのある筒・ひだのあるマント
// three だけを使う（models.js・costume_kit.js から呼ぶ。キャッシュは呼ぶ側の geo() がする）
// どれも「面ごとに平らな法線」を持つ（flatShading の材質でもそうでない材質でも同じ見た目）。
// 質感（surface.js）は部品のローカル座標で貼るので UV は使わないが、念のため平面の UV を入れておく
import * as THREE from 'three';

/** 三角形の列（[x,y,z,...] 9個ずつ）から、面ごとの法線を持つ BufferGeometry を作る（外向きにそろえる） */
function fromTris(pos, center = [0, 0, 0]) {
  const n = pos.length / 9;
  const nor = new Float32Array(pos.length);
  const uv = new Float32Array((pos.length / 3) * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    a.fromArray(pos, o);
    b.fromArray(pos, o + 3);
    c.fromArray(pos, o + 6);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    const nn = e1.clone().cross(e2);
    // 外向き（重心から中心を引いた向き）にそろえる
    const gx = (a.x + b.x + c.x) / 3 - center[0];
    const gy = (a.y + b.y + c.y) / 3 - center[1];
    const gz = (a.z + b.z + c.z) / 3 - center[2];
    if (nn.x * gx + nn.y * gy + nn.z * gz < 0) {
      // 2番目と3番目を入れ替える
      for (let k = 0; k < 3; k++) {
        const tmp = pos[o + 3 + k];
        pos[o + 3 + k] = pos[o + 6 + k];
        pos[o + 6 + k] = tmp;
      }
      nn.negate();
    }
    nn.normalize();
    const ax = Math.abs(nn.x);
    const ay = Math.abs(nn.y);
    const az = Math.abs(nn.z);
    for (let v = 0; v < 3; v++) {
      nor[o + v * 3] = nn.x;
      nor[o + v * 3 + 1] = nn.y;
      nor[o + v * 3 + 2] = nn.z;
      const px = pos[o + v * 3];
      const py = pos[o + v * 3 + 1];
      const pz = pos[o + v * 3 + 2];
      const ui = (t * 3 + v) * 2;
      if (ay >= ax && ay >= az) { uv[ui] = px; uv[ui + 1] = pz; } else if (ax >= az) { uv[ui] = pz; uv[ui + 1] = py; } else { uv[ui] = px; uv[ui + 1] = py; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/**
 * 面取りした箱（角を r だけ斜めに落とす。6面＋辺12＋角8＝44 三角形。普通の箱は 12）
 * top・bot：[幅の倍率, 奥行きの倍率]（上端・下端。省略で 1）。すそ広がり・逆三角の胴・先細りの髪の房などに
 */
export function chamferBoxGeometry(w, h, d, r, top = null, bot = null) {
  const a = w / 2;
  const b = h / 2;
  const c = d / 2;
  r = Math.max(0.001, Math.min(r, a * 0.8, b * 0.8, c * 0.8));
  // 角 (sx, sy, sz) ごとに3つの頂点：k=0 は X 面の角、1 は Y 面、2 は Z 面
  const V = (sx, sy, sz, k) => {
    if (k === 0) return [sx * a, sy * (b - r), sz * (c - r)];
    if (k === 1) return [sx * (a - r), sy * b, sz * (c - r)];
    return [sx * (a - r), sy * (b - r), sz * c];
  };
  const pos = [];
  const tri = (p, q, s) => pos.push(...p, ...q, ...s);
  const quad = (p, q, s, t) => { tri(p, q, s); tri(p, s, t); };
  const S = [-1, 1];
  for (const s of S) {
    // 6面
    quad(V(s, -1, -1, 0), V(s, 1, -1, 0), V(s, 1, 1, 0), V(s, -1, 1, 0));
    quad(V(-1, s, -1, 1), V(1, s, -1, 1), V(1, s, 1, 1), V(-1, s, 1, 1));
    quad(V(-1, -1, s, 2), V(1, -1, s, 2), V(1, 1, s, 2), V(-1, 1, s, 2));
  }
  for (const s1 of S) {
    for (const s2 of S) {
      // 辺12（X-Y・X-Z・Y-Z）
      quad(V(s1, s2, -1, 0), V(s1, s2, 1, 0), V(s1, s2, 1, 1), V(s1, s2, -1, 1));
      quad(V(s1, -1, s2, 0), V(s1, 1, s2, 0), V(s1, 1, s2, 2), V(s1, -1, s2, 2));
      quad(V(-1, s1, s2, 1), V(1, s1, s2, 1), V(1, s1, s2, 2), V(-1, s1, s2, 2));
      // 角8
      for (const s3 of S) tri(V(s1, s2, s3, 0), V(s1, s2, s3, 1), V(s1, s2, s3, 2));
    }
  }
  if (top || bot) {
    const [tx, tz] = top || [1, 1];
    const [bx, bz] = bot || [1, 1];
    for (let i = 0; i < pos.length; i += 3) {
      const t = (pos[i + 1] + b) / h; // 0＝下端、1＝上端
      pos[i] *= bx + (tx - bx) * t;
      pos[i + 2] *= bz + (tz - bz) * t;
    }
  }
  return fromTris(pos);
}

/**
 * ひだのある筒（ローブ・スカートのすそ）。上の半径 rt・下の半径 rb・高さ h、ひだの数 n（偶数）
 * ひだの深さは上 dt・下 db（半径に対する割合）。上はふたをする（上から見たときに中が見えないように）
 */
export function pleatGeometry(rt, rb, h, n = 16, dt = 0.02, db = 0.08) {
  const pos = [];
  const ring = (r, y, dep) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const k = i % 2 ? 1 - dep : 1 + dep * 0.4;
      out.push([Math.sin(th) * r * k, y, Math.cos(th) * r * k]);
    }
    return out;
  };
  const T = ring(rt, h / 2, dt);
  const B = ring(rb, -h / 2, db);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pos.push(...T[i], ...B[i], ...B[j]);
    pos.push(...T[i], ...B[j], ...T[j]);
    pos.push(0, h / 2, 0, ...T[i], ...T[j]); // ふた
  }
  // 外向きの判定は筒の軸からの向きで（ふたは上向き）
  const g = fromTrisAxis(pos, h / 2);
  return g;
}

/**
 * なめらかなひだの筒（画質 high のローブ・スカート）。上の半径 rt・下の半径 rb・高さ h、ひだの山の数 n、ひだの深さ（上 dt・下 db）
 * 頂点を共有して法線をなめらかにし、すそは山の所が少し長く垂れる。頂点の色に陰を焼く（谷・すそを暗く。材質は vertexColors）
 * 上はふた（上から見たときに中が見えないように）
 */
export function softPleatGeometry(rt, rb, h, { n = 10, dt = 0.02, db = 0.09, rows = 4, v0 = 0, v1 = 1, puff = 0 } = {}) {
  const seg = n * 4; // 山と谷のあいだを2つに分ける
  const pos = [];
  const col = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = v0 + (r / rows) * (v1 - v0); // 0＝上、1＝すそ（v0〜v1 だけ作る：すその縁取りを重ねるとき）
    const rad = (rt + (rb - rt) * Math.pow(v, 1.3)) * (1 + puff);
    const dep = dt + (db - dt) * v;
    for (let i = 0; i <= seg; i++) {
      const th = (i / seg) * Math.PI * 2;
      const f = 0.5 + 0.5 * Math.cos(th * n); // 1＝山、0＝谷
      const k = 1 + dep * (f - 0.6);
      const hem = 0.03 * f * smooth01(0.85, 1, v); // 山のすそは少し長く垂れる
      pos.push(Math.sin(th) * rad * k, h / 2 - v * h - hem, Math.cos(th) * rad * k);
      const c = (1 - 0.32 * (1 - f) * (0.3 + 0.7 * v)) * (1 - 0.12 * smooth01(0.7, 1, v));
      col.push(c, c, c);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i;
      const b = a + 1;
      const d = a + seg + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  // ふた（上の輪の中心。上端から作るときだけ）
  if (v0 === 0) {
    const c0 = pos.length / 3;
    pos.push(0, h / 2, 0);
    col.push(1, 1, 1);
    for (let i = 0; i < seg; i++) idx.push(c0, i, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  // 側面の向き：外向きか確かめて、逆なら側面の並びだけ裏返す（ふたは上向きのまま）
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  const probe = Math.floor(rows / 2) * (seg + 1); // th=0（+Z）の頂点
  if (nrm.getZ(probe) < 0) {
    const side = rows * seg * 6;
    for (let i = 0; i < side; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** 筒の形用：側面は軸から外向き、ふた（y が上端の三角形）は上向きにそろえる */
function fromTrisAxis(pos, yTop) {
  const n = pos.length / 9;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const cap = Math.abs(pos[o + 1] - yTop) < 1e-6 && Math.abs(pos[o + 4] - yTop) < 1e-6 && Math.abs(pos[o + 7] - yTop) < 1e-6;
    const ux = pos[o + 3] - pos[o];
    const uy = pos[o + 4] - pos[o + 1];
    const uz = pos[o + 5] - pos[o + 2];
    const vx = pos[o + 6] - pos[o];
    const vy = pos[o + 7] - pos[o + 1];
    const vz = pos[o + 8] - pos[o + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    let ok;
    if (cap) ok = ny > 0;
    else {
      const gx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3;
      const gz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
      ok = nx * gx + nz * gz > 0;
    }
    if (!ok) {
      for (let k = 0; k < 3; k++) {
        const tmp = pos[o + 3 + k];
        pos[o + 3 + k] = pos[o + 6 + k];
        pos[o + 6 + k] = tmp;
      }
    }
  }
  // 向きはそろえたので、中心は使わない（どの三角形も「外向き」の判定を通る位置を渡す）
  return fromTrisFixed(pos);
}

/** 向きをそろえ済みの三角形列から作る（並びのまま法線を計算） */
function fromTrisFixed(pos) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); // 頂点を共有しないので面ごとの法線になる
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) { uv[j] = pos[i]; uv[j + 1] = pos[i + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

const smooth01 = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * なめらかなひだのマント（画質 high。背中に沿って丸まり、下へいくほどひだが深く広がる厚みのある布）
 * 上端の中央が原点。wt・wb＝上・下の幅、h＝長さ、folds＝ひだの山の数、depth＝下端のひだの深さ、curve＝体へ回り込む量、th＝厚み
 * v0〜v1：作る範囲（0＝上端、1＝下端。すその縁取りを同じ形で重ねるとき）、puff：表裏へのふくらみ、seed：ひだの不ぞろいの種、
 * flare：すそを後ろへ張り出す量（下に着たすそ・草摺の上にかぶさるように）
 * 表（-Z）と裏（+Z）は頂点を共有した格子（法線がなめらか＝布のやわらかい陰影）、ふちは平らな面。
 * 頂点の色（color）に陰を焼き込む：ひだの谷・首の下・すそ・裏側を暗く（材質は vertexColors: true で使う。models.js の capeMat）
 */
export function softCapeGeometry(wt, wb, h, { folds = 4, depth = 0.09, curve = 0.1, th = 0.03, v0 = 0, v1 = 1, puff = 0, seed = 1, flare = 0.03 } = {}) {
  const cols = folds * 6 + 1;
  const rows = Math.max(2, Math.round(9 * (v1 - v0)));
  // ひだの山ごとの深さ（不ぞろい）とゆるい横ずれ
  const amp = [];
  for (let k = 0; k < folds; k++) amp.push(0.7 + 0.3 * Math.abs(Math.sin((k + 1) * 2.17 * seed + 0.6)));
  const fold = (u, v) => {
    const uu = u + 0.025 * Math.sin(v * 3.1 + seed) * (0.3 + v);
    const f = folds * Math.min(0.9999, Math.max(0, uu));
    const k = Math.floor(f);
    return amp[k] * (0.5 - 0.5 * Math.cos(2 * Math.PI * (f - k))); // 山の中心で 1、谷・端で 0
  };
  const P = (u, v, back) => {
    const w = wt + (wb - wt) * Math.pow(v, 0.8);
    const fv = fold(u, v);
    const dep = depth * (0.12 + 0.88 * Math.pow(v, 1.2));
    const bend = curve * (2 * u - 1) ** 2 * (0.7 + 0.3 * v);
    const hem = 0.025 * fv * smooth01(0.75, 1, v); // 山のすそは少し長く垂れる
    const z = -fv * dep + bend - flare * Math.pow(v, 1.6) + (back ? th + puff : -puff);
    return [(u - 0.5) * w * (1 + puff * 2), -v * h - hem, z];
  };
  // 陰：ひだの谷（深い所ほど）・首の下・すそを暗く。裏は全体に暗い
  const shadeAt = (u, v, back) => {
    const fv = fold(u, v);
    let c = 1 - 0.46 * (1 - fv) * smooth01(0.05, 0.7, v);
    c *= 1 - 0.28 * (1 - smooth01(0, 0.16, v));
    c *= 1 - 0.1 * smooth01(0.8, 1, v);
    c *= 1 - 0.18 * Math.abs(2 * u - 1) ** 3; // 体へ回り込む両端
    return back ? c * 0.55 : c;
  };
  const pos = [];
  const col = [];
  const idx = [];
  // 表と裏の格子（頂点を共有）
  for (const back of [false, true]) {
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      const v = v0 + (r / rows) * (v1 - v0);
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1);
        pos.push(...P(u, v, back));
        const s = shadeAt(u, v, back);
        col.push(s, s, s);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        // 表は -Z、裏は +Z を向くように並べる
        if (back) idx.push(a, d, b, b, d, e);
        else idx.push(a, b, d, b, e, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // ふち（左右・下・上）：平らな面。頂点を分けて足す。法線が (ex, ey, ez) の向きになるように三角形の並びを選ぶ
  const fp = [];
  const fc = [];
  const fq = (A, B, C, D, s, ex, ey, ez) => {
    for (const [p, q, t] of [[A, B, C], [A, C, D]]) {
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
      const vx = t[0] - p[0], vy = t[1] - p[1], vz = t[2] - p[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * ex + ny * ey + nz * ez >= 0) fp.push(...p, ...q, ...t);
      else fp.push(...p, ...t, ...q);
      for (let i = 0; i < 3; i++) fc.push(s, s, s);
    }
  };
  for (let r = 0; r < rows; r++) {
    const va = v0 + (r / rows) * (v1 - v0);
    const vb = v0 + ((r + 1) / rows) * (v1 - v0);
    fq(P(0, va, false), P(0, va, true), P(0, vb, true), P(0, vb, false), 0.6, -1, 0, 0);
    fq(P(1, va, false), P(1, va, true), P(1, vb, true), P(1, vb, false), 0.6, 1, 0, 0);
  }
  for (let c = 0; c < cols - 1; c++) {
    const ua = c / (cols - 1);
    const ub = (c + 1) / (cols - 1);
    fq(P(ua, v1, false), P(ub, v1, false), P(ub, v1, true), P(ua, v1, true), 0.5, 0, -1, 0);
    fq(P(ua, v0, false), P(ub, v0, false), P(ub, v0, true), P(ua, v0, true), 0.5, 0, 1, 0);
  }
  return mergeIndexed(g, fromTrisCentered(fp, fc));
}

/** 向きをそろえた三角形の列を、面ごとの法線の BufferGeometry にする（色つき） */
function fromTrisCentered(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** 頂点を共有した格子（index あり）と、ふち（index なし）を1つの index つきの形にまとめる */
function mergeIndexed(a, b) {
  const pa = a.attributes.position.array;
  const ca = a.attributes.color.array;
  const na = a.attributes.normal.array;
  const pb = b.attributes.position.array;
  const cb = b.attributes.color.array;
  const nb = b.attributes.normal.array;
  const n0 = pa.length / 3;
  const pos = new Float32Array(pa.length + pb.length);
  const col = new Float32Array(ca.length + cb.length);
  const nor = new Float32Array(na.length + nb.length);
  pos.set(pa); pos.set(pb, pa.length);
  col.set(ca); col.set(cb, ca.length);
  nor.set(na); nor.set(nb, na.length);
  const ia = Array.from(a.index.array);
  for (let i = 0; i < pb.length / 3; i++) ia.push(n0 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(ia);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/**
 * 背中へ流れる長い髪（画質 high）：頭の後ろを包む半分の筒が下へ細くなり、毛先は波打つ。縦の浅い溝で毛の束に見せる
 * 原点は上端の筒の中心。h＝長さ、top・bot＝上・下の [横の半径, 奥行きの半径, 中心の z]。両面で描く（材質 side: DoubleSide）
 */
export function hairSheetGeometry(h = 0.66, top = [0.33, 0.33, 0], bot = [0.25, 0.2, -0.07], tip = 0.07, cols = 24, rows = 6) {
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const rx = top[0] + (bot[0] - top[0]) * v;
    const rz = top[1] + (bot[1] - top[1]) * v;
    const zc = top[2] + (bot[2] - top[2]) * v;
    for (let c = 0; c <= cols; c++) {
      const th = Math.PI / 2 + (c / cols) * Math.PI; // 横（+X）→ 後ろ（-Z）→ 反対の横
      const groove = 1 + 0.045 * Math.sin(th * 11) * v; // 毛の束の溝（下ほどはっきり）
      const curl = 1 + 0.12 * v ** 3; // 毛先は少し外へ
      const tipY = r === rows ? tip * (0.5 + 0.5 * Math.cos(th * 7 + 0.6)) : 0;
      pos.push(Math.sin(th) * rx * groove * curl, -v * h - tipY, zc + Math.cos(th) * rz * groove * curl);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 外（後ろ）向きにそろえる：法線が中心から外を向いていなければ並びを裏返す
  const n = g.attributes.normal;
  const mid = Math.floor(rows / 2) * (cols + 1) + Math.floor(cols / 2); // 真後ろの頂点
  if (n.getZ(mid) > 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  return g;
}

/**
 * 曲線に沿って細くなる管（房飾り・しっぽ・髪の束など）。pts：[[x,y,z], ...]（3点以上）、r0→r1：太さ（根元→先）、
 * flat：横（X）の厚みの倍率（1 で丸、0.5 でうすい板）。なめらかな陰影
 */
export function taperTubeGeometry(pts, r0, r1, flat = 1, radial = 7, segs = 18) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const pos = g.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, c);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r);
      v.x *= flat;
      pos.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** 前を開けた筒の帯（兜の目のすき間など）。半径 r・高さ h、角度 a0〜a0+len（0＝正面 +Z） */
export function arcBandGeometry(r, h, a0, len, seg = 14) {
  return new THREE.CylinderGeometry(r, r, h, seg, 1, true, a0, len);
}

/**
 * 楕円の丸屋根（髪のふくらみ・帽子の頭など）。半径 rx・ry・rz（形に焼き込むので、質感の模様の大きさがそろう）、
 * cut：極からの角度の割合（0.5 で半球、0.6 で少し赤道の下まで）。原点が球の中心
 */
export function domeGeometry(rx, ry, rz, cut = 0.58, ws = 14, hs = 7) {
  const g = new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, 0, Math.PI * cut);
  g.scale(rx, ry, rz); // 法線も楕円に合わせて変わる（つなぎ目に線が出ないように computeVertexNormals はしない）
  return g;
}

/**
 * ひだのあるマント（旧：平らな面のひだ。画質 high の makeCape は softCapeGeometry を使う）
 * 上端の中央が原点。wt・wb＝上・下の幅、h＝長さ、folds＝ひだの山の数、depth＝下端のひだの深さ、curve＝背中の丸み
 * 表（-Z 側＝外）と裏（+Z 側＝背中側）の2枚と、ふち（左右・下）で閉じる
 */
export function capeGeometry(wt, wb, h, folds = 3, depth = 0.06, curve = 0.08, th = 0.03, v0 = 0, v1 = 1, puff = 0) {
  const cols = folds * 2 + 1; // 山と谷を交互に（端は谷）
  const rows = Math.max(1, Math.round(3 * (v1 - v0)));
  // v0〜v1：作る範囲（0＝上端、1＝下端）。すその縁取り（別の色）を同じ形で重ねるときに使う。puff：表裏へのふくらみ
  const P = (ci, ri, back) => {
    const v = v0 + (ri / rows) * (v1 - v0); // 0＝上端、1＝下端
    const u = ci / (cols - 1); // 0〜1
    const w = wt + (wb - wt) * v;
    const x = (u - 0.5) * w;
    const fold = ci % 2 ? 1 : 0; // 山（外へ出る）
    const dep = depth * (0.15 + 0.85 * v);
    const bend = curve * (2 * u - 1) ** 2 * (0.6 + 0.4 * v); // 両端ほど体の前へ回る
    const z = -fold * dep + bend + (back ? th + puff : -puff);
    return [x * (1 + puff * 2), -v * h, z];
  };
  const pos = [];
  // 四角形を2つの三角形で足す。法線が向くべき向き（ex, ey, ez）と逆なら並びを裏返す
  const quad = (p, q, s, t, ex, ey, ez) => {
    for (const [A, B, C] of [[p, q, s], [p, s, t]]) {
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * ex + ny * ey + nz * ez >= 0) pos.push(...A, ...B, ...C);
      else pos.push(...A, ...C, ...B);
    }
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      quad(P(c, r, false), P(c + 1, r, false), P(c + 1, r + 1, false), P(c, r + 1, false), 0, 0, -1); // 表（外＝-Z）
      quad(P(c, r, true), P(c + 1, r, true), P(c + 1, r + 1, true), P(c, r + 1, true), 0, 0, 1); // 裏（背中側）
    }
    quad(P(0, r, false), P(0, r, true), P(0, r + 1, true), P(0, r + 1, false), -1, 0, 0); // 左右のふち
    quad(P(cols - 1, r, false), P(cols - 1, r, true), P(cols - 1, r + 1, true), P(cols - 1, r + 1, false), 1, 0, 0);
  }
  for (let c = 0; c < cols - 1; c++) {
    quad(P(c, rows, false), P(c + 1, rows, false), P(c + 1, rows, true), P(c, rows, true), 0, -1, 0); // 下のふち
    quad(P(c, 0, false), P(c + 1, 0, false), P(c + 1, 0, true), P(c, 0, true), 0, 1, 0); // 上のふち
  }
  return fromTrisFixed(pos);
}
