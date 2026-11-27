// HUD の小さな道具：要素を作る・値が変わったときだけ DOM に書く
// 毎フレーム（または 0.1 秒ごと）に呼んでも、前と同じ値なら DOM に触らない（fps の予算。docs/visual-plan.md §5）

/** 要素を作って親に足す */
export function el(cls, parent = document.body, tag = 'div') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
}

/** textContent を、前と違うときだけ書く */
export function setText(node, s) {
  if (node.__t === s) return;
  node.__t = s;
  node.textContent = s;
}

/** innerHTML を、前と違うときだけ書く（めったに変わらない物だけに使う） */
export function setHtml(node, html) {
  if (node.__h === html) return;
  node.__h = html;
  node.innerHTML = html;
}

/** style（カスタムプロパティも可）を、前と違うときだけ書く */
export function setStyle(node, prop, v) {
  const m = node.__s || (node.__s = {});
  if (m[prop] === v) return;
  m[prop] = v;
  node.style.setProperty(prop, v);
}

/** class の付け外しを、前と違うときだけ */
export function setClass(node, name, on) {
  const m = node.__c || (node.__c = {});
  if (m[name] === on) return;
  m[name] = on;
  node.classList.toggle(name, on);
}

/** 表示・非表示（style.display）を、前と違うときだけ */
export function setShown(node, on, disp = 'block') {
  setStyle(node, 'display', on ? disp : 'none');
}

/** 0〜1 の割合を scaleX の文字列に（0.001 刻みに丸めて、書く回数を減らす） */
export function scaleX(r) {
  return `scaleX(${Math.max(0, Math.min(1, r || 0)).toFixed(3)})`;
}

/** 0〜1 の割合を角度（deg）の文字列に（扇形・輪のゲージ用） */
export function deg(r) {
  return `${(Math.max(0, Math.min(1, r || 0)) * 360).toFixed(1)}deg`;
}

/** エリアの名前「ステージ5　黄昏の古戦場」を [ラベル, 名前] に分ける（全角の空白で区切る） */
export function splitName(name) {
  const s = String(name || '');
  const i = s.indexOf('　');
  return i < 0 ? ['', s] : [s.slice(0, i), s.slice(i + 1).trim()];
}
