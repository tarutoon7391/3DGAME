// ダメージ数字（W4 CORE）：fx.text(x, y, z, str, color, big) の中身。DOM のプール（.rpg-dmg-layer の中の .rpg-dmg）
//
// 見た目（太字・縁取り・影）は effects/fx.css。ここでは毎フレーム、位置・拡大・濃さだけを書く。
//   出た瞬間に大きく弾んで（ばねのように）落ち着き、少し横へ散りながら画面の上へ浮いて、最後に縮みながら消える
//   画面の外へは出さない（上はボスの HP バーの下＝140px より下、左右と下にも余白）
// Math.random は前と同じ1回だけ（横のばらつき）。散る向きは自前の種つき乱数
import * as THREE from 'three';
import { seeded } from '../util.js';

const POOL = 40;
const LIFE = 0.9; // 前と同じ表示時間（大きい数字は少し長く）
const LIFE_BIG = 1.15;
const MARGIN_TOP = 140; // ボスの HP バー（画面上の中央）より下に出す（浮いた後もここより下）
const MARGIN_SIDE = 70;
const MARGIN_BOTTOM = 110;

export function createDmgText(camera) {
  const rng = seeded(0xd4a6e);
  const layer = document.createElement('div');
  layer.className = 'rpg-dmg-layer';
  document.body.appendChild(layer);
  const items = [];
  for (let i = 0; i < POOL; i++) {
    const el = document.createElement('div');
    el.className = 'rpg-dmg';
    el.style.display = 'none';
    layer.appendChild(el);
    items.push({ el, life: 0, max: LIFE, age: 0, x: 0, y: 0, z: 0, dir: 0, big: false, shown: false });
  }
  let next = 0;
  const v3 = new THREE.Vector3();

  /** 数字・文字を出す（引数は前と同じ） */
  function text(x, y, z, str, color = '#fff', big = false) {
    const t = items[next];
    next = (next + 1) % items.length;
    t.x = x + (Math.random() - 0.5) * 0.4;
    t.y = y;
    t.z = z;
    t.big = !!big;
    t.max = t.life = big ? LIFE_BIG : LIFE;
    t.age = 0;
    t.dir = rng() * 2 - 1;
    t.el.textContent = str;
    t.el.style.color = color;
    t.el.className = big ? 'rpg-dmg rpg-dmg-big' : 'rpg-dmg';
    t.el.style.opacity = '0';
    t.el.style.display = 'block';
    t.shown = true;
  }

  function hide(t) {
    if (!t.shown) return;
    t.shown = false;
    t.el.style.display = 'none';
  }

  function update(dt) {
    const W = innerWidth;
    const H = innerHeight;
    for (const t of items) {
      if (t.life <= 0) continue;
      t.life -= dt;
      t.age += dt;
      if (t.life <= 0) {
        hide(t);
        continue;
      }
      v3.set(t.x, t.y, t.z).project(camera);
      if (v3.z > 1) {
        hide(t);
        continue;
      }
      if (!t.shown) {
        t.shown = true;
        t.el.style.display = 'block';
      }
      // 浮き上がり（最初に速く、だんだんゆっくり）と横への散り
      const u = Math.min(1, t.age / (t.max * 0.85));
      const ease = 1 - (1 - u) * (1 - u) * (1 - u);
      // 出どころを画面の中へ寄せてから散り・浮きを足す（上へ寄せられた数字も浮いて見え、浮いた後も MARGIN_TOP より下）
      const rise = t.big ? 58 : 46;
      const bx = Math.min(W - MARGIN_SIDE, Math.max(MARGIN_SIDE, ((v3.x + 1) / 2) * W));
      const by = Math.min(H - MARGIN_BOTTOM, Math.max(MARGIN_TOP + rise, ((1 - v3.y) / 2) * H));
      const sx = bx + t.dir * (t.big ? 26 : 34) * ease;
      const sy = by - rise * ease;
      // 弾み（減衰するばね）と、消える前の縮み
      const amp = t.big ? 1.1 : 0.7;
      const pop = 1 + amp * Math.exp(-t.age * 18) * Math.cos(t.age * 22);
      const tail = Math.min(1, t.life / 0.22);
      const s = pop * (0.82 + 0.18 * tail);
      t.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      t.el.style.opacity = Math.min(1, t.age * 30, tail).toFixed(3);
    }
  }

  function clear() {
    for (const t of items) {
      t.life = 0;
      t.shown = false;
      t.el.style.display = 'none';
    }
  }

  return { text, update, clear };
}
