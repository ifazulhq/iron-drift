const MAX_TICK_SAMPLES = 300;

export interface TickTimingStats {
  readonly samples: number;
  readonly avgMs: number;
  readonly p95Ms: number;
  readonly maxMs: number;
}

export interface ServerMetricsSnapshot {
  readonly uptimeSeconds: number;
  readonly httpRequestsTotal: number;
  readonly suspiciousEventsTotal: number;
  readonly memoryMb: {
    readonly rss: number;
    readonly heapUsed: number;
    readonly heapTotal: number;
  };
  readonly simTick: TickTimingStats;
  readonly rooms: {
    readonly activeRooms: number;
    readonly totalPlayers: number;
    readonly totalSpectators: number;
  };
}

/**
 * Lightweight zero-dependency server telemetry & 30 Hz simulation tick profiler.
 */
class ServerMetrics {
  private readonly startTimeMs = Date.now();
  private httpRequests = 0;
  private suspiciousEvents = 0;
  private readonly tickSamples: number[] = [];
  private tickWriteIdx = 0;
  private lastWarnAtMs = 0;

  recordHttpRequest(): void {
    this.httpRequests++;
  }

  recordTickDurationMs(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs < 0) return;
    if (this.tickSamples.length < MAX_TICK_SAMPLES) {
      this.tickSamples.push(durationMs);
    } else {
      this.tickSamples[this.tickWriteIdx] = durationMs;
      this.tickWriteIdx = (this.tickWriteIdx + 1) % MAX_TICK_SAMPLES;
    }
  }

  logSuspiciousEvent(category: string, sessionId: string, detail: string): void {
    this.suspiciousEvents++;
    const now = Date.now();
    // Rate-limit console warning output so a spammy client cannot flood logs
    if (now - this.lastWarnAtMs >= 2000) {
      this.lastWarnAtMs = now;
      console.warn(`[IRON DRIFT][SEC] ${category} session=${sessionId}: ${detail}`);
    }
  }

  getTickStats(): TickTimingStats {
    const n = this.tickSamples.length;
    if (n === 0) {
      return { samples: 0, avgMs: 0, p95Ms: 0, maxMs: 0 };
    }
    let sum = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const v = this.tickSamples[i] ?? 0;
      sum += v;
      if (v > max) max = v;
    }
    const sorted = [...this.tickSamples].sort((a, b) => a - b);
    const p95Idx = Math.min(n - 1, Math.floor(n * 0.95));
    return {
      samples: n,
      avgMs: Number((sum / n).toFixed(3)),
      p95Ms: Number((sorted[p95Idx] ?? 0).toFixed(3)),
      maxMs: Number(max.toFixed(3))
    };
  }

  snapshot(roomCounts: {
    activeRooms: number;
    totalPlayers: number;
    totalSpectators: number;
  }): ServerMetricsSnapshot {
    const mem = process.memoryUsage();
    const toMb = (bytes: number) => Number((bytes / (1024 * 1024)).toFixed(2));
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startTimeMs) / 1000),
      httpRequestsTotal: this.httpRequests,
      suspiciousEventsTotal: this.suspiciousEvents,
      memoryMb: {
        rss: toMb(mem.rss),
        heapUsed: toMb(mem.heapUsed),
        heapTotal: toMb(mem.heapTotal)
      },
      simTick: this.getTickStats(),
      rooms: roomCounts
    };
  }
}

export const serverMetrics = new ServerMetrics();
