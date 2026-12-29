/**
 * Procedural Web Audio combat SFX synthesizer (autocannon, rocket, mine,
 * explosion, EMP sweep, nano-repair chime, hit marker tick, kill chord, ability).
 */
export class CombatAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterVolume = 0.7;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  setVolume(volume: number): void {
    this.masterVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.7;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    volume: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    gain.gain.setValueAtTime(Math.max(0.0005, volume * this.masterVolume), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playAutocannon(): void {
    this.tone("square", 340, 95, 0.07, 0.08);
  }

  playRocketLaunch(): void {
    this.tone("sawtooth", 180, 520, 0.22, 0.14);
  }

  playMineDrop(): void {
    this.tone("triangle", 520, 260, 0.12, 0.12);
  }

  playEmp(): void {
    this.tone("sawtooth", 920, 75, 0.42, 0.18);
    this.tone("sine", 140, 45, 0.45, 0.2);
  }

  playRepair(): void {
    this.tone("sine", 520, 880, 0.2, 0.14);
    this.tone("triangle", 760, 1120, 0.26, 0.09);
  }

  playExplosion(big = false): void {
    this.tone("sawtooth", big ? 110 : 140, 28, big ? 0.55 : 0.34, big ? 0.28 : 0.2);
    this.tone("triangle", big ? 80 : 100, 24, big ? 0.6 : 0.38, big ? 0.24 : 0.16);
  }

  playHitMarker(): void {
    this.tone("triangle", 1280, 940, 0.045, 0.09);
  }

  playKillConfirm(): void {
    this.tone("triangle", 520, 780, 0.18, 0.16);
    this.tone("sine", 780, 1040, 0.24, 0.14);
  }

  playAbility(): void {
    this.tone("sawtooth", 240, 680, 0.2, 0.13);
  }

  playPickup(): void {
    this.tone("sine", 620, 980, 0.12, 0.12);
  }

  playCountdownTick(isFinal = false): void {
    if (isFinal) {
      this.tone("triangle", 880, 820, 0.22, 0.18);
      this.tone("sine", 220, 110, 0.18, 0.12);
    } else {
      this.tone("triangle", 640, 580, 0.16, 0.14);
    }
  }

  playGoSting(): void {
    this.tone("sawtooth", 440, 880, 0.34, 0.14);
    this.tone("triangle", 554.37, 1108.73, 0.38, 0.12);
    this.tone("sine", 659.25, 1318.51, 0.44, 0.15);
  }

  playVictoryFanfare(): void {
    const notes: ReadonlyArray<[number, number]> = [
      [523.25, 0],
      [659.25, 0.12],
      [783.99, 0.24],
      [1046.5, 0.38]
    ];
    for (const [freq, delay] of notes) {
      window.setTimeout(() => {
        this.tone("triangle", freq, freq * 1.01, delay === 0.38 ? 0.65 : 0.22, 0.15);
        this.tone("sine", freq * 0.5, freq * 0.5, 0.3, 0.08);
      }, delay * 1000);
    }
  }

  playGameOverSting(): void {
    const notes: ReadonlyArray<[number, number]> = [
      [392.0, 0],
      [349.23, 0.16],
      [311.13, 0.32],
      [261.63, 0.5]
    ];
    for (const [freq, delay] of notes) {
      window.setTimeout(() => {
        this.tone("sawtooth", freq, freq * 0.96, delay === 0.5 ? 0.65 : 0.22, 0.1);
      }, delay * 1000);
    }
  }

  /** Punchy procedural garage ignition & V8 exhaust bark for the boot shutter reveal. */
  playIgnitionRev(): void {
    // Starter solenoid chirp
    this.tone("triangle", 220, 420, 0.09, 0.12);
    // Low-end V8 ignition boom + upward throttle rev
    window.setTimeout(() => {
      this.tone("sawtooth", 48, 128, 0.42, 0.19);
      this.tone("triangle", 96, 256, 0.48, 0.14);
      this.tone("sine", 62, 165, 0.38, 0.18);
    }, 85);
    // Quick settle rumble
    window.setTimeout(() => {
      this.tone("sawtooth", 118, 56, 0.52, 0.14);
      this.tone("triangle", 210, 88, 0.42, 0.09);
    }, 480);
  }

  destroy(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
