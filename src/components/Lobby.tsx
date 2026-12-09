import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Clock,
  Eye,
  Play,
  QrCode,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, getCharacterById, type CharacterId } from '../data/characters';
import {
  DEFAULT_PRESETS,
  type GradePreset,
  type MathConfig,
  type MathOperationsConfig,
} from '../engine/mathGenerator';
import type { AiDifficulty, GameMode } from '../game/FishPondEngine';
import type { DuelQuestionRule } from '../engine/dualRules';
import type { CharacterPreview3D } from '../game/CharacterPreview3D';
import { CharacterAvatar } from './CharacterAvatar';
import { soundEngine } from '../audio/soundEngine';
import { pickReaction, reactionHoldSec, type CharMood } from '../data/characterReactions';

interface LobbyProps {
  mode: GameMode;
  onModeChange: (m: GameMode) => void;
  duelRule: DuelQuestionRule;
  onDuelRuleChange: (r: DuelQuestionRule) => void;
  aiDifficulty: AiDifficulty;
  onAiDifficultyChange: (d: AiDifficulty) => void;
  p1CharId: CharacterId;
  onP1CharChange: (id: CharacterId) => void;
  p2CharId: CharacterId;
  onP2CharChange: (id: CharacterId) => void;
  mathConfig: MathConfig;
  onMathConfigChange: (cfg: MathConfig) => void;
  onStartGame: () => void;
  onOpenGallery: (charId?: CharacterId) => void;
  onOpenLeaderboard: () => void;
  onOpenHowTo: () => void;
  onOpenShareAssignment: () => void;
  assignmentSummary: string | null;
  onDismissAssignment: () => void;
}

const OP_ITEMS: Array<{ key: keyof MathOperationsConfig; label: string; symbol: string }> = [
  { key: 'add', label: '加法', symbol: '＋' },
  { key: 'sub', label: '減法', symbol: '−' },
  { key: 'mul', label: '乘法', symbol: '×' },
  { key: 'div', label: '除法', symbol: '÷' },
  { key: 'timesTable', label: '乘法表', symbol: '9×9' },
  { key: 'equation', label: '簡易方程', symbol: 'x=?' },
];

const MAX_NUMBERS = [10, 20, 50, 100, 500, 1000];
const DURATION_OPTIONS = [60, 90, 120];
const TABLES = [2, 3, 4, 5, 6, 7, 8, 9];

export const Lobby: React.FC<LobbyProps> = ({
  mode,
  onModeChange,
  duelRule,
  onDuelRuleChange,
  aiDifficulty,
  onAiDifficultyChange,
  p1CharId,
  onP1CharChange,
  p2CharId,
  onP2CharChange,
  mathConfig,
  onMathConfigChange,
  onStartGame,
  onOpenGallery,
  onOpenLeaderboard,
  onOpenHowTo,
  onOpenShareAssignment,
  assignmentSummary,
  onDismissAssignment,
}) => {
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewEngineRef = useRef<CharacterPreview3D | null>(null);
  const p1Char = getCharacterById(p1CharId);
  const p2Char = getCharacterById(p2CharId);

  // 選角時角色會打招呼：P1 的話跳在 3D 模型上方，P2 / AI 的話出現在選角列下方
  const [p1Speech, setP1Speech] = useState<CharMood | null>(null);
  const [p2Speech, setP2Speech] = useState<CharMood | null>(null);
  const speechTimers = useRef<{ p1?: number; p2?: number }>({});

  const sayP1 = useCallback((charId: CharacterId, kind: 'select' | 'poke') => {
    const mood = pickReaction(charId, kind);
    setP1Speech(mood);
    previewEngineRef.current?.playMotion(mood.motion);
    window.clearTimeout(speechTimers.current.p1);
    speechTimers.current.p1 = window.setTimeout(() => setP1Speech(null), reactionHoldSec(kind) * 1000);
  }, []);

  const sayP2 = (charId: CharacterId) => {
    const mood = pickReaction(charId, 'select');
    setP2Speech(mood);
    window.clearTimeout(speechTimers.current.p2);
    speechTimers.current.p2 = window.setTimeout(() => setP2Speech(null), reactionHoldSec('select') * 1000);
  };

  const p1CharIdRef = useRef(p1CharId);
  p1CharIdRef.current = p1CharId;

  useEffect(() => {
    const timers = speechTimers.current;
    return () => {
      window.clearTimeout(timers.p1);
      window.clearTimeout(timers.p2);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let engine: CharacterPreview3D | null = null;
    if (!previewContainerRef.current) return;

    void import('../game/CharacterPreview3D').then(({ CharacterPreview3D: PreviewCls }) => {
      if (!active || !previewContainerRef.current) return;
      engine = new PreviewCls(previewContainerRef.current);
      previewEngineRef.current = engine;
      engine.loadCharacter(p1Char.glbPath);
      engine.onPoke = () => sayP1(p1CharIdRef.current, 'poke');
      // 進入大廳時，目前選的角色先打聲招呼
      window.setTimeout(() => {
        if (active) sayP1(p1CharIdRef.current, 'select');
      }, 900);
    });

    return () => {
      active = false;
      engine?.dispose();
      previewEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    previewEngineRef.current?.loadCharacter(p1Char.glbPath);
  }, [p1Char.glbPath]);

  const applyPreset = (preset: Exclude<GradePreset, 'custom'>) => {
    soundEngine.playClick();
    onMathConfigChange({
      ...DEFAULT_PRESETS[preset],
      durationSec: mathConfig.durationSec,
    });
  };

  const toggleOp = (key: keyof MathOperationsConfig) => {
    const nextOps = { ...mathConfig.operations, [key]: !mathConfig.operations[key] };
    // Ensure at least one operation remains checked
    if (!Object.values(nextOps).some(Boolean)) return;
    soundEngine.playClick();
    onMathConfigChange({ ...mathConfig, gradePreset: 'custom', operations: nextOps });
  };

  const toggleTable = (n: number) => {
    const exists = mathConfig.timesTables.includes(n);
    const next = exists
      ? mathConfig.timesTables.filter((t) => t !== n)
      : [...mathConfig.timesTables, n].sort((a, b) => a - b);
    if (next.length === 0) return;
    onMathConfigChange({ ...mathConfig, gradePreset: 'custom', timesTables: next });
  };

  return (
    <div className="lobby-shell">
      <div className="lobby-bg" style={{ backgroundImage: 'url(./assets/nightmarket-bg.jpg)' }} />
      <div className="lobby-vignette" />

      <div className="lobby-content">
        {/* Hero Header */}
        <header className="hero-banner">
          <div className="hero-top-row">
            <div className="school-pill">
              <img src="./assets/smes-logo.png" alt="石門國小小徽章" width={26} height={26} />
              <span>桃園市龍潭區石門國民小學・鱻魚特色學園</span>
            </div>
            <div className="hero-quick-actions">
              <button type="button" className="ghost-btn" onClick={onOpenHowTo}>
                <BookOpen size={16} /> 玩法說明
              </button>
              <button type="button" className="ghost-btn" onClick={() => onOpenGallery(p1CharId)}>
                <Eye size={16} /> AI 三視圖與道具
              </button>
              <button type="button" className="ghost-btn" onClick={onOpenShareAssignment}>
                <QrCode size={16} /> 派題連結 / QR
              </button>
              <button type="button" className="ghost-btn ghost-btn--gold" onClick={onOpenLeaderboard}>
                <Trophy size={16} /> 英雄榜
              </button>
            </div>
          </div>

          {assignmentSummary && (
            <div className="assign-banner" role="status">
              <div className="assign-banner-text">
                <strong>📌 已載入老師派發的練習任務：</strong>
                <span>{assignmentSummary}</span>
              </div>
              <button
                type="button"
                className="assign-banner-close"
                onClick={onDismissAssignment}
                aria-label="關閉派題提示"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <h1 className="hero-title">
            <span className="hero-title__sub">🏮 石門夜市撈金魚 3D 數學競技場</span>
            數學 × 活魚大作戰
          </h1>
          <p className="hero-lead">
            操控 3D 紙網搶撈正確答案活魚！支援單人挑戰 AI 與同機雙人即時 PK，
            一邊逛石門夜市、一邊練就閃電心算力。
          </p>
        </header>

        {/* Main Two-Column Setup Grid */}
        <main className="lobby-grid">
          {/* Left Panel: Mode + 3D Character Stage */}
          <section className="glass-card">
            <div className="section-head">
              <h2>
                <Swords size={20} /> 1. 選擇對戰模式與 3D 角色
              </h2>
              <span className="tech-tag">Blender 5.3 GLB × Three.js</span>
            </div>

            <div className="mode-switch">
              <button
                type="button"
                className={`mode-btn ${mode === 'ai' ? 'is-active' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  onModeChange('ai');
                }}
              >
                <Bot size={20} />
                <div>
                  <strong>單人挑戰 AI</strong>
                  <small>滑鼠 / 觸控 / 鍵盤皆可玩</small>
                </div>
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === 'duel' ? 'is-active' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  onModeChange('duel');
                }}
              >
                <Users size={20} />
                <div>
                  <strong>雙人雙池即時對戰</strong>
                  <small>大觸屏左／右雙魚池零撞手，手機可上下翻轉</small>
                </div>
              </button>
            </div>

            {mode === 'duel' && (
              <div className="sub-row">
                <span className="sub-label">雙池出題節奏：</span>
                <div className="seg-group">
                  <button
                    type="button"
                    className={`seg-btn ${duelRule === 'independent' ? 'is-active' : ''}`}
                    onClick={() => onDuelRuleChange('independent')}
                  >
                    🎯 各自衝分（推薦・4連擊送浪花加速）
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${duelRule === 'race' ? 'is-active' : ''}`}
                    onClick={() => onDuelRuleChange('race')}
                  >
                    ⚡ 同題搶答（雙池同步競速）
                  </button>
                </div>
              </div>
            )}

            {mode === 'ai' && (
              <div className="sub-row">
                <span className="sub-label">AI 對手強度：</span>
                <div className="seg-group">
                  {(
                    [
                      ['easy', '🐣 新手 AI'],
                      ['normal', '🦊 進階 AI'],
                      ['hard', '⚡ 神算大師 AI'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`seg-btn ${aiDifficulty === val ? 'is-active' : ''}`}
                      onClick={() => onAiDifficultyChange(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3D Interactive Preview + P1 Info */}
            <div className="char-stage-wrap">
              <div className="char-3d-box">
                <div className="char-speech-slot">
                  {p1Speech && (
                    <div
                      key={p1Speech.id}
                      className="char-speech"
                      style={{ '--speech-accent': p1Char.themeColor } as React.CSSProperties}
                      role="status"
                    >
                      <span className="char-speech__emoji">{p1Speech.emoji}</span>
                      <span>{p1Speech.line}</span>
                    </div>
                  )}
                </div>
                <div ref={previewContainerRef} className="char-3d-canvas" />
                <span className="drag-hint">↔ 拖曳旋轉檢視 3D 模型・👆 點一下跟他互動</span>
                <button
                  type="button"
                  className="sheet-link-btn"
                  onClick={() => onOpenGallery(p1CharId)}
                >
                  <Sparkles size={14} /> 看 {p1Char.name} AI 三視圖
                </button>
              </div>

              <div className="char-selector-col">
                <div className="selector-label">
                  <span className="player-tag player-tag--p1">P1 選手</span>
                  <strong>{p1Char.name}</strong>
                  <small>{p1Char.title}</small>
                </div>
                <div className="char-cards-grid">
                  {CHARACTERS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      data-hero-p1={c.id}
                      className={`hero-tile ${p1CharId === c.id ? 'is-selected' : ''}`}
                      style={{ '--hero-accent': c.themeColor } as React.CSSProperties}
                      onClick={() => {
                        soundEngine.playClick();
                        onP1CharChange(c.id);
                        sayP1(c.id, 'select');
                      }}
                    >
                      <CharacterAvatar sheetImage={c.sheetImage} name={c.name} className="hero-tile__thumb" />
                      <div className="hero-tile__meta">
                        <strong>{c.name}</strong>
                        <span>{c.passiveTitle}</span>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="passive-banner">
                  <strong>⭐ {p1Char.passiveTitle}：</strong>
                  {p1Char.passiveDesc}
                </div>
              </div>
            </div>

            {/* Independent P2 / AI Character Selector (syncs full character data, zero placeholder!) */}
            <div className="p2-selector-box">
              <div className="selector-label">
                <span className="player-tag player-tag--p2">
                  {mode === 'duel' ? 'P2 選手（獨立選角）' : 'AI 對手角色'}
                </span>
                <strong>{p2Char.name}</strong>
                <small>・{p2Char.passiveTitle}</small>
              </div>
              {p2Speech && (
                <div
                  key={p2Speech.id}
                  className="p2-quote"
                  style={{ '--speech-accent': p2Char.themeColor } as React.CSSProperties}
                  role="status"
                >
                  <span>{p2Speech.emoji}</span>
                  <span>「{p2Speech.line}」</span>
                </div>
              )}
              <div className="p2-pills">
                {CHARACTERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-hero-p2={c.id}
                    className={`p2-chip ${p2CharId === c.id ? 'is-selected' : ''}`}
                    style={{ '--hero-accent': c.themeColor } as React.CSSProperties}
                    onClick={() => {
                      soundEngine.playClick();
                      onP2CharChange(c.id);
                      sayP2(c.id);
                    }}
                  >
                    <CharacterAvatar sheetImage={c.sheetImage} name={c.name} className="p2-chip__img" />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Right Panel: Math Difficulty & Battle Time */}
          <section className="glass-card">
            <div className="section-head">
              <h2>
                <Sliders size={20} /> 2. 自訂數學題庫與時間
              </h2>
              <span className="tech-tag">國小全齡彈性出題</span>
            </div>

            {/* One-click Grade Presets */}
            <div className="preset-row">
              {(
                [
                  ['low', '🌱 低年級', '20內加減・2/5/10乘法'],
                  ['mid', '🌿 中年級', '100內加減乘除・9×9乘法表'],
                  ['high', '🌳 高年級', '200內進階・代數 x 方程'],
                ] as const
              ).map(([key, title, desc]) => (
                <button
                  key={key}
                  type="button"
                  className={`preset-btn ${mathConfig.gradePreset === key ? 'is-active' : ''}`}
                  onClick={() => applyPreset(key)}
                >
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </button>
              ))}
            </div>

            {/* Operation Toggles */}
            <div className="config-block">
              <label className="config-title">運算題型（可複選）</label>
              <div className="op-grid">
                {OP_ITEMS.map((item) => {
                  const active = mathConfig.operations[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`op-chip ${active ? 'is-active' : ''}`}
                      onClick={() => toggleOp(item.key)}
                    >
                      <span className="op-sym">{item.symbol}</span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Times Table Specific Selector */}
            {mathConfig.operations.timesTable && (
              <div className="config-block">
                <label className="config-title">乘法表專練段數（可指定弱點段數）</label>
                <div className="table-nums">
                  {TABLES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`num-pill ${mathConfig.timesTables.includes(n) ? 'is-active' : ''}`}
                      onClick={() => toggleTable(n)}
                    >
                      {n} 的乘法
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Equation Style */}
            {mathConfig.operations.equation && (
              <div className="config-block config-inline">
                <label className="config-title">簡易方程未知數樣式</label>
                <div className="seg-group">
                  <button
                    type="button"
                    className={`seg-btn ${mathConfig.equationStyle === 'box' ? 'is-active' : ''}`}
                    onClick={() =>
                      onMathConfigChange({ ...mathConfig, gradePreset: 'custom', equationStyle: 'box' })
                    }
                  >
                    中低年級：□ + 7 = 15
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mathConfig.equationStyle === 'x' ? 'is-active' : ''}`}
                    onClick={() =>
                      onMathConfigChange({ ...mathConfig, gradePreset: 'custom', equationStyle: 'x' })
                    }
                  >
                    高年級：3x + 5 = 20
                  </button>
                </div>
              </div>
            )}

            {/* Max Number */}
            <div className="config-block">
              <label className="config-title">算式數字上限：{mathConfig.maxNumber} 以內</label>
              <div className="seg-group">
                {MAX_NUMBERS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`seg-btn ${mathConfig.maxNumber === n ? 'is-active' : ''}`}
                    onClick={() =>
                      onMathConfigChange({ ...mathConfig, gradePreset: 'custom', maxNumber: n })
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Battle Duration */}
            <div className="config-block">
              <label className="config-title">
                <Clock size={15} /> 對戰時間：{mathConfig.durationSec} 秒
              </label>
              <div className="time-row">
                <div className="seg-group">
                  {DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className={`seg-btn ${mathConfig.durationSec === sec ? 'is-active' : ''}`}
                      onClick={() => onMathConfigChange({ ...mathConfig, durationSec: sec })}
                    >
                      {sec} 秒
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={30}
                  max={240}
                  step={15}
                  value={mathConfig.durationSec}
                  aria-label="自訂對戰秒數"
                  onChange={(e) =>
                    onMathConfigChange({ ...mathConfig, durationSec: Number(e.target.value) })
                  }
                  className="time-slider"
                />
              </div>
            </div>

            {/* Start CTA */}
            <button type="button" className="cta-start-btn" onClick={onStartGame}>
              <Play size={22} fill="currentColor" />
              <span>開始石門夜市撈魚大作戰！</span>
            </button>
          </section>
        </main>
      </div>
    </div>
  );
};
