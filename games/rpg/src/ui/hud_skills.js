// HUD 左下：スキル欄（Q・E・C・R・Space・Shift）
// ・枠の真ん中に技の紋章（ui/hud_icons.js のインライン SVG。金の単色）、下に短い名前（1行。長い名前は横に詰める）
// ・枠の地の色と下の細い線は技の系統（攻撃＝朱・守り＝藍・移動＝若草・回復と仲間の強化＝翠・自分の強化＝金・弱体＝紫）
// ・クールダウン：残りの分を暗い扇形で覆い、境目に金の針。時計回りに減っていく（conic-gradient＋@property --hud-a）。
//   秒数は真ん中に大きく。使える間は秒数を出さない。使えるようになった瞬間に枠が金に光る
// ・R（必殺）は丸い枠で、ゲージは縁の輪。下の札に溜まり具合（%）／発動可／使用済
// ・回復・強化の技には、いま撃ったら届く人数の札（枠の右上の内側。人の印＋数字。回復は緑・強化は金）
// DOM は職業が変わったときだけ作り直し、0.1 秒ごとに値が変わったところだけ書く
import { GAUGE } from '../data/jobs.js';
import { esc } from '../util.js';
import { supportCount } from './supportinfo.js';
import { jobLooks, iconSvg } from './hud_icons.js';
import { el, setText, setStyle, setClass, setShown, deg } from './hud_util.js';

const NAME_W = { sk: 70, ult: 66, mv: 58 }; // 名前を置ける幅（px）
const NAME_PX = 12; // 名前の字の大きさ（長い名前は 11px）
const WHO_SVG = iconSvg('who');

/**
 * 名前を1行に収める：かっこの補足は外し、「／」で2つ並んだ名前は前だけ。それでも幅を超える名前は字を小さく・横に詰める
 * @returns {{ s: string, px: number, k: number }} 文字・字の大きさ・横の倍率
 */
export function fitName(name, w) {
  let s = String(name || '').replace(/（[^）]*）/g, '').trim();
  if (s.includes('／')) s = s.split('／')[0];
  let u = 0;
  for (const ch of s) u += ch.charCodeAt(0) < 0x2000 ? 0.56 : 1; // 半角は全角の約半分の幅
  const px = u * NAME_PX > w * 1.1 ? 11 : NAME_PX;
  const k = Math.max(0.62, Math.min(1, w / Math.max(1, u * px)));
  return { s, px, k: +k.toFixed(2) };
}

function nameHtml(name, w) {
  const f = fitName(name, w);
  const st = [f.px !== NAME_PX ? `font-size:${f.px}px` : '', f.k < 1 ? `--k:${f.k}` : ''].filter(Boolean).join(';');
  return `<b class="hud-sk-name"${st ? ` style="${st}"` : ''}>${esc(f.s)}</b>`;
}

/** 回復・強化の人数の札をスキルの枠に映す（札の中身＝人の印と数字は最初の1回だけ作る） */
export function showBadge(node, game, me, sk) {
  const c = supportCount(game, me, sk);
  setShown(node, !!c, 'flex');
  if (!c) return;
  if (!node.__n) {
    node.innerHTML = `${WHO_SVG}<b class="ui-num"></b>`;
    node.__n = node.querySelector('b');
  }
  setText(node.__n, String(c.n));
  setClass(node, 'heal', c.type === 'heal');
  setClass(node, 'buff', c.type === 'buff');
}

export function createSkills(root, game) {
  const bar = el('rpg-skills hud-skills', root);
  let builtKey = '';
  let S = {}; // k → 枠の部品

  /** Q・E・C の枠（L：紋章と系統。同じ職業の中で紋章は重ならない） */
  function cdSlot(k, label, sk, L) {
    return `<div class="hud-sk t-${L.type}" data-k="${k}"><i class="ui-key hud-key">${label}</i>
      <span class="hud-ico">${iconSvg(L.icon)}</span>${nameHtml(sk.name, NAME_W.sk)}
      <div class="hud-sk-cd"><i class="hud-hand"></i><b class="ui-num"></b></div><em class="rpg-who"></em></div>`;
  }

  function build(me, key) {
    builtKey = key;
    const J = me.job;
    const L = jobLooks(J);
    const R = L.r;
    bar.innerHTML = `${cdSlot('q', 'Q', J.q, L.q)}${cdSlot('e', 'E', J.e, L.e)}${J.c ? cdSlot('c', 'C', J.c, L.c) : ''}
      <div class="hud-sk hud-ult t-${R.type}" data-k="r"><i class="hud-ring"></i><i class="hud-core"></i><i class="ui-key hud-key">R</i>
        <span class="hud-ico">${iconSvg(R.icon)}</span>${nameHtml(J.r.name, NAME_W.ult)}<small class="hud-ult-tag ui-num"></small><em class="rpg-who"></em></div>
      <div class="hud-sk hud-mv" data-k="dodge"><i class="ui-key hud-key">Space</i><span class="hud-ico">${iconSvg('dodge')}</span>${nameHtml('回避', NAME_W.mv)}</div>
      <div class="hud-sk hud-mv" data-k="dash"><i class="ui-key hud-key">Shift</i><span class="hud-ico">${iconSvg('dash')}</span>${nameHtml('ダッシュ', NAME_W.mv)}</div>`;
    S = {};
    for (const node of bar.querySelectorAll('.hud-sk')) {
      const k = node.dataset.k;
      S[k] = { el: node, cd: node.querySelector('.hud-sk-cd'), num: node.querySelector('.hud-sk-cd b'), tag: node.querySelector('.hud-ult-tag'), badge: node.querySelector('.rpg-who'), prev: 0, max: 0 };
      // 使えるようになった瞬間の光（アニメが終わったら外す）
      node.addEventListener('animationend', (e) => { if (e.animationName === 'hud-flash') node.classList.remove('flash'); });
    }
  }

  function update(me) {
    const J = me.job;
    const key = `${me.jobId}|${J.q.name}|${J.e.name}|${J.c?.name || ''}|${J.r.name}|${J.cdMul || 1}`;
    if (key !== builtKey) build(me, key);
    const mul = J.cdMul || 1;
    // Q・E・C：クールダウン（暗い扇が時計回りに減る。秒数は 10 秒からは整数）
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
    // R：必殺ゲージ（縁の輪）と下の札
    const r = S.r;
    const used = !!(J.r.oncePerRun && game.state.progress.usedOnce?.[J.r.id]);
    const g = Math.max(0, Math.min(GAUGE.max, me.gauge || 0));
    const full = !used && g >= GAUGE.max;
    if (full && !r.full) r.el.classList.add('flash');
    r.full = full;
    setClass(r.el, 'used', used);
    setClass(r.el, 'ready', full);
    setStyle(r.el, '--hud-g', deg(used ? 0 : g / GAUGE.max));
    setText(r.tag, used ? '使用済' : full ? '発動可' : `${Math.floor(g)}%`);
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
