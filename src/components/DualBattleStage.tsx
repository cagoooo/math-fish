import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Home,
  Music,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Snowflake,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { getCharacterById, type CharacterId } from '../data/characters';
import {
  CATEGORY_LABELS,
  generateMathQuestion,
  type MathConfig,
} from '../engine/mathGenerator';
import {
  resolveNextQuestionTargets,
  type DuelQuestionRule,
} from '../engine/dualRules';
import type { BattleSnapshot } from '../game/FishPondEngine';
import {
  DualSinglePondEngine,
  type DualPondState,
} from '../game/DualSinglePondEngine';
import { soundEngine } from '../audio/soundEngine';
import { NO_BUFFS } from '../engine/powerUps';
import { ReactiveAvatar } from './ReactiveAvatar';

interface DualBattleStageProps {
  duelRule: DuelQuestionRule;
  mathConfig: MathConfig;
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  onFinish: (finalSnapshot: BattleSnapshot) => void;
  onExitToLobby: () => void;
  onRestart: () => void;
}

export const DualBattleStage: React.FC<DualBattleStageProps> = ({
  duelRule,
  mathConfig,
  p1CharId,
  p2CharId,
  onFinish,
  onExitToLobby,
  onRestart,
}) => {
  const p1HostRef = useRef<HTMLDivElement | null>(null);
  const p2HostRef = useRef<HTMLDivElement | null>(null);
  const p1EngineRef = useRef<DualSinglePondEngine | null>(null);
  const p2EngineRef = useRef<DualSinglePondEngine | null>(null);

  const [p1State, setP1State] = useState<DualPondState | null>(null);
  const [p2State, setP2State] = useState<DualPondState | null>(null);
  const [timeLeftSec, setTimeLeftSec] = useState(() => Math.max(30, mathConfig.durationSec || 90));
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [bgmTrack, setBgmTrack] = useState(() => soundEngine.getCurrentBgmTrack());
  const [flipP2Tabletop, setFlipP2Tabletop] = useState(false);
  const [countdownText, setCountdownText] = useState<string | null>('準備魚池中...');

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setMuted(soundEngine.isMuted());
      setBgmTrack(soundEngine.getCurrentBgmTrack());
    });
  }, []);

  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const timeLeftRef = useRef(Math.max(30, mathConfig.durationSec || 90));

  const p1Char = getCharacterById(p1CharId);
  const p2Char = getCharacterById(p2CharId);

  useEffect(() => {
    if (!p1HostRef.current || !p2HostRef.current) return;

    const firstQ1 = generateMathQuestion(mathConfig);
    const firstQ2 = duelRule === 'race' ? firstQ1 : generateMathQuestion(mathConfig);

    const handleCorrect = (scoringPlayer: 1 | 2, triggerWaveRush: boolean) => {
      if (finishedRef.current) return;
      const targets = resolveNextQuestionTargets(duelRule, scoringPlayer);
      if (duelRule === 'race') {
        const sharedNext = generateMathQuestion(mathConfig);
        p1EngineRef.current?.setQuestion(sharedNext);
        p2EngineRef.current?.setQuestion(sharedNext);
      } else {
        for (const t of targets) {
          const nextQ = generateMathQuestion(mathConfig);
          if (t === 1) p1EngineRef.current?.setQuestion(nextQ);
          else p2EngineRef.current?.setQuestion(nextQ);
        }
      }

      const rivalEngine = scoringPlayer === 1 ? p2EngineRef.current : p1EngineRef.current;
      if (triggerWaveRush) {
        rivalEngine?.triggerWaveRush(4.0);
      } else if (Math.random() < 0.4) {
        rivalEngine?.reactTo('rival');
      }
    };

    const handleWrong = (wrongPlayer: 1 | 2) => {
      if (finishedRef.current || Math.random() > 0.4) return;
      (wrongPlayer === 1 ? p2EngineRef.current : p1EngineRef.current)?.reactTo('taunt');
    };

    // 加時沙漏：兩邊共用的倒數時間增加
    const handleTimeBonus = (sec: number) => {
      timeLeftRef.current += sec;
      lastWholeSec = Math.ceil(timeLeftRef.current);
      setTimeLeftSec(timeLeftRef.current);
    };

    // 浪花道具：衝向對手的魚池
    const handleRushAttack = (fromPlayer: 1 | 2, sec: number) => {
      const target = fromPlayer === 1 ? p2EngineRef.current : p1EngineRef.current;
      target?.triggerWaveRush(sec, '🌊 對手的大浪花！魚群暴衝 ' + Math.round(sec) + ' 秒！');
    };

    const e1 = new DualSinglePondEngine({
      container: p1HostRef.current,
      player: 1,
      characterId: p1CharId,
      initialQuestion: firstQ1,
      onStateChange: (s) => setP1State(s),
      onCorrectCatch: handleCorrect,
      onWrongCatch: handleWrong,
      onTimeBonus: handleTimeBonus,
      onRushAttack: handleRushAttack,
      getRivalNetFull: () => {
        const st = p2EngineRef.current?.getStats();
        return !st || st.netHp >= st.maxNetHp;
      },
    });
    const e2 = new DualSinglePondEngine({
      container: p2HostRef.current,
      player: 2,
      characterId: p2CharId,
      initialQuestion: firstQ2,
      onStateChange: (s) => setP2State(s),
      onCorrectCatch: handleCorrect,
      onWrongCatch: handleWrong,
      onTimeBonus: handleTimeBonus,
      onRushAttack: handleRushAttack,
      getRivalNetFull: () => {
        const st = p1EngineRef.current?.getStats();
        return !st || st.netHp >= st.maxNetHp;
      },
    });

    p1EngineRef.current = e1;
    p2EngineRef.current = e2;
    pausedRef.current = false;
    finishedRef.current = false;
    timeLeftRef.current = Math.max(30, mathConfig.durationSec || 90);
    setTimeLeftSec(timeLeftRef.current);

    let lastTickMs = performance.now();
    let lastWholeSec = Math.ceil(timeLeftRef.current);
    let feverCalled = false;
    let waitElapsed = 0;
    let cdElapsed = 0;
    let cdActive = true;
    let cdLastLabel: string | null = '準備魚池中...';
    setCountdownText('準備魚池中...');

    const getCdLabel = (sec: number) => {
      if (sec < 0.7) return '3';
      if (sec < 1.4) return '2';
      if (sec < 2.1) return '1';
      return '開撈！';
    };

    const timerId = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - lastTickMs) / 1000;
      lastTickMs = now;
      if (pausedRef.current || finishedRef.current) return;

      if (cdActive) {
        const ready = (e1.isAssetsReady() && e2.isAssetsReady()) || waitElapsed >= 2.2;
        if (!ready) {
          waitElapsed += dt;
          return;
        }
        cdElapsed += dt;
        const label = getCdLabel(cdElapsed);
        if (label !== cdLastLabel) {
          cdLastLabel = label;
          setCountdownText(label);
          if (label === '3' || label === '2' || label === '1') {
            soundEngine.playTick(label === '1');
          } else if (label === '開撈！') {
            soundEngine.playPowerUp();
          }
        }
        if (cdElapsed >= 2.6) {
          cdActive = false;
          setCountdownText(null);
          e1.setCountdownHold(false);
          e2.setCountdownHold(false);
          e1.announceStart();
          e2.announceStart();
        }
        return;
      }

      timeLeftRef.current = Math.max(0, timeLeftRef.current - dt);
      const isFeverNow = timeLeftRef.current <= 10 && timeLeftRef.current > 0;
      e1.setFever(isFeverNow);
      e2.setFever(isFeverNow);
      if (isFeverNow && !feverCalled) {
        feverCalled = true;
        e1.announceFever();
        e2.announceFever();
      } else if (!isFeverNow && timeLeftRef.current > 12) {
        feverCalled = false;
      }
      const whole = Math.ceil(timeLeftRef.current);
      if (whole < lastWholeSec) {
        lastWholeSec = whole;
        if (whole <= 10 && whole > 0) soundEngine.playTick(whole <= 5);
      }
      setTimeLeftSec(timeLeftRef.current);

      if (timeLeftRef.current <= 0) {
        finishedRef.current = true;
        setFinished(true);
        e1.setFever(false);
        e2.setFever(false);
        e1.setFinished();
        e2.setFinished();
        soundEngine.playVictory();
        onFinish({
          timeLeftSec: 0,
          question: e1.getQuestion(),
          p1: e1.getStats(),
          p2: e2.getStats(),
          p1CooldownSec: 0,
          p2CooldownSec: 0,
          freezeRemainingSec: 0,
          feedbacks: [],
          paused: false,
          finished: true,
          countdownText: null,
          isFever: false,
          rushRemainingSec: 0,
          p1Mood: null,
          p2Mood: null,
          p1Buffs: NO_BUFFS,
          p2Buffs: NO_BUFFS,
        });
      }
    }, 100);

    return () => {
      window.clearInterval(timerId);
      e1.dispose();
      e2.dispose();
      p1EngineRef.current = null;
      p2EngineRef.current = null;
    };
  }, [duelRule, mathConfig, p1CharId, p2CharId, onFinish]);

  useEffect(() => {
    p2EngineRef.current?.setRotated180(flipP2Tabletop);
  }, [flipP2Tabletop]);

  const togglePause = () => {
    if (finishedRef.current) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    p1EngineRef.current?.setPaused(next);
    p2EngineRef.current?.setPaused(next);
  };

  const toggleMute = () => {
    setMuted(soundEngine.toggleMute());
  };

  const nextRandomBgm = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    setBgmTrack(soundEngine.startRandomBgm());
  };

  const formatTime = (sec: number) => {
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const renderHearts = (hp: number, maxHp: number) =>
    Array.from({ length: maxHp }, (_, i) => (
      <span key={i} className={`net-pip ${i < hp ? 'is-full' : 'is-broken'}`} title="紙網耐力" />
    ));

  const renderPane = (
    player: 1 | 2,
    state: DualPondState | null,
    charDef: ReturnType<typeof getCharacterById>,
    hostRef: React.RefObject<HTMLDivElement | null>,
    flipped: boolean,
  ) => (
    <section
      className={`dual-pane dual-pane--p${player} ${flipped ? 'is-flipped-180' : ''} ${
        state && state.waveRushRemainingSec > 0 ? 'is-wave-rushed' : ''
      }`}
      style={{ '--p-color': charDef.themeColor } as React.CSSProperties}
    >
      {/* Dedicated 3D WebGL Pond for this player */}
      <div ref={hostRef} className="dual-pond-host" />

      {/* Dedicated Player Top HUD + Lantern Equation */}
      {state && (
        <div className="dual-pane-overlay">
          <div className="dual-pane-header">
            <div className="dual-player-chip">
              <ReactiveAvatar sheetImage={charDef.sheetImage} name={charDef.name} className="dual-avatar" mood={state.mood} />
              <div className="dual-player-meta">
                <div className="hud-name-row">
                  <span className={`hud-tag ${player === 2 ? 'hud-tag--p2' : ''}`}>P{player}</span>
                  <strong className="hud-char-name">{charDef.name}</strong>
                  {state.stats.combo >= 2 && (
                    <span className="combo-pill">
                      <Flame size={12} /> {state.stats.combo}x
                    </span>
                  )}
                </div>
                <div className="hud-score-row">
                  <span className="hud-score">{state.stats.score}</span>
                  <div className="net-hp-bar">
                    {state.cooldownSec > 0 ? (
                      <span className="cooldown-text">換網 {state.cooldownSec.toFixed(1)}s</span>
                    ) : (
                      renderHearts(state.stats.netHp, state.stats.maxNetHp)
                    )}
                  </div>
                </div>
                {(state.buffs.doubleSec > 0 || state.buffs.shield) && (
                  <div className="buff-row">
                    {state.buffs.doubleSec > 0 && (
                      <span className="buff-pill buff-pill--double">✨ ×2 {Math.ceil(state.buffs.doubleSec)}s</span>
                    )}
                    {state.buffs.shield && <span className="buff-pill buff-pill--shield">🛡️ 護盾</span>}
                  </div>
                )}
              </div>
            </div>

            <div className={`dual-lantern ${timeLeftSec <= 10 ? 'is-urgent' : ''}`}>
              <div className="dual-lantern-meta">
                <span className="q-cat-pill">{CATEGORY_LABELS[state.question.category]}</span>
                {state.freezeRemainingSec > 0 && (
                  <span className="freeze-pill">
                    <Snowflake size={12} /> {state.freezeRemainingSec.toFixed(1)}s
                  </span>
                )}
                {state.waveRushRemainingSec > 0 && (
                  <span className="wave-pill">
                    <Waves size={12} /> 加速 {state.waveRushRemainingSec.toFixed(1)}s
                  </span>
                )}
              </div>
              <div className="dual-question-text">{state.question.prompt}</div>
            </div>
          </div>

          <div className="dual-feedback-stack">
            {state.feedbacks.map((fb) => (
              <div
                key={fb.id}
                className="fb-toast"
                style={{ borderColor: fb.color, color: fb.color }}
              >
                {fb.text}
              </div>
            ))}
          </div>

          <div className="dual-pane-foot">
            <span>
              {player === 1 ? '👆 點魚撈取｜⌨️ WASD + 空白鍵' : '👆 點魚撈取｜⌨️ 方向鍵 + Enter'}
            </span>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className="dual-battle-root">
      {/* Split Dual 3D Ponds: Side-by-Side on Whiteboard/Desktop, Top/Bottom on Portrait Phone */}
      <div className="dual-grid">
        {renderPane(1, p1State, p1Char, p1HostRef, false)}

        {/* Shimen Night Market Center Divider + Shared Timer & Controls */}
        <div className="dual-divider">
          <div className={`dual-center-timer ${timeLeftSec <= 10 ? 'is-urgent is-fever' : ''}`}>
            <span className="dual-rule-tag">
              {duelRule === 'race' ? '⚡ 同題搶答' : '🎯 各自衝分'}
            </span>
            {!countdownText && timeLeftSec <= 10 && timeLeftSec > 0 && (
              <span className="fever-badge">🔥 衝刺 ×1.5</span>
            )}
            <strong>⏱ {formatTime(timeLeftSec)}</strong>
          </div>
          <div className="dual-center-controls">
            <button
              type="button"
              className={`dual-ctrl-btn dual-flip-btn ${flipP2Tabletop ? 'is-active' : ''}`}
              onClick={() => setFlipP2Tabletop((v) => !v)}
              title="平板平放桌面對決時，旋轉上方 P2 畫面 180°"
            >
              <RotateCw size={15} /> <span>面對面</span>
            </button>
            <button
              type="button"
              className="dual-ctrl-btn"
              onClick={nextRandomBgm}
              title={bgmTrack ? `目前背景音樂：${bgmTrack.title}（點此隨機換歌）` : '隨機換 BGM'}
              aria-label="隨機切換背景音樂"
            >
              <Music size={15} />
            </button>
            <button type="button" className="dual-ctrl-btn" onClick={toggleMute} aria-label="靜音切換">
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button type="button" className="dual-ctrl-btn" onClick={togglePause} aria-label="暫停遊戲">
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          </div>
        </div>

        {renderPane(2, p2State, p2Char, p2HostRef, flipP2Tabletop)}
      </div>

      {/* Opening 3-2-1 Countdown Overlay */}
      {countdownText && !finished && (
        <div className="countdown-overlay" aria-live="polite">
          <div className={`countdown-badge ${countdownText === '開撈！' ? 'is-go' : ''}`}>
            {countdownText}
          </div>
          {countdownText !== '準備魚池中...' && (
            <p className="countdown-sub">雙池對決即將開始！各自點選正確數字魚</p>
          )}
        </div>
      )}

      {/* Hard-Freeze Pause Modal */}
      {paused && !finished && (
        <div className="modal-backdrop">
          <div className="modal-card modal-card--compact">
            <h2>⏸ 雙池對戰暫停中</h2>
            <p className="modal-sub">左右兩座石門魚池與倒數時間皆已 100% 凍結！</p>
            <div className="pause-actions">
              <button type="button" className="cta-start-btn" onClick={togglePause}>
                <Play size={18} /> 繼續對戰
              </button>
              <button type="button" className="ghost-btn ghost-btn--dark" onClick={onRestart}>
                <RotateCcw size={16} /> 重新開始這一局
              </button>
              <button type="button" className="ghost-btn ghost-btn--dark" onClick={onExitToLobby}>
                <Home size={16} /> 返回石門夜市大廳
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
