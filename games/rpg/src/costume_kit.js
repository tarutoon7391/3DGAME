// 衣装スキンの部品（costumes*.js から使う）。体の寸法は models.js の humanoid に合わせている
//   頭：x±0.25・y1.6〜2.1・z±0.25（顔は +Z）　胴：x±0.35・y0.83〜1.58・z±0.21
//   腕：肩（y1.52）から下へ 0.62、手は -0.68　脚：腰（y0.82）から下へ 0.82
// 画質 high は箱を面取りし（models.js の rbox）、ブーツの底・手袋の手・肩当ての重ね板・ベルトの金具・髪の房などの小物を足す。
// low は今までどおりの部品だけ（三角形と描く回数を増やさない）
import * as THREE from 'three';
import { rbox, pleat, cone, cyl, sphere, geo, mat, part } from './models.js';
import { SurfaceMaterial } from './materials/surface.js';
import { softCapeGeometry, domeGeometry, hairSheetGeometry, softPleatGeometry } from './materials/char_shapes.js';
import { isHigh } from './quality.js';

/**
 * 金属の材質（へこみ・傷・くすみの質感。環境マップが入ると映り込みで明るくなる）
 * 粗さは少し高め：暗いエリアの手元のランタン（真上から）で兜・肩当ての上の面が白く飛んで光のにじみが出ないように
 */
export const metal = (c) => mat(c, { metalness: 0.65, roughness: 0.46, surface: { kind: 'metal' } });
/** 光る材質（暗い所でも色が見える。質感なし） */
export const glow = (c) => mat(c, { emissive: c, emissiveIntensity: 0.8 });
/** 質感を決めた材質（c が材質ならそのまま） */
export const surf = (c, kind, extra = null) => (typeof c === 'number' ? mat(c, { surface: { kind }, ...(extra || {}) }) : c);
/** なめらかな陰影の材質（丸い髪・ローブなど、頂点の法線がなめらかな形に。面ごとの法線の形には効かない） */
export const soft = (c, kind) => (typeof c === 'number' ? mat(c, { flatShading: false, surface: { kind } }) : c);

const _col = new THREE.Color();
/** 色を暗く・明るくする（k 倍。材質が来たらそのまま返す） */
export const shade = (c, k) => (typeof c === 'number' ? _col.setHex(c).multiplyScalar(k).getHex() : c);
/** 色か材質を k 倍の明るさにした材質（材質なら金属感・質感をそのまま写す）。ふち・折り返し用 */
export function darker(c, k, kind = null) {
  if (typeof c === 'number') return kind ? surf(shade(c, k), kind) : mat(shade(c, k));
  const sk = c.surface?.kind;
  return mat(_col.copy(c.color).multiplyScalar(k).getHex(), { metalness: c.metalness, roughness: c.roughness, surface: sk ? { kind: sk } : null });
}

/**
 * 頂点の色に陰を焼いた形（softCapeGeometry など color を持つ形）専用の布の材質。なめらかな陰影（flatShading なし）
 * color を持たない形に使うと黒くなるので、ほかの部品には使わないこと
 */
export const shadedCloth = (c, kind = 'drape') => mat(c, { vertexColors: true, flatShading: false, surface: { kind } });

/**
 * マント（makeHero から。画質 high のとき）：背中に沿って丸まり、すそへ向かってひだが深くなる厚みのある布
 * （なめらかな陰影と、ひだの谷・首の下・すその陰を頂点の色に焼いたもの）、首の後ろの留め布、肩を越えて前で留める帯と留め金
 */
export function makeCape(R, color, { clasp = 0xc9a227, hem = null, z = -0.245, len = 0.92, wide = 0, flare = 0.03 } = {}) {
  const cm = surf(color, 'drape');
  const wt = 0.6 + wide;
  const wb = 0.86 + wide * 1.4;
  const shape = (v0, v1, puff) => geo(`cape3_${wt}_${len}_${v0}_${v1}_${puff}_${flare}`, () => softCapeGeometry(wt, wb, len, { curve: 0.11, v0, v1, puff, flare }));
  part(shape(0, 1, 0), shadedCloth(color), 0, 1.575, z, R);
  // すその縁取り（同じひだの形で少しふくらませて重ねる。hem＝縁の色、省くとマントの色を暗くした色）
  part(shape(0.88, 1, 0.006), shadedCloth(hem ?? shade(color, 0.62), 'cloth'), 0, 1.575, z, R);
  part(rbox(0.62 + wide, 0.1, 0.14, 0.035), cm, 0, 1.565, z + 0.04, R); // 首の後ろの留め布
  const strap = surf(shade(color, 0.7), 'leather');
  const cl = metal(clasp);
  for (const x of [-0.19, 0.19]) {
    part(rbox(0.07, 0.035, 0.42, 0.012), strap, x, 1.585, 0.0, R); // 肩を越える帯
    part(rbox(0.075, 0.075, 0.035, 0.014), cl, x, 1.53, 0.228, R); // 留め金
  }
}

/** 盾の飾り（盾の子にする：技で盾が大きくなるといっしょに大きくなる）。ふちの金属・真ん中の金具・横の帯 */
export function dressShield(s, [w, h, d], accent) {
  const rim = metal(0x7d848c);
  part(rbox(w * 0.55, h + 0.05, d + 0.05, 0.015, [1, 1], [1, 0.62]), rim, -w * 0.3, 0, 0, s);
  part(rbox(0.03, 0.05, d * 0.9, 0.01), rim, w / 2 + 0.005, h * 0.22, 0, s);
  const boss = part(cyl(d * 0.17, d * 0.2, 0.05, 10), metal(accent), w / 2 + 0.02, h * 0.04, 0, s);
  boss.rotation.z = Math.PI / 2;
}

/**
 * 体 h に部品を付ける道具一式
 * 位置はどれも親（既定は胴の根元 h.root）から見た座標。色は数値か材質
 */
export function kit(h) {
  const R = h.root;
  const M = (c) => (typeof c === 'number' ? mat(c) : c);
  const hi = isHigh();
  const ticks = [];
  const k = {
    R,
    ticks,
    hi,
    /** 毎フレーム動かす処理を足す（fn(t)：t は秒） */
    tick(fn) { ticks.push(fn); },
    /** 弾を撃ったときに呼ばれる処理（fn(color)：弾の色。双子の色の切り替え） */
    onShot: null,
    /** 個体ごとの材質（色をあとで変えるもの） */
    own: (c) => new SurfaceMaterial({ color: c, roughness: 0.85, flatShading: true, vertexColors: true, surface: { kind: 'cloth' } }),
    arms: [h.armL, h.armR], // [左腕, 右腕（武器を持つ側）]
    /** 色以外も指定した材質（{ color, transparent, opacity, emissive, surface … }） */
    mat: ({ color, ...rest }) => mat(color, rest),
    legs: [h.legL, h.legR].filter(Boolean),
    /** 箱（high は面取り） */
    b(w, hh, d, c, x = 0, y = 0, z = 0, parent = R, rx = 0, ry = 0, rz = 0) {
      const o = part(rbox(w, hh, d), M(c), x, y, z, parent);
      o.rotation.set(rx, ry, rz);
      return o;
    },
    /** 形を選べる箱：top・bot＝上下の大きさの倍率 [幅, 奥行き]（high のとき）、r＝面取り */
    bx(w, hh, d, c, x = 0, y = 0, z = 0, parent = R, { r = null, top = null, bot = null, rx = 0, ry = 0, rz = 0 } = {}) {
      const o = part(rbox(w, hh, d, r, top, bot), M(c), x, y, z, parent);
      o.rotation.set(rx, ry, rz);
      return o;
    },
    /** 円すい */
    cn(r, hh, c, x = 0, y = 0, z = 0, parent = R, rx = 0, ry = 0, rz = 0, seg = 6) {
      const o = part(cone(r, hh, seg), M(c), x, y, z, parent);
      o.rotation.set(rx, ry, rz);
      return o;
    },
    /** 円柱（rt：上の半径, rb：下の半径） */
    cy(rt, rb, hh, c, x = 0, y = 0, z = 0, parent = R, rx = 0, ry = 0, rz = 0, seg = 8) {
      const o = part(cyl(rt, rb, hh, seg), M(c), x, y, z, parent);
      o.rotation.set(rx, ry, rz);
      return o;
    },
    /** 輪（ロープの束・腕輪など） */
    tor(r, tube, c, x = 0, y = 0, z = 0, parent = R, rx = 0, ry = 0, rz = 0) {
      const o = part(geo(`tor${r}_${tube}`, () => new THREE.TorusGeometry(r, tube, 5, 10)), M(c), x, y, z, parent);
      o.rotation.set(rx, ry, rz);
      return o;
    },
    /** 球 */
    sp(r, c, x = 0, y = 0, z = 0, parent = R) {
      return part(sphere(r, 8, 6), M(c), x, y, z, parent);
    },

    // ---------------- 髪 ----------------
    /** 眉（high のとき。髪の色を少し暗くした色） */
    brows(c, y = 1.965) {
      if (!hi) return;
      const m = surf(shade(c, 0.6), 'hair');
      k.b(0.13, 0.03, 0.025, m, -0.12, y, 0.258, R, 0, 0, 0.12);
      k.b(0.13, 0.03, 0.025, m, 0.12, y, 0.258, R, 0, 0, -0.12);
    },
    /** 毛の房（high のとき）：下へ細くなる板。x・y・z は付け根の中心、len は長さ */
    lock(m, x, y, z, w = 0.12, len = 0.2, rx = 0, rz = 0, d = 0.06) {
      if (!hi) return null;
      return k.bx(w, len, d, m, x, y - len / 2, z, R, { r: 0.02, top: [1, 1], bot: [0.5, 0.7], rx, rz });
    },
    /**
     * 髪のふくらみ（high）：頭を包む楕円の丸屋根。後ろへ傾けて、前の生え際は高く・えり足は低くする（なめらかな陰影）
     * 戻り値の dome は房を生やす位置の計算（tuftAt）に使う
     */
    hairCap(c, { rx = 0.33, ry = 0.25, rz = 0.33, y = 1.99, z = -0.03, tilt = -0.3 } = {}) {
      const o = part(geo(`hcap${rx}_${ry}_${rz}`, () => domeGeometry(rx, ry, rz, 0.55, 16, 8)), soft(c, 'hair'), 0, y, z, R);
      o.rotation.x = tilt;
      return { mesh: o, rx, ry, rz, y, z, tilt };
    },
    /**
     * 丸屋根（hairCap の戻り値）の表面から、外へ向かって毛の房（円すい）を生やす（high）
     * th：てっぺんからの角度、ph：まわりの角度（0＝正面、π＝後ろ）、len・r：房の長さと太さ、sweep：後ろ下へなびく量
     */
    tuftAt(dome, m, th, ph, len = 0.22, r = 0.09, sweep = 0.5, seg = 5) {
      const d = new THREE.Vector3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
      const p = new THREE.Vector3(dome.rx * d.x, dome.ry * d.y, dome.rz * d.z);
      const nrm = new THREE.Vector3(d.x / dome.rx, d.y / dome.ry, d.z / dome.rz).normalize();
      const rot = new THREE.Euler(dome.tilt, 0, 0);
      p.applyEuler(rot);
      nrm.applyEuler(rot);
      const dir = nrm.clone().add(new THREE.Vector3(0, -0.35, -1).normalize().multiplyScalar(sweep)).normalize();
      const o = part(cone(r, len, seg), M(m), 0, 0, 0, R);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      o.position.set(p.x, p.y + dome.y, p.z + dome.z).addScaledVector(dir, len * 0.5 - r * 0.6);
      return o;
    },
    /**
     * style：short（短髪）, long（肩まで）, messy（ボサボサ）, spiky（逆立つ）, tied（後ろで束ねる）, bob（おかっぱ）
     * 画質 high は丸い髪のふくらみ（hairCap）に毛の房を重ねる（hairHi）。low は今までの箱
     */
    hair(c, style = 'short') {
      if (hi) return k.hairHi(c, style);
      const m = surf(c, 'hair');
      const dark = surf(shade(c, 0.78), 'hair');
      if (style !== 'spiky') k.b(0.56, 0.14, 0.56, m, 0, 2.13, -0.02);
      if (style === 'short' || style === 'tied') {
        k.b(0.56, 0.32, 0.12, m, 0, 1.96, -0.24);
        k.b(0.56, 0.08, 0.1, m, 0, 2.06, 0.23); // 前髪
        // えり足と前髪の房（high）
        if (style === 'short') for (const [x, rz] of [[-0.17, 0.15], [0, 0], [0.17, -0.15]]) k.lock(dark, x, 1.82, -0.27, 0.15, 0.14, 0.15, rz);
        for (const [x, rz] of [[-0.15, 0.2], [0.02, -0.05], [0.17, -0.25]]) k.lock(m, x, 2.06, 0.27, 0.13, 0.1, -0.2, rz, 0.05);
      }
      if (style === 'tied') {
        k.b(0.14, 0.12, 0.14, m, 0, 1.98, -0.34);
        if (hi) k.bx(0.13, 0.46, 0.11, dark, 0, 1.72, -0.37, R, { r: 0.03, top: [1, 1], bot: [0.45, 0.55], rx: 0.15 });
        else k.b(0.11, 0.42, 0.1, m, 0, 1.72, -0.36, R, 0.15);
        if (hi) k.tor(0.065, 0.02, 0x7a3b22, 0, 1.94, -0.35, R, Math.PI / 2 + 0.15); // 結い紐
      }
      if (style === 'bob') {
        k.b(0.58, 0.42, 0.14, m, 0, 1.9, -0.23);
        k.b(0.07, 0.4, 0.46, m, -0.285, 1.91, -0.02);
        k.b(0.07, 0.4, 0.46, m, 0.285, 1.91, -0.02);
        k.b(0.56, 0.1, 0.1, m, 0, 2.05, 0.23);
        for (const x of [-0.2, -0.07, 0.07, 0.2]) k.lock(dark, x, 1.72, -0.29, 0.13, 0.09, 0.3, 0, 0.05); // 毛先の内巻き
      }
      if (style === 'long') {
        k.b(0.58, 0.72, 0.14, m, 0, 1.76, -0.23);
        k.b(0.07, 0.5, 0.4, m, -0.285, 1.86, -0.05);
        k.b(0.07, 0.5, 0.4, m, 0.285, 1.86, -0.05);
        k.b(0.56, 0.1, 0.1, m, 0, 2.05, 0.23);
        // 背中に流れる毛束（high）
        for (const [x, len, rz] of [[-0.19, 0.5, 0.06], [-0.06, 0.58, 0.02], [0.07, 0.55, -0.02], [0.2, 0.46, -0.07]]) k.lock(dark, x, 1.5, -0.3, 0.15, len * 0.45, 0.08, rz, 0.06);
        for (const [x, rz] of [[-0.15, 0.2], [0.02, -0.05], [0.17, -0.25]]) k.lock(m, x, 2.06, 0.27, 0.13, 0.12, -0.2, rz, 0.05);
      }
      if (style === 'messy' || style === 'spiky') {
        if (style === 'messy') k.b(0.58, 0.36, 0.14, m, 0, 1.95, -0.23);
        else k.b(0.56, 0.12, 0.56, m, 0, 2.12, -0.02);
        const up = style === 'spiky' ? 0.34 : 0.22;
        for (const [x, z, rz, rx] of [[-0.18, 0.12, 0.6, 0.3], [0, 0.14, 0, 0.45], [0.18, 0.12, -0.6, 0.3], [-0.2, -0.12, 0.7, -0.3], [0.04, -0.06, -0.1, -0.2], [0.2, -0.16, -0.7, -0.4], [-0.06, -0.22, 0.2, -0.7]]) {
          k.cn(0.1, up, m, x, 2.2 + up * 0.3, z, R, rx, 0, rz, 4);
        }
        k.b(0.56, 0.1, 0.08, m, 0, 2.05, 0.24); // 前髪
        if (style === 'messy') for (const [x, rz] of [[-0.2, 0.3], [0, 0], [0.19, -0.3]]) k.lock(dark, x, 1.8, -0.28, 0.14, 0.16, 0.2, rz);
      }
      k.brows(c);
    },
    /** 髪（画質 high）：丸い髪のふくらみ・えり足・前髪の房・頭頂の毛束。髪型ごとに後ろ髪・横髪・束ねた髪を足す */
    hairHi(c, style) {
      const m = surf(c, 'hair');
      const dark = surf(shade(c, 0.74), 'hair');
      const lite = surf(shade(c, 1.12), 'hair');
      const spiky = style === 'spiky';
      const cap = k.hairCap(c, spiky ? { ry: 0.2, y: 1.98 } : {});
      // 頭頂から後ろへ流れる毛束（上・後ろから見たときの髪の立体感）
      const tufts = {
        short: [[0.35, 2.6, 0.17], [0.5, 3.4, 0.17], [0.55, 2.0, 0.16], [0.75, 2.9, 0.15], [0.8, 3.6, 0.15], [0.3, 3.1, 0.15]],
        tied: [[0.35, 2.6, 0.15], [0.55, 3.4, 0.15], [0.6, 2.1, 0.14], [0.3, 3.2, 0.14]],
        bob: [[0.35, 2.7, 0.14], [0.5, 3.5, 0.14], [0.55, 2.1, 0.13]],
        long: [[0.35, 2.7, 0.15], [0.5, 3.5, 0.15], [0.55, 2.1, 0.14], [0.4, 3.0, 0.14]],
        messy: [[0.3, 0.6, 0.2], [0.35, 2.3, 0.22], [0.5, 3.3, 0.22], [0.6, 1.5, 0.2], [0.75, 2.7, 0.2], [0.8, 3.7, 0.19], [0.55, 4.6, 0.2], [0.85, 5.3, 0.18], [0.2, 4.0, 0.2]],
        spiky: [[0.15, 0.5, 0.34], [0.35, 0.3, 0.32], [0.4, 1.4, 0.32], [0.45, 2.4, 0.33], [0.5, 3.3, 0.33], [0.45, 4.3, 0.32], [0.4, 5.2, 0.32], [0.75, 1.9, 0.26], [0.8, 3.0, 0.27], [0.75, 4.1, 0.26], [0.2, 3.6, 0.3]],
      }[style] || [];
      tufts.forEach(([th, ph, len], i) => k.tuftAt(cap, i % 2 ? dark : m, th, ph, len, spiky ? 0.1 : 0.085, spiky ? 0.25 : 0.65));
      // 前髪の房（額にかかる）
      const bangs = style === 'bob' || style === 'long' ? [[-0.18, 0.22, 0.13], [-0.06, 0.06, 0.15], [0.07, -0.08, 0.14], [0.19, -0.24, 0.12]] : [[-0.16, 0.25, 0.11], [0.0, -0.04, 0.13], [0.16, -0.26, 0.1]];
      for (const [x, rz, len] of bangs) k.lock(x > 0 ? m : lite, x, 2.1, 0.275, 0.13, len, -0.28, rz, 0.05);
      // もみあげ
      for (const s of [-1, 1]) k.bx(0.05, 0.17, 0.12, m, s * 0.272, 1.9, 0.03, R, { r: 0.015, top: [1, 1], bot: [0.8, 0.6] });
      if (style === 'short' || style === 'messy' || style === 'spiky' || style === 'tied') {
        // えり足（後ろ髪の下の部分）と毛先
        k.bx(0.5, 0.2, 0.12, m, 0, 1.86, -0.24, R, { r: 0.04, top: [1.04, 1], bot: [0.9, 0.85] });
        const tips = style === 'messy' ? [[-0.18, 0.2, 0.18], [-0.06, 0.05, 0.2], [0.07, -0.08, 0.19], [0.19, -0.22, 0.17]] : [[-0.16, 0.14, 0.13], [0, 0, 0.15], [0.16, -0.14, 0.13]];
        for (const [x, rz, len] of tips) k.lock(dark, x, 1.8, -0.27, 0.15, len, 0.18, rz, 0.07);
      }
      if (style === 'tied') {
        // 後ろで束ねた髪：結び目・結い紐・下へ細くなる房
        k.bx(0.15, 0.13, 0.14, m, 0, 1.97, -0.33, R, { r: 0.05 });
        k.bx(0.13, 0.5, 0.11, dark, 0, 1.7, -0.37, R, { r: 0.035, top: [1, 1], bot: [0.4, 0.5], rx: 0.15 });
        k.tor(0.065, 0.02, 0x7a3b22, 0, 1.94, -0.35, R, Math.PI / 2 + 0.15);
      }
      if (style === 'bob') {
        // おかっぱ：後ろと横を包む髪（すそは内へ巻く）
        k.bx(0.6, 0.38, 0.14, m, 0, 1.86, -0.235, R, { r: 0.05, top: [1, 1], bot: [0.94, 0.9] });
        for (const s of [-1, 1]) k.bx(0.08, 0.36, 0.44, m, s * 0.29, 1.88, -0.02, R, { r: 0.035, top: [1, 1], bot: [0.85, 0.94] });
        for (const x of [-0.2, -0.07, 0.07, 0.2]) k.lock(dark, x, 1.72, -0.29, 0.13, 0.09, 0.3, 0, 0.05);
      }
      if (style === 'long') {
        // 背中に流れる長い髪（頭の後ろを包んで下へ細くなる、毛先の波打つ髪）と毛束、肩の前に垂れる横の髪
        part(geo('hsheet_long', () => hairSheetGeometry(0.62, [0.33, 0.33, 0], [0.26, 0.2, -0.1], 0.08)), mat(c, { flatShading: false, side: THREE.DoubleSide, surface: { kind: 'hair' } }), 0, 2.0, -0.03, R);
        for (const [x, len, rz, cc] of [[-0.13, 0.16, 0.06, dark], [0.0, 0.2, 0.0, m], [0.13, 0.15, -0.06, dark]]) k.lock(cc, x, 1.46, -0.33, 0.12, len, 0.12, rz, 0.06);
        for (const s of [-1, 1]) {
          k.bx(0.09, 0.4, 0.15, m, s * 0.28, 1.8, 0.0, R, { r: 0.03, top: [1, 1], bot: [0.7, 0.6], rz: s * -0.05 });
          k.lock(dark, s * 0.28, 1.6, 0.02, 0.08, 0.14, 0, s * -0.08, 0.1);
        }
      }
      k.brows(c);
    },

    // ---------------- 服 ----------------
    /**
     * すそ（ローブ・スカート）。top から bottom まで。flare：すその広がり
     * high は、なめらかなひだの筒（谷とすその陰を頂点の色に焼いたもの）。hem：すその縁取りの色（high のとき、同じひだの形で重ねる）
     */
    skirt(c, top = 1.0, bottom = 0.12, flare = 0.12, front = true, hem = null) {
      const hh = top - bottom;
      const smooth = hi && typeof c === 'number';
      const g = smooth ? geo(`spleat_${flare}_${hh}`, () => softPleatGeometry(0.4, 0.4 + flare, hh)) : pleat(0.4, 0.4 + flare, hh, 16, 0.02, 0.07);
      const o = part(g, smooth ? shadedCloth(c) : surf(c, 'drape'), 0, bottom + hh / 2, 0, R);
      o.rotation.y = Math.PI / 8;
      o.scale.z = 0.7;
      if (!front) o.position.z = -0.04;
      if (smooth && hem != null) {
        const v0 = 1 - Math.min(0.5, 0.07 / hh);
        part(geo(`spleat_hem_${flare}_${hh}`, () => softPleatGeometry(0.4, 0.4 + flare, hh, { v0, v1: 1, rows: 1, puff: 0.014 })), shadedCloth(hem, 'cloth'), 0, 0, 0, o);
      }
      return o;
    },
    /** 腰巻き（前後の垂れ布） */
    loincloth(c, len = 0.45) {
      const m = surf(c, 'drape');
      k.bx(0.4, len, 0.04, m, 0, 0.92 - len / 2, 0.23, R, { top: [1, 1], bot: [1.12, 1] });
      k.bx(0.4, len, 0.04, m, 0, 0.92 - len / 2, -0.23, R, { top: [1, 1], bot: [1.12, 1] });
    },
    /** ベルト（buckle：バックルの色）。high は金具の枠・後ろの鋲と小物入れ */
    belt(c, buckle = null, y = 0.98) {
      const m = surf(c, 'leather');
      k.b(0.74, 0.09, 0.46, m, 0, y, 0);
      if (buckle != null) {
        k.b(0.13, 0.11, 0.03, buckle, 0, y, 0.24);
        if (hi) k.b(0.03, 0.06, 0.02, darker(m, 0.45), 0, y, 0.257); // 留め具の穴
      }
      if (hi) {
        // 鋲（前）と右腰の小物入れ（背中に付けるとマントを突き抜けるので横に）
        const stud = metal(0xb0a48a);
        for (const x of [-0.22, 0.22]) k.b(0.04, 0.04, 0.02, stud, x, y, 0.235);
        k.bx(0.08, 0.13, 0.16, darker(m, 0.9), 0.395, y - 0.07, -0.05, R, { r: 0.025, top: [1, 1], bot: [0.85, 0.9] }); // 小物入れ
        k.b(0.085, 0.04, 0.165, darker(m, 0.7), 0.397, y - 0.015, -0.05); // ふた
      }
    },
    /** 腕の袖をかぶせる（wide：先が広がった袖）。high は袖口の折り返し */
    sleeves(c, wide = false, len = 0.5) {
      const m = surf(c, 'cloth');
      for (const a of k.arms) {
        k.bx(0.24, len, 0.26, m, 0, -len / 2 + 0.02, 0, a, { top: [1.05, 1.05], bot: [0.95, 0.95] });
        if (wide) k.bx(0.3, 0.2, 0.32, surf(c, 'drape'), 0, -len + 0.06, 0, a, { top: [0.85, 0.85], bot: [1.05, 1.05] });
        else if (hi) k.b(0.26, 0.05, 0.28, darker(m, 0.8), 0, -len + 0.04, 0, a);
      }
    },
    /** 肩当て（high は下に重ね板とふち） */
    pads(c, w = 0.32, hh = 0.14) {
      for (const a of k.arms) {
        k.bx(w, hh, w, c, 0, 0.02, 0, a, { top: [0.86, 0.86], bot: [1, 1] });
        if (hi) {
          k.bx(w * 0.94, hh * 0.55, w * 0.98, c, 0, 0.02 - hh * 0.62, 0, a, { top: [0.95, 0.95], bot: [1.04, 1.02] });
          k.b(w + 0.02, 0.025, w + 0.02, darker(M(c), 0.6), 0, 0.02 - hh / 2 + 0.01, 0, a);
        }
      }
    },
    /** 手袋・籠手（len：手首から上の長さ）。high は手もおおい、手首に折り返し */
    gloves(c, len = 0.2) {
      const m = surf(c, 'leather');
      for (const a of k.arms) {
        k.bx(0.22, len, 0.24, m, 0, -0.62 + len / 2 - 0.02, 0, a, { top: [1.08, 1.06], bot: [1, 1] });
        if (hi) {
          k.bx(0.185, 0.14, 0.205, m, 0, -0.69, 0, a, { r: 0.04 });
          k.b(0.07, 0.1, 0.07, m, 0, -0.665, 0.1, a); // 親指
          k.b(0.25, 0.045, 0.27, darker(m, 0.75), 0, -0.62 + len - 0.03, 0, a); // 手首の折り返し
        }
      }
    },
    /** ブーツ（hh：高さ）。high は靴底・つま先・上の折り返し（肌の色なら素足：つま先だけ） */
    boots(c, hh = 0.2) {
      const bare = typeof c === 'number' && mat(c).surface?.kind === 'skin';
      const m = surf(c, bare ? 'skin' : 'leather');
      for (const l of k.legs) {
        k.b(0.27, hh, 0.33, m, 0, -0.82 + hh / 2, 0.02, l);
        if (!hi) continue;
        k.bx(0.25, 0.11, 0.17, m, 0, -0.765, 0.15, l, { r: 0.035, top: [0.9, 1], bot: [1, 1] }); // つま先
        if (bare) continue;
        k.b(0.29, 0.04, 0.42, surf(0x2b2119, 'leather'), 0, -0.8, 0.06, l); // 靴底
        if (hh >= 0.18) k.bx(0.3, 0.06, 0.36, darker(m, 0.8), 0, -0.82 + hh - 0.01, 0.02, l, { top: [1.04, 1.04], bot: [1, 1] }); // 折り返し
      }
    },
    /** ズボンの上に巻くもの（脚絆・すね当てなど）。high はひざ当て */
    shins(c, top = -0.35, bottom = -0.72) {
      for (const l of k.legs) {
        k.bx(0.27, top - bottom, 0.31, c, 0, (top + bottom) / 2, 0.01, l, { top: [1.04, 1.04], bot: [0.94, 0.96] });
        if (hi) k.bx(0.2, 0.13, 0.08, c, 0, Math.min(top, Math.max(bottom, -0.39)), 0.165, l, { r: 0.03, top: [0.8, 1], bot: [1, 1] }); // ひざ（脚の付け根から約 0.4 下）
      }
    },
    /** 胴の上に重ねる板（胸当て・ベストなど）。high は胸が張って下がしまった形 */
    chest(c, top = 1.58, bottom = 1.1, depth = 0.46) {
      return k.bx(0.73, top - bottom, depth, c, 0, (top + bottom) / 2, 0, R, { top: [1.02, 1.02], bot: [0.93, 0.94] });
    },
    /** 首巻き・マフラー */
    scarf(c, tail = 0.3) {
      const m = surf(c, 'drape');
      k.b(0.56, 0.12, 0.5, m, 0, 1.6, 0);
      if (tail) k.bx(0.14, tail, 0.06, m, 0.14, 1.55 - tail / 2, -0.26, R, { top: [1, 1], bot: [1.2, 1], rx: 0.15 });
    },
    /** 腰の小物入れ */
    pouch(c, x, y = 0.9, z = 0.2, s = 0.14) {
      return k.bx(s, s, s * 0.8, surf(c, 'leather'), x, y, z, R, { r: 0.025 });
    },

    // ---------------- 頭 ----------------
    /** とんがり帽子（high はつばが垂れ、先が後ろへ折れる） */
    wizardHat(c, band = null, tilt = -0.2) {
      const m = surf(c, 'cloth');
      if (hi) {
        k.cy(0.3, 0.46, 0.07, m, 0, 2.14, 0, R, 0, 0, 0, 14); // 垂れたつば
        const t = k.cy(0.12, 0.28, 0.6, m, 0, 2.47, -0.03, R, tilt, 0, 0, 10);
        k.cn(0.12, 0.42, m, 0, 0.461, -0.135, t, -0.7, 0, 0, 10); // 後ろへ折れた先（付け根を筒の上端に合わせる）
        if (band != null) {
          k.cy(0.29, 0.3, 0.08, band, 0, 2.21, 0, R, 0, 0, 0, 10);
          k.b(0.09, 0.09, 0.03, metal(0xd4b15a), 0, 2.21, 0.3); // 帯の金具
        }
        return t;
      }
      k.cy(0.42, 0.42, 0.05, c, 0, 2.15, 0, R, 0, 0, 0, 10);
      const t = k.cn(0.28, 0.72, c, 0, 2.5, -0.04, R, tilt, 0, 0, 8);
      if (band != null) k.cy(0.29, 0.3, 0.07, band, 0, 2.2, 0, R, 0, 0, 0, 8);
      return t;
    },
    /** はちまき（tails：後ろの結び目の垂れ） */
    headband(c, tails = true) {
      const m = surf(c, 'cloth');
      k.b(0.54, 0.08, 0.54, m, 0, 2.0, 0);
      if (tails) {
        if (hi) k.b(0.08, 0.07, 0.05, m, 0, 2.0, -0.29); // 結び目
        k.b(0.07, 0.24, 0.03, m, 0.06, 1.88, -0.29, R, 0.3, 0, 0.2);
        k.b(0.07, 0.2, 0.03, m, -0.06, 1.9, -0.29, R, 0.3, 0, -0.25);
      }
    },
    /** 顔の下半分を覆う布 */
    mask(c) {
      const m = surf(c, 'cloth');
      k.b(0.54, 0.2, 0.06, m, 0, 1.73, 0.26);
      k.b(0.06, 0.2, 0.5, m, -0.27, 1.73, 0);
      k.b(0.06, 0.2, 0.5, m, 0.27, 1.73, 0);
    },
    /** 頭巾・フード（open：顔の所を開ける） */
    hood(c, down = false) {
      const m = surf(c, 'cloth');
      if (down) {
        // 下ろしたフード（首の後ろにたまる）
        k.bx(0.6, 0.22, 0.24, m, 0, 1.6, -0.24, R, { r: 0.06, top: [0.9, 0.85], bot: [1, 1] });
        return;
      }
      k.b(0.6, 0.14, 0.6, m, 0, 2.15, -0.02);
      k.b(0.6, 0.56, 0.12, m, 0, 1.86, -0.27);
      k.b(0.06, 0.5, 0.52, m, -0.3, 1.88, -0.02);
      k.b(0.06, 0.5, 0.52, m, 0.3, 1.88, -0.02);
      if (hi) k.bx(0.3, 0.2, 0.2, m, 0, 2.12, -0.3, R, { top: [0.4, 0.5], bot: [1, 1], rx: -0.5 }); // 後ろのとがり
    },
    /** 目（色を変える。光らせるなら glow を渡す） */
    eyes(c, y = 1.88) {
      k.b(0.09, 0.11, 0.02, c, -0.12, y, 0.262);
      k.b(0.09, 0.11, 0.02, c, 0.12, y, 0.262);
    },
  };
  return k;
}
