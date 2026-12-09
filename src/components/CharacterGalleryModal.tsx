import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { CHARACTERS, type CharacterId } from '../data/characters';
import { POWER_UP_DEFS, POWER_UP_ORDER } from '../engine/powerUps';

interface CharacterGalleryModalProps {
  initialCharacterId: CharacterId;
  onClose: () => void;
}

export const CharacterGalleryModal: React.FC<CharacterGalleryModalProps> = ({
  initialCharacterId,
  onClose,
}) => {
  const [tab, setTab] = useState<'chars' | 'items'>('chars');
  const [selectedId, setSelectedId] = useState<CharacterId>(initialCharacterId);
  const current = CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="角色三視圖與夜市道具圖鑑">
      <div className="modal-card modal-card--wide">
        <div className="modal-header">
          <div>
            <span className="badge badge--gold">
              <Sparkles size={14} /> OpenAI ImageGen × Blender 5.3 產製管線
            </span>
            <h2>石門夜市美術圖鑑（角色三視圖與道具）</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉視窗">
            <X size={20} />
          </button>
        </div>

        <div className="tab-row">
          <button
            type="button"
            className={`tab-btn ${tab === 'chars' ? 'is-active' : ''}`}
            onClick={() => setTab('chars')}
          >
            🦸 角色三視圖設定稿（正／側／背）
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'items' ? 'is-active' : ''}`}
            onClick={() => setTab('items')}
          >
            🎁 石門夜市道具與活魚圖鑑
          </button>
        </div>

        {tab === 'chars' ? (
          <div className="gallery-body">
            <div className="char-pills">
              {CHARACTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`char-pill ${c.id === selectedId ? 'is-selected' : ''}`}
                  style={{ '--char-color': c.themeColor } as React.CSSProperties}
                  onClick={() => setSelectedId(c.id)}
                >
                  <strong>{c.name}</strong>
                  <span>{c.title}</span>
                </button>
              ))}
            </div>

            <div className="sheet-frame">
              <img
                src={current.sheetImage}
                alt={`${current.name} 正面、側面與背面三視圖設計稿`}
                className="sheet-img"
              />
              <div className="sheet-caption">
                <div>
                  <h3>
                    {current.name} <small>・{current.title}</small>
                  </h3>
                  <p>{current.introQuote}</p>
                </div>
                <div className="passive-pill">
                  <strong>專屬技能：{current.passiveTitle}</strong>
                  <span>{current.passiveDesc}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="gallery-body">
            <div className="sheet-frame">
              <img
                src="./assets/items_showcase.jpg"
                alt="石門夜市四大遊戲道具：石門黃金活魚、修補紙網、冰凍時鐘、狂熱連擊"
                className="sheet-img"
              />
              <div className="items-legend">
                <div className="item-desc">
                  <strong>✨ 石門黃金活魚（左上）</strong>
                  <p>帶著金光環游過的石門特色活魚！答對撈起直接獲得 2 倍分數。</p>
                </div>
                <div className="item-desc">
                  <strong>🩹 奇蹟修補紙網（右上）</strong>
                  <p>池中出現發光的道具魚時，靠近撈起即可瞬間補滿紙網耐力。</p>
                </div>
                <div className="item-desc">
                  <strong>❄️ 冰晶凍時碼表（左下）</strong>
                  <p>撈起冰凍道具魚，魚池活魚立刻減速 5 秒，輕鬆瞄準高難度算式！</p>
                </div>
                <div className="item-desc">
                  <strong>🔥 狂熱連擊獎章（右下）</strong>
                  <p>連續答對不失誤即可啟動連擊加成，最高衝上 2.5 倍得分！</p>
                </div>
              </div>
              <h3 className="item-grid-title">🎁 夜市道具魚全家福（共 {POWER_UP_ORDER.length} 種，出現時間與種類都是隨機的）</h3>
              <div className="item-grid">
                {POWER_UP_ORDER.map((type) => {
                  const def = POWER_UP_DEFS[type];
                  return (
                    <div key={type} className="item-chip" style={{ '--item-color': def.color } as React.CSSProperties}>
                      <span className="item-chip__emoji">{def.emoji}</span>
                      <div>
                        <strong>{def.name}</strong>
                        <span>{def.desc}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
