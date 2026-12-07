import * as THREE from 'three';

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
 * 平常散發溫暖微光；連擊達 5 以上時點亮石門夜市彩虹金色跑馬燈！
 */
export function updateMarqueeBulbs(
  bulbs: MarqueeBulb[],
  elapsedSec: number,
  highComboActive: boolean,
): void {
  if (!highComboActive) {
    for (const b of bulbs) {
      b.mat.emissive.setHex(0xf59e0b);
      b.mat.emissiveIntensity = 0.35 + Math.sin(elapsedSec * 2.2 + b.index * 0.5) * 0.12;
      b.mesh.scale.setScalar(1.0);
    }
    return;
  }

  const head = Math.floor(elapsedSec * 10) % Math.max(1, bulbs.length);
  for (const b of bulbs) {
    const dist = (b.index - head + bulbs.length) % bulbs.length;
    const isLit = dist < 4;
    const paletteHex = FESTIVE_PALETTE[(b.index + Math.floor(elapsedSec * 3)) % FESTIVE_PALETTE.length];
    b.mat.emissive.setHex(isLit ? paletteHex : 0xd97706);
    b.mat.emissiveIntensity = isLit ? 2.1 : 0.45;
    b.mesh.scale.setScalar(isLit ? 1.32 : 0.95);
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
