// 職業の選択欄（準備画面・全滅時の選び直しで共通）
// ロールごとのタブ（アタッカー・ガンナー・タンク…）に分け、黒鉄の札（名前と役割）を並べる。選んだ職業の詳しい説明は別の欄にまとめて出す
// 協力プレイでは others（ほかの人の職業）を渡すと、選べない職業（同じ職業・ロールの人数オーバー）を暗くし、タブに人数を出す
// 見た目は ui/lobby.css（キーの札 .ui-key などの共通部品は ui/theme.css）
import { JOBS, JOB_ORDER } from '../data/jobs.js';
import { ROLES, ROLE_INFO } from '../data/roles.js';
import { pickBlock, roleCap, roleCounts } from '../data/partyrules.js';
import { esc } from '../util.js';

/** タブの並び（ロール）と、スマホで出す短い名前 */
export const ROLE_TABS = ['attacker', 'gunner', 'tank', 'healer', 'buffer', 'debuffer', 'unique'];
const SHORT = { attacker: '近接', gunner: '遠距離', tank: '盾', healer: '回復', buffer: '強化', debuffer: '弱体', unique: '特殊' };
/** ロールの英字（3D の舞台の後ろと、一覧の下の余りの紋章に薄く敷く飾り） */
const ROLE_EN = { attacker: 'Attacker', gunner: 'Gunner', tank: 'Tank', healer: 'Healer', buffer: 'Buffer', debuffer: 'Debuffer', unique: 'Unique' };
/** ロールの一言（docs/balance/roles.md の定義） */
const ROLE_NOTE = {
  attacker: '近接の通常攻撃で火力を出す',
  gunner: '飛び道具・魔法・設置物で、離れて火力を出す',
  tank: '被ダメージ軽減・挑発・高い HP で前に立つ',
  healer: '仲間の HP の回復・バリア・蘇生が主な仕事',
  buffer: '仲間の攻撃力・移動・ゲージ・クールダウンを上げる',
  debuffer: 'ボスを鈍らせる・もろくする・弾幕を弱める',
  unique: 'ランダム性や特殊な仕組みが主役の、型にはまらない職業',
};
const BY_ROLE = Object.fromEntries(ROLE_TABS.map((r) => [r, JOB_ORDER.filter((id) => ROLES[id] === r)]));
// ステータスのバーの目盛り（全職業の中の最大）
const HP_MAX = Math.max(...JOB_ORDER.map((id) => JOBS[id].stats.hp));
const SPEED_MAX = Math.max(...JOB_ORDER.map((id) => JOBS[id].stats.speed));
const pct = (v, max) => Math.max(4, Math.min(100, Math.round((v / max) * 100)));

/** その職業が何番目のタブにあるか */
export function tabOf(job) {
  return Math.max(0, ROLE_TABS.indexOf(ROLES[job]));
}

/** 選択欄の HTML。data-tab（タブ）と data-job（カード）を押すと切り替わる */
export function jobGridHtml(selected, tab, others = null) {
  const p = jobGridParts(selected, tab, others);
  return `${p.tabs}<div class="rpg-jobgrid-wrap">${p.grid}</div>${p.note}${p.info}`;
}

/**
 * 選択欄をタブ・カード・説明に分けて返す（職業選択画面では左右に分けて置く）
 * others：協力プレイのとき、ほかの人の職業 id の配列（null ならひとり用で制限なし）
 * 返す物：tabs（ロールのタブ）・grid（カードと、その下の余りに敷くロールの紋章）・note（ロールの一言と協力プレイの制限）・
 *         head（職業名・ロール・ステータス）・skills（技と特性）・info（head と skills をまとめた説明の欄）・
 *         deco（3D の舞台の後ろの飾り：ひし形の枠とロールの英字）
 * grid は縦に並ぶ欄（.rpg-jobgrid-wrap）に入れる。職業の少ないロールで欄が余ると、紋章（.rpg-jobgrid-fill）が余りを埋める（lobby.css）
 */
export function jobGridParts(selected, tab, others = null) {
  const role = ROLE_TABS[tab] || ROLE_TABS[0];
  const list = BY_ROLE[role];
  const J = JOBS[selected];
  const counts = others ? roleCounts([...others, selected]) : null;
  const tabBtns = ROLE_TABS.map((r, i) => {
    const info = ROLE_INFO[r];
    const n = counts
      ? `<small class="rpg-tab-n ${(counts[r] || 0) >= roleCap(r) ? 'full' : ''}">${counts[r] || 0}/${roleCap(r)}</small>`
      : `<small class="rpg-tab-k">${BY_ROLE[r].length}</small>`;
    return `<button type="button" class="rpg-tab ${i === tab ? 'on' : ''}" data-tab="${i}" style="--rc:${info.color}"><b>${SHORT[r]}</b><span>${esc(info.name)}</span>${n}</button>`;
  }).join('');
  const cards = list.map((id) => {
    const C = JOBS[id];
    const block = others && id !== selected ? pickBlock(id, others) : null;
    return `<button type="button" class="rpg-jobc ${id === selected ? 'sel' : ''} ${block ? 'off' : ''}" data-job="${id}" ${block ? `data-block="${esc(block)}"` : ''} style="--c:${C.color}">
      <b>${esc(C.name)}</b><span>${block ? `<i class="rpg-jobc-x" aria-hidden="true"></i>${esc(block)}` : esc(C.role)}</span></button>`;
  }).join('');
  const R = ROLE_INFO[role];
  // 余りに敷く紋章：二重のひし形・ロールの英字・職業の数（余りが小さいときは CSS で出さない）
  const fill = `<div class="rpg-jobgrid-fill" aria-hidden="true" style="--c:${R.color}"><i></i><i></i><b>${ROLE_EN[role]}</b><span class="ui-over">${list.length} Classes</span></div>`;
  const note = `<div class="rpg-rolenote" style="--rc:${R.color}"><b>${esc(R.name)}</b><span>${esc(ROLE_NOTE[role])}</span></div>${others
    ? '<div class="rpg-rule">協力プレイの制限：同じ職業は1人まで・タンクは1人まで・ほかのロールは2人まで</div>' : ''}`;
  const head = jobHeadHtml(selected);
  const skills = jobSkillsHtml(selected);
  const deco = `<div class="rpg-pv-deco" aria-hidden="true"><i></i><i></i><b>${ROLE_EN[ROLES[selected]] || ''}</b></div>`;
  return {
    tabs: `<div class="rpg-tabs">${tabBtns}</div>`,
    grid: `<div class="rpg-jobgrid">${cards}</div>${fill}`,
    note,
    head,
    skills,
    deco,
    info: `<div class="rpg-jobinfo" style="--c:${J.color}">${head}${skills}</div>`,
  };
}

/** 職業名（明朝・大きく）・ロール・特性（準備画面の PC だけここに出す）・ステータス（HP・攻撃力・移動・攻撃の型） */
export function jobHeadHtml(id) {
  const J = JOBS[id];
  const R = ROLE_INFO[ROLES[id]];
  const no = String(JOB_ORDER.indexOf(id) + 1).padStart(3, '0');
  const melee = J.basic.type === 'melee';
  return `<div class="rpg-jh" style="--c:${J.color}">
    <span class="ui-over rpg-jh-no">Class No.${no}</span>
    <h3 class="ui-title rpg-jh-name" style="--nl:${[...J.name].length}">${esc(J.name)}</h3>
    <div class="rpg-jh-role"><i class="rpg-rolechip" style="--rc:${R.color}">${esc(R.name)}</i><span>${esc(J.role)}</span></div>
    <p class="rpg-jh-trait"><span>特性</span>${esc(J.trait)}</p>
    <dl class="rpg-stats">
      <div><dt>HP</dt><dd><i class="rpg-bar hp"><i style="width:${pct(J.stats.hp, HP_MAX)}%"></i></i><b class="ui-num">${J.stats.hp}</b></dd></div>
      <div><dt>攻撃力</dt><dd><b class="ui-num">${J.stats.atk}</b></dd></div>
      <div><dt>移動</dt><dd><i class="rpg-bar sp"><i style="width:${pct(J.stats.speed, SPEED_MAX)}%"></i></i><b class="ui-num">${J.stats.speed.toFixed(1)}</b></dd></div>
      <div><dt>攻撃</dt><dd><span class="rpg-atype ${melee ? 'melee' : 'shot'}">${melee ? '近接' : '飛び道具'}</span></dd></div>
    </dl>
  </div>`;
}

/** 技（Q・E・C・R）と特性（準備画面の PC では特性は職業名の下に出すので、こちらは隠す） */
export function jobSkillsHtml(id) {
  const J = JOBS[id];
  const row = (key, s, ult = false) => (s
    ? `<li class="rpg-sk ${ult ? 'ult' : ''}"><i class="ui-key">${key}</i><div><b>${esc(s.name)}${ult ? '<em>必殺</em>' : ''}</b><p>${esc(s.desc)}</p></div></li>`
    : '');
  return `<div class="rpg-jskills">
    <ul class="rpg-sklist">${row('Q', J.q)}${row('E', J.e)}${row('C', J.c)}${row('R', J.r, true)}</ul>
    <div class="rpg-trait"><span>特性</span><p>${esc(J.trait)}</p></div>
  </div>`;
}
