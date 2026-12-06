import React, { useEffect, useState } from 'react';
import { Cloud, HardDrive, ShieldCheck, Trophy, X } from 'lucide-react';
import { getCharacterById } from '../data/characters';
import { fetchLeaderboard, type LeaderboardEntry } from '../services/leaderboard';

interface LeaderboardModalProps {
  onClose: () => void;
}

const GRADE_BADGE: Record<string, string> = {
  low: '低年級',
  mid: '中年級',
  high: '高年級',
  custom: '自訂題庫',
};

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'cloud' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'ai' | 'duel'>('all');

  useEffect(() => {
    let active = true;
    void fetchLeaderboard(30).then((res) => {
      if (!active) return;
      setEntries(res.entries);
      setSource(res.source);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = entries.filter((e) => (filter === 'all' ? true : e.mode === filter));

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="石門夜市英雄榜">
      <div className="modal-card modal-card--wide">
        <div className="modal-header">
          <div>
            <span className="badge badge--gold">
              <Trophy size={14} /> 石門夜市撈魚數學英雄榜
            </span>
            <h2>即時排行榜</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉排行榜">
            <X size={20} />
          </button>
        </div>

        <div className="lb-toolbar">
          <div className="tab-row">
            <button
              type="button"
              className={`tab-btn ${filter === 'all' ? 'is-active' : ''}`}
              onClick={() => setFilter('all')}
            >
              全部模式
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'ai' ? 'is-active' : ''}`}
              onClick={() => setFilter('ai')}
            >
              單人挑戰 AI
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'duel' ? 'is-active' : ''}`}
              onClick={() => setFilter('duel')}
            >
              雙人即時對戰
            </button>
          </div>

          <div className="lb-badges">
            <span className="status-chip">
              {source === 'cloud' ? <Cloud size={14} /> : <HardDrive size={14} />}
              {source === 'cloud' ? '雲端同步榜' : '本機排行榜'}
            </span>
            <span className="status-chip status-chip--safe">
              <ShieldCheck size={14} /> 姓名自動去識別化
            </span>
          </div>
        </div>

        {loading ? (
          <div className="lb-empty">正在撈取石門夜市英雄榜資料...</div>
        ) : filtered.length === 0 ? (
          <div className="lb-empty">目前還沒有上榜紀錄，快成為第一位石門夜市撈魚神算手吧！</div>
        ) : (
          <div className="lb-table-wrap">
            <table className="lb-table">
              <thead>
                <tr>
                  <th>名次</th>
                  <th>選手（去識別化）</th>
                  <th>角色</th>
                  <th>模式／難度</th>
                  <th>正確率</th>
                  <th>最高連擊</th>
                  <th>總分</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const char = getCharacterById(item.characterId);
                  return (
                    <tr key={item.id} className={idx < 3 ? `rank-top-${idx + 1}` : ''}>
                      <td className="rank-cell">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                      </td>
                      <td className="name-cell">{item.maskedName}</td>
                      <td>
                        <span
                          className="mini-dot"
                          style={{ backgroundColor: char.themeColor }}
                        />
                        {char.name}
                      </td>
                      <td>
                        {item.mode === 'ai' ? '單人 AI' : '雙人 PK'}・
                        {GRADE_BADGE[item.gradePreset] ?? '自訂'}
                      </td>
                      <td>{item.accuracyPercent}%</td>
                      <td>{item.maxCombo} 連擊</td>
                      <td className="score-cell">{item.score.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
