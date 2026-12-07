import { getCharacterById, type CharacterId } from '../data/characters';
import type { MathCategory } from './mathGenerator';

export interface CategoryStat {
  attempts: number;
  correct: number;
}

export interface WrongAttemptRecord {
  prompt: string;
  category: MathCategory;
  pickedValue: number;
  correctAnswer: number;
}

export interface PlayerBattleStats {
  characterId: CharacterId;
  score: number;
  combo: number;
  maxCombo: number;
  netHp: number;
  maxNetHp: number;
  goldenCaught: number;
  itemsCaught: number;
  totalAttempts: number;
  correctCount: number;
  totalReactionMs: number;
  byCategory: Partial<Record<MathCategory, CategoryStat>>;
  wrongRecords: WrongAttemptRecord[];
}

export interface AttemptPayload {
  category: MathCategory;
  correct: boolean;
  reactionMs: number;
  isGolden: boolean;
  isFever?: boolean;
  prompt?: string;
  pickedValue?: number;
  correctAnswer?: number;
}

export interface LearningDiagnostics {
  totalAttempts: number;
  correctCount: number;
  accuracyPercent: number;
  avgReactionSec: number;
  maxCombo: number;
  goldenCaught: number;
  weakestCategory: MathCategory | null;
  categoryBreakdown: Array<{
    category: MathCategory;
    attempts: number;
    correct: number;
    accuracyPercent: number;
  }>;
  wrongRecords: WrongAttemptRecord[];
}

export function createInitialPlayerStats(characterId: CharacterId): PlayerBattleStats {
  const char = getCharacterById(characterId);
  return {
    characterId,
    score: 0,
    combo: 0,
    maxCombo: 0,
    netHp: char.maxNetHp,
    maxNetHp: char.maxNetHp,
    goldenCaught: 0,
    itemsCaught: 0,
    totalAttempts: 0,
    correctCount: 0,
    totalReactionMs: 0,
    byCategory: {},
    wrongRecords: [],
  };
}

export function calculateCatchScore(params: {
  isGolden: boolean;
  comboAfterCatch: number;
  characterId: CharacterId;
  isFever?: boolean;
}): number {
  const char = getCharacterById(params.characterId);
  const base = params.isGolden ? 200 : 100;
  const tier = Math.floor(Math.max(0, params.comboAfterCatch) / char.comboStepSize);
  const comboMultiplier = Math.min(2.5, 1 + tier * 0.25);
  const goldenCharBonus = params.isGolden ? char.goldenBonusMultiplier : 1.0;
  const feverMultiplier = params.isFever ? 1.5 : 1.0;
  return Math.round(base * comboMultiplier * goldenCharBonus * feverMultiplier);
}

export function recordAttempt(
  prev: PlayerBattleStats,
  payload: AttemptPayload,
): PlayerBattleStats {
  const prevCat = prev.byCategory[payload.category] ?? { attempts: 0, correct: 0 };
  const nextCat: CategoryStat = {
    attempts: prevCat.attempts + 1,
    correct: prevCat.correct + (payload.correct ? 1 : 0),
  };

  if (payload.correct) {
    const nextCombo = prev.combo + 1;
    const gained = calculateCatchScore({
      isGolden: payload.isGolden,
      comboAfterCatch: nextCombo,
      characterId: prev.characterId,
      isFever: payload.isFever,
    });
    return {
      ...prev,
      score: prev.score + gained,
      combo: nextCombo,
      maxCombo: Math.max(prev.maxCombo, nextCombo),
      goldenCaught: prev.goldenCaught + (payload.isGolden ? 1 : 0),
      totalAttempts: prev.totalAttempts + 1,
      correctCount: prev.correctCount + 1,
      totalReactionMs: prev.totalReactionMs + Math.max(200, payload.reactionMs),
      byCategory: {
        ...prev.byCategory,
        [payload.category]: nextCat,
      },
    };
  }

  const nextWrongRecords =
    payload.prompt !== undefined &&
    payload.pickedValue !== undefined &&
    payload.correctAnswer !== undefined
      ? [
          ...prev.wrongRecords,
          {
            prompt: payload.prompt,
            category: payload.category,
            pickedValue: payload.pickedValue,
            correctAnswer: payload.correctAnswer,
          },
        ]
      : prev.wrongRecords;

  return {
    ...prev,
    score: Math.max(0, prev.score - 20),
    combo: 0,
    netHp: Math.max(0, prev.netHp - 1),
    totalAttempts: prev.totalAttempts + 1,
    totalReactionMs: prev.totalReactionMs + Math.max(200, payload.reactionMs),
    byCategory: {
      ...prev.byCategory,
      [payload.category]: nextCat,
    },
    wrongRecords: nextWrongRecords,
  };
}

export function buildDiagnostics(stats: PlayerBattleStats): LearningDiagnostics {
  const accuracyPercent =
    stats.totalAttempts > 0
      ? Math.round((stats.correctCount / stats.totalAttempts) * 100)
      : 0;
  const avgReactionSec =
    stats.totalAttempts > 0
      ? Number((stats.totalReactionMs / stats.totalAttempts / 1000).toFixed(1))
      : 0;

  const breakdown = (Object.entries(stats.byCategory) as Array<[MathCategory, CategoryStat]>)
    .filter(([, s]) => s.attempts > 0)
    .map(([category, s]) => ({
      category,
      attempts: s.attempts,
      correct: s.correct,
      accuracyPercent: Math.round((s.correct / s.attempts) * 100),
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || b.attempts - a.attempts);

  const weakest = breakdown.find((item) => item.correct < item.attempts) ?? null;

  return {
    totalAttempts: stats.totalAttempts,
    correctCount: stats.correctCount,
    accuracyPercent,
    avgReactionSec,
    maxCombo: stats.maxCombo,
    goldenCaught: stats.goldenCaught,
    weakestCategory: weakest ? weakest.category : null,
    categoryBreakdown: breakdown,
    wrongRecords: stats.wrongRecords ?? [],
  };
}
