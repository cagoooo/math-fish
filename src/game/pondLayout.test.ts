import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HUD_BOTTOM_PX, HUD_TOP_PX, fitPondCamera, getPondLayout, pondFramePoints } from './pondLayout';

// 手機直式、平板直式，以及開局後把裝置轉向的組合
const CASES: Array<[number, number, boolean]> = [
  [360, 740, true],
  [390, 844, true],
  [430, 932, true],
  [768, 1024, true],
  [390, 844, false],
  [844, 390, true],
];

describe('直式魚池完整入鏡', () => {
  for (const [w, h, tall] of CASES) {
    it(`${w}×${h}（${tall ? '直長池' : '橫寬池'}）木框與魚碗都在畫面內`, () => {
      const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 150);
      const layout = getPondLayout(tall);
      fitPondCamera(camera, layout, w, h);
      camera.updateMatrixWorld();

      for (const point of pondFramePoints(layout)) {
        const v = point.clone().project(camera);
        const px = ((v.x + 1) / 2) * w;
        const py = ((1 - v.y) / 2) * h;
        expect(px).toBeGreaterThanOrEqual(0);
        expect(px).toBeLessThanOrEqual(w);
        // 直向時要避開上下 HUD
        if (h >= w && h - HUD_TOP_PX - HUD_BOTTOM_PX >= h * 0.5) {
          expect(py).toBeGreaterThanOrEqual(HUD_TOP_PX - 1);
          expect(py).toBeLessThanOrEqual(h - HUD_BOTTOM_PX + 1);
        }
      }
    });
  }
});
