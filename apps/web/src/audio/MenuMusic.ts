/**
 * Procedural Noir-Garage Jazz Soundtrack Engine for the IRON DRIFT main menu.
 *
 * Synthesizes a looping 16-bar swung jazz progression (~94 BPM in D Dorian)
 * featuring:
 *  - Walking upright double bass with chromatic approach tones
 *  - Warm Rhodes electric piano comping with subtle bell attack & stereo drift
 *  - Brushed jazz kit (swung ride cymbal, soft brush snare, pedal hat, feather kick)
 *  - Smoky muted-trumpet / flugelhorn melody with legato breathing & vibrato
 *  - Dark club impulse-response convolution reverb + soft master compressor
 *
 * Zero external audio files required, 100% offline/PWA safe. Automatically fades
 * in while in the main menu and stops cleanly whenever entering any battle arena.
 */

export interface JazzBar {
  readonly symbol: string;
  readonly bassMidi: readonly [number, number, number, number];
  readonly chordMidi: readonly number[];
  /** Beats (in bar, 0..4) to comp the Rhodes voicing. */
  readonly compBeats: readonly number[];
}

export interface MelodyNote {
  /** Absolute beat offset within the 16-bar loop (0..64). */
  readonly beat: number;
  readonly midi: number;
  readonly durBeats: number;
  readonly vel: number;
}

export const JAZZ_LOOP_CONFIG = {
  bpm: 94,
  beatsPerBar: 4,
  bars: 16,
  totalBeats: 64,
  swingRatio: 0.62,
  baseOutputGain: 0.44
} as const;

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Convert a logical beat index (supports fractional off-beats like 0.5) to swung seconds. */
export function swungBeatToSec(beat: number, bpm = JAZZ_LOOP_CONFIG.bpm, swing = JAZZ_LOOP_CONFIG.swingRatio): number {
  const beatDur = 60 / bpm;
  const whole = Math.floor(beat);
  const frac = beat - whole;
  if (Math.abs(frac) < 1e-6) return whole * beatDur;
  // Map linear 0.5 off-beat to jazz swing offset (~0.62).
  const swungFrac = frac <= 0.5 ? (frac / 0.5) * swing : swing + ((frac - 0.5) / 0.5) * (1 - swing);
  return (whole + swungFrac) * beatDur;
}

/**
 * 16-bar moody D-Dorian / noir-jazz harmonic loop (A section + B bridge + turnaround).
 */
export const JAZZ_PROGRESSION: readonly JazzBar[] = [
  // Bars 1-4: Main smoky vamp
  { symbol: "Dm9", bassMidi: [38, 41, 45, 42], chordMidi: [53, 57, 60, 64], compBeats: [0, 1.5, 3] },
  { symbol: "G13", bassMidi: [43, 47, 50, 39], chordMidi: [53, 59, 64, 69], compBeats: [0.5, 2.5] },
  { symbol: "Cmaj9", bassMidi: [36, 40, 43, 44], chordMidi: [52, 55, 59, 62], compBeats: [0, 2, 3.5] },
  { symbol: "A7#9", bassMidi: [45, 43, 41, 39], chordMidi: [55, 61, 64, 72], compBeats: [0.5, 2] },

  // Bars 5-8: Turnaround
  { symbol: "Dm9", bassMidi: [38, 40, 41, 42], chordMidi: [53, 57, 60, 64], compBeats: [0, 1.5, 3.5] },
  { symbol: "G13", bassMidi: [43, 45, 47, 39], chordMidi: [53, 59, 64, 69], compBeats: [1, 2.5] },
  { symbol: "Em7b5", bassMidi: [40, 43, 46, 44], chordMidi: [55, 58, 62, 69], compBeats: [0, 2] },
  { symbol: "A7b13", bassMidi: [45, 49, 43, 44], chordMidi: [55, 61, 65, 69], compBeats: [0.5, 2.5, 3.5] },

  // Bars 9-12: Late-night bridge lift
  { symbol: "Bbmaj7#11", bassMidi: [34, 38, 41, 44], chordMidi: [53, 57, 62, 64], compBeats: [0, 1.5, 3] },
  { symbol: "A7alt", bassMidi: [45, 42, 41, 39], chordMidi: [55, 61, 63, 68], compBeats: [0.5, 2.5] },
  { symbol: "Dm9", bassMidi: [38, 45, 43, 38], chordMidi: [53, 57, 60, 64], compBeats: [0, 2, 3.5] },
  { symbol: "Db13", bassMidi: [37, 41, 44, 37], chordMidi: [53, 59, 63, 68], compBeats: [0.5, 2] },

  // Bars 13-16: Resolution back to bar 1
  { symbol: "Cmaj9", bassMidi: [36, 40, 43, 42], chordMidi: [52, 55, 59, 62], compBeats: [0, 1.5, 3] },
  { symbol: "F13", bassMidi: [41, 45, 48, 39], chordMidi: [51, 57, 62, 67], compBeats: [0.5, 2.5] },
  { symbol: "Em7b5", bassMidi: [40, 43, 46, 44], chordMidi: [55, 58, 62, 67], compBeats: [0, 2] },
  { symbol: "A7#9", bassMidi: [45, 43, 40, 39], chordMidi: [55, 61, 65, 72], compBeats: [0.5, 2, 3.5] }
] as const;

/**
 * Smoky muted-trumpet melody with intentional breathing space across the 64-beat loop.
 */
export const JAZZ_MELODY: readonly MelodyNote[] = [
  // Phrase 1 (bars 1-4)
  { beat: 1.5, midi: 69, durBeats: 1.3, vel: 0.78 },
  { beat: 3.0, midi: 72, durBeats: 0.9, vel: 0.72 },
  { beat: 4.0, midi: 74, durBeats: 1.8, vel: 0.86 },
  { beat: 6.0, midi: 72, durBeats: 0.7, vel: 0.65 },
  { beat: 6.5, midi: 69, durBeats: 1.2, vel: 0.72 },
  { beat: 8.5, midi: 67, durBeats: 2.2, vel: 0.8 },
  { beat: 12.5, midi: 64, durBeats: 1.2, vel: 0.68 },
  { beat: 14.0, midi: 67, durBeats: 1.4, vel: 0.74 },

  // Phrase 2 (bars 5-8)
  { beat: 17.0, midi: 69, durBeats: 1.4, vel: 0.82 },
  { beat: 18.5, midi: 72, durBeats: 0.8, vel: 0.74 },
  { beat: 19.5, midi: 74, durBeats: 1.4, vel: 0.88 },
  { beat: 21.5, midi: 76, durBeats: 1.9, vel: 0.92 },
  { beat: 24.5, midi: 74, durBeats: 1.4, vel: 0.78 },
  { beat: 26.0, midi: 72, durBeats: 0.8, vel: 0.68 },
  { beat: 27.0, midi: 69, durBeats: 1.6, vel: 0.75 },
  { beat: 29.5, midi: 65, durBeats: 1.6, vel: 0.66 },

  // Bridge phrase (bars 9-12)
  { beat: 32.5, midi: 74, durBeats: 1.8, vel: 0.84 },
  { beat: 34.5, midi: 76, durBeats: 1.2, vel: 0.86 },
  { beat: 36.5, midi: 77, durBeats: 1.9, vel: 0.9 },
  { beat: 39.0, midi: 76, durBeats: 0.8, vel: 0.72 },
  { beat: 40.5, midi: 74, durBeats: 2.0, vel: 0.82 },
  { beat: 44.0, midi: 72, durBeats: 1.1, vel: 0.74 },
  { beat: 45.5, midi: 71, durBeats: 2.0, vel: 0.76 },

  // Resolve back (bars 13-16)
  { beat: 48.5, midi: 72, durBeats: 1.8, vel: 0.8 },
  { beat: 51.0, midi: 69, durBeats: 1.0, vel: 0.68 },
  { beat: 52.5, midi: 67, durBeats: 1.6, vel: 0.75 },
  { beat: 56.5, midi: 69, durBeats: 1.2, vel: 0.7 },
  { beat: 58.0, midi: 67, durBeats: 1.2, vel: 0.66 },
  { beat: 60.0, midi: 65, durBeats: 1.3, vel: 0.72 },
  { beat: 62.0, midi: 64, durBeats: 1.6, vel: 0.62 }
] as const;

export interface MenuMusicSettings {
  enabled: boolean;
  volume: number; // 0..1
  muted: boolean;
}

export class MenuMusic {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private fadeStopTimer: number | null = null;
  private nextBeatIndex = 0; // integer half-beat steps (0..127 -> 0..63.5)
  private loopStartTime = 0;
  private isPlaying = false;
  private sceneInMenu = false;

  private enabled = true;
  private volume = 0.7;
  private muted = false;

  private readonly gestureUnlockHandler: () => void;

  constructor(initial: MenuMusicSettings) {
    this.enabled = initial.enabled;
    this.volume = initial.volume;
    this.muted = initial.muted;

    this.gestureUnlockHandler = () => {
      if (this.shouldPlay()) {
        this.startPlayback();
      }
    };
    window.addEventListener("pointerdown", this.gestureUnlockHandler, { passive: true });
    window.addEventListener("keydown", this.gestureUnlockHandler, { passive: true });
  }

  private shouldPlay(): boolean {
    return this.sceneInMenu && this.enabled && !this.muted && this.volume > 0.001;
  }

  private targetGain(): number {
    return this.shouldPlay() ? JAZZ_LOOP_CONFIG.baseOutputGain * this.volume : 0;
  }

  /**
   * Tell the music engine whether the player is currently in the main menu.
   * Entering any battle arena (solo, multiplayer, spectate) immediately fades out and stops playback.
   */
  setSceneInMenu(inMenu: boolean): void {
    this.sceneInMenu = inMenu;
    if (this.shouldPlay()) {
      this.startPlayback();
    } else {
      this.stopPlayback(inMenu ? 0.25 : 0.42);
    }
  }

  /** Sync with persisted control/audio settings. */
  updateSettings(settings: MenuMusicSettings): void {
    this.enabled = settings.enabled;
    this.volume = settings.volume;
    this.muted = settings.muted;

    if (this.shouldPlay()) {
      if (!this.isPlaying) {
        this.startPlayback();
      } else if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.targetGain(), this.ctx.currentTime, 0.12);
      }
    } else {
      this.stopPlayback(0.24);
    }
  }

  private ensureAudioGraph(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Soft master glue compressor for warm radio/club consistency.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.015;
    comp.release.value = 0.22;

    const master = ctx.createGain();
    master.gain.value = 0;

    // Gentle high-shelf rolloff for late-night warm jazz tone.
    const warmth = ctx.createBiquadFilter();
    warmth.type = "highshelf";
    warmth.frequency.value = 4600;
    warmth.gain.value = -3.2;

    comp.connect(warmth);
    warmth.connect(master);
    master.connect(ctx.destination);
    this.masterGain = master;

    const dry = ctx.createGain();
    dry.gain.value = 1.0;
    dry.connect(comp);
    this.dryBus = dry;

    // Dark jazz club / garage impulse response (~1.6s decaying stereo noise).
    const reverb = ctx.createConvolver();
    reverb.buffer = this.createClubImpulse(ctx, 1.6);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.26;
    reverb.connect(wetGain);
    wetGain.connect(comp);
    this.reverbBus = reverb;

    // Pre-allocated pink-ish noise buffer for brushed jazz kit.
    const len = Math.floor(ctx.sampleRate * 1.5);
    const nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ndata = nbuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      ndata[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.6));
    }
    this.noiseBuffer = nbuf;

    return ctx;
  }

  private createClubImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, 2.75);
        const white = Math.random() * 2 - 1;
        // Progressive dark damping over the reverb tail.
        lp = lp * (0.45 + t * 0.35) + white * (0.55 - t * 0.35);
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  private startPlayback(): void {
    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.masterGain) return;

    if (this.fadeStopTimer !== null) {
      window.clearTimeout(this.fadeStopTimer);
      this.fadeStopTimer = null;
    }

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }

    // If browser still blocks audio before first gesture, wait cleanly for gestureUnlockHandler.
    if (ctx.state === "suspended") {
      return;
    }

    if (!this.isPlaying) {
      this.isPlaying = true;
      this.nextBeatIndex = 0;
      this.loopStartTime = ctx.currentTime + 0.08;
      this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 75);
    }

    this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(this.targetGain(), ctx.currentTime, 0.28);
    this.scheduleAhead();
  }

  private stopPlayback(fadeSec: number): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.isPlaying = false;

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, Math.max(0.05, fadeSec * 0.35));

    if (this.fadeStopTimer !== null) {
      window.clearTimeout(this.fadeStopTimer);
    }
    this.fadeStopTimer = window.setTimeout(() => {
      this.fadeStopTimer = null;
      if (!this.isPlaying && this.ctx && this.ctx.state === "running") {
        void this.ctx.suspend().catch(() => undefined);
      }
    }, Math.ceil(fadeSec * 1100));
  }

  private scheduleAhead(): void {
    if (!this.isPlaying || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;
    const lookaheadSec = 0.32;
    const loopDurationSec = (JAZZ_LOOP_CONFIG.totalBeats * 60) / JAZZ_LOOP_CONFIG.bpm;

    while (true) {
      const halfStepInLoop = this.nextBeatIndex % (JAZZ_LOOP_CONFIG.totalBeats * 2);
      const beat = halfStepInLoop * 0.5;
      const loopCycle = Math.floor(this.nextBeatIndex / (JAZZ_LOOP_CONFIG.totalBeats * 2));
      const when = this.loopStartTime + loopCycle * loopDurationSec + swungBeatToSec(beat);

      if (when > ctx.currentTime + lookaheadSec) break;
      if (when >= ctx.currentTime - 0.04) {
        this.triggerStep(beat, Math.max(ctx.currentTime + 0.005, when));
      }
      this.nextBeatIndex++;
    }
  }

  private triggerStep(beat: number, time: number): void {
    const barIdx = Math.floor(beat / 4) % JAZZ_PROGRESSION.length;
    const beatInBar = beat % 4;
    const isWhole = Math.abs(beatInBar - Math.round(beatInBar)) < 0.01;
    const bar = JAZZ_PROGRESSION[barIdx];
    if (!bar) return;

    // 1. Walking double bass on every quarter beat.
    if (isWhole) {
      const idx = Math.round(beatInBar) % 4;
      const beatDur = 60 / JAZZ_LOOP_CONFIG.bpm;
      const bassNote = bar.bassMidi[idx];
      if (bassNote !== undefined) {
        this.playBass(time, bassNote, beatDur * 0.92, idx === 0 ? 0.56 : 0.44);
      }
    }

    // 2. Rhodes electric piano comping chords.
    for (const cb of bar.compBeats) {
      if (Math.abs(cb - beatInBar) < 0.01) {
        const dur = beatInBar >= 3 ? 0.65 : 1.05;
        this.playRhodesChord(time, bar.chordMidi, dur, 0.24);
      }
    }

    // 3. Brushed jazz drums (classic swung spang-a-lang ride + brush snare + feather kick).
    if (isWhole) {
      const b = Math.round(beatInBar);
      this.playRide(time, b === 0 || b === 2 ? 0.14 : 0.11);
      if (b === 1 || b === 3) {
        this.playBrushSnare(time, 0.14);
        this.playHiHatChick(time, 0.085);
      }
      if (b === 0) {
        this.playKick(time, 0.24);
      }
    } else {
      const bFloor = Math.floor(beatInBar);
      // Swung skip note on ride after beats 2 and 4 (classic jazz groove).
      if (bFloor === 1 || bFloor === 3) {
        this.playRide(time, 0.075);
      }
      // Subtle kick pickup on beat 3.5 every other bar.
      if (bFloor === 2 && barIdx % 2 === 1) {
        this.playKick(time, 0.13);
      }
      // Delicate brush ghost note on 1.5 of select bars.
      if (bFloor === 0 && barIdx % 4 === 2) {
        this.playBrushSnare(time, 0.045);
      }
    }

    // 4. Smoky muted-trumpet melody.
    for (const note of JAZZ_MELODY) {
      if (Math.abs(note.beat - beat) < 0.01) {
        const durSec = (note.durBeats * 60) / JAZZ_LOOP_CONFIG.bpm;
        this.playMutedTrumpet(time, note.midi, durSec, note.vel * 0.18);
      }
    }
  }

  private playBass(time: number, midi: number, durSec: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;
    const freq = midiToHz(midi);

    const oscTri = ctx.createOscillator();
    oscTri.type = "triangle";
    oscTri.frequency.setValueAtTime(freq * 1.008, time);
    oscTri.frequency.exponentialRampToValueAtTime(freq, time + 0.035);

    const oscSub = ctx.createOscillator();
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(freq * 0.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(640, time);
    filter.frequency.exponentialRampToValueAtTime(240, time + durSec * 0.78);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(gainAmt, time + 0.016);
    gain.gain.exponentialRampToValueAtTime(gainAmt * 0.42, time + durSec * 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.06);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.25;

    oscTri.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryBus);

    oscTri.start(time);
    oscSub.start(time);
    oscTri.stop(time + durSec + 0.08);
    oscSub.stop(time + durSec + 0.08);
  }

  private playRhodesChord(time: number, midis: readonly number[], durSec: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;
    const perNote = gainAmt / Math.max(1, midis.length);

    for (let i = 0; i < midis.length; i++) {
      const midi = midis[i];
      if (midi === undefined) continue;
      // Gentle rolled strum (~14ms per chord tone) for authentic pianist touch.
      const t0 = time + i * 0.014;
      const freq = midiToHz(midi);

      const carrier = ctx.createOscillator();
      carrier.type = "sine";
      carrier.frequency.value = freq;

      const overtone = ctx.createOscillator();
      overtone.type = "triangle";
      overtone.frequency.value = freq * 2.002;
      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(perNote * 0.24, t0);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(perNote, t0 + 0.018);
      env.gain.exponentialRampToValueAtTime(perNote * 0.55, t0 + 0.28);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec + 0.35);

      const pan = ctx.createStereoPanner();
      pan.pan.value = -0.35 + (i / Math.max(1, midis.length - 1)) * 0.7;

      carrier.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);
      env.connect(pan);
      pan.connect(this.dryBus);
      pan.connect(this.reverbBus);

      carrier.start(t0);
      overtone.start(t0);
      carrier.stop(t0 + durSec + 0.4);
      overtone.stop(t0 + 0.26);
    }
  }

  private playMutedTrumpet(time: number, midi: number, durSec: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;
    const freq = midiToHz(midi);

    const oscA = ctx.createOscillator();
    oscA.type = "sawtooth";
    oscA.frequency.setValueAtTime(freq * 0.992, time);
    oscA.frequency.exponentialRampToValueAtTime(freq, time + 0.055);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(freq, time);

    // Subtle expressive jazz vibrato fading in slightly after attack.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.1;
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.0085, time + Math.min(0.32, durSec * 0.65));
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    // Harmon-mute bandpass formant feel.
    const muteFilter = ctx.createBiquadFilter();
    muteFilter.type = "bandpass";
    muteFilter.frequency.setValueAtTime(980, time);
    muteFilter.frequency.linearRampToValueAtTime(1420, time + 0.09);
    muteFilter.frequency.exponentialRampToValueAtTime(860, time + durSec);
    muteFilter.Q.value = 2.1;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.055);
    env.gain.exponentialRampToValueAtTime(gainAmt * 0.72, time + durSec * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.14);

    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.14;

    oscA.connect(muteFilter);
    oscB.connect(muteFilter);
    muteFilter.connect(env);
    env.connect(pan);
    pan.connect(this.dryBus);
    pan.connect(this.reverbBus);

    lfo.start(time);
    oscA.start(time);
    oscB.start(time);
    const stopAt = time + durSec + 0.18;
    lfo.stop(stopAt);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
  }

  private playRide(time: number, gainAmt: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 5400;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 7600;
    bp.Q.value = 1.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.28;

    src.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(pan);
    pan.connect(this.dryBus);
    pan.connect(this.reverbBus);

    src.start(time, Math.random() * 0.4, 0.28);
  }

  private playBrushSnare(time: number, gainAmt: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1850, time);
    bp.frequency.exponentialRampToValueAtTime(980, time + 0.14);
    bp.Q.value = 0.9;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbBus);

    src.start(time, Math.random() * 0.5, 0.22);
  }

  private playHiHatChick(time: number, gainAmt: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7200;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    src.connect(hp);
    hp.connect(env);
    env.connect(this.dryBus);

    src.start(time, Math.random() * 0.5, 0.08);
  }

  private playKick(time: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(112, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);

    osc.connect(env);
    env.connect(this.dryBus);

    osc.start(time);
    osc.stop(time + 0.22);
  }

  destroy(): void {
    window.removeEventListener("pointerdown", this.gestureUnlockHandler);
    window.removeEventListener("keydown", this.gestureUnlockHandler);
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.fadeStopTimer !== null) {
      window.clearTimeout(this.fadeStopTimer);
      this.fadeStopTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.isPlaying = false;
  }
}
