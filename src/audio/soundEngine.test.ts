import { describe, expect, it } from 'vitest';
import { BGM_TRACKS, pickRandomBgmIndex } from './soundEngine';

describe('soundEngine Pixabay 隨機 BGM 選曲邏輯', () => {
  it('內建 3 首風格迥異的 Pixabay 節慶／遊戲風 BGM', () => {
    expect(BGM_TRACKS.length).toBe(3);
    const files = new Set(BGM_TRACKS.map((t) => t.file));
    expect(files.size).toBe(3);
  });

  it('隨機切歌不會連續選到同一首 BGM', () => {
    for (let current = 0; current < BGM_TRACKS.length; current++) {
      for (let i = 0; i < 20; i++) {
        const next = pickRandomBgmIndex(BGM_TRACKS.length, current);
        expect(next).not.toBe(current);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(BGM_TRACKS.length);
      }
    }
  });
});
