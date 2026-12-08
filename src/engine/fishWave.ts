/**
 * 每一波答案魚的組成。原則：不用算算式的話，畫面上任何線索都不能透露哪個數字是答案。
 * - 數字重複次數：錯誤數字也成對出現，答案落在哪一組是平均抽的
 * - 黃金魚、魚的外型：和對錯無關
 * - 出生位置、招牌高度：回傳順序已打亂
 */
export interface FishWaveSlot {
  value: number;
  isCorrect: boolean;
  kind: 'ryukin' | 'ranchu' | 'golden';
}

export const GOLDEN_CHANCE = 0.3;

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildFishWave(
  answer: number,
  distractors: number[],
  fishCount: number,
  rng: () => number = Math.random,
): FishWaveSlot[] {
  const groupCount = Math.ceil(fishCount / 2);
  const wrong = shuffle(
    distractors.filter((d) => d !== answer),
    rng,
  ).slice(0, groupCount - 1);

  // 奇數條魚時最後一組只有 1 條，答案也可能抽到那一組
  const values = [...wrong];
  values.splice(Math.floor(rng() * groupCount), 0, answer);

  const slots: FishWaveSlot[] = Array.from({ length: fishCount }, (_, i) => {
    const value = values[Math.floor(i / 2) % values.length];
    const kind = rng() < GOLDEN_CHANCE ? 'golden' : rng() < 0.5 ? 'ryukin' : 'ranchu';
    return { value, isCorrect: value === answer, kind };
  });

  return shuffle(slots, rng);
}
