class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.16,
    delay = 0,
    freqEnd?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore Web Audio errors on locked browsers
    }
  }

  public playSplash(): void {
    this.playTone(340, 0.12, 'triangle', 0.1, 0, 140);
    this.playTone(580, 0.09, 'sine', 0.08, 0.03, 920);
  }

  public playCorrect(combo = 1, isGolden = false): void {
    const pitchLift = Math.min(1.5, 1 + (combo - 1) * 0.06);
    this.playTone(523.25 * pitchLift, 0.14, 'triangle', 0.16, 0);
    this.playTone(659.25 * pitchLift, 0.16, 'triangle', 0.16, 0.07);
    this.playTone(783.99 * pitchLift, 0.22, 'sine', 0.18, 0.14);
    if (isGolden) {
      this.playTone(1046.5 * pitchLift, 0.3, 'sine', 0.2, 0.2);
      this.playTone(1318.5 * pitchLift, 0.32, 'triangle', 0.16, 0.26);
    }
  }

  public playWrong(): void {
    this.playTone(230, 0.18, 'sawtooth', 0.12, 0, 145);
    this.playTone(165, 0.22, 'square', 0.09, 0.1, 110);
  }

  public playNetBreak(): void {
    this.playTone(320, 0.24, 'sawtooth', 0.14, 0, 90);
    this.playTone(190, 0.28, 'triangle', 0.12, 0.12, 75);
  }

  public playPowerUp(): void {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, 'sine', 0.15, idx * 0.06);
    });
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 880 : 620, 0.07, 'triangle', urgent ? 0.12 : 0.07);
  }

  public playVictory(): void {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.45 : 0.16, 'triangle', 0.18, idx * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine();
