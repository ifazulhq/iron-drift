/**
 * Procedural Original Hard-Rock / Garage-Rock Soundtrack Engine for the IRON DRIFT main menu.
 *
 * 100% original riffing & melody (~98 BPM in A minor / blues-rock pentatonic) — zero
 * copyrighted audio or external MP3 files required, fully offline/PWA safe.
 *
 * Features:
 *  - Double-tracked tube-overdriven electric power chords (Waveshaper + 4x12 cabinet EQ)
 *  - Tight palm-muted eighth-note chugs vs. open ringing power-chord hits
 *  - Driving locked-in electric bass with subtle amp grit
 *  - Punchy arena rock drum kit (beater kick, fat crack snare, driving hats, crash hits, bar-16 fill)
 *  - Blues-rock lead guitar licks & bridge solo with pitch bends, vibrato & slapback delay
 *  - Tight stone-garage room convolution reverb + soft master glue compressor
 *
 * Automatically loops while in the main menu, stops cleanly whenever entering any
 * battle arena (solo, multiplayer, spectate), and resumes automatically on return.
 */

export interface RockBar {
  readonly chord: string;
  /** Root MIDI pitch for the power chord (guitar plays root + fifth + optional octave). */
  readonly rootMidi: number;
  /** Root MIDI pitch for the electric bass (usually 1 octave lower). */
  readonly bassMidi: number;
  /** 8 eighth-note steps per bar: 0 = rest, 1 = palm-mute chug, 2 = open power chord. */
  readonly rhythm: readonly [number, number, number, number, number, number, number, number];
  /** Optional alternate chord root for mid-bar changes (step index -> guitar root MIDI). */
  readonly altRoots?: Readonly<Record<number, { readonly guitar: number; readonly bass: number }>>;
  /** Trigger crash cymbal on downbeat. */
  readonly crash?: boolean;
  /** Trigger snare/tom fill in final beat of bar. */
  readonly fill?: boolean;
}

export interface LeadNote {
  /** Absolute beat offset within the 16-bar loop (0..64, supports 0.5 eighth steps). */
  readonly beat: number;
  readonly midi: number;
  readonly durBeats: number;
  readonly vel: number;
  /** Optional semitone bend upward over attack (+1 or +2). */
  readonly bend?: number;
}

export const ROCK_LOOP_CONFIG = {
  bpm: 98,
  beatsPerBar: 4,
  bars: 16,
  totalBeats: 64,
  baseOutputGain: 0.42
} as const;

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function beatToSec(beat: number, bpm = ROCK_LOOP_CONFIG.bpm): number {
  return (beat * 60) / bpm;
}

/**
 * 16-bar original classic hard-rock progression (A minor: A5 - C5 - D5 - G5 - F5 - E5).
 */
export const ROCK_RIFF_BARS: readonly RockBar[] = [
  // Bars 1-4: Main garage stomp riff
  { chord: "A5", rootMidi: 45, bassMidi: 33, rhythm: [2, 0, 1, 1, 2, 0, 1, 0], crash: true },
  {
    chord: "D5/C5",
    rootMidi: 50,
    bassMidi: 38,
    rhythm: [2, 0, 1, 0, 2, 0, 2, 0],
    altRoots: { 4: { guitar: 48, bass: 36 }, 6: { guitar: 45, bass: 33 } }
  },
  {
    chord: "A5/G5",
    rootMidi: 45,
    bassMidi: 33,
    rhythm: [2, 0, 1, 1, 2, 0, 2, 0],
    altRoots: { 6: { guitar: 43, bass: 31 } }
  },
  {
    chord: "F5/G5/E5",
    rootMidi: 41,
    bassMidi: 29,
    rhythm: [2, 0, 2, 0, 2, 1, 1, 0],
    altRoots: { 2: { guitar: 43, bass: 31 }, 4: { guitar: 40, bass: 28 }, 5: { guitar: 40, bass: 28 }, 6: { guitar: 40, bass: 28 } },
    fill: true
  },

  // Bars 5-8: Driving palm-mute verse groove
  { chord: "A5", rootMidi: 45, bassMidi: 33, rhythm: [2, 1, 1, 1, 2, 1, 1, 1], crash: true },
  { chord: "C5", rootMidi: 48, bassMidi: 36, rhythm: [2, 1, 1, 1, 2, 1, 1, 1] },
  { chord: "D5", rootMidi: 50, bassMidi: 38, rhythm: [2, 1, 1, 1, 2, 1, 1, 0] },
  {
    chord: "E5",
    rootMidi: 40,
    bassMidi: 28,
    rhythm: [2, 1, 2, 1, 2, 0, 1, 1],
    altRoots: { 4: { guitar: 43, bass: 31 }, 6: { guitar: 40, bass: 28 }, 7: { guitar: 40, bass: 28 } },
    fill: true
  },

  // Bars 9-12: Big open arena chorus lift
  { chord: "F5", rootMidi: 41, bassMidi: 29, rhythm: [2, 0, 2, 0, 2, 0, 1, 1], crash: true },
  { chord: "G5", rootMidi: 43, bassMidi: 31, rhythm: [2, 0, 2, 0, 2, 0, 1, 1] },
  { chord: "A5", rootMidi: 45, bassMidi: 33, rhythm: [2, 0, 1, 1, 2, 0, 2, 0] },
  {
    chord: "C5/D5",
    rootMidi: 48,
    bassMidi: 36,
    rhythm: [2, 0, 2, 0, 2, 0, 2, 0],
    altRoots: { 4: { guitar: 50, bass: 38 }, 6: { guitar: 50, bass: 38 } }
  },

  // Bars 13-16: High-octane lead rampage & turnaround
  { chord: "A5", rootMidi: 45, bassMidi: 33, rhythm: [2, 1, 1, 2, 0, 1, 1, 0], crash: true },
  {
    chord: "G5/F5",
    rootMidi: 43,
    bassMidi: 31,
    rhythm: [2, 1, 1, 2, 0, 1, 1, 0],
    altRoots: { 3: { guitar: 41, bass: 29 }, 5: { guitar: 41, bass: 29 }, 6: { guitar: 41, bass: 29 } }
  },
  { chord: "D5", rootMidi: 50, bassMidi: 38, rhythm: [2, 1, 1, 2, 1, 1, 2, 0] },
  {
    chord: "E5",
    rootMidi: 40,
    bassMidi: 28,
    rhythm: [2, 0, 2, 0, 2, 2, 2, 2],
    fill: true
  }
] as const;

/**
 * Original blues-rock / pentatonic lead guitar licks and bridge solo (A minor).
 */
export const ROCK_LEAD_NOTES: readonly LeadNote[] = [
  // Intro & stomp answer licks (bars 1-4)
  { beat: 2.5, midi: 69, durBeats: 0.45, vel: 0.72 },
  { beat: 3.0, midi: 72, durBeats: 0.75, vel: 0.85, bend: 1 },
  { beat: 7.0, midi: 67, durBeats: 0.4, vel: 0.7 },
  { beat: 7.5, midi: 64, durBeats: 0.6, vel: 0.78 },
  { beat: 10.5, midi: 69, durBeats: 0.4, vel: 0.74 },
  { beat: 11.0, midi: 72, durBeats: 0.4, vel: 0.78 },
  { beat: 11.5, midi: 74, durBeats: 0.9, vel: 0.9, bend: 2 },

  // Chorus soar (bars 9-12)
  { beat: 32.0, midi: 69, durBeats: 1.5, vel: 0.84 },
  { beat: 34.0, midi: 72, durBeats: 1.4, vel: 0.88 },
  { beat: 36.0, midi: 74, durBeats: 1.8, vel: 0.92, bend: 2 },
  { beat: 38.5, midi: 72, durBeats: 0.6, vel: 0.78 },
  { beat: 40.0, midi: 69, durBeats: 1.4, vel: 0.86 },
  { beat: 42.0, midi: 72, durBeats: 0.9, vel: 0.82 },
  { beat: 43.0, midi: 69, durBeats: 1.0, vel: 0.78 },
  { beat: 45.0, midi: 74, durBeats: 1.2, vel: 0.9, bend: 2 },
  { beat: 46.5, midi: 76, durBeats: 1.2, vel: 0.94 },

  // Fiery turnaround solo (bars 13-16)
  { beat: 48.0, midi: 76, durBeats: 0.9, vel: 0.94 },
  { beat: 49.0, midi: 79, durBeats: 0.8, vel: 0.92 },
  { beat: 50.0, midi: 81, durBeats: 1.3, vel: 0.96, bend: 2 },
  { beat: 52.0, midi: 79, durBeats: 0.6, vel: 0.85 },
  { beat: 52.5, midi: 76, durBeats: 0.8, vel: 0.82 },
  { beat: 53.5, midi: 74, durBeats: 0.9, vel: 0.86, bend: 1 },
  { beat: 55.0, midi: 72, durBeats: 0.8, vel: 0.8 },
  { beat: 56.0, midi: 74, durBeats: 0.9, vel: 0.88, bend: 2 },
  { beat: 57.5, midi: 72, durBeats: 0.6, vel: 0.78 },
  { beat: 58.0, midi: 69, durBeats: 1.4, vel: 0.9 },
  { beat: 60.0, midi: 71, durBeats: 0.75, vel: 0.82 },
  { beat: 61.0, midi: 72, durBeats: 0.75, vel: 0.86 },
  { beat: 62.0, midi: 74, durBeats: 1.2, vel: 0.95, bend: 2 }
] as const;

export interface MenuMusicSettings {
  enabled: boolean;
  volume: number; // 0..1
  muted: boolean;
}

/** Build an asymmetric warm tube-overdrive waveshaper curve. */
function makeTubeCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Slight asymmetry adds even-order warm tube harmonics.
    const biased = x + 0.08 * (1 - x * x);
    curve[i] = Math.tanh(biased * drive) / Math.tanh(drive);
  }
  return curve;
}

export class MenuMusic {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: ConvolverNode | null = null;
  private rhythmAmpIn: GainNode | null = null;
  private leadAmpIn: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private fadeStopTimer: number | null = null;
  private nextStepIndex = 0; // integer eighth-note steps (0..127 per loop)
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
    return this.shouldPlay() ? ROCK_LOOP_CONFIG.baseOutputGain * this.volume : 0;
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
      this.stopPlayback(inMenu ? 0.25 : 0.4);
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
        this.masterGain.gain.setTargetAtTime(this.targetGain(), this.ctx.currentTime, 0.1);
      }
    } else {
      this.stopPlayback(0.22);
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

    // Punchy master glue compressor so guitar + drums hit together cleanly.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 14;
    comp.ratio.value = 4.0;
    comp.attack.value = 0.008;
    comp.release.value = 0.16;

    const master = ctx.createGain();
    master.gain.value = 0;

    comp.connect(master);
    master.connect(ctx.destination);
    this.masterGain = master;

    const dry = ctx.createGain();
    dry.gain.value = 1.0;
    dry.connect(comp);
    this.dryBus = dry;

    // Tight garage / arena room impulse response (~0.95s).
    const reverb = ctx.createConvolver();
    reverb.buffer = this.createGarageImpulse(ctx, 0.95);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.2;
    reverb.connect(wetGain);
    wetGain.connect(comp);
    this.reverbBus = reverb;

    // Shared Rhythm Guitar Tube Amp + 4x12 Cabinet Simulation Stack
    const rhythmIn = ctx.createGain();
    rhythmIn.gain.value = 1.0;
    const rhythmHp = ctx.createBiquadFilter();
    rhythmHp.type = "highpass";
    rhythmHp.frequency.value = 115;
    const rhythmDrive = ctx.createWaveShaper();
    rhythmDrive.curve = makeTubeCurve(5.2);
    rhythmDrive.oversample = "4x";
    const rhythmMid = ctx.createBiquadFilter();
    rhythmMid.type = "peaking";
    rhythmMid.frequency.value = 1350;
    rhythmMid.Q.value = 1.1;
    rhythmMid.gain.value = 4.2;
    const rhythmCab = ctx.createBiquadFilter();
    rhythmCab.type = "lowpass";
    rhythmCab.frequency.value = 3400;
    rhythmCab.Q.value = 0.9;
    const rhythmOut = ctx.createGain();
    rhythmOut.gain.value = 0.34;
    rhythmIn.connect(rhythmHp);
    rhythmHp.connect(rhythmDrive);
    rhythmDrive.connect(rhythmMid);
    rhythmMid.connect(rhythmCab);
    rhythmCab.connect(rhythmOut);
    rhythmOut.connect(dry);
    rhythmOut.connect(reverb);
    this.rhythmAmpIn = rhythmIn;

    // Shared Lead Guitar Amp + Slapback Arena Echo
    const leadIn = ctx.createGain();
    leadIn.gain.value = 1.0;
    const leadDrive = ctx.createWaveShaper();
    leadDrive.curve = makeTubeCurve(6.8);
    leadDrive.oversample = "4x";
    const leadMid = ctx.createBiquadFilter();
    leadMid.type = "peaking";
    leadMid.frequency.value = 1950;
    leadMid.Q.value = 1.5;
    leadMid.gain.value = 5.0;
    const leadCab = ctx.createBiquadFilter();
    leadCab.type = "lowpass";
    leadCab.frequency.value = 4100;
    const leadOut = ctx.createGain();
    leadOut.gain.value = 0.22;
    const leadPan = ctx.createStereoPanner();
    leadPan.pan.value = 0.14;

    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.23;
    const fb = ctx.createGain();
    fb.gain.value = 0.24;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.28;

    leadIn.connect(leadDrive);
    leadDrive.connect(leadMid);
    leadMid.connect(leadCab);
    leadCab.connect(leadOut);
    leadOut.connect(leadPan);
    leadPan.connect(dry);
    leadPan.connect(reverb);
    leadOut.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(delayWet);
    delayWet.connect(dry);
    this.leadAmpIn = leadIn;

    // Pre-allocated bright white noise buffer for snare wires, hats, crash & kick beater.
    const len = Math.floor(ctx.sampleRate * 1.6);
    const nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ndata = nbuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ndata[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = nbuf;

    return ctx;
  }

  private createGarageImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, 3.1);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.42 + white * 0.58;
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

    if (ctx.state === "suspended") {
      return;
    }

    if (!this.isPlaying) {
      this.isPlaying = true;
      this.nextStepIndex = 0;
      this.loopStartTime = ctx.currentTime + 0.08;
      this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 70);
    }

    this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(this.targetGain(), ctx.currentTime, 0.22);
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
    this.masterGain.gain.setTargetAtTime(0, now, Math.max(0.04, fadeSec * 0.35));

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
    const lookaheadSec = 0.3;
    const loopDurationSec = beatToSec(ROCK_LOOP_CONFIG.totalBeats);

    while (true) {
      const totalSteps = ROCK_LOOP_CONFIG.totalBeats * 2;
      const stepInLoop = this.nextStepIndex % totalSteps;
      const beat = stepInLoop * 0.5;
      const loopCycle = Math.floor(this.nextStepIndex / totalSteps);
      const when = this.loopStartTime + loopCycle * loopDurationSec + beatToSec(beat);

      if (when > ctx.currentTime + lookaheadSec) break;
      if (when >= ctx.currentTime - 0.04) {
        this.triggerStep(stepInLoop, beat, Math.max(ctx.currentTime + 0.005, when));
      }
      this.nextStepIndex++;
    }
  }

  private triggerStep(stepInLoop: number, beat: number, time: number): void {
    const barIdx = Math.floor(stepInLoop / 8) % ROCK_RIFF_BARS.length;
    const stepInBar = stepInLoop % 8;
    const bar = ROCK_RIFF_BARS[barIdx];
    if (!bar) return;

    const hitType = bar.rhythm[stepInBar] ?? 0;
    const alt = bar.altRoots?.[stepInBar];
    const guitarRoot = alt?.guitar ?? bar.rootMidi;
    const bassRoot = alt?.bass ?? bar.bassMidi;
    const eighthSec = beatToSec(0.5);

    // 1. Rhythm electric guitar power chords (palm-muted chugs vs open ringing chords).
    if (hitType === 1) {
      this.playPowerChord(time, guitarRoot, eighthSec * 0.58, true, 0.42);
    } else if (hitType === 2) {
      this.playPowerChord(time, guitarRoot, eighthSec * 1.65, false, 0.62);
    }

    // 2. Driving electric bass locked to the guitar rhythm.
    if (hitType > 0) {
      this.playBass(time, bassRoot, hitType === 1 ? eighthSec * 0.68 : eighthSec * 1.5, hitType === 2 ? 0.58 : 0.44);
    }

    // 3. Punchy arena rock drums.
    if (stepInBar === 0 && bar.crash) {
      this.playCrash(time, 0.22);
    }
    if (stepInBar === 0 || stepInBar === 4) {
      this.playKick(time, 0.58);
    } else if (stepInBar === 3 && barIdx % 2 === 1) {
      this.playKick(time, 0.42);
    } else if (stepInBar === 6 && barIdx % 4 === 2) {
      this.playKick(time, 0.46);
    }

    if (stepInBar === 2 || stepInBar === 6) {
      this.playSnare(time, 0.44);
    } else if (bar.fill && (stepInBar === 5 || stepInBar === 7)) {
      this.playSnare(time, stepInBar === 7 ? 0.5 : 0.36);
    }

    // Driving crisp eighth-note hi-hat across all steps (slightly louder on downbeats).
    this.playHiHat(time, stepInBar % 2 === 0 ? 0.13 : 0.085, barIdx >= 8 && stepInBar % 2 === 0);

    // 4. Original blues-rock lead licks & solo.
    for (const note of ROCK_LEAD_NOTES) {
      if (Math.abs(note.beat - beat) < 0.01) {
        this.playLeadNote(time, note.midi, beatToSec(note.durBeats), note.vel * 0.52, note.bend ?? 0);
      }
    }
  }

  private playPowerChord(time: number, rootMidi: number, durSec: number, palmMute: boolean, gainAmt: number): void {
    if (!this.ctx || !this.rhythmAmpIn) return;
    const ctx = this.ctx;

    const chordGain = ctx.createGain();
    const muteFilter = ctx.createBiquadFilter();
    muteFilter.type = "lowpass";
    muteFilter.frequency.setValueAtTime(palmMute ? 1020 : 5200, time);
    if (palmMute) {
      muteFilter.frequency.exponentialRampToValueAtTime(420, time + durSec);
    }

    chordGain.gain.setValueAtTime(0.0001, time);
    chordGain.gain.linearRampToValueAtTime(gainAmt, time + 0.008);
    chordGain.gain.exponentialRampToValueAtTime(palmMute ? 0.0001 : gainAmt * 0.52, time + (palmMute ? durSec : durSec * 0.45));
    chordGain.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.05);

    // Root + fifth (+ octave on open hits) slightly detuned for thick double-tracked width.
    const intervals = palmMute ? [0, 7] : [0, 7, 12];
    const detunes = [-5, 5];

    for (const interval of intervals) {
      const freq = midiToHz(rootMidi + interval);
      for (const detune of detunes) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = (interval === 12 ? 0.24 : 0.34) / detunes.length;
        osc.connect(g);
        g.connect(muteFilter);
        osc.start(time);
        osc.stop(time + durSec + 0.08);
      }
    }

    muteFilter.connect(chordGain);
    chordGain.connect(this.rhythmAmpIn);
  }

  private playLeadNote(time: number, midi: number, durSec: number, gainAmt: number, bendSemitones: number): void {
    if (!this.ctx || !this.leadAmpIn) return;
    const ctx = this.ctx;
    const baseHz = midiToHz(midi);
    const startHz = bendSemitones > 0 ? midiToHz(midi - bendSemitones) : baseHz;

    const oscA = ctx.createOscillator();
    oscA.type = "sawtooth";
    oscA.frequency.setValueAtTime(startHz, time);
    if (bendSemitones > 0) {
      oscA.frequency.exponentialRampToValueAtTime(baseHz, time + Math.min(0.14, durSec * 0.35));
    }

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(startHz * 1.003, time);
    if (bendSemitones > 0) {
      oscB.frequency.exponentialRampToValueAtTime(baseHz * 1.003, time + Math.min(0.14, durSec * 0.35));
    }

    // Expressive rock vibrato on held notes.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(baseHz * 0.011, time + Math.min(0.24, durSec * 0.6));
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.012);
    env.gain.exponentialRampToValueAtTime(gainAmt * 0.68, time + durSec * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.08);

    oscA.connect(env);
    oscB.connect(env);
    env.connect(this.leadAmpIn);

    const stopAt = time + durSec + 0.12;
    lfo.start(time);
    oscA.start(time);
    oscB.start(time);
    lfo.stop(stopAt);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
  }

  private playBass(time: number, midi: number, durSec: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;
    const freq = midiToHz(midi);

    const saw = ctx.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.value = freq;

    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = freq;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(680, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + durSec);
    lp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.04);

    saw.connect(lp);
    sub.connect(lp);
    lp.connect(env);
    env.connect(this.dryBus);

    saw.start(time);
    sub.start(time);
    saw.stop(time + durSec + 0.06);
    sub.stop(time + durSec + 0.06);
  }

  private playKick(time: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.11);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(time);
    osc.stop(time + 0.25);

    // Subtle beater attack click so kick cuts clearly through guitars.
    if (this.noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1950;
      bp.Q.value = 1.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(gainAmt * 0.22, time);
      cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.024);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(this.dryBus);
      click.start(time, Math.random() * 0.2, 0.03);
    }
  }

  private playSnare(time: number, gainAmt: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;

    // Snare shell body
    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(205, time);
    body.frequency.exponentialRampToValueAtTime(128, time + 0.09);
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(gainAmt * 0.72, time);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    body.connect(bodyEnv);
    bodyEnv.connect(this.dryBus);
    body.start(time);
    body.stop(time + 0.16);

    // Bright snare wire crack
    const wires = ctx.createBufferSource();
    wires.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1550;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2800;
    bp.Q.value = 0.85;
    const wEnv = ctx.createGain();
    wEnv.gain.setValueAtTime(gainAmt * 0.85, time);
    wEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.21);
    wires.connect(hp);
    hp.connect(bp);
    bp.connect(wEnv);
    wEnv.connect(this.dryBus);
    wEnv.connect(this.reverbBus);
    wires.start(time, Math.random() * 0.5, 0.24);
  }

  private playHiHat(time: number, gainAmt: number, halfOpen: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6800;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gainAmt, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + (halfOpen ? 0.16 : 0.055));
    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.22;

    src.connect(hp);
    hp.connect(env);
    env.connect(pan);
    pan.connect(this.dryBus);
    if (halfOpen) pan.connect(this.reverbBus);
    src.start(time, Math.random() * 0.6, halfOpen ? 0.18 : 0.07);
  }

  private playCrash(time: number, gainAmt: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus || !this.reverbBus) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 4400;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 6400;
    bp.Q.value = 0.6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 1.05);
    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.32;

    src.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(pan);
    pan.connect(this.dryBus);
    pan.connect(this.reverbBus);
    src.start(time, Math.random() * 0.3, 1.15);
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
