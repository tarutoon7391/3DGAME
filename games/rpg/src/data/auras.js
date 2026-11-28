// 設置エリア・常時オーラの見た目（調整用の数値）。処理は src/auras.js、描き方は src/effects/area_*.js
//
// 1つのエリアは次の重ね合わせ（どれもシェーダで、地面の板1枚＋縁の光の壁1本＋粒）
//   塗り   … 地面の円。中心はうすく縁ほど濃い（fill・edge）。地面を暗くする種類もある（dark：焦げ・毒の沼・影）
//   模様   … 種類ごとの地面の模様（pat：波紋・光の筋・六角・ひび・泡・渦…）
//   縁     … 範囲の境目のくっきりした線（rim）と、内側を回る模様の帯（rune：回復＝十字、強化＝山形、守り＝六角…）
//   光の壁 … 縁から立ち上がる低い光（wall。一人称でも境目が見える）。残り時間が減ると低くなる
//   粒     … 種類ごとに湧く粒（emit：光の粒・炎・火花・冷気・泡・吸い込まれる筋…。時間あたりの数で出す）
//   置き物 … トーテムの柱とつながる光（totem）、氷の結晶（crystals）、守りのドーム（dome）
//   マーク … 真ん中に浮かぶ看板（emblem。設置エリアだけ）
// 予兆（赤い円）を隠さないよう、床の板は y=0.035、塗りは控えめ、明るいのは縁の線だけにする

// ---- 系統ごとの見た目（どの技がどれかは ZONE_SKILL） ----
//  系統     使う技                                         地面                       縁の帯   粒
//  heal     お弁当・野戦病院・僧侶のオーラ・回復の場       やわらかい塗り＋外へ広がる波紋  十字     昇る光の粒
//  holy     聖別・知恵の泉・聖水                           回る光の筋（後光）          十字     光の粒＋昇る光の筋
//  nature   薬草投げ・森の目覚め・花壇・満開              まだらの木漏れ日            葉       緑の光の粒
//  water    癒しの泉                                       揺れる水の光（コースティクス）＋波紋  波  泡
//  buff     トーテム全部（戦い・癒し・祖霊・若木・龍穴・魔力展開）  六芒星の魔法陣と放射の線  山形  昇る火花＋トーテムの柱とつながる光
//  ward     守護結界・盾の設置・城壁                       六角の網                    六角     ドームのきらめき（＋光のドーム）
//  mirror   鏡の盾・鏡の世界                              六角の網（虹色）            六角     きらめき（＋虹色のドーム）
//  fire     ナパーム                                       焦げた地面と残り火のひび    炎       炎・火の粉・煙
//  storm    雷嵐・雷雨・大嵐                              暗い地面に走る稲妻の筋（ちらつく）  稲妻  火花のはじけ
//  frost    氷原                                           霜のひびときらめき          雪の結晶  冷気のもや＋縁に氷の結晶
//  poison   毒沼                                           暗い緑の沼と泡              とげ     泡がはじける＋毒のもや
//  gravity  重力井戸・ブラックホール                      中心へ巻く渦（中心ほど暗い）  魔     縁から吸い込まれる筋
//  shadow   影の牢・鎖の牢獄                              にじむ影                    魔       黒いもや
//  blade    ナイフの雨                                     刃の傷あと                  とげ     金属のきらめき
//  thorn    茨の罠                                         暗い緑のまだら              葉       —
//  tempo    吟遊詩人のオーラ                              五線譜の線                  音符     音の光（まばら）
//  trap     罠（トラバサミ・爆薬罠）・地雷                縁に黄と黒の注意の斜線      罠       —
//  hazard   上のどれでもない敵用のエリア（予備）          —                           とげ     —
//
// 数値：fill 塗り / edge 縁の内側のにじみ / rim 縁の線 / back 帯の下と縁の外を少し暗くする（明るい地面で光を沈ませない）/ dark 地面を暗くする強さ / pat 模様の種類 / pp 模様の値 [大きさ, 速さ, 濃さ, おまけ]
//       rune 縁の帯の模様（effects/area_tex.js の RUNE_ROW）/ runeA 帯の濃さ / spin 帯の回る速さ（rad/秒）/ flick 縁のちらつき
//       wall 光の壁の高さ（m）/ wallA 壁の明るさ / wallV 壁の流れる速さ / base 系統の色（技の色と tint の割合で混ぜる）/ hot 明るい所の色
//       emit 粒の出し方（effects/area_emit.js）/ props 置き物 / emblem 真ん中のマーク（auratex.js）
export const PAT = { none: 0, ripple: 1, rays: 2, hex: 3, cracks: 4, bubbles: 5, spiral: 6, mottle: 7, caustic: 8, stripes: 9, staff: 10, spokes: 11 };

export const ZONE_STYLE = {
  heal: { fill: 0.08, edge: 0.3, rim: 1.2, back: 0.2, dark: 0, pat: 'ripple', pp: [2.2, 0.55, 0.3, 0], rune: 'heal', runeA: 0.9, spin: 0.22, flick: 0, wall: 0.75, wallA: 0.55, wallV: 0.35, base: 0x6ff0a0, tint: 0.25, hot: 0xfff2b0, emit: 'motes', emblem: 'plus' },
  holy: { fill: 0.09, edge: 0.3, rim: 1.3, back: 0.22, dark: 0, pat: 'rays', pp: [9, 0.25, 0.34, 0], rune: 'heal', runeA: 0.95, spin: 0.18, flick: 0, wall: 0.85, wallA: 0.6, wallV: 0.45, base: 0xffcf4a, tint: 0.3, hot: 0xfffbe6, emit: 'holy', emblem: 'plus' },
  nature: { fill: 0.07, edge: 0.28, rim: 1.1, back: 0.2, dark: 0.08, pat: 'mottle', pp: [5, 0.04, 0.36, 0], rune: 'nature', runeA: 0.9, spin: 0.16, flick: 0, wall: 0.6, wallA: 0.45, wallV: 0.3, base: 0x86d43c, tint: 0.4, hot: 0xeaffc4, emit: 'leaf', emblem: 'plus' },
  water: { fill: 0.09, edge: 0.3, rim: 1.2, back: 0.2, dark: 0.05, pat: 'caustic', pp: [3.5, 0.06, 0.55, 0], rune: 'water', runeA: 0.85, spin: 0.2, flick: 0, wall: 0.7, wallA: 0.5, wallV: 0.3, base: 0x2fa8ff, tint: 0.45, hot: 0xdff6ff, emit: 'water', emblem: 'plus' },
  buff: { fill: 0.06, edge: 0.3, rim: 1.3, back: 0.22, dark: 0, pat: 'spokes', pp: [6, 0.12, 0.6, 0], rune: 'buff', runeA: 1.0, spin: 0.3, flick: 0, wall: 0.9, wallA: 0.55, wallV: 0.6, base: 0xffbf2e, tint: 0.55, hot: 0xfff3cf, emit: 'rise', emblem: 'arrow' },
  ward: { fill: 0.06, edge: 0.3, rim: 1.35, back: 0.22, dark: 0, pat: 'hex', pp: [0.9, 0.05, 0.45, 0], rune: 'ward', runeA: 0.95, spin: 0.12, flick: 0, wall: 0.35, wallA: 0.45, wallV: 0.2, base: 0x4ea6ff, tint: 0.45, hot: 0xe2f2ff, emit: 'glint', emblem: 'shield', props: 'dome' },
  mirror: { fill: 0.07, edge: 0.32, rim: 1.35, back: 0.2, dark: 0, pat: 'hex', pp: [0.7, 0.08, 0.5, 1], rune: 'ward', runeA: 0.95, spin: 0.2, flick: 0, wall: 0.35, wallA: 0.5, wallV: 0.25, base: 0x8fe3ff, tint: 0.4, hot: 0xffffff, emit: 'glint', emblem: 'shield', props: 'dome' },
  fire: { fill: 0.05, edge: 0.4, rim: 1.25, back: 0.25, dark: 0.42, pat: 'cracks', pp: [2.6, 3.0, 1.1, 0], rune: 'fire', runeA: 0.85, spin: -0.35, flick: 0.75, wall: 0.6, wallA: 0.5, wallV: 1.1, base: 0xff5a1f, tint: 0.4, hot: 0xffc46b, emit: 'fire' },
  storm: { fill: 0.05, edge: 0.32, rim: 1.25, back: 0.25, dark: 0.22, pat: 'cracks', pp: [1.25, 0, 1.4, 1], rune: 'storm', runeA: 0.9, spin: -0.5, flick: 0.85, wall: 0.55, wallA: 0.45, wallV: 1.5, base: 0x7fb6ff, tint: 0.75, hot: 0xf4f9ff, emit: 'storm' },
  frost: { fill: 0.08, edge: 0.38, rim: 1.3, back: 0.18, dark: 0, pat: 'cracks', pp: [2.0, 0.6, 0.6, 2], rune: 'frost', runeA: 0.9, spin: 0.1, flick: 0, wall: 0.5, wallA: 0.45, wallV: 0.15, base: 0x7fd0ff, tint: 0.4, hot: 0xffffff, emit: 'frost', props: 'crystals' },
  poison: { fill: 0.06, edge: 0.35, rim: 1.15, back: 0.25, dark: 0.42, pat: 'bubbles', pp: [1.4, 2.2, 0.8, 0], rune: 'hazard', runeA: 0.8, spin: -0.3, flick: 0.2, wall: 0.45, wallA: 0.4, wallV: 0.4, base: 0x74f522, tint: 0.5, hot: 0xeaffb0, emit: 'poison' },
  gravity: { fill: 0.06, edge: 0.4, rim: 1.25, back: 0.25, dark: 0.55, pat: 'spiral', pp: [4, 1.6, 0.7, 1.4], rune: 'arcane', runeA: 0.9, spin: 0.9, flick: 0.1, wall: 0.4, wallA: 0.4, wallV: -0.5, base: 0x8a5cff, tint: 0.4, hot: 0xe6dcff, emit: 'gravity' },
  shadow: { fill: 0.04, edge: 0.3, rim: 1.0, back: 0.3, dark: 0.55, pat: 'mottle', pp: [4, 0.05, 0.45, 1], rune: 'arcane', runeA: 0.8, spin: -0.25, flick: 0.15, wall: 0.45, wallA: 0.35, wallV: 0.3, base: 0x8e63d6, tint: 0.3, hot: 0xd9c8ff, emit: 'shadow' },
  blade: { fill: 0.05, edge: 0.28, rim: 1.15, back: 0.22, dark: 0.12, pat: 'cracks', pp: [1.6, 0, 0.6, 3], rune: 'hazard', runeA: 0.85, spin: -0.6, flick: 0.2, wall: 0.4, wallA: 0.4, wallV: 0.8, base: 0xb8c7cf, tint: 0.4, hot: 0xffffff, emit: 'blade' },
  thorn: { fill: 0.05, edge: 0.3, rim: 1.1, back: 0.25, dark: 0.3, pat: 'mottle', pp: [3, 0.03, 0.3, 0], rune: 'nature', runeA: 0.85, spin: -0.2, flick: 0.1, wall: 0.45, wallA: 0.4, wallV: 0.3, base: 0x7cb342, tint: 0.5, hot: 0xdcedc8, emit: 'none' },
  hazard: { fill: 0.06, edge: 0.3, rim: 1.15, back: 0.22, dark: 0.15, pat: 'none', pp: [1, 0, 0, 0], rune: 'hazard', runeA: 0.85, spin: -0.5, flick: 0.3, wall: 0.45, wallA: 0.4, wallV: 0.6, base: 0xffffff, tint: 0.85, hot: 0xffffff, emit: 'none' },
  tempo: { fill: 0.05, edge: 0.26, rim: 1.1, back: 0.15, dark: 0, pat: 'staff', pp: [1, 0, 0.55, 0], rune: 'tempo', runeA: 0.9, spin: 0.4, flick: 0, wall: 0.4, wallA: 0.4, wallV: 0.4, base: 0xff7eb6, tint: 0.5, hot: 0xffe6f0, emit: 'notes', emblem: 'note' },
  trap: { fill: 0.0, edge: 0.18, rim: 0.9, back: 0.15, dark: 0.25, pat: 'stripes', pp: [0.55, 0.15, 0.75, 0], rune: 'trap', runeA: 0, spin: 0, flick: 0, wall: 0, wallA: 0, wallV: 0, base: 0xffc400, tint: 0.15, hot: 0xfff3c4, emit: 'none' },
};

/** 技ごとの系統（無い技は auras.js の zoneType で回復・強化・守り・危険から選ぶ） */
export const ZONE_SKILL = {
  consecrate: 'holy', wisdomfield: 'holy', c_exorcist: 'holy',
  picnic: 'heal', fieldhospital: 'heal',
  herbtoss: 'nature', wildgrowth: 'nature', flowerbed: 'nature', blossom: 'nature',
  holyspring: 'water',
  napalm: 'fire',
  tempest: 'storm', thunderstorm: 'storm', hurricane: 'storm',
  icefield: 'frost',
  toxicpool: 'poison',
  gravwell: 'gravity', blackhole: 'gravity',
  shadowprison: 'shadow', chainprison: 'shadow',
  knifestorm: 'blade',
  c_thornknight: 'thorn',
  mirrorwall: 'mirror', mirrorworld: 'mirror',
};

/** 守りのエリアの色（重騎士の守護結界は技の色が無い） */
export const WARD_COLOR = 0x90caf9;

/** いつも出ているオーラ（職業の特性）。範囲は data/jobs.js の auraRadius */
export const PASSIVE_AURAS = {
  priest: { type: 'heal', color: 0xfff59d }, // 周囲6mの味方は毎秒 HP 回復
  bard: { type: 'tempo', color: 0xf48fb1 }, // 周囲8mの味方の Q が早く戻る
};

/** 常時オーラは設置エリアより控えめに（ずっと出ているので）。粒の数もこの倍 */
export const PASSIVE_DIM = 0.45;

/** 自分が味方のエリアの中にいるとき、塗りと縁をこの倍だけ明るく（入っているのがわかる） */
export const INSIDE_BOOST = 1.6;

/** 残り何秒から点滅して「もうすぐ消える」を知らせるか */
export const BLINK_BEFORE_END = 1.5;

/** 置いた瞬間の広がり（秒）と、消えるときのしぼみ（秒） */
export const DEPLOY = { grow: 0.28, fade: 0.35 };

/** 範囲回復・範囲強化を使った瞬間の波紋（輪が広がって範囲の大きさを見せる） */
export const PULSE = { grow: 0.32, hold: 0.5, fill: 0.35 };

/** 前の形（auras.js の AURA_STYLE を読むコードのため）：系統 → 回る模様・マーク */
export const AURA_STYLE = Object.fromEntries(Object.entries(ZONE_STYLE).map(([k, s]) => [k, { ...s, pattern: s.rune, emblem: s.emblem || null }]));
