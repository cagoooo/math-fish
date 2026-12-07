import type { CharacterId } from '../data/characters';
import type { DuelQuestionRule } from '../engine/dualRules';
import type { MathConfig } from '../engine/mathGenerator';
import type { AiDifficulty, GameMode } from '../game/FishPondEngine';
import { maskName } from './maskName';

const PREFS_KEY = 'math_fish_lobby_prefs_v1';
const AUDIO_KEY = 'math_fish_audio_prefs_v1';
const PB_KEY = 'math_fish_personal_best_v1';
const ALIAS_KEY = 'math_fish_last_alias_v1';

export interface SavedLobbyPrefs {
  mode?: GameMode;
  duelRule?: DuelQuestionRule;
  aiDifficulty?: AiDifficulty;
  p1CharId?: CharacterId;
  p2CharId?: CharacterId;
  mathConfig?: MathConfig;
}

export interface SavedAudioPrefs {
  muted: boolean;
  bgmEnabled: boolean;
}

export function loadLobbyPrefs(): SavedLobbyPrefs | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLobbyPrefs;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLobbyPrefs(prefs: SavedLobbyPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadAudioPrefs(): SavedAudioPrefs {
  try {
    const raw = localStorage.getItem(AUDIO_KEY);
    if (!raw) return { muted: false, bgmEnabled: true };
    const parsed = JSON.parse(raw) as Partial<SavedAudioPrefs>;
    return {
      muted: Boolean(parsed.muted),
      bgmEnabled: parsed.bgmEnabled === undefined ? true : Boolean(parsed.bgmEnabled),
    };
  } catch {
    return { muted: false, bgmEnabled: true };
  }
}

export function saveAudioPrefs(prefs: SavedAudioPrefs): void {
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function getPersonalBest(): number {
  try {
    const n = Number(localStorage.getItem(PB_KEY) || '0');
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function recordScorePersonalBest(score: number): {
  isNewRecord: boolean;
  previousBest: number;
  currentBest: number;
} {
  const prev = getPersonalBest();
  const safeScore = Math.max(0, Math.round(score));
  const isNewRecord = safeScore > 0 && safeScore > prev;
  const currentBest = isNewRecord ? safeScore : prev;
  if (isNewRecord) {
    try {
      localStorage.setItem(PB_KEY, String(currentBest));
    } catch {
      // Ignore storage errors
    }
  }
  return { isNewRecord, previousBest: prev, currentBest };
}

/**
 * 僅保存「已去識別化」的選手代稱提示，兼顧連玩便利性與教室共用平板隱私安全。
 */
export function loadLastMaskedAlias(): string {
  try {
    return localStorage.getItem(ALIAS_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastMaskedAlias(rawName: string): string {
  const masked = maskName(rawName);
  try {
    localStorage.setItem(ALIAS_KEY, masked);
  } catch {
    // Ignore storage errors
  }
  return masked;
}
