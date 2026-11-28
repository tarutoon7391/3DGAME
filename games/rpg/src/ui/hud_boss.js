// HUD 上の真ん中：ボスの HP（名前は明朝・字間広め／太めの赤いバー・減った分の跡・10% ごとの目盛り／怒り・気絶の札）
// ・ブレイク値は、溜まっている間だけ小さな見出し「ブレイク」と琥珀の細い帯で出す（空の間は隠す）
// ・2体・3体同時の部屋はバーを上下に並べる（少し細く、間を広く）。名前の印・バーの両端と縁はボスの体の色（どのバーがどのボスか分かる）
//   頭上の名前（nameplates.js）の印も同じ色にする（bossColor）
// 毎フレーム呼ばれるが、値が変わったときだけ DOM に書く
// バーの下端（画面の上からの px）は bossBarsBottom() で読める（頭上の名前・必殺技の警告が重ならないように使う）
import { BOSSES } from '../data/enemies.js';
import { el, setText, setStyle, setClass, setShown, scaleX } from './hud_util.js';

const MAX_BARS = 3;
let bottomPx = 0; // いま出ているバーの下端（出ていなければ 0）

/** ボスの HP バーの下端（画面の上からの px。出ていなければ 0） */
export function bossBarsBottom() {
  return bottomPx;
}

/** ボスの体の色（CSS の色。data/enemies.js の color） */
export function bossColor(b) {
  const c = BOSSES[b?.key]?.color;
  return typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : '#e2452f';
}

export function createBossBars(root, game) {
  const wrap = el('hud-bosses', root);
  const bars = [];
  for (let i = 0; i < MAX_BARS; i++) {
    const b = el('rpg-boss hud-boss', wrap);
    b.innerHTML = `<div class="hud-boss-hd"><i class="hud-dia"></i><b class="hud-boss-name"></b><i class="hud-dia"></i>
      <em class="hud-btag rage">怒り</em><em class="hud-btag stun">気絶</em></div>
      <div class="hud-boss-bar"><i class="trail"></i><i class="fill"></i><i class="ticks"></i></div>
      <div class="hud-boss-brk"><em>ブレイク</em><span><i></i></span></div>`;
    bars.push({ el: b, name: b.querySelector('.hud-boss-name'), fill: b.querySelector('.fill'), trail: b.querySelector('.trail'),
      brkRow: b.querySelector('.hud-boss-brk'), brk: b.querySelector('.hud-boss-brk i'), who: null });
  }
  const shown = []; // 使い回す配列（毎フレーム new しない）
  let lastN = -1;
  let snapT = 0;
  let retry = 0;

  /** バーの下端を測る（本数が変わったときだけ。HUD が隠れていて測れなければ -1） */
  function measure(n) {
    if (!n) return 0;
    const h = wrap.offsetHeight;
    return h > 0 ? wrap.offsetTop + h : -1;
  }

  function update() {
    shown.length = 0;
    for (const b of game.bosses) if (b.active && b.alive && shown.length < MAX_BARS) shown.push(b);
    const n = shown.length;
    if (n !== lastN && --retry <= 0) {
      setClass(wrap, 'multi', n > 1);
      for (let i = 0; i < MAX_BARS; i++) setShown(bars[i].el, i < n);
      const h = measure(n);
      if (h >= 0) {
        lastN = n;
        bottomPx = h;
      } else retry = 20; // 測れないとき（HUD が隠れている）は 20 フレームおきに測り直す
    }
    // バーの持ち主が替わったら、ダメージの跡は追いかけずにすぐ合わせる
    if (snapT > 0 && --snapT === 0) setClass(wrap, 'snap', false);
    for (let i = 0; i < n; i++) {
      const ui = bars[i];
      const bs = shown[i];
      if (ui.who !== bs) {
        ui.who = bs;
        setClass(wrap, 'snap', true);
        snapT = 2;
        setStyle(ui.el, '--boss-c', bossColor(bs));
      }
      setText(ui.name, bs.name);
      const r = scaleX(bs.hp / bs.maxHp);
      setStyle(ui.fill, 'transform', r);
      setStyle(ui.trail, 'transform', r);
      const stun = bs.state === 'stun';
      const brk = stun ? 1 : bs.brk / bs.brkMax;
      setClass(ui.brkRow, 'on', brk > 0.005);
      setStyle(ui.brk, 'transform', scaleX(brk));
      setClass(ui.el, 'raged', !!bs.raged);
      setClass(ui.el, 'stun', stun);
    }
  }

  return {
    update,
    /** 画面の大きさが変わったら測り直す */
    remeasure() { lastN = -1; },
  };
}
