import React from 'react';

interface CharacterAvatarProps {
  sheetImage: string;
  name: string;
  className?: string;
}

/**
 * Crops the FRONT-VIEW bust from the 3-view turnaround sheet (1536x1024),
 * so every avatar tile/HUD shows a crisp single front portrait instead of 1.5 views.
 */
export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  sheetImage,
  name,
  className = '',
}) => {
  return (
    <span
      role="img"
      aria-label={name}
      className={`char-avatar-crop ${className}`}
      style={{ backgroundImage: `url(${sheetImage})` }}
    />
  );
};
