// エリアの空気の演出：描画の層を作る（W4。effects/ambient.js から使う）
// 1つの層＝1回の描画。粒の配置はエリアの読み込み時に自前の種つき乱数で1回だけ決め、動きは全部シェーダ（ambient_glsl.js）
import * as THREE from 'three';
import { FIELD_VERT, EMIT_VERT, POINT_FRAG, QUAD_VERT, QUAD_FRAG } from './ambient_glsl.js';

/** 粒の形の番号（ambient_glsl.js の POINT_FRAG） */
export const SHAPES = { glow: 0, disk: 1, flake: 2, streak: 3, fluff: 4, bubble: 5, glint: 6, ember: 7 };

const lerp = (a, b, t) => a + (b - a) * t;
const pick = (r, [a, b]) => lerp(a, b, r());
const WHITE = new THREE.Color(1, 1, 1);
const cA = new THREE.Color();
const cB = new THREE.Color();

/** 色の指定 → 線形の色（'glow'＝出どころの色、'glow+'＝それを白へ寄せた熱い色） */
function resolveColor(out, spec, glowHex) {
  if (spec === 'glow' || spec === 'glow+') {
    out.setHex(glowHex);
    if (spec === 'glow+') out.lerp(WHITE, 0.55);
  } else out.setHex(spec);
  return out;
}

/** 層の材質。霧の uniform は three が毎回書くので、材質ごとに複製して持つ */
function makeMat(vert, frag, add, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    defines: add ? { AMB_ADD: 1, ...defines } : defines,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

function geoOf(attrs) {
  const g = new THREE.BufferGeometry();
  for (const [name, arr, size] of attrs) g.setAttribute(name, new THREE.BufferAttribute(arr, size));
  return g;
}

/**
 * 光の筋の並び（画質 high）。大きな板の層と、漂う粒の層（筋の中の塵を光らせる）で同じものを使う
 * it：{ n, len, w, a, c, sink }。light：光の進む向き
 */
export function makeShafts(rnd, it, light) {
  const lightY = Math.abs(light.y) || 0.5;
  const cs = Array.isArray(it.c) ? it.c : [it.c, it.c];
  const out = [];
  for (let k = 0; k < Math.min(24, it.n); k++) {
    const len = pick(rnd, it.len);
    cA.setHex(cs[0]);
    cB.setHex(cs[1]);
    const c = cA.lerp(cB, rnd());
    // 下の端が床より少し下に入る高さ（床ぎわまで明るく、境目は床の近くで消す）。sink が負なら持ち上げる
    out.push({ fx: rnd(), fz: rnd(), y: lightY * len * 0.5 - (it.sink ?? 1.5), w: pick(rnd, it.w), len, ph: rnd(), a: pick(rnd, it.a), r: c.r, g: c.g, b: c.b });
  }
  return out;
}

/**
 * 漂う粒の層。種類（species）の配列を1つの Points にまとめる
 * species：{ shape, n, box, c:[色,色], size:[m,m], y:[下,上], v:[x,y,z], vj:[x,y,z], sway:[m,m], tw, a:[不透明度,不透明度], lit }
 *   lit：光の筋の中で明るくなる度合い（0〜1。筋が無い low では効かない）
 * conf：{ box, ahead:[m,m], refY, near, maxPx, patch, beams }。beams＝{ list（makeShafts）, box, ahead, light, gain:[筋の外,中] }
 */
export function buildField(rnd, list, conf, add, shared, mul) {
  const counts = list.map((s) => Math.round(s.n * mul));
  const total = counts.reduce((p, n) => p + n, 0);
  if (!total) return null;
  const pos = new Float32Array(total * 3);
  const mv = new Float32Array(total * 4);
  const lk = new Float32Array(total * 4);
  const col = new Float32Array(total * 4);
  const yr = new Float32Array(total * 4);
  let i = 0;
  list.forEach((s, si) => {
    const box = s.box ?? conf.box ?? 36;
    cA.setHex(s.c[0]);
    cB.setHex(s.c[1] ?? s.c[0]);
    const vj = s.vj || [0, 0, 0];
    const sway = s.sway || [0, 0];
    for (let k = 0; k < counts[si]; k++, i++) {
      pos.set([rnd(), rnd(), rnd()], i * 3);
      mv.set([s.v[0] + (rnd() * 2 - 1) * vj[0], s.v[1] + (rnd() * 2 - 1) * vj[1], s.v[2] + (rnd() * 2 - 1) * vj[2], pick(rnd, sway)], i * 4);
      lk.set([lerp(s.size[0], s.size[1], rnd() ** 1.6), rnd(), s.tw || 0, SHAPES[s.shape]], i * 4);
      const m = rnd();
      col.set([lerp(cA.r, cB.r, m), lerp(cA.g, cB.g, m), lerp(cA.b, cB.b, m), pick(rnd, s.a)], i * 4);
      yr.set([s.y[0], Math.max(0.1, s.y[1] - s.y[0]), box, s.lit ?? 0], i * 4);
    }
  });
  const geo = geoOf([['position', pos, 3], ['aMove', mv, 4], ['aLook', lk, 4], ['aCol', col, 4], ['aYR', yr, 4]]);
  const uniforms = {
    uTime: shared.uTime,
    uViewH: shared.uViewH,
    uMaxPx: { value: conf.maxPx ?? 36 },
    uAhead: { value: new THREE.Vector2(...(conf.ahead || [4, 14])) },
    uRefY: { value: conf.refY ?? 1.5 },
    uNear: { value: conf.near ?? 0.9 },
    uPatch: { value: conf.patch ?? 0.5 },
  };
  const B = conf.beams;
  const lit = B && B.list.length && list.some((s) => s.lit);
  if (lit) {
    Object.assign(uniforms, {
      uBeams: { value: Array.from({ length: 24 }, (_, k) => (B.list[k] ? new THREE.Vector4(B.list[k].fx, B.list[k].fz, B.list[k].w * 0.5, B.list[k].y) : new THREE.Vector4())) },
      uBeamN: { value: Math.min(24, B.list.length) },
      uBeamBox: { value: B.box },
      uBeamAhead: { value: new THREE.Vector2(...B.ahead) },
      uLight: { value: B.light.clone() },
      uBeamGain: { value: new THREE.Vector2(...(B.gain || [0.4, 1.6])) },
    });
  }
  const mat = makeMat(FIELD_VERT, POINT_FRAG, add, uniforms, lit ? { AMB_BEAMS: 1 } : {});
  return new THREE.Points(geo, mat);
}

/**
 * 光る物（world.extra.glows）の出どころの一覧を作る。kind ごとの置き方
 * 戻り値：[{ x, y, z, ex, ez, glow }]（ex・ez＝毎回の出どころのばらつきの半幅）
 */
export function sourcesOf(rnd, glows, kind, spec) {
  const out = [];
  for (const g of glows) {
    if (g.kind !== kind) continue;
    if (kind === 'circle') {
      // 縁から多め、内側からも少し
      const n = spec.n;
      for (let k = 0; k < n; k++) {
        const rim = rnd() < (spec.rim ?? 0.7);
        const rad = rim ? g.r * lerp(0.88, 1.0, rnd()) : g.r * 0.85 * Math.sqrt(rnd());
        const an = rnd() * Math.PI * 2;
        out.push({ x: g.x + Math.cos(an) * rad, y: 0.06, z: g.z + Math.sin(an) * rad, ex: 0.35, ez: 0.35, glow: g, one: true });
      }
    } else if (kind === 'lava') {
      // 川に沿って間をあけた煙の柱（plume）を立てる
      const alongZ = g.d >= g.w;
      const len = alongZ ? g.d : g.w;
      const wid = alongZ ? g.w : g.d;
      for (let s = -len / 2 + spec.spacing * 0.5; s < len / 2; s += spec.spacing) {
        const a = s + (rnd() - 0.5) * spec.spacing * 0.6;
        const b = (rnd() - 0.5) * wid * 0.5;
        out.push({ x: g.x + (alongZ ? b : a), y: g.y + 0.1, z: g.z + (alongZ ? a : b), ex: spec.ext ?? 1, ez: spec.ext ?? 1, glow: g });
      }
    } else if (kind === 'portal') {
      out.push({ x: g.x, y: 0.15, z: g.z, ex: (g.w || 3) * 0.45, ez: 0.25, glow: g });
    } else {
      // 松明・結晶など：その場所から（大きさ r に合わせてばらつかせる）
      const e = spec.ext ?? Math.max(0.12, (g.r || 0.2) * 0.6);
      out.push({ x: g.x, y: g.y + (spec.dy ?? 0.1), z: g.z, ex: e, ez: e, glow: g });
    }
  }
  return out;
}

/**
 * 出どころから昇る粒の層。emits：[{ spec, sources }]
 * spec：{ n, shape, c, hot, size, rise, life, turb, a, flick, wind, spread, grav, show }
 */
export function buildEmit(rnd, emits, conf, shared, mul) {
  let total = 0;
  const per = emits.map(({ spec, sources }) => {
    const n = Math.max(1, Math.round(spec.n * mul));
    const cnt = sources.length && sources[0].one ? Math.round(sources.length * mul) : sources.length * n;
    total += cnt;
    return { n, cnt };
  });
  if (!total) return null;
  const pos = new Float32Array(total * 3);
  const mv = new Float32Array(total * 4);
  const lk = new Float32Array(total * 4);
  const col = new Float32Array(total * 4);
  const hot = new Float32Array(total * 3);
  const ext = new Float32Array(total * 4);
  const show = new Float32Array(total);
  let i = 0;
  emits.forEach(({ spec, sources }, ei) => {
    const { n, cnt } = per[ei];
    for (let k = 0; k < cnt; k++, i++) {
      // 縁などで1粒ずつ出どころを持つもの（one）はそのまま、それ以外は1か所から n 粒
      const src = sources[0]?.one ? sources[Math.floor((k / cnt) * sources.length)] : sources[Math.floor(k / n)];
      pos.set([src.x, src.y, src.z], i * 3);
      mv.set([pick(rnd, spec.rise), pick(rnd, spec.turb || [0, 0]), pick(rnd, spec.life), spec.wind ?? 0.6], i * 4);
      lk.set([lerp(spec.size[0], spec.size[1], rnd() ** 1.5), rnd(), spec.flick ?? 0, SHAPES[spec.shape || 'glow']], i * 4);
      resolveColor(cA, spec.c ?? 'glow', src.glow.color);
      resolveColor(cB, spec.hot ?? 'glow+', src.glow.color);
      col.set([cA.r, cA.g, cA.b, pick(rnd, spec.a)], i * 4);
      hot.set([cB.r, cB.g, cB.b], i * 3);
      ext.set([src.ex, src.ez, spec.spread ?? 0, spec.grav ?? 0], i * 4);
      show[i] = spec.show ?? 1;
    }
  });
  const geo = geoOf([['position', pos, 3], ['aMove', mv, 4], ['aLook', lk, 4], ['aCol', col, 4], ['aHot', hot, 3], ['aExt', ext, 4], ['aShow', show, 1]]);
  const mat = makeMat(EMIT_VERT, POINT_FRAG, true, {
    uTime: shared.uTime,
    uViewH: shared.uViewH,
    uMaxPx: { value: conf.maxPx ?? 36 },
    uWind: { value: new THREE.Vector3(...(conf.wind || [0, 0, 0])) },
    uMaxDist: { value: conf.maxDist ?? 120 },
  });
  return new THREE.Points(geo, mat);
}

/**
 * 大きな板の層（画質 high だけ）。items：[{ mode:'shaft'|'mist'|'plume', ... }]
 *   shaft：光の筋（box の中で巻き戻す）{ list（makeShafts の戻り値） }
 *   mist：床の霧・煙（box の中で巻き戻す）{ n, y, w, squash, a, c, v }
 *   plume：出どころ（sources）から昇る煙・熱気 { sources, n, rise, life, w, a, c, jit, drift }
 * conf：{ box, ahead, refY, light（光の進む向き）, floorFade }
 */
export function buildQuads(rnd, items, conf, add, shared, tex, mul = 1) {
  const rows = [];
  for (const it of items) {
    if (it.mode === 'shaft') {
      for (const s of it.list) rows.push([s.fx, s.y, s.fz, 1, 0, 0, 0, 0, s.w, s.len, s.ph, s.a, s.r, s.g, s.b, 0]);
      continue;
    }
    const cs = Array.isArray(it.c) ? it.c : [it.c, it.c];
    const color = (glowHex = 0xffffff) => {
      resolveColor(cA, cs[0], glowHex);
      resolveColor(cB, cs[1], glowHex);
      return cA.lerp(cB, rnd());
    };
    if (it.mode === 'plume') {
      const d = it.drift || [0, 0];
      for (const src of it.sources) {
        // 魔法陣は出どころ1つにつき1枚（出どころの数が n）、それ以外は1か所から n 枚
        for (let k = 0; k < (src.one ? 1 : Math.max(1, Math.round(it.n * mul))); k++) {
          const c = color(src.glow.color);
          const w = pick(rnd, it.w);
          rows.push([src.x, src.y, src.z, 0, d[0], pick(rnd, it.rise), d[1], pick(rnd, it.life), w, w * (it.squash ?? 1), rnd(), pick(rnd, it.a), c.r, c.g, c.b, it.jit ?? 1]);
        }
      }
    } else {
      const v = it.v || [0, 0, 0];
      for (let k = 0; k < Math.round(it.n * mul); k++) {
        const c = color();
        const w = pick(rnd, it.w);
        rows.push([rnd(), pick(rnd, it.y), rnd(), 0, v[0], 0, v[2], 0, w, w * (it.squash ?? 1), rnd(), pick(rnd, it.a), c.r, c.g, c.b, 0]);
      }
    }
  }
  if (!rows.length) return null;
  const n = rows.length;
  const arrs = [new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 4)];
  rows.forEach((r, i) => arrs.forEach((a, j) => a.set(r.slice(j * 4, j * 4 + 4), i * 4)));
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  ['iPos', 'iMove', 'iLook', 'iCol'].forEach((name, j) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(arrs[j], 4)));
  geo.instanceCount = n;
  const mat = makeMat(QUAD_VERT, QUAD_FRAG, add, {
    uTime: shared.uTime,
    uViewH: shared.uViewH,
    uMaxPx: { value: 0 },
    uBox: { value: new THREE.Vector2(conf.box, conf.box) },
    uAhead: { value: new THREE.Vector2(...(conf.ahead || [3, 12])) },
    uRefY: { value: conf.refY ?? 1.0 },
    uLight: { value: conf.light.clone() },
    uTex: { value: tex },
    uFloorFade: { value: conf.floorFade ?? 0.8 },
  });
  mat.side = THREE.DoubleSide;
  return new THREE.Mesh(geo, mat);
}

/** 煙の板のテクスチャ（ふわっとした雲のかたまり。R に濃さ）。自前の種つき乱数で毎回同じ形。画質 high の読み込み時だけ作る */
export function makePuffTexture(rnd) {
  const S = 96;
  // 中心に寄った位置に、柔らかい丸をいくつも重ねる
  const blobs = [];
  for (let i = 0; i < 28; i++) {
    const gx = (rnd() + rnd() + rnd()) / 3 - 0.5;
    const gy = (rnd() + rnd() + rnd()) / 3 - 0.5;
    blobs.push([0.5 + gx * 1.05, 0.5 + gy * 0.85, lerp(0.07, 0.19, rnd()), lerp(0.4, 1, rnd())]);
  }
  const dens = new Float32Array(S * S);
  let max = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const v = (y + 0.5) / S;
      let d = 0;
      for (const [bx, by, br, ba] of blobs) {
        const dx = u - bx;
        const dy = v - by;
        d += ba * Math.exp(-(dx * dx + dy * dy) / (br * br));
      }
      // 端は必ず 0 にする（板の四角が見えないように）
      const m = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2);
      d *= m * m * (3 - 2 * m);
      dens[y * S + x] = d;
      max = Math.max(max, d);
    }
  }
  const px = new Uint8Array(S * S * 4);
  const K = 1 - Math.exp(-2.2);
  for (let i = 0; i < S * S; i++) {
    const v = Math.round((255 * (1 - Math.exp((-2.2 * dens[i]) / max))) / K);
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
    px[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
