import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class CharacterPreview3D {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private loader = new GLTFLoader();
  private modelGroup = new THREE.Group();
  private rafId = 0;
  private disposed = false;
  private isDragging = false;
  private lastX = 0;
  private targetRotY = 0;
  private currentGlb = '';

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();

    const width = Math.max(180, container.clientWidth || 260);
    const height = Math.max(180, container.clientHeight || 260);

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    this.camera.position.set(0, 1.35, 4.3);
    this.camera.lookAt(0, 1.0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Warm festival studio lights
    const hemi = new THREE.HemisphereLight(0xfff7ed, 0x312e81, 1.1);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffedd5, 1.6);
    key.position.set(3, 5, 4);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-4, 3, -3);
    this.scene.add(rim);

    // Wooden festival pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.48, metalness: 0.15 }),
    );
    pedestal.position.y = -0.11;
    this.scene.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.035, 12, 36),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.25,
        metalness: 0.75,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.scene.add(this.modelGroup);

    this.bindEvents();
    this.animate();
  }

  private onPointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.lastX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.targetRotY += dx * 0.014;
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(180, this.container.clientWidth || 260);
    const height = Math.max(180, this.container.clientHeight || 260);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  public loadCharacter(glbPath: string): void {
    if (this.currentGlb === glbPath) return;
    this.currentGlb = glbPath;

    // Clear previous model
    while (this.modelGroup.children.length > 0) {
      this.modelGroup.remove(this.modelGroup.children[0]);
    }

    this.loader.load(
      glbPath,
      (gltf) => {
        if (this.disposed || this.currentGlb !== glbPath) return;
        const root = gltf.scene;
        root.scale.setScalar(1.0);
        root.position.set(0, 0, 0);
        this.modelGroup.add(root);
      },
      undefined,
      () => {
        // Fallback cute sphere character if GLB fails to load
        if (this.disposed) return;
        const fallback = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 20, 16),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 }),
        );
        fallback.position.y = 0.85;
        this.modelGroup.add(fallback);
      },
    );
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (!this.isDragging) {
      this.targetRotY += 0.008;
    }
    this.modelGroup.rotation.y += (this.targetRotY - this.modelGroup.rotation.y) * 0.14;
    this.modelGroup.position.y = Math.sin(performance.now() * 0.003) * 0.04;
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
