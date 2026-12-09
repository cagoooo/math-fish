import * as THREE from 'three';
import type { ItemMotion, PowerUpDef } from '../engine/powerUps';

export interface JumpingFishEffect {
  mesh: THREE.Group;
  start: THREE.Vector3;
  target: THREE.Vector3;
  elapsed: number;
  duration: number;
  startScale: number;
}

export interface MarqueeBulb {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  index: number;
}

export interface FloatingText3D {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.CanvasTexture;
  elapsed: number;
  duration: number;
  startY: number;
}

/**
 * 在魚池木框旁建立一個可愛的石門夜市撈金魚小魚碗，撈中的金魚會跳進來！
 */
export function buildFishBowl(x: number, z: number, accentHex: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, -0.15, z);

  // Outer translucent ceramic/glass bowl
  const bowlMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15,
    clearcoat: 0.9,
  });
  const bowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 20, 14, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72),
    bowlMat,
  );
  group.add(bowl);

  // Colored rim ring matching player theme
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.49, 0.05, 10, 28),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.3,
      emissive: accentHex,
      emissiveIntensity: 0.35,
    }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.38;
  group.add(rim);

  // Shimmering water disc inside bowl
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.47, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.24;
  group.add(water);

  // Wooden coaster stand under bowl
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.16, 20),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }),
  );
  stand.position.y = -0.52;
  group.add(stand);

  return group;
}

/**
 * 沿著魚池四邊木框安裝石門夜市霓虹跑馬燈泡。
 */
export function buildMarqueeBulbs(
  scene: THREE.Scene,
  halfW: number,
  halfD: number,
  offset = 0.28,
): MarqueeBulb[] {
  const bulbs: MarqueeBulb[] = [];
  const geo = new THREE.SphereGeometry(0.11, 10, 8);
  const positions: Array<[number, number]> = [];

  const xEdge = halfW + offset;
  const zEdge = halfD + offset;
  const xCount = 5;
  for (let i = 0; i < xCount; i++) {
    const x = -halfW + ((halfW * 2) / (xCount - 1)) * i;
    positions.push([x, -zEdge]);
  }
  positions.push([xEdge, 0]);
  for (let i = xCount - 1; i >= 0; i--) {
    const x = -halfW + ((halfW * 2) / (xCount - 1)) * i;
    positions.push([x, zEdge]);
  }
  positions.push([-xEdge, 0]);

  positions.forEach(([x, z], index) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.31, z);
    scene.add(mesh);
    bulbs.push({ mesh, mat, index });
  });

  return bulbs;
}

const FESTIVE_PALETTE = [0xfef08a, 0x38bdf8, 0xf97316, 0x4ade80, 0xf472b6];

/**
 * 平常散發溫暖微光；連擊達 5 以上或最後 10 秒 Fever Time 點亮石門夜市彩虹金色跑馬燈！
 */
export function updateMarqueeBulbs(
  bulbs: MarqueeBulb[],
  elapsedSec: number,
  highComboActive: boolean,
  isFeverActive = false,
): void {
  if (!highComboActive && !isFeverActive) {
    for (const b of bulbs) {
      b.mat.emissive.setHex(0xf59e0b);
      b.mat.emissiveIntensity = 0.35 + Math.sin(elapsedSec * 2.2 + b.index * 0.5) * 0.12;
      b.mesh.scale.setScalar(1.0);
    }
    return;
  }

  const speed = isFeverActive ? 18 : 10;
  const head = Math.floor(elapsedSec * speed) % Math.max(1, bulbs.length);
  for (const b of bulbs) {
    const dist = (b.index - head + bulbs.length) % bulbs.length;
    const isLit = dist < (isFeverActive ? 6 : 4);
    const paletteHex = FESTIVE_PALETTE[(b.index + Math.floor(elapsedSec * (isFeverActive ? 6 : 3))) % FESTIVE_PALETTE.length];
    b.mat.emissive.setHex(isLit ? paletteHex : isFeverActive ? 0xf59e0b : 0xd97706);
    b.mat.emissiveIntensity = isLit ? (isFeverActive ? 2.6 : 2.1) : (isFeverActive ? 0.8 : 0.45);
    b.mesh.scale.setScalar(isLit ? (isFeverActive ? 1.45 : 1.32) : 0.95);
  }
}

/**
 * 拋物線跳進魚碗的動態更新。
 */
export function updateJumpingFishes(
  scene: THREE.Scene,
  list: JumpingFishEffect[],
  dt: number,
): JumpingFishEffect[] {
  const remaining: JumpingFishEffect[] = [];
  for (const j of list) {
    j.elapsed += dt;
    const t = Math.min(1, j.elapsed / j.duration);
    const arcHeight = 2.6 * 4 * t * (1 - t);
    j.mesh.position.lerpVectors(j.start, j.target, t);
    j.mesh.position.y += arcHeight;
    j.mesh.rotation.y += dt * 10;
    j.mesh.rotation.z = (0.5 - t) * 1.1;
    const scale = j.startScale * (1 - t * 0.55);
    j.mesh.scale.setScalar(Math.max(0.2, scale));

    if (t >= 1) {
      scene.remove(j.mesh);
    } else {
      remaining.push(j);
    }
  }
  return remaining;
}

/**
 * 強化的魚群與數字牌防重疊推力，讓大屏與平板手機都能清楚分辨每條魚的數字。
 */
export function separateFishNeighbors<T extends { id: number; alive: boolean; pos: THREE.Vector3 }>(
  fish: T,
  allFishes: T[],
  dt: number,
  minDist = 1.85,
): void {
  const minDistSq = minDist * minDist;
  for (const other of allFishes) {
    if (!other.alive || other.id === fish.id) continue;
    const dx = fish.pos.x - other.pos.x;
    const dz = fish.pos.z - other.pos.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 0.0008 && distSq < minDistSq) {
      const dist = Math.sqrt(distSq);
      const push = ((minDist - dist) / minDist) * 2.1 * dt;
      fish.pos.x += (dx / dist) * push;
      fish.pos.z += (dz / dist) * push;
    }
  }
}

/**
 * 3D 撈魚微回饋飄字（例如「+150」、「❌ -20」），讓玩家在視線不離魚池下立刻看到結果。
 */
export function spawnFloatingText3D(
  scene: THREE.Scene,
  list: FloatingText3D[],
  pos: THREE.Vector3,
  text: string,
  color = '#fde047',
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '900 54px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 1,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const startY = Math.max(1.25, pos.y + 1.25);
  sprite.position.set(pos.x, startY, pos.z);
  sprite.scale.set(2.55, 0.88, 1);
  sprite.renderOrder = 999;
  scene.add(sprite);

  list.push({
    sprite,
    mat,
    tex,
    elapsed: 0,
    duration: 0.78,
    startY,
  });
}

export function updateFloatingTexts3D(
  scene: THREE.Scene,
  list: FloatingText3D[],
  dt: number,
): FloatingText3D[] {
  const remaining: FloatingText3D[] = [];
  for (const item of list) {
    item.elapsed += dt;
    const t = Math.min(1, item.elapsed / item.duration);
    item.sprite.position.y = item.startY + t * 1.35;
    const popScale = t < 0.2 ? 0.8 + (t / 0.2) * 0.35 : 1.15 - (t - 0.2) * 0.15;
    item.sprite.scale.set(2.55 * popScale, 0.88 * popScale, 1);
    item.mat.opacity = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);

    if (t >= 1) {
      scene.remove(item.sprite);
      item.mat.dispose();
      item.tex.dispose();
    } else {
      remaining.push(item);
    }
  }
  return remaining;
}

/**
 * 沿著 Raycast 命中目標或其父節點向上尋找 `userData.fishId`，達成「指哪撈哪」。
 */
export function findHitFishId(
  raycaster: THREE.Raycaster,
  targets: THREE.Object3D[],
): number | null {
  if (targets.length === 0) return null;
  const hits = raycaster.intersectObjects(targets, true);
  for (const hit of hits) {
    let cur: THREE.Object3D | null = hit.object;
    while (cur) {
      const fishId = cur.userData?.fishId;
      if (typeof fishId === 'number') {
        return fishId;
      }
      cur = cur.parent;
    }
  }
  return null;
}

/**
 * 道具魚頭上的招牌：用道具自己的顏色與圖示，一眼就分得出是哪一種。
 */
export function makePowerUpSprite(def: PowerUpDef, portrait: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 144);
    ctx.beginPath();
    ctx.roundRect(14, 20, 228, 104, 36);
    ctx.fillStyle = def.color;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = def.border;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '56px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(def.emoji, 70, 74);
    ctx.font = '900 44px "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15,23,42,0.55)';
    ctx.strokeText(def.label, 158, 76);
    ctx.fillText(def.label, 158, 76);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  sprite.scale.set(portrait ? 1.5 : 1.55, portrait ? 0.85 : 0.88, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export interface ItemSteerState {
  vel: THREE.Vector3;
  baseSpeed: number;
  itemMotion?: ItemMotion;
  itemAge: number;
  itemPhase: number;
}

/**
 * 道具魚的游法：直線穿越、之字形、繞圈、忽快忽慢的衝刺。
 * 在魚群正常游動之後呼叫，會直接改寫速度方向。
 */
export function steerItemFish(f: ItemSteerState, dt: number): void {
  f.itemAge += dt;
  const speed = f.baseSpeed;
  switch (f.itemMotion) {
    case 'zigzag':
      f.vel.set(Math.sign(f.vel.x || 1) * speed * 0.9, 0, Math.sin(f.itemAge * 3.4 + f.itemPhase) * speed * 1.1);
      break;
    case 'orbit': {
      const a = Math.atan2(f.vel.z, f.vel.x) + dt * 1.35;
      f.vel.set(Math.cos(a) * speed, 0, Math.sin(a) * speed);
      break;
    }
    case 'dash': {
      const mul = 0.55 + 1.5 * Math.max(0, Math.sin(f.itemAge * 2.2 + f.itemPhase));
      const a = Math.atan2(f.vel.z, f.vel.x);
      f.vel.set(Math.cos(a) * speed * mul, 0, Math.sin(a) * speed * mul);
      break;
    }
    default:
      break;
  }
}

/** 道具魚快離開時閃爍提醒：回傳 0.8～1.15 的縮放倍率，還早就回傳 1 */
export function itemExpiryPulse(age: number, life: number): number {
  const left = life - age;
  if (left > 3) return 1;
  return 0.97 + Math.sin(age * 16) * 0.18;
}
