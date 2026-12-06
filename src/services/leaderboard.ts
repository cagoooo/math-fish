import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  addDoc,
  collection,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import type { CharacterId } from '../data/characters';
import type { GradePreset } from '../engine/mathGenerator';
import type { GameMode } from '../game/FishPondEngine';
import { maskName } from '../utils/maskName';

export interface LeaderboardEntry {
  id: string;
  maskedName: string;
  score: number;
  accuracyPercent: number;
  maxCombo: number;
  mode: GameMode;
  gradePreset: GradePreset;
  characterId: CharacterId;
  createdAtMs: number;
  source: 'cloud' | 'local';
}

export interface SubmitScoreInput {
  rawPlayerName: string;
  score: number;
  accuracyPercent: number;
  maxCombo: number;
  mode: GameMode;
  gradePreset: GradePreset;
  characterId: CharacterId;
}

const LOCAL_STORAGE_KEY = 'math_fish_leaderboard_v1';
const FIREBASE_APP_NAME = 'math-fish';
const FIREBASE_DATABASE_ID = import.meta.env.VITE_FIREBASE_DATABASE_ID || 'math-fish';
const COLLECTION_NAME = 'math_fish_scores';

let cachedDb: Firestore | null | undefined;

function getFirebaseConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId,
  };
}

function getDb(): Firestore | null {
  if (cachedDb !== undefined) return cachedDb;
  const config = getFirebaseConfig();
  if (!config) {
    cachedDb = null;
    return null;
  }
  try {
    const existing = getApps().find((a) => a.name === FIREBASE_APP_NAME);
    const app: FirebaseApp = existing ?? initializeApp(config, FIREBASE_APP_NAME);
    cachedDb = getFirestore(app, FIREBASE_DATABASE_ID);
    return cachedDb;
  } catch {
    cachedDb = null;
    return null;
  }
}

export function isCloudLeaderboardEnabled(): boolean {
  return getDb() !== null;
}

function readLocalScores(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed)
      ? parsed.map((e) => ({
          ...e,
          maskedName: maskName(e.maskedName),
          source: 'local',
        }))
      : [];
  } catch {
    return [];
  }
}

function saveLocalScore(entry: LeaderboardEntry): void {
  try {
    const list = readLocalScores();
    const next = [entry, ...list]
      .sort((a, b) => b.score - a.score || b.accuracyPercent - a.accuracyPercent)
      .slice(0, 50);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchLeaderboard(maxItems = 25): Promise<{
  entries: LeaderboardEntry[];
  source: 'cloud' | 'local';
}> {
  const db = getDb();
  if (db) {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        orderBy('score', 'desc'),
        limit(maxItems),
      );
      const snap = await getDocs(q);
      const entries: LeaderboardEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          // Double-layer masking on display
          maskedName: maskName(String(d.maskedName ?? '')),
          score: Number(d.score ?? 0),
          accuracyPercent: Number(d.accuracyPercent ?? 0),
          maxCombo: Number(d.maxCombo ?? 0),
          mode: d.mode === 'duel' ? 'duel' : 'ai',
          gradePreset: (['low', 'mid', 'high', 'custom'].includes(d.gradePreset)
            ? d.gradePreset
            : 'mid') as GradePreset,
          characterId: (d.characterId || 'fish-captain') as CharacterId,
          createdAtMs:
            typeof d.createdAt?.toMillis === 'function'
              ? d.createdAt.toMillis()
              : Number(d.createdAtMs ?? Date.now()),
          source: 'cloud',
        };
      });
      return { entries, source: 'cloud' };
    } catch {
      // Fallback smoothly to local leaderboard when offline or rules unavailable
    }
  }
  const local = readLocalScores().slice(0, maxItems);
  return { entries: local, source: 'local' };
}

export async function submitLeaderboardScore(input: SubmitScoreInput): Promise<LeaderboardEntry> {
  // Data-layer de-identification: NEVER send raw full name or seat number to Firestore
  const safeMaskedName = maskName(input.rawPlayerName);
  const safeScore = Math.max(0, Math.min(999999, Math.round(input.score)));
  const safeAccuracy = Math.max(0, Math.min(100, Math.round(input.accuracyPercent)));
  const safeCombo = Math.max(0, Math.min(999, Math.round(input.maxCombo)));
  const nowMs = Date.now();

  const localEntry: LeaderboardEntry = {
    id: `local_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    maskedName: safeMaskedName,
    score: safeScore,
    accuracyPercent: safeAccuracy,
    maxCombo: safeCombo,
    mode: input.mode,
    gradePreset: input.gradePreset,
    characterId: input.characterId,
    createdAtMs: nowMs,
    source: 'local',
  };
  saveLocalScore(localEntry);

  const db = getDb();
  if (db) {
    try {
      const ref = await addDoc(collection(db, COLLECTION_NAME), {
        maskedName: safeMaskedName,
        score: safeScore,
        accuracyPercent: safeAccuracy,
        maxCombo: safeCombo,
        mode: input.mode,
        gradePreset: input.gradePreset,
        characterId: input.characterId,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
      return { ...localEntry, id: ref.id, source: 'cloud' };
    } catch {
      return localEntry;
    }
  }
  return localEntry;
}
