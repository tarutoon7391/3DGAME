// エリアの置き物：トーテムの柱（彫った木の柱・色を塗った翼・光る輪と目・浮かぶ宝玉）、つながる光（宝玉から縁と味方へ）、氷の結晶の輪
//   トーテム：木と石は1回、塗りは1回、光る所は1回、つながる光は1回の描画（全部で4回）。形はキャッシュして使い回す
//   つながる光：InstancedBufferGeometry（1本＝1インスタンス。両端は uniform の配列）。2点の間を少したるんだ曲線にして、カメラへ向けた帯で描く
//   氷の結晶：InstancedMesh（描画1回）。縁に沿って外へ傾けて並べ、出るときに伸び、消えるときに縮む
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isHigh } from '../quality.js';
import { FOG_VARY, OUT_PARS, PREMUL_BLEND, AREA_SHARED, withFog } from './area_glsl.js';
import { quietly } from './core_rng.js';
import { seeded } from '../util.js';

// ---------------- トーテムの形（1回だけ作る） ----------------
let totemGeos = null;
function paint(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
function plain(g) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  return g;
}
function buildTotemGeos() {
  const wood = 0x6b4a32;
  const dark = 0x45301f;
  const stone = 0x837a6e;
  const parts = [
    paint(new THREE.CylinderGeometry(0.44, 0.52, 0.24, 8).translate(0, 0.12, 0), stone),
    paint(new THREE.CylinderGeometry(0.3, 0.38, 0.12, 8).translate(0, 0.3, 0), stone),
    paint(new THREE.CylinderGeometry(0.16, 0.21, 2.0, 8).translate(0, 1.3, 0), wood),
    ...[0.72, 1.34, 1.92].map((y) => paint(new THREE.CylinderGeometry(0.235, 0.235, 0.11, 8).translate(0, y, 0), dark)),
    paint(new THREE.BoxGeometry(0.46, 0.44, 0.44).translate(0, 2.42, 0), 0x7a5236),
    paint(new THREE.BoxGeometry(0.5, 0.08, 0.48).translate(0, 2.68, 0), dark),
    paint(new THREE.ConeGeometry(0.08, 0.26, 4).rotateX(Math.PI / 2).translate(0, 2.36, 0.33), dark),
  ];
  const deco = [
    // 翼（左右）と頭の飾り：トーテムの色で塗る
    plain(new THREE.BoxGeometry(0.62, 0.1, 0.06).translate(0.31, 0, 0).rotateZ(0.5).translate(0.2, 2.42, 0)),
    plain(new THREE.BoxGeometry(0.62, 0.1, 0.06).translate(-0.31, 0, 0).rotateZ(-0.5).translate(-0.2, 2.42, 0)),
    plain(new THREE.BoxGeometry(0.44, 0.07, 0.05).translate(0.22, 0, 0).rotateZ(0.85).translate(0.16, 2.55, 0)),
    plain(new THREE.BoxGeometry(0.44, 0.07, 0.05).translate(-0.22, 0, 0).rotateZ(-0.85).translate(-0.16, 2.55, 0)),
    plain(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8).translate(0, 1.04, 0)),
    plain(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8).translate(0, 1.64, 0)),
  ];
  const glow = [
    // 光る輪（柱に巻いた模様）と目
    plain(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 16, 1, true).translate(0, 0.9, 0)),
    plain(new THREE.CylinderGeometry(0.195, 0.195, 0.05, 16, 1, true).translate(0, 1.5, 0)),
    plain(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 16, 1, true).translate(0, 2.08, 0)),
    plain(new THREE.BoxGeometry(0.1, 0.06, 0.03).translate(-0.11, 2.47, 0.225)),
    plain(new THREE.BoxGeometry(0.1, 0.06, 0.03).translate(0.11, 2.47, 0.225)),
  ];
  return {
    body: mergeGeometries(parts, false),
    deco: mergeGeometries(deco, false),
    glow: mergeGeometries(glow, false),
    orb: new THREE.OctahedronGeometry(0.17, 0),
  };
}
let woodMat = null;

/** トーテムを作る。color：トーテムの色。戻り値 { group, orbPos, update(dt, t, k), dispose } */
export function makeTotem(color) {
  if (!totemGeos) totemGeos = quietly(buildTotemGeos);
  if (!woodMat) woodMat = quietly(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, flatShading: true }));
  return quietly(() => {
    const c = new THREE.Color(color);
    const paintMat = new THREE.MeshStandardMaterial({ color: c, emissive: c.clone().multiplyScalar(0.35), roughness: 0.6, metalness: 0.1, flatShading: true });
    const glowMat = new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(1.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const orbMat = new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.55).multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const group = new THREE.Group();
    const body = new THREE.Mesh(totemGeos.body, woodMat);
    const deco = new THREE.Mesh(totemGeos.deco, paintMat);
    const glow = new THREE.Mesh(totemGeos.glow, glowMat);
    const orb = new THREE.Mesh(totemGeos.orb, orbMat);
    const hi = isHigh();
    body.castShadow = deco.castShadow = hi;
    glow.renderOrder = orb.renderOrder = 3;
    orb.position.y = 3.0;
    group.add(body, deco, glow, orb);
    const orbPos = new THREE.Vector3();
    return {
      group,
      orbPos,
      /** t：置いてからの秒、k：強さ 0..1（出てくる・消える） */
      update(dt, t, k) {
        // 地面からせり上がる（最初の 0.3 秒）
        const up = Math.min(1, t / 0.3);
        group.position.y = -2.9 * (1 - up) * (1 - up) - (1 - k) * 0.6;
        group.scale.setScalar(0.85 + 0.15 * Math.min(1, up * 1.4));
        orb.rotation.y += dt * 1.6;
        orb.rotation.x = Math.sin(t * 1.3) * 0.3;
        orb.position.y = 3.0 + Math.sin(t * 2.2) * 0.08;
        const pulse = 0.75 + 0.25 * Math.sin(t * 3.4);
        glowMat.opacity = pulse * k;
        orbMat.opacity = (0.85 + 0.15 * Math.sin(t * 6)) * k;
        orbPos.set(group.position.x, group.position.y + orb.position.y * group.scale.y, group.position.z);
      },
      dispose() {
        paintMat.dispose();
        glowMat.dispose();
        orbMat.dispose();
      },
    };
  });
}

// ---------------- つながる光 ----------------
// 線の両端と太さは uniform の配列に入れ、頂点シェーダが gl_InstanceID で引く（毎フレーム頂点のバッファを送り直さない。
// 小さなバッファでも毎フレーム書きかえると、D3D11 の環境では GPU を待って 1ms ほど止まることがあったため）
const LINK_SEG = 18;
const LINK_MAX = 8;
const LINK_VERT = /* glsl */ `
attribute float aT;
attribute float aSide;
uniform vec3 uA[${LINK_MAX}];
uniform vec3 uB[${LINK_MAX}];
uniform vec3 uW[${LINK_MAX}];
varying float vT;
varying float vS;
varying float vI;
${FOG_VARY}
void main() {
  int id = gl_InstanceID;
  vec3 A = uA[id];
  vec3 B = uB[id];
  vec3 W = uW[id];
  float t = aT;
  vec3 mid = (A + B) * 0.5 + vec3(0.0, W.y, 0.0);
  vec3 p = (1.0 - t) * (1.0 - t) * A + 2.0 * (1.0 - t) * t * mid + t * t * B;
  vec3 tg = 2.0 * (1.0 - t) * (mid - A) + 2.0 * t * (B - mid);
  vec3 sd = cross(tg, cameraPosition - p);
  float l = length(sd);
  sd = l > 1e-5 ? sd / l : vec3(1.0, 0.0, 0.0);
  p += sd * aSide * W.x;
  vT = t;
  vS = aSide;
  vI = W.z;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const LINK_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uAlpha;
varying float vT;
varying float vS;
varying float vI;
${OUT_PARS}
void main() {
  float across = clamp(1.0 - vS * vS, 0.0, 1.0);
  float flow = pow(max(sin((vT * 7.0 - uTime * 2.6) * 3.14159), 0.0), 8.0);
  float ends = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.9, 1.0, vT));
  vec3 col = uColor * (across * across * 0.7 + flow * across * 1.4) + uHot * pow(across, 10.0) * 0.9;
  gl_FragColor = areaOut(col * ends * uAlpha * vI, vec3(0.0), 0.0);
}`;
let linkBase = null;

/** つながる光を max 本（8本まで）出せる係。set(i, a, b, width, lift, intensity) で線を置き、count(n) で本数を決める */
export function makeLinks(max, color) {
  max = Math.min(max, LINK_MAX);
  if (!linkBase) {
    linkBase = quietly(() => {
      const t = [];
      const s = [];
      const idx = [];
      for (let i = 0; i <= LINK_SEG; i++) {
        t.push(i / LINK_SEG, i / LINK_SEG);
        s.push(-1, 1);
        if (i < LINK_SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      return { pos: new Float32Array((LINK_SEG + 1) * 6), t: new Float32Array(t), s: new Float32Array(s), idx };
    });
  }
  return quietly(() => {
    // 頂点の値（配列）は共有し、GPU のバッファはトーテムごと（作るときに1回送るだけ。捨てるときに一緒に捨てる）
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(linkBase.pos, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(linkBase.t, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(linkBase.s, 1));
    geo.setIndex(linkBase.idx);
    geo.instanceCount = 0;
    const vec = () => Array.from({ length: LINK_MAX }, () => new THREE.Vector3());
    const c = new THREE.Color(color);
    const u = withFog({
      uColor: { value: c.clone().multiplyScalar(1.2) },
      uHot: { value: c.clone().lerp(new THREE.Color(0xffffff), 0.7).multiplyScalar(1.6) },
      uAlpha: { value: 1 },
      uA: { value: vec() },
      uB: { value: vec() },
      uW: { value: vec() },
    });
    u.uTime = AREA_SHARED.uTime;
    const A = u.uA.value;
    const B = u.uB.value;
    const W = u.uW.value;
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: LINK_VERT, fragmentShader: LINK_FRAG, fog: true, ...PREMUL_BLEND, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return {
      mesh,
      mat,
      set(i, a, b, w = 0.06, lift = 0.5, inten = 1) {
        if (i >= max) return;
        A[i].copy(a);
        B[i].copy(b);
        W[i].set(w, lift, inten);
      },
      count(n) {
        geo.instanceCount = Math.min(n, max);
      },
      dispose() {
        geo.dispose();
        mat.dispose();
      },
    };
  });
}

// ---------------- 氷の結晶の輪 ----------------
let crystalGeo = null;
let crystalMat = null;
/** 縁に沿って並ぶ氷の結晶（InstancedMesh）。update(k) で伸び縮み（0..1） */
export function makeCrystals(r, seed = 1) {
  if (!crystalGeo) crystalGeo = quietly(() => new THREE.OctahedronGeometry(1, 0).scale(0.16, 0.62, 0.16).translate(0, 0.5, 0));
  if (!crystalMat) {
    crystalMat = quietly(() => new THREE.MeshStandardMaterial({
      color: 0xd6f2ff, emissive: 0x3d8fd6, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.05,
      transparent: true, opacity: 0.82, flatShading: true, depthWrite: true,
    }));
  }
  const n = Math.max(8, Math.min(isHigh() ? 30 : 14, Math.round((Math.PI * 2 * r) / (isHigh() ? 0.75 : 1.4))));
  const rnd = seeded(0x1ce + seed * 977);
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const big = rnd() < 0.3;
    list.push({ a, rr: r * (0.97 + (rnd() - 0.5) * 0.06), h: (big ? 0.9 : 0.45) + rnd() * 0.5, tilt: 0.25 + rnd() * 0.4, roll: (rnd() - 0.5) * 0.6, spin: rnd() * Math.PI, delay: rnd() * 0.18 });
    if (big && isHigh()) list.push({ a: a + 0.12, rr: r * 0.95, h: 0.35 + rnd() * 0.3, tilt: 0.7, roll: 0.4, spin: rnd() * Math.PI, delay: 0.1 + rnd() * 0.15 });
  }
  const im = quietly(() => new THREE.InstancedMesh(crystalGeo, crystalMat, list.length));
  im.frustumCulled = false;
  im.castShadow = false;
  im.renderOrder = 2;
  const tmp = new THREE.Object3D();
  let last = -1;
  return {
    mesh: im,
    /** t：置いてからの秒、k：強さ（消えるときに 1→0） */
    update(t, k) {
      const key = Math.round(Math.min(1, t / 0.45) * 60) * 100 + Math.round(k * 60);
      if (key === last) return; // 伸び終わって止まっている間は書きかえない
      last = key;
      list.forEach((o, i) => {
        const g = Math.min(1, Math.max(0, (t - o.delay) / 0.3));
        const s = (1 - (1 - g) * (1 - g)) * k;
        tmp.position.set(Math.sin(o.a) * o.rr, -0.05, Math.cos(o.a) * o.rr);
        tmp.rotation.set(0, o.a, 0);
        tmp.rotateX(o.tilt);
        tmp.rotateZ(o.roll);
        tmp.rotateY(o.spin);
        tmp.scale.set(Math.max(0.001, s), Math.max(0.001, s * o.h), Math.max(0.001, s));
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      im.dispose();
    },
  };
}
