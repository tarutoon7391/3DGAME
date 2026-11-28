// スマホ（横持ち）のタッチ操作
// 左：仮想スティック（どこを触ってもそこが中心。いっぱいに倒すとダッシュ）
// 右：ドラッグで視点。ボタン：攻撃（長押しで出し続ける・押したままドラッグで視点も動く）・回避・Q・E・C・R・調べる
//   技のボタンは紋章（ui/hud_icons.js）とキーの字だけ（名前を「…」で切らない。名前は aria-label に）
// 上（⚙ の左）：視点切り替え・全画面・ポーズ（紋章だけの小さな四角）
// shared/input.js（共通の契約）は触らず、ここで「押された」をまとめて game.js の readIntent に渡す
// 見た目は ui/hud.css（「黒鉄と古金」：黒鉄の丸いボタン・金の細い縁。クールダウンは扇形の幕、必殺ゲージは縁の輪）
import { VIEW } from '../data/view.js';
import { GAUGE } from '../data/jobs.js';
import { showBadge } from './hud_skills.js';
import { jobLooks, iconSvg } from './hud_icons.js';
import { setText, setStyle, setClass, deg } from './hud_util.js';

/** タッチ端末か（?touch を付けると PC でもマウスで試せる） */
export function isTouchDevice() {
  if (new URLSearchParams(location.search).has('touch')) return true;
  return matchMedia('(hover: none) and (pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches);
}

const STICK_R = 56; // スティックが動ける半径（px）
const DASH_AT = 0.92; // ここまで倒すとダッシュ
const LOOK_SENS = 1.5; // 視点ドラッグの感度（マウス1px と比べた倍率）

/**
 * @param {object} o { onPause(), onView(), allowMouse }
 */
export function createTouch({ onPause, onView, allowMouse = false }) {
  document.body.classList.add('rpg-touch-on');
  const root = document.createElement('div');
  root.className = 'rpg-touch';
  root.innerHTML = `
    <div class="rt-look"></div>
    <div class="rt-stick"><div class="rt-base"></div><div class="rt-knob"></div></div>
    <button type="button" class="rt-btn rt-atk" data-k="attack">攻撃</button>
    <button type="button" class="rt-btn rt-dodge" data-k="dodge">回避</button>
    <button type="button" class="rt-btn rt-q" data-k="skillQ"><span class="hud-ico rt-ico"></span><b>Q</b><i></i><em class="rpg-who"></em></button>
    <button type="button" class="rt-btn rt-e" data-k="skillE"><span class="hud-ico rt-ico"></span><b>E</b><i></i><em class="rpg-who"></em></button>
    <button type="button" class="rt-btn rt-c" data-k="skillC"><span class="hud-ico rt-ico"></span><b>C</b><i></i><em class="rpg-who"></em></button>
    <button type="button" class="rt-btn rt-r" data-k="skillR"><u></u><span class="hud-ico rt-ico"></span><b>R</b><i></i><em class="rpg-who"></em></button>
    <button type="button" class="rt-btn rt-f" data-k="interact">調べる</button>
    <div class="rt-top">
      <button type="button" class="rt-mini" data-a="view" aria-label="視点の切り替え" title="視点"><span class="hud-ico">${iconSvg('view')}</span></button>
      ${document.fullscreenEnabled ? `<button type="button" class="rt-mini" data-a="full" aria-label="全画面" title="全画面"><span class="hud-ico">${iconSvg('full')}</span></button>` : ''}
      <button type="button" class="rt-mini" data-a="pause" aria-label="ポーズ" title="ポーズ"><span class="hud-ico">${iconSvg('pause')}</span></button>
    </div>`;
  document.body.appendChild(root);
  const rotate = document.createElement('div');
  rotate.className = 'rpg-rotate';
  rotate.innerHTML = '<i class="hud-phone" aria-hidden="true"></i><div>スマホを<b>横向き</b>にしてください</div>';
  document.body.appendChild(rotate);

  const st = { mx: 0, my: 0, dash: false, attack: false, lookDx: 0, lookDy: 0, pressed: new Set(), held: new Set() }; // held：押している間（盾構え）
  const stick = root.querySelector('.rt-stick');
  const base = root.querySelector('.rt-base');
  const knob = root.querySelector('.rt-knob');
  const btn = (k) => root.querySelector(`[data-k="${k}"]`);
  const ok = (e) => allowMouse || e.pointerType !== 'mouse';

  // ---- スティック（左側のどこからでも始められる） ----
  let stickId = null;
  let cx = 0;
  let cy = 0;
  function stickMove(x, y) {
    let dx = x - cx;
    let dy = y - cy;
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) {
      dx *= STICK_R / len;
      dy *= STICK_R / len;
    }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    st.mx = dx / STICK_R;
    st.my = -dy / STICK_R;
    // 小さな遊び（ほんの少し触れただけでは歩かない）
    if (Math.hypot(st.mx, st.my) < 0.15) st.mx = st.my = 0;
    st.dash = Math.hypot(st.mx, st.my) >= DASH_AT;
    stick.classList.toggle('dash', st.dash);
  }
  function stickEnd() {
    stickId = null;
    st.mx = st.my = 0;
    st.dash = false;
    stick.classList.remove('on', 'dash');
    knob.style.transform = '';
    stick.style.left = stick.style.top = '';
  }

  // ---- 視点（ボタン以外の右側。攻撃ボタンを押したままのドラッグでも動く） ----
  const looks = new Map(); // pointerId → {x, y}
  function lookStart(e) {
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function lookMove(e) {
    const l = looks.get(e.pointerId);
    if (!l) return;
    const k = LOOK_SENS * (VIEW.touchSensMul ?? 1); // 設定画面のタッチ感度（ui/settings.js）
    st.lookDx += (e.clientX - l.x) * k;
    st.lookDy += (e.clientY - l.y) * k;
    l.x = e.clientX;
    l.y = e.clientY;
  }

  // 画面全体（.rt-look）：左側ならスティック、右側なら視点
  const look = root.querySelector('.rt-look');
  look.addEventListener('pointerdown', (e) => {
    if (!ok(e)) return;
    e.preventDefault();
    try { look.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ }
    if (stickId === null && e.clientX < innerWidth * 0.42) {
      stickId = e.pointerId;
      cx = e.clientX;
      cy = e.clientY;
      stick.classList.add('on');
      stick.style.left = `${cx}px`;
      stick.style.top = `${cy}px`;
      stickMove(cx, cy);
    } else lookStart(e);
  });
  look.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) stickMove(e.clientX, e.clientY);
    else lookMove(e);
  });
  const lookUp = (e) => {
    if (e.pointerId === stickId) stickEnd();
    looks.delete(e.pointerId);
  };
  look.addEventListener('pointerup', lookUp);
  look.addEventListener('pointercancel', lookUp);

  // ---- ボタン ----
  for (const el of root.querySelectorAll('.rt-btn')) {
    const k = el.dataset.k;
    el.addEventListener('pointerdown', (e) => {
      if (!ok(e)) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ }
      el.classList.add('down');
      st.pressed.add(k);
      st.held.add(k);
      if (k === 'attack') {
        st.attack = true;
        lookStart(e); // 押したままドラッグで狙いを動かせる
      }
    });
    el.addEventListener('pointermove', (e) => { if (k === 'attack') lookMove(e); });
    const up = (e) => {
      el.classList.remove('down');
      st.held.delete(k);
      if (k === 'attack') {
        st.attack = false;
        looks.delete(e.pointerId);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  for (const el of root.querySelectorAll('.rt-mini')) {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const a = el.dataset.a;
      if (a === 'pause') onPause?.();
      else if (a === 'view') onView?.();
      else if (a === 'full') {
        if (document.fullscreenElement) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
      }
    });
  }
  // ゲーム中に画面がスクロール・拡大しないように
  root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // ボタンの部品（作るのは1回。値は変わったときだけ書く）
  const parts = {};
  for (const k of ['skillQ', 'skillE', 'skillC', 'skillR']) {
    const b = btn(k);
    parts[k] = { el: b, ico: b.querySelector('.rt-ico'), cd: b.querySelector('i'), badge: b.querySelector('.rpg-who'), ring: b.querySelector('u'), sk: null, type: '', prev: 0, max: 0 };
  }
  const dodgeBtn = btn('dodge');
  const interactBtn = btn('interact');
  let slowT = 0; // 人数の札は 0.1 秒ごと
  const KEY = { skillQ: 'q', skillE: 'e', skillC: 'c', skillR: 'r' };

  /** 技が替わったら紋章・系統の色・名前（aria-label）を付け替える（紋章は同じ職業の中で重ならない） */
  function skinBtn(p, sk, J, k) {
    if (p.sk === sk && p.J === J) return;
    p.sk = sk;
    p.J = J;
    const L = jobLooks(J)[k];
    p.ico.innerHTML = iconSvg(L.icon);
    if (p.type) p.el.classList.remove(`t-${p.type}`);
    p.type = L.type;
    p.el.classList.add(`t-${L.type}`);
    p.el.setAttribute('aria-label', sk.name);
  }

  /** Q・E・C のボタン：クールダウンの扇と残り秒数・人数の札 */
  function cdBtn(game, me, slow, k, sk, cd) {
    const p = parts[k];
    skinBtn(p, sk, me.job, KEY[k]);
    if (cd > p.prev + 0.05 || !p.max) p.max = Math.max(cd, sk.cd * (me.job.cdMul || 1), 0.1);
    if (cd > p.max) p.max = cd;
    p.prev = cd;
    const on = cd > 0.04;
    setClass(p.el, 'off', on);
    setClass(p.el, 'cool', on);
    if (on) {
      setStyle(p.cd, '--hud-a', deg(Math.round((1 - cd / p.max) * 60) / 60)); // 6度刻み（書く回数を減らす。間は CSS で滑らかに）
      setText(p.cd, String(Math.ceil(cd)));
    }
    if (slow) showBadge(p.badge, game, me, sk);
  }

  return {
    state: st,
    /** ゲーム中だけ出す（メニュー・会話・ポーズの間は消す） */
    setVisible(v) {
      root.style.display = v ? '' : 'none';
      if (!v) {
        stickEnd();
        looks.clear();
        st.attack = false;
        for (const el of root.querySelectorAll('.rt-btn.down')) el.classList.remove('down');
      }
    },
    /** ボタンにクールダウン・必殺ゲージ・調べられるかを映す（毎フレーム呼ばれるが、DOM は値が変わったときだけ書く） */
    update(game, me) {
      if (!me) return;
      const J = me.job;
      const now = performance.now();
      const slow = now - slowT > 100;
      if (slow) slowT = now;
      cdBtn(game, me, slow, 'skillQ', J.q, me.cd.q);
      cdBtn(game, me, slow, 'skillE', J.e, me.cd.e);
      if (J.c) cdBtn(game, me, slow, 'skillC', J.c, me.cd.c);
      setStyle(parts.skillC.el, 'display', J.c ? '' : 'none');
      const r = parts.skillR;
      const used = !!(J.r.oncePerRun && game.state.progress.usedOnce?.[J.r.id]);
      const full = !used && me.gauge >= GAUGE.max;
      skinBtn(r, J.r, J, 'r');
      setClass(r.el, 'off', !full);
      setClass(r.el, 'ready', full);
      setClass(r.el, 'used', used);
      setText(r.cd, used ? '使用済' : '');
      setStyle(r.ring, '--hud-g', deg(used ? 0 : Math.floor(Math.min(GAUGE.max, me.gauge)) / GAUGE.max));
      if (slow) {
        if (used) setStyle(r.badge, 'display', 'none');
        else showBadge(r.badge, game, me, J.r);
      }
      setClass(dodgeBtn, 'off', me.dodgeCd > 0 || !!me.tired);
      const prompt = document.querySelector('.rpg-prompt');
      setStyle(interactBtn, 'display', prompt && prompt.style.display === 'block' ? '' : 'none');
    },
    /** フレームの最後に：一度だけの入力と視点の移動量を消す */
    endFrame() {
      st.pressed.clear();
      st.lookDx = 0;
      st.lookDy = 0;
    },
  };
}
