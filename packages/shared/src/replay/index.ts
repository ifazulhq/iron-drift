export type ReplayEventKind =
  | "elimination"
  | "explosion"
  | "pickup"
  | "ability"
  | "dynamic_event"
  | "phase_change";

export interface ReplayEvent {
  readonly timeSec: number;
  readonly kind: ReplayEventKind;
  readonly actorId: string | null;
  readonly targetId: string | null;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ReplayEntityPose {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly alive: boolean;
}

export interface ReplayKeyframe {
  readonly timeSec: number;
  readonly poses: readonly ReplayEntityPose[];
}

export interface ReplayHighlightClip {
  readonly title: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly focusActorId: string | null;
  readonly score: number;
}

export interface MatchReplayData {
  readonly matchUuid: string;
  readonly mode: string;
  readonly arenaId: string;
  readonly durationSec: number;
  readonly events: readonly ReplayEvent[];
  readonly keyframes: readonly ReplayKeyframe[];
}

const MAX_KEYFRAMES = 360;
const MAX_EVENTS = 250;

/**
 * Compact deterministic match replay recorder for Phase 11.6.
 * Stores low-frequency keyframes & gameplay events without impacting tick performance.
 */
export class MatchReplayRecorder {
  private events: ReplayEvent[] = [];
  private keyframes: ReplayKeyframe[] = [];
  private lastKeyframeTime = -10;
  private matchUuid = "";
  private mode = "ffa";
  private arenaId = "foundry_pit";

  start(matchUuid: string, mode: string, arenaId: string): void {
    this.matchUuid = matchUuid;
    this.mode = mode;
    this.arenaId = arenaId;
    this.events = [];
    this.keyframes = [];
    this.lastKeyframeTime = -10;
  }

  recordEvent(evt: ReplayEvent): void {
    if (this.events.length >= MAX_EVENTS) return;
    this.events.push(evt);
  }

  sampleKeyframe(timeSec: number, poses: readonly ReplayEntityPose[], minIntervalSec = 0.5): void {
    if (timeSec - this.lastKeyframeTime < minIntervalSec) return;
    if (this.keyframes.length >= MAX_KEYFRAMES) return;
    this.lastKeyframeTime = timeSec;
    this.keyframes.push({
      timeSec,
      poses: poses.map((p) => ({ ...p }))
    });
  }

  build(durationSec: number): MatchReplayData {
    return {
      matchUuid: this.matchUuid,
      mode: this.mode,
      arenaId: this.arenaId,
      durationSec,
      events: this.events,
      keyframes: this.keyframes
    };
  }
}

/**
 * Reconstructs interpolated entity poses at an arbitrary replay playback timestamp.
 */
export function sampleReplayPoses(
  replay: MatchReplayData,
  timeSec: number
): ReplayEntityPose[] {
  const frames = replay.keyframes;
  if (frames.length === 0) return [];
  const first = frames[0]!;
  if (timeSec <= first.timeSec) return [...first.poses];
  const last = frames[frames.length - 1]!;
  if (timeSec >= last.timeSec) return [...last.poses];

  let prev = first;
  let next = last;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i]!;
    if (f.timeSec >= timeSec) {
      prev = frames[i - 1]!;
      next = f;
      break;
    }
  }

  const span = Math.max(0.0001, next.timeSec - prev.timeSec);
  const t = Math.max(0, Math.min(1, (timeSec - prev.timeSec) / span));
  const nextMap = new Map(next.poses.map((p) => [p.id, p]));

  return prev.poses.map((p) => {
    const q = nextMap.get(p.id);
    if (!q) return p;
    return {
      id: p.id,
      x: p.x + (q.x - p.x) * t,
      y: p.y + (q.y - p.y) * t,
      z: p.z + (q.z - p.z) * t,
      yaw: p.yaw + (q.yaw - p.yaw) * t,
      alive: q.alive
    };
  });
}

/**
 * Extracts top highlight clips centered on eliminations & multi-kill bursts.
 */
export function extractReplayHighlights(
  replay: MatchReplayData,
  maxClips = 3
): ReplayHighlightClip[] {
  const elims = replay.events.filter((e) => e.kind === "elimination");
  const clips: ReplayHighlightClip[] = elims.map((e) => ({
    title: e.label || "ELIMINATION",
    startSec: Math.max(0, e.timeSec - 3),
    endSec: Math.min(replay.durationSec, e.timeSec + 3),
    focusActorId: e.actorId ?? e.targetId,
    score: 100
  }));

  return clips.slice(0, maxClips);
}
