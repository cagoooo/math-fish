import React from 'react';
import type { CharMood } from '../data/characterReactions';
import { CharacterAvatar } from './CharacterAvatar';

interface ReactiveAvatarProps {
  sheetImage: string;
  name: string;
  className?: string;
  /** 目前的心情；換一個新的（id 不同）就會重播動作 */
  mood?: CharMood | null;
  /** 在頭像旁顯示一句小對話（空間夠的畫面才開） */
  showLine?: boolean;
}

/**
 * 會做表情的頭像：撈對時跳起來、撈錯時搖頭，右上角冒出對應的表情符號。
 */
export const ReactiveAvatar: React.FC<ReactiveAvatarProps> = ({
  sheetImage,
  name,
  className = '',
  mood,
  showLine = false,
}) => {
  return (
    <span className={`react-avatar ${mood ? `is-${mood.motion}` : ''}`}>
      {/* key 換掉就會重新掛載，CSS 動畫才會重播 */}
      <CharacterAvatar
        key={mood?.id ?? 'rest'}
        sheetImage={sheetImage}
        name={name}
        className={`${className} ${mood ? `react-avatar__face react-avatar__face--${mood.motion}` : ''}`}
      />
      {mood && (
        <span key={`e-${mood.id}`} className={`mood-badge mood-badge--${mood.kind}`} aria-hidden="true">
          {mood.emoji}
        </span>
      )}
      {mood && showLine && (
        <span key={`l-${mood.id}`} className="mood-line" role="status">
          {mood.line}
        </span>
      )}
    </span>
  );
};
