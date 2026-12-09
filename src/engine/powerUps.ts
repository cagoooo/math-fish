import type { PlayerBattleStats } from './scoring';

/**
 * 夜市道具魚。每種道具都有：圖示、招牌顏色、撈起時的角色台詞，以及出現的機率權重。
 * 道具出現的時間、種類與外型都只看亂數，絕不會參考題目答案。
 */
export type PowerUpType =
  | 'repair'
  | 'freeze'
  | 'time'
  | 'double'
  | 'shield'
  | 'sweep'
  | 'rush'
  | 'coin'
  | 'lucky';

export type ItemMotion = 'cross' | 'zigzag' | 'orbit' | 'dash';

export interface PowerUpDef {
  type: PowerUpType;
  emoji: string;
  /** 魚頭上招牌文字（要短） */
  label: string;
  /** 完整名稱 */
  name: string;
  /** 圖鑑與說明用的一句話 */
  desc: string;
  /** 招牌底色與外框色 */
  color: string;
  border: string;
  /** 撈起後角色說的話 */
  catchLine: string;
  /** 出現機率權重 */
  weight: number;
}

export const POWER_UP_DEFS: Record<PowerUpType, PowerUpDef> = {
  repair: {
    type: 'repair',
    emoji: '🩹',
    label: '修網',
    name: '奇蹟修補紙網',
    desc: '紙網耐力一次補滿',
    color: '#10b981',
    border: '#d1fae5',
    catchLine: '紙網煥然一新！',
    weight: 14,
  },
  freeze: {
    type: 'freeze',
    emoji: '❄️',
    label: '冰凍',
    name: '冰晶凍時碼表',
    desc: '魚池冰凍減速 5 秒',
    color: '#06b6d4',
    border: '#ecfeff',
    catchLine: '魚兒變慢啦！',
    weight: 14,
  },
  time: {
    type: 'time',
    emoji: '⏰',
    label: '+6秒',
    name: '加時沙漏',
    desc: '比賽時間增加 6 秒（雙人對戰雙方都加）',
    color: '#f59e0b',
    border: '#fef3c7',
    catchLine: '時間變多了！',
    weight: 11,
  },
  double: {
    type: 'double',
    emoji: '✨',
    label: '雙倍',
    name: '雙倍財神',
    desc: '10 秒內撈對的分數 ×2',
    color: '#eab308',
    border: '#fef9c3',
    catchLine: '雙倍財神上身！',
    weight: 12,
  },
  shield: {
    type: 'shield',
    emoji: '🛡️',
    label: '護盾',
    name: '安心護盾',
    desc: '下一次撈錯不扣分、不斷連擊、不傷紙網',
    color: '#3b82f6',
    border: '#dbeafe',
    catchLine: '有護盾，不怕錯！',
    weight: 12,
  },
  sweep: {
    type: 'sweep',
    emoji: '🧹',
    label: '清魚',
    name: '神奇大掃把',
    desc: '掃走 2 條錯誤答案魚，選擇變少了',
    color: '#8b5cf6',
    border: '#ede9fe',
    catchLine: '錯的魚，掃掃掃！',
    weight: 11,
  },
  rush: {
    type: 'rush',
    emoji: '🌊',
    label: '浪花',
    name: '夜市大浪花',
    desc: '魚群暴衝 5 秒，立刻 +60 分（雙人對戰時衝向對手的魚池）',
    color: '#ec4899',
    border: '#fce7f3',
    catchLine: '浪花來啦！',
    weight: 9,
  },
  coin: {
    type: 'coin',
    emoji: '💰',
    label: '+150',
    name: '招財紅包',
    desc: '立刻獲得 150 分',
    color: '#ef4444',
    border: '#fee2e2',
    catchLine: '發財啦！+150！',
    weight: 9,
  },
  lucky: {
    type: 'lucky',
    emoji: '🎁',
    label: '福袋',
    name: '神秘福袋',
    desc: '打開才知道！會隨機變成另一種道具',
    color: '#f97316',
    border: '#ffedd5',
    catchLine: '福袋開獎～',
    weight: 8,
  },
};

export const POWER_UP_ORDER: PowerUpType[] = [
  'repair',
  'freeze',
  'time',
  'double',
  'shield',
  'sweep',
  'rush',
  'coin',
  'lucky',
];

export interface PickPowerUpContext {
  /** 在場的玩家紙網是否都已滿格；都滿格時修網道具很少出現 */
  allNetsFull?: boolean;
  /** 前幾次抽到的種類，避免連續重複 */
  recent?: PowerUpType[];
  rng?: () => number;
}

/** 依權重抽道具；最近出現過的種類權重大減，紙網都滿格時修網道具很少出現 */
export function pickPowerUp(ctx: PickPowerUpContext = {}): PowerUpType {
  const rng = ctx.rng ?? Math.random;
  const recent = ctx.recent ?? [];
  const weights = POWER_UP_ORDER.map((type) => {
    let w = POWER_UP_DEFS[type].weight;
    if (type === 'repair' && ctx.allNetsFull) w = Math.max(1, Math.round(w * 0.15));
    if (recent.includes(type)) w = Math.max(1, Math.round(w * 0.25));
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < POWER_UP_ORDER.length; i++) {
    roll -= weights[i];
    if (roll < 0) return POWER_UP_ORDER[i];
  }
  return POWER_UP_ORDER[POWER_UP_ORDER.length - 1];
}

/** 福袋打開後變成什麼（不會再抽到福袋） */
export function resolveLucky(ctx: PickPowerUpContext = {}): Exclude<PowerUpType, 'lucky'> {
  for (let i = 0; i < 8; i++) {
    const t = pickPowerUp(ctx);
    if (t !== 'lucky') return t;
  }
  return 'coin';
}

/** 下一隻道具魚多久後出現。比賽越後面，出現越頻繁 */
export function nextItemDelaySec(progress: number, rng: () => number = Math.random): number {
  const p = Math.min(1, Math.max(0, progress));
  const min = 9 - p * 2.5;
  const max = 15 - p * 4;
  return min + rng() * (max - min);
}

/** 同時最多幾隻道具魚；比賽後半段會熱鬧一點 */
export function maxConcurrentItems(progress: number): number {
  return progress >= 0.65 ? 2 : 1;
}

/** 道具魚的游法：直線穿越、之字形、繞圈、衝刺 */
export function pickItemMotion(rng: () => number = Math.random): ItemMotion {
  const r = rng();
  if (r < 0.34) return 'cross';
  if (r < 0.62) return 'zigzag';
  if (r < 0.84) return 'orbit';
  return 'dash';
}

/** 道具魚在池裡停留的秒數，時間到就游走 */
export function itemLifetimeSec(rng: () => number = Math.random): number {
  return 13 + rng() * 5;
}

/** 本波數值常數，集中放這裡讓兩種模式一致 */
export const POWER_UP_RULES = {
  freezeSec: 5,
  timeBonusSec: 6,
  doubleSec: 10,
  sweepCount: 2,
  rushSec: 5,
  rushBonus: 60,
  coinBonus: 150,
} as const;

/** 玩家身上正在生效的加成，給畫面顯示用 */
export interface PlayerBuffs {
  /** 雙倍分數剩餘秒數 */
  doubleSec: number;
  /** 是否有護盾 */
  shield: boolean;
}

export const NO_BUFFS: PlayerBuffs = { doubleSec: 0, shield: false };

/**
 * 護盾擋下一次撈錯：保留「錯題紀錄與作答次數」讓學習診斷照實記錄，
 * 但分數、連擊與紙網耐力退回撈錯之前的樣子。
 */
export function absorbWrongWithShield(before: PlayerBattleStats, after: PlayerBattleStats): PlayerBattleStats {
  return { ...after, score: before.score, combo: before.combo, netHp: before.netHp };
}

export function addBonusScore(stats: PlayerBattleStats, bonus: number): PlayerBattleStats {
  return { ...stats, score: stats.score + bonus };
}

/** 從候選魚裡隨機挑出最多 count 條來清掉（呼叫端只傳入錯誤答案魚） */
export function pickSweepTargets<T>(candidates: T[], count: number, rng: () => number = Math.random): T[] {
  const pool = [...candidates];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}
