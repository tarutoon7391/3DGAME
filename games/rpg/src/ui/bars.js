// 敵の頭上 HP バー（カメラを向く板。geometry / material / テクスチャは全バーで共有し、バーごとに作るのは Mesh だけ）
// 見た目：細い古金の枠＋黒い地（下絵のテクスチャ）に、上が明るく下が暗い赤の帯（縦のグラデーション）。
//   一人称の照準の下の札（ui/hud_aim.js・hud.css の .hud-aim）と同じ作り
// 画面上の大きさ：遠いと小さくなるが、幅は MIN_PX〜MAX_PX に収める（近づいても太く大きくならない。枠の太さもほぼ一定）
// 一人称で照準の先にいる敵（hud_aim.js が b.aimed を立てる）は、照準の下の札に出すので頭上のバーは隠す（同じ HP を2本出さない）
// トーンマッピング・ブルームがかかっても白飛びしにくいよう、いちばん明るい所も抑えた色にしてある
import * as THREE from 'three';

const BW = 1.28; // 枠の幅（m。遠近で縮めたときの基準）
const BH = 0.16; // 枠の高さ（m。幅の 1/8）
const MIN_PX = 72; // 画面上の幅の下限（px）
const MAX_PX = 100; // 画面上の幅の上限（px）

/** 枠と地のテクスチャ（128x16。外側に古金の細い縁、その内側に黒い溝、真ん中が帯の入る所） */
function frameTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,7,9,0.88)';
  g.fillRect(0, 0, 128, 16);
  g.strokeStyle = 'rgba(176,140,74,0.95)'; // 古金の細い縁
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 14);
  g.strokeStyle = 'rgba(0,0,0,0.92)';
  g.strokeRect(3, 3, 122, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** 赤い帯のテクスチャ（縦のグラデーション。横に縮めても崩れない） */
function fillTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 16;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 16);
  gr.addColorStop(0, '#e8846c');
  gr.addColorStop(0.3, '#d23a2c');
  gr.addColorStop(0.75, '#9a1a12');
  gr.addColorStop(1, '#5c0c08');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

export function createBars(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const bgGeo = new THREE.PlaneGeometry(BW, BH);
  // 帯は枠の内側（テクスチャの 4〜124px × 4〜12px）。左端を原点に（scale.x で減らす）
  const FW = (BW * 120) / 128;
  const fillGeo = new THREE.PlaneGeometry(FW, BH / 2);
  fillGeo.translate(FW / 2, 0, 0);
  // どちらも transparent にして同じ描く順の列に入れる（renderOrder で 枠 → 帯 の順に重なる）
  const bgMat = new THREE.MeshBasicMaterial({ map: frameTexture(), transparent: true, depthTest: false, depthWrite: false });
  const fillMat = new THREE.MeshBasicMaterial({ map: fillTexture(), transparent: true, depthTest: false, depthWrite: false });
  const items = new Set();
  // 大きさの計算に使う（毎フレーム new しない）
  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  return {
    add(y) {
      const g = new THREE.Group();
      const bg = new THREE.Mesh(bgGeo, bgMat);
      const fill = new THREE.Mesh(fillGeo, fillMat);
      bg.renderOrder = 20;
      fill.renderOrder = 21;
      fill.position.set(-FW / 2, 0, 0.001);
      g.add(bg, fill);
      g.visible = false;
      group.add(g);
      const b = { g, fill, y, aimed: false }; // aimed：一人称の照準の札に出ている（頭上は隠す）
      items.add(b);
      return b;
    },
    set(b, pos, ratio, show) {
      b.g.visible = show && ratio > 0;
      if (!b.g.visible) return;
      b.g.position.set(pos.x, pos.y + b.y, pos.z);
      b.fill.scale.x = Math.max(0.001, ratio);
    },
    remove(b) {
      group.remove(b.g);
      items.delete(b);
    },
    /** 毎フレーム（set の後）：カメラに向け、画面上の幅を MIN_PX〜MAX_PX に収める */
    update(camera) {
      camera.getWorldPosition(camPos);
      camera.getWorldDirection(camDir);
      const k = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, innerHeight); // 奥行き 1m で 1px が何 m か
      for (const b of items) {
        if (!b.g.visible) continue;
        if (b.aimed) {
          b.g.visible = false;
          continue;
        }
        b.g.quaternion.copy(camera.quaternion);
        const depth = tmp.copy(b.g.position).sub(camPos).dot(camDir);
        if (depth < 0.05) continue;
        const px = BW / (depth * k); // 縮めないときの画面上の幅
        const s = px > MAX_PX ? MAX_PX / px : px < MIN_PX ? MIN_PX / px : 1;
        b.g.scale.setScalar(s);
      }
    },
  };
}
