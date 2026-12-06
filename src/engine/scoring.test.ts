import { describe, expect, it } from 'vitest';
import {
  buildDiagnostics,
  calculateCatchScore,
  createInitialPlayerStats,
  recordAttempt,
} from './scoring';

describe('scoring 計分、角色被動與賽後學習診斷', () => {
  it('一般魚基礎 100 分，黃金石門活魚雙倍，小鱻魚隊長再 +20%', () => {
    const normal = calculateCatchScore({
      isGolden: false,
      comboAfterCatch: 1,
      characterId: 'night-grandpa',
    });
    expect(normal).toBe(100);

    const goldenBase = calculateCatchScore({
      isGolden: true,
      comboAfterCatch: 1,
      characterId: 'night-grandpa',
    });
    expect(goldenBase).toBe(200);

    const goldenCaptain = calculateCatchScore({
      isGolden: true,
      comboAfterCatch: 1,
      characterId: 'fish-captain',
    });
    expect(goldenCaptain).toBe(240);
  });

  it('神算小狐在連擊達 3 時提早升級倍率（一般角色需連擊 4）', () => {
    const foxCombo3 = calculateCatchScore({
      isGolden: false,
      comboAfterCatch: 3,
      characterId: 'math-fox',
    });
    const otherCombo3 = calculateCatchScore({
      isGolden: false,
      comboAfterCatch: 3,
      characterId: 'robo-cat',
    });
    expect(foxCombo3).toBeGreaterThan(otherCombo3);
  });

  it('能正確統計正確率、平均反應時間並找出最常卡關題型', () => {
    let stats = createInitialPlayerStats('fish-captain');
    stats = recordAttempt(stats, { category: 'add', correct: true, reactionMs: 1800, isGolden: false });
    stats = recordAttempt(stats, { category: 'timesTable', correct: false, reactionMs: 3200, isGolden: false });
    stats = recordAttempt(stats, { category: 'timesTable', correct: false, reactionMs: 4100, isGolden: false });
    stats = recordAttempt(stats, { category: 'timesTable', correct: true, reactionMs: 2900, isGolden: true });

    const diag = buildDiagnostics(stats);
    expect(diag.totalAttempts).toBe(4);
    expect(diag.correctCount).toBe(2);
    expect(diag.accuracyPercent).toBe(50);
    expect(diag.avgReactionSec).toBe(3.0);
    expect(diag.weakestCategory).toBe('timesTable');
  });
});
