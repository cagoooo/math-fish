import { describe, expect, it } from 'vitest';
import { MOTION_DURATION, computeMotionPose } from './characterActor';
import type { MotionName } from '../data/characterReactions';
import { CHARACTERS } from '../data/characters';
import { KIND_META, pickReaction, type ReactionKind } from '../data/characterReactions';

const MOTIONS: MotionName[] = ['jump', 'cheer', 'spin', 'shake', 'droop', 'wiggle', 'pulse', 'dance'];

describe('角色動作', () => {
  it('每個動作結束時都回到站姿（不會停在歪掉的姿勢）', () => {
    for (const m of MOTIONS) {
      const end = computeMotionPose(m, 1);
      expect(Math.abs(end.dx)).toBeLessThan(0.01);
      expect(Math.abs(end.dy)).toBeLessThan(0.01);
      expect(Math.abs(end.rx)).toBeLessThan(0.01);
      expect(Math.abs(end.rz)).toBeLessThan(0.15);
      expect(Math.abs(end.sy - 1)).toBeLessThan(0.02);
      expect(MOTION_DURATION[m]).toBeGreaterThan(0);
    }
  });

  it('跳起來的最高點在動作中段，旋轉會轉滿一圈', () => {
    expect(computeMotionPose('jump', 0.5).dy).toBeGreaterThan(0.5);
    expect(computeMotionPose('jump', 0).dy).toBe(0);
    expect(computeMotionPose('spin', 1).ry).toBeCloseTo(Math.PI * 2, 5);
  });
});

describe('角色台詞', () => {
  const kinds = Object.keys(KIND_META) as ReactionKind[];

  it('四位角色在每種情境都有台詞（不會出現備用的「～」）', () => {
    for (const c of CHARACTERS) {
      for (const k of kinds) {
        if (k === 'powerup') continue; // 道具台詞由道具提供
        const mood = pickReaction(c.id, k);
        expect(mood.line.length, `${c.id}/${k}`).toBeGreaterThan(1);
        expect(mood.line).not.toBe('～');
      }
    }
  });

  it('連擊台詞會帶入連擊數，不會留下沒換掉的 {n}', () => {
    for (const c of CHARACTERS) {
      for (let i = 0; i < 30; i++) {
        expect(pickReaction(c.id, 'combo', { comboCount: 7 }).line).not.toContain('{n}');
      }
    }
  });

  it('台詞要短到能放進對話框', () => {
    for (const c of CHARACTERS) {
      for (const k of kinds) {
        for (let i = 0; i < 12; i++) {
          expect(pickReaction(c.id, k, { comboCount: 12 }).line.length).toBeLessThanOrEqual(20);
        }
      }
    }
  });
});
