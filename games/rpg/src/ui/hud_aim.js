// 一人称の照準の先の敵：照準の下の決まった位置に「名前の札＋HP の帯」を出す（いま狙っている敵が分かる）
// ・0.1 秒ごとに、照準に近い敵（前にいる・RANGE m 以内・画面上で敵の大きさ程度まで照準に近い・壁の向こうでない）を1体選ぶ
// ・同じ HP を2本出さない：狙っている敵の頭上の HP バー（ui/bars.js）は隠す（bar.aimed）。帯の見た目は頭上のバーと同じ作り
// ・ボスは上の HP バーがあるので札は出さない（照準の色だけ変える）。三人称では出さない（照準が無い）
// ・照準（hud_alerts.js が作る .rpg-cross）は、敵・ボスに重なっている間だけ赤く、外側に小さな輪（.hot）
// DOM は1回だけ作り、値が変わったときだけ書く（毎フレームの new はしない）
import * as THREE from 'three';
import { el, setText, setShown, setClass, setStyle, scaleX } from './hud_util.js';

const RANGE = 32; // 狙える距離（m）
const MIN_PX = 26; // 照準からの近さの下限（遠い小さな敵でも、これだけ近ければ狙っているとみなす）
const LOW = 0.3;

export function createAim(root, game) {
  const box = el('rpg-aim hud-aim', root);
  box.innerHTML = '<b class="hud-aim-nm"></b><i class="hud-aim-bar"><u></u></i>';
  const nameEl = box.querySelector('b');
  const fill = box.querySelector('u');
  box.style.display = 'none';
  const cross = root.querySelector('.rpg-cross');
  const v = new THREE.Vector3();
  let fps = false;
  let target = null; // 札を出している敵（頭上のバーを隠している）

  /** 画面の真ん中（照準）から、点 (x, y, z) の画面上の距離（px）。カメラの後ろなら Infinity */
  function offAim(x, y, z) {
    v.set(x, y, z).project(game.camera);
    if (v.z > 1 || v.z < -1) return Infinity;
    return Math.hypot(((v.x + 1) / 2) * innerWidth - innerWidth / 2, ((1 - v.y) / 2) * innerHeight - innerHeight / 2);
  }

  /** 照準の先の雑魚（いなければ null） */
  function pick(me, focal) {
    let best = null;
    let bestD = Infinity;
    for (const e of game.enemies.list) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z);
      if (dist > RANGE || dist < 0.5) continue;
      const d = offAim(e.pos.x, (e.hpY || 1.6) * 0.5, e.pos.z);
      const reach = Math.max(MIN_PX, ((e.radius || 0.6) * 1.3 * focal) / dist);
      if (d > reach || d >= bestD) continue;
      if (game.world?.sight && !game.world.sight(me.pos.x, me.pos.z, e.pos.x, e.pos.z)) continue;
      best = e;
      bestD = d;
    }
    return best;
  }

  /** 照準がボスの体に重なっているか（体の真ん中の高さで、横幅ぶん） */
  function onBoss(me, focal) {
    for (const b of game.bosses) {
      if (!b.active || !b.alive) continue;
      const dist = Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z);
      if (dist > RANGE * 1.5 || dist < 0.5) continue;
      const reach = Math.max(MIN_PX, ((b.radius || 1.5) * 1.1 * focal) / dist);
      if (offAim(b.pos.x, (b.pos.y || 0) + (b.hpY || 5) * 0.5, b.pos.z) <= reach) return true;
    }
    return false;
  }

  /** 札を出す敵を替える（前の敵の頭上のバーを戻し、新しい敵のバーを隠す） */
  function setTarget(e) {
    if (target === e) return;
    if (target?.bar) target.bar.aimed = false;
    target = e;
    if (e?.bar) e.bar.aimed = true;
  }

  return {
    setFps(on) {
      fps = on;
      if (!on) {
        setTarget(null);
        setShown(box, false);
        if (cross) setClass(cross, 'hot', false);
      }
    },
    /** 0.1 秒ごと */
    update(me) {
      const live = fps && me.alive;
      const focal = innerHeight / (2 * Math.tan((game.camera.fov * Math.PI) / 360)); // 1m 先の 1m が何 px か
      const e = live ? pick(me, focal) : null;
      setTarget(e);
      if (cross) setClass(cross, 'hot', !!e || (live && onBoss(me, focal)));
      setShown(box, !!e, 'flex');
      if (!e) return;
      setText(nameEl, e.def?.name || '敵');
      const r = Math.max(0, e.hp / e.maxHp);
      setStyle(fill, 'transform', scaleX(r));
      setClass(box, 'low', r <= LOW);
    },
  };
}
