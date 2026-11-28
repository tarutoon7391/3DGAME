# 依頼（W2 → W3）：溶岩の滝を ctx.mat の材質に切り替えてほしい

## 起きていること

- 評価（Round 1）の指摘：05_lava のボスの左右奥の溶岩の滝が「縦縞の入った光る長方形で、ネオン看板や照明パネルに見える」
- 滝は `world/lava_deco.js` の `fallTexture()`（canvas の縦の筋）＋ `MeshBasicMaterial`（W3 の専用の材質）で、W2 の材質（`ctx.mat`）を通っていない。W2 からは直せない

## W2 が用意したもの（このブランチの `materials/world_tex_e.js`・`world_mats.js`）

- role `lavaFall` と質感の種類 `lavafall`：縦の流れの筋（明るさに濃淡）・固まりかけた暗い皮の帯と斑（光らない）・筋の横のうねり。
  `flow` で下へ流れる（時間は SurfaceMaterial が持つので updaters は要らない）。テクスチャはワールド座標で貼る（UV は使わない）

## 直し方の案（W3 の `lava_deco.js`）

```js
// 今：const fallMat = new THREE.MeshBasicMaterial({ map: tex, color: ..., side: THREE.DoubleSide });
const fallMat = ctx.mat(0xff6a20, { emissive: 0xff5a10, emissiveIntensity: 2.6, side: THREE.DoubleSide }, 'lavaFall');
// fallTexture() と tex.offset を動かす updater は要らなくなる（fallMat は ctx.mat なのでエリア破棄で dispose される）
```

- 不規則な縁・下端のしぶきや湯気は形と飾りの担当（W3・W4）。滝の下端に岩や煙の粒を足すと「板」に見えにくくなる
- 山肌を流れる溶岩（`streamsFrom`）も同じ `fallMat` を使っているので、いっしょに変わる（面の向きで投影するので、斜めの面でも伸びない）
