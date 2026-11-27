// HUD（遊んでいる間の画面）のまとめ役。見た目の約束は「黒鉄と古金」（ui/theme.css）、CSS は ui/hud.css
//   左上：状態（職業の紋章・HP・スタミナ・盾）と目標 … hud_status.js
//   左下：スキル欄（技の紋章は hud_icons.js） … hud_skills.js
//   上の真ん中：ボスの HP … hud_boss.js
//   右下：ミニマップ … hud_map.js
//   右上（⚙ の下）：仲間の一覧・撃破後の順位表 … hud_side.js
//   重ね物：帯・必殺技の警告・調べる・照準・被弾・予兆・蘇生・肉薄・暗転 … hud_alerts.js（同時に出さない順位もここで決める）
//   一人称の照準の先の敵の名前と HP … hud_aim.js
// 公開メソッドの名前と引数は変えない（raid.js が banner を取り出して呼ぶので this は使わない）
// DOM は1回だけ作り、値が変わったときだけ書く。左上・スキル欄・地図・仲間は 0.1 秒ごと
import { createSupportMarks } from './supportinfo.js';
import { createRecallMark } from './recallmark.js';
import { createDeadeyeView } from './deadeye.js';
import { el } from './hud_util.js';
import { createStatus } from './hud_status.js';
import { createSkills } from './hud_skills.js';
import { createBossBars } from './hud_boss.js';
import { createMinimap } from './hud_map.js';
import { createSide } from './hud_side.js';
import { createAlerts } from './hud_alerts.js';
import { createAim } from './hud_aim.js';
import { ICON_DEFS } from './hud_icons.js';

export function createHudView(game) {
  const root = el('rpg-hud-root');
  root.style.display = 'none';
  // 紋章の金のグラデーション（スキル欄・タッチのボタンが参照する。HUD が隠れていても効くように body に置く）
  if (!document.querySelector('.hud-ico-defs')) document.body.insertAdjacentHTML('beforeend', ICON_DEFS);
  const status = createStatus(root, game);
  const skills = createSkills(root, game);
  const bosses = createBossBars(root, game);
  const map = createMinimap(root, game);
  const side = createSide(root, game);
  const alerts = createAlerts(root, game);
  const aim = createAim(root, game); // 一人称の照準の先の敵の名前と HP
  const supportMarks = createSupportMarks(game); // 回復・強化が届く仲間の足元の輪
  const recallMark = createRecallMark(game); // 転送結界の戻り先
  const deadeyeView = createDeadeyeView(game); // デッドアイの構え（照準とシネマ調の画面）
  addEventListener('resize', () => bosses.remeasure());
  let timer = 0;

  return {
    /** 一人称の表示（照準など）を出すか */
    setFps(v) {
      alerts.setFps(v);
      map.setFps(v);
      aim.setFps(v);
      timer = 0;
    },
    /** 被弾：画面の縁を赤く。一人称で視界の外からなら方向マーカー（dirX,dirZ は攻撃してきた向き） */
    hurt(dirX, dirZ) {
      alerts.hurt(dirX, dirZ);
    },
    show(v) {
      root.style.display = v ? '' : 'none';
      game.plates?.show(v);
      alerts.setVisible(v);
      if (v) bosses.remeasure();
    },
    update(dt) {
      const me = game.me();
      if (!me) return;
      timer -= dt;
      if (timer <= 0) {
        timer = 0.1;
        status.update(me);
        skills.update(me);
        map.update();
        side.slow(me);
        aim.update(me);
      }
      bosses.update();
      side.update(dt);
      alerts.update(dt, me);
      supportMarks.update();
      recallMark.update();
      deadeyeView.update();
    },
    /** 画面下の案内。key を渡すとキーの札を付ける（看板は F、蘇生中などは null） */
    setPrompt: alerts.setPrompt,
    /** エリア名・ボス名の帯 */
    banner: alerts.banner,
    /** 撃破後の順位表。d：{ title, dmg: [[名前, 職業, 値]…], heal: [...] }（エリア名の帯は早めに消す） */
    ranking(d) {
      alerts.quiet();
      side.ranking(d);
    },
    /** 必殺技の警告。boss が null なら消す。dur 秒（溜めの長さ）だけ出す */
    ultWarn: alerts.ultWarn,
    /** 暗転（v: 0〜1） */
    fade: alerts.fade,
    refresh() {
      timer = 0;
      skills.refresh();
      map.refresh();
    },
  };
}
