// 広がる輪（衝撃波・着地の衝撃）の見た目：地面の輪＋立ち上がる波頭（筒）＋飾り（炎の舌・火花・形のある飾り）＋火の粉
// 輪の形と模様はシェーダーが半径・幅の uniforms から作る（毎フレームの頂点の書き換えなし）
// 地面の輪と波頭の組は使い回す（作っては捨てない）。画質 low は地面の輪と波頭だけ（draw 2）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { WAVE_LOOK, NOVA } from '../data/enemyfx.js';
import { ringMaterial, tubeMaterial, ringGeo, tubeGeo, setColors } from './wave_glsl.js';
import { flameMaterial, sparkMaterial, flameGeo, sparkGeo, FLAME_MAX, SPARK_MAX } from './wave_sprites.js';
import { ringDecor } from './wave_decor.js';

const POOL_MAX = 10;

/** root：置き場の Group、embers：火の粉（boss_embers.js） */
export function createWaveFx(root, embers) {
  const free = [];
  let count = 0;

  function build() {
    const g = new THREE.Group();
    const ringM = ringMaterial();
    const ring = new THREE.Mesh(ringGeo(), ringM);
    ring.position.y = 0.05;
    ring.renderOrder = 2;
    ring.frustumCulled = false;
    const tubeM = tubeMaterial();
    const tube = new THREE.Mesh(tubeGeo(), tubeM);
    tube.renderOrder = 3;
    tube.frustumCulled = false;
    g.add(ring, tube);
    return { g, ringM, tubeM, flame: null, spark: null };
  }
  /** 板の飾り（炎の舌・火花）を必要になったときに足す */
  function sprite(e, kind) {
    if (!e[kind]) {
      const m = kind === 'flame' ? flameMaterial() : sparkMaterial();
      const mesh = new THREE.Mesh(kind === 'flame' ? flameGeo() : sparkGeo(), m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      e.g.add(mesh);
      e[kind] = { mesh, m };
    }
    e[kind].mesh.visible = true;
    return e[kind];
  }

  /**
   * 輪を1つ作る。opts：{ impact（着地の衝撃なら最終の半径）, width }
   * 戻り値：set(r, w, alpha) で形、tick(dt) で時間、release() で片付け（使い回しへ戻す）
   */
  function make(x, z, color, T, opts = {}) {
    const L = WAVE_LOOK[T.look] || WAVE_LOOK.shock;
    const e = free.pop() || build();
    count++;
    e.g.position.set(x, 0, z);
    e.g.visible = true;
    root.add(e.g);
    const high = isHigh();
    const ru = e.ringM.uniforms;
    const tu = e.tubeM.uniforms;
    setColors(ru, color, L.hot, L.hotK, L.deep);
    setColors(tu, color, L.hot, L.hotK, L.deep);
    ru.uStyle.value.fromArray(L.ground);
    ru.uGain.value.fromArray(L.gain);
    const final = opts.impact || 0;
    ru.uAfter.value = final ? Math.min(L.after, 0.35 + final * 0.45) : L.after;
    ru.uLead.value = final ? Math.min(0.6, 0.2 + final * 0.1) : 0.6;
    const flame = L.wall === 'flame';
    // 波頭：炎は根元が明るく舌が上へ、光は縦の筋が上へ流れて消える
    const wallH = L.wallH * (T.crest || 1) * (final ? Math.min(1, 0.45 + final * 0.14) : 1) * (high || !flame ? 1 : 1.3);
    tu.uLook.value.set(flame ? 1 : 0, flame ? 1.25 : 0.9, flame ? 0.8 : 0.9, 1.0);
    tu.uShape.value.set(flame ? 0.3 : 0.6, 2.2, flame ? 0.16 : 0, 0);
    tu.uSmoke.value = flame ? 0.6 : 0;
    tu.uTile.value = flame ? 2.4 : 1.8;
    // 飾り：high は板（炎・火花）、なければ形のある飾り（low でも軽いので出す）
    let fl = null;
    let sp = null;
    let mesh = null;
    if (e.flame) e.flame.mesh.visible = false;
    if (e.spark) e.spark.mesh.visible = false;
    if (high && L.sprite === 'flame') {
      fl = sprite(e, 'flame');
      const fu = fl.m.uniforms;
      setColors(fu, color, L.hot, L.hotK, L.deep);
      fu.uCount.value = final ? Math.max(10, Math.min(FLAME_MAX, Math.round((Math.PI * 2 * final * 1.15) / 0.75))) : NOVA.flames;
      fu.uSize.value = final ? Math.min(NOVA.flameSize, 0.5 + final * 0.3) : NOVA.flameSize;
      fu.uPhase.value = Math.random() * 6.28;
    } else if (high && L.sprite === 'spark') {
      sp = sprite(e, 'spark');
      const su = sp.m.uniforms;
      setColors(su, color, L.hot, L.hotK, L.deep);
      const R = final || 6;
      su.uCount.value = Math.max(10, Math.min(SPARK_MAX, Math.round(R * 5)));
      su.uSpd.value = final ? final * 2.6 : 4;
      su.uUp.value = final ? 3 + final * 0.6 : 3;
      su.uLife.value = final ? 0.5 : 0.4;
      su.uR0.value = final ? final * 0.3 : 0;
      su.uLen.value = 0.08;
      su.uWid.value = 0.045 + R * 0.005;
      su.uRide.value = final ? 0 : 1;
    } else if (!L.sprite) {
      const n = final ? Math.max(10, Math.min(NOVA.decorCount, Math.round((Math.PI * 2 * final * 1.15) / 0.9))) : NOVA.decorCount;
      mesh = ringDecor(T.decor, color, n, Math.random);
      e.g.add(mesh.mesh);
    }
    const ember = high && L.embers > 0 ? L.embers : 0;
    let age = 0;
    let curR = 0.5;
    let lastR = 0.5;
    let spd = 0;
    let acc = 0;
    let alive = true;

    function set(r, w, alpha = 1) {
      curR = r;
      ru.uR.value = r;
      ru.uW.value = w;
      ru.uAlpha.value = alpha;
      tu.uR0.value = r;
      tu.uR1.value = r + wallH * (flame ? 0.22 : 0.08);
      tu.uH.value = wallH * (0.88 + 0.12 * Math.sin(age * 11)) * Math.min(1, 0.35 + r * 0.25);
      tu.uCirc.value = Math.PI * 2 * Math.max(0.3, r);
      tu.uAlpha.value = alpha;
      if (fl) {
        const fu = fl.m.uniforms;
        fu.uR.value = r;
        fu.uAlpha.value = alpha;
        fu.uGrow.value = Math.min(1, 0.25 + r / 3.2) * (0.6 + 0.4 * alpha);
      }
      if (sp) {
        const su = sp.m.uniforms;
        su.uR.value = r;
        su.uAlpha.value = alpha;
      }
      if (mesh) mesh.set(r, alpha, age, NOVA.decorSize * (final ? Math.min(1, 0.45 + final * 0.12) : 1));
    }

    return {
      set,
      get r() { return curR; },
      get speed() { return spd; },
      tick(dt) {
        if (!alive) return;
        age += dt;
        ru.uTime.value = age;
        tu.uTime.value = age;
        if (fl) fl.m.uniforms.uTime.value = age;
        if (sp) {
          sp.m.uniforms.uAge.value = age;
          sp.m.uniforms.uRingSpd.value = Math.max(2, spd);
        }
        if (dt > 0) {
          const v = (curR - lastR) / dt;
          spd = spd ? spd + (v - spd) * Math.min(1, dt * 12) : v;
        }
        lastR = curR;
        // 火の粉：輪の長さに比例して、時間あたりの数で出す（fps に依らない）
        if (ember && embers) {
          const a = ru.uAlpha.value;
          acc += Math.min(160, Math.PI * 2 * curR * 2.4) * ember * a * dt;
          const c = color;
          while (acc >= 1) {
            acc -= 1;
            const ang = Math.random() * Math.PI * 2;
            const rr = curR + (Math.random() - 0.6) * 0.8;
            const ca = Math.cos(ang);
            const sa = -Math.sin(ang);
            const out = Math.max(0, spd) * (0.15 + Math.random() * 0.35);
            embers.emit(x + ca * rr, 0.15 + Math.random() * 0.6, z + sa * rr, ca * out, 1.4 + Math.random() * 2.6, sa * out,
              0.55 + Math.random() * 0.7, 0.05 + Math.random() * 0.08, Math.random() < 0.35 ? L.hot : c, 0.8);
          }
        }
      },
      release() {
        if (!alive) return;
        alive = false;
        count--;
        root.remove(e.g);
        if (mesh) {
          e.g.remove(mesh.mesh);
          mesh.dispose();
          mesh = null;
        }
        if (free.length < POOL_MAX) free.push(e);
        else disposeEntry(e);
      },
    };
  }

  function disposeEntry(e) {
    e.ringM.dispose();
    e.tubeM.dispose();
    if (e.flame) e.flame.m.dispose();
    if (e.spark) e.spark.m.dispose();
  }

  /** 使い回し用に取ってある組を捨てる（画質の切り替え） */
  function drop() {
    for (const e of free) disposeEntry(e);
    free.length = 0;
  }

  return { make, drop, get live() { return count; } };
}
