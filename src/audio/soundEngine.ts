/**
 * 《數學×活魚大作戰》真實音檔＋手機友善音訊引擎
 *
 * Audio Assets Attribution (Pixabay Content License):
 * - BGM 1: "Kawaii Dance - Upbeat Japan Anime EDM" by FASSounds
 *          https://pixabay.com/music/upbeat-kawaii-dance-upbeat-japan-anime-edm-242104/
 * - BGM 2: "Fun Happy Ukulele" by PaulYudin
 *          https://pixabay.com/music/happy-childrens-tunes-fun-happy-ukulele-113443/
 * - BGM 3: "Arcade Fun" by The_Mountain
 *          https://pixabay.com/music/happy-childrens-tunes-arcade-fun-153642/
 * - SFX click:    "Marimba Bloop 2" by floraphonic
 * - SFX splash:   "Water Splash" by Universfield
 * - SFX correct:  "Retro coin 4" by Driken5482
 * - SFX golden:   "Cute Level Up 3" by floraphonic
 * - SFX wrong:    "Wrong buzzer - single" by eritnhut1992
 * - SFX netBreak: "Paper Rip Fast" by TanwerAman
 * - SFX powerUp:  "power up (Type 1)" by RibhavAgrawal
 * - SFX victory:  "Victory Fanfare" by Universfield
 */

import { loadAudioPrefs, saveAudioPrefs } from '../utils/storagePrefs';

export type SfxKind =
  | 'click'
  | 'splash'
  | 'correct'
  | 'golden'
  | 'wrong'
  | 'netBreak'
  | 'powerUp'
  | 'victory';

export interface BgmTrack {
  id: string;
  title: string;
  author: string;
  file: string;
}

export const BGM_TRACKS: BgmTrack[] = [
  {
    id: 'festival-1',
    title: '夜市祭典電音',
    author: 'FASSounds',
    file: './audio/bgm/bgm_festival_1.mp3',
  },
  {
    id: 'festival-2',
    title: '陽光烏克麗麗',
    author: 'PaulYudin',
    file: './audio/bgm/bgm_festival_2.mp3',
  },
  {
    id: 'festival-3',
    title: '歡樂街機派對',
    author: 'The_Mountain',
    file: './audio/bgm/bgm_festival_3.mp3',
  },
];

const SFX_FILES: Record<SfxKind, string> = {
  click: './audio/sfx/click.mp3',
  splash: './audio/sfx/splash.mp3',
  correct: './audio/sfx/correct.mp3',
  golden: './audio/sfx/golden.mp3',
  wrong: './audio/sfx/wrong.mp3',
  netBreak: './audio/sfx/netBreak.mp3',
  powerUp: './audio/sfx/powerUp.mp3',
  victory: './audio/sfx/victory.mp3',
};

const SFX_VOLUMES: Record<SfxKind, number> = {
  click: 0.52,
  splash: 0.58,
  correct: 0.68,
  golden: 0.72,
  wrong: 0.6,
  netBreak: 0.68,
  powerUp: 0.68,
  victory: 0.72,
};

const BGM_TARGET_VOLUME = 0.28;
const POOL_SIZE = 3;

export function pickRandomBgmIndex(total: number, excludeIndex: number): number {
  if (total <= 1) return 0;
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) {
    if (i !== excludeIndex) candidates.push(i);
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxPool: Partial<Record<SfxKind, HTMLAudioElement[]>> = {};
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmFadeTimer: number | null = null;
  private currentBgmIndex = -1;
  private bgmEnabled = true;
  private bgmDesiredPlaying = false;
  private muted = false;
  private unlocked = false;
  private listeners = new Set<() => void>();

  constructor() {
    const saved = loadAudioPrefs();
    this.muted = saved.muted;
    this.bgmEnabled = saved.bgmEnabled;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // Unlock iOS/Android audio hardware on the very first user gesture
      const onFirstGesture = () => {
        this.unlock();
        if (this.bgmDesiredPlaying && this.bgmEnabled && !this.muted) {
          this.resumeBgmIfNeeded();
        }
      };
      window.addEventListener('pointerdown', onFirstGesture, { passive: true });
      window.addEventListener('touchstart', onFirstGesture, { passive: true });
      window.addEventListener('keydown', onFirstGesture, { passive: true });

      // Pause BGM cleanly when mobile browser goes to background, resume on return
      document.addEventListener('visibilitychange', () => {
        if (!this.bgmAudio) return;
        if (document.visibilityState === 'hidden') {
          this.bgmAudio.pause();
        } else if (this.bgmDesiredPlaying && this.bgmEnabled && !this.muted) {
          this.bgmAudio.play().catch(() => {});
        }
      });
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  /**
   * 同步在手機觸控／點擊事件中喚醒 iOS Safari & Android 音訊通道並預載音效池。
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (ctx && !this.unlocked) {
      try {
        // 1-sample silent buffer unlocks iOS Web Audio reliably
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
    }

    if (!this.unlocked && typeof Audio !== 'undefined') {
      this.unlocked = true;
      // Pre-warm one Audio element per SFX kind for crisp zero-lag mobile playback
      (Object.keys(SFX_FILES) as SfxKind[]).forEach((kind) => {
        if (!this.sfxPool[kind]) {
          const a = this.createAudioElement(SFX_FILES[kind]);
          this.sfxPool[kind] = [a];
        }
      });
    }
  }

  private createAudioElement(src: string): HTMLAudioElement {
    const a = new Audio(src);
    a.preload = 'auto';
    // Prevent iOS fullscreen media takeover
    a.setAttribute('playsinline', 'true');
    a.setAttribute('webkit-playsinline', 'true');
    return a;
  }

  private getSfxAudio(kind: SfxKind): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    let pool = this.sfxPool[kind];
    if (!pool) {
      pool = [];
      this.sfxPool[kind] = pool;
    }
    for (const a of pool) {
      if (a.paused || a.ended) {
        try {
          a.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata
        }
        return a;
      }
    }
    if (pool.length < POOL_SIZE) {
      const a = this.createAudioElement(SFX_FILES[kind]);
      pool.push(a);
      return a;
    }
    const recycled = pool[0];
    try {
      recycled.currentTime = 0;
    } catch {
      // Ignore
    }
    return recycled;
  }

  public playSfx(kind: SfxKind): void {
    if (this.muted) return;
    this.unlock();
    const audio = this.getSfxAudio(kind);
    if (!audio) return;
    audio.volume = SFX_VOLUMES[kind] ?? 0.6;
    audio.play().catch(() => {
      // Fallback subtle oscillator if browser blocked Audio element momentarily
      this.playFallbackTone(kind);
    });
  }

  private playFallbackTone(kind: SfxKind): void {
    const freqMap: Record<SfxKind, number> = {
      click: 520,
      splash: 320,
      correct: 780,
      golden: 1046,
      wrong: 190,
      netBreak: 140,
      powerUp: 880,
      victory: 988,
    };
    this.playTone(freqMap[kind] ?? 520, 0.12, 'triangle', 0.12);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore locked context
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public getCurrentBgmTrack(): BgmTrack | null {
    return this.currentBgmIndex >= 0 ? BGM_TRACKS[this.currentBgmIndex] ?? null : null;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    saveAudioPrefs({ muted: this.muted, bgmEnabled: this.bgmEnabled });
    if (this.muted) {
      this.pauseBgmInternal();
    } else {
      this.unlock();
      if (this.bgmDesiredPlaying && this.bgmEnabled) {
        this.resumeBgmIfNeeded();
      }
    }
    this.notify();
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    saveAudioPrefs({ muted: this.muted, bgmEnabled: this.bgmEnabled });
    if (!this.bgmEnabled) {
      this.pauseBgmInternal();
    } else if (!this.muted && this.bgmDesiredPlaying) {
      this.unlock();
      if (!this.bgmAudio) {
        this.startRandomBgm();
      } else {
        this.resumeBgmIfNeeded();
      }
    }
    this.notify();
    return this.bgmEnabled;
  }

  private clearFade(): void {
    if (this.bgmFadeTimer !== null) {
      window.clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
  }

  private fadeInBgm(audio: HTMLAudioElement): void {
    this.clearFade();
    audio.volume = 0.02;
    let step = 0;
    const totalSteps = 16;
    this.bgmFadeTimer = window.setInterval(() => {
      step += 1;
      if (this.muted || !this.bgmEnabled || audio.paused) {
        this.clearFade();
        return;
      }
      audio.volume = Math.min(BGM_TARGET_VOLUME, (step / totalSteps) * BGM_TARGET_VOLUME);
      if (step >= totalSteps) this.clearFade();
    }, 90);
  }

  private pauseBgmInternal(): void {
    this.clearFade();
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
  }

  private resumeBgmIfNeeded(): void {
    if (!this.bgmAudio || this.muted || !this.bgmEnabled) return;
    if (!this.bgmAudio.paused) return;
    this.bgmAudio
      .play()
      .then(() => {
        if (this.bgmAudio) this.fadeInBgm(this.bgmAudio);
      })
      .catch(() => {});
  }

  /**
   * 隨機挑選一首與上一首不同的 Pixabay 歡樂節慶遊戲 BGM 並淡入播放。
   */
  public startRandomBgm(): BgmTrack | null {
    this.bgmDesiredPlaying = true;
    const nextIdx = pickRandomBgmIndex(BGM_TRACKS.length, this.currentBgmIndex);
    this.currentBgmIndex = nextIdx;
    const track = BGM_TRACKS[nextIdx];
    if (!track || typeof Audio === 'undefined') return null;

    this.pauseBgmInternal();
    const audio = this.createAudioElement(track.file);
    audio.loop = true;
    audio.volume = 0.02;
    this.bgmAudio = audio;
    this.notify();

    if (!this.muted && this.bgmEnabled) {
      audio
        .play()
        .then(() => this.fadeInBgm(audio))
        .catch(() => {
          // Will resume automatically on next touch/click via first-gesture hook
        });
    }
    return track;
  }

  public stopBgm(): void {
    this.bgmDesiredPlaying = false;
    this.pauseBgmInternal();
    if (this.bgmAudio) {
      try {
        this.bgmAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
  }

  // Semantic gameplay SFX helpers
  public playClick(): void {
    this.playSfx('click');
  }

  public playSplash(): void {
    this.playSfx('splash');
  }

  public playCorrect(_combo = 1, isGolden = false): void {
    this.playSfx(isGolden ? 'golden' : 'correct');
  }

  public playWrong(): void {
    this.playSfx('wrong');
  }

  public playNetBreak(): void {
    this.playSfx('netBreak');
  }

  public playPowerUp(): void {
    this.playSfx('powerUp');
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 880 : 620, 0.06, 'triangle', urgent ? 0.11 : 0.065);
  }

  public playVictory(): void {
    this.stopBgm();
    this.playSfx('victory');
  }
}

export const soundEngine = new SoundEngine();
