// 空（W1 ライティング担当）：スカイドーム（グラデーション・太陽の光・雲・星）と、それを映した環境マップ
// ドームはカメラの向きだけで描く（位置に関係なく無限遠）。霧はかからない。
// ふつうの不透明な物（renderOrder 0）の後に、いちばん奥の深さで描く（深度テストあり）。物で隠れた画素は GPU が計算を飛ばすので、空が見える所の分しか重くならない。
// 約束：不透明で深度を書かない物（depthTest・depthWrite を切った物）は、renderOrder 2 以上にするか transparent にする（そうしないと空に上書きされる）
// トーンマッピングはかけない（画質 low の霧は表示の色のまま混ざるので、地平線の色を霧の色と合わせるため。high は描画先が線形なので元からかからない）
// 環境マップ（scene.environment）はエリアを読み込むたびに1回、ドームを PMREM に焼いて作る（画質 high だけ。lights.js が呼ぶ）
// 値はエリアごとに lighting/area_light.js（def.sky・def.dome）
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  // 回転だけ使う＝無限遠の空。深さはファー面のすぐ手前（何も描かれていない画素にだけ残る）
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uCloudCol;
uniform vec3 uCloudShade;
uniform float uGlow;
uniform float uDisk;
uniform float uCloud;
uniform float uCloudScale;
uniform float uCloudSpeed;
uniform float uStars;
uniform float uTime;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < OCT; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  // 地平線（＝霧の色）から天頂へのグラデーション。地平線の近くは霞んで地平線の色が残る
  vec3 col = mix(uHorizon, uTop, sqrt(up));
  col = mix(col, uHorizon, exp(-up * 14.0) * 0.65);
  // 太陽のまわりの光（大きなにじみ＋芯）。pow は重いので掛け算で
  float s = max(dot(d, uSunDir), 0.0);
  float s2 = s * s;
  float s5 = s2 * s2 * s;
  float s10 = s5 * s5;
  float s40 = s10 * s10 * s10 * s10;
  col += uSunCol * uGlow * (0.22 * s5 + 0.55 * s40);
  #if OCT > 0
  // 雲：上空の板に貼った模様（遠くほど細かく、地平線の近くは消す）
  if (uCloud > 0.001 && h > 0.0) {
    vec2 uv = d.xz / (h + 0.08) * uCloudScale + vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.35);
    float n = fbm(uv);
    float cov = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.28, n) * smoothstep(0.0, 0.16, h);
    #ifdef CLOUD_LIGHT
    // 太陽の側をもう一度読んで、厚いところを暗く（雲の立体感）
    float n2 = fbm(uv + uSunDir.xz * 0.45);
    float lit = clamp(0.6 + (n - n2) * 3.0, 0.0, 1.0);
    #else
    float lit = clamp(1.25 - n, 0.0, 1.0);
    #endif
    vec3 cc = mix(uCloudShade, uCloudCol, lit);
    cc += uSunCol * uGlow * 0.6 * (s5 * s) * (1.0 - cov * 0.6); // 太陽の近くの雲の縁が光る
    col = mix(col, cc, cov);
  }
  #endif
  // 太陽の円盤（明るいので光のにじみの元になる）
  col += uSunCol * uDisk * smoothstep(0.9993, 0.9997, s);
  // 星（向きの3D格子から点を選ぶので、極でもゆがまない）
  if (uStars > 0.0 && h > -0.02) {
    vec3 sp = d * 190.0;
    vec3 cell = floor(sp);
    float r = hash13(cell);
    float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r * 3.0) + r * 40.0);
    float star = step(0.986, r) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5)) * tw;
    col += vec3(0.85, 0.9, 1.0) * star * uStars * (0.4 + 3.0 * (r - 0.986) / 0.014) * smoothstep(-0.02, 0.12, h);
  }
  // 地平線より下は霧の色（地面の端が見えても空と同じ色に溶ける）
  col = mix(uBelow, col, smoothstep(-0.06, 0.0, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lin = (hex) => new THREE.Color(hex); // 0xRRGGBB（sRGB）→ 作業用の線形の色

/** 空の値の既定（def.dome で上書き） */
const DOME = { top: 0x5a8fd0, glow: 1, disk: 0, clouds: [0, 1, 0.01], cloud: 0xffffff, shade: 0x8a96a8, stars: 0 };

/**
 * スカイドームを作って scene に入れる（初期化で1回）
 * @param {THREE.Scene} scene
 * @param {THREE.WebGLRenderer} renderer
 */
export function createSky(scene, renderer) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uBelow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uCloudCol: { value: new THREE.Color() },
    uCloudShade: { value: new THREE.Color() },
    uGlow: { value: 1 },
    uDisk: { value: 0 },
    uCloud: { value: 0 },
    uCloudScale: { value: 1 },
    uCloudSpeed: { value: 0.01 },
    uStars: { value: 0 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    defines: { OCT: 5, CLOUD_LIGHT: '' },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  dome.frustumCulled = false;
  dome.renderOrder = 1; // ふつうの不透明な物（0）の後。HP バー（renderOrder 21・深度を書かない）などはこの後に描かれる
  dome.onBeforeRender = () => { uniforms.uTime.value = performance.now() / 1000; };
  scene.add(dome);

  const envScene = new THREE.Scene();
  let pmrem = null;
  let envRT = null;
  let high = null;
  const below = new THREE.Color();

  return {
    dome,
    /**
     * エリアの空にする（area を読み込むたび）
     * @param def エリア定義（def.sky・def.dome・def.sun）
     * @param {THREE.Vector3} sunDir 太陽の向き（正規化済み）
     */
    apply(def, sunDir) {
      const o = { ...DOME, ...(def.dome || {}) };
      uniforms.uTop.value.copy(lin(o.top));
      uniforms.uHorizon.value.copy(lin(def.sky));
      uniforms.uBelow.value.copy(lin(def.sky));
      // 空の光の向き：ふつうは太陽の向き。glowDir があればそちら（火山の地平線の光など、太陽とは別の所を光らせる）
      if (o.glowDir) uniforms.uSunDir.value.set(o.glowDir.x, o.glowDir.y, o.glowDir.z).normalize();
      else uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunCol.value.copy(lin(o.sunColor ?? def.sun.color));
      uniforms.uGlow.value = o.glow;
      uniforms.uDisk.value = o.disk;
      uniforms.uCloud.value = o.clouds[0];
      uniforms.uCloudScale.value = o.clouds[1];
      uniforms.uCloudSpeed.value = o.clouds[2];
      uniforms.uCloudCol.value.copy(lin(o.cloud));
      uniforms.uCloudShade.value.copy(lin(o.shade));
      uniforms.uStars.value = o.stars;
    },
    /** 画質（high は雲を描き、雲の立体感あり。low は雲なし＝グラデーションと太陽と星だけ） */
    setQuality(isHigh) {
      if (high === isHigh) return;
      high = isHigh;
      mat.defines = isHigh ? { OCT: 5, CLOUD_LIGHT: '' } : { OCT: 0 };
      mat.needsUpdate = true;
    },
    /**
     * 今の空を環境マップに焼いて scene.environment にする（画質 high のエリア読み込みで1回）
     * @param {THREE.Color} ground 地平線より下に置く色（地面からの照り返し。線形）
     */
    bakeEnv(ground) {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      const parent = dome.parent;
      const disk = uniforms.uDisk.value;
      below.copy(uniforms.uBelow.value);
      uniforms.uBelow.value.copy(ground);
      uniforms.uDisk.value = 0; // 太陽の円盤は映さない（細かい光の点が材質にちらつく）
      envScene.add(dome);
      const rt = pmrem.fromScene(envScene, 0, 0.1, 10);
      parent?.add(dome);
      uniforms.uBelow.value.copy(below);
      uniforms.uDisk.value = disk;
      if (envRT) envRT.dispose();
      envRT = rt;
      scene.environment = rt.texture;
    },
    /** 環境マップを外す（画質 low） */
    clearEnv() {
      scene.environment = null;
      if (envRT) envRT.dispose();
      envRT = null;
      pmrem?.dispose(); // 作業用の描画先も返す（high に戻ったら作り直す）
      pmrem = null;
    },
  };
}
