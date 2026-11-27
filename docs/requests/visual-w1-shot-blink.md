# 依頼（W1）：撮影の場面で自キャラが点滅して消えることがある

## 起きていること

- `scripts/shots/lib.mjs` の `setupScene` は、撮影中にやられないように `g.me().invuln = 1e9` にしている
- `games/rpg/src/player.js` の `drawCommon` は「被弾後の無敵は点滅させる」で、`Math.floor(p.invuln * 20)` が偶数のフレームは `model.group.visible = false` にする（50ms ごとに消える）
- そのため、撮る瞬間に自キャラが写るかどうかが、時刻の端数（無敵の残りの偶奇）で決まる。見た目の担当の変更とは関係なく、写ったり消えたりする

## 確かめたこと

- `04_dusk`（W1 の枝 9b5d741 以降）：撮る瞬間に `invuln = 999999996.512`、偶奇 0、`model.group.visible = false`。2回撮っても同じで、自キャラ（魔法使い）が写らない
- `screenshots/before/04_dusk.png` では、同じ場所に魔法使いが写っている（たまたま奇数だった）
- 光のにじみを切っても写らないので、W1 の光や後処理のせいではない

## 直し方の案（どちらか）

1. `player.js` の `drawCommon`：とても大きい無敵（撮影・デバッグ用）では点滅させない
   ```js
   const blink = p.invuln > 0 && p.invuln < 1e6 && p.action !== 'dodge' && p.action !== 'dash' && flick % 2 === 0;
   ```
2. `lib.mjs` の `setupScene`：`invuln` の代わりにダメージを受けない仕組みを使う。今のゲームには無いので、1. の方が小さい変更

評価の場面（とくに自キャラが小さく写る 04_dusk）で、自キャラが消えていると UI・遊びやすさの点が下がる。Round の撮影の前に直してもらえると助かる。
