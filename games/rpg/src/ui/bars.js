// 敵の頭上 HP バー（カメラを向く板。geometry / material / テクスチャは全バーで共有し、バーごとに作るのは Mesh だけ）
// 見た目：細い古金の枠＋黒い地（下絵のテクスチャ）に、上が明るく下が暗い赤の帯（縦のグラデーション）
// トーンマッピング・ブルームがかかっても白飛びしにくいよう、いちばん明るい所も抑えた色にしてある
import * as THREE from 'three';

/** 枠と地のテクスチャ（細い金の縁・黒い地・内側の影） */
function frameTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,7,9,0.9)';
  g.fillRect(0, 0, 128, 24);
  g.strokeStyle = 'rgba(176,140,74,0.95)'; // 古金の細い縁
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 22);
  g.strokeStyle = 'rgba(0,0,0,0.9)';
  g.lineWidth = 2;
  g.strokeRect(3, 3, 122, 18);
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
  const bgGeo = new THREE.PlaneGeometry(1.28, 0.2);
  const fillGeo = new THREE.PlaneGeometry(1.16, 0.105);
  fillGeo.translate(0.58, 0, 0); // 左端を原点に（scale.x で減らす）
  // どちらも transparent にして同じ描く順の列に入れる（renderOrder で 枠 → 帯 の順に重なる）
  const bgMat = new THREE.MeshBasicMaterial({ map: frameTexture(), transparent: true, depthTest: false, depthWrite: false });
  const fillMat = new THREE.MeshBasicMaterial({ map: fillTexture(), transparent: true, depthTest: false, depthWrite: false });
  const items = new Set();

  return {
    add(y) {
      const g = new THREE.Group();
      const bg = new THREE.Mesh(bgGeo, bgMat);
      const fill = new THREE.Mesh(fillGeo, fillMat);
      bg.renderOrder = 20;
      fill.renderOrder = 21;
      fill.position.set(-0.58, 0, 0.001);
      g.add(bg, fill);
      g.visible = false;
      group.add(g);
      const b = { g, fill, y };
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
    update(camera) {
      for (const b of items) if (b.g.visible) b.g.quaternion.copy(camera.quaternion);
    },
  };
}
