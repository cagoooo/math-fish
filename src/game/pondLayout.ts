import * as THREE from 'three';

/** 魚池尺寸與周邊擺設位置。直式螢幕用「窄而長」的魚池，才能整池入鏡又不會太小。 */
export interface PondLayout {
  tall: boolean;
  halfW: number;
  halfD: number;
  netStartX: number;
  bowlX: number;
  aiHomeX: number;
}

export function getPondLayout(portrait: boolean): PondLayout {
  return portrait
    ? { tall: true, halfW: 3.4, halfD: 4.9, netStartX: 1.6, bowlX: 1.65, aiHomeX: 1.8 }
    : { tall: false, halfW: 5.4, halfD: 3.15, netStartX: 2.4, bowlX: 2.45, aiHomeX: 2.7 };
}

/** 直式畫面上下被 HUD 蓋住的像素（上：題目招牌與兩張選手卡；下：按鈕列） */
export const HUD_TOP_PX = 170;
export const HUD_BOTTOM_PX = 62;

const VIEW_DIR = new THREE.Vector3(0, 0.92, 0.4).normalize();

/** 需要完整入鏡的點：四邊木框外緣與前方兩個小魚碗 */
export function pondFramePoints(layout: PondLayout): THREE.Vector3[] {
  const x = layout.halfW + 0.7;
  const z = layout.halfD + 0.7;
  const bowlZ = layout.halfD + 1.25;
  return [
    new THREE.Vector3(-x, 0.3, -z),
    new THREE.Vector3(x, 0.3, -z),
    new THREE.Vector3(-x, 0.3, z),
    new THREE.Vector3(x, 0.3, z),
    new THREE.Vector3(-layout.bowlX, 0.1, bowlZ),
    new THREE.Vector3(layout.bowlX, 0.1, bowlZ),
  ];
}

/**
 * 找出能讓整座魚池落在 HUD 中間空白區的最近鏡頭距離，並用 view offset 把畫面移到該區中央。
 * camera 的 aspect 與 fov 需先設好。回傳鏡頭到池心的距離。
 */
export function fitPondCamera(camera: THREE.PerspectiveCamera, layout: PondLayout, w: number, h: number): number {
  const points = pondFramePoints(layout);
  // 開局後轉成橫向時 HUD 是單列，預留高度比較少
  const topPx = h >= w ? HUD_TOP_PX : 100;
  const bandPx = Math.max(h * 0.5, h - topPx - HUD_BOTTOM_PX);
  camera.clearViewOffset();

  const measure = (dist: number) => {
    camera.position.copy(VIEW_DIR).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    let maxX = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      const v = p.clone().project(camera);
      maxX = Math.max(maxX, Math.abs(v.x));
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    return { maxX, minY, maxY };
  };

  let near = 10;
  let far = 70;
  for (let i = 0; i < 30; i++) {
    const mid = (near + far) / 2;
    const m = measure(mid);
    if (m.maxX <= 0.99 && ((m.maxY - m.minY) / 2) * h <= bandPx) far = mid;
    else near = mid;
  }

  const fitted = measure(far);
  const centerPx = ((1 - (fitted.maxY + fitted.minY) / 2) / 2) * h;
  const wantedPx = h - HUD_BOTTOM_PX - bandPx / 2;
  camera.setViewOffset(w, h, 0, centerPx - wantedPx, w, h);
  camera.updateProjectionMatrix();
  return far;
}
