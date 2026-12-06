export type DuelQuestionRule = 'independent' | 'race';

export const WAVE_RUSH_COMBO_STEP = 4;
export const WAVE_RUSH_DURATION_SEC = 4.0;

/**
 * 雙人對戰達每 4 連擊（4, 8, 12...）時，對對手魚池送出一陣「夜市浪花加速」（4 秒，不扣分）。
 */
export function shouldTriggerWaveRush(comboAfterCatch: number): boolean {
  return comboAfterCatch > 0 && comboAfterCatch % WAVE_RUSH_COMBO_STEP === 0;
}

/**
 * 計算魚群游動速度倍率：
 * - 冰凍優先（0.32x）
 * - 受到對手浪花加速時（1.58x）
 * - 一般速度（1.0x）
 */
export function computeFishSpeedMultiplier(params: {
  freezeRemainingSec: number;
  waveRushRemainingSec: number;
}): number {
  if (params.freezeRemainingSec > 0) return 0.32;
  if (params.waveRushRemainingSec > 0) return 1.58;
  return 1.0;
}

/**
 * 判定答對後哪些魚池需要換新題：
 * - independent（各自衝分）：只有答對的那一池換新題
 * - race（同題搶答）：兩池同步換同一道新題
 */
export function resolveNextQuestionTargets(
  rule: DuelQuestionRule,
  scoringPlayer: 1 | 2,
): Array<1 | 2> {
  if (rule === 'race') return [1, 2];
  return [scoringPlayer];
}
