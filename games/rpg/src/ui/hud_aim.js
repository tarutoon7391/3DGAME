// 一人称の照準の先の敵：名前と HP の細い帯を照準のすぐ下に出す（いま狙っている敵が分かる）
// ・0.1 秒ごとに、照準に近い敵（前にいる・RANGE m 以内・画面上で敵の大きさ程度まで照準に近い・壁の向こうでない）を1体選ぶ
// ・ボスは上の HP バーがあるので出さない。三人称では出さない（照準が無い）
// DOM は1回だけ作り、値が変わったときだけ書く（毎フレームの new はしない）
import * as THREE from 'three';
import { el, setText, setShown, setClass, setStyle, scaleX } from './hud_util.js';

const RANGE = 32; // 狙える距離（m）
const MIN_PX = 26; // 照準からの近さの下限（遠い小さな敵でも、これだけ近ければ狙っているとみなす）
const LOW = 0.3;

export function createAim(root, game) {
  const box = el('rpg-aim hud-aim', root);
  box.innerHTML = '<b></b><i><u></u></i>';
  const nameEl = box.querySelector('b');
  const fill = box.querySelector('u');
  box.style.display = 'none';
  const v = new THREE.Vector3();
  let fps = false;

  /** 照準の先の敵（いなければ null） */
  function pick(me) {
    const cam = game.camera;
    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    const focal = innerHeight / (2 * Math.tan((cam.fov * Math.PI) / 360)); // 1m 先の 1m が何 px か
    let best = null;
    let bestD = Infinity;
    for (const e of game.enemies.list) {
      if (!e.alive) continue;
      const dx = e.pos.x - me.pos.x;
      const dz = e.pos.z - me.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > RANGE || dist < 0.5) continue;
      v.set(e.pos.x, (e.hpY || 1.6) * 0.5, e.pos.z).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      const d = Math.hypot(((v.x + 1) / 2) * innerWidth - cx, ((1 - v.y) / 2) * innerHeight - cy);
      const reach = Math.max(MIN_PX, ((e.radius || 0.6) * 1.3 * focal) / dist);
      if (d > reach || d >= bestD) continue;
      if (game.world?.sight && !game.world.sight(me.pos.x, me.pos.z, e.pos.x, e.pos.z)) continue;
      best = e;
      bestD = d;
    }
    return best;
  }

  return {
    setFps(on) {
      fps = on;
      if (!on) setShown(box, false);
    },
    /** 0.1 秒ごと */
    update(me) {
      const e = fps && me.alive ? pick(me) : null;
      setShown(box, !!e, 'flex');
      if (!e) return;
      setText(nameEl, e.def?.name || '敵');
      const r = Math.max(0, e.hp / e.maxHp);
      setStyle(fill, 'transform', scaleX(r));
      setClass(box, 'low', r <= LOW);
    },
  };
}
