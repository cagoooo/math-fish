import type * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const glbPromiseCache = new Map<string, Promise<THREE.Group | null>>();

/**
 * Shared GLB template cache so Dual-Pond mode loads each Blender model once
 * and clones fresh instances cleanly into both P1 and P2 Three.js scenes.
 */
export function loadCachedGlbClone(url: string): Promise<THREE.Group | null> {
  let promise = glbPromiseCache.get(url);
  if (!promise) {
    promise = loader
      .loadAsync(url)
      .then((gltf) => gltf.scene)
      .catch(() => null);
    glbPromiseCache.set(url, promise);
  }
  return promise.then((scene) => (scene ? scene.clone(true) : null));
}
