// エリアの空気の演出のシェーダ（W4。effects/ambient.js から使う）
// 粒の動きは全部シェーダで計算する（CPU は毎フレーム uTime を進めるだけ）。カメラの位置と向きは three の組み込みの
// cameraPosition・viewMatrix から読むので、タイトル画面（update が呼ばれない）でもカメラのまわりに正しく出る。
// 霧：USE_FOG（線形 Fog）と FOG_EXP2（FogExp2）の両方に対応。加算は黒へ、通常は霧の色へ消える。

/** 頂点・断片で共通（霧の係数・ハッシュ） */
const COMMON = /* glsl */ `
uniform float uTime;
vec2 ambHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
`;

/** 頂点の共通：点の大きさ（m → 画素）と、カメラのまわりの「巻き戻し」箱の中心 */
const VERT_HEAD = /* glsl */ `
${COMMON}
uniform float uViewH;
uniform float uMaxPx;
#include <fog_pars_vertex>
float ambPx(float size, float viewZ) { return size * projectionMatrix[1][1] * 0.5 * uViewH / max(viewZ, 0.05); }
vec3 ambFwd() { return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
// 箱の中心：視線が高さ refY と交わる所（ahead.x〜ahead.y m 先に制限）。見下ろしでも水平でも見える所に粒が集まる
vec2 ambCenter(vec2 ahead, float refY) {
  vec3 f = ambFwd();
  float t = clamp((cameraPosition.y - refY) / max(-f.y, 0.02), ahead.x, ahead.y);
  return cameraPosition.xz + f.xz * t;
}
`;

/** 断片の共通：霧の係数（0＝霧なし〜1＝霧に埋まる） */
const FRAG_HEAD = /* glsl */ `
${COMMON}
#include <fog_pars_fragment>
float ambFog() {
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      return 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      return smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #else
    return 0.0;
  #endif
}
`;

/**
 * 出力：加算は霧で黒へ（明るさを足さない）、通常は霧の色へ混ぜる。
 * three の材質と同じく、霧は色空間の変換の後にかける（fogColor は画面へ描くときは出力の色空間で渡ってくる）
 */
const FRAG_OUT = /* glsl */ `
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float fogK = ambFog();
  #ifdef AMB_ADD
    gl_FragColor.rgb *= 1.0 - fogK;
  #else
    #ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogK);
    #endif
  #endif
`;

// 漂う粒（カメラのまわりの箱の中で巻き戻す）。position＝箱の中の位置（0〜1）
// 箱の大きさは粒ごと（近くに密な細かい粒・遠くまで広がる大きめの粒を1回の描画で混ぜられる）
export const FIELD_VERT = /* glsl */ `
${VERT_HEAD}
uniform vec2 uAhead;
uniform float uRefY;
uniform float uNear;
uniform float uPatch;
attribute vec4 aMove; // 流れの速さ xyz（m/s）・揺れ幅（m）
attribute vec4 aLook; // 大きさ（m）・位相（0〜1）・またたき・形
attribute vec4 aCol;  // 色・不透明度
attribute vec4 aYR;   // 高さの下限・幅・箱の幅（m）・光の筋の中で明るくなる度合い
#ifdef AMB_BEAMS
// 光の筋（大きな板の層と同じ並び）。筋の中の塵だけ明るくきらめかせる
uniform vec4 uBeams[24]; // 箱の中の位置 x・z（0〜1）・半径・中心の高さ
uniform int uBeamN;
uniform float uBeamBox;
uniform vec2 uBeamAhead;
uniform vec3 uLight;
uniform vec2 uBeamGain; // 筋の外・中の明るさ
float ambBeamLit(vec3 p) {
  vec2 C = ambCenter(uBeamAhead, 1.0);
  float lit = 0.0;
  for (int i = 0; i < 24; i++) {
    if (i >= uBeamN) break;
    vec4 b = uBeams[i];
    vec2 rel = mod(b.xy * uBeamBox - C + 0.5 * uBeamBox, vec2(uBeamBox)) - 0.5 * uBeamBox;
    float d = length(cross(p - vec3(C.x + rel.x, b.w, C.y + rel.y), uLight));
    lit = max(lit, exp(-d * d / (b.z * b.z) * 2.5));
  }
  return lit;
}
#endif
varying vec4 vCol;
varying vec4 vShape;  // 形・回転・見かけの幅（舞う葉）・ぼけ
void main() {
  float t = uTime;
  float ph = aLook.y * 6.2831853;
  float box = aYR.z;
  // 箱の中心はカメラが箱の中に入る範囲まで（小さい箱は近くに）
  vec2 C = ambCenter(vec2(uAhead.x, max(uAhead.x, min(uAhead.y, box * 0.3))), uRefY);
  float sw = aMove.w;
  vec2 sway = vec2(sin(t * (0.31 + aLook.y * 0.37) + ph), cos(t * (0.27 + aLook.y * 0.41) + ph * 1.7)) * sw;
  vec2 rel = mod(position.xz * box + aMove.xz * t + sway - C + 0.5 * box, vec2(box)) - 0.5 * box;
  float y01 = fract(position.y + (aMove.y * t + sin(t * 0.43 + ph * 1.3) * sw * 0.5) / aYR.y);
  vec3 wp = vec3(C.x + rel.x, aYR.x + y01 * aYR.y, C.y + rel.y);
  // 箱の端・上下の端・カメラの目の前では消す（巻き戻しの瞬間を見せない）
  vec2 e = abs(rel) / (0.5 * box);
  float fade = 1.0 - smoothstep(0.7, 1.0, max(e.x, e.y));
  fade *= smoothstep(0.0, 0.08, y01) * (1.0 - smoothstep(0.86, 1.0, y01));
  float dist = distance(wp, cameraPosition);
  fade *= smoothstep(uNear, uNear + 1.0, dist);
  // 濃いところと薄いところ（一様に散らばると星空のように見えるので、ゆっくり動くむらを付ける）
  float pv = sin(wp.x * 0.31 + t * 0.07) * sin(wp.z * 0.27 - t * 0.05) + 0.5 * sin((wp.x + wp.z) * 0.13 + wp.y * 0.5);
  fade *= mix(1.0, smoothstep(-0.7, 0.9, pv), uPatch);
  #ifdef AMB_BEAMS
    fade *= mix(1.0, mix(uBeamGain.x, uBeamGain.y, ambBeamLit(wp)), aYR.w);
  #endif
  float tw = 0.5 + 0.5 * sin(t * (1.1 + aLook.y * 2.3) + ph * 5.0);
  fade *= 1.0 - aLook.z * (1.0 - (aLook.w > 5.5 && aLook.w < 6.5 ? pow(max(tw, 0.0), 7.0) : tw * tw)); // きらめきは短く光る（pow の底が誤差で負になると NaN なので 0 以上に）
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // 近い粒は少し大きく柔らかく（ぼけ）、遠い粒は小さく（1.6px より小さくしないで薄くする）
  float blur = 1.0 - smoothstep(uNear + 0.6, uNear + 4.5, dist);
  float px = ambPx(aLook.x, -mvPosition.z) * (1.0 + blur * 0.7);
  fade *= 1.0 - blur * 0.4;
  if (px < 1.6) { fade *= px / 1.6; px = 1.6; }
  gl_PointSize = min(px, uMaxPx);
  vCol = vec4(aCol.rgb, aCol.a * fade);
  float ang = ph + t * (0.6 + aLook.y * 1.4) * (aLook.y > 0.5 ? 1.0 : -1.0);
  float asp = abs(sin(t * (0.9 + aLook.y * 1.7) + ph * 2.0));
  if (aLook.w > 2.5 && aLook.w < 3.5) {
    // 筋：動く向き（画面上）に伸ばす
    vec4 c2 = projectionMatrix * viewMatrix * vec4(wp + aMove.xyz * 0.1, 1.0);
    vec2 d = c2.xy / c2.w - gl_Position.xy / gl_Position.w;
    ang = atan(-d.y, d.x * projectionMatrix[1][1] / projectionMatrix[0][0]);
  }
  vShape = vec4(aLook.w, ang, asp, blur);
  #include <fog_vertex>
}
`;

// 出どころ（松明・魔法陣・溶岩の川など）から昇って消える粒。position＝出どころ
export const EMIT_VERT = /* glsl */ `
${VERT_HEAD}
uniform vec3 uWind;
uniform float uMaxDist;
attribute vec4 aMove; // 上昇の速さ・乱れの広がり・寿命（秒）・風の効き
attribute vec4 aLook; // 大きさ・位相・ちらつき・形
attribute vec4 aCol;  // 色（冷めた後）・不透明度
attribute vec3 aHot;  // 生まれたときの色
attribute vec4 aExt;  // 出どころのばらつき（x・z の半幅）・飛び散る速さ・重力
attribute float aShow; // その回に出る確率（ときどき散る火花用）
varying vec4 vCol;
varying vec4 vShape;
void main() {
  float life = aMove.z;
  float k = uTime / life + aLook.y;
  float cyc = floor(k);
  float a01 = k - cyc;
  float age = a01 * life;
  vec2 h = ambHash(vec2(cyc * 1.37 + aLook.y * 17.0, aLook.y * 113.0 + 0.5));
  vec2 h2 = ambHash(h * 91.7 + cyc);
  float ph = (aLook.y + h.x) * 6.2831853;
  vec3 dir = vec3(h2.x - 0.5, h2.y * 0.6 + 0.2, h.y - 0.5);
  vec3 p = position;
  p.xz += (h - 0.5) * 2.0 * aExt.xy;
  p.y += aMove.x * age * (1.0 - 0.3 * a01) - 0.5 * aExt.w * age * age;
  p += dir * aExt.z * age;
  float tb = aMove.y * age;
  p.x += sin(age * 2.3 + ph) * tb;
  p.z += cos(age * 1.9 + ph * 1.3) * tb;
  p += uWind * age * aMove.w;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float dist = length(mvPosition.xyz);
  float alpha = smoothstep(0.0, 0.07, a01) * (1.0 - smoothstep(0.45, 1.0, a01));
  float fl = 0.5 + 0.5 * sin(uTime * (9.0 + h.y * 11.0) + ph * 3.0);
  alpha *= 1.0 - aLook.z * (1.0 - fl * fl);
  alpha *= smoothstep(0.6, 1.6, dist) * (1.0 - smoothstep(uMaxDist * 0.75, uMaxDist, dist));
  alpha *= step(h2.x * 0.999, aShow);
  float px = ambPx(aLook.x * mix(1.0, 0.45, a01), -mvPosition.z);
  if (px < 1.6) { alpha *= px / 1.6; px = 1.6; }
  gl_PointSize = (dist > uMaxDist || alpha < 0.002) ? 0.0 : min(px, uMaxPx);
  vCol = vec4(mix(aHot, aCol.rgb, smoothstep(0.0, 0.5, a01)), aCol.a * alpha);
  float ang = ph + age * 3.0;
  if (aLook.w > 2.5 && aLook.w < 3.5) {
    vec3 vel = vec3(0.0, aMove.x - aExt.w * age, 0.0) + dir * aExt.z + uWind * aMove.w;
    vec4 c2 = projectionMatrix * viewMatrix * vec4(p + vel * 0.05, 1.0);
    vec2 d = c2.xy / c2.w - gl_Position.xy / gl_Position.w;
    ang = atan(-d.y, d.x * projectionMatrix[1][1] / projectionMatrix[0][0]);
  }
  vShape = vec4(aLook.w, ang, abs(sin(age * 2.0 + ph)), 0.0);
  #include <fog_vertex>
}
`;

// 粒の形（漂う粒・出どころの粒で共通）。0 光の粒 / 1 柔らかい円 / 2 舞う薄片 / 3 筋 / 4 綿毛 / 5 泡 / 6 きらめき / 7 火の粉
export const POINT_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec4 vCol;
varying vec4 vShape;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;
  float s = vShape.x;
  vec3 col = vCol.rgb;
  float a;
  if (s < 0.5) {
    // 光の粒：平らな芯＋柔らかい光のにじみ（近い粒は芯がぼける）
    float r = sqrt(r2);
    float core = 1.0 - smoothstep(0.08, 0.4 + vShape.w * 0.35, r);
    a = core * 0.8 + exp(-r2 * 4.5) * 0.4 * (1.0 - r2);
    col += core * 0.1;
  } else if (s < 1.5) {
    a = 1.0 - smoothstep(0.3 - vShape.w * 0.25, 1.0, sqrt(r2));
  } else if (s < 2.5) {
    // 舞う薄片（葉・灰・草）：先のとがった形が回りながら、裏返るたびに細くなる
    float c = cos(vShape.y), sn = sin(vShape.y);
    vec2 q = vec2(c * uv.x - sn * uv.y, sn * uv.x + c * uv.y);
    float lens = (1.0 - q.x * q.x) * max(vShape.z, 0.12) * 0.55;
    a = (1.0 - smoothstep(lens * 0.6, lens + 0.02, abs(q.y))) * (1.0 - smoothstep(0.88, 1.0, abs(q.x)));
    col *= 0.7 + 0.3 * vShape.z;
  } else if (s < 3.5) {
    float c = cos(vShape.y), sn = sin(vShape.y);
    vec2 q = vec2(c * uv.x + sn * uv.y, -sn * uv.x + c * uv.y);
    a = exp(-q.y * q.y * 60.0) * (1.0 - smoothstep(0.2, 1.0, abs(q.x)));
    col += a * 0.15;
  } else if (s < 4.5) {
    float r = sqrt(r2);
    float fil = pow(abs(cos(atan(uv.y, uv.x) * 4.0 + vShape.y)), 8.0);
    a = exp(-r2 * 30.0) + (0.45 * fil + 0.25) * (1.0 - smoothstep(0.15, 1.0, r));
  } else if (s < 5.5) {
    float r = sqrt(r2);
    a = smoothstep(0.5, 0.78, r) * (1.0 - smoothstep(0.8, 1.0, r)) * 0.8 + 0.12;
    a += exp(-dot(uv - vec2(-0.3, -0.32), uv - vec2(-0.3, -0.32)) * 30.0) * 0.8;
  } else if (s < 6.5) {
    float star = max(exp(-abs(uv.x) * 16.0 - uv.y * uv.y * 2.5), exp(-abs(uv.y) * 16.0 - uv.x * uv.x * 2.5));
    a = exp(-r2 * 22.0) + star * 0.7;
    col += exp(-r2 * 22.0) * 0.3;
  } else {
    // 火の粉：熱い小さな芯と広い光のにじみ（ブルームが無くても光って見える）
    float r = sqrt(r2);
    float core = 1.0 - smoothstep(0.04, 0.2 + vShape.w * 0.3, r);
    a = core + exp(-r2 * 5.5) * 0.5 * (1.0 - r2);
    col += core * 0.45;
  }
  a *= vCol.a;
  if (a < 0.003) discard;
  ${FRAG_OUT}
}
`;

// 大きな板（光の筋・床の霧・煙・熱のゆらめき）。InstancedBufferGeometry の板（-0.5〜0.5）
// iPos.w：0＝カメラを向く煙の板 / 1＝光の向きに伸びる光の筋
// iMove.w：0＝カメラのまわりの箱で巻き戻す（iPos.xz は箱の中の 0〜1、iPos.y は高さ）/ >0＝出どころから昇って消える寿命（秒）
export const QUAD_VERT = /* glsl */ `
${VERT_HEAD}
uniform vec2 uBox;
uniform vec2 uAhead;
uniform float uRefY;
uniform vec3 uLight;
attribute vec4 iPos;
attribute vec4 iMove;
attribute vec4 iLook; // 幅・高さ・位相・不透明度
attribute vec4 iCol;  // 色・出どころのばらつき（半幅）
varying vec2 vUv;
varying vec4 vInfo; // 不透明度・形・高さ・位相
varying vec3 vColor;
void main() {
  float ph = iLook.z;
  float w = iLook.x;
  float hh = iLook.y;
  float alpha = iLook.w;
  vec3 center;
  if (iMove.w > 0.0) {
    float k = uTime / iMove.w + ph;
    float cyc = floor(k);
    float a01 = k - cyc;
    vec2 h = ambHash(vec2(cyc * 1.37 + ph * 17.0, ph * 113.0 + 0.5));
    center = iPos.xyz + vec3((h.x - 0.5) * 2.0 * iCol.w, 0.0, (h.y - 0.5) * 2.0 * iCol.w) + iMove.xyz * a01 * iMove.w;
    alpha *= smoothstep(0.0, 0.3, a01) * (1.0 - smoothstep(0.5, 1.0, a01));
    float g = mix(0.6, 1.35, a01);
    w *= g;
    hh *= g;
  } else {
    vec2 C = ambCenter(uAhead, uRefY);
    vec2 rel = mod(iPos.xz * uBox + iMove.xz * uTime - C + 0.5 * uBox, uBox) - 0.5 * uBox;
    center = vec3(C.x + rel.x, iPos.y + sin(uTime * 0.13 + ph * 6.28) * 0.12, C.y + rel.y);
    vec2 e = abs(rel) / (0.5 * uBox);
    alpha *= 1.0 - smoothstep(0.6, 1.0, max(e.x, e.y));
    alpha *= 0.75 + 0.25 * sin(uTime * (0.17 + ph * 0.2) + ph * 6.28);
  }
  vec3 toCam = cameraPosition - center;
  float dc = length(toCam);
  toCam /= max(dc, 0.001);
  vec3 wp;
  if (iPos.w < 0.5) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float an = ph * 6.2831853 + uTime * 0.05 * (ph - 0.5);
    float c = cos(an), s = sin(an);
    vec2 q = vec2(c * position.x * w - s * position.y * hh, s * position.x * w + c * position.y * hh);
    wp = center + right * q.x + up * q.y;
    alpha *= smoothstep(0.3, 0.9, dc / max(w, hh)); // カメラが煙の中に入ったら消す
  } else {
    vec3 side = cross(uLight, toCam);
    float sl = length(side);
    side = sl > 0.001 ? side / sl : vec3(1.0, 0.0, 0.0);
    wp = center + uLight * position.y * hh + side * position.x * w;
    alpha *= 1.0 - smoothstep(0.82, 0.97, abs(dot(uLight, toCam))); // 筋を真正面から見るときは消す
    alpha *= smoothstep(w * 0.6, w * 2.2, length(cross(cameraPosition - center, uLight))); // 筋の中にカメラ
  }
  vUv = uv;
  vInfo = vec4(alpha, iPos.w, wp.y, ph);
  vColor = iCol.rgb;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const QUAD_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform sampler2D uTex;
uniform float uFloorFade;
varying vec2 vUv;
varying vec4 vInfo;
varying vec3 vColor;
void main() {
  float a;
  vec3 col = vColor;
  if (vInfo.y < 0.5) {
    a = texture2D(uTex, vUv).r;
  } else {
    // 光の筋：上の端だけぼかし、下は床まで届かせる（床との境目は uFloorFade で消す）
    float x = vUv.x * 2.0 - 1.0;
    float across = exp(-x * x * 3.5) * (1.0 - x * x);
    float along = smoothstep(0.0, 0.45, vUv.y);
    float dust = 0.72 + 0.28 * sin(vUv.y * 13.0 + vInfo.w * 40.0 + uTime * 0.35) * sin(vUv.y * 5.0 - vInfo.w * 17.0 + x * 1.5);
    a = across * along * dust;
  }
  a *= vInfo.x * smoothstep(0.0, uFloorFade, vInfo.z);
  if (a < 0.002) discard;
  ${FRAG_OUT}
}
`;
