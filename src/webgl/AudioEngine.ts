import { CUSTOM_AUDIO_URL, GIFT_CONFIG } from '../config/giftConfig';

// Gentle Christmas celesta music-box phrase (frequencies in Hz, Pentatonic / Silent-Night-inspired)
const MUSIC_BOX_NOTES: readonly { freq: number; beats: number }[] = [
  { freq: 392.0, beats: 1.5 }, // G4
  { freq: 440.0, beats: 0.5 }, // A4
  { freq: 392.0, beats: 1.0 }, // G4
  { freq: 329.63, beats: 2.0 }, // E4
  { freq: 392.0, beats: 1.5 }, // G4
  { freq: 440.0, beats: 0.5 }, // A4
  { freq: 392.0, beats: 1.0 }, // G4
  { freq: 329.63, beats: 2.0 }, // E4
  { freq: 587.33, beats: 2.0 }, // D5
  { freq: 587.33, beats: 1.0 }, // D5
  { freq: 493.88, beats: 2.0 }, // B4
  { freq: 523.25, beats: 2.0 }, // C5
  { freq: 523.25, beats: 1.0 }, // C5
  { freq: 392.0, beats: 2.5 }, // G4
];

/**
 * Web Audio API procedural celesta music-box, crystal time-capsule chimes,
 * optional MP3 playback, and real-time frequency analyser for GPU shader reactivity.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private mediaElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private musicTimer: number | null = null;
  private noteIndex = 0;
  private musicPlaying = false;
  private muted = false;
  private smoothedEnergy = 0;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : GIFT_CONFIG.audio.defaultVolume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;

      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Starts background music (custom MP3 if configured, otherwise soft procedural celesta music box). */
  startBackgroundMusic(): void {
    if (this.disposed || this.musicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.musicPlaying = true;
    const customUrl = CUSTOM_AUDIO_URL.trim();

    if (customUrl) {
      try {
        const audio = new Audio(customUrl);
        audio.crossOrigin = 'anonymous';
        audio.loop = true;
        this.mediaElement = audio;
        this.mediaSource = ctx.createMediaElementSource(audio);
        this.mediaSource.connect(this.masterGain);
        void audio.play().catch(() => {});
        return;
      } catch {
        // Fall back gracefully to procedural music box
      }
    }

    this.scheduleNextMusicBoxNote();
  }

  /** Plays an ethereal icy-crystal chime when a Time-Capsule Locked Star is clicked. */
  playCrystalChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    // Sparkling high crystal harmonic cluster (C6, G6, B6, E7)
    const partials = [1046.5, 1567.98, 1975.53, 2637.02];
    for (let i = 0; i < partials.length; i++) {
      const start = now + i * 0.055;
      this.pluckBellTone(ctx, partials[i], start, 1.35 - i * 0.14, 0.11 / (1 + i * 0.35), 2.98);
    }
  }

  /** Plays a warm rose-gold harp arpeggio when an Unlocked Memory Star is opened. */
  playMemorySelectChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    for (let i = 0; i < notes.length; i++) {
      this.pluckBellTone(ctx, notes[i], now + i * 0.07, 1.25, 0.1, 2.0);
    }
  }

  /** Samples normalized smoothed audio energy [0..1] for GPU particle reactivity (zero allocation). */
  sampleEnergy(): number {
    if (!this.analyser || !this.freqBins || this.muted) {
      this.smoothedEnergy *= 0.92;
      return this.smoothedEnergy;
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    let sum = 0;
    const bins = Math.min(24, this.freqBins.length);
    for (let i = 0; i < bins; i++) {
      sum += this.freqBins[i];
    }
    const raw = bins > 0 ? sum / (bins * 255) : 0;
    this.smoothedEnergy += (Math.min(1, raw * 2.1) - this.smoothedEnergy) * 0.15;
    return this.smoothedEnergy;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.mediaElement) {
      this.mediaElement.pause();
      this.mediaElement.src = '';
      this.mediaElement = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.analyser = null;
    this.freqBins = null;
  }

  private scheduleNextMusicBoxNote = (): void => {
    if (this.disposed || !this.musicPlaying) return;
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running' && !this.muted) {
      const note = MUSIC_BOX_NOTES[this.noteIndex % MUSIC_BOX_NOTES.length];
      this.noteIndex = (this.noteIndex + 1) % MUSIC_BOX_NOTES.length;

      const now = ctx.currentTime;
      this.pluckBellTone(ctx, note.freq, now, 1.9, 0.085, 3.0);
      // Soft octave-below warm sustain pad on downbeats
      if (this.noteIndex % 3 === 1) {
        this.pluckBellTone(ctx, note.freq * 0.5, now, 2.4, 0.045, 1.0);
      }

      const beatMs = 560;
      this.musicTimer = window.setTimeout(
        this.scheduleNextMusicBoxNote,
        Math.round(note.beats * beatMs),
      );
      return;
    }
    this.musicTimer = window.setTimeout(this.scheduleNextMusicBoxNote, 700);
  };

  private pluckBellTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    overtoneRatio: number,
  ): void {
    if (!this.masterGain) return;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * overtoneRatio, startTime);
    overtoneGain.gain.setValueAtTime(peakGain * 0.28, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.05);
    overtone.stop(startTime + duration * 0.5);
  }
}
