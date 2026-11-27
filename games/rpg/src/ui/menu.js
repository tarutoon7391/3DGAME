// タイトル → ステージ選択 の2画面（この先の職業選択は ui/lobby.js）
// 見た目は「黒鉄と古金」（ui/theme.css）。背景は描いた風景（ui/art.js）、ロゴは canvas（ui/title_logo.js）、あそびかたの表は ui/title_help.js
// タイトルには、ゆっくり流れる霧・舞い上がる火の粉・魔窟の光の揺らぎ（CSS の transform / opacity の小さなアニメ）を重ねる
// PC とスマホ（横持ち）で配置を変える。スタイルは src/ui/menu.css
// 撮影ツール・game.js が使うもの（変えない）：openTitleMenu・openStageSelect・closeMenu、data-act（play・cont・help・close・back）、カードの data-i
import { headerHtml } from './common.js';
import { THEMES, sceneCanvas, copyCanvas, backdropEl, backdropSize, scenePoint } from './art.js';
import { rng } from './art_kit.js';
import { TITLE_CAVE } from './art_title.js';
import { logoCanvas } from './title_logo.js';
import { helpBodyHtml } from './title_help.js';
import { esc } from '../util.js';

let current = null;
let cleanup = null;

/** いま出ているメニュー画面（と、その上の重ね物）を閉じる */
export function closeMenu() {
  cleanup?.();
  cleanup = null;
  current?.remove();
  current = null;
  document.body.classList.remove('rpg-menu-on');
}

function open(cls, html) {
  closeMenu();
  const el = document.createElement('div');
  el.className = `rpg-scr ${cls}`;
  el.innerHTML = html;
  document.body.appendChild(el);
  document.body.classList.add('rpg-menu-on');
  current = el;
  return el;
}

/** 前のドット文字の名残（lobby.js が import している）。data-px="文字" の所に、ふつうの文字を入れるだけ */
export function fillPixelText(root) {
  for (const n of root.querySelectorAll('[data-px]')) if (!n.textContent) n.textContent = n.dataset.px;
}

/** 見出しの帯は ui/common.js（職業選択と共通）。前からの名前でも使えるように、ここからも出す */
export { headerHtml };

// ---------------- タイトル ----------------
/** 舞い上がる火の粉（種つきの乱数で毎回同じ並び。負の遅れで、止めて撮っても途中の位置に見える） */
function embersHtml(n) {
  const r = rng(4242);
  let s = '';
  for (let i = 0; i < n; i++) {
    // 半分は魔窟のあたり（右）から、残りは画面の下の方から
    const nearCave = i % 2 === 0;
    const x = nearCave ? 62 + r() * 24 : 4 + r() * 92;
    const b = nearCave ? 8 + r() * 26 : r() * 30;
    const t = 7 + r() * 8;
    s += `<i style="left:${x.toFixed(1)}%;bottom:${b.toFixed(1)}%;--s:${(2 + r() * 4).toFixed(1)}px;--t:${t.toFixed(1)}s;--d:${(-r() * t).toFixed(2)}s;--dx:${(-60 + r() * 120).toFixed(0)}px;--rise:${(-260 - r() * 420).toFixed(0)}px"></i>`;
  }
  return s;
}

/** 魔窟の光の揺らぎを、絵の魔窟の上に置く（背景の canvas は画面を覆うように拡大されている） */
function placeCave(el, bw, bh) {
  const cave = el.querySelector('.ttl-cave');
  if (!cave) return;
  const vw = el.clientWidth || window.innerWidth;
  const vh = el.clientHeight || window.innerHeight;
  const k = Math.max(vw / bw, vh / bh);
  const p = scenePoint('title', bw, bh, TITLE_CAVE.x, TITLE_CAVE.y);
  const x = p.x * k + (vw - bw * k) / 2;
  const y = p.y * k + (vh - bh * k) / 2;
  const size = 560 * p.s * k;
  cave.style.cssText = `left:${(x - size / 2).toFixed(1)}px;top:${(y - size * 0.42).toFixed(1)}px;width:${size.toFixed(1)}px;height:${(size * 0.78).toFixed(1)}px`;
}

/**
 * タイトル画面
 * @param {object} o { subtitle, onPlay(), onContinue?(), continueLabel, controls（操作説明の文） }
 */
export function openTitleMenu({ subtitle, onPlay, onContinue, continueLabel, controls }) {
  const small = window.innerHeight <= 520;
  const el = open('rpg-title', `
    <div class="ttl-fx" aria-hidden="true">
      <div class="ttl-cave"></div>
      <div class="ttl-fog f1"></div><div class="ttl-fog f2"></div><div class="ttl-fog f3"></div>
      <div class="ttl-embers">${embersHtml(small ? 16 : 30)}</div>
    </div>
    <div class="ttl-shade" aria-hidden="true"></div>
    <div class="ttl-body">
      <header class="ttl-logo">
        <div class="ttl-over"><i></i><span>3D ACTION RPG</span><i></i></div>
        <h1 class="ttl-name"></h1>
        <div class="ttl-en">${esc(THEMES.title.en)}</div>
        <div class="ttl-rule" aria-hidden="true"></div>
        <p class="ttl-catch">育成も収集もない、ボス討伐アクション</p>
      </header>
      <nav class="ttl-menu">
        ${onContinue ? `<button type="button" class="rpg-b rpg-b-sub ttl-b ttl-b-cont" data-act="cont"><span>つづきから</span><small>${esc(continueLabel)}</small></button>` : ''}
        <button type="button" class="rpg-b rpg-b-main ttl-b ttl-b-main" data-act="play">ステージをえらぶ</button>
        <button type="button" class="rpg-b rpg-b-sub ttl-b" data-act="help">あそびかた</button>
        <a class="rpg-b rpg-b-plain no-orn ttl-b ttl-b-hub" href="/">ハブへ戻る</a>
      </nav>
    </div>
    <div class="rpg-help" hidden>
      <div class="rpg-sheet ttl-help" role="dialog" aria-label="あそびかた">
        <div class="ttl-help-head"><span class="ui-over">HOW TO PLAY</span><h3 class="ui-title">あそびかた</h3></div>
        <div class="ui-rule"></div>
        ${helpBodyHtml(controls)}
        <button type="button" class="rpg-b rpg-b-main ttl-help-close" data-act="close">とじる</button>
      </div>
    </div>`);
  // 背景の絵（画面の最初の子）とロゴ
  const { w: bw, h: bh } = backdropSize();
  el.prepend(backdropEl('title', { veil: false }));
  const size = small ? Math.round(Math.min(80, window.innerWidth * 0.085)) : Math.round(Math.min(184, window.innerWidth * 0.095, window.innerHeight * 0.17));
  el.querySelector('.ttl-name').appendChild(logoCanvas(subtitle || THEMES.title.name, size));
  placeCave(el, bw, bh);
  const onResize = () => placeCave(el, bw, bh);
  window.addEventListener('resize', onResize);
  cleanup = () => window.removeEventListener('resize', onResize);

  const help = el.querySelector('.rpg-help');
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'play') onPlay();
    else if (act === 'cont') { closeMenu(); onContinue(); }
    else if (act === 'help') {
      help.hidden = false;
      el.classList.add('help-on');
    } else if (act === 'close' || e.target === help) {
      help.hidden = true;
      el.classList.remove('help-on');
    }
  });
}

// ---------------- ステージ選択 ----------------
/** ステージ選択の背景：タイトルの絵を小さく縮めて引き伸ばす（ぼけて落ち着いた背景になる。CSS の blur は使わない） */
function stageBackdrop() {
  const el = document.createElement('div');
  el.className = 'rpg-bg stg-bg';
  const { w, h } = backdropSize();
  const src = sceneCanvas('title', w, h);
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = Math.max(60, Math.round((240 * h) / w));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  el.appendChild(c);
  const v = document.createElement('div');
  v.className = 'rpg-bg-veil stg-veil';
  el.appendChild(v);
  return el;
}

/**
 * ステージ選択
 * @param {object} o { courses: [{ key, label, name, desc, multi, record }], onPick(course), onBack() }
 *   record：{ clears, best }（best は表示用の文字）
 */
export function openStageSelect({ courses, onPick, onBack }) {
  const cards = courses.map((c, i) => {
    const T = THEMES[c.key] || THEMES.title;
    const rec = c.record.clears
      ? `<span class="stg-rec ok"><b aria-hidden="true">★</b>クリア <span class="ui-num">${c.record.clears}</span>回<i></i>ベスト <span class="ui-num">${esc(c.record.best)}</span></span>`
      : '<span class="stg-rec">未クリア</span>';
    return `<button type="button" class="rpg-stage stg-card" data-i="${i}" style="--acc:${T.accent}">
      <span class="stg-art"></span>
      <span class="stg-no"><span class="stg-en">STAGE ${String(i + 1).padStart(2, '0')}</span><span class="stg-lbl">${esc(c.label)}</span></span>
      <span class="stg-body">
        <span class="stg-name">${esc(c.name)}</span>
        <span class="stg-desc">${esc(c.desc)}</span>
        <span class="stg-foot"><span class="stg-tag ${c.multi ? 'multi' : 'solo'}">${c.multi ? '1〜8人' : 'ひとり'}</span>${rec}</span>
      </span>
    </button>`;
  }).join('');
  const el = open('rpg-stages', `
    ${headerHtml('ステージをえらぶ', 'タイトル', { over: 'SELECT STAGE' })}
    <main class="stg-grid">${cards}</main>`);
  el.prepend(stageBackdrop());
  // カードの絵：最初のカードの絵の枠に合わせた大きさで描く（同じ大きさはキャッシュされる）
  // 12 枚の絵はどれも違うので、まとめて描くと開いた瞬間に固まる。1枚目だけすぐ描き、残りは1枚ずつ次のタスクで描く
  const arts = el.querySelectorAll('.stg-art');
  const box = arts[0]?.getBoundingClientRect();
  if (box) {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(64, Math.round((box.width * dpr) / 16) * 16);
    const h = Math.max(64, Math.round((box.height * dpr) / 16) * 16);
    let i = 0;
    const next = () => {
      if (current !== el || i >= arts.length) return; // 描き終わる前に画面を閉じたらやめる
      arts[i].appendChild(copyCanvas(sceneCanvas(courses[i].key, w, h)));
      i++;
      if (i < arts.length) setTimeout(next, 0);
    };
    next();
  }
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="back"]')) return onBack();
    const card = e.target.closest('[data-i]');
    if (card) onPick(courses[Number(card.dataset.i)]);
  });
}
