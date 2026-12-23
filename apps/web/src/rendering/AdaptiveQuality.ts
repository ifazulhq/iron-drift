/**
 * Hysteresis-stabilized adaptive DPR scaler for desktop and mobile WebGL 2.
 * Gently steps `maxPixelRatio` down when sustained FPS drops below threshold
 * and recovers back toward the user's preset ceiling once headroom returns.
 * Never alters gameplay simulation, physics, or the user's saved preset.
 */
export interface AdaptiveQualityConfig {
  readonly minScale?: number;
  readonly stepSize?: number;
  readonly targetLowFps?: number;
  readonly targetHighFps?: number;
  readonly downWindowSec?: number;
  readonly upWindowSec?: number;
  readonly emaAlpha?: number;
}

export class AdaptiveQualityScaler {
  private readonly minScale: number;
  private readonly stepSize: number;
  private readonly targetLowFps: number;
  private readonly targetHighFps: number;
  private readonly downWindowSec: number;
  private readonly upWindowSec: number;
  private readonly emaAlpha: number;

  private maxPixelRatioCeiling: number;
  private currentPixelRatio: number;
  private smoothedDt = 1 / 60;
  private lowTimer = 0;
  private highTimer = 0;

  constructor(initialCeiling: number, config: AdaptiveQualityConfig = {}) {
    this.minScale = config.minScale ?? 0.65;
    this.stepSize = config.stepSize ?? 0.1;
    this.targetLowFps = config.targetLowFps ?? 40;
    this.targetHighFps = config.targetHighFps ?? 56;
    this.downWindowSec = config.downWindowSec ?? 1.8;
    this.upWindowSec = config.upWindowSec ?? 3.5;
    this.emaAlpha = config.emaAlpha ?? 0.12;

    this.maxPixelRatioCeiling = Math.max(1.0, initialCeiling);
    this.currentPixelRatio = this.maxPixelRatioCeiling;
  }

  get pixelRatio(): number {
    return this.currentPixelRatio;
  }

  get ceiling(): number {
    return this.maxPixelRatioCeiling;
  }

  setCeiling(nextCeiling: number): number {
    this.maxPixelRatioCeiling = Math.max(1.0, nextCeiling);
    this.currentPixelRatio = this.maxPixelRatioCeiling;
    this.lowTimer = 0;
    this.highTimer = 0;
    return this.currentPixelRatio;
  }

  /**
   * Feeds one rendered frame delta time in seconds.
   * Returns a new pixel ratio when a step change occurred, otherwise null.
   */
  update(rawDt: number): number | null {
    if (!Number.isFinite(rawDt) || rawDt <= 0 || rawDt > 0.5) return null;

    this.smoothedDt = this.smoothedDt * (1 - this.emaAlpha) + rawDt * this.emaAlpha;
    const emaFps = 1 / Math.max(0.001, this.smoothedDt);
    const minRatio = Math.max(0.8, Math.min(1.0, this.maxPixelRatioCeiling * this.minScale));

    if (emaFps < this.targetLowFps) {
      this.highTimer = 0;
      this.lowTimer += rawDt;
      if (this.lowTimer >= this.downWindowSec && this.currentPixelRatio > minRatio + 0.001) {
        this.lowTimer = 0;
        const next = Math.max(minRatio, Math.round((this.currentPixelRatio - this.stepSize) * 100) / 100);
        if (next !== this.currentPixelRatio) {
          this.currentPixelRatio = next;
          return next;
        }
      }
    } else if (emaFps >= this.targetHighFps) {
      this.lowTimer = 0;
      this.highTimer += rawDt;
      if (
        this.highTimer >= this.upWindowSec &&
        this.currentPixelRatio < this.maxPixelRatioCeiling - 0.001
      ) {
        this.highTimer = 0;
        const next = Math.min(
          this.maxPixelRatioCeiling,
          Math.round((this.currentPixelRatio + this.stepSize) * 100) / 100
        );
        if (next !== this.currentPixelRatio) {
          this.currentPixelRatio = next;
          return next;
        }
      }
    } else {
      this.lowTimer = 0;
      this.highTimer = 0;
    }

    return null;
  }
}
