// 設定（右上の ⚙ ボタン。タイトル・メニュー・遊んでいる間ずっと出ている）
// 音量（全体・BGM・効果音）とミュート、視点の感度（マウス／タッチ）、画質（きれい／軽い）をまとめて変えられる。セーブの settings.opts に残す
// 見た目は ui/system.css（黒鉄と古金。共通の部品は ui/theme.css）。開いている間は body.sys-set-on（帯・トーストを隠す）
// ポーズ・リザルトの自前の表示（ui/sys_overlay.js）もここで1回だけ始める（ポーズの「設定」からこの画面を開く）
import { initUI } from '/shared/ui.js';
import { VIEW } from '../data/view.js';
import { QUALITY, setQuality } from '../quality.js';
import { guard } from '../guard.js';
import { initSysOverlay } from './sys_overlay.js';

// 画質（opts.quality）はここに入れない：「初期値に戻す」で画質は変えないため（Object.assign で上書きされず、そのまま残る）
export const DEFAULT_OPTS = { master: 0.8, bgm: 0.7, se: 0.8, mute: false, sens: 1, touchSens: 1 };

/** 歯車のアイコン（インライン SVG。歯 8 枚・真ん中に穴）。起動時に1回だけ作る */
const GEAR_SVG = (() => {
  const n = 8;
  const ro = 10.8; // 歯の先
  const ri = 8.1; // 歯の根もと
  const hole = 3.3;
  const step = (Math.PI * 2) / n;
  const P = (r, a) => `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = i * step - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${P(ri, a - step * 0.27)}L${P(ro, a - step * 0.14)}L${P(ro, a + step * 0.14)}L${P(ri, a + step * 0.27)}`;
    d += `A${ri} ${ri} 0 0 1 ${P(ri, a + step * 0.73)}`; // 次の歯まで根もとの円に沿う
  }
  d += `ZM${12 + hole} 12A${hole} ${hole} 0 1 0 ${12 - hole} 12A${hole} ${hole} 0 1 0 ${12 + hole} 12Z`;
  return `<svg class="rpg-gear-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="rpg-gear-gold" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fbefc8"/><stop offset=".55" stop-color="#d9b86e"/><stop offset="1" stop-color="#9c7536"/></linearGradient></defs>
    <path d="${d}" fill="url(#rpg-gear-gold)" fill-rule="evenodd" stroke="#1a1208" stroke-width=".6"/></svg>`;
})();
/** ミュート中の印（歯車の右下に出す、音を消したスピーカー） */
const MUTE_SVG = `<span class="rpg-gear-mute" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-4.5v15L7 15H3z" fill="currentColor"/>
  <path d="M15.5 9l6 6M21.5 9l-6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg></span>`;

const SENS_KEYS = new Set(['sens', 'touchSens']);
const pct = (v) => `${Math.round(v * 100)}%`;
const times = (v) => `×${(+v).toFixed(1)}`;
/** つまみの位置（0〜1）。CSS の --f に入れて、つまみの左側を金で塗る */
const frac = (v, min, max) => Math.max(0, Math.min(1, (v - min) / (max - min))).toFixed(3);

/**
 * @param {object} o
 *   settings：セーブの settings（opts を読み書き）, save()：保存
 *   sound：src/sound.js（setVolume）, touch：スマホ操作か
 *   onOpen()：開いたとき（遊んでいる間ならポーズする）
 */
export function createSettings({ settings, save, sound, touch, onOpen }) {
  const opts = { ...DEFAULT_OPTS, ...(settings.opts || {}) };
  let open = false;
  // shared の常設の札（右上の「← ハブへ戻る」リンク .g3-home）を起動時に作っておく。
  // 遊び始め（game.js の begin）でこれを「← タイトルへ」に書き換えるので、それより前に無いと書き換わらない
  initUI();

  // 起動時・リセットからも呼ぶ。画質（setQuality）はここでは変えない（起動時の反映は game.js の initQuality が済ませている）
  function apply(later = false) {
    sound.setVolume({ master: opts.master, bgm: opts.bgm, se: opts.se, mute: opts.mute }, { later });
    VIEW.sensMul = opts.sens; // camera.js がマウスの動きに掛ける
    VIEW.touchSensMul = opts.touchSens; // ui/touch.js が視点ドラッグに掛ける
    gear.classList.toggle('muted', opts.mute);
    gear.title = opts.mute ? '設定（いまはミュート中）' : '設定（音量・感度・画質）';
  }
  function store() {
    settings.opts = { ...opts };
    save();
  }

  const gear = document.createElement('button');
  gear.type = 'button';
  gear.className = 'rpg-gear';
  gear.setAttribute('aria-label', '設定');
  gear.innerHTML = GEAR_SVG + MUTE_SVG;
  document.body.appendChild(gear);

  const panel = document.createElement('div');
  panel.className = 'rpg-settings';
  panel.hidden = true;
  document.body.appendChild(panel);

  const keyCap = (k) => (touch ? '' : `<span class="ui-key">${k}</span>`);
  const slider = (key, label, min, max, step, fmt, off = false) => `
    <label class="rpg-set-row"><span class="rpg-set-lbl">${label}</span>
      <input type="range" class="rpg-range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${opts[key]}" style="--f:${frac(opts[key], min, max)}"${off ? ' disabled' : ''}>
      <b class="rpg-set-val ui-num" data-v="${key}">${fmt(opts[key])}</b></label>`;
  const vol = (key, label) => slider(key, label, 0, 1, 0.05, pct, opts.mute);

  /** 画質の切り替え。表示は QUALITY.level を読む（URL の ?q= で決まっているときは押せない） */
  function qualityHtml() {
    const lv = QUALITY.level;
    const lock = QUALITY.fromUrl;
    const btn = (q, name, latin) => `<button type="button" class="rpg-seg-b${lv === q ? ' on' : ''}" data-act="quality" data-q="${q}" role="radio" aria-checked="${lv === q}"${lock ? ' disabled' : ''}>${name}<small>${latin}</small></button>`;
    const note = lv === 'low' ? '軽い：影や光の演出を減らして動きを軽くする' : 'きれい：光と影の演出をすべて使う。重いときは「軽い」に';
    return `<div class="rpg-set-row rpg-set-q"><span class="rpg-set-lbl">画質</span>
        <div class="rpg-seg${lock ? ' locked' : ''}" role="radiogroup" aria-label="画質">${btn('high', 'きれい', 'High')}${btn('low', '軽い', 'Low')}</div></div>
      <p class="rpg-set-note">${lock ? '<b class="rpg-set-lock">URL（?q=）で固定中</b>' : ''}${note}</p>`;
  }

  function render() {
    panel.innerHTML = `<div class="rpg-set-box" role="dialog" aria-modal="true" aria-label="設定">
      <div class="rpg-set-head">
        <div class="rpg-set-ttl"><span class="ui-over">Options</span><h2 class="ui-title">設定</h2></div>
        <button type="button" class="rpg-set-x" data-act="close" aria-label="閉じる" title="閉じる">✕</button>
      </div>
      <div class="ui-rule"></div>
      <div class="rpg-set-body">
        <section class="rpg-set-grp">
          <h3 class="rpg-set-sec">音量</h3>
          <label class="rpg-set-row rpg-set-mute"><span class="rpg-set-lbl">音を鳴らす</span>
            <span class="rpg-set-ctl"><button type="button" class="rpg-switch${opts.mute ? '' : ' on'}" data-act="mute" role="switch" aria-checked="${!opts.mute}" aria-label="音を鳴らす"><i></i></button>
              ${opts.mute ? '<em>消音中</em>' : ''}${touch ? '' : `<span class="rpg-set-keyhint">${keyCap('M')}で切り替え</span>`}</span></label>
          ${vol('master', '全体')}
          ${vol('bgm', 'BGM')}
          ${vol('se', '効果音')}
        </section>
        <section class="rpg-set-grp">
          <h3 class="rpg-set-sec">操作と画面</h3>
          ${touch ? slider('touchSens', '視点の感度<small>タッチ</small>', 0.3, 3, 0.1, times) : slider('sens', '視点の感度<small>マウス</small>', 0.3, 3, 0.1, times)}
          ${qualityHtml()}
        </section>
      </div>
      <div class="rpg-set-foot">
        <button type="button" class="rpg-b rpg-b-plain" data-act="reset">初期値に戻す</button>
        ${touch ? '' : `<span class="rpg-set-hint">${keyCap('Esc')}で閉じる</span>`}
        <button type="button" class="rpg-b rpg-b-main" data-act="close">閉じる</button>
      </div>
    </div>`;
  }

  function show() {
    if (open) return;
    open = true;
    render();
    panel.hidden = false;
    document.body.classList.add('sys-set-on');
    onOpen?.();
  }
  function hide() {
    if (!open) return;
    // 試し聞きを待っている途中で閉じたら、すぐ反映する
    if (testTimer) {
      clearTimeout(testTimer);
      testTimer = 0;
      if (testBgm) sound.refreshBgm();
      testBgm = testSe = false;
    }
    open = false;
    panel.hidden = true;
    document.body.classList.remove('sys-set-on');
  }

  gear.addEventListener('click', (e) => {
    e.stopPropagation();
    open ? hide() : show();
  });
  // 音量のつまみ：動かしている間は鳴らさず、0.5 秒止まったら BGM を新しい音量で鳴らし直し、効果音を試しに鳴らす
  let testTimer = 0;
  let testBgm = false;
  let testSe = false;
  panel.addEventListener('input', (e) => {
    const t = e.target;
    const k = t.dataset?.k;
    if (!k) return;
    opts[k] = Number(t.value);
    t.style.setProperty('--f', frac(opts[k], Number(t.min), Number(t.max)));
    const v = panel.querySelector(`[data-v="${k}"]`);
    if (v) v.textContent = SENS_KEYS.has(k) ? times(opts[k]) : pct(opts[k]);
    apply(true);
    if (k === 'bgm' || k === 'master') testBgm = true;
    if (k === 'se' || k === 'master') testSe = true;
    if (!testBgm && !testSe) return;
    clearTimeout(testTimer);
    testTimer = setTimeout(() => {
      testTimer = 0;
      if (testBgm) sound.refreshBgm();
      if (testSe) sound.se('hit'); // 効果音の大きさを試し聞き
      testBgm = testSe = false;
    }, 500);
  });
  panel.addEventListener('change', () => store()); // つまみを離したときに保存
  /** 描き直したあと、押したボタンにフォーカスを戻す（キーボードで続けて操作できるように） */
  const refocus = (sel) => panel.querySelector(sel)?.focus({ preventScroll: true });
  panel.addEventListener('click', (e) => {
    if (e.target === panel) return hide(); // 外側を押したら閉じる
    const btn = e.target.closest('[data-act]');
    const act = btn?.dataset.act;
    if (act === 'close') hide();
    else if (act === 'mute') {
      opts.mute = !opts.mute;
      apply();
      store();
      render();
      refocus('[data-act="mute"]');
    } else if (act === 'reset') {
      Object.assign(opts, DEFAULT_OPTS); // opts.quality は DEFAULT_OPTS に無いので変わらない
      apply();
      store();
      render();
      refocus('[data-act="reset"]');
    } else if (act === 'quality') pickQuality(btn.dataset.q);
  });
  /** 画質を変える：人が押したときだけ setQuality を呼び、opts.quality に保存する */
  function pickQuality(q) {
    if (QUALITY.fromUrl || !q || q === QUALITY.level) return;
    opts.quality = q;
    store();
    guard('画質の切り替え', () => setQuality(q)); // 受け取り側（各担当の onQualityChange）でエラーが出ても設定画面は止めない
    render();
    refocus(`[data-q="${q}"]`);
  }
  // Esc で閉じる（ゲームの Esc＝ポーズより先に受け取る）
  window.addEventListener('keydown', (e) => {
    if (open && e.code === 'Escape') {
      e.stopImmediatePropagation();
      hide();
    }
  }, true);

  apply();
  initSysOverlay({ openSettings: show, touch });
  return {
    isOpen: () => open,
    show,
    hide,
    /** M キーなどでミュートを切り替える */
    toggleMute() {
      opts.mute = !opts.mute;
      apply();
      store();
      if (open) render();
      return opts.mute;
    },
  };
}
