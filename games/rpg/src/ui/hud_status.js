// HUD 左上：職業の紋章（職業の色の輪＋職業名の1文字目）・職業名・HP（減った分を薄い帯で少し残す「ダメージの跡」つき）・
// スタミナ（バテたら赤く点滅）・重騎士の盾、その下に目標の札
// ・エリアの名前は右下の地図の札に出すので、ここには出さない（同じ文字を1画面に何度も並べない）
// ・HP が少ない間（LOW 以下）はバーを明るい赤に、数字と紋章の輪を脈打たせ、画面の縁を薄い赤でゆっくり脈打たせる
// DOM は1回だけ作り、0.1 秒ごとに値が変わったところだけ書き換える（shared の hud() は使わない）
import { nextSeal } from '../area.js';
import { esc } from '../util.js';
import { el, setText, setHtml, setStyle, setClass, setShown, scaleX } from './hud_util.js';

const LOW = 0.3; // HP がこの割合以下で赤く脈打つ
const EDGE = 0.25; // HP がこの割合以下で画面の縁も赤く

export function createStatus(root, game) {
  const lowEdge = el('hud-lowhp', root); // 画面の縁の薄い赤（普段は display:none）
  const tl = el('hud-tl', root); // 左上のまとまり（状態＋目標）
  const st = el('rpg-status hud-status', tl);
  st.innerHTML = `<div class="hud-crest"><span></span></div>
    <div class="hud-plate">
      <div class="hud-id"><b class="hud-job"></b><span class="hud-shift"></span></div>
      <div class="hud-row hud-hp"><em class="hud-lbl">HP</em><div class="hud-bar"><i class="trail"></i><i class="fill"></i><i class="gloss"></i></div><span class="hud-num"><b></b><small></small></span></div>
      <div class="hud-row hud-st"><em class="hud-lbl">ST</em><div class="hud-bar"><i class="fill"></i><i class="gloss"></i></div><span class="hud-tag"></span></div>
      <div class="hud-row hud-sh"><em class="hud-lbl">盾</em><div class="hud-bar"><i class="fill"></i><i class="gloss"></i></div><span class="hud-tag"></span></div>
    </div>`;
  const q = (s) => st.querySelector(s);
  const crestCh = q('.hud-crest span');
  const jobEl = q('.hud-job');
  const shiftEl = q('.hud-shift');
  const hp = { row: q('.hud-hp'), fill: q('.hud-hp .fill'), trail: q('.hud-hp .trail'), cur: q('.hud-num b'), max: q('.hud-num small') };
  const sta = { row: q('.hud-st'), fill: q('.hud-st .fill'), tag: q('.hud-st .hud-tag') };
  const sh = { row: q('.hud-sh'), fill: q('.hud-sh .fill'), tag: q('.hud-sh .hud-tag') };

  const goalEl = el('rpg-goal hud-goal', tl);
  goalEl.innerHTML = '<div class="hud-goal-h"><i class="hud-dia"></i><span>目標</span><em>OBJECTIVE</em></div><p class="hud-goal-t"></p>';
  const goalT = goalEl.querySelector('.hud-goal-t');

  /** 目標の文（結界の残り・倒すボス・進む先） */
  function goal() {
    const w = game.world;
    if (!w) return '';
    const list = w.def.bosses;
    if (list) {
      const bs = game.boss;
      if (!bs) return '';
      const tag = list.length > 1 ? `（${bs.idx + 1}/${list.length}）` : '';
      const alive = game.bosses.filter((b) => b.alive);
      // 名前は上の HP バーにあるので、ここでは繰り返さない
      if (bs.active) return `${alive.length > 1 ? `${alive.length}体のボス` : 'ボス'}を倒せ！${tag}`;
      return list.length > 1 ? `奥の部屋へ進め${tag}` : '最深部のボス部屋へ進め';
    }
    const s = nextSeal(game);
    if (!s) return '';
    if (s.done) return '結界はすべて消えた。北の出口へ！';
    return `結界 ${s.opened}/${s.total} 解除　次の結界の番人：あと ${s.left} 体`;
  }

  function update(me) {
    const J = me.job;
    // 紋章と名前（職業の色は紋章の輪に使うので HUD 全体に置く）
    setStyle(root, '--job', J.color || '#d2ad62');
    setText(crestCh, (J.name || '?').charAt(0));
    setText(jobEl, J.name || '');
    const shiftT = me.shift ? Math.max(0, Math.ceil(me.shift.t)) : -1;
    setShown(shiftEl, shiftT >= 0, 'inline-flex');
    if (shiftT >= 0) setText(shiftEl, `あと ${shiftT} 秒で変化`);

    // HP（ダメージの跡は CSS の遅れた transition で追いかける）
    const r = Math.max(0, me.hp / me.maxHp);
    setStyle(hp.fill, 'transform', scaleX(r));
    setStyle(hp.trail, 'transform', scaleX(r));
    setText(hp.cur, String(Math.max(0, Math.ceil(me.hp))));
    setText(hp.max, `/${me.maxHp}`);
    setClass(st, 'low', me.alive && r <= LOW);
    setShown(lowEdge, me.alive && r <= EDGE);

    // スタミナ
    const tired = !!me.tired;
    setStyle(sta.fill, 'transform', scaleX(me.stamina / me.staminaMax));
    setClass(sta.row, 'tired', tired);
    setText(sta.tag, tired ? 'バテ' : '');

    // 重騎士の盾（破損・構え中）
    const G = J.guard;
    setShown(sh.row, !!G, 'flex');
    if (G) {
      const max = me.maxHp * G.max;
      setStyle(sh.fill, 'transform', scaleX(me.guardHp / max));
      setClass(sh.row, 'broken', !!me.guardBroken);
      setClass(sh.row, 'guard', !me.guardBroken && !!me.guarding);
      setText(sh.tag, me.guardBroken ? '破損' : me.guarding ? '構え中' : '');
    }

    // 目標（数字は Bahnschrift で強調）
    const g = goal();
    setShown(goalEl, !!g);
    setClass(goalEl, 'boss', g.includes('倒せ'));
    setHtml(goalT, esc(g).replace(/(\d+)/g, '<span class="ui-num">$1</span>'));
  }

  return { update };
}
