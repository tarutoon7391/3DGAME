// 置いて使う物の形（設置エリアのうち、輪ではなく「物」のもの）。jobs.js の前の形（ただの円柱・板・球）を隠して置きかえる
//   mine 地雷（砲術士）：軍用の地雷と、感知範囲の注意の斜線
//   turret タレット（機工士）：三脚の砲台。一番近い敵へ向き、撃つたびに反動と銃口の光
//   turret 人形（人形使い：puppet・bigpuppet）：糸で吊られた人形。撃つたびに腕が跳ねる
//   talisman 札（陰陽師）：光る紙の札
//   sticky 吸着爆弾：点滅する爆弾と導火線の火花
// jobs.js が前の形を動かし続ける（回る・浮く・ボスについていく）ので、その位置と向きを毎フレーム写す。z.removed で消える
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorMeshes } from './area_floor.js';
import { ZONE_STYLE } from '../data/auras.js';
import { skillParticles, KIND, GLOW_TILE } from './skill_particles.js';
import { fxStyle, scratchOpt } from './skill_style.js';
import { makeMine } from '../skillfx_c.js';
import { quietly } from './core_rng.js';
import { isHigh } from '../quality.js';

const o = scratchOpt();
const _v = new THREE.Vector3();

function colored(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
/** 2点を結ぶ円柱（脚・糸） */
function rod(r, a, b, hex) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return colored(g, hex);
}

let G = null;
function geos() {
  if (G) return G;
  G = quietly(() => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const metal = 0x455a64;
    const dark = 0x263238;
    // タレット：三脚と台（動かない）／頭（回る）
    const legs = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      return rod(0.035, V(0, 0.62, 0), V(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5), dark);
    });
    const tBase = mergeGeometries([...legs, colored(new THREE.CylinderGeometry(0.17, 0.21, 0.2, 8).translate(0, 0.62, 0), metal)], false);
    const tHead = mergeGeometries([
      colored(new THREE.BoxGeometry(0.4, 0.28, 0.48), 0x607d8b),
      colored(new THREE.BoxGeometry(0.06, 0.2, 0.3).translate(-0.23, 0, -0.02), dark),
      colored(new THREE.BoxGeometry(0.06, 0.2, 0.3).translate(0.23, 0, -0.02), dark),
      colored(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0.48), dark),
      colored(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0.76), 0x37474f),
    ], false);
    const tPlate = new THREE.BoxGeometry(0.42, 0.06, 0.5).translate(0, 0.17, -0.02);
    // 人形：ドレスの体・頭・腕（腕は別に動かす）・操り板
    const pBody = mergeGeometries([
      colored(new THREE.ConeGeometry(0.34, 0.75, 10).translate(0, 0.55, 0), 0xffffff),
      colored(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 8).translate(0, 1.05, 0), 0xffffff),
    ], false);
    const pHead = mergeGeometries([
      colored(new THREE.SphereGeometry(0.2, 12, 8).translate(0, 1.42, 0), 0xffe0c4),
      colored(new THREE.ConeGeometry(0.17, 0.3, 8).translate(0, 1.7, 0), 0x6a1b4d),
    ], false);
    const pArm = colored(new THREE.BoxGeometry(0.07, 0.42, 0.07).translate(0, -0.2, 0), 0xffe0c4);
    const pBar = mergeGeometries([
      colored(new THREE.BoxGeometry(0.7, 0.05, 0.05), 0x8d6e63),
      colored(new THREE.BoxGeometry(0.05, 0.05, 0.45), 0x8d6e63),
    ], false);
    // 札・爆弾
    const paper = new THREE.PlaneGeometry(0.5, 0.82);
    const bomb = mergeGeometries([
      colored(new THREE.SphereGeometry(0.3, 14, 10), 0xffffff),
      colored(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 14).translate(0, 0.02, 0), 0x212121),
      colored(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8).translate(0, 0.33, 0), 0x424242),
    ], false);
    return { tBase, tHead, tPlate, pBody, pHead, pArm, pBar, paper, bomb, light: new THREE.SphereGeometry(0.06, 8, 6) };
  });
  return G;
}

let lit = null;
function litMat() {
  if (!lit) lit = quietly(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45, flatShading: true }));
  return lit;
}

/** 札の模様（白い紙・赤い縁・墨の印）。1枚だけ作る */
let paperTex = null;
function talismanTexture() {
  if (paperTex) return paperTex;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 104;
  const c = cv.getContext('2d');
  c.fillStyle = '#fbf3de';
  c.fillRect(0, 0, 64, 104);
  c.strokeStyle = '#c62828';
  c.lineWidth = 4;
  c.strokeRect(5, 5, 54, 94);
  c.strokeStyle = '#1b1b1b';
  c.lineWidth = 5;
  c.lineCap = 'round';
  const strokes = [[[32, 16], [32, 40]], [[18, 26], [46, 26]], [[20, 46], [44, 46]], [[24, 56], [40, 70]], [[40, 56], [24, 70]], [[32, 74], [32, 92]], [[20, 84], [44, 84]]];
  for (const [a, b] of strokes) {
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
  }
  c.fillStyle = '#c62828';
  c.beginPath();
  c.arc(32, 60, 4, 0, Math.PI * 2);
  c.fill();
  paperTex = quietly(() => new THREE.CanvasTexture(cv));
  paperTex.colorSpace = THREE.SRGBColorSpace;
  return paperTex;
}

/** 一番近い敵（ボス・雑魚）の方向。いなければ null（毎フレーム呼ぶので、関数や配列を作らない） */
const NONE = [];
function nearestYaw(game, x, z, range) {
  let best = null;
  let bd = range * range;
  for (let pass = 0; pass < 2; pass++) {
    const list = (pass ? game.enemies?.list : game.bosses) || NONE;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.alive === false || e.active === false || !e.pos) continue;
      const d = (e.pos.x - x) ** 2 + (e.pos.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
  }
  return best ? Math.atan2(best.pos.x - x, best.pos.z - z) : null;
}
function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function createPlaced(game, root) {
  const list = new Set();
  const P = () => skillParticles(game.scene);

  function flashAt(x, y, z, color, size, sparks) {
    const pal = fxStyle(color).pal;
    const p = P();
    o.reset();
    o.tile = GLOW_TILE.star;
    o.alpha = 0.95;
    o.pull = 0.3;
    o.spin = 0;
    o.rot = Math.random() * 6.28;
    p.emit(KIND.GLOW, x, y, z, 0, 0, 0, 0.09, size, size * 1.4, pal, o);
    for (let i = 0; i < sparks; i++) {
      o.reset();
      o.stretch = 0.03;
      o.drag = 2;
      o.acc = -6;
      p.emit(KIND.SPARK, x, y, z, (Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 6, 0.15 + Math.random() * 0.15, 0.04, 0.03, pal, o);
    }
  }

  function add(z) {
    const g = quietly(() => new THREE.Group());
    const mats = [];
    const rec = { z, g, mats, t: 0, update: null, extra: [] };
    const mk = (fn) => {
      const m = quietly(fn);
      mats.push(m);
      return m;
    };
    if (z.kind === 'mine') {
      // 地雷（砲術士）：軍用の地雷＋感知範囲の注意の斜線
      const m = makeMine();
      m.g.scale.setScalar(1.15);
      g.add(m.g);
      const { floor } = floorMeshes(ZONE_STYLE.trap, 0xff6f00, z.trigger || 2, 0.3);
      const fu = floor.material.uniforms;
      mats.push(floor.material);
      g.add(floor);
      g.position.set(z.x, 0, z.z);
      g.rotation.y = Math.random() * Math.PI;
      rec.update = (dt) => {
        const on = Math.floor(rec.t * 4) % 2 === 0;
        m.lightMat.color.setHex(on ? 0xff1744 : 0x4a0000);
        m.halo.material.opacity = on ? 0.9 : 0;
        m.halo.scale.setScalar(0.55);
        const grow = Math.min(1, rec.t / 0.25);
        fu.uR.value = (z.trigger || 2) * (0.6 + 0.4 * grow);
        fu.uExt.value = fu.uR.value + 0.8;
        fu.uAlpha.value = 0.75 + 0.25 * Math.sin(rec.t * 5);
      };
      rec.extra.push(m.lightMat, m.halo.material);
    } else if (z.kind === 'turret' && (z.skill === 'puppet' || z.skill === 'bigpuppet')) {
      // 人形（人形使い）：糸で吊られた人形。撃つたびに腕が跳ねる
      const s = z.skill === 'bigpuppet' ? 1.45 : 1.05;
      const G2 = geos();
      const dress = mk(() => new THREE.MeshStandardMaterial({ color: z.color ?? 0xf06292, roughness: 0.7, vertexColors: true, flatShading: true }));
      const doll = new THREE.Group();
      doll.add(new THREE.Mesh(G2.pBody, dress), new THREE.Mesh(G2.pHead, litMat()));
      const arms = [-1, 1].map((sd) => {
        const a = new THREE.Mesh(G2.pArm, litMat());
        a.position.set(sd * 0.2, 1.18, 0);
        doll.add(a);
        return { a, sd };
      });
      const bar = new THREE.Mesh(G2.pBar, litMat());
      bar.position.y = 2.75;
      const strMat = mk(() => new THREE.LineBasicMaterial({ color: 0xfff3e0, transparent: true, opacity: 0.55 }));
      // 糸：操り板 → 両手・頭。形は作るときに1回だけ（人形といっしょに上下するので、毎フレーム頂点を書きかえない）
      const strGeo = new THREE.BufferGeometry();
      strGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.3, 2.6, 0, -0.22, 1.0, 0, 0.3, 2.6, 0, 0.22, 1.0, 0, 0, 2.6, 0.2, 0, 1.62, 0], 3));
      rec.extra.push(strGeo);
      const strings = new THREE.LineSegments(strGeo, strMat);
      strings.frustumCulled = false;
      doll.add(strings);
      g.add(doll, bar);
      g.scale.setScalar(s);
      g.position.set(z.x, 0, z.z);
      let lastCd = z.cd ?? 0;
      let kick = 0;
      let yaw = 0;
      rec.update = (dt) => {
        const t = rec.t;
        const ty = nearestYaw(game, z.x, z.z, z.range || 22);
        if (ty !== null) yaw += wrapAngle(ty - yaw) * Math.min(1, dt * 6);
        g.rotation.y = yaw;
        if ((z.cd ?? 0) > lastCd + 0.05) kick = 1;
        lastCd = z.cd ?? 0;
        kick = Math.max(0, kick - dt * 5);
        doll.position.y = 0.15 + Math.sin(t * 3) * 0.06;
        doll.rotation.z = Math.sin(t * 1.7) * 0.08;
        for (const { a, sd } of arms) a.rotation.x = -0.4 - kick * 1.6 + Math.sin(t * 2.5 + sd) * 0.15;
        bar.rotation.z = Math.sin(t * 1.7) * 0.12;
        const up = Math.min(1, t / 0.3);
        g.scale.setScalar(s * (0.6 + 0.4 * up));
      };
    } else if (z.kind === 'turret') {
      // タレット（機工士）：三脚の砲台。一番近い敵へ向き、撃つと反動と銃口の光
      const big = z.skill === 'bigturret' || !!z.explode;
      const G2 = geos();
      const plate = mk(() => new THREE.MeshStandardMaterial({ color: z.color ?? 0xffb74d, roughness: 0.45, metalness: 0.4, flatShading: true }));
      const eyeMat = mk(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5252).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const base = new THREE.Mesh(G2.tBase, litMat());
      const head = new THREE.Group();
      head.position.y = 0.86;
      const body = new THREE.Mesh(G2.tHead, litMat());
      const top = new THREE.Mesh(G2.tPlate, plate);
      const eye = new THREE.Mesh(G2.light, eyeMat);
      eye.position.set(0, 0.1, 0.25);
      head.add(body, top, eye);
      if (big) {
        const b2 = body.clone();
        b2.scale.set(0.6, 0.6, 1);
        b2.position.set(0, 0.22, -0.05);
        head.add(b2);
      }
      for (const m of [base, body, top]) m.castShadow = isHigh();
      g.add(base, head);
      g.scale.setScalar(big ? 1.35 : 1.05);
      g.position.set(z.x, 0, z.z);
      let lastCd = z.cd ?? 0;
      let kick = 0;
      let yaw = 0;
      rec.update = (dt) => {
        const t = rec.t;
        const ty = nearestYaw(game, z.x, z.z, z.range || 22);
        if (ty !== null) yaw += wrapAngle(ty - yaw) * Math.min(1, dt * 8);
        else yaw += dt * 0.6; // 敵がいなければゆっくり見回す
        head.rotation.y = yaw;
        if ((z.cd ?? 0) > lastCd + 0.05) {
          kick = 1;
          const sc = g.scale.x;
          _v.set(Math.sin(yaw) * 0.8 * sc, 0.88 * sc, Math.cos(yaw) * 0.8 * sc).add(g.position);
          flashAt(_v.x, _v.y, _v.z, 0xffcc80, big ? 0.9 : 0.6, isHigh() ? 4 : 2);
        }
        lastCd = z.cd ?? 0;
        kick = Math.max(0, kick - dt * 7);
        body.position.z = -kick * 0.12;
        head.rotation.x = -kick * 0.08;
        eyeMat.opacity = 0.7 + 0.3 * Math.sin(t * 6);
        const up = Math.min(1, t / 0.25);
        g.position.y = -0.4 * (1 - up);
      };
    } else if (z.kind === 'talisman') {
      // 札（陰陽師）：光る紙の札。前の板の動き（回る・浮く）をそのまま写す
      const G2 = geos();
      const pm = mk(() => new THREE.MeshBasicMaterial({ map: talismanTexture(), side: THREE.DoubleSide, transparent: true }));
      const gm = mk(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(z.color ?? 0xfff176).multiplyScalar(1.4), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      const paper = new THREE.Mesh(G2.paper, pm);
      const aura = new THREE.Mesh(G2.paper, gm);
      aura.scale.set(1.35, 1.2, 1);
      aura.position.z = -0.01;
      g.add(aura, paper);
      rec.update = () => {
        if (z.mesh) {
          g.position.copy(z.mesh.position);
          g.rotation.copy(z.mesh.rotation);
        }
        gm.opacity = 0.35 + 0.2 * Math.sin(rec.t * 5);
      };
    } else if (z.kind === 'sticky') {
      // 吸着爆弾：点滅する爆弾と導火線の火花
      const G2 = geos();
      const bm = mk(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(z.color ?? 0xff8a65).multiplyScalar(0.7), vertexColors: true, roughness: 0.4, metalness: 0.3 }));
      const lm = mk(() => new THREE.MeshBasicMaterial({ color: 0xff1744, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const bomb = new THREE.Mesh(G2.bomb, bm);
      const light = new THREE.Mesh(G2.light, lm);
      light.position.set(0, 0.1, 0.3);
      light.scale.setScalar(1.3);
      g.add(bomb, light);
      const pal = fxStyle(0xffb300).pal;
      let acc = 0;
      rec.update = (dt) => {
        if (z.mesh) g.position.copy(z.mesh.position);
        const fast = z.t < 0.8;
        const on = Math.floor(rec.t * (fast ? 14 : 5)) % 2 === 0;
        lm.color.setHex(on ? 0xff1744 : 0x330000);
        lm.color.multiplyScalar(on ? 2 : 1);
        acc += dt * (isHigh() ? 22 : 10);
        while (acc >= 1) {
          acc -= 1;
          o.reset();
          o.stretch = 0.02;
          o.flicker = 1;
          o.acc = -4;
          P().emit(KIND.SPARK, g.position.x, g.position.y + 0.42, g.position.z, (Math.random() - 0.5) * 1.5, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5, 0.25 + Math.random() * 0.2, 0.04, 0.03, pal, o);
        }
      };
    } else {
      return;
    }
    if (z.mesh) z.mesh.visible = false;
    g.traverse((m) => {
      m.frustumCulled = false;
    });
    root.add(g);
    list.add(rec);
  }

  return {
    add,
    update(dt) {
      for (const rec of list) {
        if (rec.z.removed) {
          root.remove(rec.g);
          for (const m of rec.mats) m.dispose();
          for (const m of rec.extra) m.dispose();
          list.delete(rec);
          continue;
        }
        rec.t += dt;
        rec.update(dt);
      }
    },
    clear() {
      for (const rec of list) {
        root.remove(rec.g);
        for (const m of rec.mats) m.dispose();
        for (const m of rec.extra) m.dispose();
      }
      list.clear();
    },
  };
}
