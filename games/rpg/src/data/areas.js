// エリア定義（大きさ・つながり・配置）。形状の組み立ては src/world/*.js
// 座標は XZ 平面（Y が上）。北が -Z。1-1→1-2→1-3 の一方通行（ステージ2 の冥王の城は単独）で、ゲートをくぐると次のエリアへ
//
// 見た目の値は担当ごとの別ファイルにあり、このファイルの最後でエリア定義に合流させる（読む側は AREAS[id].sky などのまま）：
//   空・霧・太陽・松明の光の色 → lighting/area_light.js（W1）
//   地面・迷路の壁・城系の表面の色 → materials/area_surface.js（W2）
//   木や岩の数・飾りの種類・絨毯 → world/area_deco.js（W3）
// ここに残っているのは配置・ゲームの値（当たり判定のある柱・松明・岩盤の位置、ボス、扉など）と、
// 複数の担当が読むフラグ（dark・outdoor・wallH・big・room）。ボスの魔法陣の色（bosses[].circle）もここ
//
// 迷路（maze）：cols×rows マスの完全迷路をシードから生成する（同じシードなら毎回同じ形）。
//   入口は南端の entryCol、出口は北端の exitCol。正解ルート上に「結界」を置き、
//   その手前の番人（guards）を全部倒すと結界が消える＝戦わないと先へ進めない。
//   seals[i].at は正解ルート上の位置（0＝入口、1＝出口）。roamers は脇道などをうろつく雑魚

import { AREA_LIGHT } from '../lighting/area_light.js';
import { AREA_SURFACE } from '../materials/area_surface.js';
import { AREA_DECO } from '../world/area_deco.js';

/** 迷路エリアの外形（範囲・入口・出口ゲート）を作る */
function mazeArea(o) {
  const { cols, rows, cell } = o.maze;
  const hw = (cols * cell) / 2;
  const hd = (rows * cell) / 2;
  const cx = (c) => -hw + (c + 0.5) * cell;
  return {
    ...o,
    bounds: { minX: -hw, maxX: hw, minZ: -hd - 1.5, maxZ: hd },
    spawn: { x: cx(o.maze.entryCol), z: hd - cell / 2 },
    gates: [{ to: o.next, x: cx(o.maze.exitCol), z: -hd - 0.6, label: o.nextLabel }],
  };
}

/**
 * ボス5連戦の回廊（ステージ7〜9）。部屋の区切りはステージ3〜6 と同じで、最後の部屋だけ縦横 big 倍に広げる
 * 狭い部屋の横（最後の部屋の幅まで）は岩盤でふさぐ。bosses は5部屋ぶん（4番目は pair で複数体）
 */
function bossHall(o) {
  const f = o.big || 1;
  const s = o.room || 1; // 全部屋の倍率（ステージ10〜は縦横2倍）。入口（z=50）を起点に z を伸ばす
  const Z = (z) => 50 - (50 - z) * s;
  const w = 22 * s; // ふつうの部屋の半幅
  const hw = w * f;
  const lastZ = Z(-114);
  const minZ = lastZ - 50 * s * f;
  const bz = (lastZ + minZ) / 2 - 4 * s; // 最後の部屋の真ん中より少し奥
  const solids = [
    { minX: -w, maxX: -5, minZ: Z(30), maxZ: 50 },
    { minX: 5, maxX: w, minZ: Z(30), maxZ: 50 },
  ];
  if (f > 1) solids.push({ minX: -hw, maxX: -w, minZ: lastZ, maxZ: 50 }, { minX: w, maxX: hw, minZ: lastZ, maxZ: 50 });
  const rooms = [
    { x: 0, z: Z(12), triggerZ: Z(25), door: 0, respawn: { x: 0, z: 44 } },
    { x: 0, z: Z(-22), triggerZ: Z(-9), door: 1, respawn: { x: 0, z: Z(-0.5) } },
    { x: 0, z: Z(-56), triggerZ: Z(-43), door: 2, respawn: { x: 0, z: Z(-34.5) } },
    { x: 0, z: Z(-94), triggerZ: Z(-77), door: 3, respawn: { x: 0, z: Z(-68.5) } },
    { x: 0, z: bz, triggerZ: lastZ - 6 * s, door: 4, respawn: { x: 0, z: lastZ + 3.5 } },
  ];
  return {
    castle: true, wallH: 3.2, gates: [], pillars: [], torches: [], carpet: false,
    ...o,
    bounds: { minX: -hw, maxX: hw, minZ, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    solids,
    doors: [{ z: Z(30), gap: 3 * s }, { z: Z(-4), gap: 3 * s }, { z: Z(-38), gap: 3 * s }, { z: Z(-72), gap: 3.5 * s }, { z: lastZ, gap: 3.5 * s }],
    bosses: o.bosses.map((bd, i) => {
      const r = { ...rooms[i], ...bd };
      // pair の位置は部屋の中心からのずれ（dx, dz）で書く
      if (bd.pair) r.pair = bd.pair.map((m) => ({ key: m.key, x: r.x + (m.dx || 0), z: r.z + (m.dz || 0) }));
      return r;
    }),
  };
}

/** 縦横2倍の回廊のたいまつ（壁ぞいに並べる） */
const TORCH2 = [[-4.6, 40], [4.6, 40], ...[10, -30, -70, -110, -150, -190, -230, -270, -310, -350].flatMap((z) => [[-43.5, z], [43.5, z]])];

export const AREAS = {
  forest: mazeArea({
    name: '1-1　迷いの森', stage: 1, bgm: 'village', next: 'canyon', nextLabel: '岩の迷宮へ',
    wallH: 2.8,
    camPitch: 0.75, // 迷路は高めの視点で見下ろす（マウスで変えられる）
    maze: { cols: 8, rows: 10, cell: 6, wallT: 1, seed: 1110, entryCol: 3, exitCol: 4 },
    seals: [
      { at: 0.3, guards: ['slime', 'slime'] },
      { at: 0.62, guards: ['slime', 'goblin', 'slime'] },
      { at: 0.93, guards: ['boar', 'goblin', 'slime'] },
    ],
    roamers: ['slime', 'slime', 'slime', 'goblin', 'slime', 'boar', 'goblin', 'slime', 'slime', 'goblin', 'boar', 'slime'],
    signs: [{ key: 'forest', dx: 1.8, dz: -1 }], // 入口のマスからのずれ
  }),

  canyon: mazeArea({
    name: '1-2　岩の迷宮', stage: 2, bgm: 'field', next: 'dungeon', nextLabel: '魔窟へ',
    wallH: 3.2,
    camPitch: 0.8,
    maze: { cols: 9, rows: 11, cell: 6, wallT: 1, seed: 7777, entryCol: 4, exitCol: 4 },
    seals: [
      { at: 0.25, guards: ['slime', 'goblin', 'slime'] },
      { at: 0.55, guards: ['boar', 'goblin', 'slime'] },
      { at: 0.92, guards: ['boar', 'goblin', 'goblin', 'slime'] },
    ],
    roamers: ['goblin', 'slime', 'boar', 'slime', 'goblin', 'slime', 'boar', 'goblin', 'slime', 'boar', 'slime', 'goblin', 'slime'],
    signs: [{ key: 'canyon', dx: 1.8, dz: -1 }],
  }),

  // 1-3（構造は旧仕様のまま。レバー・宝箱・草原へ戻るゲートは撤去し、扉は最初から開いている）
  dungeon: {
    name: '1-3　魔窟', stage: 3, bgm: 'dungeon', dark: true, wallH: 6,
    bounds: { minX: -22, maxX: 22, minZ: -50, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    // 入口通路（x ±5）の両脇は岩盤
    solids: [
      { minX: -22, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 22, minZ: 30, maxZ: 50 },
    ],
    pillars: [[-10, 20], [10, 20], [-10, 4], [10, 4], [-15, -24], [15, -24], [-15, -42], [15, -42]],
    divider: { z: -14.5, gap: 3 }, // ボス部屋との仕切り壁と扉
    torches: [[-4.6, 38], [4.6, 38], [-21.5, 12], [21.5, 12], [-21.5, -10], [21.5, -10], [-4, -15.5], [4, -15.5]],
    enemies: [
      ['skeleton', -6, 24], ['skeleton', 8, 22], ['wraith', 0, 12], ['golem', -14, 8], ['skeleton', 15, 4],
      ['wraith', -16, -4], ['golem', 10, -6], ['skeleton', -4, -6], ['wraith', 16, 26],
    ],
    // ボス（bosses の順に戦う）。triggerZ より奥へ入ると戦闘開始、door はそのとき閉まる扉の番号
    bosses: [{ key: 'galdra', x: 0, z: -34, triggerZ: -18, door: 0 }],
    signs: [{ x: 3.5, z: 34, key: 'dungeon' }],
  },

  // ステージ2：入口通路 → 中ボス1の間 → 中ボス2の間 → 冥王の間 と一直線。各部屋は扉で区切る
  // 部屋に入ると後ろの扉が閉まり、ボスを倒すと次の扉が開く。やられたら「いま戦っているボスの部屋の前」から
  castle: {
    name: 'ステージ2　冥王の城', stage: 4, bgm: 'castle', dark: true, wallH: 7, castle: true,
    bounds: { minX: -20, maxX: 20, minZ: -84, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    solids: [
      { minX: -20, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 20, minZ: 30, maxZ: 50 },
    ],
    // 扉（z の位置と、開口部の半分の幅）。0 は最初から開いている
    doors: [{ z: 30, gap: 3 }, { z: -2, gap: 3 }, { z: -36, gap: 3.5 }],
    pillars: [], // 柱なし（弾幕をよけやすいように部屋は広いまま）
    torches: [[-4.6, 40], [4.6, 40], [-19.5, 14], [19.5, 14], [-19.5, -19], [19.5, -19], [-19.5, -50], [19.5, -50], [-19.5, -68], [19.5, -68]],
    bosses: [
      { key: 'ignis', x: 0, z: 12, triggerZ: 25, door: 0, respawn: { x: 0, z: 44 }, circle: 0xff6d00 },
      { key: 'frosga', x: 0, z: -22, triggerZ: -7, door: 1, respawn: { x: 0, z: 3 }, circle: 0x00b8d4 },
      { key: 'zarvan', x: 0, z: -62, triggerZ: -41, door: 2, respawn: { x: 0, z: -31 }, circle: 0xaa00ff },
    ],
    signs: [{ x: 3.5, z: 42, key: 'castle' }],
  },

  // ステージ3：深淵の回廊。入口通路 → 5つのボスの間（4・5部屋目は2体同時）。作りはステージ2 の城と同じ（world/castle.js）
  abyss: {
    name: 'ステージ3　深淵の回廊', stage: 5, bgm: 'castle', dark: true, wallH: 8, castle: true,
    bounds: { minX: -22, maxX: 22, minZ: -164, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    solids: [
      { minX: -22, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 22, minZ: 30, maxZ: 50 },
    ],
    doors: [{ z: 30, gap: 3 }, { z: -4, gap: 3 }, { z: -38, gap: 3 }, { z: -72, gap: 3.5 }, { z: -114, gap: 3.5 }],
    pillars: [],
    torches: [[-4.6, 40], [4.6, 40], [-21.5, 13], [21.5, 13], [-21.5, -21], [21.5, -21], [-21.5, -55], [21.5, -55], [-21.5, -86], [21.5, -86], [-21.5, -102], [21.5, -102], [-21.5, -130], [21.5, -130], [-21.5, -150], [21.5, -150]],
    bosses: [
      { key: 'golgoth', x: 0, z: 13, triggerZ: 25, door: 0, respawn: { x: 0, z: 44 }, circle: 0x90a4ae, label: '第1の間' },
      { key: 'sylpha', x: 0, z: -21, triggerZ: -9, door: 1, respawn: { x: 0, z: -0.5 }, circle: 0x26a69a, label: '第2の間' },
      { key: 'vexis', x: 0, z: -55, triggerZ: -43, door: 2, respawn: { x: 0, z: -34.5 }, circle: 0x7cb342, label: '第3の間' },
      { x: 0, z: -94, triggerZ: -77, door: 3, respawn: { x: 0, z: -68.5 }, circle: 0xc62828, label: '第4の間（2体同時）',
        pair: [{ key: 'kain', x: -6, z: -94 }, { key: 'abel', x: 6, z: -98 }] },
      { x: 0, z: -140, triggerZ: -120, door: 4, respawn: { x: 0, z: -110.5 }, circle: 0x7c4dff, label: '最後の間（2体同時）',
        pair: [{ key: 'nezal', x: -7, z: -140 }, { key: 'lilith', x: 7, z: -144 }] },
    ],
    signs: [{ x: 3.5, z: 42, key: 'abyss' }],
  },

  // ステージ4：竜の高原（屋外）。広さと部屋の区切りはステージ3 と同じ。ボスは竜・獣・多頭の蛇（人型ではない）
  wilds: {
    name: 'ステージ4　竜の高原', stage: 6, bgm: 'field', wallH: 3.2, castle: true, outdoor: true,
    bounds: { minX: -22, maxX: 22, minZ: -164, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    solids: [
      { minX: -22, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 22, minZ: 30, maxZ: 50 },
    ],
    doors: [{ z: 30, gap: 3 }, { z: -4, gap: 3 }, { z: -38, gap: 3 }, { z: -72, gap: 3.5 }, { z: -114, gap: 3.5 }],
    pillars: [],
    torches: [],
    bosses: [
      { key: 'wyvern', x: 0, z: 12, triggerZ: 25, door: 0, respawn: { x: 0, z: 44 }, circle: 0xff7043, label: '第1の原' },
      { key: 'behemoth', x: 0, z: -22, triggerZ: -9, door: 1, respawn: { x: 0, z: -0.5 }, circle: 0x8d6e63, label: '第2の原' },
      { key: 'hydra', x: 0, z: -56, triggerZ: -43, door: 2, respawn: { x: 0, z: -34.5 }, circle: 0x26a69a, label: '第3の原' },
      { x: 0, z: -94, triggerZ: -77, door: 3, respawn: { x: 0, z: -68.5 }, circle: 0xffca28, label: '第4の原（2体同時）',
        pair: [{ key: 'griffon', x: -7, z: -94 }, { key: 'manticore', x: 7, z: -98 }] },
      { key: 'eldragon', x: 0, z: -142, triggerZ: -120, door: 4, respawn: { x: 0, z: -110.5 }, circle: 0xd50000, label: '竜の玉座' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'wilds' }],
  },

  // ステージ5：黄昏の古戦場（屋外・夕方）。広さと部屋の区切りはステージ3・4 と同じ。夕日を低く横から当てる
  dusk: {
    name: 'ステージ5　黄昏の古戦場', stage: 7, bgm: 'field', wallH: 3.2, castle: true, outdoor: true,
    bounds: { minX: -22, maxX: 22, minZ: -164, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    solids: [
      { minX: -22, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 22, minZ: 30, maxZ: 50 },
    ],
    doors: [{ z: 30, gap: 3 }, { z: -4, gap: 3 }, { z: -38, gap: 3 }, { z: -72, gap: 3.5 }, { z: -114, gap: 3.5 }],
    pillars: [],
    torches: [],
    bosses: [
      { key: 'cerberus', x: 0, z: 12, triggerZ: 25, door: 0, respawn: { x: 0, z: 44 }, circle: 0xff3d00, label: '第1の戦場' },
      { key: 'basilisk', x: 0, z: -22, triggerZ: -9, door: 1, respawn: { x: 0, z: -0.5 }, circle: 0x689f38, label: '第2の戦場' },
      { key: 'firebird', x: 0, z: -56, triggerZ: -43, door: 2, respawn: { x: 0, z: -34.5 }, circle: 0xff6d00, label: '第3の戦場' },
      { x: 0, z: -94, triggerZ: -77, door: 3, respawn: { x: 0, z: -68.5 }, circle: 0xbf360c, label: '第4の戦場（2体同時）',
        pair: [{ key: 'minotaur', x: -7, z: -94 }, { key: 'harpy', x: 7, z: -98 }] },
      { key: 'ragna', x: 0, z: -142, triggerZ: -120, door: 4, respawn: { x: 0, z: -110.5 }, circle: 0xd84315, label: '黄昏の玉座' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'dusk' }],
  },

  // ステージ6：星降る氷原（屋外・夜の雪原）。広さと部屋の区切りはステージ4・5 と同じ。月明かりで青白く
  frost: {
    name: 'ステージ6　星降る氷原', stage: 8, bgm: 'field', wallH: 3.2, castle: true, outdoor: true,
    bounds: { minX: -22, maxX: 22, minZ: -164, maxZ: 50 },
    spawn: { x: 0, z: 44 },
    gates: [],
    solids: [
      { minX: -22, maxX: -5, minZ: 30, maxZ: 50 },
      { minX: 5, maxX: 22, minZ: 30, maxZ: 50 },
    ],
    doors: [{ z: 30, gap: 3 }, { z: -4, gap: 3 }, { z: -38, gap: 3 }, { z: -72, gap: 3.5 }, { z: -114, gap: 3.5 }],
    pillars: [],
    torches: [],
    bosses: [
      { key: 'fenrir', x: 0, z: 12, triggerZ: 25, door: 0, respawn: { x: 0, z: 44 }, circle: 0x80deea, label: '第1の氷原' },
      { key: 'celsia', x: 0, z: -22, triggerZ: -9, door: 1, respawn: { x: 0, z: -0.5 }, circle: 0x4fc3f7, label: '第2の氷原' },
      { key: 'volt', x: 0, z: -56, triggerZ: -43, door: 2, respawn: { x: 0, z: -34.5 }, circle: 0xffee58, label: '第3の氷原' },
      { x: 0, z: -94, triggerZ: -77, door: 3, respawn: { x: 0, z: -68.5 }, circle: 0x7c4dff, label: '第4の氷原（2体同時）',
        pair: [{ key: 'jotun', x: -7, z: -94 }, { key: 'nox', x: 7, z: -98 }] },
      { key: 'astral', x: 0, z: -142, triggerZ: -120, door: 4, respawn: { x: 0, z: -110.5 }, circle: 0xb388ff, label: '星の祭壇' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'frost' }],
  },

  // ステージ7：蒼海の神殿（海の底の神殿）。最後の部屋は縦横2倍で、クラーケンも2倍
  sea: bossHall({
    name: 'ステージ7　蒼海の神殿', stage: 9, bgm: 'castle', dark: true, wallH: 7, big: 2,
    torches: [[-4.6, 40], [4.6, 40], [-21.5, 13], [21.5, 13], [-21.5, -21], [21.5, -21], [-21.5, -55], [21.5, -55], [-21.5, -90], [21.5, -90], [-43.5, -140], [43.5, -140], [-43.5, -190], [43.5, -190]],
    bosses: [
      { key: 'siren', circle: 0x4dd0e1, label: '第1の間' },
      { key: 'kingcrab', circle: 0xff7043, label: '第2の間' },
      { key: 'leviath', circle: 0x1e88e5, label: '第3の間' },
      { circle: 0x26a69a, label: '第4の間（2体同時）', pair: [{ key: 'triton', dx: -7 }, { key: 'gazer', dx: 7, dz: -4 }] },
      { key: 'kraken', circle: 0x7b1fa2, label: '深淵の大広間' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'sea' }],
  }),

  // ステージ8：灼熱の火山（屋外の火口）。最後の部屋は縦横2倍で、ムスペルも2倍
  lava: bossHall({
    name: 'ステージ8　灼熱の火山', stage: 10, bgm: 'field', outdoor: true, big: 2,
    bosses: [
      { key: 'salamander', circle: 0xff5722, label: '第1の火口' },
      { key: 'lavaworm', circle: 0xff9100, label: '第2の火口' },
      { key: 'ifrit', circle: 0xffab00, label: '第3の火口' },
      { circle: 0xd50000, label: '第4の火口（2体同時）', pair: [{ key: 'vulcan', dx: -7 }, { key: 'blaze', dx: 7, dz: -4 }] },
      { key: 'muspel', circle: 0xff3d00, label: '巨神の火口' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'lava' }],
  }),

  // ステージ9：星海の果て（宇宙）。4番目は3体同時。最後の部屋は縦横3倍で、宇宙怪獣も3倍
  space: bossHall({
    name: 'ステージ9　星海の果て', stage: 11, bgm: 'castle', outdoor: true, big: 3,
    bosses: [
      { key: 'xeno', circle: 0x18ffff, label: '第1の宙域' },
      { key: 'oculus', circle: 0xb388ff, label: '第2の宙域' },
      { key: 'orion', circle: 0xffd740, label: '第3の宙域' },
      { circle: 0xff4081, label: '第4の宙域（3体同時）', pair: [{ key: 'luna', dx: -9, dz: 2 }, { key: 'sol', dx: 0, dz: -6 }, { key: 'nova', dx: 9, dz: 2 }] },
      { key: 'galactos', circle: 0xff4081, label: '銀河の果て' },
    ],
    signs: [{ x: 3.5, z: 42, key: 'space' }],
  }),

  // ステージ10〜12：全部屋が縦横2倍。各部屋ボス2体、最後の部屋は3体。ボスは体3倍・範囲2.4倍・弾2倍（data/bosskit.js の HUGE）
  // ステージ10：天空の城（雲の上の屋外）
  sky: bossHall({
    name: 'ステージ10　天空の城', stage: 12, bgm: 'field', outdoor: true, room: 2,
    bosses: [
      { circle: 0xb2ff59, label: '嵐の間（2体）', pair: [{ key: 'gale', dx: -14 }, { key: 'vortex', dx: 14, dz: -6 }] },
      { circle: 0xffd54f, label: '騎士団の間（2体）', pair: [{ key: 'seraph', dx: -12 }, { key: 'azure', dx: 14, dz: -8 }] },
      { circle: 0x81d4fa, label: '雲の間（2体）', pair: [{ key: 'nimbus', dx: -14 }, { key: 'sylph', dx: 14, dz: -6 }] },
      { circle: 0xffee58, label: '雷の間（2体）', pair: [{ key: 'pegasus', dx: -14 }, { key: 'thor', dx: 14, dz: -4 }] },
      { circle: 0xfff8e1, label: '天の玉座（3体）', pair: [{ key: 'michael', dx: -20, dz: 4 }, { key: 'gabriel', dx: 0, dz: -12 }, { key: 'bahamut', dx: 20, dz: 4 }] },
    ],
    signs: [{ x: 3.5, z: 42, key: 'sky' }],
  }),

  // ステージ11：機械要塞（金属の屋内）
  machine: bossHall({
    name: 'ステージ11　機械要塞', stage: 13, bgm: 'castle', dark: true, wallH: 9, room: 2,
    torches: TORCH2,
    bosses: [
      { circle: 0xff1744, label: '迎撃区画（2体）', pair: [{ key: 'turret', dx: -14 }, { key: 'hornet', dx: 14, dz: -6 }] },
      { circle: 0xff8f00, label: '整備区画（2体）', pair: [{ key: 'cerbmk', dx: -14 }, { key: 'rivet', dx: 14, dz: -6 }] },
      { circle: 0xffab00, label: '採掘区画（2体）', pair: [{ key: 'driller', dx: -14 }, { key: 'aegis', dx: 14, dz: -8 }] },
      { circle: 0x18ffff, label: '兵器区画（2体）', pair: [{ key: 'gearknight', dx: -12 }, { key: 'buster', dx: 14, dz: -8 }] },
      { circle: 0xd500f9, label: '要塞の心臓（3体）', pair: [{ key: 'juggernaut', dx: 0, dz: -10 }, { key: 'omega', dx: -20, dz: 4 }, { key: 'mechadragon', dx: 20, dz: 4 }] },
    ],
    signs: [{ x: 3.5, z: 42, key: 'machine' }],
  }),

  // ステージ12：冥界（暗い地下の宮殿）
  hell: bossHall({
    name: 'ステージ12　冥界', stage: 14, bgm: 'castle', dark: true, wallH: 9, room: 2,
    torches: TORCH2,
    bosses: [
      { circle: 0xff3d00, label: '冥府の門（2体）', pair: [{ key: 'hellhound', dx: -14 }, { key: 'necro', dx: 14, dz: -8 }] },
      { circle: 0x76ff03, label: '処刑場（2体）', pair: [{ key: 'thanatos', dx: -12 }, { key: 'dullahan', dx: 14, dz: -6 }] },
      { circle: 0xd50000, label: '骨の谷（2体）', pair: [{ key: 'bonedragon', dx: -14 }, { key: 'gehenna', dx: 14, dz: -8 }] },
      { circle: 0x6200ea, label: '魂の淵（2体）', pair: [{ key: 'souleater', dx: -14 }, { key: 'hecate', dx: 14, dz: -8 }] },
      { circle: 0xff3d00, label: '冥王の玉座（3体）', pair: [{ key: 'hades', dx: 0, dz: -10 }, { key: 'persephone', dx: -20, dz: 4 }, { key: 'nidhogg', dx: 20, dz: 4 }] },
    ],
    signs: [{ x: 3.5, z: 42, key: 'hell' }],
  }),
};

// 見た目の値（担当ごとの別ファイル）をエリア定義に合流させる。読む側はこれまでどおり AREAS[id].sky・.ground・.trees などで読める
for (const [id, def] of Object.entries(AREAS)) Object.assign(def, AREA_DECO[id], AREA_SURFACE[id], AREA_LIGHT[id]);


/** ステージの順番（つづきから・移行用） */
export const AREA_ORDER = ['forest', 'canyon', 'dungeon', 'castle', 'abyss', 'wilds', 'dusk', 'frost', 'sea', 'lava', 'space', 'sky', 'machine', 'hell'];

/** 古いセーブ（version 1）のエリア id → 新しい id */
export const OLD_AREA_MAP = { village: 'forest', field: 'canyon', dungeon: 'dungeon' };

/**
 * タイトルで選ぶステージ（コース）。areas はそのコースに含まれるエリア、recKey はセーブの記録の置き場所
 * ステージ1 は旧来の3エリア（ガルドラ撃破でクリア）、ステージ2 は冥王の城だけ（冥王撃破でクリア）
 */
export const COURSES = [
  {
    key: 'cave', label: 'ステージ1', name: '魔窟の主', start: 'forest', areas: ['forest', 'canyon', 'dungeon'], recKey: 'records',
    desc: '迷路2つを抜けて、魔窟の主ガルドラを倒す', clearMsg: '魔窟の主ガルドラを討ち取った！',
  },
  {
    key: 'castle', label: 'ステージ2', name: '冥王の城', start: 'castle', areas: ['castle'], recKey: 'records2',
    desc: '中ボス2連戦のあと冥王と戦う弾幕ボスラッシュ（難しい）', clearMsg: '冥王ザルヴァーンを討ち取った！',
  },  {
    key: 'abyss', label: 'ステージ3', name: '深淵の回廊', start: 'abyss', areas: ['abyss'], recKey: 'records3',
    desc: 'ボス5連戦。4戦目と5戦目は2体同時。ステージ2 より硬く、攻撃も重い', clearMsg: '深淵の王と女王を討ち果たした！',
  },  {
    key: 'wilds', label: 'ステージ4', name: '竜の高原', start: 'wilds', areas: ['wilds'], recKey: 'records4',
    desc: '屋外でドラゴンや魔獣と5連戦。4戦目は2体同時、最後は古竜', clearMsg: '古竜エルドラードを打ち倒した！',
  },  {
    key: 'dusk', label: 'ステージ5', name: '黄昏の古戦場', start: 'dusk', areas: ['dusk'], recKey: 'records5',
    desc: '夕暮れの戦場で魔獣と5連戦。4戦目は2体同時、最後は黄昏竜ラグナ', clearMsg: '黄昏竜ラグナを打ち倒した！',
  },  {
    key: 'frost', label: 'ステージ6', name: '星降る氷原', start: 'frost', areas: ['frost'], recKey: 'records6',
    desc: '夜の雪原で5連戦。4戦目は2体同時、最後は星喰いの竜アストラル', clearMsg: '星喰いの竜アストラルを打ち倒した！',
  },  {
    key: 'sea', label: 'ステージ7', name: '蒼海の神殿', start: 'sea', areas: ['sea'], recKey: 'records7',
    desc: '海の底の神殿で5連戦。4戦目は2体同時、最後は2倍の広間で巨大なクラーケン', clearMsg: '深淵の主クラーケンを沈めた！',
  },  {
    key: 'lava', label: 'ステージ8', name: '灼熱の火山', start: 'lava', areas: ['lava'], recKey: 'records8',
    desc: '溶岩の火口で5連戦。残る溶岩に注意。最後は2倍の火口で巨神ムスペル', clearMsg: '溶岩の巨神ムスペルを打ち砕いた！',
  },  {
    key: 'space', label: 'ステージ9', name: '星海の果て', start: 'space', areas: ['space'], recKey: 'records9',
    desc: '宇宙で5連戦。4戦目は3体同時、最後は9倍の宙域で宇宙怪獣ギャラクトス', clearMsg: '宇宙怪獣ギャラクトスを打ち倒した！',
  },  {
    key: 'sky', label: 'ステージ10', name: '天空の城', start: 'sky', areas: ['sky'], recKey: 'records10',
    desc: '雲の上の城。どの部屋も巨大なボスが2体、最後は天使2体と天空竜の3体同時', clearMsg: '天の玉座を制した！',
  },  {
    key: 'machine', label: 'ステージ11', name: '機械要塞', start: 'machine', areas: ['machine'], recKey: 'records11',
    desc: '巨大兵器だらけの要塞。どの部屋も2体、最後は主砲・指揮官・機械竜の3体同時', clearMsg: '要塞の心臓を止めた！',
  },  {
    key: 'hell', label: 'ステージ12', name: '冥界', start: 'hell', areas: ['hell'], recKey: 'records12',
    desc: '死者の国。どの部屋も2体、最後は冥王・冥妃・冥界竜の3体同時', clearMsg: '冥王ハデスを打ち倒した！',
  },



];

/** エリア id → そのエリアを含むコース */
export function courseOf(area) {
  return COURSES.find((c) => c.areas.includes(area)) || COURSES[0];
}
