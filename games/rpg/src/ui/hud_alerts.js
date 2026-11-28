// HUD の重ね物：エリア名・ボス名の帯（banner）／必殺技の警告（ultWarn）／調べるの案内（.rpg-prompt）／視点操作の案内／
// 一人称の照準／被弾の赤い縁と方向マーカー／足元の予兆の警告／盾の縁（一人称で構え中）／蘇生のゲージ／肉薄の札
// 出す順位（同時に出さない）：必殺技の警告 ＞ エリア名・ボス名の帯 ＞ トースト
//   ・警告が出ている間は、エリア名・ボス名の帯を出さない（出ていれば消し、来たら警告の後に回す）。トーストも隠す（body.hud-warn-on）
//   ・ボスの技の合図の帯（「！」を含む文：「動くな！」など）は操作の指示なので、警告中でも出す（警告の箱の下へ下げる）
//   ・撃破後の順位表を出すときは、エリア名の帯を早めに消す（quiet）
// 帯の出入りの濃さはゲームの時間で JS が決める（撮影の偽の時計でも同じ絵になる）。全画面の物（赤い縁・予兆の縁・警告の縁）は普段 display:none
import { VIEW } from '../data/view.js';
import { angleDiff, esc } from '../util.js';
import { el, setText, setStyle, setClass, setShown, scaleX, splitName } from './hud_util.js';
import { bossBarsBottom } from './hud_boss.js';

const WARN_ICO = '<i class="hud-warn-ico" aria-hidden="true">!</i>';
const BANNER = { in: 0.3, hold: 1.4, out: 0.5 }; // 帯：出始め・保持・消え（秒）
const QUIET = 0.25; // 順位表を出すときに帯を消す速さ（秒）
const BANNER_T = BANNER.in + BANNER.hold + BANNER.out;
const LATE_MAX = 3; // 警告の後に回した帯は、これより古ければ出さない（秒）
const WARN_BIG = 0.8; // 必殺技の警告は、この秒数だけ大きく出してから小さな札に縮める（ボスの構えを隠さない）
const GAP = 14; // 帯をボスの HP バー・警告の箱の下に置くときの間（px）

export function createAlerts(root, game) {
  // ---- 調べるの案内（touch.js が style.display === 'block' を読むので display は block / none） ----
  const prompt = el('rpg-prompt', root);
  prompt.style.display = 'none';
  let lastPrompt = null;

  // ---- エリア名・ボス名の帯（明朝・金。「ラベル　名前」は上に小さくラベル、下に大きく名前） ----
  const banner = el('rpg-banner', root);
  banner.innerHTML = '<span class="hud-bn-over"></span><b class="hud-bn-main"><span class="sh"></span><span class="tx"></span></b>';
  const bnOver = banner.querySelector('.hud-bn-over');
  const bnSh = banner.querySelector('.sh');
  const bnTx = banner.querySelector('.tx');
  banner.style.display = 'none';
  const bn = { t: 0, alert: false, late: '', lateT: 0, out: BANNER.out }; // t：出てからの秒（0 なら出ていない）・out：消える長さ

  // ---- 必殺技の警告（ボスの HP バーのすぐ下。画面の縁が赤く脈打つ。下の細い帯が残り時間） ----
  const ultWarn = el('rpg-ultwarn', root);
  ultWarn.innerHTML = `<i class="hud-uw-edge"></i><div class="rpg-ultwarn-box"><div class="hud-uw-top">${WARN_ICO}<b></b></div><big></big><small></small><i class="hud-uw-time"><i></i></i></div>`;
  const uwBox = ultWarn.querySelector('.rpg-ultwarn-box');
  const uw = { b: ultWarn.querySelector('.hud-uw-top b'), big: ultWarn.querySelector('big'), small: ultWarn.querySelector('small'), bar: ultWarn.querySelector('.hud-uw-time i'), t: 0, dur: 1 };

  // ---- 視点操作の案内・照準・被弾・予兆・盾・蘇生・肉薄 ----
  const hint = el('rpg-hint', root);
  hint.innerHTML = '<i class="hud-mouse" aria-hidden="true"></i>クリックで視点操作（マウスでカメラ）';
  // 照準：4本の短い線（1本ずつ暗い縁）＋真ん中のひし形＋敵に重なったときの輪（.hot は hud_aim.js が付ける）
  const cross = el('rpg-cross', root);
  cross.innerHTML = '<b class="t"></b><b class="r"></b><b class="b"></b><b class="l"></b><i></i><u></u>';
  const vignette = el('rpg-vignette', root);
  vignette.style.display = 'none';
  const danger = el('rpg-danger', root);
  danger.innerHTML = `<i class="hud-dg-edge"></i><span>${WARN_ICO}足元に攻撃の予兆！</span>`;
  const guardView = el('rpg-guardview', root);
  const markers = [0, 1, 2, 3].map(() => {
    const m = el('rpg-marker', root);
    m.innerHTML = '<i></i>';
    m.style.display = 'none';
    return { el: m, t: 0 };
  });
  let mNext = 0;
  let hurtT = 0;
  const reviveEl = el('rpg-revive', root);
  reviveEl.innerHTML = '<span></span><div class="hud-rv-bar"><i></i></div>';
  const reviveTxt = reviveEl.querySelector('span');
  const reviveBar = reviveEl.querySelector('i');
  const closeTag = el('rpg-closein', root);
  closeTag.innerHTML = '<i class="hud-dia"></i><b>肉薄</b>与ダメ+15%・被ダメ-25%';
  // 暗転（エリアの移動。HUD を隠しても使うので body に置く）
  const fadeEl = el('rpg-fade', document.body);
  fadeEl.style.display = 'none';
  let fps = false;

  /** 横の視野角（ラジアン） */
  function hfov() {
    const c = game.camera;
    return 2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect);
  }

  let warnTop = -1;
  let warnBottom = 0; // 警告の箱の下端（帯をその下に出すため）
  /** 必殺技の警告の位置：ボスの HP バーの下（位置が変わったときだけ箱の高さを測る） */
  function placeWarn() {
    const top = Math.max(bossBarsBottom(), 64) + 18;
    if (top === warnTop) return;
    warnTop = top;
    setStyle(uwBox, 'top', `${top}px`);
    warnBottom = top + uwBox.offsetHeight;
  }

  let visible = true; // HUD が出ているか（隠れている間はトーストを隠さない）
  /** 警告の印を body に（トーストを隠す） */
  function warnOn(on) {
    setClass(document.body, 'hud-warn-on', on && visible);
  }

  /** 帯を出す（すでに文は書いてある）。上の小さな札の番号は「ステージ1-1」の書き方にそろえる（エリア名の「1-1」） */
  function showBanner(text) {
    const [label, main] = splitName(text);
    const over = /^\d+-\d+$/.test(label) ? `ステージ${label}` : label;
    setText(bnOver, over);
    setShown(bnOver, !!over);
    setText(bnSh, main);
    setText(bnTx, main);
    bn.alert = /[！!]/.test(text);
    setClass(banner, 'alert', bn.alert);
    bn.t = 0.0001;
    bn.out = BANNER.out;
    setStyle(banner, 'opacity', '0');
    setShown(banner, true, 'flex');
  }

  function hideBanner() {
    bn.t = 0;
    setShown(banner, false);
  }

  /** 帯の出入り（ゲームの時間で。出始めは少し大きく、すぐ元の大きさへ） */
  function drawBanner(dt) {
    if (bn.late) {
      bn.lateT += dt;
      if (uw.t <= 0) {
        const t = bn.late;
        bn.late = '';
        if (bn.lateT < LATE_MAX) showBanner(t);
      }
    }
    if (bn.t <= 0) return;
    // 警告が出ている間は、合図（！）の帯だけを残す
    if (uw.t > 0 && !bn.alert) {
      hideBanner();
      return;
    }
    bn.t += dt;
    if (bn.t >= BANNER_T) {
      hideBanner();
      return;
    }
    const a = Math.min(bn.t / BANNER.in, (BANNER_T - bn.t) / bn.out, 1);
    setStyle(banner, 'opacity', a.toFixed(2));
    const k = bn.t < BANNER.in ? 1 + 0.05 * (1 - bn.t / BANNER.in) : 1;
    setStyle(banner, 'transform', k > 1 ? `translateX(-50%) scale(${k.toFixed(3)})` : '');
    // 帯の上端：ふだんは画面の上寄り（CSS の既定）。ボスの HP バーが出ていればその下、合図の帯が警告と同時なら警告の箱の下
    const under = uw.t > 0 && warnBottom > 0 ? warnBottom : bossBarsBottom();
    setStyle(banner, '--bn-top', under > 0 ? `${Math.round(under + GAP)}px` : '0px');
  }

  /** 蘇生ゲージ：自分が仲間を蘇生している／自分が仲間に蘇生されている */
  function drawRevive(me) {
    let text = '';
    let k = 0;
    const rv = game.reviveProgress;
    if (rv && me.alive) {
      const o = game.players.find((p) => p.id === rv.id);
      text = `${o?.name || '仲間'}を蘇生中…`;
      k = rv.k;
    } else if (me.downed) {
      // ほかの人が自分を蘇生している（'ps' の rvId・rvK）
      let best = null;
      for (const p of game.players) if (p !== me && p.net?.rvId === me.id && (!best || p.net.rvK > best.net.rvK)) best = p;
      if (best) {
        text = `${best.name || '仲間'}が蘇生してくれている…`;
        k = best.net.rvK;
      }
    }
    setShown(reviveEl, !!text);
    if (!text) return;
    setText(reviveTxt, `${text} ${Math.floor(k * 100)}%`);
    setStyle(reviveBar, 'transform', scaleX(k));
  }

  return {
    setFps(v) {
      fps = v;
      setShown(cross, v);
    },
    /** 被弾：画面の縁を赤く。一人称で視界の外からなら方向マーカー */
    hurt(dirX, dirZ) {
      hurtT = VIEW.hurtFlash;
      if (!fps) return;
      const rel = angleDiff(game.cam.forwardYaw(), Math.atan2(dirX, dirZ));
      if (Math.abs(rel) < hfov() / 2 - 0.1) return;
      const m = markers[mNext];
      mNext = (mNext + 1) % markers.length;
      m.t = VIEW.hitMarker;
      m.el.style.display = 'block';
      m.el.style.transform = `translate(-50%,-50%) rotate(${(-rel * 180) / Math.PI}deg)`;
    },
    update(dt, me) {
      setShown(hint, !game.input.mouse.locked && !game.touch);
      // 被弾の縁
      hurtT = Math.max(0, hurtT - dt);
      setShown(vignette, hurtT > 0);
      if (hurtT > 0) setStyle(vignette, 'opacity', (Math.min(1, hurtT / VIEW.hurtFlash) * 0.95).toFixed(2));
      for (const m of markers) {
        if (m.t <= 0) continue;
        m.t -= dt;
        if (m.t <= 0) m.el.style.display = 'none';
        else m.el.style.opacity = String(Math.min(1, m.t / 0.4).toFixed(2));
      }
      // 足元の予兆（一人称だけ）・盾の縁
      setShown(danger, !!(fps && me.alive && game.fx.danger(me.pos.x, me.pos.z) && !game.eraser?.covers(me.pos.x, me.pos.z)), 'flex');
      setShown(guardView, fps && !!me.guarding);
      drawRevive(me);
      setShown(closeTag, !!(me.alive && me.closeIn?.()), 'flex');
      // 必殺技の警告（残り時間の帯は真ん中から両端へ縮む）
      if (uw.t > 0) {
        uw.t -= dt;
        if (uw.t <= 0) {
          setShown(ultWarn, false);
          warnOn(false);
        } else {
          setStyle(ultWarn, 'opacity', Math.min(1, uw.t / 0.4).toFixed(2));
          setStyle(uw.bar, 'transform', scaleX(uw.t / uw.dur));
          setClass(uwBox, 'mini', uw.dur - uw.t > WARN_BIG); // 大きく出した後は、ボスの HP バーの下の小さな札に
          placeWarn();
        }
      }
      drawBanner(dt);
    },
    /** 画面下の案内。key を渡すとキーの札を付ける（看板は F、蘇生中などは null） */
    setPrompt(text, key = 'F') {
      const k = text + (key || '');
      if (k === lastPrompt) return;
      lastPrompt = k;
      prompt.style.display = text ? 'block' : 'none';
      prompt.innerHTML = text ? `${key ? `<b class="ui-key">${esc(key)}</b>` : ''}<span>${esc(text)}</span>` : '';
    },
    /** エリア名・ボス名の帯（2.4 秒）。「！」を含む文（ボスの技の合図）は赤みの強い帯にする。必殺技の警告中は合図だけ出し、ほかは後に回す */
    banner(text) {
      const t = String(text || '');
      if (uw.t > 0 && !/[！!]/.test(t)) {
        bn.late = t;
        bn.lateT = 0;
        return;
      }
      showBanner(t);
    },
    /** エリア名の帯を早めに消す（撃破後の順位表を出すとき。合図の帯はそのまま） */
    quiet() {
      bn.late = '';
      if (bn.t > 0 && !bn.alert && BANNER_T - bn.t > QUIET) {
        bn.t = BANNER_T - QUIET;
        bn.out = QUIET;
      }
    },
    /** 必殺技の警告。boss が null なら消す。dur 秒（溜めの長さ）だけ出す */
    ultWarn(boss, name, hint, dur = 2.5) {
      if (!boss) {
        uw.t = 0;
        setShown(ultWarn, false);
        warnOn(false);
        return;
      }
      // 1行目はボス名を省く（名前は上の HP バーにある）。2体以上と戦っている間だけ、どのボスかを添える
      const many = game.bosses.filter((b) => b.active && b.alive).length > 1;
      setText(uw.b, many ? `${boss}の必殺技` : '必殺技の構え');
      setText(uw.big, `「${name}」`);
      setText(uw.small, hint || '');
      setShown(uw.small, !!hint, 'flex');
      uw.t = dur;
      uw.dur = Math.max(0.1, dur);
      setClass(uwBox, 'mini', false);
      setStyle(uw.bar, 'transform', 'scaleX(1)');
      setStyle(ultWarn, 'opacity', '1');
      setShown(ultWarn, true);
      warnOn(true);
      warnTop = -1; // 文が変わったので箱の高さを測り直す
      placeWarn();
      // 出ているエリア名・ボス名の帯は消す（警告を最優先）
      if (bn.t > 0 && !bn.alert) hideBanner();
    },
    /** HUD の表示・非表示（隠れている間は、警告中でもトーストを隠さない） */
    setVisible(v) {
      visible = v;
      warnOn(uw.t > 0);
    },
    /** 暗転（v: 0〜1）。0 のときは消しておく */
    fade(v) {
      setShown(fadeEl, v > 0);
      setStyle(fadeEl, 'opacity', String(v));
    },
  };
}
