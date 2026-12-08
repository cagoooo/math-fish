import { describe, expect, it } from 'vitest';
import { buildFishWave } from './fishWave';

const ANSWER = 42;
const DISTRACTORS = [41, 43, 40, 44, 39, 45];

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('buildFishWave 不洩漏答案', () => {
  for (const fishCount of [6, 7]) {
    it(`${fishCount} 條魚：重複次數、黃金魚、排列順序都看不出答案`, () => {
      const rng = seeded(fishCount);
      const rounds = 20000;
      let correct = 0;
      let wrong = 0;
      let goldenCorrect = 0;
      let goldenWrong = 0;
      const correctByIndex = new Array(fishCount).fill(0);
      const answerGroupSize: Record<number, number> = {};
      const wrongGroupSize: Record<number, number> = {};

      for (let r = 0; r < rounds; r++) {
        const wave = buildFishWave(ANSWER, DISTRACTORS, fishCount, rng);
        expect(wave).toHaveLength(fishCount);
        expect(wave.some((f) => f.isCorrect)).toBe(true);

        const counts = new Map<number, number>();
        wave.forEach((f, i) => {
          expect(f.isCorrect).toBe(f.value === ANSWER);
          counts.set(f.value, (counts.get(f.value) ?? 0) + 1);
          if (f.isCorrect) {
            correct++;
            correctByIndex[i]++;
            if (f.kind === 'golden') goldenCorrect++;
          } else {
            wrong++;
            if (f.kind === 'golden') goldenWrong++;
          }
        });
        counts.forEach((n, value) => {
          const target = value === ANSWER ? answerGroupSize : wrongGroupSize;
          target[n] = (target[n] ?? 0) + 1;
        });
      }

      // 黃金魚比例：對錯一樣
      expect(Math.abs(goldenCorrect / correct - goldenWrong / wrong)).toBeLessThan(0.02);
      // 正確的魚平均分布在每個出生位置
      correctByIndex.forEach((n) => expect(Math.abs(n / correct - 1 / fishCount)).toBeLessThan(0.02));
      // 每種重複次數裡，答案占的比例都等於「1 / 組數」
      const groups = Math.ceil(fishCount / 2);
      Object.keys(wrongGroupSize).forEach((key) => {
        const size = Number(key);
        const share = answerGroupSize[size] / (answerGroupSize[size] + wrongGroupSize[size]);
        expect(Math.abs(share - 1 / groups)).toBeLessThan(0.02);
      });
    });
  }
});
