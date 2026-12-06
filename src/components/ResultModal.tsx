import React, { useState } from 'react';
import {
  CheckCircle2,
  Home,
  RotateCcw,
  ShieldCheck,
  Target,
  Trophy,
} from 'lucide-react';
import { getCharacterById, type CharacterId } from '../data/characters';
import { CATEGORY_LABELS, type GradePreset, type MathCategory } from '../engine/mathGenerator';
import { buildDiagnostics } from '../engine/scoring';
import type { BattleSnapshot, GameMode } from '../game/FishPondEngine';
import { submitLeaderboardScore } from '../services/leaderboard';
import { maskName } from '../utils/maskName';
import { CharacterAvatar } from './CharacterAvatar';

interface ResultModalProps {
  snapshot: BattleSnapshot;
  mode: GameMode;
  gradePreset: GradePreset;
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  onPlayAgain: () => void;
  onTrainWeakness: (category: MathCategory) => void;
  onBackToLobby: () => void;
  onOpenLeaderboard: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  snapshot,
  mode,
  gradePreset,
  p1CharId,
  p2CharId,
  onPlayAgain,
  onTrainWeakness,
  onBackToLobby,
  onOpenLeaderboard,
}) => {
  const [rawName, setRawName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{ maskedName: string; source: 'cloud' | 'local' } | null>(null);

  const p1Char = getCharacterById(p1CharId);
  const p2Char = getCharacterById(p2CharId);
  const diag = buildDiagnostics(snapshot.p1);
  const p2Diag = buildDiagnostics(snapshot.p2);

  const winnerBanner =
    snapshot.p1.score > snapshot.p2.score
      ? mode === 'ai'
        ? '🏆 恭喜勝利！你打敗了 AI 對手！'
        : `🏆 P1 ${p1Char.name} 奪下石門撈魚王！`
      : snapshot.p1.score < snapshot.p2.score
        ? mode === 'ai'
          ? '🔥 差一點點！AI 險勝，再戰一場扳回一城！'
          : `🏆 P2 ${p2Char.name} 奪下石門撈魚王！`
        : '🤝 勢均力敵！石門夜市平手收場！';

  const bestScore = Math.max(snapshot.p1.score, mode === 'duel' ? snapshot.p2.score : snapshot.p1.score);
  const bestIsP2 = mode === 'duel' && snapshot.p2.score > snapshot.p1.score;
  const submitTargetStats = bestIsP2 ? snapshot.p2 : snapshot.p1;
  const submitTargetDiag = bestIsP2 ? p2Diag : diag;

  const previewMasked = rawName.trim() ? maskName(rawName) : '（未輸入將顯示為：活魚小選手）';

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submittedInfo) return;
    setSubmitting(true);
    try {
      const saved = await submitLeaderboardScore({
        rawPlayerName: rawName.trim() || '活魚小選手',
        score: submitTargetStats.score,
        accuracyPercent: submitTargetDiag.accuracyPercent,
        maxCombo: submitTargetStats.maxCombo,
        mode,
        gradePreset,
        characterId: submitTargetStats.characterId,
      });
      setSubmittedInfo({ maskedName: saved.maskedName, source: saved.source });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="對戰結算與學習診斷">
      <div className="modal-card modal-card--wide">
        <div className="result-hero">
          <span className="badge badge--gold">🏮 石門夜市撈魚對戰結算</span>
          <h2>{winnerBanner}</h2>
        </div>

        {/* Scoreboard Comparison */}
        <div className="versus-row">
          <div className={`versus-card ${snapshot.p1.score >= snapshot.p2.score ? 'is-winner' : ''}`}>
            <CharacterAvatar sheetImage={p1Char.sheetImage} name={p1Char.name} className="versus-avatar" />
            <div>
              <span className="player-tag player-tag--p1">P1・{p1Char.name}</span>
              <div className="versus-score">{snapshot.p1.score} 分</div>
              <small>
                答對 {diag.correctCount}/{diag.totalAttempts} 題（{diag.accuracyPercent}%）・最高 {diag.maxCombo} 連擊
              </small>
            </div>
          </div>

          <div className="vs-badge">VS</div>

          <div className={`versus-card ${snapshot.p2.score > snapshot.p1.score ? 'is-winner' : ''}`}>
            <CharacterAvatar sheetImage={p2Char.sheetImage} name={p2Char.name} className="versus-avatar" />
            <div>
              <span className="player-tag player-tag--p2">
                {mode === 'ai' ? 'AI' : 'P2'}・{p2Char.name}
              </span>
              <div className="versus-score">{snapshot.p2.score} 分</div>
              <small>
                答對 {p2Diag.correctCount}/{p2Diag.totalAttempts} 題（{p2Diag.accuracyPercent}%）・最高{' '}
                {p2Diag.maxCombo} 連擊
              </small>
            </div>
          </div>
        </div>

        {/* Learning Diagnostics Card */}
        <div className="diag-card">
          <h3>
            <Target size={18} /> P1 數學學習診斷卡
          </h3>
          <div className="diag-kpis">
            <div className="kpi-box">
              <span>答題正確率</span>
              <strong>{diag.accuracyPercent}%</strong>
            </div>
            <div className="kpi-box">
              <span>平均思考秒數</span>
              <strong>{diag.avgReactionSec} 秒</strong>
            </div>
            <div className="kpi-box">
              <span>最高連擊</span>
              <strong>{diag.maxCombo} Combo</strong>
            </div>
            <div className="kpi-box">
              <span>石門黃金活魚</span>
              <strong>{diag.goldenCaught} 條</strong>
            </div>
          </div>

          {diag.categoryBreakdown.length > 0 && (
            <div className="cat-bars">
              {diag.categoryBreakdown.map((item) => (
                <div key={item.category} className="cat-bar-row">
                  <span className="cat-bar-label">{CATEGORY_LABELS[item.category]}</span>
                  <div className="cat-bar-track">
                    <div
                      className="cat-bar-fill"
                      style={{
                        width: `${item.accuracyPercent}%`,
                        backgroundColor:
                          item.accuracyPercent >= 80
                            ? '#22c55e'
                            : item.accuracyPercent >= 50
                              ? '#f59e0b'
                              : '#ef4444',
                      }}
                    />
                  </div>
                  <span className="cat-bar-val">
                    {item.correct}/{item.attempts} ({item.accuracyPercent}%)
                  </span>
                </div>
              ))}
            </div>
          )}

          {diag.weakestCategory ? (
            <div className="weakness-callout">
              <div>
                <strong>💡 老師的學習小建議：</strong>
                這場在「<b>{CATEGORY_LABELS[diag.weakestCategory]}</b>」最容易卡關，趁手感正熱再專攻一局吧！
              </div>
              <button
                type="button"
                className="weakness-btn"
                onClick={() => onTrainWeakness(diag.weakestCategory!)}
              >
                🎯 專攻「{CATEGORY_LABELS[diag.weakestCategory]}」再戰一局
              </button>
            </div>
          ) : (
            <div className="weakness-callout weakness-callout--great">
              <strong>🌟 太強了！</strong> 本局表現非常穩健，沒有明顯弱點題型，試著調高數字上限挑戰看看！
            </div>
          )}
        </div>

        {/* Leaderboard Submission with Live De-identification Preview */}
        <form className="submit-score-box" onSubmit={handleSubmitScore}>
          <div className="submit-head">
            <strong>
              <Trophy size={16} /> 登記石門夜市英雄榜（{bestScore} 分）
            </strong>
            <span className="privacy-pill">
              <ShieldCheck size={14} /> 自動去識別化保護
            </span>
          </div>

          {submittedInfo ? (
            <div className="submitted-ok">
              <CheckCircle2 size={18} />
              <span>
                已成功登記為 <b>{submittedInfo.maskedName}</b>（
                {submittedInfo.source === 'cloud' ? '雲端即時榜' : '本機排行榜'}）！
              </span>
              <button type="button" className="ghost-btn ghost-btn--dark" onClick={onOpenLeaderboard}>
                查看英雄榜
              </button>
            </div>
          ) : (
            <>
              <div className="submit-row">
                <input
                  type="text"
                  maxLength={20}
                  value={rawName}
                  onChange={(e) => setRawName(e.target.value)}
                  placeholder="輸入班級姓名或暱稱（例：30503林小明 或 小安）"
                  className="name-input"
                />
                <button type="submit" className="submit-btn" disabled={submitting}>
                  {submitting ? '上傳中...' : '送出上榜'}
                </button>
              </div>
              <p className="mask-preview">
                🔒 公開排行榜實際顯示預覽：<strong>{previewMasked}</strong>（絕不儲存與公開真實全名或座號）
              </p>
            </>
          )}
        </form>

        {/* Bottom Actions */}
        <div className="result-actions">
          <button type="button" className="cta-start-btn" onClick={onPlayAgain}>
            <RotateCcw size={18} /> 同設定再玩一局
          </button>
          <button type="button" className="ghost-btn ghost-btn--dark" onClick={onBackToLobby}>
            <Home size={18} /> 返回大廳調整題庫
          </button>
        </div>
      </div>
    </div>
  );
};
