import type { VehicleDefinition, VehicleSimState } from "@iron-drift/shared";

/**
 * Procedural Web Audio synthesizer for Phase 1 driving feedback:
 *  - Engine rumble (sawtooth/triangle pair pitch-tracked to speed & boost)
 *  - Tire screech (bandpass-filtered white noise active during drift)
 *  - Boost turbine hiss
 *  - Impact thud on collision
 *
 * Unlocks cleanly on first user interaction and respects mute toggling.
 */
export class VehicleAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private boostGain: GainNode | null = null;
  private muted = false;
  private masterVolume = 0.7;
  private unlocked = false;

  private readonly unlockHandler: () => void;

  constructor() {
    this.unlockHandler = () => {
      this.unlock();
    };
    window.addEventListener("pointerdown", this.unlockHandler, { passive: true });
    window.addEventListener("keydown", this.unlockHandler, { passive: true });
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setVolume(volume: number): void {
    this.masterVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.7;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.32 * this.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.32 * this.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
    return this.muted;
  }

  private unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.32 * this.masterVolume;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Engine dual oscillators through warm lowpass
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 340;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = "sawtooth";
    oscA.frequency.value = 58;
    oscA.connect(engineFilter);
    oscA.start();

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 116;
    oscB.connect(engineFilter);
    oscB.start();

    this.engineOscA = oscA;
    this.engineOscB = oscB;
    this.engineGain = engineGain;

    // Looping noise buffer for tire screech & boost turbine
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const screechSource = ctx.createBufferSource();
    screechSource.buffer = noiseBuffer;
    screechSource.loop = true;
    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = "bandpass";
    screechFilter.frequency.value = 1750;
    screechFilter.Q.value = 3.2;
    const screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    screechSource.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(master);
    screechSource.start();
    this.screechGain = screechGain;

    const boostSource = ctx.createBufferSource();
    boostSource.buffer = noiseBuffer;
    boostSource.loop = true;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = "bandpass";
    boostFilter.frequency.value = 620;
    boostFilter.Q.value = 0.8;
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0;
    boostSource.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(master);
    boostSource.start();
    this.boostGain = boostGain;

    this.unlocked = true;
  }

  update(state: VehicleSimState, config: VehicleDefinition): void {
    if (!this.ctx || !this.unlocked || !this.engineOscA || !this.engineOscB) {
      return;
    }
    const now = this.ctx.currentTime;
    const speedRatio = Math.min(1.4, state.speed / config.topSpeed);
    const basePitch =
      config.id === "viper" ? 72 : config.id === "bruiser" ? 54 : 40;

    const freq = basePitch + speedRatio * basePitch * 2.1 + (state.isBoosting ? 24 : 0);
    this.engineOscA.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineOscB.frequency.setTargetAtTime(freq * 2.02, now, 0.05);
    this.engineGain?.gain.setTargetAtTime(0.08 + Math.min(0.14, speedRatio * 0.12), now, 0.06);

    const screechTarget =
      state.isDrifting && state.speed > 7
        ? Math.min(0.24, (state.speed / config.topSpeed) * 0.22)
        : 0;
    this.screechGain?.gain.setTargetAtTime(screechTarget, now, 0.04);

    const boostTarget = state.isBoosting ? 0.18 : 0;
    this.boostGain?.gain.setTargetAtTime(boostTarget, now, 0.05);
  }

  playImpact(closingSpeed: number): void {
    if (!this.ctx || !this.masterGain || !this.unlocked || this.muted || closingSpeed < 2) {
      return;
    }
    const now = this.ctx.currentTime;
    const intensity = Math.min(1, closingSpeed / 30);

    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.55 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  destroy(): void {
    window.removeEventListener("pointerdown", this.unlockHandler);
    window.removeEventListener("keydown", this.unlockHandler);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
