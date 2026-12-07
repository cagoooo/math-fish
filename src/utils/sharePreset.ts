import type { DuelQuestionRule } from '../engine/dualRules';
import {
  CATEGORY_LABELS,
  DEFAULT_PRESETS,
  type GradePreset,
  type MathCategory,
  type MathConfig,
} from '../engine/mathGenerator';
import type { GameMode } from '../game/FishPondEngine';

export interface ParsedAssignment {
  mode: GameMode;
  duelRule: DuelQuestionRule;
  mathConfig: MathConfig;
}

const OP_KEYS: MathCategory[] = ['add', 'sub', 'mul', 'div', 'timesTable', 'equation'];

export function buildAssignmentShareUrl(
  baseHref: string,
  params: {
    mode: GameMode;
    duelRule: DuelQuestionRule;
    mathConfig: MathConfig;
  },
): string {
  const url = new URL(baseHref);
  // Remove transient flags before generating clean classroom link
  url.searchParams.delete('swdemo');
  url.searchParams.delete('__sw_refresh');
  url.searchParams.delete('v');

  const enabledOps = OP_KEYS.filter((k) => params.mathConfig.operations[k]);
  url.searchParams.set('assign', '1');
  url.searchParams.set('mode', params.mode);
  if (params.mode === 'duel') {
    url.searchParams.set('rule', params.duelRule);
  } else {
    url.searchParams.delete('rule');
  }
  url.searchParams.set('preset', params.mathConfig.gradePreset);
  url.searchParams.set('ops', enabledOps.length > 0 ? enabledOps.join(',') : 'add');
  url.searchParams.set('max', String(params.mathConfig.maxNumber));
  url.searchParams.set('tables', params.mathConfig.timesTables.join(',') || '2,5,10');
  url.searchParams.set('eq', params.mathConfig.equationStyle);
  url.searchParams.set('dur', String(params.mathConfig.durationSec));
  return url.toString();
}

export function parseAssignmentFromSearch(search: string): ParsedAssignment | null {
  const sp = new URLSearchParams(search);
  if (sp.get('assign') !== '1') return null;

  const rawPreset = sp.get('preset');
  const gradePreset: GradePreset =
    rawPreset === 'low' || rawPreset === 'mid' || rawPreset === 'high' || rawPreset === 'custom'
      ? rawPreset
      : 'custom';

  const base =
    gradePreset === 'low' || gradePreset === 'mid' || gradePreset === 'high'
      ? DEFAULT_PRESETS[gradePreset]
      : DEFAULT_PRESETS.mid;

  const opsParam = sp.get('ops');
  const parsedOps = { ...base.operations };
  if (opsParam) {
    const picked = new Set(opsParam.split(',').map((s) => s.trim()));
    for (const k of OP_KEYS) {
      parsedOps[k] = picked.has(k);
    }
    if (!Object.values(parsedOps).some(Boolean)) {
      parsedOps.add = true;
    }
  }

  const maxRaw = Number(sp.get('max'));
  const maxNumber =
    Number.isFinite(maxRaw) && maxRaw >= 10 && maxRaw <= 1000
      ? Math.round(maxRaw)
      : base.maxNumber;

  const tablesRaw = sp.get('tables');
  let timesTables = base.timesTables;
  if (tablesRaw) {
    const valid = tablesRaw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 2 && n <= 10);
    if (valid.length > 0) {
      timesTables = Array.from(new Set(valid)).sort((a, b) => a - b);
    }
  }

  const eqParam = sp.get('eq');
  const equationStyle = eqParam === 'x' ? 'x' : eqParam === 'box' ? 'box' : base.equationStyle;

  const durRaw = Number(sp.get('dur'));
  const durationSec =
    Number.isFinite(durRaw) && durRaw >= 30 && durRaw <= 300
      ? Math.round(durRaw)
      : base.durationSec;

  const mode: GameMode = sp.get('mode') === 'duel' ? 'duel' : 'ai';
  const duelRule: DuelQuestionRule = sp.get('rule') === 'race' ? 'race' : 'independent';

  return {
    mode,
    duelRule,
    mathConfig: {
      gradePreset,
      operations: parsedOps,
      maxNumber,
      timesTables,
      equationStyle,
      durationSec,
    },
  };
}

export function describeMathConfig(params: {
  mode: GameMode;
  duelRule: DuelQuestionRule;
  mathConfig: MathConfig;
}): string {
  const ops = OP_KEYS.filter((k) => params.mathConfig.operations[k]).map((k) => CATEGORY_LABELS[k]);
  const modeLabel =
    params.mode === 'duel'
      ? params.duelRule === 'race'
        ? '雙人雙池・同題搶答'
        : '雙人雙池・各自衝分'
      : '單人挑戰 AI';
  return `${modeLabel}｜${ops.join('、') || '加法'}（${params.mathConfig.maxNumber} 以內・${params.mathConfig.durationSec} 秒）`;
}
