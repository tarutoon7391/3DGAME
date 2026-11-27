// HUD 左下：スキル欄（Q・E・C・R・Space・Shift）
// ・名前は2行まで（「／」「・」の後で折り返しやすくし、それでも長ければ小さくしてはみ出さない）
// ・クールダウンは暗い幕＋扇形に戻っていく表示（conic-gradient。角度は @property で滑らかに）＋残り秒数
// ・R（必殺）は丸い大きな枠で、ゲージは縁の輪。満タンは金に光る。一度きりの技の使用済みは「使用済」
// ・回復・強化の技には、いま撃ったら届く人数の札（supportinfo.js）
// DOM は職業が変わったときだけ作り直し、0.1 秒ごとに値が変わったところだけ書く
import { STAMINA } from '../data/player.js';
import { GAUGE } from '../data/jobs.js';
import { esc } from '../util.js';
import { supportCount } from './supportinfo.js';
import { el, setText, setStyle, setClass, setShown, deg } from './hud_util.js';

const HIRA = /[ぁ-ゟ]/;
const KATA = /[゠-ヿ]/;
const SMALL = /[ァィゥェォッャュョヮーぁぃぅぇぉっゃゅょ]/;

/**
 * 名前の折り返しの位置（ゼロ幅スペースを入れる。CSS は word-break:keep-all なのでここでだけ折り返す）
 * 「／」「・」の後・「（」の前。無ければ、6文字以上の名前は真ん中に近い「かなの後」「カタカナの前後」で
 * （「の」の後を優先し、「の」の前では切らない。例：挑発の｜雄叫び、納刀｜ステップ、プリズムの｜盾）。
 * どこにも無ければ真ん中で（小さい字・長音を行の頭にしない。例：ブラック｜ホール）
 */
export function breakable(name) {
  const s = String(name || '');
  if (/[／・（]/.test(s)) return s.replace(/([／・])/g, '$1​').replace(/(.)（/g, '$1​（');
  if (s.length < 6) return s;
  const mid = s.length / 2;
  let best = -1;
  let bestScore = Infinity;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1];
    const b = s[i];
    if (b === 'の' || SMALL.test(b)) continue;
    if (!((HIRA.test(a) && !HIRA.test(b)) || KATA.test(b) !== KATA.test(a))) continue;
    const score = Math.abs(i - mid) - (a === 'の' ? 1 : 0);
    if (score <= bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best < 0) {
    best = Math.floor(mid);
    while (best < s.length - 1 && (SMALL.test(s[best]) || s[best - 1] === 'ッ' || s[best - 1] === 'っ')) best++;
  }
  return best > 0 && best < s.length ? `${s.slice(0, best)}​${s.slice(best)}` : s;
}

/** 秒の表示（整数ならそのまま、そうでなければ小数1桁） */
const sec = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** 回復・強化の人数の札をスキルの枠に映す */
export function showBadge(node, game, me, sk) {
  const c = supportCount(game, me, sk);
  setShown(node, !!c);
  if (!c) return;
  setText(node, `${c.type === 'heal' ? '✚' : '▲'}${c.n}人`);
  setClass(node, 'heal', c.type === 'heal');
  setClass(node, 'buff', c.type === 'buff');
}

export function createSkills(root, game) {
  const bar = el('rpg-skills hud-skills', root);
  let builtKey = '';
  let S = {}; // k → 枠の部品

  function nameHtml(name) {
    return `<b class="hud-sk-name${name.length >= 8 ? ' long' : ''}">${esc(breakable(name))}</b>`;
  }

  function build(me, key) {
    builtKey = key;
    const J = me.job;
    const mul = J.cdMul || 1;
    const cdSlot = (k, label, sk) => `<div class="hud-sk" data-k="${k}"><i class="ui-key hud-key">${label}</i>
      <div class="hud-sk-in">${nameHtml(sk.name)}<small class="hud-sk-sub">CD ${sec(+(sk.cd * mul).toFixed(1))}秒</small></div>
      <div class="hud-sk-cd"><b class="ui-num"></b></div><em class="rpg-who"></em></div>`;
    bar.innerHTML = `${cdSlot('q', 'Q', J.q)}${cdSlot('e', 'E', J.e)}${J.c ? cdSlot('c', 'C', J.c) : ''}
      <div class="hud-sk hud-ult" data-k="r"><i class="hud-ring"></i><i class="hud-core"></i><i class="ui-key hud-key">R</i>
        <div class="hud-sk-in">${nameHtml(J.r.name)}<small class="hud-sk-sub ui-num"></small></div><em class="rpg-who"></em></div>
      <div class="hud-sk hud-mv" data-k="dodge"><i class="ui-key hud-key">Space</i><div class="hud-sk-in"><b class="hud-sk-name">回避</b><small class="hud-sk-sub">ST${STAMINA.dodgeCost}</small></div></div>
      <div class="hud-sk hud-mv" data-k="dash"><i class="ui-key hud-key">Shift</i><div class="hud-sk-in"><b class="hud-sk-name">ダッシュ</b><small class="hud-sk-sub">ST消費</small></div></div>`;
    S = {};
    for (const node of bar.querySelectorAll('.hud-sk')) {
      const k = node.dataset.k;
      S[k] = { el: node, cd: node.querySelector('.hud-sk-cd'), num: node.querySelector('.hud-sk-cd b'), sub: node.querySelector('.hud-sk-sub'), badge: node.querySelector('.rpg-who'), prev: 0, max: 0 };
      // 使えるようになった瞬間の光（アニメが終わったら外す）
      node.addEventListener('animationend', (e) => { if (e.animationName === 'hud-flash') node.classList.remove('flash'); });
    }
  }

  function update(me) {
    const J = me.job;
    const key = `${me.jobId}|${J.q.name}|${J.e.name}|${J.c?.name || ''}|${J.r.name}|${J.cdMul || 1}`;
    if (key !== builtKey) build(me, key);
    const mul = J.cdMul || 1;
    // Q・E・C：クールダウン
    for (const k of ['q', 'e', 'c']) {
      const s = S[k];
      if (!s) continue;
      const cd = me.cd[k] ?? 0;
      if (cd > s.prev + 0.05 || !s.max) s.max = Math.max(cd, J[k].cd * mul, 0.1); // 使った（クールダウンが増えた）
      if (cd > s.max) s.max = cd;
      const on = cd > 0.04;
      setClass(s.el, 'cool', on);
      if (on) {
        setStyle(s.cd, '--hud-a', deg(1 - cd / s.max));
        setText(s.num, cd >= 10 ? String(Math.ceil(cd)) : cd.toFixed(1));
      } else if (s.prev > 0.04) s.el.classList.add('flash');
      s.prev = cd;
      showBadge(s.badge, game, me, J[k]);
    }
    // R：必殺ゲージ（縁の輪）
    const r = S.r;
    const used = !!(J.r.oncePerRun && game.state.progress.usedOnce?.[J.r.id]);
    const g = Math.max(0, Math.min(GAUGE.max, me.gauge || 0));
    const full = !used && g >= GAUGE.max;
    setClass(r.el, 'used', used);
    setClass(r.el, 'ready', full);
    setStyle(r.el, '--hud-g', deg(used ? 0 : g / GAUGE.max));
    setText(r.sub, used ? '使用済' : full ? '発動可' : `${Math.floor(g)}%`);
    if (used) setShown(r.badge, false);
    else showBadge(r.badge, game, me, J.r);
    // 回避・ダッシュ
    setClass(S.dodge.el, 'off', me.dodgeCd > 0 || !!me.tired);
    setClass(S.dash.el, 'off', !!me.tired);
    setClass(S.dash.el, 'on', !me.tired && !!me.dashing);
  }

  return {
    update,
    /** 次の update で作り直す（エリアの読み込み・職業の変更） */
    refresh() { builtKey = ''; },
  };
}
