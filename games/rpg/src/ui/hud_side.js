// HUD 右上（⚙ と「タイトルへ」の下＝上から 68px より下）の列：協力プレイの仲間の一覧と、撃破後の順位表
// 仲間の一覧は顔ぶれが変わったときだけ作り直し、HP は値が変わったときだけ書く。順位表は出すときに1回だけ作る
import { esc } from '../util.js';
import { el, setText, setStyle, setClass, setShown, scaleX } from './hud_util.js';

const LOW = 0.3;

export function createSide(root, game) {
  const col = el('hud-side', root);
  const party = el('rpg-party', col);
  const rankEl = el('rpg-rank', col);
  rankEl.style.display = 'none';
  let rankT = 0;
  let partyKey = '';
  let rows = [];

  function buildParty(others, key) {
    partyKey = key;
    party.innerHTML = others.map((p) => `<div class="hud-pm">
      <div class="hud-pm-hd"><i class="hud-pm-dot" style="background:${esc(p.job.color)}"></i><b style="color:${esc(p.job.color)}">${esc(p.name || '仲間')}</b><small>${esc(p.job.name)}</small></div>
      <div class="hud-pm-bar"><i></i></div><span class="down">ダウン！ そばに立って蘇生</span></div>`).join('');
    rows = [...party.children].map((node, i) => ({ p: others[i], el: node, fill: node.querySelector('.hud-pm-bar i') }));
  }

  return {
    /** 0.1 秒ごと：仲間の一覧 */
    slow(me) {
      const others = game.players.filter((p) => p !== me);
      const key = others.map((p) => `${p.id}:${p.name}:${p.jobId}`).join('|');
      if (key !== partyKey || rows.some((r, i) => r.p !== others[i])) buildParty(others, key);
      setShown(party, others.length > 0, 'flex');
      for (const r of rows) {
        const ratio = Math.max(0, r.p.hp / r.p.maxHp);
        setClass(r.el, 'dn', !!r.p.downed);
        setClass(r.el, 'low', !r.p.downed && ratio <= LOW);
        setStyle(r.fill, 'transform', scaleX(ratio));
      }
    },
    /** 毎フレーム：順位表を薄れさせて消す */
    update(dt) {
      if (rankT <= 0) return;
      rankT -= dt;
      setStyle(rankEl, 'opacity', Math.min(1, rankT / 0.6).toFixed(2));
      if (rankT <= 0) setShown(rankEl, false);
    },
    /** 撃破後の順位表。d：{ title, dmg: [[名前, 職業, 値]…], heal: [...] } */
    ranking(d) {
      const list = (rows2) => (rows2.length
        ? rows2.map((r, i) => `<li class="rk${i + 1}"><i class="hud-rk-no">${i + 1}</i><span>${esc(r[0])}${r[1] ? `<small>${esc(r[1])}</small>` : ''}</span><b class="ui-num">${Number(r[2]).toLocaleString()}</b></li>`).join('')
        : '<li class="none">なし</li>');
      rankEl.innerHTML = `<div class="hud-rk-hd"><span class="ui-over">Victory</span><h4>${esc(d.title)}<em>撃破</em></h4></div>
        <div class="rk"><div><h5>与えたダメージ</h5><ol>${list(d.dmg || [])}</ol></div><div><h5>回復量</h5><ol>${list(d.heal || [])}</ol></div></div>`;
      setShown(rankEl, true);
      setStyle(rankEl, 'opacity', '1');
      rankT = 7;
    },
  };
}
