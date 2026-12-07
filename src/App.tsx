import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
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
import { describeMathConfig, parseAssignmentFromSearch } from './utils/sharePreset';
import { loadLobbyPrefs, saveLobbyPrefs } from './utils/storagePrefs';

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
const ShareAssignmentModal = lazy(() =>
  import('./components/ShareAssignmentModal').then((m) => ({ default: m.ShareAssignmentModal })),
);

export const App: React.FC = () => {
  const [initialBootstrap] = useState(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const assigned = parseAssignmentFromSearch(search);
    const saved = loadLobbyPrefs();
    return { assigned, saved };
  });

  const [screen, setScreen] = useState<'lobby' | 'battle'>('lobby');
  const [battleSeed, setBattleSeed] = useState(1);

  const [mode, setMode] = useState<GameMode>(
    () => initialBootstrap.assigned?.mode ?? initialBootstrap.saved?.mode ?? 'ai',
  );
  const [duelRule, setDuelRule] = useState<DuelQuestionRule>(
    () => initialBootstrap.assigned?.duelRule ?? initialBootstrap.saved?.duelRule ?? 'independent',
  );
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(
    () => initialBootstrap.saved?.aiDifficulty ?? 'normal',
  );
  const [p1CharId, setP1CharId] = useState<CharacterId>(
    () => initialBootstrap.saved?.p1CharId ?? 'fish-captain',
  );
  const [p2CharId, setP2CharId] = useState<CharacterId>(
    () => initialBootstrap.saved?.p2CharId ?? 'night-grandpa',
  );
  const [mathConfig, setMathConfig] = useState<MathConfig>(
    () => initialBootstrap.assigned?.mathConfig ?? initialBootstrap.saved?.mathConfig ?? DEFAULT_PRESETS.mid,
  );
  const [assignmentSummary, setAssignmentSummary] = useState<string | null>(() =>
    initialBootstrap.assigned ? describeMathConfig(initialBootstrap.assigned) : null,
  );

  const [finalSnapshot, setFinalSnapshot] = useState<BattleSnapshot | null>(null);
  const [galleryCharId, setGalleryCharId] = useState<CharacterId | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  useEffect(() => {
    saveLobbyPrefs({
      mode,
      duelRule,
      aiDifficulty,
      p1CharId,
      p2CharId,
      mathConfig,
    });
  }, [mode, duelRule, aiDifficulty, p1CharId, p2CharId, mathConfig]);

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
            onOpenShareAssignment={() => {
              soundEngine.playClick();
              setShowShareModal(true);
            }}
            assignmentSummary={assignmentSummary}
            onDismissAssignment={() => setAssignmentSummary(null)}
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
        {showShareModal && (
          <ShareAssignmentModal
            mode={mode}
            duelRule={duelRule}
            mathConfig={mathConfig}
            onClose={() => setShowShareModal(false)}
          />
        )}
      </Suspense>

      <SwUpdateToast suppressDuringBattle={screen === 'battle'} />
    </div>
  );
};
