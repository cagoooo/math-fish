import { describe, expect, it } from 'vitest';
import {
  computeFishSpeedMultiplier,
  resolveNextQuestionTargets,
  shouldTriggerWaveRush,
} from './dualRules';

describe('dualRules 雙人雙池對戰規則', () => {
  it('只在每 4 連擊（4, 8, 12）觸發夜市浪花加速', () => {
    expect(shouldTriggerWaveRush(0)).toBe(false);
    expect(shouldTriggerWaveRush(1)).toBe(false);
    expect(shouldTriggerWaveRush(3)).toBe(false);
    expect(shouldTriggerWaveRush(4)).toBe(true);
    expect(shouldTriggerWaveRush(5)).toBe(false);
    expect(shouldTriggerWaveRush(8)).toBe(true);
    expect(shouldTriggerWaveRush(12)).toBe(true);
  });

  it('魚群速度倍率正確處理冰凍優先、浪花加速與正常狀態', () => {
    expect(computeFishSpeedMultiplier({ freezeRemainingSec: 0, waveRushRemainingSec: 0 })).toBe(1.0);
    expect(computeFishSpeedMultiplier({ freezeRemainingSec: 0, waveRushRemainingSec: 3.5 })).toBe(1.58);
    expect(computeFishSpeedMultiplier({ freezeRemainingSec: 2.0, waveRushRemainingSec: 3.5 })).toBe(0.32);
  });

  it('各自衝分只換得分方題目；同題搶答同步換雙方題目', () => {
    expect(resolveNextQuestionTargets('independent', 1)).toEqual([1]);
    expect(resolveNextQuestionTargets('independent', 2)).toEqual([2]);
    expect(resolveNextQuestionTargets('race', 1)).toEqual([1, 2]);
    expect(resolveNextQuestionTargets('race', 2)).toEqual([1, 2]);
  });
});
