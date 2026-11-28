// キャラの装備の形（W2 キャラ担当・画質 high）：重ね板の肩当て・口の広がった袖・折れたとんがり帽子・筒形の兜・扇に広がる房飾り
// どれも頂点の色（陰）を焼いた形を返す（材質は vertexColors。なめらかな陰影の材質で使う）。呼ぶ側が geo() でキャッシュする
// 肩当ては「外が +X の腕」用に作る（反対の腕は scale.x = -1 で鏡に映す）
import * as THREE from 'three';
import { mergeGeos, shellGeometry, tubeAlong, trs } from './char_geo.js';

const sm = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 鋲（小さな半球）。形は使い回す */
let RIVET = null;
const rivet = () => (RIVET ??= new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2));

/**
 * 重ね板の肩当て（腕の付け根が原点、腕は -Y へ下がる、外は +X）。s：大きさの倍率（1 で幅 0.32 くらい）、lames：下に重ねる板の数、
 * haute：内側に立てた首を守る板。戻り値 { plate：丸い肩の板＋重ね板, trim：板のふちの帯と鋲 }（材質を分ける）
 */
export function pauldronGeometry(s = 1, lames = 2, haute = false) {
  const plate = [];
  const trim = [];
  // 肩の丸い板（外へ低く、内へ高く切った楕円体の一部）
  const cx = 0.025 * s;
  const cy = -0.035 * s;
  const ea = 0.21 * s;
  const eb = 0.105 * s;
  const ec = 0.19 * s;
  const thMax = (ph) => 1.0 + 0.42 * Math.cos(ph);
  const capP = (k, v0 = 0, v1 = 1) => (u, v, o) => {
    const ph = u * Math.PI * 2;
    const th = 0.001 + (thMax(ph) - 0.001) * (v0 + (v1 - v0) * v);
    // 背の稜線：てっぺんの外寄りを少し盛り上げる（丸いお椀に見えないように）
    const ridge = 1 + 0.07 * Math.exp(-((Math.sin(ph) / 0.35) ** 2)) * Math.cos(ph) * Math.sin(th * 1.6);
    o.set(cx + ea * k * ridge * Math.sin(th) * Math.cos(ph), cy + eb * k * Math.cos(th), ec * k * Math.sin(th) * Math.sin(ph));
  };
  plate.push({ g: shellGeometry(capP(1), { cols: 22, rows: 6, th: 0.016 * s, closeU: true, skip: 't', ref: [cx, cy - 0.05, 0], shade: (u, v) => 1 - 0.12 * sm(0.75, 1, v) }) });
  trim.push({ g: shellGeometry(capP(1.035, 0.86, 1), { cols: 22, rows: 1, th: 0.012 * s, closeU: true, ref: [cx, cy - 0.05, 0], shade: () => 1 }) });
  // 丸い板の鋲（外寄りの3つ）
  for (const ph of [-0.75, 0, 0.75]) {
    const th = thMax(ph) * 0.72;
    const p = new THREE.Vector3(cx + ea * 1.0 * Math.sin(th) * Math.cos(ph), cy + eb * Math.cos(th), ec * Math.sin(th) * Math.sin(ph));
    const n = new THREE.Vector3((p.x - cx) / (ea * ea), (p.y - cy) / (eb * eb), p.z / (ec * ec)).normalize();
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(0.014 * s, 0.009 * s, 0.014 * s));
    trim.push({ g: rivet(), m });
  }
  // 下に重ねる板（腕を外・前・後ろから包む帯。下ほど少し大きく、上の板の下へもぐる）
  const phw = 1.75;
  for (let i = 0; i < lames; i++) {
    const yt = (0.0 - i * 0.062) * s;
    const hl = 0.086 * s;
    const r0 = (0.188 + 0.02 * i) * s;
    const lameP = (k, v0 = 0, v1 = 1) => (u, v, o) => {
      const ph = (u - 0.5) * 2 * phw;
      const vv = v0 + (v1 - v0) * v;
      const r = (r0 + 0.045 * s * vv) * (1 + 0.1 * Math.cos(ph)) * k;
      o.set(cx + r * Math.cos(ph) + 0.025 * s * vv * Math.cos(ph), yt - hl * vv, r * Math.sin(ph) * 0.92);
    };
    // 上の板にかくれる上の方は暗く、両端も少し暗く
    plate.push({ g: shellGeometry(lameP(1), { cols: 16, rows: 3, th: 0.014 * s, ref: [cx, yt, 0], shade: (u, v) => (0.55 + 0.45 * sm(0.05, 0.55, v)) * (1 - 0.2 * sm(0.75, 1, Math.abs(2 * u - 1))) }) });
    trim.push({ g: shellGeometry(lameP(1.03, 0.78, 1), { cols: 16, rows: 1, th: 0.011 * s, ref: [cx, yt, 0], shade: () => 1 }) });
    for (const ph of [-1.15, 0, 1.15]) {
      const r = (r0 + 0.045 * s * 0.45) * (1 + 0.1 * Math.cos(ph));
      const p = new THREE.Vector3(cx + r * Math.cos(ph) + 0.025 * s * 0.45 * Math.cos(ph), yt - hl * 0.45, r * Math.sin(ph) * 0.92);
      const n = new THREE.Vector3(Math.cos(ph), 0, Math.sin(ph)).normalize();
      trim.push({ g: rivet(), m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(0.012 * s, 0.008 * s, 0.012 * s)) });
    }
  }
  if (haute) {
    // 首を守る立てた板（肩の内側）
    const hp = (u, v, o) => {
      const z = (u - 0.5) * 0.24 * s;
      o.set(-0.06 * s - 0.03 * s * (1 - (2 * u - 1) ** 2) + 0.02 * s * v, 0.05 * s + v * 0.1 * s, z);
    };
    plate.push({ g: shellGeometry(hp, { cols: 6, rows: 2, th: 0.014 * s, ref: [0.1 * s, 0.08 * s, 0], shade: (u, v) => 0.7 + 0.3 * v }) });
  }
  return { plate: mergeGeos(plate), trim: mergeGeos(trim) };
}

/**
 * 袖の面の点（腕の付け根が原点、腕は -Y）。w：0＝肩〜1＝袖口（負は肩の丸み。-1 がてっぺん）、ph：まわりの角度（sin(ph)=-1 が後ろ）、
 * k：ふくらみの倍率。肩は丸く閉じ（上から見て中が見えないように）、下へ広がる。bell：口が大きく広がって後ろへ長く垂れる袖
 */
function sleevePoint(len, bell, w, ph, k, o) {
  const r0 = 0.152;
  const flare = bell ? 0.125 : 0.02;
  if (w < 0) {
    const al = 0.12 + (Math.PI / 2 - 0.12) * (1 + w);
    return o.set(r0 * k * Math.sin(al) * Math.cos(ph), 0.02 + 0.06 * Math.cos(al), r0 * 1.05 * k * Math.sin(al) * Math.sin(ph));
  }
  const rr = (r0 + flare * Math.pow(w, 1.7)) * k;
  const fold = 1 + (bell ? 0.075 : 0.035) * Math.pow(w, 1.1) * Math.sin(5 * ph + 0.7);
  const droop = 0.5 - 0.5 * Math.sin(ph); // 後ろ（-Z）で 1
  const y = 0.02 - w * len - (bell ? 0.085 : 0.015) * droop * Math.pow(w, 3);
  return o.set(rr * fold * Math.cos(ph), y, rr * 1.05 * fold * Math.sin(ph));
}

/** 袖：len＝肩から袖口までの長さ。布のひだ・後ろへ長く垂れるすそ・中の暗さを頂点の色に焼く */
export function sleeveGeometry(len = 0.52, bell = true) {
  const vs = 0.16; // 肩の丸みの割合
  return shellGeometry((u, v, o) => sleevePoint(len, bell, v < vs ? v / vs - 1 : (v - vs) / (1 - vs), u * Math.PI * 2, 1, o), {
    cols: 30,
    rows: 8,
    th: 0.014,
    closeU: true,
    skip: 't',
    ref: [0, -len * 0.5, 0],
    inner: 0.42,
    edge: 0.75,
    shade: (u, v) => {
      const w = Math.max(0, (v - vs) / (1 - vs));
      const valley = 0.5 - 0.5 * Math.sin(5 * u * Math.PI * 2 + 0.7);
      return (1 - 0.3 * valley * Math.pow(w, 1.2)) * (0.8 + 0.2 * sm(0, 0.3, w));
    },
  });
}

/** 袖に重ねる帯（既定は袖口の折り返し。w0〜w1 の所に、k 倍ふくらませて重ねる。刺しゅうの帯など） */
export function cuffGeometry(len = 0.52, bell = true, w0 = 0.86, w1 = 1, k = 1.035) {
  return shellGeometry((u, v, o) => sleevePoint(len, bell, w0 + (w1 - w0) * v, u * Math.PI * 2, k, o), { cols: 30, rows: 1, th: 0.012, closeU: true, ref: [0, -len, 0], inner: 0.5 });
}

/**
 * とんがり帽子（帽子の根元の中心が原点）：先が後ろへ折れて垂れる、しわのある筒（crown）と、波打って垂れるつば（brim）
 */
export function wizardHatGeometry() {
  const spine = [[0, 0, 0], [0, 0.2, -0.012], [0, 0.37, -0.045], [0, 0.5, -0.12], [0, 0.57, -0.23], [0.015, 0.54, -0.34], [0.035, 0.45, -0.41]];
  const crown = tubeAlong(spine, {
    radial: 14,
    segs: 18,
    rad: (t) => {
      const r = 0.275 * Math.pow(1 - t, 1.05) + 0.01;
      const wr = 1 + 0.05 * Math.sin(t * 15 + 0.5) * (1 - t); // しわの段
      return [r * wr, r * wr];
    },
    up: (p, t, o) => o.set(0, 1, 0.35),
    shade: (t, side) => (0.82 + 0.18 * sm(0, 0.15, t)) * (1 - 0.32 * sm(0.2, 1, -side) * sm(0.35, 0.7, t)) * (1 - 0.1 * (0.5 + 0.5 * Math.sin(t * 15 + 0.5)) * (1 - t)),
  });
  const brimP = (u, v, o) => {
    const ph = u * Math.PI * 2;
    const r = 0.2 + 0.31 * v;
    const wave = 0.035 * v * v * Math.sin(3 * ph + 1.1);
    const droop = 0.06 * v * v * (0.6 + 0.4 * Math.cos(2 * ph));
    o.set(r * Math.cos(ph), -droop + wave, r * Math.sin(ph));
  };
  const brim = shellGeometry(brimP, { cols: 36, rows: 4, th: 0.018, closeU: true, ref: [0, -1, 0], inner: 0.6, shade: (u, v) => 0.9 + 0.1 * v });
  return { crown, brim };
}

/** 輪に並べた鋲（兜の帯など）：半径 r・高さ y に n 個（skipFront：正面の1つをあける）。鋲の大きさ s */
export function rivetRingGeometry(r, y, n = 12, s = 0.012, skipFront = false) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if (skipFront && Math.cos(a) > 0.97) continue;
    const nrm = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const p = nrm.clone().multiplyScalar(r).setY(y);
    list.push({ g: rivet(), m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm), new THREE.Vector3(s, s * 0.65, s)) });
  }
  return mergeGeos(list);
}

/** 筒に巻く帯（帽子の帯など）：上の半径 rt・下の半径 rb・高さ h、原点は帯の下端の中心 */
export function bandGeometry(rt = 0.262, rb = 0.276, h = 0.085) {
  const P = (u, v, o) => {
    const ph = u * Math.PI * 2;
    const r = rb + (rt - rb) * v;
    o.set(r * Math.cos(ph), v * h, r * Math.sin(ph));
  };
  return shellGeometry(P, { cols: 28, rows: 1, th: 0.012, closeU: true, ref: [0, h / 2, 0], shade: (u, v) => 0.85 + 0.15 * v });
}

/**
 * 筒形の兜（グレートヘルム。体の根元が原点＝頭の中心は y 1.85）：まっすぐな胴・すそのふくらみ・とがり気味の頭頂（shell）、
 * 前から頭頂を越えて後ろへ通る稜線（shell に含む）、真鍮の帯2本とその鋲（trim）
 */
export function greatHelmGeometry() {
  const prof = [[0.322, 1.585], [0.314, 1.605], [0.302, 1.64], [0.297, 1.75], [0.297, 1.95], [0.292, 2.01], [0.276, 2.07], [0.242, 2.13], [0.18, 2.185], [0.1, 2.22], [0.02, 2.238], [0.0, 2.24]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28);
  const c = new Float32Array(lathe.attributes.position.count * 3);
  for (let i = 0; i < lathe.attributes.position.count; i++) {
    const y = lathe.attributes.position.getY(i);
    const k = 0.72 + 0.28 * sm(1.585, 1.72, y);
    c[i * 3] = k;
    c[i * 3 + 1] = k;
    c[i * 3 + 2] = k;
  }
  lathe.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const rAt = (y) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i];
      const [r1, y1] = prof[i + 1];
      if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0;
  };
  // 稜線：正面の下から頭頂を越えて後ろへ（左右の目のすき間を分ける）
  const keel = [];
  for (const y of [1.66, 1.8, 1.95, 2.07, 2.15]) keel.push([0, y, rAt(y) + 0.004]);
  keel.push([0, 2.244, 0]);
  for (const y of [2.15, 2.07, 1.95]) keel.push([0, y, -rAt(y) - 0.004]);
  const ridge = tubeAlong(keel, { radial: 6, segs: 26, rad: () => [0.02, 0.013], up: (p, t, o) => o.set(p.x, p.y - 1.9, p.z), shade: (t, side) => (side > 0.3 ? 1.08 : 0.85) });
  const shell = mergeGeos([{ g: lathe }, { g: ridge }]);
  const trim = [];
  for (const [y, r, tube] of [[1.598, 0.322, 0.015], [2.02, 0.29, 0.013]]) {
    const t = new THREE.TorusGeometry(r, tube, 5, 28).rotateX(Math.PI / 2).translate(0, y, 0);
    trim.push({ g: t });
    const n = y < 1.8 ? 14 : 12;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const p = new THREE.Vector3(Math.sin(a) * (r + tube * 0.6), y + (y < 1.8 ? 0.035 : -0.028), Math.cos(a) * (r + tube * 0.6));
      if (Math.abs(Math.sin(a)) < 0.15 && Math.cos(a) > 0) continue; // 正面の稜線の所はあける
      trim.push({ g: rivet(), m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))), new THREE.Vector3(0.012, 0.008, 0.012)) });
    }
  }
  return { shell, trim: mergeGeos(trim) };
}

/**
 * 房飾り（兜の頭頂の後ろから、扇に広がって背中へ垂れる馬の毛）。細い平たい毛の束を重ねる。根元は暗く毛先は明るい
 * 原点は体の根元（兜の頭頂は y 2.24）
 */
export function plumeGeometry() {
  const list = [];
  // 2段：外の長い束（台から高く弧を描いて扇に広がり、背中の上へ垂れる）と、上に重ねる短い束（ふくらみ）
  for (const [n, scale, hi] of [[11, 1, 0], [7, 0.72, 0.04]]) {
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1) - 0.5; // -0.5〜0.5
      const a = Math.abs(f) * 2; // 0＝真ん中、1＝端
      const apex = 2.43 + hi - 0.09 * a + 0.02 * Math.sin(i * 2.1);
      const fall = (0.06 + 0.12 * (1 - a) + 0.03 * Math.cos(i * 1.3)) * scale;
      const pts = [[f * 0.05, 2.255, -0.03], [f * 0.1, apex - 0.02, -0.09], [f * 0.16, apex, -0.2 * scale], [f * 0.24 * scale, apex - 0.1 * scale, -0.08 - 0.28 * scale], [f * 0.3 * scale, 2.2 - fall * 0.5, -0.1 - 0.36 * scale], [f * 0.34 * scale, 2.1 - fall, -0.1 - 0.4 * scale]];
      list.push({
        g: tubeAlong(pts, {
          radial: 5,
          segs: 10,
          rad: (t) => [0.036 * (1 - 0.7 * t) + 0.004, 0.016 * (1 - 0.5 * t) + 0.003],
          up: (p, t, o) => o.set(p.x * 0.3, p.y - 1.95, p.z + 0.05),
          shade: (t, side) => (0.48 + 0.55 * Math.min(1, t / 0.75)) * (side < -0.3 ? 0.72 : 1) * (i % 3 === 1 ? 0.88 : 1) * (hi ? 1.06 : 1),
        }),
      });
    }
  }
  return mergeGeos(list);
}

export { trs };
