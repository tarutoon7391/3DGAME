// スキル欄・タッチのボタンの紋章アイコン（インライン SVG。画像ファイルは使わない）
// ・32x32 の升に、線 2px の金の絵（ICON_DEFS の金のグラデーション。無ければ currentColor）。class="f" は塗り、"d" は塗りの上の暗い所、
//   "k" は塗りの上の暗い線、"m" は細めの線、"t" は細くて薄い線、"w" は太い線（見た目は ui/hud_skill.css の .hud-ico）
// ・技の名前の言葉から絵を選び（RULES。上から順に最初に当たった物）、当たらなければ技の種類（kind）から選ぶ
// ・技の系統（攻撃・守り・移動・回復と強化・自分の強化・弱体）で枠の地の色を変える（TYPE）
// 職業は80種・技は450ほどあるので、1つずつ描かずに「言葉 → 絵」の決まりで選ぶ

/** 絵（32x32 の升の中身） */
const P = {
  slash: '<path class="f" d="M4 27C8 15 17 6.5 28 4C21 9.5 14 16.5 8 27.5Z"/><path class="t" d="M12 26.5C15 22 18.5 18.5 23 15.5M16.5 29C19 26 21.5 23.5 25 21.5"/>',
  thrust: '<path d="M5 27L19.5 12.5"/><path class="f" d="M28.5 3.5L17 8.5L23.5 15Z"/><path d="M15.5 10.5L21.5 16.5"/><path class="t" d="M3 20L9 14M12 29L18 23"/>',
  counter: '<path d="M6 5L21 20M26 5L11 20"/><path d="M17.5 23.5L24.5 16.5M7.5 16.5L14.5 23.5"/><path class="w" d="M21.5 20.5L26 25M10.5 20.5L6 25"/><path class="f" d="M16 8.5L17.3 11.7L20.5 13L17.3 14.3L16 17.5L14.7 14.3L11.5 13L14.7 11.7Z"/>',
  sword: '<path class="f" d="M27.5 3.5L26 9.5L13 22.5L9.5 19L22 6.5Z"/><path class="w" d="M7.5 16.5L15.5 24.5"/><path class="w" d="M11 21L6 26"/><circle class="f" cx="4.8" cy="27.2" r="2.2"/>',
  arrow: '<path d="M5 27L21 11"/><path class="f" d="M28 4L17.5 7.5L24.5 14.5Z"/><path d="M5 27V21.5M5 27H10.5M8.5 23.5V18.5M8.5 23.5H13.5"/>',
  arrows: '<path d="M8 4V20M16 8V24M24 4V20"/><path class="f" d="M4.5 18H11.5L8 24.5ZM12.5 22H19.5L16 28.5ZM20.5 18H27.5L24 24.5Z"/><path class="t" d="M6 3.5L8 6L10 3.5M14 7.5L16 10L18 7.5M22 3.5L24 6L26 3.5"/>',
  shot: '<path class="f" d="M11.5 11H20.5C25 11 28.5 13.5 28.5 16C28.5 18.5 25 21 20.5 21H11.5Z"/><path class="d" d="M13.5 11H16V21H13.5Z"/><path d="M2.5 12H8M4.5 16H9M2.5 20H8"/>',
  bomb: '<circle class="f" cx="13.5" cy="19" r="9"/><path class="w" d="M19.5 12.5L21.5 10.5"/><path d="M21.5 10.5C23 8 25 7 27 7.5"/><path class="m" d="M27.5 2.5V4.5M31 7.5H29M30 4L28.6 5.4"/><path class="k" d="M8.5 17A5.5 5.5 0 0 1 12 13.5"/>',
  fire: '<path class="f" d="M16 2.5C17.5 8 25 11 25 19.5A9 9 0 0 1 7 19.5C7 14.5 10 12 11.5 8C13 11 14 12.5 15.5 13.5C15 9.5 15 6 16 2.5Z"/><path class="d" d="M16 16C17.2 18.5 20 20 20 23A4 4 0 0 1 12 23C12 20.5 14.5 19 16 16Z"/>',
  ice: '<path d="M16 3L16 29M4.7 9.5L27.3 22.5M4.7 22.5L27.3 9.5"/><path class="m" d="M19.6 5.5L16 9L12.4 5.5M8.7 7.6L9.9 12.5L5.1 13.9M5.1 18.1L9.9 19.5L8.7 24.4M12.4 26.5L16 23L19.6 26.5M23.3 24.4L22.1 19.5L26.9 18.1M26.9 13.9L22.1 12.5L23.3 7.6"/>',
  bolt: '<path class="f" d="M18.5 2.5L7 18H14.5L12 29.5L25 13H17.5L20.5 2.5Z"/>',
  heal: '<circle class="t" cx="16" cy="16" r="13"/><path class="f" d="M13 5.5H19V13H26.5V19H19V26.5H13V19H5.5V13H13Z"/>',
  shield: '<path d="M16 3L27 7V15C27 21.5 22.5 26.5 16 29C9.5 26.5 5 21.5 5 15V7Z"/><path class="f" d="M16 6.5V25.5C11.5 23.5 8.5 19.5 8.5 15V9.2Z"/>',
  ward: '<path d="M3 25.5H29"/><path d="M5 25.5A11 11 0 0 1 27 25.5"/><path class="m" d="M10 25.5A6 6 0 0 1 22 25.5"/><path class="f" d="M16 2.5L17.2 6.3L21 7.5L17.2 8.7L16 12.5L14.8 8.7L11 7.5L14.8 6.3Z"/>',
  note: '<path class="f" d="M12 6.5L26 3V7.5L12 11Z"/><path d="M13 9V24M25 5.5V21"/><ellipse class="f" cx="9.5" cy="24.5" rx="4" ry="3" transform="rotate(-20 9.5 24.5)"/><ellipse class="f" cx="21.5" cy="21.5" rx="4" ry="3" transform="rotate(-20 21.5 21.5)"/>',
  roar: '<path d="M4 13V19H9L20 25.5V6.5L9 13Z"/><path d="M9 13V19"/><path class="m" d="M24 12C25.5 14.5 25.5 17.5 24 20M27.5 9C30.5 13.5 30.5 18.5 27.5 23"/>',
  dash: '<path class="w" d="M5 8L13 16L5 24M14.5 8L22.5 16L14.5 24"/><path class="m" d="M24 10.5L29.5 16L24 21.5"/>',
  leap: '<path d="M4 27.5C6.5 13 18 6 25 17"/><path class="f" d="M28.5 22.5L20.5 19.5L26.5 14Z"/><path class="t" d="M2.5 29.5H10M20 29.5H29.5"/>',
  blink: '<circle cx="7.5" cy="23.5" r="3.5"/><path class="m" stroke-dasharray="2 3" d="M11 21C14 13.5 17.5 10.5 21.5 10"/><path class="f" d="M24.5 3.5L26 8L30.5 9.5L26 11L24.5 15.5L23 11L18.5 9.5L23 8Z"/>',
  burst: '<circle class="f" cx="16" cy="16" r="5"/><path d="M23.4 19.1L29.4 21.5M19.1 23.4L20.6 27.1M12.9 23.4L10.5 29.4M8.6 19.1L4.9 20.6M8.6 12.9L2.6 10.5M12.9 8.6L11.4 4.9M19.1 8.6L21.5 2.6M23.4 12.9L27.1 11.4"/>',
  curse: '<path d="M16 16A1.5 1.5 0 0 1 19 16A3 3 0 0 1 13 16A4.5 4.5 0 0 1 22 16A6 6 0 0 1 10 16A7.5 7.5 0 0 1 25 16A9 9 0 0 1 7 16"/>',
  skull: '<path d="M16 3.5C9.5 3.5 5.5 8.5 5.5 14.5C5.5 18.5 7.5 21 9.5 22V27H22.5V22C24.5 21 26.5 18.5 26.5 14.5C26.5 8.5 22.5 3.5 16 3.5Z"/><circle class="f" cx="11.5" cy="15" r="2.8"/><circle class="f" cx="20.5" cy="15" r="2.8"/><path class="f" d="M16 18.5L14.3 21.5H17.7Z"/><path class="m" d="M13 27V24M16 27V24M19 27V24"/>',
  poison: '<path class="f" d="M13 4C13 4 5 13.5 5 19.5A8 8 0 0 0 21 19.5C21 13.5 13 4 13 4Z"/><circle cx="24.5" cy="8" r="2.6"/><circle class="m" cx="26.8" cy="15.5" r="1.6"/><path class="k" d="M9 19.5A4 4 0 0 0 13 23.5"/>',
  trap: '<circle cx="16" cy="16" r="12"/><path class="f" d="M27.3 18.2L22 18.5L25.5 22.4ZM22.4 25.5L18.5 22L18.2 27.3ZM13.8 27.3L13.5 22L9.6 25.5ZM6.5 22.4L10 18.5L4.7 18.2ZM4.7 13.8L10 13.5L6.5 9.6ZM9.6 6.5L13.5 10L13.8 4.7ZM18.2 4.7L18.5 10L22.4 6.5ZM25.5 9.6L22 13.5L27.3 13.8Z"/><circle class="f" cx="16" cy="16" r="3"/>',
  rune: '<circle cx="16" cy="16" r="12.5"/><circle class="t" cx="16" cy="16" r="8.5"/><path class="m" d="M16 7.5L24.5 16L16 24.5L7.5 16Z"/><circle class="f" cx="16" cy="16" r="2.2"/>',
  hourglass: '<path d="M8 4H24M8 28H24"/><path d="M10 4C10 11 15 12.5 15 16C15 19.5 10 21 10 28M22 4C22 11 17 12.5 17 16C17 19.5 22 21 22 28"/><path class="f" d="M12 26.5C13 22.5 15 21.5 16 19.5C17 21.5 19 22.5 20 26.5Z"/><path class="f" d="M12.5 9H19.5C18.5 11 17 12.5 16 13.5C15 12.5 13.5 11 12.5 9Z"/>',
  cycle: '<path d="M24.5 10A10 10 0 0 0 6.2 14"/><path class="f" d="M27.5 5L26.5 13.5L19 10Z"/><path d="M7.5 22A10 10 0 0 0 25.8 18"/><path class="f" d="M4.5 27L5.5 18.5L13 22Z"/>',
  spirit: '<path d="M16 3.5C19 9 25.5 11.5 24.5 19.5A8.5 8.5 0 0 1 7.5 19.5C7 13 13.5 11 16 3.5Z"/><circle class="f" cx="13" cy="19.5" r="1.8"/><circle class="f" cx="19" cy="19.5" r="1.8"/><path class="m" d="M26.5 5.5L27.5 3.5M28.5 9.5L30.5 9"/>',
  ghost: '<path d="M7 28.5V14A9 9 0 0 1 25 14V28.5L22 25.5L19 28.5L16 25.5L13 28.5L10 25.5Z"/><ellipse class="f" cx="12.5" cy="15" rx="2" ry="2.8"/><ellipse class="f" cx="19.5" cy="15" rx="2" ry="2.8"/>',
  sun: '<circle class="f" cx="16" cy="16" r="5.8"/><path d="M25 16L29.5 16M22.4 22.4L25.5 25.5M16 25L16 29.5M9.6 22.4L6.5 25.5M7 16L2.5 16M9.6 9.6L6.5 6.5M16 7L16 2.5M22.4 9.6L25.5 6.5"/>',
  moon: '<path class="f" d="M18 3.5A12.5 12.5 0 1 0 28.5 22A10 10 0 0 1 18 3.5Z"/><path class="f" d="M23.5 6L24.4 8.6L27 9.5L24.4 10.4L23.5 13L22.6 10.4L20 9.5L22.6 8.6Z"/>',
  star: '<path class="f" d="M16 3.5L19.3 12L28.4 12.5L21.3 18.2L23.6 27L16 22.1L8.4 27L10.7 18.2L3.6 12.5L12.7 12Z"/>',
  meteor: '<circle class="f" cx="21" cy="11" r="6.5"/><circle class="d" cx="19.2" cy="9.5" r="1.7"/><circle class="d" cx="23.2" cy="13.2" r="1.2"/><path d="M15.5 16.5L4.5 27.5M13 12.5L6 19.5M19.5 18.5L12.5 25.5"/>',
  beam: '<circle cx="7" cy="16" r="4"/><path class="f" d="M11 13.5H28.5L30 16L28.5 18.5H11Z"/><path class="t" d="M12 9.5H27M12 22.5H27"/>',
  mirror: '<ellipse cx="18" cy="12.5" rx="8" ry="9"/><path class="w" d="M13 19.5L6 28.5"/><path class="m" d="M14 9.5C15 7.5 16.5 6.5 18.5 6.5"/>',
  prism: '<path d="M16 5L27 25H5Z"/><path class="m" d="M2 19L11 16"/><path class="t" d="M21 15.5L30 12M21.8 17.5L30 17M22.5 19.5L30 22"/>',
  dice: '<rect x="5.5" y="5.5" width="21" height="21" rx="3.5"/><circle class="f" cx="11" cy="11" r="2"/><circle class="f" cx="21" cy="11" r="2"/><circle class="f" cx="16" cy="16" r="2"/><circle class="f" cx="11" cy="21" r="2"/><circle class="f" cx="21" cy="21" r="2"/>',
  card: '<rect class="m" x="4" y="7" width="13" height="19" rx="1.5" transform="rotate(-14 10.5 16.5)"/><rect x="13" y="5" width="14" height="21" rx="1.5" transform="rotate(10 20 15.5)"/><path class="f" d="M20 10.5L23 15.5L20 20.5L17 15.5Z" transform="rotate(10 20 15.5)"/>',
  fist: '<path d="M7 13.5C7 10.5 9 9.5 11 9.5H22C24.5 9.5 26 11 26 13.5V19C26 24 22.5 27.5 17.5 27.5H13C9.5 27.5 7 25 7 21.5Z"/><path class="m" d="M11.5 9.5V14.5M16 9.5V14.5M20.5 9.5V14.5M7 17.5H14C16 17.5 16 21 14 21H10"/><path class="t" d="M4 5L7 8M16 2.5V6M28 5L25 8"/>',
  hammer: '<path class="f" d="M18.4 8.5L13.5 3.6L3.6 13.5L8.5 18.4Z"/><path class="w" d="M13.5 13.5L27 27"/><path class="t" d="M21.5 4.5L24.5 2.5M24.5 8L28.5 7.5"/>',
  chain: '<rect x="1.5" y="20" width="13" height="8" rx="4" transform="rotate(-45 8 24)"/><rect class="w" x="10" y="14.5" width="12" height="3" rx="1.5" transform="rotate(-45 16 16)"/><rect x="17.5" y="4" width="13" height="8" rx="4" transform="rotate(-45 24 8)"/>',
  wind: '<path d="M3 12H19A4 4 0 1 0 15 8"/><path d="M3 18H24A4 4 0 1 1 20 22"/><path class="m" d="M3 24H12"/>',
  water: '<path d="M16 3C16 3 7 13.5 7 20A9 9 0 0 0 25 20C25 13.5 16 3 16 3Z"/><path class="m" d="M11.5 20.5A4.5 4.5 0 0 0 15.5 25"/>',
  leaf: '<path d="M5 27C5 15 13 6 27.5 4.5C26 18 18 27 5 27Z"/><path d="M5 27L20 12"/><path class="t" d="M11 21H17M14.5 17.5V12"/>',
  flower: '<circle class="f" cx="16" cy="8" r="4.6"/><circle class="f" cx="23.6" cy="13.5" r="4.6"/><circle class="f" cx="20.7" cy="22.5" r="4.6"/><circle class="f" cx="11.3" cy="22.5" r="4.6"/><circle class="f" cx="8.4" cy="13.5" r="4.6"/><circle class="d" cx="16" cy="16" r="2.8"/>',
  claw: '<path class="w" d="M9 4C12 11 12 19 7.5 28M16 3.5C19 11 19 20 14.5 29M23 4C26 11 26 19 21.5 28"/>',
  eye: '<path d="M3 16C7.5 9 24.5 9 29 16C24.5 23 7.5 23 3 16Z"/><circle cx="16" cy="16" r="4.5"/><circle class="f" cx="16" cy="16" r="2"/>',
  scope: '<circle cx="16" cy="16" r="10"/><path d="M16 2.5V10M16 22V29.5M2.5 16H10M22 16H29.5"/><circle class="f" cx="16" cy="16" r="1.8"/>',
  heart: '<path class="f" d="M16 27.5C6.5 20.5 3.5 15 5.5 10C7.5 5.5 13.5 5.5 16 10.5C18.5 5.5 24.5 5.5 26.5 10C28.5 15 25.5 20.5 16 27.5Z"/>',
  flask: '<path d="M12.5 3.5H19.5M13.5 3.5V12.5L6 25C5 27 6 28.5 8 28.5H24C26 28.5 27 27 26 25L18.5 12.5V3.5"/><path class="f" d="M9.2 20H22.8L25 24.6C25.6 25.8 25 27 23.8 27H8.2C7 27 6.4 25.8 7 24.6Z"/><circle class="m" cx="17" cy="16.5" r="1.4"/>',
  scythe: '<path class="w" d="M9 29L22.5 5"/><path class="f" d="M21.5 6.5C15 2.5 7 4.5 3 11.5C9.5 8.5 16 8.5 22.5 11.5Z"/>',
  clone: '<circle class="m" cx="10.5" cy="9.5" r="4"/><path class="m" d="M3.5 27C3.5 19.5 6.5 16 10.5 16C12.5 16 14 16.6 15.2 17.6"/><circle class="f" cx="19.5" cy="11" r="4.6"/><path class="f" d="M10.5 29C10.5 21.5 14 18 19.5 18C25 18 28.5 21.5 28.5 29Z"/>',
  cloud: '<path d="M9 24H24A5.5 5.5 0 0 0 24.5 13A7.5 7.5 0 0 0 10.5 11A6.5 6.5 0 0 0 9 24Z"/><path class="t" d="M5 28.5H14M18 28.5H27"/>',
  rage: '<path class="w" d="M13 4C13 10 11.5 12.5 5 12.5M19 4C19 10 20.5 12.5 27 12.5M13 28C13 22 11.5 19.5 5 19.5M19 28C19 22 20.5 19.5 27 19.5"/>',
  gravity: '<ellipse cx="16" cy="23" rx="12" ry="4.5"/><ellipse class="m" cx="16" cy="23" rx="6" ry="2"/><path d="M16 3V15"/><path class="f" d="M11 12.5H21L16 19Z"/>',
  rocket: '<path d="M27.5 4.5C21.5 4.5 16.5 7.5 13 12L10 16L16 22L20 19C24.5 15.5 27.5 10.5 27.5 4.5Z"/><circle class="f" cx="20.5" cy="11.5" r="2.2"/><path class="m" d="M10 16H5L8.5 11.5H13M16 22V27L20.5 23.5V19"/><path class="f" d="M9.5 20.5L3.5 28.5L11.5 22.5Z"/>',
  turret: '<path d="M5 28H27"/><path d="M8 28V22H24V28"/><path d="M10 22A6 6 0 0 1 22 22"/><path class="w" d="M18.5 16.5L28 10.5"/>',
  broom: '<path class="w" d="M27 4L15 17"/><path class="f" d="M13.5 15L19 20.5L11 29L3 21Z"/><path class="k" d="M7.5 22.5L11 26M10 20L13.5 23.5M12.5 17.5L16 21"/>',
  cup: '<path d="M6 12H22V18C22 23 19 26.5 14 26.5C9 26.5 6 23 6 18Z"/><path d="M22 14H24.5A3 3 0 0 1 24.5 20H22"/><path class="m" d="M11 3.5C10 5.5 12 6.5 11 8.5M16 3.5C15 5.5 17 6.5 16 8.5"/><path class="t" d="M4 29H24"/>',
  food: '<path d="M16 4.5C18.5 4.5 27.5 19.5 27.5 23C27.5 26 25.5 27.5 23 27.5H9C6.5 27.5 4.5 26 4.5 23C4.5 19.5 13.5 4.5 16 4.5Z"/><path class="f" d="M11 18.5H21V27.5H11Z"/>',
  drum: '<ellipse cx="16" cy="14" rx="10.5" ry="4"/><path d="M5.5 14V22C5.5 24.5 10 26.5 16 26.5C22 26.5 26.5 24.5 26.5 22V14"/><path class="t" d="M9 17.5L12 25.5M16 18V26.5M23 17.5L20 25.5"/><path class="m" d="M13 11L5 3M19 11L27 3"/>',
  bell: '<path d="M16 4.5C10.5 4.5 8.5 9 8.5 14.5V20.5L5.5 24H26.5L23.5 20.5V14.5C23.5 9 21.5 4.5 16 4.5Z"/><circle class="f" cx="16" cy="27.5" r="2.4"/><path class="m" d="M16 2V4.5"/><path class="t" d="M3 9C2 11 2 13 3 15M29 9C30 11 30 13 29 15"/>',
  book: '<path d="M16 8C12 5 7 5 4 6V25.5C7 24.5 12 24.5 16 27C20 24.5 25 24.5 28 25.5V6C25 5 20 5 16 8Z"/><path class="m" d="M16 8V27"/><path class="t" d="M7.5 11H12.5M7.5 15H12.5M19.5 11H24.5M19.5 15H24.5"/>',
  thorn: '<path d="M4 28C9 22 11 15 17 11.5C21 9 24.5 7.5 28 4"/><path class="f" d="M8.8 21.6L3.5 20L9.8 18ZM12.6 15.2L12 9.6L15.6 13ZM20.3 9.6L22.6 14.4L18 11.2ZM25 6.6L24.6 2L27.4 5Z"/>',
  boomerang: '<path class="f" d="M5 7.5C10.5 4 14.5 4.5 16 9.5C17.5 14.5 21.5 17.5 26 17C29 17 29.5 21.5 26.5 23C17 27.5 9 22 5.5 13.5C4.5 11 4 9 5 7.5Z"/><path class="t" d="M3.5 27C7.5 30 12 30.5 16 29.5"/>',
  drill: '<path d="M4 10H12L28.5 16L12 22H4Z"/><path class="m" d="M12 10L15.5 21M17.5 12L20 19.5M23 14L24 18.5"/>',
  maw: '<path class="f" d="M3 11C8 4.5 24 4.5 29 11L25 14L22 11L19 14.5L16 11L13 14.5L10 11L7 14Z"/><path class="f" d="M3 21C8 27.5 24 27.5 29 21L25 18L22 21L19 17.5L16 21L13 17.5L10 21L7 18Z"/>',
  shell: '<path d="M3.5 22C3.5 12 9 6 16 6C23 6 28.5 12 28.5 22Z"/><path class="m" d="M11.5 12H20.5L23 17L20.5 22H11.5L9 17Z"/><path class="t" d="M11.5 12L9.5 7.5M20.5 12L22.5 7.5M9 17H4M23 17H28"/><path class="m" d="M2 26H30"/>',
  flag: '<path class="w" d="M7 3.5V29"/><path class="f" d="M8 5H26L21.5 10.5L26 16H8Z"/>',
  swap: '<path d="M5 11H23"/><path class="f" d="M28 11L21 6.5V15.5Z"/><path d="M27 21H9"/><path class="f" d="M4 21L11 16.5V25.5Z"/>',
  knife: '<path class="f" d="M28.5 3.5L24.4 12.1L19.3 12.7L19.9 7.6Z"/><path class="w" d="M19.3 12.7L12 20"/><circle cx="9.5" cy="22.5" r="3"/>',
  shuriken: '<path class="f" d="M16 2.5L19 13L29.5 16L19 19L16 29.5L13 19L2.5 16L13 13Z"/><circle class="d" cx="16" cy="16" r="2.4"/>',
  bird: '<path class="f" d="M2.5 11C9 9.5 13 12.5 16 17C19 12.5 23 9.5 29.5 11C24.5 12.5 21 16 18.5 21.5L16 25L13.5 21.5C11 16 7.5 12.5 2.5 11Z"/>',
  bat: '<path class="f" d="M16 11C14.5 11 13.5 12 13.2 13.6C10.5 10.8 6.5 10.5 2.5 12.5C5 14.5 6 17.5 5.8 21C8 19 11 19 13 21C14.2 22.5 15.2 24 16 26C16.8 24 17.8 22.5 19 21C21 19 24 19 26.2 21C26 17.5 27 14.5 29.5 12.5C25.5 10.5 21.5 10.8 18.8 13.6C18.5 12 17.5 11 16 11ZM14 11.5L13.5 8.5L15.5 10.5ZM18 11.5L18.5 8.5L16.5 10.5Z"/>',
  fang: '<path d="M4 8C9 5.5 23 5.5 28 8"/><path class="f" d="M8.5 8H14.5L11.5 23ZM17.5 8H23.5L20.5 23Z"/><path class="f" d="M20.5 25.5C20.5 25.5 19 27.5 19 28.5A1.5 1.5 0 0 0 22 28.5C22 27.5 20.5 25.5 20.5 25.5Z"/>',
  wing: '<path class="f" d="M4 27C5 15 13.5 6.5 28.5 4C27 9 24 12 19.5 13C23 13.5 22 17.5 17.5 18C20 18.5 19 22.5 14 22.5C15.5 24 13.5 27 10 27Z"/>',
  wave: '<circle class="f" cx="6" cy="16" r="2.8"/><path d="M11.1 9.9A8 8 0 0 1 11.1 22.1M15.9 6.1A14 14 0 0 1 15.9 25.9M21.8 3.7A20 20 0 0 1 21.8 28.3"/>',
  quake: '<path d="M3 26.5H29"/><path class="w" d="M16 4L12.5 11L18.5 15L13.5 21.5L16.5 26.5"/><path class="f" d="M5 22.5L7.5 18L10 22.5ZM22 22.5L25 17.5L28 22.5Z"/>',
  totem: '<rect x="11" y="4" width="10" height="24" rx="1"/><path class="f" d="M11 9H6L8 13.5H11ZM21 9H26L24 13.5H21Z"/><circle class="f" cx="14" cy="9" r="1.4"/><circle class="f" cx="18" cy="9" r="1.4"/><path class="m" d="M13.5 13.5H18.5M11 18H21M14 22.5H18"/>',
  gem: '<path d="M9 6H23L28.5 12.5L16 27.5L3.5 12.5Z"/><path class="m" d="M3.5 12.5H28.5M12.5 6L10.5 12.5L16 27.5L21.5 12.5L19.5 6"/>',
  mask: '<path d="M5 6.5C10 9 22 9 27 6.5C28 16.5 24 25.5 16 27.5C8 25.5 4 16.5 5 6.5Z"/><path class="f" d="M8.5 14C10 12.5 12.5 12.5 14 14C12.5 16 10 16 8.5 14ZM18 14C19.5 12.5 22 12.5 23.5 14C22 16 19.5 16 18 14Z"/><path class="m" d="M11 20.5C13.5 23 18.5 23 21 20.5"/>',
  talisman: '<path d="M10 3.5H22V28.5H10Z"/><circle class="m" cx="16" cy="10" r="3"/><path class="m" d="M13 16.5H19M16 14V25M13.5 21L18.5 25"/>',
  cage: '<path d="M4 4.5H28"/><path d="M6 7H26V28H6Z"/><path class="m" d="M11 7V28M16 7V28M21 7V28"/>',
  compass: '<circle cx="16" cy="16" r="12.5"/><path class="f" d="M16 5.5L19 16L16 26.5L13 16Z"/><circle class="d" cx="16" cy="16" r="1.5"/>',
  sparkle: '<path class="f" d="M14 3L16.3 11.7L25 14L16.3 16.3L14 25L11.7 16.3L3 14L11.7 11.7Z"/><path class="f" d="M24.5 19.5L25.6 22.9L29 24L25.6 25.1L24.5 28.5L23.4 25.1L20 24L23.4 22.9Z"/>',
  up: '<path class="w" d="M8 16L16 8L24 16M8 24L16 16L24 24"/>',
  down: '<path class="w" d="M8 8L16 16L24 8M8 16L16 24L24 16"/>',
  dodge: '<path d="M22.5 8.5A9 9 0 1 0 25 16"/><path class="f" d="M27.5 9L25.8 17.5L19.8 12.8Z"/><path class="t" d="M3 28.5H29"/>',
  wall: '<path d="M4 10H28V28H4Z"/><path class="m" d="M4 16H28M4 22H28M12 10V16M20 10V16M8 16V22M16 16V22M24 16V22M12 22V28M20 22V28"/><path class="f" d="M4 4.5H9.5V10H4ZM13.25 4.5H18.75V10H13.25ZM22.5 4.5H28V10H22.5Z"/>',
  javelin: '<path class="m" stroke-dasharray="2 3" d="M3 29C5 19 10 12 17 9"/><path class="w" d="M11.5 21L23.5 9"/><path class="f" d="M29.5 2.5L21 5.5L26.5 11Z"/><path class="t" d="M8 26L11 23"/>',
  skyspear: '<path class="w" d="M16 29.5V12"/><path class="f" d="M16 2L20.5 12H11.5Z"/><path d="M11.5 23.5H20.5"/><path class="t" d="M8.5 5.5L5 3M23.5 5.5L27 3M8 11H3.5M24 11H28.5"/>',
  // タッチの上のボタン（視点・全画面・ポーズ）
  view: '<path d="M3 16C7.5 9 24.5 9 29 16C24.5 23 7.5 23 3 16Z"/><circle class="f" cx="16" cy="16" r="4"/>',
  full: '<path class="w" d="M4 11V4H11M21 4H28V11M28 21V28H21M11 28H4V21"/>',
  pause: '<path class="f" d="M9 6H14V26H9ZM18 6H23V26H18Z"/>',
  // 人数の札の人の印
  who: '<circle class="f" cx="16" cy="9" r="6"/><path class="f" d="M4 29C4 21 9 17 16 17C23 17 28 21 28 29Z"/>',
};

/** 紋章の金のグラデーション（HUD に1回だけ置く。各 SVG の座標 0〜32 に合わせた userSpaceOnUse なので、線だけの絵でも崩れない） */
export const ICON_DEFS = '<svg class="hud-ico-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
  + '<linearGradient id="hud-ico-g" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="30">'
  + '<stop offset="0" stop-color="#fff0c4"/><stop offset=".45" stop-color="#e6c47c"/><stop offset="1" stop-color="#a77c38"/></linearGradient>'
  + '</defs></svg>';

/** 名前の言葉 → 絵（上から順に最初に当たった物） */
const RULES = [
  // ほかの規則に先に当たってしまう言葉（固有の技）
  [/燕返し|天割り|瞬影斬|次元斬|乱舞|十字斬り/, 'slash'],
  [/居合|抜刀/, 'sword'],
  [/鉄壁|城壁|難攻/, 'wall'],
  [/天穿|天突/, 'skyspear'],
  [/槍投げ|投げ槍|投擲/, 'javelin'],
  [/暗黒剣|呪剣|魔剣|研ぎ/, 'sword'],
  [/鎧割り|打ち直し|修理/, 'hammer'],
  [/跳び退き/, 'leap'],
  [/全軍/, 'flag'],
  [/巻き戻し/, 'cycle'],
  [/お茶|薬湯|ひと口/, 'cup'],
  [/入れ替わり/, 'swap'],
  [/地雷/, 'bomb'],
  [/花火/, 'burst'],
  [/五芒/, 'star'],
  [/爆裂槍/, 'thrust'],
  [/響き/, 'wave'],
  [/式神|燕|鷹|鶴翼|急降下/, 'bird'],
  [/手裏剣/, 'shuriken'],
  [/吸血|牙/, 'fang'],
  [/ローリング/, 'dodge'],
  [/聖水/, 'water'],
  [/転送/, 'blink'],
  [/祈/, 'wing'],
  [/巨人/, 'fist'],
  [/灯/, 'spirit'],
  // 道具・生き物・現象
  [/ドリル|掘り|地中/, 'drill'],
  [/ブーメラン|受け止め/, 'boomerang'],
  [/甲羅/, 'shell'],
  [/トーテム/, 'totem'],
  [/タレット|砲台/, 'turret'],
  [/ロケット|ジェット|爆撃/, 'rocket'],
  [/鐘/, 'bell'],
  [/太鼓|轟き打ち|拍子|祭り/, 'drum'],
  [/歌|旋律|唄|和音|アッチェ|クレッシェ|カーポ|サンバ|フェルマータ/, 'note'],
  [/雄叫び|怒号|号令|鬨|声援|応援|フレー|遠吠え|熱狂|奮起/, 'roar'],
  [/プリズム(?!の盾)|屈折/, 'prism'],
  [/鏡|反射|あべこべ/, 'mirror'],
  [/光線|レーザー|裂け目/, 'beam'],
  [/サイコロ|ダブルアップ|オールイン|乾坤/, 'dice'],
  [/カード|占い/, 'card'],
  [/手配書|献策|偽報|書き換え|叡智|知恵|時短/, 'book'],
  [/札/, 'talisman'],
  [/ものまね|手品|大道芸|びっくり|変化/, 'mask'],
  [/人形|分身|残像|身代わり|変わり身/, 'clone'],
  [/逆さ|裏返り|逆転|移し/, 'swap'],
  [/牢/, 'cage'],
  [/雷/, 'bolt'],
  [/鎖|縄|網|足枷|糸|縛|鞭|打ち据え|薙ぎ打ち/, 'chain'],
  [/茨/, 'thorn'],
  [/花|満開|桜/, 'flower'],
  [/種|若木|森|つる|樹皮|薬草/, 'leaf'],
  [/蝙蝠/, 'bat'],
  [/喰らい|大口|吸収の膜/, 'maw'],
  [/爪|飛びかかり|獣道|竜化/, 'claw'],
  [/鎌|刈り/, 'scythe'],
  [/精霊|召喚|祖霊/, 'spirit'],
  [/魂|憑|ポルター|透過/, 'ghost'],
  [/羅盤|方違え|龍穴|龍脈/, 'compass'],
  [/重力|重圧|ブラックホール|浮遊/, 'gravity'],
  [/爆弾|爆薬|吸着|起爆|爆裂|爆発|爆風/, 'bomb'],
  [/時|加速|鈍化/, 'hourglass'],
  [/リロード|弾込め|属性|ターン|撤収|呼び寄せ/, 'cycle'],
  [/氷|凍|零/, 'ice'],
  [/癒|回復|救急|蘇生|加持|再臨|治|病院/, 'heal'],
  [/炎|火|ナパーム|焼き入れ|息吹|不死鳥|灰/, 'fire'],
  [/矢の雨|槍の雨|一斉射撃/, 'arrows'],
  [/ナイフ|針/, 'knife'],
  [/矢/, 'arrow'],
  [/毒|腐食|疫病/, 'poison'],
  [/呪|刻印|釘/, 'curse'],
  [/死|暗殺|首狩り|生死|自爆/, 'skull'],
  [/槍|突き|突進|穿ち/, 'thrust'],
  [/瓶|フラスコ|薬|興奮剤|万能/, 'flask'],
  [/罠|トラバサミ|落とし穴/, 'trap'],
  [/流星|流れ星|メテオ|隕石/, 'meteor'],
  [/星/, 'star'],
  [/翼|羽|光輪/, 'wing'],
  [/結界/, 'ward'],
  [/盾|守|鉄壁|鎧|城壁|陣地|難攻|不動|金剛|耐え|踏みとどまり|踏ん張り|膜|鱗/, 'shield'],
  [/水|泉|清流|湧き/, 'water'],
  [/闇|暗黒|影|夜|消失|月/, 'moon'],
  [/聖|光|祓|悟り|晴れ/, 'sun'],
  [/雨|霧|大嵐|煙/, 'cloud'],
  [/竜巻|旋風|風/, 'wind'],
  [/お弁当|カレー|つまみ食い|ごちそう|饗宴/, 'food'],
  [/陣|展開/, 'rune'],
  // 動き・型
  [/受け流し|見切り|反撃|構え|待ち|盾受け/, 'counter'],
  [/狂化|怒り|大暴れ|修羅/, 'rage'],
  [/狙撃|照準|伏せ撃ち|獲物|デッドアイ/, 'scope'],
  [/予言|未来視/, 'eye'],
  [/ハート|捧げ|契約|生命/, 'heart'],
  [/掃除|片付け/, 'broom'],
  [/盗む|振る舞い/, 'gem'],
  [/槌|金棒|鎚|叩き|城門打ち|粉砕/, 'hammer'],
  [/地震|大地|地割り|亀裂/, 'quake'],
  [/拳|掌|乱打|酔/, 'fist'],
  [/波|響|共鳴|ウェーブ/, 'wave'],
  [/弾|砲|撃ち|射撃|銃|ファニング|ガトリング|バースト/, 'shot'],
  [/斬|一閃|居合|刃|剣|太刀|薙ぎ|舞/, 'slash'],
  [/跳|ジャンプ|渡り|飛び|バク転|側転|すべり|滑走|綱/, 'leap'],
  [/瞬|移動|ワープ|次元|ポータル|すり抜け|潜り/, 'blink'],
  [/ステップ|ダッシュ|音速|光速|千鳥足|突破|歩法|行進/, 'dash'],
  [/魔力|付与|強化/, 'sparkle'],
];

/** 種類（kind）→ 絵（名前で決まらなかったとき） */
const KIND_ICON = {
  burst: 'burst', cone: 'slash', shots: 'shot', beam: 'beam', random: 'dice', sticky: 'bomb', detonate: 'bomb', firewall: 'fire',
  zone: 'rune', dash: 'dash', leap: 'leap', blink: 'blink', blinkbehind: 'blink', recall: 'blink', recoil: 'leap',
  teamheal: 'heal', teambuff: 'up', teamgauge: 'up', reviveall: 'heal', cdreset: 'cycle', bloom: 'flower', cleanse: 'sparkle',
  bell: 'bell', hpflip: 'swap', mark: 'scope', reflect: 'mirror', counter: 'counter', absorb: 'maw',
  selfbuff: 'up', debuff: 'down', mimic: 'mask', copyboss: 'mask', cycle: 'cycle', followup: 'fist',
};

/** 技の系統（枠の地の色）：atk 攻撃（朱）・def 守り（藍）・mov 移動（若草）・sup 回復と仲間の強化（翠）・buf 自分の強化（金）・dbf 弱体（紫） */
const KIND_TYPE = {
  burst: 'atk', cone: 'atk', shots: 'atk', beam: 'atk', random: 'atk', sticky: 'atk', detonate: 'atk', firewall: 'atk', followup: 'atk',
  heartBoom: 'atk', copyboss: 'atk', mimic: 'atk', cycle: 'atk', cycleSkip: 'atk', zone: 'atk',
  dash: 'mov', leap: 'mov', blink: 'mov', blinkbehind: 'mov', recall: 'mov', recoil: 'mov', moveZones: 'mov', dropZone: 'mov',
  teamheal: 'sup', teambuff: 'sup', teamgauge: 'sup', reviveall: 'sup', cdreset: 'sup', bloom: 'sup', cleanse: 'sup', reviveShot: 'sup',
  debuff: 'dbf', bell: 'dbf', hpflip: 'dbf', mark: 'dbf',
  reflect: 'def', counter: 'def', absorb: 'def', selfbuff: 'buf', shiftHold: 'buf',
};
const SUP_WORD = /癒|回復|救急|蘇生|加持|再臨|祈|泉|湧き|清流|お茶|薬湯|弁当|ごちそう|病院|若木/;
const DEF_WORD = /盾|守|鉄壁|鎧|甲羅|耐え|踏みとどまり|踏ん張り|不動|城壁|陣地|結界|受け|膜|鱗|挑発/;
const DBF_WORD = /呪|毒|腐食|縛|枷|鈍化|弱り|疫|宣告|刻印|子守|不協和|眠り|時間停止|落とし穴|足止め|重圧/;
const MOV_WORD = /跳び退き|瞬影|瞬間移動|変わり身|突進|踏み込み/;

/** 技 → { icon, type }（結果は技のオブジェクトごとに覚えておく） */
const cache = new WeakMap();
export function skillLook(sk) {
  if (!sk) return { icon: 'star', type: 'atk' };
  let v = cache.get(sk);
  if (v) return v;
  const name = String(sk.name || '');
  let icon = '';
  for (const [re, ic] of RULES) {
    if (re.test(name)) {
      icon = ic;
      break;
    }
  }
  if (!icon) icon = KIND_ICON[sk.kind] || 'star';
  let type = KIND_TYPE[sk.kind] || 'atk';
  if (SUP_WORD.test(name) && type !== 'mov') type = 'sup';
  else if (DBF_WORD.test(name) && (type === 'atk' || type === 'buf')) type = 'dbf';
  else if (DEF_WORD.test(name) && (type === 'atk' || type === 'buf')) type = 'def';
  else if (!sk.kind && MOV_WORD.test(name)) type = 'mov';
  v = { icon, type };
  cache.set(sk, v);
  return v;
}

/** 同じ職業の中で絵が重ならないように選ぶときの、系統ごとの代わりの絵 */
const TYPE_ALT = {
  atk: ['burst', 'star', 'slash', 'shot', 'gem'], def: ['ward', 'shield', 'shell', 'rune'], mov: ['dash', 'leap', 'blink', 'wind'],
  sup: ['sparkle', 'heal', 'up', 'heart'], buf: ['up', 'sparkle', 'star', 'rage'], dbf: ['down', 'curse', 'skull', 'eye'],
};
const ANY = ['star', 'gem', 'rune', 'sparkle', 'burst', 'compass', 'wave', 'eye'];

/** 技の絵の候補（当たった規則の順 → 種類 → 系統の代わり → 何でも） */
function candidates(sk, type) {
  const name = String(sk.name || '');
  const out = [];
  const add = (ic) => { if (ic && P[ic] && !out.includes(ic)) out.push(ic); };
  for (const [re, ic] of RULES) if (re.test(name)) add(ic);
  add(KIND_ICON[sk.kind]);
  for (const ic of TYPE_ALT[type] || []) add(ic);
  for (const ic of ANY) add(ic);
  return out;
}

/**
 * 職業の Q・E・C・R の見た目 { q, e, c, r: { icon, type } }。同じ職業の中では絵が重ならないようにする
 * （太鼓の職業の4つの技がみな太鼓、のようにならないよう、先の技から順に、まだ使っていない候補を選ぶ）
 */
const jobCache = new WeakMap();
export function jobLooks(J) {
  let v = jobCache.get(J);
  if (v) return v;
  v = {};
  const used = new Set();
  for (const k of ['q', 'e', 'c', 'r']) {
    const sk = J?.[k];
    if (!sk) continue;
    const base = skillLook(sk);
    const icon = used.has(base.icon) ? candidates(sk, base.type).find((ic) => !used.has(ic)) || base.icon : base.icon;
    used.add(icon);
    v[k] = { icon, type: base.type };
  }
  jobCache.set(J, v);
  return v;
}

/** 絵の SVG 文字列（名前が無ければ星） */
export function iconSvg(name) {
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${P[name] || P.star}</svg>`;
}

/** 絵の名前の一覧（確認用） */
export const ICON_NAMES = Object.keys(P);
