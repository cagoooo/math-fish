export type MathCategory = 'add' | 'sub' | 'mul' | 'div' | 'timesTable' | 'equation';
export type GradePreset = 'low' | 'mid' | 'high' | 'custom';
export type EquationStyle = 'box' | 'x';

export interface MathOperationsConfig {
  add: boolean;
  sub: boolean;
  mul: boolean;
  div: boolean;
  timesTable: boolean;
  equation: boolean;
}

export interface MathConfig {
  gradePreset: GradePreset;
  operations: MathOperationsConfig;
  maxNumber: number;
  timesTables: number[];
  equationStyle: EquationStyle;
  durationSec: number;
}

export interface MathQuestion {
  id: string;
  category: MathCategory;
  prompt: string;
  answer: number;
  distractors: number[];
  hint: string;
}

export const CATEGORY_LABELS: Record<MathCategory, string> = {
  add: '加法運算',
  sub: '減法運算',
  mul: '乘法運算',
  div: '除法運算',
  timesTable: '九九乘法表',
  equation: '簡易方程',
};

export const DEFAULT_PRESETS: Record<Exclude<GradePreset, 'custom'>, MathConfig> = {
  low: {
    gradePreset: 'low',
    operations: { add: true, sub: true, mul: false, div: false, timesTable: true, equation: false },
    maxNumber: 20,
    timesTables: [2, 5, 10],
    equationStyle: 'box',
    durationSec: 90,
  },
  mid: {
    gradePreset: 'mid',
    operations: { add: true, sub: true, mul: true, div: true, timesTable: true, equation: false },
    maxNumber: 100,
    timesTables: [2, 3, 4, 5, 6, 7, 8, 9],
    equationStyle: 'box',
    durationSec: 90,
  },
  high: {
    gradePreset: 'high',
    operations: { add: true, sub: true, mul: true, div: true, timesTable: true, equation: true },
    maxNumber: 200,
    timesTables: [3, 4, 6, 7, 8, 9],
    equationStyle: 'x',
    durationSec: 90,
  },
};

function randInt(min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) return lo;
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildDistractors(answer: number, count = 6, stepHint?: number): number[] {
  const set = new Set<number>();
  const offsets = stepHint
    ? [-stepHint, stepHint, -1, 1, -2, 2, -stepHint * 2, stepHint * 2, 10, -10, 3, -3]
    : [-1, 1, -2, 2, -3, 3, -10, 10, 4, -4, 5, -5, 6, -6];

  // Shuffle offsets for variety
  const shuffled = [...offsets].sort(() => Math.random() - 0.5);
  for (const off of shuffled) {
    if (set.size >= count) break;
    const candidate = answer + off;
    if (candidate >= 0 && candidate !== answer && Number.isInteger(candidate)) {
      set.add(candidate);
    }
  }

  let fallback = 1;
  while (set.size < count) {
    const up = answer + fallback;
    if (up !== answer && !set.has(up)) set.add(up);
    fallback++;
  }

  return Array.from(set).slice(0, count);
}

let questionSeq = 0;

export function generateMathQuestion(config: MathConfig): MathQuestion {
  const enabled: MathCategory[] = [];
  if (config.operations.add) enabled.push('add');
  if (config.operations.sub) enabled.push('sub');
  if (config.operations.mul) enabled.push('mul');
  if (config.operations.div) enabled.push('div');
  if (config.operations.timesTable) enabled.push('timesTable');
  if (config.operations.equation) enabled.push('equation');

  const category: MathCategory = enabled.length > 0 ? pick(enabled) : 'add';
  const maxN = Math.max(10, Math.min(1000, config.maxNumber || 20));
  questionSeq += 1;
  const id = `q_${Date.now()}_${questionSeq}`;

  if (category === 'add') {
    const a = randInt(1, Math.max(5, Math.floor(maxN * 0.7)));
    const b = randInt(1, Math.max(4, maxN - a));
    const answer = a + b;
    return {
      id,
      category,
      prompt: `${a} + ${b} = ?`,
      answer,
      distractors: buildDistractors(answer, 6),
      hint: `把 ${a} 和 ${b} 合起來算算看！`,
    };
  }

  if (category === 'sub') {
    const a = randInt(Math.min(5, maxN), maxN);
    const b = randInt(1, a);
    const answer = a - b;
    return {
      id,
      category,
      prompt: `${a} − ${b} = ?`,
      answer,
      distractors: buildDistractors(answer, 6),
      hint: `從 ${a} 減掉 ${b} 剩下多少？`,
    };
  }

  if (category === 'timesTable') {
    const tables = config.timesTables.length > 0 ? config.timesTables : [2, 3, 4, 5, 6, 7, 8, 9];
    const a = pick(tables);
    const b = randInt(2, 9);
    const answer = a * b;
    return {
      id,
      category,
      prompt: `${a} × ${b} = ?`,
      answer,
      distractors: buildDistractors(answer, 6, a),
      hint: `想想看 ${a} 的乘法表：${a} 個 ${b} 是多少？`,
    };
  }

  if (category === 'mul') {
    const maxFactorA = maxN <= 20 ? 6 : maxN <= 100 ? 12 : 25;
    const maxFactorB = maxN <= 20 ? 5 : maxN <= 100 ? 9 : 15;
    const a = randInt(2, maxFactorA);
    const b = randInt(2, maxFactorB);
    const answer = a * b;
    return {
      id,
      category,
      prompt: `${a} × ${b} = ?`,
      answer,
      distractors: buildDistractors(answer, 6, a),
      hint: `把 ${a} 拆成十位與個位來乘更快喔！`,
    };
  }

  if (category === 'div') {
    const maxDivisor = maxN <= 20 ? 5 : maxN <= 100 ? 9 : 12;
    const divisor = randInt(2, maxDivisor);
    const maxQuotient = Math.max(2, Math.min(20, Math.floor(maxN / divisor)));
    const quotient = randInt(2, maxQuotient);
    const dividend = divisor * quotient;
    return {
      id,
      category,
      prompt: `${dividend} ÷ ${divisor} = ?`,
      answer: quotient,
      distractors: buildDistractors(quotient, 6),
      hint: `想想看 ${divisor} 乘以多少會等於 ${dividend}？`,
    };
  }

  // Equation mode: supports □ or x, guaranteed positive integer solution
  const sym = config.equationStyle === 'x' ? 'x' : '□';
  const variant = maxN >= 50 ? randInt(0, 3) : randInt(0, 2);

  if (variant === 0) {
    // □ + b = c
    const ans = randInt(2, Math.min(30, Math.max(8, Math.floor(maxN / 2))));
    const b = randInt(2, Math.min(30, Math.max(6, Math.floor(maxN / 2))));
    const c = ans + b;
    return {
      id,
      category: 'equation',
      prompt: `${sym} + ${b} = ${c}，${sym} = ?`,
      answer: ans,
      distractors: buildDistractors(ans, 6),
      hint: `把 ${c} 減掉 ${b} 就能找到 ${sym}！`,
    };
  }

  if (variant === 1) {
    // □ - b = c
    const b = randInt(2, Math.min(25, Math.max(5, Math.floor(maxN / 3))));
    const c = randInt(2, Math.min(25, Math.max(5, Math.floor(maxN / 3))));
    const ans = b + c;
    return {
      id,
      category: 'equation',
      prompt: `${sym} − ${b} = ${c}，${sym} = ?`,
      answer: ans,
      distractors: buildDistractors(ans, 6),
      hint: `把 ${c} 加回 ${b} 就能找出原來的 ${sym}！`,
    };
  }

  if (variant === 2) {
    // a × □ = c
    const a = randInt(2, 9);
    const ans = randInt(2, 12);
    const c = a * ans;
    const expr = sym === 'x' ? `${a}x = ${c}` : `${a} × □ = ${c}`;
    return {
      id,
      category: 'equation',
      prompt: `${expr}，${sym} = ?`,
      answer: ans,
      distractors: buildDistractors(ans, 6),
      hint: `用 ${c} 除以 ${a} 就能算出 ${sym}！`,
    };
  }

  // Two-step linear equation: a*x + b = c
  const a = randInt(2, 6);
  const ans = randInt(2, 12);
  const b = randInt(2, 15);
  const c = a * ans + b;
  const expr = sym === 'x' ? `${a}x + ${b} = ${c}` : `${a} × □ + ${b} = ${c}`;
  return {
    id,
    category: 'equation',
    prompt: `${expr}，${sym} = ?`,
    answer: ans,
    distractors: buildDistractors(ans, 6),
    hint: `先算 ${c} − ${b} = ${c - b}，再除以 ${a}！`,
  };
}
