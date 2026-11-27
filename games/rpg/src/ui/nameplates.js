// 頭上の名前と HP バー（HTML を画面上の位置に重ねる）
//   ・近くの味方（自分以外・NEAR m 以内）：職業の色の印・名前・職業・HP バー。倒れていたら「ダウン」
//   ・回復ができる職業（JOBS の healer）で遊んでいるときは、HP が PINCH 以下の味方を赤く光らせる
//   ・戦闘中のボス：名前と HP バー（2体同時の部屋は2体とも。名前の印はボスの体の色＝上の HP バーの印と同じ色）
//   ・上のボスの HP バー（hud_boss.js）と重なる高さでは出さない（バーに近づくほど薄くなって消える）
// 札は1回だけ作り、毎フレーム位置（transform）だけを書く。中身は変わったときだけ
import * as THREE from 'three';
import { bossBarsBottom, bossColor } from './hud_boss.js';
import { setText, setStyle, setClass, scaleX } from './hud_util.js';

const NEAR = 30; // 味方の名前を出す距離
const PINCH = 0.35; // ピンチとみなす HP の割合
const PLATE_H = { ally: 34, boss: 40 }; // 札の高さの目安（px。上のバーと重なるかの判定）
const FADE_PX = 26; // 上のバーにこれだけ近づくと消える

export function createNameplates(game) {
  const layer = document.createElement('div');
  layer.className = 'rpg-plates';
  document.body.appendChild(layer);
  const plates = new Map(); // key → { el, ... }
  const v = new THREE.Vector3();
  let visible = true;

  function plate(key, boss) {
    let p = plates.get(key);
    if (!p) {
      const el = document.createElement('div');
      el.className = boss ? 'rpg-plate boss' : 'rpg-plate';
      el.innerHTML = boss
        ? '<div class="nm"><i class="hud-dia"></i><b></b></div><div class="bar"><i></i></div>'
        : '<div class="nm"><i class="dot"></i><b></b><small></small><span class="dn">ダウン</span></div><div class="bar"><i></i></div>';
      layer.appendChild(el);
      p = { el, name: el.querySelector('.nm b'), job: el.querySelector('.nm small'), dot: el.querySelector('.nm .dot'), fill: el.querySelector('.bar i'), h: boss ? PLATE_H.boss : PLATE_H.ally, shown: false };
      plates.set(key, p);
    }
    p.seen = true;
    return p;
  }

  function hide(p) {
    if (!p.shown) return;
    p.shown = false;
    p.el.style.display = 'none';
  }

  /** 画面上の位置に置く。上のボスの HP バーと重なる高さなら出さない */
  function place(p, x, y, z) {
    v.set(x, y, z).project(game.camera);
    // カメラの後ろや画面外なら出さない
    if (v.z > 1 || v.x < -1.2 || v.x > 1.2 || v.y < -1.2 || v.y > 1.2) {
      hide(p);
      return false;
    }
    const sx = ((v.x + 1) / 2) * innerWidth;
    const sy = ((1 - v.y) / 2) * innerHeight;
    let op = 1;
    const top = bossBarsBottom();
    if (top > 0) {
      op = (sy - p.h - top - 6) / FADE_PX;
      if (op <= 0) {
        hide(p);
        return false;
      }
    }
    if (!p.shown) {
      p.shown = true;
      p.el.style.display = 'block';
    }
    setStyle(p.el, 'opacity', Math.min(1, op).toFixed(2));
    p.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
    return true;
  }

  function update() {
    for (const p of plates.values()) p.seen = false;
    const me = game.me();
    if (visible && game.playing && me) {
      const healer = !!me.job.healer;
      // 味方
      for (const o of game.players) {
        if (o === me) continue;
        if (Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) > NEAR) continue;
        const p = plate('p:' + o.id, false);
        if (!place(p, o.pos.x, 2.75, o.pos.z)) continue;
        const ratio = Math.max(0, o.hp / o.maxHp);
        setText(p.name, o.name || '仲間');
        setText(p.job, o.job.name);
        setStyle(p.name, 'color', o.job.color);
        setStyle(p.dot, 'background', o.job.color);
        setClass(p.el, 'down', !!o.downed);
        setClass(p.el, 'low', ratio < 0.3);
        setClass(p.el, 'pinch', healer && (o.downed || ratio <= PINCH));
        setStyle(p.fill, 'transform', scaleX(ratio));
      }
      // ボス（2体以上なら、名前の印をボスの体の色に）
      let many = 0;
      for (const b of game.bosses) if (b.active && b.alive) many++;
      for (const b of game.bosses) {
        if (!b.active || !b.alive) continue;
        const p = plate(`b:${b.idx}:${b.sub}`, true);
        if (!place(p, b.pos.x, b.pos.y + b.hpY + 0.9, b.pos.z)) continue;
        setText(p.name, b.name);
        if (p.many !== many > 1) {
          p.many = many > 1;
          setStyle(p.el, '--boss-c', p.many ? bossColor(b) : '');
        }
        setStyle(p.fill, 'transform', scaleX(b.hp / b.maxHp));
        setClass(p.el, 'stun', b.state === 'stun');
      }
    }
    // 今回使わなかった札は消す
    for (const [k, p] of plates) {
      if (p.seen) continue;
      p.el.remove();
      plates.delete(k);
    }
  }

  return {
    update,
    show(on) {
      visible = on;
      layer.style.display = on ? 'block' : 'none';
    },
  };
}

