import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Gamepad2,
  Home,
  Music,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCharacterById, type CharacterId } from '../data/characters';
import { CATEGORY_LABELS, type MathConfig } from '../engine/mathGenerator';
import {
  FishPondEngine,
  type AiDifficulty,
  type BattleSnapshot,
  type GameMode,
} from '../game/FishPondEngine';
import { soundEngine } from '../audio/soundEngine';
import { ReactiveAvatar } from './ReactiveAvatar';
import type { PlayerBuffs } from '../engine/powerUps';

interface BattleStageProps {
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  mathConfig: MathConfig;
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  onFinish: (finalSnapshot: BattleSnapshot) => void;
  onExitToLobby: () => void;
  onRestart: () => void;
}

export const BattleStage: React.FC<BattleStageProps> = ({
  mode,
  aiDifficulty,
  mathConfig,
  p1CharId,
  p2CharId,
  onFinish,
  onExitToLobby,
  onRestart,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FishPondEngine | null>(null);
  const [snap, setSnap] = useState<BattleSnapshot | null>(null);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [bgmTrack, setBgmTrack] = useState(() => soundEngine.getCurrentBgmTrack());
  const [showTouchPad, setShowTouchPad] = useState(false);

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setMuted(soundEngine.isMuted());
      setBgmTrack(soundEngine.getCurrentBgmTrack());
    });
  }, []);

  const p1Char = getCharacterById(p1CharId);
  const p2Char = getCharacterById(p2CharId);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new FishPondEngine({
      container: containerRef.current,
      mode,
      aiDifficulty,
      mathConfig,
      p1CharId,
      p2CharId,
      onSnapshot: (next) => setSnap(next),
      onGameOver: (finalSnap) => onFinish(finalSnap),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [mode, aiDifficulty, mathConfig, p1CharId, p2CharId, onFinish]);

  const togglePause = () => {
    if (!engineRef.current || !snap || snap.finished) return;
    engineRef.current.setPaused(!snap.paused);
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

  const renderBuffs = (buffs: PlayerBuffs, right = false) =>
    buffs.doubleSec > 0 || buffs.shield ? (
      <div className={`buff-row ${right ? 'buff-row--right' : ''}`}>
        {buffs.doubleSec > 0 && <span className="buff-pill buff-pill--double">✨ ×2 {Math.ceil(buffs.doubleSec)}s</span>}
        {buffs.shield && <span className="buff-pill buff-pill--shield">🛡️ 護盾</span>}
      </div>
    ) : null;

  const bindPad = (player: 1 | 2, dx: number, dy: number) => ({
    onPointerDown: () => engineRef.current?.setVirtualInput(player, dx, dy),
    onPointerUp: () => engineRef.current?.setVirtualInput(player, 0, 0),
    onPointerLeave: () => engineRef.current?.setVirtualInput(player, 0, 0),
  });

  return (
    <div className="battle-root">
      {/* 3D Fullscreen Canvas Container */}
      <div ref={containerRef} className="battle-canvas-host" />

      {/* Top HUD Overlay */}
      {snap && (
        <div className="hud-layer">
          {/* Top Bar: P1 Card | Question Lantern | P2/AI Card */}
          <div className="hud-top">
            {/* P1 Status */}
            <div className="player-hud player-hud--p1" style={{ '--p-color': p1Char.themeColor } as React.CSSProperties}>
              <ReactiveAvatar sheetImage={p1Char.sheetImage} name={p1Char.name} className="hud-avatar" mood={snap.p1Mood} />
              <div className="hud-info">
                <div className="hud-name-row">
                  <span className="hud-tag">P1</span>
                  <strong className="hud-char-name">{p1Char.name}</strong>
                  {snap.p1.combo >= 2 && (
                    <span className="combo-pill">
                      <Flame size={12} /> {snap.p1.combo}x
                    </span>
                  )}
                </div>
                <div className="hud-score-row">
                  <span className="hud-score">{snap.p1.score}</span>
                  <div className="net-hp-bar">
                    {snap.p1CooldownSec > 0 ? (
                      <span className="cooldown-text">換網 {snap.p1CooldownSec.toFixed(1)}s</span>
                    ) : (
                      renderHearts(snap.p1.netHp, snap.p1.maxNetHp)
                    )}
                  </div>
                </div>
                {renderBuffs(snap.p1Buffs)}
              </div>
            </div>

            {/* Center Lantern Equation Signboard */}
            <div className={`question-lantern ${snap.timeLeftSec <= 10 ? 'is-urgent' : ''} ${snap.isFever ? 'is-fever' : ''}`}>
              <div className="lantern-meta">
                <span className="q-cat-pill">{CATEGORY_LABELS[snap.question.category]}</span>
                {snap.isFever && <span className="fever-badge">🔥 衝刺 ×1.5</span>}
                <span className="timer-pill">⏱ {formatTime(snap.timeLeftSec)}</span>
                {snap.freezeRemainingSec > 0 && (
                  <span className="freeze-pill">
                    <Snowflake size={13} /> 冰凍 {snap.freezeRemainingSec.toFixed(1)}s
                  </span>
                )}
                {snap.rushRemainingSec > 0 && snap.freezeRemainingSec <= 0 && (
                  <span className="wave-pill">🌊 暴衝 {snap.rushRemainingSec.toFixed(1)}s</span>
                )}
              </div>
              <div className="question-text">{snap.question.prompt}</div>
            </div>

            {/* P2 / AI Status */}
            <div className="player-hud player-hud--p2" style={{ '--p-color': p2Char.themeColor } as React.CSSProperties}>
              <div className="hud-info hud-info--right">
                <div className="hud-name-row hud-name-row--right">
                  {snap.p2.combo >= 2 && (
                    <span className="combo-pill">
                      <Flame size={12} /> {snap.p2.combo}x
                    </span>
                  )}
                  <strong className="hud-char-name">{p2Char.name}</strong>
                  <span className="hud-tag hud-tag--p2">{mode === 'ai' ? 'AI' : 'P2'}</span>
                </div>
                <div className="hud-score-row hud-score-row--right">
                  <div className="net-hp-bar">
                    {snap.p2CooldownSec > 0 ? (
                      <span className="cooldown-text">換網 {snap.p2CooldownSec.toFixed(1)}s</span>
                    ) : (
                      renderHearts(snap.p2.netHp, snap.p2.maxNetHp)
                    )}
                  </div>
                  <span className="hud-score">{snap.p2.score}</span>
                </div>
                {renderBuffs(snap.p2Buffs, true)}
              </div>
              <ReactiveAvatar sheetImage={p2Char.sheetImage} name={p2Char.name} className="hud-avatar" mood={snap.p2Mood} />
            </div>
          </div>

          {/* Floating Feedback Toasts */}
          <div className="feedback-rail">
            {snap.feedbacks.map((fb) => (
              <div
                key={fb.id}
                className={`fb-toast ${fb.player === 1 ? 'fb-toast--p1' : 'fb-toast--p2'}`}
                style={{ borderColor: fb.color, color: fb.color }}
              >
                <strong>{fb.player === 1 ? 'P1' : mode === 'ai' ? 'AI' : 'P2'}</strong> {fb.text}
              </div>
            ))}
          </div>

          {/* Bottom Controls & Utility Bar */}
          <div className="hud-bottom-bar">
            <div className="controls-hint controls-hint--desktop">
              {mode === 'ai' ? (
                <span>🖱️ 滑鼠點魚撈取 ／ ⌨️ WASD 或方向鍵 + 空白鍵 ／ 📱 直接點魚</span>
              ) : (
                <span>⌨️ P1：WASD + 空白鍵 ｜ P2：方向鍵 + Enter ｜ 📱 觸控可直接點左/右半池魚</span>
              )}
            </div>
            <div className="controls-hint controls-hint--mobile">
              {mode === 'ai' ? (
                <span>👆 直接點魚就能撈！</span>
              ) : (
                <span>👆 點左/右半池搶魚</span>
              )}
            </div>
            <div className="hud-actions">
              {mode === 'duel' && (
                <button
                  type="button"
                  className={`hud-btn ${showTouchPad ? 'is-active' : ''}`}
                  onClick={() => setShowTouchPad((v) => !v)}
                  title="開關大屏雙人觸控按鍵"
                >
                  <Gamepad2 size={17} /> 雙人手把
                </button>
              )}
              <button
                type="button"
                className="hud-btn"
                onClick={nextRandomBgm}
                title={bgmTrack ? `目前曲目：${bgmTrack.title}（點此隨機換歌）` : '隨機切換 BGM'}
                aria-label="隨機切換背景音樂"
              >
                <Music size={16} /> <span className="bgm-label">{bgmTrack?.title ?? '換音樂'}</span>
              </button>
              <button type="button" className="hud-btn" onClick={toggleMute} aria-label="靜音切換">
                {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>
              <button type="button" className="hud-btn" onClick={togglePause} aria-label="暫停遊戲">
                {snap.paused ? <Play size={17} /> : <Pause size={17} />} 暫停
              </button>
            </div>
          </div>

          {/* Optional On-Screen Dual Touch Pad for Interactive Whiteboard / Tablet */}
          {mode === 'duel' && showTouchPad && (
            <div className="touch-pads">
              <div className="pad-cluster pad-cluster--p1">
                <div className="dpad">
                  <button type="button" className="dpad-btn dpad-up" {...bindPad(1, 0, -1)}>▲</button>
                  <button type="button" className="dpad-btn dpad-left" {...bindPad(1, -1, 0)}>◀</button>
                  <button type="button" className="dpad-btn dpad-right" {...bindPad(1, 1, 0)}>▶</button>
                  <button type="button" className="dpad-btn dpad-down" {...bindPad(1, 0, 1)}>▼</button>
                </div>
                <button
                  type="button"
                  className="scoop-touch-btn scoop-touch-btn--p1"
                  onPointerDown={() => engineRef.current?.triggerScoop(1)}
                >
                  P1 撈！
                </button>
              </div>
              <div className="pad-cluster pad-cluster--p2">
                <button
                  type="button"
                  className="scoop-touch-btn scoop-touch-btn--p2"
                  onPointerDown={() => engineRef.current?.triggerScoop(2)}
                >
                  P2 撈！
                </button>
                <div className="dpad">
                  <button type="button" className="dpad-btn dpad-up" {...bindPad(2, 0, -1)}>▲</button>
                  <button type="button" className="dpad-btn dpad-left" {...bindPad(2, -1, 0)}>◀</button>
                  <button type="button" className="dpad-btn dpad-right" {...bindPad(2, 1, 0)}>▶</button>
                  <button type="button" className="dpad-btn dpad-down" {...bindPad(2, 0, 1)}>▼</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Opening 3-2-1 Countdown Overlay */}
      {snap?.countdownText && !snap.finished && (
        <div className="countdown-overlay" aria-live="polite">
          <div className={`countdown-badge ${snap.countdownText === '開撈！' ? 'is-go' : ''}`}>
            {snap.countdownText}
          </div>
          {snap.countdownText !== '準備魚池中...' && (
            <p className="countdown-sub">準備好紙網，看到正確答案直接點魚！</p>
          )}
        </div>
      )}

      {/* Hard-Freeze Pause Modal */}
      {snap?.paused && !snap.finished && (
        <div className="modal-backdrop">
          <div className="modal-card modal-card--compact">
            <h2>⏸ 夜市攤位暫停中</h2>
            <p className="modal-sub">時間與魚池已 100% 凍結，喝口水再繼續撈魚吧！</p>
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
