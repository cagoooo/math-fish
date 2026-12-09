import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getCharacterById, type CharacterId } from '../data/characters';
import {
  generateMathQuestion,
  type MathConfig,
  type MathQuestion,
} from '../engine/mathGenerator';
import {
  createInitialPlayerStats,
  recordAttempt,
  type PlayerBattleStats,
} from '../engine/scoring';
import { soundEngine } from '../audio/soundEngine';
import { buildFishWave } from '../engine/fishWave';
import {
  chooseCorrectKind,
  pickReaction,
  reactionHoldSec,
  type CharMood,
  type ReactionKind,
} from '../data/characterReactions';
import {
  NO_BUFFS,
  POWER_UP_DEFS,
  POWER_UP_RULES,
  absorbWrongWithShield,
  addBonusScore,
  itemLifetimeSec,
  maxConcurrentItems,
  nextItemDelaySec,
  pickItemMotion,
  pickPowerUp,
  pickSweepTargets,
  resolveLucky,
  type ItemMotion,
  type PlayerBuffs,
  type PowerUpType,
} from '../engine/powerUps';
import { CharacterActor } from './characterActor';
import {
  buildFishBowl,
  buildMarqueeBulbs,
  findHitFishId,
  itemExpiryPulse,
  makePowerUpSprite,
  separateFishNeighbors,
  spawnFloatingText3D,
  steerItemFish,
  updateFloatingTexts3D,
  updateJumpingFishes,
  updateMarqueeBulbs,
  type FloatingText3D,
  type JumpingFishEffect,
  type MarqueeBulb,
} from './pondEffects';
import { fitPondCamera, getPondLayout, type PondLayout } from './pondLayout';

export type GameMode = 'ai' | 'duel';
export type AiDifficulty = 'easy' | 'normal' | 'hard';
export type { PowerUpType } from '../engine/powerUps';

export interface FloatingFeedback {
  id: number;
  player: 1 | 2;
  text: string;
  color: string;
}

export interface BattleSnapshot {
  timeLeftSec: number;
  question: MathQuestion;
  p1: PlayerBattleStats;
  p2: PlayerBattleStats;
  p1CooldownSec: number;
  p2CooldownSec: number;
  freezeRemainingSec: number;
  feedbacks: FloatingFeedback[];
  paused: boolean;
  finished: boolean;
  countdownText: string | null;
  isFever: boolean;
  /** 魚群暴衝（浪花道具）剩餘秒數 */
  rushRemainingSec: number;
  p1Mood: CharMood | null;
  p2Mood: CharMood | null;
  p1Buffs: PlayerBuffs;
  p2Buffs: PlayerBuffs;
}

interface PondFish {
  id: number;
  mesh: THREE.Group;
  labelSprite: THREE.Sprite;
  kind: 'ryukin' | 'ranchu' | 'golden' | 'item';
  value: number;
  isCorrect: boolean;
  powerUp?: PowerUpType;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseSpeed: number;
  wobblePhase: number;
  alive: boolean;
  /** 道具魚專用：游法、在池中待了多久、壽命 */
  itemMotion?: ItemMotion;
  itemAge: number;
  itemPhase: number;
  itemLife: number;
}

interface NetController {
  player: 1 | 2;
  characterId: CharacterId;
  group: THREE.Group;
  paperMesh: THREE.Mesh | null;
  ringMesh: THREE.Mesh;
  pos: THREE.Vector3;
  dipTimer: number;
  cooldownSec: number;
  invincibleSec: number;
  scoopRadius: number;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface FishPondEngineOptions {
  container: HTMLElement;
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  mathConfig: MathConfig;
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  onSnapshot: (snapshot: BattleSnapshot) => void;
  onGameOver: (finalSnapshot: BattleSnapshot) => void;
}

const AI_STRIKE_HOLD_SEC = 0.5;

export class FishPondEngine {
  private opts: FishPondEngineOptions;
  // 開局時依螢幕方向決定魚池形狀；中途轉向只調整鏡頭
  private layout!: PondLayout;
  // 單人模式 AI 網子的固定休息位置；思考時不可以靠近任何特定的魚，否則學生會跟著猜答案
  private aiHome = new THREE.Vector3();
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private loader = new GLTFLoader();

  private templates: Record<string, THREE.Group> = {};
  private fishes: PondFish[] = [];
  private particles: SplashParticle[] = [];
  private jumpingFishes: JumpingFishEffect[] = [];
  private floatingTexts: FloatingText3D[] = [];
  private marqueeBulbs: MarqueeBulb[] = [];
  private waterMesh!: THREE.Mesh;
  private baseCamPos = new THREE.Vector3(0, 10.6, 8.6);
  private shakeTimer = 0;
  private assetsReady = false;
  private countdownActive = true;
  private countdownTimer = 0;
  private loadingGuardSec = 0;
  private lastCountdownLabel: string | null = '準備魚池中...';

  private net1!: NetController;
  private net2!: NetController;
  private keys = new Set<string>();
  private virtualInput: Record<1 | 2, { dx: number; dy: number }> = {
    1: { dx: 0, dy: 0 },
    2: { dx: 0, dy: 0 },
  };
  private raycaster = new THREE.Raycaster();
  private waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private p1Stats: PlayerBattleStats;
  private p2Stats: PlayerBattleStats;
  private currentQuestion: MathQuestion;
  private questionSpawnTime = performance.now();
  private timeLeftSec: number;
  private lastWholeSecond: number;
  private freezeRemainingSec = 0;
  private rushRemainingSec = 0;
  private totalSec: number;
  private nextItemSpawnIn = 9;
  private recentItems: PowerUpType[] = [];

  // 角色互動：兩位角色的 3D 演員、HUD 表情與身上的加成
  private actor1: CharacterActor | null = null;
  private actor2: CharacterActor | null = null;
  private mood1: CharMood | null = null;
  private mood2: CharMood | null = null;
  private doubleSec: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private shield: Record<1 | 2, boolean> = { 1: false, 2: false };
  private feverAnnounced = false;

  private aiThinkTimer = 1.6;
  private aiWantsCorrect = true;
  private aiHoldSec = 0;
  private aiThinkSprite: THREE.Sprite | null = null;

  private feedbacks: FloatingFeedback[] = [];
  private feedbackSeq = 1;
  private fishSeq = 1;
  private paused = false;
  private finished = false;
  private disposed = false;
  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastSnapshotEmit = 0;

  constructor(opts: FishPondEngineOptions) {
    this.opts = opts;
    this.p1Stats = createInitialPlayerStats(opts.p1CharId);
    this.p2Stats = createInitialPlayerStats(opts.p2CharId);
    this.currentQuestion = generateMathQuestion(opts.mathConfig);
    this.timeLeftSec = Math.max(30, opts.mathConfig.durationSec || 90);
    this.totalSec = this.timeLeftSec;
    this.lastWholeSecond = Math.ceil(this.timeLeftSec);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.032);

    const w = Math.max(320, opts.container.clientWidth || window.innerWidth);
    const h = Math.max(240, opts.container.clientHeight || window.innerHeight);

    this.layout = getPondLayout(w / h < 0.85);
    this.aiHome.set(this.layout.aiHomeX, 0.16, this.layout.halfD - 0.55);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 150);
    this.updateCameraForViewport(w, h);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    opts.container.innerHTML = '';
    opts.container.appendChild(this.renderer.domElement);

    this.buildEnvironment();
    this.net1 = this.createNetController(1, opts.p1CharId, new THREE.Vector3(-this.layout.netStartX, 0.16, 0.6));
    this.net2 = this.createNetController(
      2,
      opts.p2CharId,
      opts.mode === 'ai' ? this.aiHome.clone() : new THREE.Vector3(this.layout.netStartX, 0.16, 0.6),
    );
    if (opts.mode === 'ai') {
      this.aiThinkSprite = this.makeBadgeSprite('🤔', '#7c3aed');
      this.aiThinkSprite.position.set(0.82, 0.88, 0.72);
      this.net2.group.add(this.aiThinkSprite);
    }

    this.bindEvents();
    void this.loadAssetsAndSpawn();
    this.emitSnapshot(true);
    this.loop(performance.now());
  }

  private isPortraitViewport(): boolean {
    const w = this.opts.container.clientWidth || window.innerWidth;
    const h = this.opts.container.clientHeight || window.innerHeight;
    return w / Math.max(1, h) < 0.85;
  }

  /**
   * Dynamically frames the full Shimen wooden fish pond across desktop, tablet,
   * and portrait mobile phones so no fish ever gets clipped off left/right edges!
   */
  private updateCameraForViewport(w: number, h: number): void {
    const aspect = Math.max(0.38, w / Math.max(1, h));
    const portrait = aspect < 0.85;
    this.camera.aspect = aspect;
    this.camera.fov = portrait ? 46 : 44;
    this.camera.updateProjectionMatrix();

    const fog = this.scene.fog as THREE.FogExp2;
    if (portrait || this.layout.tall) {
      const dist = fitPondCamera(this.camera, this.layout, w, h);
      this.baseCamPos.copy(this.camera.position);
      // 鏡頭拉遠時霧要跟著變淡，否則手機畫面會整個灰暗
      fog.density = 0.032 * Math.min(1, 14 / dist);
      return;
    }

    this.camera.clearViewOffset();
    fog.density = 0.032;
    if (aspect < 1.25) {
      // Square / tablet viewport
      this.baseCamPos.set(0, 12.2, 9.6);
      this.camera.position.copy(this.baseCamPos);
      this.camera.lookAt(0, 0, 0.1);
    } else {
      // Wide desktop / classroom interactive whiteboard
      this.baseCamPos.set(0, 10.6, 8.6);
      this.camera.position.copy(this.baseCamPos);
      this.camera.lookAt(0, 0, 0.25);
    }
  }

  private buildEnvironment(): void {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    // Festive night market lighting
    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x0c4a6e, 1.05);
    this.scene.add(hemi);

    const warmSpot = new THREE.DirectionalLight(0xffedd5, 1.45);
    warmSpot.position.set(3, 12, 5);
    this.scene.add(warmSpot);

    const lanternGlowL = new THREE.PointLight(0xf97316, 18, 18);
    lanternGlowL.position.set(-4.6, 3.6, -3.9);
    this.scene.add(lanternGlowL);

    const lanternGlowR = new THREE.PointLight(0xef4444, 18, 18);
    lanternGlowR.position.set(4.6, 3.6, -3.9);
    this.scene.add(lanternGlowR);

    // Night market ground apron
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 30),
      new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.92 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.78;
    this.scene.add(ground);

    // Pond pool floor (tiled cyan-blue Shimen pond bed)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fctx = floorCanvas.getContext('2d');
    if (fctx) {
      const grad = fctx.createRadialGradient(256, 256, 30, 256, 256, 300);
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.55, '#0369a1');
      grad.addColorStop(1, '#0c4a6e');
      fctx.fillStyle = grad;
      fctx.fillRect(0, 0, 512, 512);
      fctx.strokeStyle = 'rgba(255,255,255,0.14)';
      fctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        fctx.beginPath();
        fctx.moveTo(i, 0);
        fctx.lineTo(i, 512);
        fctx.stroke();
        fctx.beginPath();
        fctx.moveTo(0, i);
        fctx.lineTo(512, i);
        fctx.stroke();
      }
    }
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const pondFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(POND_HALF_W * 2 + 0.6, POND_HALF_D * 2 + 0.6),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }),
    );
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.y = -0.62;
    this.scene.add(pondFloor);

    // Shimmering semi-transparent water surface
    const waterGeo = new THREE.PlaneGeometry(POND_HALF_W * 2 + 0.4, POND_HALF_D * 2 + 0.4, 24, 16);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.8,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = 0.02;
    this.scene.add(this.waterMesh);

    // Classic wooden pond frame (4 beams)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
    const wallH = 0.85;
    const wallT = 0.46;
    const bw = POND_HALF_W * 2 + wallT * 2 + 0.2;
    const bd = POND_HALF_D * 2 + wallT * 2 + 0.2;

    const borders: Array<[number, number, number, number]> = [
      [0, -(POND_HALF_D + wallT * 0.5 + 0.1), bw, wallT],
      [0, POND_HALF_D + wallT * 0.5 + 0.1, bw, wallT],
      [-(POND_HALF_W + wallT * 0.5 + 0.1), 0, wallT, bd - wallT * 2],
      [POND_HALF_W + wallT * 0.5 + 0.1, 0, wallT, bd - wallT * 2],
    ];
    borders.forEach(([x, z, sx, sz]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, wallH, sz), woodMat);
      wall.position.set(x, -0.22, z);
      this.scene.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.12, sz + 0.08), trimMat);
      cap.position.set(x, 0.24, z);
      this.scene.add(cap);
    });

    // Night-market marquee bulbs around pond rim (light up on 5+ combo!)
    this.marqueeBulbs = buildMarqueeBulbs(this.scene, POND_HALF_W, POND_HALF_D, 0.34);

    // Cute P1 & P2 ceramic fish bowls right in front of the pond (always visible on desktop & mobile)
    this.scene.add(buildFishBowl(-this.layout.bowlX, POND_HALF_D + 0.82, 0x38bdf8));
    this.scene.add(buildFishBowl(this.layout.bowlX, POND_HALF_D + 0.82, 0xf97316));
  }

  private createNetController(player: 1 | 2, charId: CharacterId, startPos: THREE.Vector3): NetController {
    const charDef = getCharacterById(charId);
    const group = new THREE.Group();
    group.position.copy(startPos);

    // Glowing indicator ring under the net so P1 and P2 are unmistakably clear
    const ringColor = player === 1 ? 0x38bdf8 : 0xf97316;
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.05;
    group.add(ringMesh);

    // Temporary procedural net (upgraded with Blender poi_net.glb once loaded)
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.06, 12, 32),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(charDef.themeColor), roughness: 0.3 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    group.add(rim);

    const paperMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.64, 28),
      new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        roughness: 0.8,
      }),
    );
    paperMesh.rotation.x = -Math.PI / 2;
    paperMesh.position.y = 0.11;
    group.add(paperMesh);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 1.15, 12),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 }),
    );
    handle.rotation.x = Math.PI / 2 - 0.15;
    handle.position.set(0, 0.2, 1.18);
    group.add(handle);

    // Player badge sprite (P1 / P2 or AI)
    const badge = this.makeBadgeSprite(
      player === 1 ? 'P1' : this.opts.mode === 'ai' ? 'AI' : 'P2',
      player === 1 ? '#0284c7' : '#ea580c',
    );
    badge.position.set(0, 0.88, 0.72);
    group.add(badge);

    this.scene.add(group);

    return {
      player,
      characterId: charId,
      group,
      paperMesh,
      ringMesh,
      pos: startPos.clone(),
      dipTimer: 0,
      cooldownSec: 0,
      invincibleSec: 0.8,
      scoopRadius: 1.02 * charDef.scoopRadiusMultiplier,
    };
  }

  /** 兩位角色的加油位置：橫式在魚池左右，直式移到池後方的左右角 */
  private cheerSpot(side: -1 | 1): [number, number, number] {
    const { tall, halfW, halfD } = this.layout;
    return tall ? [side * (halfW - 0.5), -0.1, -(halfD + 1.1)] : [side * (halfW + 1.05), -0.6, -1.6];
  }

  /** 直式畫面上方被 HUD 蓋住，對話框改放到魚池上角、縮小一點 */
  private bubbleLayout(side: -1 | 1): { bubbleWidth: number; bubbleOffset?: [number, number, number] } {
    return this.layout.tall
      ? { bubbleWidth: 3.3, bubbleOffset: [-side * 0.9, -2.1, 2.2] }
      : { bubbleWidth: 2.7 };
  }

  private async loadGlbSafe(url: string): Promise<THREE.Group | null> {
    try {
      const gltf = await this.loader.loadAsync(url);
      return gltf.scene;
    } catch {
      return null;
    }
  }

  private async loadAssetsAndSpawn(): Promise<void> {
    const p1Def = getCharacterById(this.opts.p1CharId);
    const p2Def = getCharacterById(this.opts.p2CharId);

    const entries: Array<[string, string]> = [
      ['ryukin', './models/fish_ryukin.glb'],
      ['ranchu', './models/fish_ranchu.glb'],
      ['golden', './models/fish_golden_shimen.glb'],
      ['item', './models/fish_item.glb'],
      ['stall', './models/lantern_stall.glb'],
      ['poi', './models/poi_net.glb'],
      ['char1', p1Def.glbPath],
      ['char2', p2Def.glbPath],
    ];

    const loaded = await Promise.all(entries.map(async ([k, u]) => [k, await this.loadGlbSafe(u)] as const));
    if (this.disposed) return;

    for (const [k, scene] of loaded) {
      if (scene) this.templates[k] = scene;
    }

    // Place Shimen night market lantern stall behind the pond
    if (this.templates.stall) {
      const stall = this.templates.stall.clone(true);
      stall.scale.setScalar(1.38);
      stall.position.set(0, -0.5, -(this.layout.halfD + 1.4));
      this.scene.add(stall);
    }

    // Place P1 & P2 3D Blender characters cheering on left & right of the pond!
    if (this.templates.char1) {
      this.actor1 = new CharacterActor({
        scene: this.scene,
        model: this.templates.char1.clone(true),
        scale: 1.25,
        position: this.cheerSpot(-1),
        rotY: Math.PI * 0.25,
        accentColor: p1Def.themeColor,
        ...this.bubbleLayout(-1),
      });
    }
    if (this.templates.char2) {
      this.actor2 = new CharacterActor({
        scene: this.scene,
        model: this.templates.char2.clone(true),
        scale: 1.25,
        position: this.cheerSpot(1),
        rotY: -Math.PI * 0.25,
        accentColor: p2Def.themeColor,
        ...this.bubbleLayout(1),
      });
    }

    // Spawn initial 7 fish wave matching currentQuestion
    this.respawnAnswerWave();
    this.assetsReady = true;
    this.emitSnapshot(true);
  }

  private makeNumberSprite(text: string, isGolden: boolean, isItem = false): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 144);
      // Pill background
      const r = 34;
      ctx.beginPath();
      ctx.roundRect(18, 22, 220, 100, r);
      if (isItem) {
        ctx.fillStyle = '#06b6d4';
      } else if (isGolden) {
        ctx.fillStyle = '#fef08a';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      }
      ctx.fill();
      ctx.lineWidth = isGolden || isItem ? 8 : 6;
      ctx.strokeStyle = isItem ? '#ecfeff' : isGolden ? '#d97706' : '#0f172a';
      ctx.stroke();

      ctx.fillStyle = isItem ? '#ffffff' : isGolden ? '#9a3412' : '#0f172a';
      ctx.font = isItem ? 'bold 46px system-ui, sans-serif' : '900 62px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 74);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false });
    const sprite = new THREE.Sprite(mat);
    const portrait = this.isPortraitViewport();
    sprite.scale.set(portrait ? 1.5 : 1.55, portrait ? 0.85 : 0.88, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  private makeBadgeSprite(label: string, bg: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.roundRect(10, 10, 108, 52, 22);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 64, 37);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(0.85, 0.48, 1);
    sprite.renderOrder = 25;
    return sprite;
  }

  private createFishMesh(kind: PondFish['kind']): THREE.Group {
    const template = this.templates[kind];
    if (template) {
      const clone = template.clone(true);
      clone.scale.setScalar(kind === 'golden' ? 0.92 : kind === 'item' ? 0.88 : 0.82);
      return clone;
    }
    // Lightweight fallback if GLB still loading
    const g = new THREE.Group();
    const color = kind === 'golden' ? 0xfacc15 : kind === 'item' ? 0x22d3ee : kind === 'ranchu' ? 0xf97316 : 0xef4444;
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.3 }),
    );
    body.scale.set(1.3, 0.75, 0.65);
    g.add(body);
    return g;
  }

  private clearAnswerFish(): void {
    const kept: PondFish[] = [];
    for (const f of this.fishes) {
      if (f.kind === 'item' && f.alive) {
        kept.push(f);
      } else {
        this.scene.remove(f.mesh);
      }
    }
    this.fishes = kept;
  }

  private respawnAnswerWave(): void {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    this.clearAnswerFish();
    const q = this.currentQuestion;
    this.questionSpawnTime = performance.now();

    // 7 條答案魚，組成方式不透露答案（見 engine/fishWave.ts）
    const slots = buildFishWave(q.answer, q.distractors, 7);

    // Spread spawn positions evenly around pond
    slots.forEach((slot, idx) => {
      const angle = (idx / slots.length) * Math.PI * 2 + Math.random() * 0.4;
      const rx = 1.6 + Math.random() * (POND_HALF_W - 2.3);
      const rz = 0.8 + Math.random() * (POND_HALF_D - 1.5);
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;

      const fishId = this.fishSeq++;
      const root = new THREE.Group();
      root.userData.fishId = fishId;
      const body = this.createFishMesh(slot.kind);
      body.userData.fishId = fishId;
      root.add(body);

      const labelHeights = [0.84, 1.04, 1.20];
      const labelSprite = this.makeNumberSprite(String(slot.value), slot.kind === 'golden', false);
      labelSprite.userData.fishId = fishId;
      labelSprite.position.set(0, labelHeights[idx % labelHeights.length], 0);
      root.add(labelSprite);

      root.position.set(x, -0.22, z);
      this.scene.add(root);

      const dir = Math.random() * Math.PI * 2;
      const speed = slot.kind === 'golden' ? 2.15 : 1.45 + Math.random() * 0.7;
      this.fishes.push({
        id: fishId,
        mesh: root,
        labelSprite,
        kind: slot.kind,
        value: slot.value,
        isCorrect: slot.isCorrect,
        pos: new THREE.Vector3(x, -0.22, z),
        vel: new THREE.Vector3(Math.cos(dir) * speed, 0, Math.sin(dir) * speed),
        baseSpeed: speed,
        wobblePhase: Math.random() * Math.PI * 2,
        alive: true,
        itemAge: 0,
        itemPhase: 0,
        itemLife: 0,
      });
    });

    this.planNextAiMove();
  }

  private spawnItemFish(): void {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    const progress = 1 - this.timeLeftSec / this.totalSec;
    const onPond = this.fishes.filter((f) => f.kind === 'item' && f.alive).length;
    if (onPond >= maxConcurrentItems(progress)) return;

    const netsFull =
      this.p1Stats.netHp >= this.p1Stats.maxNetHp &&
      (this.opts.mode === 'ai' || this.p2Stats.netHp >= this.p2Stats.maxNetHp);
    const powerUp = pickPowerUp({ allNetsFull: netsFull, recent: this.recentItems });
    this.recentItems = [...this.recentItems.slice(-1), powerUp];
    const def = POWER_UP_DEFS[powerUp];
    const motion = pickItemMotion();

    const fishId = this.fishSeq++;
    const root = new THREE.Group();
    root.userData.fishId = fishId;
    const body = this.createFishMesh('item');
    body.userData.fishId = fishId;
    root.add(body);

    const sprite = makePowerUpSprite(def, this.isPortraitViewport());
    sprite.userData.fishId = fishId;
    sprite.position.set(0, 0.98, 0);
    root.add(sprite);

    // 出場位置也隨機：左右兩側，或從池中隨機一點冒出來
    const fromSide = motion !== 'orbit' && Math.random() < 0.75;
    const startLeft = Math.random() < 0.5;
    const x = fromSide ? (startLeft ? -POND_HALF_W + 0.6 : POND_HALF_W - 0.6) : (Math.random() - 0.5) * POND_HALF_W * 1.2;
    const z = (Math.random() - 0.5) * (POND_HALF_D * 1.4);
    root.position.set(x, -0.18, z);
    this.scene.add(root);

    const speed = motion === 'dash' ? 1.5 : 1.85;
    const dir = fromSide ? (startLeft ? 0 : Math.PI) + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2;
    this.fishes.push({
      id: fishId,
      mesh: root,
      labelSprite: sprite,
      kind: 'item',
      value: -1,
      isCorrect: false,
      powerUp,
      pos: new THREE.Vector3(x, -0.18, z),
      vel: new THREE.Vector3(Math.cos(dir) * speed, 0, Math.sin(dir) * speed),
      baseSpeed: speed,
      wobblePhase: 0,
      alive: true,
      itemMotion: motion,
      itemAge: 0,
      itemPhase: Math.random() * Math.PI * 2,
      itemLife: itemLifetimeSec(),
    });
  }

  /** 撈起道具魚：依種類生效，並讓角色開心地說一句話 */
  private collectPowerUp(player: 1 | 2, declared: PowerUpType, at: THREE.Vector3): void {
    let type: Exclude<PowerUpType, 'lucky'>;
    let fromLucky = false;
    if (declared === 'lucky') {
      const netsFull =
        this.p1Stats.netHp >= this.p1Stats.maxNetHp &&
        (this.opts.mode === 'ai' || this.p2Stats.netHp >= this.p2Stats.maxNetHp);
      type = resolveLucky({ allNetsFull: netsFull });
      fromLucky = true;
    } else {
      type = declared;
    }
    const def = POWER_UP_DEFS[type];
    const colorHex = parseInt(def.color.slice(1), 16);

    soundEngine.playPowerUp();
    this.spawnSplash(at, colorHex, 22);

    const bump = (stats: PlayerBattleStats): PlayerBattleStats => ({ ...stats, itemsCaught: stats.itemsCaught + 1 });
    if (player === 1) this.p1Stats = bump(this.p1Stats);
    else this.p2Stats = bump(this.p2Stats);

    const addScore = (bonus: number) => {
      if (player === 1) this.p1Stats = addBonusScore(this.p1Stats, bonus);
      else this.p2Stats = addBonusScore(this.p2Stats, bonus);
    };

    let message = `${def.emoji} ${def.name}！`;
    switch (type) {
      case 'repair':
        if (player === 1) this.p1Stats = { ...this.p1Stats, netHp: this.p1Stats.maxNetHp };
        else this.p2Stats = { ...this.p2Stats, netHp: this.p2Stats.maxNetHp };
        message = '🩹 紙網全修復！';
        break;
      case 'freeze':
        this.freezeRemainingSec = POWER_UP_RULES.freezeSec;
        message = `❄️ 全池冰凍減速 ${POWER_UP_RULES.freezeSec} 秒！`;
        break;
      case 'time':
        this.timeLeftSec += POWER_UP_RULES.timeBonusSec;
        this.lastWholeSecond = Math.ceil(this.timeLeftSec);
        message = `⏰ 時間 +${POWER_UP_RULES.timeBonusSec} 秒！`;
        break;
      case 'double':
        this.doubleSec[player] = POWER_UP_RULES.doubleSec;
        message = `✨ ${POWER_UP_RULES.doubleSec} 秒內得分 ×2！`;
        break;
      case 'shield':
        this.shield[player] = true;
        message = '🛡️ 護盾上身，撈錯一次不扣分！';
        break;
      case 'sweep': {
        const wrongFish = this.fishes.filter((f) => f.alive && f.kind !== 'item' && !f.isCorrect);
        const swept = pickSweepTargets(wrongFish, POWER_UP_RULES.sweepCount);
        for (const f of swept) {
          f.alive = false;
          this.scene.remove(f.mesh);
          this.spawnSplash(f.pos, 0xc4b5fd, 10);
          spawnFloatingText3D(this.scene, this.floatingTexts, f.pos, '💨', '#ddd6fe');
        }
        message = `🧹 掃走 ${swept.length} 條錯誤答案魚！`;
        break;
      }
      case 'rush':
        this.rushRemainingSec = POWER_UP_RULES.rushSec;
        addScore(POWER_UP_RULES.rushBonus);
        message = `🌊 魚群暴衝！+${POWER_UP_RULES.rushBonus} 分`;
        break;
      case 'coin':
        addScore(POWER_UP_RULES.coinBonus);
        message = `💰 招財紅包 +${POWER_UP_RULES.coinBonus} 分！`;
        break;
    }

    spawnFloatingText3D(this.scene, this.floatingTexts, at, `${def.emoji}${def.label}`, def.color);
    this.pushFeedback(player, fromLucky ? `🎁 福袋開出 ${message}` : message, def.color);
    this.react(player, 'powerup', { line: fromLucky ? `福袋開出${def.name}！` : def.catchLine, emoji: def.emoji });
    this.emitSnapshot(true);
  }

  /** 讓角色做出反應：3D 角色動作＋對話框，同時通知畫面上的頭像換表情 */
  private react(
    player: 1 | 2,
    kind: ReactionKind,
    options: { comboCount?: number; line?: string; emoji?: string } = {},
  ): void {
    const charId = player === 1 ? this.opts.p1CharId : this.opts.p2CharId;
    const actor = player === 1 ? this.actor1 : this.actor2;
    const mood = pickReaction(charId, kind, options);
    if (actor && !actor.react(mood)) return;
    if (player === 1) this.mood1 = mood;
    else this.mood2 = mood;
    this.emitSnapshot(true);
    window.setTimeout(() => {
      if (this.disposed) return;
      const cur = player === 1 ? this.mood1 : this.mood2;
      if (cur?.id !== mood.id) return;
      if (player === 1) this.mood1 = null;
      else this.mood2 = null;
      this.emitSnapshot(true);
    }, reactionHoldSec(kind) * 1000);
  }

  private reactBoth(kind: ReactionKind): void {
    this.react(1, kind);
    this.react(2, kind);
  }

  private spawnSplash(pos: THREE.Vector3, colorHex: number, count = 14): void {
    const geo = new THREE.SphereGeometry(0.08, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, 0.12, pos.z);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.5 + Math.random() * 2.5, Math.sin(a) * spd),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private pushFeedback(player: 1 | 2, text: string, color: string): void {
    const item: FloatingFeedback = { id: this.feedbackSeq++, player, text, color };
    this.feedbacks = [...this.feedbacks.slice(-4), item];
    setTimeout(() => {
      if (this.disposed) return;
      this.feedbacks = this.feedbacks.filter((f) => f.id !== item.id);
      this.emitSnapshot(true);
    }, 1150);
  }

  private planNextAiMove(): void {
    if (this.opts.mode !== 'ai') return;
    const cfg =
      this.opts.aiDifficulty === 'easy'
        ? { minThink: 2.8, maxThink: 4.3, acc: 0.68 }
        : this.opts.aiDifficulty === 'hard'
          ? { minThink: 1.2, maxThink: 2.1, acc: 0.90 }
          : { minThink: 2.0, maxThink: 3.3, acc: 0.80 };

    this.aiThinkTimer = cfg.minThink + Math.random() * (cfg.maxThink - cfg.minThink);
    this.aiWantsCorrect = Math.random() < cfg.acc;
  }

  private updateAi(dt: number): void {
    if (this.opts.mode !== 'ai') return;

    // 出手後在原地停一下，再沿固定路線回到角落
    if (this.aiHoldSec > 0) {
      this.aiHoldSec = Math.max(0, this.aiHoldSec - dt);
    } else {
      const back = new THREE.Vector3().subVectors(this.aiHome, this.net2.pos);
      const step = 7.5 * dt;
      if (back.length() <= step) this.net2.pos.copy(this.aiHome);
      else this.net2.pos.addScaledVector(back.normalize(), step);
    }

    const resting = this.net2.cooldownSec <= 0 && this.aiHoldSec <= 0;
    if (this.aiThinkSprite) this.aiThinkSprite.visible = resting;
    if (this.net2.cooldownSec > 0) return;

    this.aiThinkTimer -= dt;
    if (this.aiThinkTimer > 0) return;

    // 想好了才挑魚，同一瞬間完成撈取，學生沒有時間照抄
    const candidates = this.fishes.filter(
      (f) => f.alive && f.kind !== 'item' && f.isCorrect === this.aiWantsCorrect,
    );
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    if (target) {
      this.net2.pos.set(target.pos.x, 0.16, target.pos.z);
      this.aiHoldSec = AI_STRIKE_HOLD_SEC;
      if (this.aiThinkSprite) this.aiThinkSprite.visible = false;
      this.triggerScoop(2, target.id);
    }
    this.planNextAiMove();
  }

  public setVirtualInput(player: 1 | 2, dx: number, dy: number): void {
    this.virtualInput[player] = { dx, dy };
  }

  public triggerScoop(player: 1 | 2, forcedFishId?: number | null): void {
    const POND_HALF_D = this.layout.halfD;
    if (this.countdownActive || this.paused || this.finished) return;
    const net = player === 1 ? this.net1 : this.net2;
    if (net.cooldownSec > 0 || net.dipTimer > 0.08) return;

    net.dipTimer = 0.28;
    soundEngine.playSplash();
    this.spawnSplash(net.pos, 0xbae6fd, 8);

    // Prioritize direct 3D mesh/sprite raycast hit ("指哪撈哪"), then fall back to nearest fish in net radius
    let nearest: PondFish | null = null;
    if (typeof forcedFishId === 'number') {
      nearest = this.fishes.find((f) => f.alive && f.id === forcedFishId) ?? null;
    }
    if (!nearest) {
      let bestDist = net.scoopRadius;
      for (const f of this.fishes) {
        if (!f.alive) continue;
        const d = Math.hypot(f.pos.x - net.pos.x, f.pos.z - net.pos.z);
        if (d <= bestDist) {
          bestDist = d;
          nearest = f;
        }
      }
    }

    if (!nearest) return;

    // 道具魚：撈起立刻生效（種類見 engine/powerUps.ts）
    if (nearest.kind === 'item') {
      nearest.alive = false;
      this.scene.remove(nearest.mesh);
      this.collectPowerUp(player, nearest.powerUp ?? 'coin', nearest.pos);
      return;
    }

    const reactionMs = Math.max(300, performance.now() - this.questionSpawnTime);
    const isGolden = nearest.kind === 'golden';

    if (nearest.isCorrect) {
      nearest.alive = false;
      this.scene.remove(nearest.mesh);
      // Spawn joyful fish-into-bowl jump animation
      const jumpBody = this.createFishMesh(nearest.kind);
      jumpBody.position.copy(nearest.pos);
      this.scene.add(jumpBody);
      const bowlTarget = new THREE.Vector3(
        player === 1 ? -this.layout.bowlX : this.layout.bowlX,
        0.18,
        POND_HALF_D + 0.82,
      );
      this.jumpingFishes.push({
        mesh: jumpBody,
        start: nearest.pos.clone(),
        target: bowlTarget,
        elapsed: 0,
        duration: 0.55,
        startScale: nearest.kind === 'golden' ? 0.92 : 0.84,
      });

      const prevScore = player === 1 ? this.p1Stats.score : this.p2Stats.score;
      const isFever = this.timeLeftSec <= 10;
      let updated = recordAttempt(player === 1 ? this.p1Stats : this.p2Stats, {
        category: this.currentQuestion.category,
        correct: true,
        reactionMs,
        isGolden,
        isFever,
      });
      let gained = updated.score - prevScore;
      const doubled = this.doubleSec[player] > 0;
      if (doubled) {
        updated = addBonusScore(updated, gained);
        gained *= 2;
      }
      if (player === 1) this.p1Stats = updated;
      else this.p2Stats = updated;

      soundEngine.playCorrect(updated.combo, isGolden);
      this.spawnSplash(nearest.pos, isGolden ? 0xfacc15 : 0x34d399, isGolden ? 26 : 16);
      spawnFloatingText3D(
        this.scene,
        this.floatingTexts,
        nearest.pos,
        isGolden ? `✨+${gained}` : doubled ? `×2 +${gained}` : isFever ? `🔥+${gained}` : `+${gained}`,
        isGolden ? '#fde047' : isFever ? '#fdba74' : '#4ade80',
      );
      this.pushFeedback(
        player,
        isGolden
          ? `✨石門黃金活魚 +${gained}${doubled ? '（雙倍）' : ''}`
          : `🎯 +${gained}${doubled ? '（雙倍）' : ''}${updated.combo >= 3 ? ` (${updated.combo}連擊!)` : ''}`,
        isGolden ? '#facc15' : '#4ade80',
      );
      this.react(player, chooseCorrectKind({ isGolden, combo: updated.combo, reactionMs }), {
        comboCount: updated.combo,
      });
      if (Math.random() < 0.45) this.react(player === 1 ? 2 : 1, 'rival');

      // Next question immediately!
      this.currentQuestion = generateMathQuestion(this.opts.mathConfig);
      this.respawnAnswerWave();
      this.emitSnapshot(true);
    } else {
      if (net.invincibleSec > 0) return;
      const before = player === 1 ? this.p1Stats : this.p2Stats;
      let updated = recordAttempt(before, {
        category: this.currentQuestion.category,
        correct: false,
        reactionMs,
        isGolden: false,
        prompt: this.currentQuestion.prompt,
        pickedValue: nearest.value,
        correctAnswer: this.currentQuestion.answer,
      });
      const shielded = this.shield[player];
      if (shielded) {
        updated = absorbWrongWithShield(before, updated);
        this.shield[player] = false;
      }
      if (player === 1) this.p1Stats = updated;
      else this.p2Stats = updated;

      if (shielded) {
        soundEngine.playPowerUp();
        net.invincibleSec = 0.65;
        this.spawnSplash(nearest.pos, 0x60a5fa, 14);
        spawnFloatingText3D(this.scene, this.floatingTexts, nearest.pos, '🛡️ 擋下', '#93c5fd');
        this.pushFeedback(player, `🛡️ 護盾擋下！答案不是 ${nearest.value}`, '#60a5fa');
        this.react(player, 'shield');
        this.emitSnapshot(true);
        return;
      }

      this.shakeTimer = 0.22;
      this.spawnSplash(nearest.pos, 0xf87171, 14);
      spawnFloatingText3D(this.scene, this.floatingTexts, nearest.pos, '❌ -20', '#fb7185');
      if (Math.random() < 0.4) this.react(player === 1 ? 2 : 1, 'taunt');
      if (updated.netHp <= 0) {
        soundEngine.playNetBreak();
        net.cooldownSec = 1.5;
        net.invincibleSec = 2.4;
        this.react(player, 'netbreak');
        this.pushFeedback(player, '💥 紙網破了！老闆換新網...', '#f87171');
      } else {
        this.react(player, 'wrong');
        soundEngine.playWrong();
        net.invincibleSec = 0.65;
        this.pushFeedback(player, `❌ 答案不是 ${nearest.value}（-20）`, '#fb7185');
      }
      this.emitSnapshot(true);
    }
  }

  public setPaused(val: boolean): void {
    this.paused = val;
    if (!val) {
      this.lastFrameTime = performance.now();
      this.net1.invincibleSec = Math.max(this.net1.invincibleSec, 1.0);
      this.net2.invincibleSec = Math.max(this.net2.invincibleSec, 1.0);
    }
    this.emitSnapshot(true);
  }

  private computeCountdownText(): string | null {
    if (!this.countdownActive) return null;
    if (!this.assetsReady) return '準備魚池中...';
    if (this.countdownTimer < 0.7) return '3';
    if (this.countdownTimer < 1.4) return '2';
    if (this.countdownTimer < 2.1) return '1';
    return '開撈！';
  }

  private getSnapshot(): BattleSnapshot {
    return {
      timeLeftSec: Math.max(0, this.timeLeftSec),
      question: this.currentQuestion,
      p1: this.p1Stats,
      p2: this.p2Stats,
      p1CooldownSec: Math.max(0, this.net1.cooldownSec),
      p2CooldownSec: Math.max(0, this.net2.cooldownSec),
      freezeRemainingSec: Math.max(0, this.freezeRemainingSec),
      feedbacks: this.feedbacks,
      paused: this.paused,
      finished: this.finished,
      countdownText: this.computeCountdownText(),
      isFever: !this.countdownActive && this.timeLeftSec <= 10 && this.timeLeftSec > 0,
      rushRemainingSec: Math.max(0, this.rushRemainingSec),
      p1Mood: this.mood1,
      p2Mood: this.mood2,
      p1Buffs: this.buffsOf(1),
      p2Buffs: this.buffsOf(2),
    };
  }

  private buffsOf(player: 1 | 2): PlayerBuffs {
    const doubleSec = Math.max(0, this.doubleSec[player]);
    const shield = this.shield[player];
    return doubleSec > 0 || shield ? { doubleSec, shield } : NO_BUFFS;
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotEmit < 100) return;
    this.lastSnapshotEmit = now;
    this.opts.onSnapshot(this.getSnapshot());
  }

  private projectPointerToPond(clientX: number, clientY: number): THREE.Vector3 | null {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.waterPlane, hit)) return null;
    hit.x = THREE.MathUtils.clamp(hit.x, -POND_HALF_W + 0.45, POND_HALF_W - 0.45);
    hit.z = THREE.MathUtils.clamp(hit.z, -POND_HALF_D + 0.35, POND_HALF_D - 0.35);
    hit.y = 0.16;
    return hit;
  }

  private findTappedFish(clientX: number, clientY: number): PondFish | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = this.fishes.filter((f) => f.alive).map((f) => f.mesh);
    const hitId = findHitFishId(this.raycaster, targets);
    if (hitId === null) return null;
    return this.fishes.find((f) => f.alive && f.id === hitId) ?? null;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.countdownActive || this.paused || this.finished) return;
    if (this.opts.mode !== 'ai') return; // Duel uses keyboard or virtual joysticks / tap-side
    const hit = this.projectPointerToPond(e.clientX, e.clientY);
    if (hit) {
      this.net1.pos.copy(hit);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    if (this.countdownActive || this.paused || this.finished) return;
    const tappedFish = this.findTappedFish(e.clientX, e.clientY);
    const hit = tappedFish
      ? new THREE.Vector3(
          THREE.MathUtils.clamp(tappedFish.pos.x, -POND_HALF_W + 0.45, POND_HALF_W - 0.45),
          0.16,
          THREE.MathUtils.clamp(tappedFish.pos.z, -POND_HALF_D + 0.35, POND_HALF_D - 0.35),
        )
      : this.projectPointerToPond(e.clientX, e.clientY);
    if (!hit) return;

    if (this.opts.mode === 'ai') {
      this.net1.pos.copy(hit);
      this.triggerScoop(1, tappedFish?.id ?? null);
    } else {
      // In duel touch mode: tapping left half moves & scoops P1, tapping right half moves & scoops P2!
      const player: 1 | 2 = hit.x < 0 ? 1 : 2;
      const net = player === 1 ? this.net1 : this.net2;
      net.pos.copy(hit);
      this.triggerScoop(player, tappedFish?.id ?? null);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (this.paused || this.finished) return;

    if (code === 'Space') {
      this.triggerScoop(1);
    } else if (code === 'Enter') {
      if (this.opts.mode === 'duel') this.triggerScoop(2);
      else this.triggerScoop(1);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(320, this.opts.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.opts.container.clientHeight || window.innerHeight);
    this.updateCameraForViewport(w, h);
    this.renderer.setSize(w, h);

    // Keep fish number sprites neatly scaled after orientation change
    const portrait = this.isPortraitViewport();
    for (const f of this.fishes) {
      f.labelSprite.scale.set(portrait ? 1.5 : 1.55, portrait ? 0.85 : 0.88, 1);
    }
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  private updateNetMovement(dt: number): void {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    const speed = 6.8;

    // P1 keyboard (WASD + also arrows in single-player AI mode)
    let p1x = this.virtualInput[1].dx;
    let p1y = this.virtualInput[1].dy;
    if (this.keys.has('KeyA') || (this.opts.mode === 'ai' && this.keys.has('ArrowLeft'))) p1x -= 1;
    if (this.keys.has('KeyD') || (this.opts.mode === 'ai' && this.keys.has('ArrowRight'))) p1x += 1;
    if (this.keys.has('KeyW') || (this.opts.mode === 'ai' && this.keys.has('ArrowUp'))) p1y -= 1;
    if (this.keys.has('KeyS') || (this.opts.mode === 'ai' && this.keys.has('ArrowDown'))) p1y += 1;

    if (p1x !== 0 || p1y !== 0) {
      const len = Math.hypot(p1x, p1y);
      this.net1.pos.x = THREE.MathUtils.clamp(this.net1.pos.x + (p1x / len) * speed * dt, -POND_HALF_W + 0.45, POND_HALF_W - 0.45);
      this.net1.pos.z = THREE.MathUtils.clamp(this.net1.pos.z + (p1y / len) * speed * dt, -POND_HALF_D + 0.35, POND_HALF_D - 0.35);
    }

    // P2 keyboard (Arrows in duel mode)
    if (this.opts.mode === 'duel') {
      let p2x = this.virtualInput[2].dx;
      let p2y = this.virtualInput[2].dy;
      if (this.keys.has('ArrowLeft')) p2x -= 1;
      if (this.keys.has('ArrowRight')) p2x += 1;
      if (this.keys.has('ArrowUp')) p2y -= 1;
      if (this.keys.has('ArrowDown')) p2y += 1;

      if (p2x !== 0 || p2y !== 0) {
        const len = Math.hypot(p2x, p2y);
        this.net2.pos.x = THREE.MathUtils.clamp(this.net2.pos.x + (p2x / len) * speed * dt, -POND_HALF_W + 0.45, POND_HALF_W - 0.45);
        this.net2.pos.z = THREE.MathUtils.clamp(this.net2.pos.z + (p2y / len) * speed * dt, -POND_HALF_D + 0.35, POND_HALF_D - 0.35);
      }
    }

    // Apply visual positions, dip animation, cooldown & HP opacity
    const nets: Array<[NetController, PlayerBattleStats]> = [
      [this.net1, this.p1Stats],
      [this.net2, this.p2Stats],
    ];
    for (const [net, stats] of nets) {
      if (net.invincibleSec > 0) net.invincibleSec = Math.max(0, net.invincibleSec - dt);
      if (net.cooldownSec > 0) {
        net.cooldownSec = Math.max(0, net.cooldownSec - dt);
        if (net.cooldownSec === 0) {
          // Restored fresh poi paper!
          if (net.player === 1) this.p1Stats = { ...this.p1Stats, netHp: this.p1Stats.maxNetHp };
          else this.p2Stats = { ...this.p2Stats, netHp: this.p2Stats.maxNetHp };
        }
      }
      if (net.dipTimer > 0) {
        net.dipTimer = Math.max(0, net.dipTimer - dt);
      }
      const dipOffset = net.dipTimer > 0 ? -Math.sin((net.dipTimer / 0.28) * Math.PI) * 0.28 : 0;
      net.group.position.set(net.pos.x, 0.16 + dipOffset, net.pos.z);
      net.group.rotation.x = dipOffset * 0.6;

      // Dim paper opacity as HP drops or during cooldown
      if (net.paperMesh) {
        const mat = net.paperMesh.material as THREE.MeshStandardMaterial;
        mat.opacity = net.cooldownSec > 0 ? 0.12 : 0.35 + (stats.netHp / stats.maxNetHp) * 0.55;
      }
    }
  }

  private updateFishes(dt: number, elapsedSec: number): void {
    const POND_HALF_W = this.layout.halfW;
    const POND_HALF_D = this.layout.halfD;
    const speedFactor = this.freezeRemainingSec > 0 ? 0.32 : this.rushRemainingSec > 0 ? 1.7 : 1.0;

    for (const f of this.fishes) {
      if (!f.alive) continue;

      // 道具魚待太久就游走，快走之前會閃爍提醒
      if (f.kind === 'item') {
        if (f.itemAge > f.itemLife) {
          f.alive = false;
          this.scene.remove(f.mesh);
          this.spawnSplash(f.pos, 0x94a3b8, 8);
          continue;
        }
        f.mesh.scale.setScalar(itemExpiryPulse(f.itemAge, f.itemLife));
      }

      // Gentle magnetic attraction for item fish near player nets (arcade quiz skill SOP)
      if (f.kind === 'item') {
        const d1 = f.pos.distanceTo(this.net1.pos);
        const d2 = this.opts.mode === 'ai' ? Infinity : f.pos.distanceTo(this.net2.pos);
        const closestNet = d1 < d2 ? this.net1 : this.net2;
        if (Math.min(d1, d2) < 2.2) {
          f.pos.x = THREE.MathUtils.lerp(f.pos.x, closestNet.pos.x, 0.055);
          f.pos.z = THREE.MathUtils.lerp(f.pos.z, closestNet.pos.z, 0.055);
        }
      }

      // Organic slight steering wobble
      f.wobblePhase += dt * (f.kind === 'golden' ? 6.5 : 4.2) * speedFactor;
      const turn = Math.sin(f.wobblePhase * 0.7) * 0.45 * dt;
      const cosT = Math.cos(turn);
      const sinT = Math.sin(turn);
      const vx = f.vel.x * cosT - f.vel.z * sinT;
      const vz = f.vel.x * sinT + f.vel.z * cosT;
      f.vel.set(vx, 0, vz);
      if (f.kind === 'item') steerItemFish(f, dt);

      f.pos.x += f.vel.x * dt * speedFactor;
      f.pos.z += f.vel.z * dt * speedFactor;

      // Gentle separation force so fish number labels don't pile on top of each other on small screens
      separateFishNeighbors(f, this.fishes, dt, 1.9);

      // Soft bounce inside wooden pond borders
      const boundX = POND_HALF_W - 0.55;
      const boundZ = POND_HALF_D - 0.5;
      if (f.pos.x < -boundX) {
        f.pos.x = -boundX;
        f.vel.x = Math.abs(f.vel.x);
      } else if (f.pos.x > boundX) {
        f.pos.x = boundX;
        f.vel.x = -Math.abs(f.vel.x);
      }
      if (f.pos.z < -boundZ) {
        f.pos.z = -boundZ;
        f.vel.z = Math.abs(f.vel.z);
      } else if (f.pos.z > boundZ) {
        f.pos.z = boundZ;
        f.vel.z = -Math.abs(f.vel.z);
      }

      // Face swimming direction (+X in model space -> yaw = atan2(-vz, vx))
      const yaw = Math.atan2(-f.vel.z, f.vel.x);
      f.mesh.position.set(f.pos.x, f.pos.y + Math.sin(elapsedSec * 3.5 + f.id) * 0.035, f.pos.z);
      const fishChild = f.mesh.children[0];
      if (fishChild) {
        fishChild.rotation.y = yaw + Math.sin(f.wobblePhase * 2.4) * 0.14;
      }
    }
  }

  private updateParticles(dt: number): void {
    const alive: SplashParticle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const scale = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, scale));
      alive.push(p);
    }
    this.particles = alive;
  }

  private animateWater(elapsedSec: number): void {
    const pos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const wave = Math.sin(x * 1.4 + elapsedSec * 2.4) * 0.028 + Math.cos(y * 1.8 + elapsedSec * 1.9) * 0.022;
      pos.setZ(i, wave);
    }
    pos.needsUpdate = true;

    const mat = this.waterMesh.material as THREE.MeshPhysicalMaterial;
    mat.color.setHex(this.freezeRemainingSec > 0 ? 0x67e8f9 : this.rushRemainingSec > 0 ? 0xf9a8d4 : 0x38bdf8);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.08);
    this.lastFrameTime = now;
    const elapsedSec = now / 1000;

    // 100% hard-freeze simulation while paused or finished!
    if (!this.paused && !this.finished) {
      if (this.countdownActive) {
        if (!this.assetsReady) {
          this.loadingGuardSec += dt;
          if (this.loadingGuardSec >= 2.2) {
            if (this.fishes.length === 0) this.respawnAnswerWave();
            this.assetsReady = true;
          }
        } else {
          this.countdownTimer += dt;
          const label = this.computeCountdownText();
          if (label && label !== this.lastCountdownLabel) {
            this.lastCountdownLabel = label;
            if (label === '3' || label === '2' || label === '1') {
              soundEngine.playTick(label === '1');
            } else if (label === '開撈！') {
              soundEngine.playPowerUp();
            }
            this.emitSnapshot(true);
          }
          if (this.countdownTimer >= 2.6) {
            this.countdownActive = false;
            this.questionSpawnTime = performance.now();
            this.reactBoth('start');
            this.emitSnapshot(true);
          }
        }
        this.updateFishes(dt * 0.35, elapsedSec);
        this.actor1?.update(dt, elapsedSec);
        this.actor2?.update(dt, elapsedSec);
        this.animateWater(elapsedSec);
        updateMarqueeBulbs(this.marqueeBulbs, elapsedSec, false, false);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      this.timeLeftSec = Math.max(0, this.timeLeftSec - dt);

      const whole = Math.ceil(this.timeLeftSec);
      if (whole < this.lastWholeSecond) {
        this.lastWholeSecond = whole;
        if (whole <= 10 && whole > 0) {
          soundEngine.playTick(whole <= 5);
        }
      }

      if (this.freezeRemainingSec > 0) {
        this.freezeRemainingSec = Math.max(0, this.freezeRemainingSec - dt);
      }
      if (this.rushRemainingSec > 0) {
        this.rushRemainingSec = Math.max(0, this.rushRemainingSec - dt);
      }
      for (const p of [1, 2] as const) {
        if (this.doubleSec[p] > 0) this.doubleSec[p] = Math.max(0, this.doubleSec[p] - dt);
      }

      this.nextItemSpawnIn -= dt;
      if (this.nextItemSpawnIn <= 0) {
        this.spawnItemFish();
        this.nextItemSpawnIn = nextItemDelaySec(1 - this.timeLeftSec / this.totalSec);
      }

      // 最後 10 秒大家都緊張起來（加時道具讓時間回到 10 秒以上就可以再喊一次）
      if (this.timeLeftSec <= 10 && !this.feverAnnounced) {
        this.feverAnnounced = true;
        this.reactBoth('fever');
      } else if (this.timeLeftSec > 12) {
        this.feverAnnounced = false;
      }

      // 好一陣子沒事就閒聊一句
      if (this.actor1?.consumeIdle(dt)) this.react(1, 'idle');
      if (this.actor2?.consumeIdle(dt)) this.react(2, 'idle');

      this.updateNetMovement(dt);
      this.updateAi(dt);
      this.updateFishes(dt, elapsedSec);
      this.actor1?.update(dt, elapsedSec);
      this.actor2?.update(dt, elapsedSec);
      this.updateParticles(dt);
      this.jumpingFishes = updateJumpingFishes(this.scene, this.jumpingFishes, dt);
      this.floatingTexts = updateFloatingTexts3D(this.scene, this.floatingTexts, dt);
      this.animateWater(elapsedSec);
      updateMarqueeBulbs(
        this.marqueeBulbs,
        elapsedSec,
        this.p1Stats.combo >= 5 || this.p2Stats.combo >= 5,
        this.timeLeftSec <= 10,
      );

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        const amp = (this.shakeTimer / 0.22) * 0.14;
        this.camera.position.set(
          this.baseCamPos.x + (Math.random() - 0.5) * amp * 2,
          this.baseCamPos.y + (Math.random() - 0.5) * amp,
          this.baseCamPos.z + (Math.random() - 0.5) * amp,
        );
      } else {
        this.camera.position.copy(this.baseCamPos);
      }

      if (this.timeLeftSec <= 0) {
        this.finished = true;
        soundEngine.playVictory();
        const finalSnap = this.getSnapshot();
        this.opts.onSnapshot(finalSnap);
        this.opts.onGameOver(finalSnap);
      } else {
        this.emitSnapshot(false);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.actor1?.dispose();
    this.actor2?.dispose();
    this.renderer.dispose();
  }
}
