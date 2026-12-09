import * as THREE from 'three';
import { getCharacterById, type CharacterId } from '../data/characters';
import type { MathQuestion } from '../engine/mathGenerator';
import {
  computeFishSpeedMultiplier,
  shouldTriggerWaveRush,
  WAVE_RUSH_DURATION_SEC,
} from '../engine/dualRules';
import {
  createInitialPlayerStats,
  recordAttempt,
  type PlayerBattleStats,
} from '../engine/scoring';
import { soundEngine } from '../audio/soundEngine';
import { buildFishWave } from '../engine/fishWave';
import { loadCachedGlbClone } from './glbLoaderCache';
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

export interface PondFeedback {
  id: number;
  text: string;
  color: string;
}

export interface DualPondState {
  player: 1 | 2;
  question: MathQuestion;
  stats: PlayerBattleStats;
  cooldownSec: number;
  freezeRemainingSec: number;
  waveRushRemainingSec: number;
  feedbacks: PondFeedback[];
  mood: CharMood | null;
  buffs: PlayerBuffs;
}

interface SoloFish {
  id: number;
  mesh: THREE.Group;
  labelSprite: THREE.Sprite;
  kind: 'ryukin' | 'ranchu' | 'golden' | 'item';
  value: number;
  isCorrect: boolean;
  powerUp?: PowerUpType;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  wobblePhase: number;
  alive: boolean;
  baseSpeed: number;
  itemMotion?: ItemMotion;
  itemAge: number;
  itemPhase: number;
  itemLife: number;
}

interface SplashDrop {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface DualSinglePondOptions {
  container: HTMLElement;
  player: 1 | 2;
  characterId: CharacterId;
  initialQuestion: MathQuestion;
  onStateChange: (state: DualPondState) => void;
  onCorrectCatch: (player: 1 | 2, triggerWaveRush: boolean) => void;
  /** 撈錯時通知對手池（讓對手角色有機會嘲笑一下） */
  onWrongCatch?: (player: 1 | 2) => void;
  /** 撈到加時沙漏：全場共用的倒數時間增加幾秒 */
  onTimeBonus?: (sec: number) => void;
  /** 撈到浪花道具：讓對手的魚池魚群暴衝幾秒 */
  onRushAttack?: (player: 1 | 2, sec: number) => void;
  /** 目前雙方紙網是否都滿格（影響修網道具出現機率） */
  getRivalNetFull?: () => boolean;
}

const POND_HALF_W = 4.2;
const POND_HALF_D = 3.2;

export class DualSinglePondEngine {
  private opts: DualSinglePondOptions;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  private templates: Record<string, THREE.Group> = {};
  private fishes: SoloFish[] = [];
  private particles: SplashDrop[] = [];
  private jumpingFishes: JumpingFishEffect[] = [];
  private floatingTexts: FloatingText3D[] = [];
  private marqueeBulbs: MarqueeBulb[] = [];
  private waterMesh!: THREE.Mesh;
  private baseCamPos = new THREE.Vector3(0, 11.4, 5.2);
  private shakeTimer = 0;
  private isFever = false;
  private assetsReady = false;
  private countdownHold = true;

  private netGroup!: THREE.Group;
  private netPaperMesh: THREE.Mesh | null = null;
  private netPos = new THREE.Vector3(0, 0.16, 0.5);
  private netDipTimer = 0;
  private cooldownSec = 0;
  private invincibleSec = 0.6;
  private scoopRadius: number;

  private keys = new Set<string>();
  private virtualInput = { dx: 0, dy: 0 };
  private raycaster = new THREE.Raycaster();
  private waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private rotated180 = false;

  private stats: PlayerBattleStats;
  private currentQuestion: MathQuestion;
  private questionSpawnTime = performance.now();
  private freezeRemainingSec = 0;
  private waveRushRemainingSec = 0;
  private nextItemSpawnIn = 10;
  private elapsedPlaySec = 0;
  private recentItems: PowerUpType[] = [];
  private actor: CharacterActor | null = null;
  private mood: CharMood | null = null;
  private doubleSec = 0;
  private shield = false;
  private feverAnnouncedLocal = false;

  private feedbacks: PondFeedback[] = [];
  private feedbackSeq = 1;
  private fishSeq = 1;
  private paused = false;
  private finished = false;
  private disposed = false;
  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastEmitTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(opts: DualSinglePondOptions) {
    this.opts = opts;
    const charDef = getCharacterById(opts.characterId);
    this.stats = createInitialPlayerStats(opts.characterId);
    this.currentQuestion = opts.initialQuestion;
    this.scoopRadius = 1.06 * charDef.scoopRadiusMultiplier;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1324);

    const w = Math.max(200, opts.container.clientWidth || 400);
    const h = Math.max(200, opts.container.clientHeight || 400);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 80);
    this.updateCameraForViewport(w, h);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    opts.container.innerHTML = '';
    opts.container.appendChild(this.renderer.domElement);

    this.buildEnvironment();
    this.buildPlayerNet();
    this.bindEvents();
    void this.loadAssetsAndSpawn();
    this.emitState(true);
    this.loop(performance.now());
  }

  private updateCameraForViewport(w: number, h: number): void {
    const aspect = Math.max(0.42, w / Math.max(1, h));
    this.camera.aspect = aspect;
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();

    // Ensure full pond width AND depth stay visible regardless of split orientation
    const targetW = POND_HALF_W * 2 + 1.55;
    const targetD = POND_HALF_D * 2 + 1.6;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    const distW = targetW / (2 * Math.tan(hFov / 2));
    const distD = targetD / (2 * Math.tan(vFov / 2));
    const dist = THREE.MathUtils.clamp(Math.max(distW, distD * 0.92), 10.2, 22.0);

    this.baseCamPos.set(0, dist * 0.91, dist * 0.42);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(0, 0, 0.05);
  }

  private buildEnvironment(): void {
    const isP1 = this.opts.player === 1;
    const accentHex = isP1 ? 0x38bdf8 : 0xf97316;

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x0c4a6e, 1.1);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffedd5, 1.45);
    dir.position.set(2.5, 11, 4.5);
    this.scene.add(dir);

    const lanternLight = new THREE.PointLight(accentHex, 14, 16);
    lanternLight.position.set(0, 3.6, -3.8);
    this.scene.add(lanternLight);

    // Pond tiled floor
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fctx = floorCanvas.getContext('2d');
    if (fctx) {
      const grad = fctx.createRadialGradient(256, 256, 24, 256, 256, 300);
      grad.addColorStop(0, isP1 ? '#0ea5e9' : '#0284c7');
      grad.addColorStop(0.6, '#0369a1');
      grad.addColorStop(1, '#0c4a6e');
      fctx.fillStyle = grad;
      fctx.fillRect(0, 0, 512, 512);
      fctx.strokeStyle = 'rgba(255,255,255,0.16)';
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
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(POND_HALF_W * 2 + 0.4, POND_HALF_D * 2 + 0.4),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    this.scene.add(floor);

    // Animated semi-transparent water
    const waterGeo = new THREE.PlaneGeometry(POND_HALF_W * 2 + 0.3, POND_HALF_D * 2 + 0.3, 20, 14);
    this.waterMesh = new THREE.Mesh(
      waterGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.26,
        roughness: 0.14,
        clearcoat: 0.75,
      }),
    );
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = 0.02;
    this.scene.add(this.waterMesh);

    // Wooden pond borders with subtle P1 cyan / P2 orange festive glow trim
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.32,
      emissive: accentHex,
      emissiveIntensity: 0.24,
    });
    const wallT = 0.4;
    const bw = POND_HALF_W * 2 + wallT * 2 + 0.12;
    const bd = POND_HALF_D * 2 + wallT * 2 + 0.12;
    const borders: Array<[number, number, number, number]> = [
      [0, -(POND_HALF_D + wallT * 0.5 + 0.06), bw, wallT],
      [0, POND_HALF_D + wallT * 0.5 + 0.06, bw, wallT],
      [-(POND_HALF_W + wallT * 0.5 + 0.06), 0, wallT, bd - wallT * 2],
      [POND_HALF_W + wallT * 0.5 + 0.06, 0, wallT, bd - wallT * 2],
    ];
    borders.forEach(([x, z, sx, sz]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.8, sz), woodMat);
      wall.position.set(x, -0.22, z);
      this.scene.add(wall);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.06, 0.1, sz + 0.06), trimMat);
      trim.position.set(x, 0.22, z);
      this.scene.add(trim);
    });

    // Night-market marquee bulbs around each pond rim (light up on 5+ combo!)
    this.marqueeBulbs = buildMarqueeBulbs(this.scene, POND_HALF_W, POND_HALF_D, 0.28);

    // Player's ceramic fish bowl right in front of the pond corner (always visible!)
    const bowlX = isP1 ? -2.55 : 2.55;
    this.scene.add(buildFishBowl(bowlX, POND_HALF_D + 0.76, accentHex));
  }

  private buildPlayerNet(): void {
    const charDef = getCharacterById(this.opts.characterId);
    const isP1 = this.opts.player === 1;
    this.netGroup = new THREE.Group();
    this.netGroup.position.copy(this.netPos);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 30),
      new THREE.MeshBasicMaterial({
        color: isP1 ? 0x38bdf8 : 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.netGroup.add(ring);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.06, 12, 30),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(charDef.themeColor), roughness: 0.3 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    this.netGroup.add(rim);

    this.netPaperMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.64, 26),
      new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        roughness: 0.8,
      }),
    );
    this.netPaperMesh.rotation.x = -Math.PI / 2;
    this.netPaperMesh.position.y = 0.11;
    this.netGroup.add(this.netPaperMesh);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 1.05, 12),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 }),
    );
    handle.rotation.x = Math.PI / 2 - 0.15;
    handle.position.set(0, 0.19, 1.12);
    this.netGroup.add(handle);

    this.scene.add(this.netGroup);
  }

  private async loadAssetsAndSpawn(): Promise<void> {
    const charDef = getCharacterById(this.opts.characterId);
    const entries: Array<[string, string]> = [
      ['ryukin', './models/fish_ryukin.glb'],
      ['ranchu', './models/fish_ranchu.glb'],
      ['golden', './models/fish_golden_shimen.glb'],
      ['item', './models/fish_item.glb'],
      ['char', charDef.glbPath],
    ];
    const loaded = await Promise.all(
      entries.map(async ([k, u]) => [k, await loadCachedGlbClone(u)] as const),
    );
    if (this.disposed) return;

    for (const [k, scene] of loaded) {
      if (scene) this.templates[k] = scene;
    }

    if (this.templates.char) {
      const sideX = this.opts.player === 1 ? -POND_HALF_W + 0.45 : POND_HALF_W - 0.45;
      this.actor = new CharacterActor({
        scene: this.scene,
        model: this.templates.char.clone(true),
        scale: 1.02,
        position: [sideX, -0.35, -(POND_HALF_D + 1.05)],
        rotY: this.opts.player === 1 ? 0.25 : -0.25,
        accentColor: charDef.themeColor,
        // 吉祥物被上方題目招牌擋住，對話框移到魚池上緣
        bubbleWidth: 3.0,
        bubbleOffset: [this.opts.player === 1 ? 0.8 : -0.8, -2.0, 2.6],
      });
    }

    this.respawnAnswerWave();
    this.assetsReady = true;
  }

  private makeNumberSprite(text: string, isGolden: boolean, isItem = false): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 144);
      ctx.beginPath();
      ctx.roundRect(18, 22, 220, 100, 34);
      ctx.fillStyle = isItem ? '#06b6d4' : isGolden ? '#fef08a' : 'rgba(255,255,255,0.96)';
      ctx.fill();
      ctx.lineWidth = isGolden || isItem ? 8 : 6;
      ctx.strokeStyle = isItem ? '#ecfeff' : isGolden ? '#d97706' : '#0f172a';
      ctx.stroke();

      ctx.fillStyle = isItem ? '#ffffff' : isGolden ? '#9a3412' : '#0f172a';
      ctx.font = isItem ? 'bold 46px system-ui, sans-serif' : '900 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 74);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
    );
    sprite.scale.set(1.48, 0.84, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  private createFishMesh(kind: SoloFish['kind']): THREE.Group {
    const tpl = this.templates[kind];
    if (tpl) {
      const clone = tpl.clone(true);
      clone.scale.setScalar(kind === 'golden' ? 0.9 : kind === 'item' ? 0.86 : 0.82);
      return clone;
    }
    const g = new THREE.Group();
    const color = kind === 'golden' ? 0xfacc15 : kind === 'item' ? 0x22d3ee : kind === 'ranchu' ? 0xf97316 : 0xef4444;
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.3 }),
    );
    body.scale.set(1.3, 0.75, 0.65);
    g.add(body);
    return g;
  }

  private clearAnswerFish(): void {
    const kept: SoloFish[] = [];
    for (const f of this.fishes) {
      if (f.kind === 'item' && f.alive) kept.push(f);
      else this.scene.remove(f.mesh);
    }
    this.fishes = kept;
  }

  public setQuestion(q: MathQuestion): void {
    this.currentQuestion = q;
    this.respawnAnswerWave();
    this.emitState(true);
  }

  private respawnAnswerWave(): void {
    this.clearAnswerFish();
    this.questionSpawnTime = performance.now();
    const q = this.currentQuestion;

    // 6 條答案魚，組成方式不透露答案（見 engine/fishWave.ts）
    const slots = buildFishWave(q.answer, q.distractors, 6);

    slots.forEach((slot, idx) => {
      const angle = (idx / slots.length) * Math.PI * 2 + Math.random() * 0.4;
      const rx = 1.2 + Math.random() * (POND_HALF_W - 1.9);
      const rz = 0.7 + Math.random() * (POND_HALF_D - 1.3);
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;

      const fishId = this.fishSeq++;
      const root = new THREE.Group();
      root.userData.fishId = fishId;
      const body = this.createFishMesh(slot.kind);
      body.userData.fishId = fishId;
      root.add(body);

      const labelHeights = [0.82, 1.02, 1.18];
      const sprite = this.makeNumberSprite(String(slot.value), slot.kind === 'golden', false);
      sprite.userData.fishId = fishId;
      sprite.position.set(0, labelHeights[idx % labelHeights.length], 0);
      root.add(sprite);

      root.position.set(x, -0.22, z);
      this.scene.add(root);

      const dir = Math.random() * Math.PI * 2;
      const speed = slot.kind === 'golden' ? 2.05 : 1.38 + Math.random() * 0.65;
      this.fishes.push({
        id: fishId,
        mesh: root,
        labelSprite: sprite,
        kind: slot.kind,
        value: slot.value,
        isCorrect: slot.isCorrect,
        pos: new THREE.Vector3(x, -0.22, z),
        vel: new THREE.Vector3(Math.cos(dir) * speed, 0, Math.sin(dir) * speed),
        wobblePhase: Math.random() * Math.PI * 2,
        alive: true,
        baseSpeed: speed,
        itemAge: 0,
        itemPhase: 0,
        itemLife: 0,
      });
    });
  }

  private spawnItemFish(): void {
    if (this.fishes.some((f) => f.kind === 'item' && f.alive)) return;
    const netsFull = this.stats.netHp >= this.stats.maxNetHp && (this.opts.getRivalNetFull?.() ?? true);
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
    const sprite = makePowerUpSprite(def, false);
    sprite.scale.set(1.48, 0.84, 1);
    sprite.userData.fishId = fishId;
    sprite.position.set(0, 0.96, 0);
    root.add(sprite);

    const fromSide = motion !== 'orbit' && Math.random() < 0.75;
    const startLeft = Math.random() < 0.5;
    const x = fromSide ? (startLeft ? -POND_HALF_W + 0.5 : POND_HALF_W - 0.5) : (Math.random() - 0.5) * POND_HALF_W * 1.2;
    const z = (Math.random() - 0.5) * (POND_HALF_D * 1.3);
    root.position.set(x, -0.18, z);
    this.scene.add(root);

    const speed = motion === 'dash' ? 1.4 : 1.65;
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
      wobblePhase: 0,
      alive: true,
      baseSpeed: speed,
      itemMotion: motion,
      itemAge: 0,
      itemPhase: Math.random() * Math.PI * 2,
      itemLife: itemLifetimeSec(),
    });
  }

  /** 撈起道具魚：依種類生效，角色開心地說一句話 */
  private collectPowerUp(declared: PowerUpType, at: THREE.Vector3): void {
    let type: Exclude<PowerUpType, 'lucky'>;
    let fromLucky = false;
    if (declared === 'lucky') {
      type = resolveLucky({
        allNetsFull: this.stats.netHp >= this.stats.maxNetHp && (this.opts.getRivalNetFull?.() ?? true),
      });
      fromLucky = true;
    } else {
      type = declared;
    }
    const def = POWER_UP_DEFS[type];
    const colorHex = parseInt(def.color.slice(1), 16);

    soundEngine.playPowerUp();
    this.spawnSplash(at, colorHex, 20);
    this.stats = { ...this.stats, itemsCaught: this.stats.itemsCaught + 1 };

    let message = `${def.emoji} ${def.name}！`;
    switch (type) {
      case 'repair':
        this.stats = { ...this.stats, netHp: this.stats.maxNetHp };
        message = '🩹 紙網全修復！';
        break;
      case 'freeze':
        this.freezeRemainingSec = POWER_UP_RULES.freezeSec;
        message = `❄️ 本池冰凍減速 ${POWER_UP_RULES.freezeSec} 秒！`;
        break;
      case 'time':
        this.opts.onTimeBonus?.(POWER_UP_RULES.timeBonusSec);
        message = `⏰ 雙方時間 +${POWER_UP_RULES.timeBonusSec} 秒！`;
        break;
      case 'double':
        this.doubleSec = POWER_UP_RULES.doubleSec;
        message = `✨ ${POWER_UP_RULES.doubleSec} 秒內得分 ×2！`;
        break;
      case 'shield':
        this.shield = true;
        message = '🛡️ 護盾上身，撈錯一次不扣分！';
        break;
      case 'sweep': {
        const wrongFish = this.fishes.filter((f) => f.alive && f.kind !== 'item' && !f.isCorrect);
        const swept = pickSweepTargets(wrongFish, POWER_UP_RULES.sweepCount);
        for (const f of swept) {
          f.alive = false;
          this.scene.remove(f.mesh);
          this.spawnSplash(f.pos, 0xc4b5fd, 9);
          spawnFloatingText3D(this.scene, this.floatingTexts, f.pos, '💨', '#ddd6fe');
        }
        message = `🧹 掃走 ${swept.length} 條錯誤答案魚！`;
        break;
      }
      case 'rush':
        this.stats = addBonusScore(this.stats, POWER_UP_RULES.rushBonus);
        this.opts.onRushAttack?.(this.opts.player, POWER_UP_RULES.rushSec);
        message = `🌊 對手魚池暴衝！+${POWER_UP_RULES.rushBonus} 分`;
        break;
      case 'coin':
        this.stats = addBonusScore(this.stats, POWER_UP_RULES.coinBonus);
        message = `💰 招財紅包 +${POWER_UP_RULES.coinBonus} 分！`;
        break;
    }

    spawnFloatingText3D(this.scene, this.floatingTexts, at, `${def.emoji}${def.label}`, def.color);
    this.pushFeedback(fromLucky ? `🎁 福袋開出 ${message}` : message, def.color);
    this.reactTo('powerup', { line: fromLucky ? `福袋開出${def.name}！` : def.catchLine, emoji: def.emoji });
    this.emitState(true);
  }

  /** 讓這一池的角色做出反應（也給 DualBattleStage 讓對手池的角色呼叫） */
  public reactTo(kind: ReactionKind, options: { comboCount?: number; line?: string; emoji?: string } = {}): void {
    const mood = pickReaction(this.opts.characterId, kind, options);
    if (this.actor && !this.actor.react(mood)) return;
    this.mood = mood;
    this.emitState(true);
    window.setTimeout(() => {
      if (this.disposed || this.mood?.id !== mood.id) return;
      this.mood = null;
      this.emitState(true);
    }, reactionHoldSec(kind) * 1000);
  }

  /** 全場倒數進入最後 10 秒：由 DualBattleStage 通知 */
  public announceFever(): void {
    if (this.feverAnnouncedLocal) return;
    this.feverAnnouncedLocal = true;
    this.reactTo('fever');
  }

  public announceStart(): void {
    this.reactTo('start');
  }

  public triggerWaveRush(durationSec = WAVE_RUSH_DURATION_SEC, message?: string): void {
    if (this.finished) return;
    this.waveRushRemainingSec = Math.max(this.waveRushRemainingSec, durationSec);
    soundEngine.playPowerUp();
    this.spawnSplash(new THREE.Vector3(0, 0.1, 0), 0xfbbf24, 18);
    this.pushFeedback(message ?? `🌊 對手4連擊！魚兒加速 ${Math.round(durationSec)} 秒！`, '#fbbf24');
    this.reactTo('rival', { emoji: '🌊', line: '哇！浪花來了！' });
    this.emitState(true);
  }

  public setRotated180(val: boolean): void {
    this.rotated180 = val;
  }

  public isAssetsReady(): boolean {
    return this.assetsReady;
  }

  public setCountdownHold(hold: boolean): void {
    this.countdownHold = hold;
    if (!hold) {
      this.questionSpawnTime = performance.now();
    }
  }

  public setFever(val: boolean): void {
    this.isFever = val;
  }

  public setPaused(val: boolean): void {
    this.paused = val;
    if (!val) {
      this.lastFrameTime = performance.now();
      this.invincibleSec = Math.max(this.invincibleSec, 0.8);
    }
  }

  public setFinished(): void {
    this.finished = true;
    this.emitState(true);
  }

  public getStats(): PlayerBattleStats {
    return this.stats;
  }

  public getQuestion(): MathQuestion {
    return this.currentQuestion;
  }

  public setVirtualInput(dx: number, dy: number): void {
    this.virtualInput = { dx, dy };
  }

  private spawnSplash(pos: THREE.Vector3, colorHex: number, count = 12): void {
    const geo = new THREE.SphereGeometry(0.08, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, 0.12, pos.z);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.4;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 2.2, Math.sin(a) * spd),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.22,
      });
    }
  }

  private pushFeedback(text: string, color: string): void {
    const item: PondFeedback = { id: this.feedbackSeq++, text, color };
    this.feedbacks = [...this.feedbacks.slice(-2), item];
    setTimeout(() => {
      if (this.disposed) return;
      this.feedbacks = this.feedbacks.filter((f) => f.id !== item.id);
      this.emitState(true);
    }, 1150);
  }

  public triggerScoop(forcedFishId?: number | null): void {
    if (this.countdownHold || this.paused || this.finished || this.cooldownSec > 0 || this.netDipTimer > 0.08) return;

    this.netDipTimer = 0.26;
    soundEngine.playSplash();
    this.spawnSplash(this.netPos, 0xbae6fd, 7);

    let nearest: SoloFish | null = null;
    if (typeof forcedFishId === 'number') {
      nearest = this.fishes.find((f) => f.alive && f.id === forcedFishId) ?? null;
    }
    if (!nearest) {
      let bestDist = this.scoopRadius;
      for (const f of this.fishes) {
        if (!f.alive) continue;
        const d = Math.hypot(f.pos.x - this.netPos.x, f.pos.z - this.netPos.z);
        if (d <= bestDist) {
          bestDist = d;
          nearest = f;
        }
      }
    }
    if (!nearest) return;

    if (nearest.kind === 'item') {
      nearest.alive = false;
      this.scene.remove(nearest.mesh);
      this.collectPowerUp(nearest.powerUp ?? 'coin', nearest.pos);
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
      const bowlX = this.opts.player === 1 ? -2.55 : 2.55;
      this.jumpingFishes.push({
        mesh: jumpBody,
        start: nearest.pos.clone(),
        target: new THREE.Vector3(bowlX, 0.18, POND_HALF_D + 0.76),
        elapsed: 0,
        duration: 0.55,
        startScale: nearest.kind === 'golden' ? 0.9 : 0.82,
      });

      const prevScore = this.stats.score;
      this.stats = recordAttempt(this.stats, {
        category: this.currentQuestion.category,
        correct: true,
        reactionMs,
        isGolden,
        isFever: this.isFever,
      });
      let gained = this.stats.score - prevScore;
      const doubled = this.doubleSec > 0;
      if (doubled) {
        this.stats = addBonusScore(this.stats, gained);
        gained *= 2;
      }
      const waveAttack = shouldTriggerWaveRush(this.stats.combo);
      soundEngine.playCorrect(this.stats.combo, isGolden);
      this.spawnSplash(nearest.pos, isGolden ? 0xfacc15 : 0x34d399, isGolden ? 24 : 14);
      spawnFloatingText3D(
        this.scene,
        this.floatingTexts,
        nearest.pos,
        isGolden ? `✨+${gained}` : doubled ? `×2 +${gained}` : this.isFever ? `🔥+${gained}` : `+${gained}`,
        isGolden ? '#fde047' : this.isFever ? '#fdba74' : '#4ade80',
      );
      this.pushFeedback(
        waveAttack
          ? `🌊 ${this.stats.combo}連擊！送出浪花 +${gained}`
          : isGolden
            ? `✨黃金活魚 +${gained}`
            : `🎯 +${gained}${this.stats.combo >= 3 ? ` (${this.stats.combo}連擊)` : ''}`,
        waveAttack ? '#fbbf24' : isGolden ? '#facc15' : '#4ade80',
      );
      this.reactTo(chooseCorrectKind({ isGolden, combo: this.stats.combo, reactionMs }), {
        comboCount: this.stats.combo,
      });
      this.emitState(true);
      this.opts.onCorrectCatch(this.opts.player, waveAttack);
    } else {
      if (this.invincibleSec > 0) return;
      const before = this.stats;
      this.stats = recordAttempt(this.stats, {
        category: this.currentQuestion.category,
        correct: false,
        reactionMs,
        isGolden: false,
        prompt: this.currentQuestion.prompt,
        pickedValue: nearest.value,
        correctAnswer: this.currentQuestion.answer,
      });
      if (this.shield) {
        this.stats = absorbWrongWithShield(before, this.stats);
        this.shield = false;
        soundEngine.playPowerUp();
        this.invincibleSec = 0.6;
        this.spawnSplash(nearest.pos, 0x60a5fa, 12);
        spawnFloatingText3D(this.scene, this.floatingTexts, nearest.pos, '🛡️ 擋下', '#93c5fd');
        this.pushFeedback(`🛡️ 護盾擋下！不是 ${nearest.value}`, '#60a5fa');
        this.reactTo('shield');
        this.emitState(true);
        return;
      }
      this.opts.onWrongCatch?.(this.opts.player);
      this.shakeTimer = 0.22;
      this.spawnSplash(nearest.pos, 0xf87171, 12);
      spawnFloatingText3D(this.scene, this.floatingTexts, nearest.pos, '❌ -20', '#fb7185');
      if (this.stats.netHp <= 0) {
        soundEngine.playNetBreak();
        this.cooldownSec = 1.5;
        this.invincibleSec = 2.2;
        this.reactTo('netbreak');
        this.pushFeedback('💥 紙網破了！換新網中...', '#f87171');
      } else {
        this.reactTo('wrong');
        soundEngine.playWrong();
        this.invincibleSec = 0.6;
        this.pushFeedback(`❌ 不是 ${nearest.value}（-20）`, '#fb7185');
      }
      this.emitState(true);
    }
  }

  private projectPointerToPond(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    let nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    let ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    // Compensate for 180-degree tabletop face-to-face flip on P2 pane
    if (this.rotated180) {
      nx = -nx;
      ny = -ny;
    }
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.waterPlane, hit)) return null;
    hit.x = THREE.MathUtils.clamp(hit.x, -POND_HALF_W + 0.4, POND_HALF_W - 0.4);
    hit.z = THREE.MathUtils.clamp(hit.z, -POND_HALF_D + 0.35, POND_HALF_D - 0.35);
    hit.y = 0.16;
    return hit;
  }

  private findTappedFish(clientX: number, clientY: number): SoloFish | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    let nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    let ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    if (this.rotated180) {
      nx = -nx;
      ny = -ny;
    }
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const targets = this.fishes.filter((f) => f.alive).map((f) => f.mesh);
    const hitId = findHitFishId(this.raycaster, targets);
    if (hitId === null) return null;
    return this.fishes.find((f) => f.alive && f.id === hitId) ?? null;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.countdownHold || this.paused || this.finished) return;
    e.preventDefault();
    const tappedFish = this.findTappedFish(e.clientX, e.clientY);
    const hit = tappedFish
      ? new THREE.Vector3(
          THREE.MathUtils.clamp(tappedFish.pos.x, -POND_HALF_W + 0.4, POND_HALF_W - 0.4),
          0.16,
          THREE.MathUtils.clamp(tappedFish.pos.z, -POND_HALF_D + 0.35, POND_HALF_D - 0.35),
        )
      : this.projectPointerToPond(e.clientX, e.clientY);
    if (!hit) return;
    this.netPos.copy(hit);
    this.triggerScoop(tappedFish?.id ?? null);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (this.countdownHold || this.paused || this.finished) return;
    if (this.opts.player === 1 && code === 'Space') {
      this.triggerScoop();
    } else if (this.opts.player === 2 && code === 'Enter') {
      this.triggerScoop();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(180, this.opts.container.clientWidth || 360);
    const h = Math.max(160, this.opts.container.clientHeight || 360);
    this.updateCameraForViewport(w, h);
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.opts.container);
    }
  }

  private emitState(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTime < 100) return;
    this.lastEmitTime = now;
    this.opts.onStateChange({
      player: this.opts.player,
      question: this.currentQuestion,
      stats: this.stats,
      cooldownSec: Math.max(0, this.cooldownSec),
      freezeRemainingSec: Math.max(0, this.freezeRemainingSec),
      waveRushRemainingSec: Math.max(0, this.waveRushRemainingSec),
      feedbacks: this.feedbacks,
      mood: this.mood,
      buffs: this.doubleSec > 0 || this.shield ? { doubleSec: Math.max(0, this.doubleSec), shield: this.shield } : NO_BUFFS,
    });
  }

  private updateNet(dt: number): void {
    const speed = 6.6;
    let dx = this.virtualInput.dx;
    let dy = this.virtualInput.dy;

    if (this.opts.player === 1) {
      if (this.keys.has('KeyA')) dx -= 1;
      if (this.keys.has('KeyD')) dx += 1;
      if (this.keys.has('KeyW')) dy -= 1;
      if (this.keys.has('KeyS')) dy += 1;
    } else {
      if (this.keys.has('ArrowLeft')) dx -= 1;
      if (this.keys.has('ArrowRight')) dx += 1;
      if (this.keys.has('ArrowUp')) dy -= 1;
      if (this.keys.has('ArrowDown')) dy += 1;
    }

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.netPos.x = THREE.MathUtils.clamp(this.netPos.x + (dx / len) * speed * dt, -POND_HALF_W + 0.4, POND_HALF_W - 0.4);
      this.netPos.z = THREE.MathUtils.clamp(this.netPos.z + (dy / len) * speed * dt, -POND_HALF_D + 0.35, POND_HALF_D - 0.35);
    }

    if (this.invincibleSec > 0) this.invincibleSec = Math.max(0, this.invincibleSec - dt);
    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - dt);
      if (this.cooldownSec === 0) {
        this.stats = { ...this.stats, netHp: this.stats.maxNetHp };
      }
    }
    if (this.netDipTimer > 0) this.netDipTimer = Math.max(0, this.netDipTimer - dt);

    const dip = this.netDipTimer > 0 ? -Math.sin((this.netDipTimer / 0.26) * Math.PI) * 0.26 : 0;
    this.netGroup.position.set(this.netPos.x, 0.16 + dip, this.netPos.z);
    this.netGroup.rotation.x = dip * 0.6;

    if (this.netPaperMesh) {
      const mat = this.netPaperMesh.material as THREE.MeshStandardMaterial;
      mat.opacity = this.cooldownSec > 0 ? 0.14 : 0.36 + (this.stats.netHp / this.stats.maxNetHp) * 0.54;
    }
  }

  private updateFishes(dt: number, elapsedSec: number): void {
    const speedFactor = computeFishSpeedMultiplier({
      freezeRemainingSec: this.freezeRemainingSec,
      waveRushRemainingSec: this.waveRushRemainingSec,
    });

    for (const f of this.fishes) {
      if (!f.alive) continue;

      if (f.kind === 'item') {
        if (f.itemAge > f.itemLife) {
          f.alive = false;
          this.scene.remove(f.mesh);
          this.spawnSplash(f.pos, 0x94a3b8, 7);
          continue;
        }
        f.mesh.scale.setScalar(itemExpiryPulse(f.itemAge, f.itemLife));
        const d = f.pos.distanceTo(this.netPos);
        if (d < 2.0) {
          f.pos.x = THREE.MathUtils.lerp(f.pos.x, this.netPos.x, 0.055);
          f.pos.z = THREE.MathUtils.lerp(f.pos.z, this.netPos.z, 0.055);
        }
      }

      f.wobblePhase += dt * (f.kind === 'golden' ? 6.2 : 4.2) * speedFactor;
      const turn = Math.sin(f.wobblePhase * 0.7) * 0.45 * dt;
      const cosT = Math.cos(turn);
      const sinT = Math.sin(turn);
      const vx = f.vel.x * cosT - f.vel.z * sinT;
      const vz = f.vel.x * sinT + f.vel.z * cosT;
      f.vel.set(vx, 0, vz);
      if (f.kind === 'item') steerItemFish(f, dt);

      f.pos.x += f.vel.x * dt * speedFactor;
      f.pos.z += f.vel.z * dt * speedFactor;

      // Keep fish labels cleanly separated inside each half-pond
      separateFishNeighbors(f, this.fishes, dt, 1.85);

      const boundX = POND_HALF_W - 0.5;
      const boundZ = POND_HALF_D - 0.48;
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

      const yaw = Math.atan2(-f.vel.z, f.vel.x);
      f.mesh.position.set(f.pos.x, f.pos.y + Math.sin(elapsedSec * 3.5 + f.id) * 0.035, f.pos.z);
      if (f.mesh.children[0]) {
        f.mesh.children[0].rotation.y = yaw + Math.sin(f.wobblePhase * 2.4) * 0.14;
      }
    }
  }

  private updateParticles(dt: number): void {
    const alive: SplashDrop[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.05, 1 - p.life / p.maxLife));
      alive.push(p);
    }
    this.particles = alive;
  }

  private animateWater(elapsedSec: number): void {
    const pos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    const waveAmp = this.waveRushRemainingSec > 0 ? 0.062 : 0.026;
    const waveSpeed = this.waveRushRemainingSec > 0 ? 5.2 : 2.3;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const w = Math.sin(x * 1.5 + elapsedSec * waveSpeed) * waveAmp + Math.cos(y * 1.8 + elapsedSec * 1.9) * waveAmp * 0.75;
      pos.setZ(i, w);
    }
    pos.needsUpdate = true;

    const mat = this.waterMesh.material as THREE.MeshPhysicalMaterial;
    if (this.freezeRemainingSec > 0) mat.color.setHex(0x67e8f9);
    else if (this.waveRushRemainingSec > 0) mat.color.setHex(0xfbbf24);
    else mat.color.setHex(0x38bdf8);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.08);
    this.lastFrameTime = now;
    const elapsedSec = now / 1000;

    if (!this.paused && !this.finished) {
      if (this.countdownHold) {
        this.updateFishes(dt * 0.35, elapsedSec);
        this.actor?.update(dt, elapsedSec);
        this.animateWater(elapsedSec);
        updateMarqueeBulbs(this.marqueeBulbs, elapsedSec, false, false);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.freezeRemainingSec > 0) this.freezeRemainingSec = Math.max(0, this.freezeRemainingSec - dt);
      if (this.waveRushRemainingSec > 0) this.waveRushRemainingSec = Math.max(0, this.waveRushRemainingSec - dt);

      if (this.doubleSec > 0) this.doubleSec = Math.max(0, this.doubleSec - dt);
      this.elapsedPlaySec += dt;

      this.nextItemSpawnIn -= dt;
      if (this.nextItemSpawnIn <= 0) {
        this.spawnItemFish();
        // 雙池沒有共用的總時間可看，用已經玩了多久來估計進度（以 90 秒為準）
        this.nextItemSpawnIn = nextItemDelaySec(Math.min(1, this.elapsedPlaySec / 90));
      }

      if (this.actor?.consumeIdle(dt)) this.reactTo('idle');
      if (!this.isFever) this.feverAnnouncedLocal = false;

      this.updateNet(dt);
      this.updateFishes(dt, elapsedSec);
      this.actor?.update(dt, elapsedSec);
      this.updateParticles(dt);
      this.jumpingFishes = updateJumpingFishes(this.scene, this.jumpingFishes, dt);
      this.floatingTexts = updateFloatingTexts3D(this.scene, this.floatingTexts, dt);
      this.animateWater(elapsedSec);
      updateMarqueeBulbs(this.marqueeBulbs, elapsedSec, this.stats.combo >= 5, this.isFever);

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

      this.emitState(false);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.actor?.dispose();
    this.renderer.dispose();
  }
}
