# 見た目改善（visual-upgrade）計画：W1〜W5 の担当と進め方

`games/rpg` の見た目を、`reference/` の参考画像と並べても見劣りしない水準まで引き上げる。
manager は準備・統合・評価・差し戻しだけを行い、見た目の実装はワーカー5人（W1〜W5）が担当する。

**見た目改善の間は、このファイルが仕様の正本。** CLAUDE.md の規約（外部アセット禁止・追加ライブラリ禁止・日本語・コンソールエラー0・smoke 通過）は守る。
`docs/00_並列開発計画_3DGAME.md` の「push する」「manager に完了を送る」「README に決めたことを書く」は使わず、このファイルの §7 に従う。

## 0. 前提

### 参考資料

- `reference/lighting-demo.html`：ライティングと後処理の基準。設定と数値のバランス（ACES トーンマッピングと露出、PCF ソフトシャドウ、Sky＋PMREM の環境マップ、FogExp2、ブルーム、OutputPass、時間帯の色）を移植する。街の中身（建物・道路）はコピーしない。デモは three r160、ゲームは r170（違いは §4）
- `reference/target-01〜08_*.png`：目標にする作品（モンスターハンター）のスクショ8枚。著作物なので Git には入れない（`.gitignore` 済み）。各作業フォルダには manager がコピー済み。無ければ manager に言う
- 目標は「同じ水準の見た目」で、目標作品のキャラ・モンスター・UI のデザインを真似ることではない

### 想定端末と目標 fps

既定 GPU のノート PC（1920x1080）で **60fps**。画質 low（`?q=low`）なら全場面 60fps 以上を守り、それを下回る見た目は画質 high のときだけ有効にする（§5）。

### 変えないもの

Three.js のまま。ゲームのルール・操作・数値・当たり判定は変えない。

### 評価

manager が下の5場面を `screenshots/round-N/` に撮り（**画質 high＝ゲームの既定、1920x1080、DPR1**）、コードを見ない評価役が6項目（ライティング／質感／影と奥行き／空気感・色／ディテール密度／UI）を各10点で採点する。
8点未満の項目の指摘は `docs/visual-review.md` の「Round N → W◯への指示」に書き、人間が各タブに伝える。

| 場面 | エリア | 視点と写るもの | 近い目標画像 |
|---|---|---|---|
| `01_forest` | 1-1 迷いの森（屋外・昼） | 三人称・高めの見下ろし。生け垣の迷路・外の木・看板・自キャラ（剣士）・雑魚 | target-04（密林の小道）・target-02（密林と川） |
| `02_castle` | ステージ2 冥王の城（屋内・暗い） | 三人称。ボス部屋の手前、松明の明かり・床のタイル・自キャラ（騎士） | target-05（廃城） |
| `03_wilds` | ステージ4 竜の高原（屋外・昼） | 三人称。正面にボス（ワイバーン）、外の木と岩・自キャラ（槍兵） | target-01（草原） |
| `04_dusk` | ステージ5 黄昏の古戦場（夕方） | 三人称・高め。ボス戦（ケルベロス）で魔法使いが Q を撃った直後。ボスの技・予兆・HUD | target-06（夕暮れの古戦場） |
| `05_lava` | ステージ8 灼熱の火山 | 一人称（剣士の手と剣）。ボス部屋の手前、溶岩の川・遠くの火山 | target-07（溶岩洞）・target-08（溶岩のボス戦） |
| （UI 補助）`v17_title`・`v18_lobby` | タイトル・準備画面 | UI の項目だけに使う | — |

- target-03（水辺の遺跡）は対応する場面が無い。水・植生・遺跡の質感の参考にする
- **before**：`screenshots/before/`（家 PC の Radeon 860M、タグ `visual-before` のコード。UI 補助は `screenshots/before/ui/`）。ゲーム用の乱数を見た目の乱数と分けたので、学校 PC で最初に撮った before（`screenshots/before/school/`）とは 04_dusk などの場面の中身が少し違う。別の PC で評価するときは、タグ `visual-before` のコードでその PC の before を撮り直す
- 場面の定義は `scripts/shots/scenes.mjs`（凍結）。時計を止めて乱数の種を固定するので、同じコードなら毎回同じ絵になる。ゲームの動き（ボスの技・敵の位置）は見た目の変更では変わらない（§4 の乱数）
- manager の撮り方：`node scripts/shots/shoot.mjs screenshots/round-N --gpu default` と、UI 補助の `node scripts/shots/shoot.mjs screenshots/round-N/ui --set verify --only v17_title,v18_lobby --gpu default`、fps は `node scripts/shots/fps.mjs --gpu default --q both --json screenshots/round-N/fps.json`
- **評価されない9エリアも壊さない。** 材質・ライト・空気の演出は全エリアに効く作りにし、5場面を優先して作り込む。全エリアの見え方は確認用の見下ろし14場面（§6）で見られる

## 1. ブランチ・作業フォルダ・ポート

| ワーカー | 担当 | ブランチ | 作業フォルダ（git worktree） | PORT |
|---|---|---|---|---|
| W1 | ライティング（lighting） | `visual-upgrade-w1` | `C:\Users\tarut\3DGAME-vu-w1` | 3011 |
| W2 | 材質とキャラクター（materials） | `visual-upgrade-w2` | `C:\Users\tarut\3DGAME-vu-w2` | 3012 |
| W3 | ワールド（world） | `visual-upgrade-w3` | `C:\Users\tarut\3DGAME-vu-w3` | 3013 |
| W4 | エフェクト（effects） | `visual-upgrade-w4` | `C:\Users\tarut\3DGAME-vu-w4` | 3014 |
| W5 | UI（ui） | `visual-upgrade-w5` | `C:\Users\tarut\3DGAME-vu-w5` | 3015 |

- 作業フォルダ・`npm ci`（ルートと `scripts/shots`）・目標画像のコピーは manager が済ませてある
- `C:\Users\tarut\3DGAME-before`（タグ `visual-before`。ブランチなし）は、before の fps と絵を同じ時に測るための読むだけのフォルダ（§5・§6）
- 土台は `visual-upgrade`（manager）。ワーカーは自分のブランチにだけコミットする。**push・`visual-upgrade` や `main` へのマージ・他のフォルダの編集はしない**
- manager が統合して `visual-upgrade` が進んだら、自分のブランチに `git merge visual-upgrade` で取り込んでよい（組み合わせた見た目を確かめるため。競合したら自分の担当ファイル以外は `visual-upgrade` 側を採る）

## 2. 所有権表（同じファイルを2人が触らない）

新しいファイルは、自分の担当フォルダ（下の「新規ファイルの置き場所」）にだけ作る。ワーカー全員が書いてよい例外は、`screenshots/local/`（確認用のスクショ）と `docs/requests/visual-wN-*.md`（凍結ファイルへの依頼。N は自分の番号）。

### W1 ライティング

- **編集してよい**：`games/rpg/src/lighting/**`（`lights.js`・`area_light.js`・`torch.js`・`pipeline.js`）
- **新規ファイルの置き場所**：`games/rpg/src/lighting/`
- **範囲**：レンダラーの設定（トーンマッピング・露出・影の種類と解像度・pixelRatio）、ポストプロセス（ブルーム・色調補正・AO など）、ライト（太陽・半球光・手元のランタン・松明の光・光る物の照り返し）、空の背景（`scene.background`・スカイドーム・空のグラデーション・空に描く雲や星）と霧、環境マップ（`scene.environment`）、カメラの far、エリアごとの空・霧・太陽・松明の光の色（`area_light.js`）

### W2 材質とキャラクター

- **編集してよい**：`games/rpg/src/materials/**`（`world_mats.js`・`area_surface.js`・`palettes.js`）と、キャラクターの見た目のファイル：
  `src/models.js`・`models_ext.js`・`costume_kit.js`・`costumes.js`・`costumes_a.js`〜`costumes_i.js`・`weaponmodel.js`・`viewmodel.js`・`vmanim.js`・`dragonform.js`・`data/weaponkit.js`・`data/weapons_a.js`〜`weapons_e.js`
- **新規ファイルの置き場所**：`games/rpg/src/materials/`
- **範囲**：
  - ワールドの材質：`ctx.mat` の中身（材質の種類・粗さ・金属感・発光の強さ・fog・手続き生成のテクスチャ・法線）。**`ctx.mat` に渡る opts の数値（発光の強さ・金属感など）は初期値で、W2 が role ごとに上書きしてよい（W2 の値が勝つ）**
  - エリアの表面の色（地面・迷路の壁・城系の壁・柱・床・絨毯・扉・松明の柱と炎。`area_surface.js`・`palettes.js`）
  - プレイヤー・雑魚・ボス・武器・一人称の手の形と質感、キャラの影の落とし方（`castShadow`）
- **テクスチャは UV ではなくワールド座標で貼る**（シェーダの中で）。ワールドの箱・地面・迷路の壁は大きさに関係なく UV が 0〜1 で、同じ色の材質を大小の物が共有しているため、UV に貼ると伸びる。W3 は UV を触らない
- **変えない**：
  - モデルの部品の名前と構造（`model.root`・`model.group`・`armL`・`armR`・`legL`・`legR`・`shield`・`bodyMat`・`armorMat` など。凍結のロジックやエフェクトが直接動かし、色を書いている）
  - 個体ごとの材質の約束（`bodyMat`・`armorMat` は emissive を持つ個体ごとの材質で、ロジックが毎フレーム書き、個体ごとに dispose する）
  - 材質は clone しても見た目が崩れないようにする（W4 の時間停止がボスの材質を clone して色を書く。`onBeforeCompile` は clone で引き継がれないので、使うなら clone 後に付け直せる形にする）
- **プレイヤーの影の例外**：プレイヤーは凍結の `player.js` がモデルを作った後に全部の Mesh を `castShadow = true` にする。影を落としたくない部品は Mesh 以外で作るか、依頼を書く

### W3 ワールド

- **編集してよい**：`games/rpg/src/world/**`（`build.js`・`maze.js`・`castle.js`・`dungeon.js`・`area_deco.js`）。**ただし `world/grid.js` と `world/collision.js` は除く**（当たり判定のロジック・凍結）
- **新規ファイルの置き場所**：`games/rpg/src/world/`
- **範囲**：地形・壁・柱・床・飾り（木・岩・草・遺跡・溶岩の流れ・水面・雲・遠景・宇宙の星の Points）の形・配置・数と飾りの色、迷路の壁と笠石のメッシュ（形・分割・影）、結界の板の見た目と光り方、ゲートの膜と輪、環境の動き（`ctx.updaters`）、エリアの飾りの指定（`area_deco.js`。松明の位置もここ）、光る物の一覧（`ctx.extra.glows`。§3）
- **`ctx.mat` を通らない材質**（ゲートの膜と輪＝`build.js`、結界の板＝`maze.js`、宇宙の星＝`castle.js`）と、W3 が新しく作る水面・草などの専用の材質は W3 の担当
- **変えない（ロジック）**：
  - 当たり判定：`ctx.colliders` に入るもの（`ctx.box` の `collide`・`low` の指定と位置・大きさ、迷路の `addWall`、結界の `col`、扉の当たり判定）
  - 迷路の生成：`genMaze`・`solve`、壁の並び（`walls`）、正解ルート、結界の位置、番人と雑魚の配置（`m.rnd()` を呼ぶ順と回数）、`ctx.extra.seals`・`spawns`・`maze` の中身。結界の `id`・`x`・`z`・`col`・`open`・`guards` は残す（`area.js`・`ui/hudview.js` が読む）
  - 扉の開け閉め：`ctx.extra.doors`（城系の `st`・`col`、魔窟の `doorTarget`・`doorT`・`doorCol`・`extra.setDoor`）
  - ゲート・看板の位置と「調べる」処理（`ctx.gates`・`ctx.interactables`）
- **床の高さと飾り**：プレイヤーが歩く床は y=0 のまま（エフェクトの予兆・範囲は y=0.02〜0.07 に重ねて描いている）。**囲いの内側（`def.bounds`）の床に置く飾りは高さ 0.02 以下**にする（草や瓦礫などの背の高い物は、囲いの外か壁ぎわに置く）。予兆が隠れるとゲームが遊べなくなる
- **光源は作らない**：PointLight などのライトは W1 が作る。光る物は `ctx.extra.glows` に載せる（§3）

### W4 エフェクト

- **編集してよい**：`games/rpg/src/effects/**`（`ambient.js`・`fx.css`）と、エフェクトのファイル：
  `src/effects.js`・`fxkit.js`・`fxtex.js`・`auras.js`・`auratex.js`・`enemyfx.js`・`bossvfx.js`・`bossvfx_ext.js`・`skillfx.js`・`skillfx_b.js`〜`skillfx_g.js`・`skillvis.js`・`skillvis_kit.js`・`shotmodel.js`・`vmaura.js`・
  `data/skillvis.js`・`data/skillvis_c.js`・`data/skillvis_e.js`・`data/skillfx.js`・`data/enemyfx.js`・`data/auras.js`・`data/shots_a.js`・`data/shots_b.js`・`data/shots_map.js`・`data/enemyshots.js`
- **新規ファイルの置き場所**：`games/rpg/src/effects/`
- **範囲**：パーティクル・ヒット・技・弾・オーラ・ボスの技の見た目、エリアに漂う空気の演出（塵・火の粉・蛍・雪・泡など。`effects/ambient.js`）、W4 の JS が作る画面効果（ダメージ数字 `.rpg-dmg-layer`・`.rpg-dmg`、全画面フラッシュ `.rpg-ultflash`、技の全画面の演出）。CSS は `effects/fx.css` に書く（index.html の同じクラスの規則より後に読まれるので勝つ）
- **凍結のファイルにある見た目で、入口があるもの**：炎の壁＝`enemyFx.dressWall(wall)`（`hazards.js`）、ドーナツ型の範囲＝`enemyFx.dressDonut(donut)`（`hazards.js`。今は未実装なので作れば呼ばれる）、衝撃波＝`enemyFx.nova`・`impact`、敵弾の形＝`enemyFx.shotLook`、設置スキルの範囲＝`auras.zoneAdded(z)`（`jobs.js`）、そのほか `game.skillFx.*`・`game.bossVfx.play`・`game.fx.*`
- **入口が無く、今回は変えないもの**（変えたいときは依頼）：剣士 E の斬撃の波（`projectiles.js`。テクスチャ `fxtex.js` の `slashTexture` だけは W4）、攻撃を消す範囲の輪（`erase.js`）、ガードの光（`player.js`）、召喚の精霊（`allies.js`）
- **変えない**：演出の API の名前と引数の形（`game.fx.burst` などは `raid.js` が差し替えて協力プレイの参加者へ中継している。凍結のファイルが呼んでいる `game.skillFx.*`・`game.enemyFx.*`・`game.bossVfx.*`・`game.auras.*` も同じ）、技・弾の色の値（`data/jobs*.js` の color は弾の形を選ぶキーも兼ねている）

### W5 UI

- **編集してよい**：`games/rpg/index.html`（`<style>` と DOM。importmap・`canvas#game`・`main.js`・CSS の `<link>` は消さない）、`games/rpg/src/ui/**`（`menu.css` を含む全部）
- **新規ファイルの置き場所**：`games/rpg/src/ui/`
- **範囲**：HUD（`ui/hudview.js` が作る被弾の縁・危険表示・必殺の警告・マーカー・暗転を含む）・タイトル・メニュー・ステージ選択・準備画面（職業選択）・設定画面・会話・頭上の名前と HP バー、**設定画面の画質の切り替え（§5）**
- **変えない**：
  - index.html の `.rpg-dmg-layer`・`.rpg-dmg`・`.rpg-ultflash` の規則（W4 の担当。W4 が `fx.css` で上書きする）
  - `ui/menu.js` の `closeMenu()`：タイトル・メニュー系の画面と重ね物を全部閉じて `body.rpg-menu-on` を外す（撮影ツールがタイトルを閉じるのに使う）。タイトルに足す重ね物は `closeMenu()` で消えるようにする
  - HUD の公開メソッド（`hudView.banner` などは `raid.js` が差し替えている）、shared のポーズ・リザルト（`shared/ui.js` は凍結なので `body .g3-*` の CSS 上書きだけ）、操作説明の文（`game.js`）

### manager（凍結。ワーカーは読むだけ）

上に無いものすべて。主なもの：`games/rpg/main.js`・`meta.json`・`README.md`、`src/game.js`・`area.js`・`camera.js`・`quality.js`・`util.js`・`player.js`・`enemies.js`・`allies.js`・`boss.js`・`bossmoves*.js`・`combat.js`・`jobs.js`・`jobs_copy.js`・`projectiles.js`・`hazards.js`・`erase.js`・`raid.js`・`sound.js`・`state.js`・`guard.js`、`world/grid.js`・`world/collision.js`、
上で担当に入れていない `data/*`（`areas.js`・`jobs.js`・`jobs_c.js`・`jobs_e.js`・`enemies.js`・`bosskit.js`・`bossscale.js`・`view.js`・`dialogs.js` など）、`shared/`・`server.js`・`scripts/`・`docs/`・`reference/`・`screenshots/`（`screenshots/local/` は除く）

- 凍結のファイルを変えたいときは `docs/requests/visual-wN-<内容>.md` に「どのファイルのどこを、なぜ、どう変えたいか」を書いて先へ進む。manager が統合のときに入れるか断る
- ボスの魔法陣の色（`data/areas.js` の `bosses[].circle`）、敵や職業の見た目の指定（`data/enemies.js`・`data/jobs*.js` の look・color）も凍結

## 3. 担当の入口（凍結のファイルにもう置いてある呼び出し口）

今は中身が「今の絵のまま」になっている。ここを書き換えていく。

| 担当 | 入口 | どこから・いつ呼ばれるか |
|---|---|---|
| W1 | `lighting/pipeline.js` の `renderOptions()` | `game.js`：レンダラーを作るとき1回。**効くのは antialias だけ**（`shared/engine.js` がほかの作成時オプションを受け取らない）。画質では変えない（§5） |
| W1 | `lighting/pipeline.js` の `installPipeline(game)` → `game.pipeline` | `game.js`：初期化で1回（ライトの直後）。ポストプロセスは `renderer.render` の差し替えで入れる（説明はファイルの先頭） |
| W1 | `lighting/lights.js` の `createLights(scene, game)` → `apply(def)` / `follow(pos)` | 初期化で1回／エリア読み込みのたび（`area.js`。ワールドを作った直後なので `game.world.extra.glows` が読める）／遊んでいる間の毎フレーム（`game.js`。自分の位置。タイトル画面では呼ばれない） |
| W1 | `lighting/torch.js` の `createTorchLights(ctx, kind)` | 城系（`castle.js`）・魔窟（`dungeon.js`）の組み立て中。`add(x, y, z)` が光を足して揺らぎの位相を返す |
| W1 | `lighting/area_light.js` の `AREA_LIGHT` | `data/areas.js` がエリア定義に合流（`def.sky`・`def.fog`・`def.sun`・`def.torchLight`） |
| W2 | `materials/world_mats.js` の `createWorldMats(area)` → `mat(color, opts, role)` | `world/build.js` がエリアを作るたびに呼び、`ctx.mat` として使う。`area` は `{ id, def }`。ワールドの材質はほぼ全部ここを通る（例外は §2 W3） |
| W2 | `materials/area_surface.js` の `AREA_SURFACE`、`materials/palettes.js` | `data/areas.js` がエリア定義に合流（`def.ground`・`def.wall`・`def.wallTop`・`def.palette`）。`castle.js`・`dungeon.js` が既定の色として読む |
| W2 | `models.js` の `mat()`・`part()`・`makeHero()` ほか | キャラを作るとき（`player.js`・`enemies.js`・`boss.js`・`allies.js` から） |
| W3 | `world/build.js` の `createWorld()`、`world/area_deco.js` の `AREA_DECO` | エリア読み込みのたび（`area.js`）。`ctx.box`・`ctx.instanced`・`ctx.updaters`・`ctx.extraDispose`・`ctx.extra.glows` が使える。`world.update` はゲームが進んでいる間だけ呼ばれる（タイトル・ポーズ・ヒットストップ中は止まる） |
| W4 | `effects/ambient.js` の `createAmbientFx(game)` → `area(id, def)` / `update(dt, time)` / `clear()` | 初期化で1回／エリア読み込みの最後（`game.world.extra.glows` が読める）／遊んでいる間の毎フレーム（カメラの後。ひとりのときはポーズ中・メニュー中は止まる。タイトル画面では呼ばれない）／エリアを捨てる前 |
| W4 | `effects/fx.css` | `index.html` が `menu.css` の後に読み込む |
| W4 | `enemyFx.dressWall`・`dressDonut`・`nova`・`impact`・`shotLook`、`auras.zoneAdded`、`game.skillFx.*` ほか | 凍結のファイルから（§2 W4） |
| W5 | `ui/settings.js`・`ui/hudview.js` ほか、`index.html` の `<style>` | 今までどおり |

### role（ワールドの面の目印）

`ctx.box(..., { role })` と `ctx.mat(color, opts, role)` で、何の面かを W2 の材質に渡している。今ある role（29個）：

`ground` 地面／`wall` 壁・仕切り・梁／`wallTop` 迷路の笠石／`rock` 岩盤・飾りの岩／`pillar` 柱／`trim` 柱の帯／`tileA`・`tileB`・`tile` 床のタイル／`carpet` 絨毯／`circle` ボスの魔法陣／`door` 扉／`torchPost` 松明の柱／`flame` 松明の炎／`gateStone` ゲートの柱と梁／`gatePost` 迷路の入口の門柱／`signPost`・`signBoard` 看板／`trunk`・`leaf` 木／`lavaRock` 火山の岩／`lava` 溶岩の川／`volcano`・`volcanoGlow` 遠くの火山／`crystal` 宇宙の結晶／`planet` 惑星／`cloud` 雲／`isleRock`・`isleTop` 浮き島

Round 1 で W3 が足した role（13個）：`grass` 草／`path` 土の道／`groundPatch` 屋外の地面の大きなまだら（市松の代わり）／`banner` 旗／`metal` 金属の飾り／`snow` 雪／`ice` 氷／`scorch` 焼け跡／`flower` 花／`ruin` 遺跡の石／`coral` さんご／`bone` 骨／`lavaCrack` 溶岩の割れ目。床の石畳とまだらは `instanceColor` で明るさを少しずらしている（材質の色に掛け算）

- 今は role を材質のキャッシュのキーに入れていない。同じ色＋opts なら別の物でも同じ材質を共有している（例：森の迷路の壁と木の葉、火山の地面・岩・遠くの火山）。role ごとに質感を分けるなら、W2 がキーに role を足す
- W3 が新しい物を足すときも role を付ける。W2 は知らない role に「色から決める既定の質感」を当てる作りにしておく（W3 の新しい role は統合まで分からないため）。W3 は報告に新しい role を書く

### 光る物の一覧（`world.extra.glows`）

W3 は光る物を `ctx.extra.glows` に載せる。W1 はそれを読んで照り返しの光を足し（数と画質は W1 が決める）、W4 は火の粉や光の粒の出どころに使う。W3 は PointLight を自分で作らない。

```js
{ kind, x, y, z, color, w, d, r }  // w・d＝広がりのある物の幅と奥行き（溶岩の川など）、r＝半径（魔法陣など）。無いものは 0
```

今入っている kind：`torch`（松明の炎）・`lava`（溶岩の川）・`volcano`（火山の光る頂）・`crystal`（宇宙の結晶）・`portal`（ゲートの膜）・`circle`（ボスの魔法陣）。

- Round 1 で W3 が灼熱の火山に足した分（画質 high で読み込んだときだけ載る）：溶岩の滝の `lava` が10個と、横の火山の `volcano` が2個。**滝の `lava` は空中の縦の帯**（y＝滝の高さの中ほど、`w`＝1 が x 方向の厚み、`d`＝滝の幅で z 方向）で、地面の川（y≒0 の横の帯）とは向きが違う

### W1 が決めた描画の約束（Round 1）

- 空のドームは renderOrder 1・深度テストあり。不透明で深度を書かない物は renderOrder 2 以上か transparent にする
- 画質 high の環境マップ（空を PMREM に焼いたもの）は MeshStandardMaterial にだけ効く。Lambert などは半球ライトだけを受ける（high でも半球ライトは半分残してある）
- 画質 high の光のにじみは、露出をかけた後の色成分がしきい値を超えた分だけにじむ。しきい値は昼が約 1.7、暗いエリアが約 1.1〜1.4（`area_light.js` の `bloom`）。光らせたい物は emissive をそれより明るくする
- 画質 high は画面全体を最後にトーンマッピングするので、材質の `toneMapped: false` は効かない
- 松明の点光源は、自分に近い6本だけ作り、近い松明へ動かしている（`lighting/torch.js`）

## 4. 担当をまたぐ約束と注意

### 他の担当が使っている export（名前・引数・戻り値・データの形を変えない。足すのはよい）

- W2 の物を W4 が使う：`weaponmodel.js` の `WEAPONS`（`style`・`muzzle` など。`skillfx.js`・`skillfx_g.js`）、`dragonform.js` の `createDragonForms`（`skillfx_f.js`）、**`data/weaponkit.js` の部品の書き方（`PI, B, C, S, K, T, O, G, sc, rep` と `[kind, args, c, pos, rot, scl]` の形）。W4 の弾の形（`data/shots_a.js`・`shots_b.js`・`enemyshots.js`）と `shotmodel.js` も同じ書き方を使う**
- W4 の物を W2・W5 が使う：`vmaura.js` の `createBladeAura`（`viewmodel.js`）、`fxtex.js` の `starTexture`（`viewmodel.js`・`ui/deadeye.js`）・`skullTexture`（`ui/deadeye.js`）、`data/skillvis.js` の `LAST_VERTICAL`・`GUN_JOBS`（`weaponmodel.js`）
- 凍結のファイルが使う担当の物：`shotmodel.js` の `createShotRenderer` と `fxtex.js` の `slashTexture`（`projectiles.js`）、`models.js` の `makeEnemyModel`・`animateWalk` ほか（`enemies.js`・`boss.js`・`player.js`・`allies.js`）、`ui/bars.js` の `createBars`（`enemies.js`）、`game.js` が作る各モジュール（`create*`・`openTitleMenu`・`openStageSelect`・`closeMenu`・`openLobby` など）
- エリアの3つのデータ（`area_light.js`・`area_surface.js`・`area_deco.js`）は、`tools/rpg-balance` が Node で読む。three や DOM を import しない

### 撮影ツールが使う名前（変えない）

`?debug` の `window.rpg`、`game.debug`（`lobby`・`newProgress`・`startSolo`・`guardLog`）、`game.state.progress`、`game.bosses`、`game.cam`（`yaw`・`look`・`tps.pitch`・`tps.dist`・`tps.curDist`）、`game.renderer`・`game.scene`・`game.world`・`game.setView`・`game.me`、`ui/menu.js` の `closeMenu()`

### 乱数

ゲームのロジック（凍結のファイル）は `util.js` の `grand()`（ゲーム用の種つき乱数）を使い、見た目のコードの `Math.random` とは別の列になっている。**見た目のコードは `Math.random` を自由に使ってよい**（粒の数を変えても、ボスの技・敵の動き・評価の場面は変わらない）。担当のファイルでゲームの動きに効く乱数を新しく使うことは無いはず。あったら依頼に書く。

### 全員の色に効くもの

- W1 のトーンマッピング・露出・霧は、材質・エフェクト・3D の HP バーすべての見え方を変える。各自は自分のブランチで作業するので、組み合わせた見た目は統合後の評価で詰める（統合後は `git merge visual-upgrade` で取り込んで調整してよい）
- **画質 high で EffectComposer＋OutputPass を使うと、材質ごとの `toneMapped: false` は効かない**（いったん RenderTarget に描くため、トーンマッピングは画面全体にかかる）。ブルームも画面全体の明るさで決まる。トーンマッピングやブルームから外したい物（予兆・HP バーなど）の決まりが要るなら W1 が作って報告する（例：決めたレイヤー番号の物は OutputPass の後に描く）。W4・W5 は `toneMapped: false` を当てにしない
- **r170 の環境光**：`scene.environment` を使うと、`envMap` を持たない MeshStandardMaterial の環境光の強さは `scene.environmentIntensity` で一括して決まり、材質の `envMapIntensity` は無視される（参考のデモ r160 の材質ごとの設定とは違う）。W1 が `scene.environmentIntensity` で決める。W2 は `envMapIntensity` を当てにしない
- **画面の色調**：`canvas.style.filter` はデッドアイ（`ui/deadeye.js`）と時間停止（`skillfx_b.js`）が使っている。全体の色調補正は CSS filter ではなくポストプロセスで行う（W1）

### 影・深度・距離

- 影マップの設定と太陽の影は W1、物ごとに影を落とすか（`castShadow`）はその物を作る担当（ワールドは W3、キャラは W2。プレイヤーの例外は §2 W2）
- **一人称の手**：カメラの子で、描画の途中で深度を消して最前面に描いている（`viewmodel.js`。transparent＋renderOrder 10000）。深度を使うポスト（AO・被写界深度）は手より奥の深度を失う（W1）
- **far と霧と地面の端**：地面は囲いの外 40m で終わっていて、その先は今の線形の霧（far 100〜380m）で隠れている。W1 が霧を FogExp2 などに変えるなら、地面の端が見えない濃さを保つか、W3 に地面・遠景を広げる依頼を出す。カメラの far は、いちばん遠い飾り（惑星・星・浮き島。約 500m）より遠くしておく
- ポストを入れると `renderer.info` は1フレームに何回も 0 に戻る（r170 の autoReset）。W1 は差し替えた render の中で `info.autoReset = false` にし、1フレームに1回だけ `info.reset()` する（`fps.mjs` の draw 数・三角形の数が正しく出るように）

### そのほか

- 毎フレーム new しない・使い終わったら dispose する（CLAUDE.md）。エリアごとに作った材質やテクスチャは、ワールドなら `ctx.extraDispose`、空気の演出なら `clear()` で捨てる

## 5. 画質（`src/quality.js`。凍結・読むだけ）

```js
// src/ の下のフォルダ（lighting/・materials/・world/・effects/・ui/・data/）から
import { QUALITY, isHigh, onQualityChange } from '../quality.js';
// src/ 直下のファイル（models.js・effects.js・skillfx.js など）から
import { QUALITY, isHigh, onQualityChange } from './quality.js';

QUALITY.level          // 'high'（きれい）か 'low'（軽い）
isHigh()               // 重い見た目はこれが true のときだけ
onQualityChange((level) => { /* 切り替えを反映 */ });
```

- 決まり方：URL の `?q=low` / `?q=high` → セーブの `settings.opts.quality` → 既定は `high`。URL で決めているときは `setQuality` は効かない（撮影・計測の画質を守るため）
- **ルール**：既定 GPU のノート PC で 60fps を下回る見た目（ポストプロセス、高解像度の影、ライトの追加、大量のパーティクル、重いシェーダ、高い pixelRatio など）は `isHigh()` のときだけ有効にする。`low` は「今の重さを超えない」が基本
- **fps の予算**（`node scripts/shots/fps.mjs --gpu default --q both` の5場面の最低値。ノート PC は温度や電源の状態で同じコードでも 2 割ほど上下するので、**決まった数字ではなく before との比で見る**）
  - before は `C:\Users\tarut\3DGAME-before`（タグ `visual-before` のまま動かさない作業フォルダ。読むだけ）で、自分の計測の直前か直後に同じコマンドで測る
  - `q=low`：**自分の変更だけで、before の 92% 以上**（フレーム時間で +8% まで）。5人分を合わせて before の 70% 以上にするための1人分の予算。70% は、家 PC（Radeon 860M。before の城 241fps）で 170fps＝学校 PC の既定 GPU（Intel UHD。家 PC より 2.4〜3.1 倍遅い）で 60fps に当たる
  - `q=high`：家 PC で 60fps 以上を目安（学校 PC の Intel UHD では下回ってよい）
  - 同じ PC で5人が作業するので、ほかの計測や撮影と重なると数字が下がる。低く出たら少し待って測り直す。最終の数字は manager が統合後に1人で測る
- 反映は `onQualityChange` で即時が望ましい（次のエリア読み込みからでも可）。antialias は画質では変えない（変えるには再読み込みが要るため）
- **W5 の担当**：設定画面（`ui/settings.js`）に「画質：きれい／軽い」の切り替えを足す。`opts.quality` に保存し、**人が切り替えたときだけ** `setQuality(level)` を呼ぶ（起動時の反映は `initQuality` が済ませているので、起動時やリセットの `apply()` からは呼ばない。画面の初期表示は `QUALITY.level` を読む）。`setQuality` を呼んでよいのは W5 だけ

## 6. 自分で確かめる方法

```powershell
# 作業を始める前に、自分の before を撮っておく（評価と同じ5場面）
node scripts/shots/shoot.mjs screenshots/local/wN-before
# 遊んで確かめる（自分のポート。?q=low で軽い画質）
$env:PORT=301N ; npm start      # → http://localhost:301N/games/rpg/?debug
# 変更を撮る（--only で場面を絞れる）
node scripts/shots/shoot.mjs screenshots/local/wN-try1
node scripts/shots/shoot.mjs screenshots/local/wN-try2 --only 01_forest,05_lava
# before との差分画像
node scripts/shots/compare.mjs screenshots/local/wN-before screenshots/local/wN-try1 --diff screenshots/local/wN-diff1
# 全エリアの見え方（入口14＋見下ろし14＋一人称2＋タイトル・準備画面）。W5 はタイトルと準備画面をここで見る
node scripts/shots/shoot.mjs screenshots/local/wN-verify --set verify
node scripts/shots/shoot.mjs screenshots/local/w5-ui --set verify --only v17_title,v18_lobby
# fps（§5 の予算）：自分の分と before（3DGAME-before）を続けて測って比べる
node scripts/shots/fps.mjs --gpu default --q both
cd C:\Users\tarut\3DGAME-before ; node scripts/shots/fps.mjs --gpu default --q both ; cd C:\Users\tarut\3DGAME-vu-wN
# 壊れていないか
npm run smoke -- rpg
```

- 撮った絵は `screenshots/local/`（Git に入らない）に置き、自分の before・変更後・`reference/target-*.png` を並べて見る（どの場面がどの目標画像に近いかは §0 の表）
- 撮影ツールは各場面のコンソールエラーを表示する。**コンソールエラー0** を守る
- 評価用の5場面は CSS のアニメーションを止めずに撮るので、HUD の点滅などは撮るたびに少し変わる（その差は無視してよい）。`--set verify` は CSS アニメを最初の状態で止めて撮るので、透明から出てくる演出は消えた状態で写る
- 設定画面・ポーズ・ステージ選択の撮影場面は無い。W5 は遊んで目で確かめる
- before の数値の記録：`screenshots/before/fps_home.json`（家 PC。撮り直した before と同じ時に測ったもの）、`screenshots/before/school/fps.json`（学校 PC）。予算の判定は、記録ではなく同じ時に測った before と比べる
- `C:\Users\tarut\3DGAME-before` は fps と見比べ用の before を測るためだけの作業フォルダ（タグ `visual-before`）。ファイルを変えない・コミットしない

## 7. 完了の条件と報告

**完了の条件（1ラウンド）**

- 担当の範囲で、目標画像との差を自分で3〜5点挙げて直した（評価の場面を優先）
- 自分の before・変更後・目標画像を並べて、どこが良くなったか言える
- `shoot.mjs` で5場面とも OK（コンソールエラー0）、`npm run smoke -- rpg` 通過
- §5 の fps の予算を満たす（`q=low` が同じ時に測った before の 92% 以上）
- 日本語のコミットメッセージで自分のブランチにコミット済み（push はしない。manager が同じリポジトリから取り込む）

**報告**（チャットに出して止まる）：変えたこと／目標画像との差で直した点／`q=low` と `q=high` の fps（5場面の最低値と GPU 名。同じ時に測った before の値と比も）／新しく足した role・glows の kind／凍結ファイルへの依頼（`docs/requests/visual-wN-*.md`）／気になる点・残り

そのあと人間が manager に「W◯完了」と伝え、manager が `visual-upgrade` にマージして、起動・基本操作・撮影の確認をする。

## 8. ワーカーの起動（人間がやる）

manager が作業フォルダ（worktree）・`npm ci`・目標画像のコピーを済ませ、このファイルが入ったコミットまで各作業フォルダを進めてある（各フォルダで `git log -1 --oneline` が `visual-upgrade` と同じ）。PowerShell のタブを5つ開き、1つずつ：

```powershell
cd C:\Users\tarut\3DGAME-vu-w1 ; $env:PORT=3011 ; claude --name vu-w1 --permission-mode acceptEdits
cd C:\Users\tarut\3DGAME-vu-w2 ; $env:PORT=3012 ; claude --name vu-w2 --permission-mode acceptEdits
cd C:\Users\tarut\3DGAME-vu-w3 ; $env:PORT=3013 ; claude --name vu-w3 --permission-mode acceptEdits
cd C:\Users\tarut\3DGAME-vu-w4 ; $env:PORT=3014 ; claude --name vu-w4 --permission-mode acceptEdits
cd C:\Users\tarut\3DGAME-vu-w5 ; $env:PORT=3015 ; claude --name vu-w5 --permission-mode acceptEdits
```

起動したら、そのタブに対応する1本を貼る：

**W1**
```
あなたは見た目改善のワーカー W1（ライティング担当）。docs/visual-plan.md を全部読み、§2 の「W1 ライティング」の範囲だけを編集して、games/rpg の見た目を reference/ の参考画像に近づけて。まず reference/lighting-demo.html を読み、トーンマッピング・露出・影・環境マップ・霧・ブルームの設定と数値のバランスを、src/lighting/ の中だけで移植すること（r170 との違いは §4）。光る物の一覧 world.extra.glows（§3）も使ってよい。画質 low で既定 GPU のノート PC 60fps を守る（§5 の予算）。§7 の完了の条件を満たしたら、報告を出して止まる。
```
**W2**
```
あなたは見た目改善のワーカー W2（材質とキャラクター担当）。docs/visual-plan.md を全部読み、§2 の「W2 材質とキャラクター」の範囲だけを編集して、games/rpg の見た目を reference/ の参考画像に近づけて。ワールドの材質（src/materials/world_mats.js の ctx.mat と role）と、キャラ・ボス・武器の形と質感が担当。外部画像は使えないので、テクスチャは canvas やシェーダで手続き生成し、UV ではなくワールド座標で貼る。画質 low で既定 GPU のノート PC 60fps を守る（§5 の予算）。§7 の完了の条件を満たしたら、報告を出して止まる。
```
**W3**
```
あなたは見た目改善のワーカー W3（ワールド担当）。docs/visual-plan.md を全部読み、§2 の「W3 ワールド」の範囲だけを編集して、games/rpg の見た目を reference/ の参考画像に近づけて。地形・飾り・遠景の形と配置と密度が担当で、当たり判定・迷路の生成・扉の処理は変えない。囲いの内側の床の飾りは高さ 0.02 以下、光る物は world.extra.glows に載せる。大量の物は InstancedMesh で。画質 low で既定 GPU のノート PC 60fps を守る（§5 の予算）。§7 の完了の条件を満たしたら、報告を出して止まる。
```
**W4**
```
あなたは見た目改善のワーカー W4（エフェクト担当）。docs/visual-plan.md を全部読み、§2 の「W4 エフェクト」の範囲だけを編集して、games/rpg の見た目を reference/ の参考画像に近づけて。エリアに漂う空気の演出（src/effects/ambient.js）と、技・ヒット・弾・ボス技の見た目が担当。演出の API の名前と引数の形は変えない。画質 low で既定 GPU のノート PC 60fps を守る（§5 の予算）。§7 の完了の条件を満たしたら、報告を出して止まる。
```
**W5**
```
あなたは見た目改善のワーカー W5（UI 担当）。docs/visual-plan.md を全部読み、§2 の「W5 UI」の範囲だけを編集して、games/rpg の HUD・タイトル・メニュー・準備画面・設定画面を、reference/ の参考画像の作品と並べても見劣りしない作り込みにして（デザインは真似ない）。設定画面に画質の切り替えを足すこと（§5）。画質 low で既定 GPU のノート PC 60fps を守る（§5 の予算）。§7 の完了の条件を満たしたら、報告を出して止まる。
```
