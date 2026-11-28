// 設置エリアの地面の板と、縁の光の壁（シェーダ。1つのエリア＝板1枚＋壁1本の描画2回）
//   板：塗り・地面を暗くする・系統ごとの模様（波紋・光の筋・六角・ひび・泡・渦…）・縁の線・回る模様の帯を1回で描く
//   壁：縁から立ち上がる低い光。下ほど明るく、上へ流れる筋。横から見る所ほど明るい（ガラスの筒のように）
// 模様の大きさはすべて m で決めるので、小さいエリアでも大きいエリアでも線の太さ・模様の大きさがそろう
// 画質 low（uHigh=0）：ノイズを使う模様・ちらつきを省いて、塗り・縁・帯だけにする
import * as THREE from 'three';
import { FOG_VARY, OUT_PARS, HEX_FN, PREMUL_BLEND, AREA_SHARED, withFog } from './area_glsl.js';
import { areaNoise, runeAtlas, RUNE_ROW, RUNE_ROWS, RUNE_COLS } from './area_tex.js';
import { PAT } from '../data/auras.js';
import { quietly } from './core_rng.js';

const FLOOR_VERT = /* glsl */ `
uniform float uExt;
varying vec2 vP;
${FOG_VARY}
void main() {
  vP = position.xz * uExt;
  vec4 mv = modelViewMatrix * vec4(position.x * uExt, position.y, position.z * uExt, 1.0);
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FLOOR_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform vec3 uDark;
uniform float uR;
uniform float uTime;
uniform float uHigh;
uniform float uAlpha;
uniform float uBoost;
uniform float uFill;
uniform float uEdge;
uniform float uRim;
uniform float uDarkA;
uniform float uPat;
uniform vec4 uPP;
uniform float uFlick;
uniform float uRuneRow;
uniform float uRuneN;
uniform float uRuneA;
uniform float uSpin;
uniform float uSeed;
uniform float uFlash;
uniform float uBack;
uniform sampler2D uRunes;
uniform sampler2D uNoise;
varying vec2 vP;
${OUT_PARS}
${HEX_FN}
float lineAt(float x, float w, float aa) { return 1.0 - smoothstep(w, w + aa * 1.5, abs(x)); }
void main() {
  float d = length(vP);
  float R = max(uR, 0.05);
  if (d > R + 0.75) discard;
  float aa = max(fwidth(d), 0.002);
  float e = R - d;
  float inside = smoothstep(-aa, aa, e);
  float rr = clamp(d / R, 0.0, 1.0);
  vec2 q = d > 1e-4 ? vP : vec2(0.0, 1.0);
  float ang = atan(q.x, q.y);
  float turn = ang * 0.15915494;
  float hi = uHigh;

  // ---- 縁のちらつき（炎・雷）。角度方向に 4 周期＝継ぎ目なし ----
  float flick = 1.0;
  if (uFlick > 0.0 && hi > 0.5) {
    float n = texture2D(uNoise, vec2(turn * 4.0 + uTime * 0.11, uTime * 0.83 + uSeed)).g;
    float n2 = texture2D(uNoise, vec2(turn * 8.0 - uTime * 0.23, uTime * 1.7)).r;
    flick = mix(1.0, 0.3 + 1.5 * n * (0.6 + 0.8 * n2), uFlick);
  }

  // ---- 塗り（中心はうすく縁ほど濃い）・縁の内側のにじみ・縁の線・外へのにじみ ----
  float fill = uFill * inside * (0.3 + 0.7 * rr * rr);
  float edge = uEdge * inside * exp(-max(e, 0.0) * 2.6);
  float rim = lineAt(e - 0.07, 0.035, aa);
  float halo = exp(-abs(e - 0.07) * 7.0);
  float outer = (1.0 - inside) * exp(max(e, -2.0) * 5.0);

  // ---- 回る模様の帯（縁から少し内側。幅は m で決める） ----
  float bw = clamp(R * 0.14, 0.34, 0.7);
  float b0 = 0.2 + bw * 0.2;
  float v = 1.0 - (e - b0) / bw;
  float U = (turn + uTime * uSpin * 0.15915494) * uRuneN;
  float dd = max(dot(q, q), 1e-4);
  vec2 dPx = dFdx(vP);
  vec2 dPy = dFdy(vP);
  float dUx = (q.y * dPx.x - q.x * dPx.y) / dd * 0.15915494 * uRuneN;
  float dUy = (q.y * dPy.x - q.x * dPy.y) / dd * 0.15915494 * uRuneN;
  float dVx = dFdx(v);
  float dVy = dFdy(v);
  float runes = 0.0;
  if (uRuneA > 0.0 && v > 0.0 && v < 1.0) {
    float col = mod(floor(U) + floor(uSeed * 8.0), ${RUNE_COLS}.0);
    vec2 tuv = vec2((col + fract(U)) / ${RUNE_COLS}.0, (${RUNE_ROWS - 1}.0 - uRuneRow + v) / ${RUNE_ROWS}.0);
    runes = textureGrad(uRunes, tuv, vec2(dUx / ${RUNE_COLS}.0, dVx / ${RUNE_ROWS}.0), vec2(dUy / ${RUNE_COLS}.0, dVy / ${RUNE_ROWS}.0)).r;
  }
  // 帯の内と外の細い線、さらに内側の点線
  float bands = (lineAt(e - b0 + 0.05, 0.012, aa) + lineAt(e - b0 - bw - 0.05, 0.012, aa)) * step(0.001, uRuneA);
  float dash = lineAt(e - b0 - bw - 0.32, 0.02, aa) * step(0.5, fract(U * 2.0 + 0.25)) * step(0.001, uRuneA) * step(1.6, R);

  // ---- 系統ごとの地面の模様 ----
  float pat = 0.0;
  float dk = 1.0;
  vec2 np = vP / 7.0 + uSeed * 3.1;
  if (uPat > 0.5 && uPat < 1.5) {
    // 波紋：外へ広がる細い輪
    float w = fract((d - uTime * uPP.y) / uPP.x);
    pat = pow(max(1.0 - abs(w - 0.5) * 2.0, 0.0), 9.0) * smoothstep(0.0, R * 0.35, d) * (1.0 - smoothstep(R - 0.6, R, d));
    if (hi > 0.5) pat *= 0.6 + 0.8 * texture2D(uNoise, np * 0.8 + vec2(uTime * 0.02, 0.0)).r;
  } else if (uPat < 2.5) {
    // 光の筋（後光）：中心から回る筋と中心の光
    float k = floor(uPP.x);
    float s = sin(ang * k + uTime * uPP.y);
    float n = hi > 0.5 ? texture2D(uNoise, vec2(turn * 2.0 + uTime * 0.01, d * 0.07 - uTime * 0.06)).r : 0.5;
    pat = pow(max(s, 0.0), 5.0) * (0.45 + 1.1 * n) * smoothstep(0.0, R * 0.25, d) * (1.0 - rr * 0.5);
    pat += exp(-d / max(R * 0.22, 0.1)) * 0.9;
  } else if (uPat < 3.5) {
    // 六角の網（守り）：線が光り、ところどころの升目がほのかに光る
    vec3 h = hexCell(vP / uPP.x + uPP.w * vec2(uTime * 0.02, 0.0));
    float hl = 1.0 - smoothstep(0.015, 0.05 + aa / uPP.x, h.x);
    float cellG = hi > 0.5 ? texture2D(uNoise, h.yz * 0.093 + vec2(uTime * 0.04, uTime * 0.025)).r : 0.5;
    float lit = smoothstep(0.55, 0.85, cellG);
    pat = hl * (0.35 + 1.2 * lit) * (0.35 + 0.65 * rr) + lit * 0.18 * h.x;
  } else if (uPat < 4.5) {
    // ひび：w=0 残り火（脈打つ）/ 1 稲妻（ぱっと入れ替わる）/ 2 霜（白い線ときらめき）/ 3 刃の傷（細く鋭い）
    float jump = uPP.w > 0.5 && uPP.w < 1.5 ? floor(uTime * 9.0) * 0.371 : 0.0;
    vec2 cq = vP / uPP.x * 0.25 + uSeed + jump;
    float ridge = texture2D(uNoise, cq).b;
    float sharp = uPP.w > 2.5 ? 40.0 : uPP.w > 0.5 && uPP.w < 1.5 ? 26.0 : 14.0;
    float lines = pow(max(ridge, 0.0), sharp);
    float pulse = 1.0;
    if (uPP.w < 0.5) pulse = 0.55 + 0.45 * sin(uTime * uPP.y + texture2D(uNoise, cq * 0.35).r * 6.283);
    else if (uPP.w < 1.5) {
      // 稲妻：線のところどころだけが光り、ぱっぱと入れ替わる
      lines *= smoothstep(0.42, 0.62, texture2D(uNoise, cq * 0.55 + vec2(jump * 1.7, 0.31)).r);
      pulse = (0.55 + step(0.3, texture2D(uNoise, vec2(floor(uTime * 9.0) * 0.137, uSeed)).g)) * 1.2;
    }
    else if (uPP.w < 2.5) {
      float tw = texture2D(uNoise, vP * 0.9 + vec2(floor(uTime * 3.0) * 0.21, 0.0)).g;
      pat += pow(max(tw - 0.72, 0.0) * 3.6, 3.0) * 1.2;
    }
    pat += lines * pulse * (0.35 + 0.65 * smoothstep(0.0, R * 0.5, d));
    if (uPP.w < 0.5) dk = 0.55 + 0.45 * texture2D(uNoise, np).g + lines * 0.3;
  } else if (uPat < 5.5) {
    // 泡（毒の沼）：セルのまわりにふくらむ輪
    vec2 bq = vP / uPP.x * 0.125 + uSeed;
    float cell = texture2D(uNoise, bq).a;
    float ph = texture2D(uNoise, bq * 0.25 + 0.5).r;
    float rad = 0.22 + 0.2 * fract(uTime * 0.35 * uPP.y * 0.4 + ph * 3.0);
    pat = (1.0 - smoothstep(0.0, 0.05, abs(cell - rad))) * (1.0 - fract(uTime * 0.35 * uPP.y * 0.4 + ph * 3.0));
    float murk = texture2D(uNoise, np * 0.7 + vec2(uTime * 0.015, -uTime * 0.01)).g;
    pat += smoothstep(0.55, 0.9, murk) * 0.35;
    dk = 0.6 + 0.6 * murk;
  } else if (uPat < 6.5) {
    // 渦（重力）：中心へ巻きこむ腕。中心ほど暗い
    float arms = floor(uPP.x);
    float sw = sin(ang * arms + log(d + 0.35) * uPP.w * 3.0 + uTime * uPP.y);
    pat = pow(max(sw, 0.0), 3.0) * smoothstep(0.0, R * 0.2, d) * (0.4 + 0.6 * (1.0 - rr));
    dk = 0.55 + 0.75 * (1.0 - smoothstep(0.0, R * 0.75, d)) + sw * 0.12;
  } else if (uPat < 7.5) {
    // まだら（木漏れ日・影）
    float n = texture2D(uNoise, np * 0.9 + vec2(uTime * uPP.y * 0.1, uTime * uPP.y * 0.07)).g;
    if (uPP.w > 0.5) {
      // 影：黒いしみと、ふちの薄い光
      dk = 0.35 + 1.1 * smoothstep(0.35, 0.7, n + (rr - 0.5) * 0.35);
      pat = (1.0 - smoothstep(0.0, 0.05, abs(n - 0.56))) * 0.8;
    } else {
      pat = smoothstep(0.52, 0.85, n) * (0.5 + 0.5 * rr);
      dk = 0.5 + 0.8 * (1.0 - n);
    }
  } else if (uPat < 8.5) {
    // 水の光（コースティクス）＋ゆっくりした波紋
    float n1 = texture2D(uNoise, np * 1.6 + vec2(uTime * uPP.y, uTime * uPP.y * 0.6)).r;
    float n2 = texture2D(uNoise, np * 1.9 - vec2(uTime * uPP.y * 0.7, -uTime * uPP.y)).r;
    pat = pow(max(1.0 - abs(n1 - n2) * 3.0, 0.0), 6.0) * 1.3;
    float w = fract((d - uTime * 0.45) / 2.4);
    pat += pow(max(1.0 - abs(w - 0.5) * 2.0, 0.0), 10.0) * 0.5 * smoothstep(0.0, R * 0.3, d);
  } else if (uPat < 9.5) {
    // 注意の斜線（罠）：縁の内側に黄と黒の帯
    float n = max(6.0, floor(6.2831853 * R / uPP.x));
    float sb = fract(turn * n + (e / uPP.x) + uTime * uPP.y);
    float band = smoothstep(0.03, 0.03 + aa * 2.0, e) * (1.0 - smoothstep(0.34, 0.34 + aa * 2.0, e));
    float st = smoothstep(0.45, 0.5, sb) * (1.0 - smoothstep(0.95, 1.0, sb));
    pat = st * band * 1.4;
    dk = (1.0 - st) * band * 3.0;
  } else if (uPat < 10.5) {
    // 五線譜：帯の中に5本の線
    float sv = fract(clamp(v, 0.0, 1.0) * 5.0);
    pat = (1.0 - smoothstep(0.06, 0.06 + aa / max(bw, 0.1) * 5.0, abs(sv - 0.5))) * step(0.0, v) * step(v, 1.0) * 0.6;
  } else if (uPat < 11.5) {
    // 魔法陣：内側の輪・六芒星・放射の線（帯と逆へゆっくり回る）
    float rot = -uTime * uPP.y;
    float ri = max(R - b0 - bw - 0.35, 0.3);
    float c1 = lineAt(d - ri, 0.022, aa) + lineAt(d - ri * 0.92, 0.012, aa);
    float star = 0.0;
    for (int k = 0; k < 2; k++) {
      float a2 = mod(ang + rot + float(k) * 1.0471976, 2.0943951) - 1.0471976;
      star += lineAt(d * cos(a2) - ri * 0.5, 0.02, aa);
    }
    star *= step(d, ri);
    float k6 = max(floor(uPP.x), 1.0);
    float sp = fract((ang + rot) * 0.15915494 * k6);
    float spd = min(sp, 1.0 - sp) * 6.2831853 / k6 * d;
    float spokes = lineAt(spd, 0.018, aa) * step(ri, d) * step(d, R - b0 - bw - 0.08);
    pat = c1 + star * 0.9 + spokes * 0.8 + exp(-d / max(ri * 0.25, 0.1)) * 0.5;
  }
  pat *= uPP.z * inside;
  if (hi < 0.5) pat *= 0.75;

  // ---- 合成 ----
  float boost = uBoost;
  vec3 hotC = mix(uColor, uHot, 0.3);
  vec3 add = uColor * (fill + edge) * boost
    + hotC * pat * boost
    + uHot * rim * uRim * flick * (1.0 + uFlash * 1.5)
    + uColor * (halo * 0.35 * uRim * flick + outer * 0.25 * uRim)
    + hotC * (runes * uRuneA * 1.25 + bands * 0.6 + dash * 0.5) * boost * (0.85 + 0.3 * flick);
  add += uHot * uFlash * inside * (0.15 + 0.6 * rr * rr);
  // 明るい地面でも光が沈まないよう、帯の下と縁の外側を少し暗くする（予兆と同じ考え方の縁取り）
  float bandM = smoothstep(-0.2, 0.1, v) * (1.0 - smoothstep(0.9, 1.2, v)) * step(0.001, uRuneA);
  float outl = lineAt(e + 0.06, 0.04, aa);
  float a = uDarkA * inside * clamp(dk, 0.0, 1.6) * smoothstep(0.0, 0.35, e) + uBack * (bandM * 0.8 + outl);
  gl_FragColor = areaOut(add * uAlpha, uDark, a * uAlpha);
}`;

const WALL_VERT = /* glsl */ `
uniform float uR;
uniform float uH;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
${FOG_VARY}
void main() {
  vec3 p = vec3(position.x * uR, position.y * uH, position.z * uR);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = cameraPosition - wp.xyz;
  vUv = uv;
  vec4 mv = viewMatrix * wp;
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const WALL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uHigh;
uniform float uAlpha;
uniform float uWallA;
uniform float uN;
uniform float uSpeed;
uniform float uFlick;
uniform float uSeed;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
${OUT_PARS}
void main() {
  float v = clamp(vUv.y, 0.0, 1.0);
  float vl = length(vV);
  vec3 V = vl > 1e-4 ? vV / vl : vec3(0.0, 1.0, 0.0);
  float f = 1.0 - abs(dot(vN, V));
  float graze = 0.4 + 0.9 * f * f;
  float base = pow(max(1.0 - v, 0.0), 1.7);
  float streak = 0.5;
  if (uHigh > 0.5) {
    streak = texture2D(uNoise, vec2(vUv.x * uN * 0.25 + uSeed, v * 0.32 - uTime * uSpeed)).r;
    streak = smoothstep(0.42, 0.85, streak);
  }
  float fl = 1.0;
  if (uFlick > 0.0 && uHigh > 0.5) fl = mix(1.0, 0.35 + 1.4 * texture2D(uNoise, vec2(vUv.x * uN * 0.25, uTime * 1.3)).g, uFlick);
  float foot = exp(-v * 22.0);
  float body = base * (0.45 + 1.0 * streak) * fl + foot * 0.9;
  vec3 col = mix(uColor, uHot, clamp(foot * 0.7 + streak * base * 0.35, 0.0, 1.0)) * body * graze * uWallA * uAlpha;
  gl_FragColor = areaOut(col, vec3(0.0), 0.0);
}`;

let geos = null;
function sharedGeos() {
  if (geos) return geos;
  geos = quietly(() => ({
    plane: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    wall: new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0),
  }));
  return geos;
}

const _c = new THREE.Color();
/** 系統の色（base）と技の色を混ぜる（線形の色にして返す） */
export function mixColor(out, base, color, tint) {
  out.set(base);
  _c.set(color);
  return out.lerp(_c, tint);
}

/**
 * 地面の板の材質。st：data/auras.js の ZONE_STYLE の1つ、color：技の色、r：半径
 * 戻り値の uniforms をあとから書きかえて動かす（uR・uAlpha・uBoost・uFlash）
 */
export function floorMaterial(st, color, r, seed = 0) {
  const main = mixColor(new THREE.Color(), st.base, color, st.tint);
  const hot = mixColor(new THREE.Color(), st.hot, color, st.tint * 0.35);
  const dark = new THREE.Color(main).multiplyScalar(0.06);
  const pat = PAT[st.pat] ?? 0;
  const u = withFog({
    uColor: { value: main },
    uHot: { value: hot },
    uDark: { value: dark },
    uR: { value: r },
    uExt: { value: r + 0.8 },
    uAlpha: { value: 1 },
    uBoost: { value: 1 },
    uFill: { value: st.fill },
    uEdge: { value: st.edge },
    uRim: { value: st.rim },
    uDarkA: { value: st.dark },
    uPat: { value: pat },
    uPP: { value: new THREE.Vector4(...st.pp) },
    uFlick: { value: st.flick },
    uRuneRow: { value: RUNE_ROW[st.rune] ?? 0 },
    uRuneN: { value: runeCount(r) },
    uRuneA: { value: st.runeA },
    uSpin: { value: st.spin },
    uSeed: { value: seed },
    uFlash: { value: 0 },
    uBack: { value: st.back ?? 0.2 },
    uRunes: { value: runeAtlas() },
    uNoise: { value: areaNoise() },
  });
  u.uTime = AREA_SHARED.uTime;
  u.uHigh = AREA_SHARED.uHigh;
  return quietly(() => new THREE.ShaderMaterial({
    uniforms: u, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, fog: true,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
}

/** 帯に並べる模様の数（模様の升目がほぼ正方形になるように。整数なので継ぎ目なし）。帯の幅と位置はシェーダと同じ式 */
export function runeCount(r) {
  const bw = Math.min(0.7, Math.max(0.34, r * 0.14));
  const rm = Math.max(0.4, r - (0.2 + bw * 0.2) - bw * 0.5);
  return Math.max(6, Math.round((Math.PI * 2 * rm) / (bw * 1.15)));
}

/** 縁の光の壁の材質 */
export function wallMaterial(st, color, seed = 0) {
  const main = mixColor(new THREE.Color(), st.base, color, st.tint);
  const hot = mixColor(new THREE.Color(), st.hot, color, st.tint * 0.35);
  const u = withFog({
    uColor: { value: main },
    uHot: { value: hot },
    uR: { value: 1 },
    uH: { value: st.wall },
    uAlpha: { value: 1 },
    uWallA: { value: st.wallA },
    uN: { value: 32 },
    uSpeed: { value: st.wallV },
    uFlick: { value: st.flick },
    uSeed: { value: seed },
    uNoise: { value: areaNoise() },
  });
  u.uTime = AREA_SHARED.uTime;
  u.uHigh = AREA_SHARED.uHigh;
  return quietly(() => new THREE.ShaderMaterial({
    uniforms: u, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, fog: true,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  }));
}

/** 板と壁のメッシュを作る（形は共有。材質はエリアごと） */
export function floorMeshes(st, color, r, seed) {
  const G = sharedGeos();
  const floor = quietly(() => new THREE.Mesh(G.plane, floorMaterial(st, color, r, seed)));
  floor.position.y = 0.035;
  floor.renderOrder = 2;
  floor.frustumCulled = false;
  let wall = null;
  if (st.wall > 0) {
    wall = quietly(() => new THREE.Mesh(G.wall, wallMaterial(st, color, seed)));
    wall.renderOrder = 2;
    wall.frustumCulled = false;
  }
  return { floor, wall };
}
