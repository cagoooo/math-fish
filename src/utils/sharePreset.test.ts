import { describe, expect, it } from 'vitest';
import { DEFAULT_PRESETS } from '../engine/mathGenerator';
import {
  buildAssignmentShareUrl,
  describeMathConfig,
  parseAssignmentFromSearch,
} from './sharePreset';

describe('sharePreset 老師一鍵派題連結編碼與解析', () => {
  it('能將自訂題型、乘法表段數與雙人模式無損編碼並還原', () => {
    const url = buildAssignmentShareUrl('https://cagoooo.github.io/math-fish/?swdemo=1', {
      mode: 'duel',
      duelRule: 'race',
      mathConfig: {
        gradePreset: 'custom',
        operations: {
          add: false,
          sub: false,
          mul: false,
          div: false,
          timesTable: true,
          equation: false,
        },
        maxNumber: 100,
        timesTables: [7, 8, 9],
        equationStyle: 'box',
        durationSec: 120,
      },
    });

    expect(url).not.toContain('swdemo');
    const parsed = parseAssignmentFromSearch(new URL(url).search);
    expect(parsed).not.toBeNull();
    expect(parsed!.mode).toBe('duel');
    expect(parsed!.duelRule).toBe('race');
    expect(parsed!.mathConfig.operations.timesTable).toBe(true);
    expect(parsed!.mathConfig.operations.add).toBe(false);
    expect(parsed!.mathConfig.timesTables).toEqual([7, 8, 9]);
    expect(parsed!.mathConfig.durationSec).toBe(120);
  });

  it('未帶 assign=1 參數時回傳 null，不干擾一般進站', () => {
    expect(parseAssignmentFromSearch('')).toBeNull();
    expect(parseAssignmentFromSearch('?v=1.5.0')).toBeNull();
  });

  it('異常或空 ops 時安全降級至合法預設值並產出可讀摘要', () => {
    const parsed = parseAssignmentFromSearch('?assign=1&ops=invalid&max=99999&dur=5');
    expect(parsed).not.toBeNull();
    expect(parsed!.mathConfig.operations.add).toBe(true);
    expect(parsed!.mathConfig.maxNumber).toBe(100);
    expect(parsed!.mathConfig.durationSec).toBe(90);

    const summary = describeMathConfig({
      mode: 'ai',
      duelRule: 'independent',
      mathConfig: DEFAULT_PRESETS.low,
    });
    expect(summary).toContain('單人挑戰 AI');
    expect(summary).toContain('20 以內');
  });
});
