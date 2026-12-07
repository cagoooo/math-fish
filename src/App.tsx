import React, { Suspense, lazy, useCallback, useState } from 'react';
import type { CharacterId } from './data/characters';
import {
  DEFAULT_PRESETS,
  type MathCategory,
  type MathConfig,
} from './engine/mathGenerator';
import type { AiDifficulty, BattleSnapshot, GameMode } from './game/FishPondEngine';
import type { DuelQuestionRule } from './engine/dualRules';
import { Lobby } from './components/Lobby';
import { SiteFooter } from './components/SiteFooter';
import { SwUpdateToast } from './components/SwUpdateToast';
import { soundEngine } from './audio/soundEngine';

const BattleStage = lazy(() =>
  import('./components/BattleStage').then((m) => ({ default: m.BattleStage })),
);
const DualBattleStage = lazy(() =>
  import('./components/DualBattleStage').then((m) => ({ default: m.DualBattleStage })),
);
const ResultModal = lazy(() =>
  import('./components/ResultModal').then((m) => ({ default: m.ResultModal })),
);
const CharacterGalleryModal = lazy(() =>
  import('./components/CharacterGalleryModal').then((m) => ({ default: m.CharacterGalleryModal })),
);
const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);
const HowToPlayModal = lazy(() =>
  import('./components/HowToPlayModal').then((m) => ({ default: m.HowToPlayModal })),
);

export const App: React.FC = () => {
  const [screen, setScreen] = useState<'lobby' | 'battle'>('lobby');
  const [battleSeed, setBattleSeed] = useState(1);

  const [mode, setMode] = useState<GameMode>('ai');
  const [duelRule, setDuelRule] = useState<DuelQuestionRule>('independent');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('normal');
  const [p1CharId, setP1CharId] = useState<CharacterId>('fish-captain');
  const [p2CharId, setP2CharId] = useState<CharacterId>('night-grandpa');
  const [mathConfig, setMathConfig] = useState<MathConfig>(DEFAULT_PRESETS.mid);

  const [finalSnapshot, setFinalSnapshot] = useState<BattleSnapshot | null>(null);
  const [galleryCharId, setGalleryCharId] = useState<CharacterId | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);

  const startBattle = useCallback(() => {
    // Synchronously unlock iOS/Android audio & start a random Pixabay BGM inside click gesture
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startRandomBgm();
    setFinalSnapshot(null);
    setBattleSeed((s) => s + 1);
    setScreen('battle');
  }, []);

  const handleFinish = useCallback((snap: BattleSnapshot) => {
    setFinalSnapshot(snap);
  }, []);

  const handleTrainWeakness = useCallback(
    (weakCat: MathCategory) => {
      soundEngine.unlock();
      soundEngine.playClick();
      soundEngine.startRandomBgm();
      setMathConfig((prev) => ({
        ...prev,
        gradePreset: 'custom',
        operations: {
          add: weakCat === 'add',
          sub: weakCat === 'sub',
          mul: weakCat === 'mul',
          div: weakCat === 'div',
          timesTable: weakCat === 'timesTable',
          equation: weakCat === 'equation',
        },
      }));
      setFinalSnapshot(null);
      setBattleSeed((s) => s + 1);
      setScreen('battle');
    },
    [],
  );

  const handleBackToLobby = useCallback(() => {
    soundEngine.stopBgm();
    soundEngine.playClick();
    setFinalSnapshot(null);
    setScreen('lobby');
  }, []);

  return (
    <div className="app-shell">
      {screen === 'lobby' ? (
        <>
          <Lobby
            mode={mode}
            onModeChange={setMode}
            duelRule={duelRule}
            onDuelRuleChange={setDuelRule}
            aiDifficulty={aiDifficulty}
            onAiDifficultyChange={setAiDifficulty}
            p1CharId={p1CharId}
            onP1CharChange={setP1CharId}
            p2CharId={p2CharId}
            onP2CharChange={setP2CharId}
            mathConfig={mathConfig}
            onMathConfigChange={setMathConfig}
            onStartGame={startBattle}
            onOpenGallery={(id) => setGalleryCharId(id ?? p1CharId)}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
            onOpenHowTo={() => setShowHowTo(true)}
          />
          <SiteFooter
            onOpenGallery={() => setGalleryCharId(p1CharId)}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
            onOpenHowTo={() => setShowHowTo(true)}
          />
        </>
      ) : mode === 'duel' ? (
        <Suspense
          fallback={
            <div className="stage-loading-screen">
              <div className="stage-loading-card">🏮 正在開啟石門夜市雙魚池 3D 競技場...</div>
            </div>
          }
        >
          <DualBattleStage
            key={battleSeed}
            duelRule={duelRule}
            mathConfig={mathConfig}
            p1CharId={p1CharId}
            p2CharId={p2CharId}
            onFinish={handleFinish}
            onExitToLobby={handleBackToLobby}
            onRestart={startBattle}
          />
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <div className="stage-loading-screen">
              <div className="stage-loading-card">🏮 正在開啟石門夜市 3D 撈魚池...</div>
            </div>
          }
        >
          <BattleStage
            key={battleSeed}
            mode={mode}
            aiDifficulty={aiDifficulty}
            mathConfig={mathConfig}
            p1CharId={p1CharId}
            p2CharId={p2CharId}
            onFinish={handleFinish}
            onExitToLobby={handleBackToLobby}
            onRestart={startBattle}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        {finalSnapshot && screen === 'battle' && (
          <ResultModal
            snapshot={finalSnapshot}
            mode={mode}
            gradePreset={mathConfig.gradePreset}
            p1CharId={p1CharId}
            p2CharId={p2CharId}
            onPlayAgain={startBattle}
            onTrainWeakness={handleTrainWeakness}
            onBackToLobby={handleBackToLobby}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
          />
        )}

        {galleryCharId && (
          <CharacterGalleryModal
            initialCharacterId={galleryCharId}
            onClose={() => setGalleryCharId(null)}
          />
        )}

        {showLeaderboard && <LeaderboardModal onClose={() => setShowLeaderboard(false)} />}
        {showHowTo && <HowToPlayModal onClose={() => setShowHowTo(false)} />}
      </Suspense>

      <SwUpdateToast suppressDuringBattle={screen === 'battle'} />
    </div>
  );
};
