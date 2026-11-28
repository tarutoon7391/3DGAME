// 職業の 3D 表示（準備画面・全滅時の選び直し）：選んだ職業のキャラ（models.js の makeHero）を台座の上でゆっくり回す
// ・WebGLRenderer は1つだけ作って使い回す（開くたびに作らない）。alpha:true・antialias、pixelRatio は 1.5 まで、大きさは入れ物に合わせる
// ・ライトはキー（暖色）・リム（職業の色）・半球光。台座は二段の円柱と金の帯、光る輪、足元の紋章（canvas で描いたテクスチャ）、立ちのぼる光の粒
// ・モデルは職業ごとにキャッシュする（geometry と共有の material は models.js の決まりで dispose しない）
// ・描画のループは表示している間だけ（destroy で止めてキャンバスを外す）。WebGL が使えないときは何も出さない（エラーも出さない）
// ・撮影は時計を止めて少しだけ進めるので、attach したその場で1枚描く
// 使い方：const pv = createPreview({ shift }); pv.attach(slot)（描き直しのたびに入れ直す）; pv.setJob(id); pv.destroy()
import * as THREE from 'three';
import { makeHero } from '../models.js';
import { JOBS } from '../data/jobs.js';

const PR_MAX = 1.5; // pixelRatio の上限
const SPIN = 0.42; // 回る速さ（ラジアン/秒）
const START_YAW = -0.15; // 開いたときの向き（少しずつ回って、1.5 秒後に斜め前を向く）
const FOV = 24;
const BELOW = 0.62; // 足元より下に見せる高さ（台座）
const ABOVE = 1.05; // 頭より上に見せる高さ
const MOTES = 30; // 光の粒の数
const GOLD = 0xd2ad62;
const C_GOLD = new THREE.Color(GOLD);
const C_CREAM = new THREE.Color(0xffe6b0);
const C_WHITE = new THREE.Color(0xffffff);

let S = null; // 共有の舞台（renderer・scene・camera・台座）。作れなかったら false
const models = new Map(); // 職業 → { model, top }（キャッシュ）
let owner = null; // いま舞台を使っている表示

/** 放射状のぼかし（光・影の円） */
function radialTex(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 台座の上の紋章（白で描き、材質の色で染める） */
function sigilTex() {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const m = N / 2;
  g.translate(m, m);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  const ring = (r, w, a = 1) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  ring(246, 4);
  ring(228, 1.5, 0.8);
  ring(166, 1.5, 0.55);
  ring(150, 1, 0.35);
  // 外周の目盛り（9 本ごとに長く）
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 9 === 0;
    g.globalAlpha = long ? 0.95 : 0.55;
    g.lineWidth = long ? 3 : 1.5;
    g.beginPath();
    g.moveTo(Math.cos(a) * 230, Math.sin(a) * 230);
    g.lineTo(Math.cos(a) * (long ? 206 : 218), Math.sin(a) * (long ? 206 : 218));
    g.stroke();
  }
  // 8 つのひし形
  g.globalAlpha = 0.9;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.save();
    g.translate(Math.cos(a) * 196, Math.sin(a) * 196);
    g.rotate(a + Math.PI / 4);
    g.fillRect(-7, -7, 14, 14);
    g.restore();
  }
  // 重ねた四角（八芒星）
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  for (const rot of [0, Math.PI / 4]) {
    g.save();
    g.rotate(rot);
    g.strokeRect(-118, -118, 236, 236);
    g.restore();
  }
  // 真ん中のほのかな光
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 150);
  gr.addColorStop(0, 'rgba(255,255,255,.28)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.globalAlpha = 1;
  g.fillStyle = gr;
  g.fillRect(-m, -m, N, N);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 舞台を作る（最初の1回だけ）。WebGL2 が使えなければ false */
function getStage() {
  if (S !== null) return S || null;
  S = false;
  const canvas = document.createElement('canvas');
  canvas.className = 'rpg-pv-cv';
  let gl = null;
  try {
    // 先に自分で文脈を作る（作れないときに three.js がコンソールへエラーを出さないように）
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_MAX));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    // ライト：半球光（空は冷たく地面は暖かく）・キー（暖色・左前の上）・リム（職業の色・右後ろ）・足元からの照り返し
    const hemi = new THREE.HemisphereLight(0xc4ccf0, 0x30200f, 0.75);
    const key = new THREE.DirectionalLight(0xffdcae, 1.9);
    key.position.set(-3.2, 5.2, 4.6);
    const rim = new THREE.DirectionalLight(0xffffff, 2.8);
    rim.position.set(3.4, 3.4, -4.4);
    const rim2 = new THREE.DirectionalLight(0xffffff, 1.0);
    rim2.position.set(-3.8, 2.2, -3.6);
    const under = new THREE.PointLight(0xffffff, 1.4, 3.5, 1.6);
    under.position.set(0, 0.22, 0.9);
    scene.add(hemi, key, rim, rim2, under);
    // 台座：二段の黒鉄の円柱、上の段に金の帯
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2521, metalness: 0.72, roughness: 0.42, flatShading: false });
    const ironDark = new THREE.MeshStandardMaterial({ color: 0x17140f, metalness: 0.6, roughness: 0.55 });
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.95, roughness: 0.28, emissive: 0x3a2808 });
    const ped = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.03, 0.2, 72), iron);
    top.position.y = -0.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.04, 72, 1, true), gold);
    band.position.y = -0.16;
    const low = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 0.2, 72), ironDark);
    low.position.y = -0.3;
    const band2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.025, 72, 1, true), gold);
    band2.position.y = -0.215;
    ped.add(top, band, low, band2);
    // 足元の紋章（ゆっくり回る）・光る輪・足元の影・台座のまわりの光
    const add = (o) => { o.renderOrder = 2; ped.add(o); return o; };
    const glowMat = (map, opacity) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const sigil = add(new THREE.Mesh(new THREE.CircleGeometry(0.94, 72), glowMat(sigilTex(), 0.85)));
    sigil.rotation.x = -Math.PI / 2;
    sigil.position.y = 0.004;
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.965, 0.013, 6, 144), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.004;
    const ring2 = add(new THREE.Mesh(new THREE.TorusGeometry(1.205, 0.01, 6, 144), new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false })));
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = -0.2;
    const shadow = add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(0,0,0,.75)'], [0.5, 'rgba(0,0,0,.38)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    const halo = add(new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), glowMat(radialTex([[0, 'rgba(255,255,255,.5)'], [0.5, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]), 0.5)));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.002;
    // 立ちのぼる光の粒（色で明るさを変える：加算なので黒は見えない）
    const pos = new Float32Array(MOTES * 3);
    const col = new Float32Array(MOTES * 3);
    const vel = new Float32Array(MOTES);
    for (let i = 0; i < MOTES; i++) spawnMote(pos, vel, i, Math.random() * 3.2);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const motes = add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.075, map: radialTex([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    scene.add(ped);
    const turn = new THREE.Group(); // キャラを載せて回す
    scene.add(turn);
    S = { renderer, scene, camera, rim, under, sigil, ring, halo, motes, pos, col, vel, turn, tint: new THREE.Color(), cur: null, fitTop: 2.4 };
  } catch {
    S = false;
  }
  return S || null;
}

function spawnMote(pos, vel, i, y = 0) {
  const a = Math.random() * Math.PI * 2;
  const r = 0.25 + Math.random() * 0.62;
  pos[i * 3] = Math.cos(a) * r;
  pos[i * 3 + 1] = y;
  pos[i * 3 + 2] = Math.sin(a) * r;
  vel[i] = 0.18 + Math.random() * 0.32;
}

/** 職業のモデル（キャッシュ）。top：いちばん高い所（カメラの引きに使う） */
function modelOf(id) {
  let m = models.get(id);
  if (!m) {
    const J = JOBS[id];
    const model = makeHero({ ...J.look, jobId: id, accent: parseInt(J.color.slice(1), 16) });
    const box = new THREE.Box3().setFromObject(model.group);
    m = { model, top: Number.isFinite(box.max.y) ? box.max.y : 2.3 };
    models.set(id, m);
  }
  return m;
}

/** 舞台に職業を出す（モデルの入れ替えと、職業の色での染め直し） */
function showJob(st, id) {
  if (!JOBS[id]) return;
  const m = modelOf(id);
  if (st.cur !== m) {
    if (st.cur) st.turn.remove(st.cur.model.group);
    st.turn.add(m.model.group);
    st.cur = m;
  }
  const c = st.tint.set(JOBS[id].color);
  st.rim.color.copy(c);
  st.under.color.copy(c).lerp(C_GOLD, 0.35);
  st.sigil.material.color.copy(c).lerp(C_CREAM, 0.35);
  st.ring.material.color.copy(c).lerp(C_WHITE, 0.25);
  st.halo.material.color.copy(c);
  st.fitTop = Math.min(3.4, Math.max(2.35, m.top));
}

/**
 * 3D 表示を作る
 * @param {object} [o] shift：キャラを右へずらす割合（0.14 なら幅の 14% 右。左に文字を重ねるとき）、zoom：寄せる倍率（舞台が低いとき 1 より大きく）
 * @returns {{ el: HTMLElement, attach(slot), setJob(id), destroy() }}
 */
export function createPreview({ shift = 0, zoom = 1 } = {}) {
  const el = document.createElement('div');
  el.className = 'rpg-pv';
  const st = getStage();
  el.hidden = !st; // WebGL が無いときは 3D の欄を出さない
  let job = null;
  let raf = 0;
  let alive = true;
  let t0 = performance.now();
  let last = t0;
  let w = 0;
  let h = 0;
  let fit = 0;
  let drag = 0; // 引っぱって回した分
  let dragX = null;

  /** 入れ物の大きさに合わせる。カメラは引きを fitTop（キャラの高さ）で決め、shift の分だけ画角をずらす */
  function fitView(nw, nh) {
    const { renderer, camera } = st;
    if (nw !== w || nh !== h) {
      w = nw;
      h = nh;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_MAX));
      renderer.setSize(w, h, false);
    }
    if (fit !== st.fitTop || camera.userData.w !== w || camera.userData.h !== h || camera.userData.shift !== shift) {
      fit = st.fitTop;
      const fullW = w * (1 + 2 * shift);
      camera.aspect = fullW / h;
      camera.setViewOffset(fullW, h, 0, 0, w, h);
      // 見せる高さ：台座の下（-BELOW）からキャラの上（fit＋ABOVE）まで。少し見下ろす
      // 舞台が細いときは、台座（半径 1.3＋余白）が左右に切れないところまで引く
      const side = Math.max(0.12, 0.5 - Math.abs(shift)) * w; // キャラの中心から近い方の端まで（px）
      const span = Math.max((fit + BELOW + ABOVE) / zoom, (h * 1.45) / side);
      const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const cy = span / 2 - BELOW; // 下の端（台座の下）は zoom によらず同じ所
      camera.position.set(0, cy + dist * 0.12, dist);
      camera.lookAt(0, cy, 0);
      camera.userData = { w, h, shift };
    }
  }

  function draw(now) {
    if (!st || owner !== ctrl) return;
    const nw = el.clientWidth;
    const nh = el.clientHeight;
    if (!nw || !nh) return; // 隠れている（スマホでは出さない）
    fitView(nw, nh);
    const t = (now - t0) / 1000;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    st.turn.rotation.y = START_YAW + t * SPIN + drag;
    st.cur?.model.tick?.(now / 1000);
    st.sigil.rotation.z = -t * 0.12;
    // 光の粒：上へのぼり、上の方で消える
    const { pos, col, vel, tint } = st;
    for (let i = 0; i < MOTES; i++) {
      let y = pos[i * 3 + 1] + vel[i] * dt;
      if (y > 3.2) {
        spawnMote(pos, vel, i, 0);
        y = 0;
      }
      pos[i * 3 + 1] = y;
      const k = Math.sin(Math.min(1, y / 3.2) * Math.PI) * 0.9;
      col[i * 3] = tint.r * k;
      col[i * 3 + 1] = tint.g * k;
      col[i * 3 + 2] = tint.b * k;
    }
    st.motes.geometry.attributes.position.needsUpdate = true;
    st.motes.geometry.attributes.color.needsUpdate = true;
    st.renderer.render(st.scene, st.camera);
  }

  function loop(now) {
    raf = 0;
    if (!alive || owner !== ctrl) return;
    raf = requestAnimationFrame(loop);
    draw(now);
  }

  // 引っぱって回す（マウス・タッチ）
  el.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    drag += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  });
  const endDrag = () => { dragX = null; };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  const ctrl = {
    el,
    /** 描き直した画面の slot と入れ替える（キャンバスは同じ物を使い回す）。入れたその場で1枚描く */
    attach(slot) {
      if (!alive || !slot) return;
      if (slot !== el) slot.replaceWith(el);
      if (!st) return;
      if (owner !== ctrl) {
        owner = ctrl;
        t0 = last = performance.now();
        w = h = fit = 0;
      }
      if (st.renderer.domElement.parentNode !== el) el.appendChild(st.renderer.domElement);
      if (job) showJob(st, job);
      draw(performance.now());
      if (!raf) raf = requestAnimationFrame(loop);
    },
    /** 出す職業を変える（描くのは次の attach か次のフレーム）。新しい職業は斜め前を向いたところから回り始める */
    setJob(id) {
      if (!JOBS[id] || id === job) return;
      if (job) {
        t0 = performance.now();
        drag = 0;
      }
      job = id;
      if (st && owner === ctrl) showJob(st, id);
    },
    /** 止めてキャンバスを外す（舞台・モデルは次に開いたとき使い回す） */
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (st && owner === ctrl) {
        owner = null;
        st.renderer.domElement.remove();
      }
      el.remove();
    },
  };
  return ctrl;
}
