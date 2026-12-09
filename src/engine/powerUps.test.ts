import { describe, expect, it } from 'vitest';
import {
  POWER_UP_DEFS,
  POWER_UP_ORDER,
  absorbWrongWithShield,
  addBonusScore,
  itemLifetimeSec,
  maxConcurrentItems,
  nextItemDelaySec,
  pickPowerUp,
  pickSweepTargets,
  resolveLucky,
} from './powerUps';
import { createInitialPlayerStats, recordAttempt } from './scoring';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('powerUps', () => {
  it('每種道具都有完整的定義', () => {
    expect(POWER_UP_ORDER).toHaveLength(9);
    for (const type of POWER_UP_ORDER) {
      const def = POWER_UP_DEFS[type];
      expect(def.type).toBe(type);
      expect(def.label.length).toBeGreaterThan(0);
      expect(def.label.length).toBeLessThanOrEqual(4);
      expect(def.weight).toBeGreaterThan(0);
    }
  });

  it('大量抽取時九種道具都出得來，而且沒有哪一種獨佔', () => {
    const rng = seeded(7);
    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const t = pickPowerUp({ rng });
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    expect(counts.size).toBe(9);
    for (const n of counts.values()) {
      expect(n / 4000).toBeLessThan(0.25);
      expect(n / 4000).toBeGreaterThan(0.03);
    }
  });

  it('紙網都滿格時，修網道具很少出現', () => {
    const rng = seeded(11);
    let repair = 0;
    for (let i = 0; i < 3000; i++) if (pickPowerUp({ rng, allNetsFull: true }) === 'repair') repair++;
    expect(repair / 3000).toBeLessThan(0.04);
  });

  it('最近出現過的道具比較不容易連續再出現', () => {
    const rng = seeded(3);
    let again = 0;
    for (let i = 0; i < 3000; i++) if (pickPowerUp({ rng, recent: ['double'] }) === 'double') again++;
    let baseline = 0;
    const rng2 = seeded(3);
    for (let i = 0; i < 3000; i++) if (pickPowerUp({ rng: rng2 }) === 'double') baseline++;
    expect(again).toBeLessThan(baseline);
  });

  it('福袋打開後不會再是福袋', () => {
    const rng = seeded(5);
    for (let i = 0; i < 500; i++) expect(resolveLucky({ rng })).not.toBe('lucky');
  });

  it('比賽越後面，道具出現得越頻繁、同時數量越多', () => {
    expect(nextItemDelaySec(0, () => 0)).toBeGreaterThan(nextItemDelaySec(1, () => 0));
    expect(nextItemDelaySec(1, () => 1)).toBeLessThan(nextItemDelaySec(0, () => 1));
    expect(maxConcurrentItems(0.2)).toBe(1);
    expect(maxConcurrentItems(0.8)).toBe(2);
    expect(itemLifetimeSec(() => 0)).toBeGreaterThanOrEqual(12);
  });

  it('護盾擋下撈錯：分數、連擊與紙網不變，但錯題照樣記錄', () => {
    let stats = createInitialPlayerStats('fish-captain');
    stats = recordAttempt(stats, { category: 'add', correct: true, reactionMs: 800, isGolden: false });
    stats = recordAttempt(stats, { category: 'add', correct: true, reactionMs: 800, isGolden: false });
    const wrong = recordAttempt(stats, {
      category: 'add',
      correct: false,
      reactionMs: 900,
      isGolden: false,
      prompt: '3 + 4 = ?',
      pickedValue: 8,
      correctAnswer: 7,
    });
    const absorbed = absorbWrongWithShield(stats, wrong);
    expect(absorbed.score).toBe(stats.score);
    expect(absorbed.combo).toBe(stats.combo);
    expect(absorbed.netHp).toBe(stats.netHp);
    expect(absorbed.totalAttempts).toBe(stats.totalAttempts + 1);
    expect(absorbed.wrongRecords).toHaveLength(1);
  });

  it('加分與清魚工具', () => {
    const stats = createInitialPlayerStats('math-fox');
    expect(addBonusScore(stats, 150).score).toBe(150);
    const picked = pickSweepTargets([1, 2, 3, 4, 5], 2, seeded(2));
    expect(picked).toHaveLength(2);
    expect(new Set(picked).size).toBe(2);
    expect(pickSweepTargets([1], 2)).toHaveLength(1);
    expect(pickSweepTargets([], 2)).toHaveLength(0);
  });
});
