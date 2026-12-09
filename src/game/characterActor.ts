import * as THREE from 'three';
import {
  reactionHoldSec,
  reactionPriority,
  type CharMood,
  type MotionName,
} from '../data/characterReactions';

/** 每種動作的長度（秒） */
export const MOTION_DURATION: Record<MotionName, number> = {
  jump: 0.75,
  cheer: 1.1,
  spin: 0.9,
  shake: 0.6,
  droop: 1.3,
  wiggle: 0.9,
  pulse: 0.7,
  dance: 1.5,
  none: 0,
};

export interface MotionPose {
  dx: number;
  dy: number;
  rx: number;
  ry: number;
  rz: number;
  /** 上下伸縮 */
  sy: number;
  /** 左右伸縮 */
  sxz: number;
}

const NEUTRAL: MotionPose = { dx: 0, dy: 0, rx: 0, ry: 0, rz: 0, sy: 1, sxz: 1 };

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** 動作進行到 t（0～1）時角色的姿勢。t=0 和 t=1 都回到站姿 */
export function computeMotionPose(motion: MotionName, t: number): MotionPose {
  const p = Math.min(1, Math.max(0, t));
  switch (motion) {
    case 'jump': {
      // 起跳前蹲一下、落地時壓扁，空中稍微拉長；開頭與結尾都回到站姿
      const q = p < 0.1 ? Math.sin((p / 0.1) * Math.PI) : p > 0.9 ? Math.sin(((p - 0.9) / 0.1) * Math.PI) : 0;
      const air = Math.sin(p * Math.PI);
      return {
        ...NEUTRAL,
        dy: 0.62 * 4 * p * (1 - p),
        sy: 1 + 0.05 * air - 0.1 * q,
        sxz: 1 - 0.02 * air + 0.06 * q,
      };
    }
    case 'cheer':
      return { ...NEUTRAL, dy: 0.42 * Math.abs(Math.sin(p * Math.PI * 2)), rz: Math.sin(p * Math.PI * 4) * 0.2 * (1 - p * 0.4) };
    case 'spin':
      return { ...NEUTRAL, ry: easeInOut(p) * Math.PI * 2, dy: 0.5 * 4 * p * (1 - p) };
    case 'shake':
      return { ...NEUTRAL, dx: Math.sin(p * 52) * 0.1 * (1 - p), rz: Math.sin(p * 40) * 0.14 * (1 - p) };
    case 'droop': {
      const down = Math.sin(Math.min(1, p * 1.6) * (Math.PI / 2));
      const recover = p < 0.72 ? 1 : 1 - (p - 0.72) / 0.28;
      const k = down * recover;
      return { ...NEUTRAL, rx: 0.4 * k, sy: 1 - 0.1 * k, sxz: 1 + 0.04 * k };
    }
    case 'wiggle':
      return { ...NEUTRAL, rz: Math.sin(p * Math.PI * 6) * 0.22 * (1 - p * 0.6) };
    case 'pulse': {
      const s = 1 + 0.22 * Math.sin(p * Math.PI);
      return { ...NEUTRAL, sy: s, sxz: s };
    }
    case 'dance':
      return {
        ...NEUTRAL,
        dy: 0.26 * Math.abs(Math.sin(p * Math.PI * 5)),
        rz: Math.sin(p * Math.PI * 5) * 0.28 * (1 - p * 0.3),
        ry: Math.sin(p * Math.PI * 2.5) * 0.5,
      };
    default:
      return NEUTRAL;
  }
}

const BUBBLE_W = 640;
const BUBBLE_H = 256;

/** 把說話框畫成貼圖：左邊表情、右邊台詞、下方小尾巴 */
function drawBubble(emoji: string, line: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = BUBBLE_W;
  canvas.height = BUBBLE_H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, BUBBLE_W, BUBBLE_H);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(14, 12, BUBBLE_W - 28, 176, 48);
    ctx.moveTo(272, 186);
    ctx.lineTo(320, 242);
    ctx.lineTo(352, 186);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = accent;
    ctx.stroke();
    // 蓋掉尾巴與氣泡接縫的外框
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(280, 176, 64, 16);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = '84px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(emoji, 92, 102);

    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'left';
    const family = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif';
    const maxW = 410;
    let size = 54;
    ctx.font = `900 ${size}px ${family}`;
    let lines = [line];
    while (ctx.measureText(line).width > maxW && size > 38) {
      size -= 4;
      ctx.font = `900 ${size}px ${family}`;
    }
    if (ctx.measureText(line).width > maxW) {
      // 太長就在中間附近拆成兩行
      const chars = [...line];
      let cut = Math.ceil(chars.length / 2);
      for (let i = Math.max(2, cut - 3); i <= Math.min(chars.length - 2, cut + 3); i++) {
        if ('，、！？～ '.includes(chars[i - 1])) {
          cut = i;
          break;
        }
      }
      lines = [chars.slice(0, cut).join(''), chars.slice(cut).join('')];
      size = 40;
      ctx.font = `900 ${size}px ${family}`;
    }
    const lineH = size * 1.2;
    const top = 100 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((text, i) => ctx.fillText(text, 164, top + i * lineH));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CharacterActorOptions {
  scene: THREE.Scene;
  /** 已經載好的角色模型（會直接放進舞台，請傳入 clone） */
  model: THREE.Object3D;
  scale: number;
  position: [number, number, number];
  rotY: number;
  accentColor: string;
  /** 對話框寬度（世界單位） */
  bubbleWidth?: number;
  /** 對話框相對於頭頂的位移（直式畫面上方被 HUD 蓋住時，把框移到魚池角落） */
  bubbleOffset?: [number, number, number];
}

/**
 * 站在魚池旁的 3D 角色：平常會呼吸、左右搖晃，
 * 遇到撈對、撈錯、拿到道具等情況會做出動作並跳出對話框。
 */
export class CharacterActor {
  readonly holder = new THREE.Group();
  private scene: THREE.Scene;
  private bubble: THREE.Sprite;
  private texCache = new Map<string, THREE.CanvasTexture>();
  private accent: string;
  private basePos: THREE.Vector3;
  private baseRotY: number;
  private headY: number;
  private phase = Math.random() * Math.PI * 2;
  private motion: MotionName = 'none';
  private motionT = 0;
  private motionDur = 1;
  private bubbleAge = 0;
  private bubbleHold = 0;
  private bubbleWidth: number;
  private bubbleOffset: [number, number, number];
  private priority = -1;
  private idleTimer = 5 + Math.random() * 4;

  constructor(opts: CharacterActorOptions) {
    this.scene = opts.scene;
    this.accent = opts.accentColor;
    this.basePos = new THREE.Vector3(...opts.position);
    this.baseRotY = opts.rotY;
    this.bubbleWidth = opts.bubbleWidth ?? 2.7;
    this.bubbleOffset = opts.bubbleOffset ?? [0, 0, 0];

    opts.model.scale.setScalar(opts.scale);
    this.holder.rotation.order = 'YXZ';
    this.holder.position.copy(this.basePos);
    this.holder.rotation.y = opts.rotY;
    this.holder.add(opts.model);
    opts.scene.add(this.holder);

    const box = new THREE.Box3().setFromObject(opts.model);
    this.headY = Number.isFinite(box.max.y) ? Math.max(0.8, box.max.y) : 1.8;

    const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false, opacity: 0 });
    this.bubble = new THREE.Sprite(mat);
    this.bubble.center.set(0.5, 0);
    this.bubble.renderOrder = 40;
    this.bubble.visible = false;
    opts.scene.add(this.bubble);
  }

  /** 做出反應。回傳 false 代表被一個還沒講完、更重要的反應擋下 */
  react(mood: CharMood): boolean {
    const pr = reactionPriority(mood.kind);
    const stillTalking = this.bubbleHold > 0 && this.bubbleAge < this.bubbleHold * 0.6;
    if (stillTalking && pr < this.priority) return false;

    this.priority = pr;
    this.motion = mood.motion;
    this.motionT = 0;
    this.motionDur = MOTION_DURATION[mood.motion];

    const key = `${mood.emoji}|${mood.line}`;
    let tex = this.texCache.get(key);
    if (!tex) {
      tex = drawBubble(mood.emoji, mood.line, this.accent);
      this.texCache.set(key, tex);
    }
    const mat = this.bubble.material;
    mat.map = tex;
    mat.needsUpdate = true;
    this.bubbleAge = 0;
    this.bubbleHold = reactionHoldSec(mood.kind);
    this.bubble.visible = true;
    this.idleTimer = 6 + Math.random() * 5;
    return true;
  }

  /** 一段時間沒事做時回傳 true，由外面決定要說哪句閒聊 */
  consumeIdle(dt: number): boolean {
    if (this.bubbleHold > 0 || this.motion !== 'none') return false;
    this.idleTimer -= dt;
    if (this.idleTimer > 0) return false;
    this.idleTimer = 7 + Math.random() * 5;
    return true;
  }

  update(dt: number, elapsedSec: number): void {
    // 動作
    let pose = computeMotionPose('none', 0);
    if (this.motion !== 'none') {
      this.motionT += dt;
      const t = this.motionT / this.motionDur;
      if (t >= 1) {
        this.motion = 'none';
      } else {
        pose = computeMotionPose(this.motion, t);
      }
    }
    // 平常站著也會呼吸、輕輕搖晃
    const idleAmount = this.motion === 'none' ? 1 : 0.25;
    const breathe = Math.sin(elapsedSec * 2.2 + this.phase) * 0.018 * idleAmount;
    const sway = Math.sin(elapsedSec * 1.1 + this.phase) * 0.035 * idleAmount;
    const look = Math.sin(elapsedSec * 0.6 + this.phase) * 0.1 * idleAmount;

    this.holder.position.set(this.basePos.x + pose.dx, this.basePos.y + pose.dy, this.basePos.z);
    this.holder.rotation.set(pose.rx, this.baseRotY + pose.ry + look, pose.rz + sway);
    this.holder.scale.set(pose.sxz, pose.sy + breathe, pose.sxz);

    // 對話框
    if (this.bubble.visible) {
      this.bubbleAge += dt;
      const total = this.bubbleHold + 0.3;
      if (this.bubbleAge >= total) {
        this.bubble.visible = false;
        this.bubbleHold = 0;
        this.priority = -1;
      } else {
        const popIn = Math.min(1, this.bubbleAge / 0.2);
        const back = 1 + 2.2 * Math.pow(popIn - 1, 3) + 1.2 * Math.pow(popIn - 1, 2);
        const fadeOut = this.bubbleAge > this.bubbleHold ? 1 - (this.bubbleAge - this.bubbleHold) / 0.3 : 1;
        const s = Math.max(0.01, back * (0.9 + 0.1 * fadeOut));
        this.bubble.scale.set(this.bubbleWidth * s, (this.bubbleWidth * BUBBLE_H * s) / BUBBLE_W, 1);
        this.bubble.material.opacity = Math.max(0, Math.min(1, fadeOut));
        this.bubble.position.set(
          this.basePos.x + pose.dx + this.bubbleOffset[0],
          this.basePos.y + pose.dy + this.headY * pose.sy + 0.25 + this.bubbleOffset[1],
          this.basePos.z + this.bubbleOffset[2],
        );
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.holder);
    this.scene.remove(this.bubble);
    this.bubble.material.dispose();
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
  }
}
