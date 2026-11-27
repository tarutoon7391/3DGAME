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

/**
 * ひだのあるマント（背中に沿って丸まり、下へいくほどひだが深く広がる板。厚み th）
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
