import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESETS,
  generateMathQuestion,
  type MathConfig,
} from './mathGenerator';

describe('mathGenerator 數學題庫引擎', () => {
  it('低年級預設產出的 50 題均符合非負數與有效誘答', () => {
    const cfg = DEFAULT_PRESETS.low;
    for (let i = 0; i < 50; i++) {
      const q = generateMathQuestion(cfg);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.distractors.length).toBeGreaterThanOrEqual(5);
      expect(q.distractors).not.toContain(q.answer);
      expect(new Set(q.distractors).size).toBe(q.distractors.length);
      for (const d of q.distractors) {
        expect(d).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(d)).toBe(true);
      }
    }
  });

  it('除法永遠 100% 整除且除數 >= 2', () => {
    const cfg: MathConfig = {
      gradePreset: 'custom',
      operations: { add: false, sub: false, mul: false, div: true, timesTable: false, equation: false },
      maxNumber: 100,
      timesTables: [2, 3, 4, 5, 6, 7, 8, 9],
      equationStyle: 'x',
      durationSec: 90,
    };
    for (let i = 0; i < 40; i++) {
      const q = generateMathQuestion(cfg);
      expect(q.category).toBe('div');
      expect(q.prompt).toContain('÷');
      const match = q.prompt.match(/(\d+)\s*÷\s*(\d+)/);
      expect(match).not.toBeNull();
      const dividend = Number(match![1]);
      const divisor = Number(match![2]);
      expect(divisor).toBeGreaterThanOrEqual(2);
      expect(dividend % divisor).toBe(0);
      expect(dividend / divisor).toBe(q.answer);
    }
  });

  it('指定乘法表段數（如只勾 7 與 8）時，必出現對應段數算式', () => {
    const cfg: MathConfig = {
      gradePreset: 'custom',
      operations: { add: false, sub: false, mul: false, div: false, timesTable: true, equation: false },
      maxNumber: 100,
      timesTables: [7, 8],
      equationStyle: 'box',
      durationSec: 90,
    };
    for (let i = 0; i < 30; i++) {
      const q = generateMathQuestion(cfg);
      expect(q.category).toBe('timesTable');
      const match = q.prompt.match(/(\d+)\s*×\s*(\d+)/);
      expect(match).not.toBeNull();
      const a = Number(match![1]);
      const b = Number(match![2]);
      expect([7, 8]).toContain(a);
      expect(a * b).toBe(q.answer);
    }
  });

  it('簡易方程支援方框 □ 與代數 x 兩種模式，解必為正整數', () => {
    const boxCfg: MathConfig = {
      gradePreset: 'custom',
      operations: { add: false, sub: false, mul: false, div: false, timesTable: false, equation: true },
      maxNumber: 50,
      timesTables: [2, 3],
      equationStyle: 'box',
      durationSec: 90,
    };
    for (let i = 0; i < 20; i++) {
      const q = generateMathQuestion(boxCfg);
      expect(q.category).toBe('equation');
      expect(q.prompt).toContain('□');
      expect(q.answer).toBeGreaterThanOrEqual(1);
    }

    const xCfg: MathConfig = { ...boxCfg, equationStyle: 'x', maxNumber: 100 };
    for (let i = 0; i < 20; i++) {
      const q = generateMathQuestion(xCfg);
      expect(q.category).toBe('equation');
      expect(q.prompt).toContain('x');
      expect(q.answer).toBeGreaterThanOrEqual(1);
    }
  });

  it('低年級與中年級預設不開啟簡易方程，高年級預設開啟', () => {
    expect(DEFAULT_PRESETS.low.operations.equation).toBe(false);
    expect(DEFAULT_PRESETS.mid.operations.equation).toBe(false);
    expect(DEFAULT_PRESETS.high.operations.equation).toBe(true);
  });

  it('所有運算勾選都被關閉時自動安全退回加法', () => {
    const emptyCfg: MathConfig = {
      gradePreset: 'custom',
      operations: { add: false, sub: false, mul: false, div: false, timesTable: false, equation: false },
      maxNumber: 20,
      timesTables: [],
      equationStyle: 'box',
      durationSec: 60,
    };
    const q = generateMathQuestion(emptyCfg);
    expect(q.category).toBe('add');
    expect(q.answer).toBeGreaterThanOrEqual(0);
  });
});
