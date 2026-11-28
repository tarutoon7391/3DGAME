// バフ中の見た目（skillfx.js の update から毎フレーム）
//   足元の輪：効果の種類ごとの模様の輪（effects/kit_tex.js の buffRuneTexture）がゆっくり回り、種類が増えるほど外へ重なる
//             付いた瞬間は輪がはじけて広がる。輪から種類の色の光の粒が昇る（画質 high。時間あたりの数で出す）
//   体の光：うすい光の筒が体を包む（画質 high。いちばん内側の種類の色）
//   画面の縁：makeVignette …… 枠線ではなく、縁ほど色づくやわらかい周辺の光（HUD より下の重なり順なので HUD は隠さない）
import * as THREE from 'three';
import { isHigh } from '../quality.js';
import { geo, glow, columnGeo } from '../fxkit.js';
import { buffRuneTexture } from './kit_tex.js';
import { columnMat, setKitColor } from './kit_shader.js';
import { dueCount } from './kit_burst.js';

/**
 * バフの名前と中身から、足元の輪の種類を決める（前と同じ決め方）
 * @param ignore 輪を出さないバフの名前
 */
function buffCats(p, ignore, out) {
  out.clear();
  for (const name in p.buffs || {}) {
    const b = p.buffs[name];
    if (!b || b.t <= 0 || ignore.includes(name)) continue;
    let any = false;
    if (b.atkMul > 1 || b.mul > 1) { out.add('atk'); any = true; }
    if (b.dmgMul < 1 || name === 'taunt' || name === 'sanctuary') { out.add('def'); any = true; }
    if (b.speedMul > 1) { out.add('speed'); any = true; }
    if (b.regen) { out.add('regen'); any = true; }
    if (b.hp && name !== 'counter') { out.add('shield'); any = true; }
    if (b.critAdd) { out.add('crit'); any = true; }
    if (!any) out.add('other');
  }
  return out;
}

/** core：{ game, root, kit（kit_burst.js） }。COLOR：data/skillfx.js の BUFF_COLOR、IGNORE：BUFF_IGNORE */
export function createBuffFx({ game, root, kit }, COLOR, IGNORE) {
  const recs = new Map(); // player → { g, rings: Map(cat → ring), body, age }
  const cats = new Set();
  const seen = new Set();
  const order = Object.keys(COLOR);
  const plane = () => geo('buffRing', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));

  function dropRing(rec, c) {
    const ring = rec.rings.get(c);
    if (!ring) return;
    rec.g.remove(ring.mesh);
    ring.mesh.material.dispose();
    rec.rings.delete(c);
  }
  function dropBody(rec) {
    if (!rec.body) return;
    rec.g.remove(rec.body.mesh);
    rec.body.mesh.material.dispose();
    rec.body = null;
  }
  function drop(p, rec) {
    for (const c of [...rec.rings.keys()]) dropRing(rec, c);
    dropBody(rec);
    root.remove(rec.g);
    recs.delete(p);
  }

  function update(dt) {
    const hi = isHigh();
    seen.clear();
    for (const p of game.players || []) {
      if (!p.alive) continue;
      buffCats(p, IGNORE, cats);
      if (!cats.size) continue;
      seen.add(p);
      let rec = recs.get(p);
      if (!rec) {
        rec = { g: new THREE.Group(), rings: new Map(), body: null, age: 0 };
        root.add(rec.g);
        recs.set(p, rec);
      }
      rec.age += dt;
      rec.g.position.set(p.pos.x, 0, p.pos.z);
      let i = 0;
      let first = null;
      for (const c of order) {
        let ring = rec.rings.get(c);
        if (!cats.has(c)) {
          if (ring) dropRing(rec, c);
          continue;
        }
        if (!ring) {
          const m = glow(COLOR[c], 0, buffRuneTexture(c));
          const mesh = new THREE.Mesh(plane(), m);
          mesh.frustumCulled = false;
          mesh.renderOrder = 3;
          rec.g.add(mesh);
          ring = { mesh, t: 0, em: { acc: Math.random() } };
          rec.rings.set(c, ring);
          kit.groundRing(p.pos.x, p.pos.z, 1.3 + i * 0.3, COLOR[c], 0.5, 0.6); // 付いた瞬間に輪がはじける
        }
        if (!first) first = c;
        ring.t += dt;
        const pop = Math.min(1, ring.t / 0.25);
        const r = (0.95 + i * 0.34) * (0.7 + 0.3 * (1 - (1 - pop) * (1 - pop)));
        ring.mesh.scale.set(r, 1, r);
        ring.mesh.position.y = 0.05 + i * 0.004;
        ring.mesh.rotation.y += dt * (i % 2 ? -0.9 : 0.9);
        ring.mesh.material.opacity = (0.62 + 0.2 * Math.sin(rec.age * 2.6 + i * 1.7)) * pop;
        // 輪から昇る光の粒（high）
        if (hi) {
          const n = dueCount(ring.em, 4.5, dt);
          if (n > 0) kit.motes(p.pos.x, p.pos.z, r * 0.95, COLOR[c], n, { tile: c === 'other' || c === 'crit' ? 'rune' : 'spark', rise: 1.1, life: 1.1, y: 0.1, yJit: 0.15, size: c === 'other' || c === 'crit' ? 0.2 : 0.075 });
        }
        i++;
      }
      // 体を包むうすい光（high）
      if (hi && first) {
        if (!rec.body) {
          const m = columnMat(COLOR[first], { opacity: 0, gain: 1.05, scroll: 0.35 });
          const mesh = new THREE.Mesh(columnGeo(), m);
          mesh.frustumCulled = false;
          mesh.renderOrder = 3;
          rec.g.add(mesh);
          rec.body = { mesh, cat: first, t: 0 };
        } else if (rec.body.cat !== first) {
          setKitColor(rec.body.mesh.material, COLOR[first], 0.55, 1.05);
          rec.body.cat = first;
        }
        const b = rec.body;
        b.t += dt;
        const u = b.mesh.material.uniforms;
        u.uTime.value += dt;
        u.uOpacity.value = (0.16 + 0.05 * Math.sin(rec.age * 3.1)) * Math.min(1, b.t / 0.3);
        const lift = p.model?.root?.position.y || 0;
        b.mesh.position.y = lift;
        b.mesh.scale.set(0.62, (p.hpY ?? 2.3) * 0.95, 0.62);
        b.mesh.visible = !p.hideBody; // 一人称の自分は包まない
      } else dropBody(rec);
    }
    for (const [p, rec] of recs) if (!seen.has(p)) drop(p, rec);
  }

  function clear() {
    for (const [p, rec] of [...recs]) drop(p, rec);
  }

  return { update, clear };
}

/**
 * 画面の縁のやわらかい光（バフ中）。rgb：'r,g,b'。枠線は引かない。重なり順は HUD（12）とダメージ数字（11）より下
 * 戻り値の div の style.opacity を呼ぶ側が書く
 */
export function makeVignette(rgb) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .3s;'
    + `background:radial-gradient(ellipse 74% 70% at 50% 50%,rgba(${rgb},0) 50%,rgba(${rgb},.06) 64%,rgba(${rgb},.2) 82%,rgba(${rgb},.38) 100%);`
    + `box-shadow:inset 0 0 140px 10px rgba(${rgb},.16)`;
  document.body.appendChild(el);
  return el;
}

/** 縁の光の濃さを書く（前と同じ値なら書かない：毎フレームのスタイルの計算を起こさない） */
export function setOpacity(el, v) {
  const q = Math.round(v * 100);
  if (el.kitO === q) return;
  el.kitO = q;
  el.style.opacity = String(q / 100);
}

/** 縁の光の濃さ：ゆっくり息をするように。left：残り秒（1.5 秒を切ると速く脈打って知らせる） */
export function vignetteOpacity(on, left, t) {
  if (!on) return 0;
  const base = 0.82 + 0.18 * Math.sin(t * 2.2);
  if (left < 1.5) return base * (0.45 + 0.55 * Math.abs(Math.sin(t * 7)));
  return base;
}
