import * as pc from "playcanvas";
import { NETWORK_CONSTANTS } from "@iron-drift/shared";

export interface RemoteSnapshot {
  readonly timeMs: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly yaw: number;
  readonly visualRearYawDeg: number;
  readonly visualBodyRollDeg: number;
  readonly visualBodyPitchDeg: number;
  readonly visualWheelSteerDeg: number;
  readonly wheelSpinRad: number;
}

export interface InterpolatedTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  visualRearYawDeg: number;
  visualBodyRollDeg: number;
  visualBodyPitchDeg: number;
  visualWheelSteerDeg: number;
  wheelSpinRad: number;
}

const MAX_BUFFER_LEN = 20;
const MAX_EXTRAPOLATION_MS = 150;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Snapshot buffer + cubic Hermite position interpolation + quaternion SLERP
 * rotation smoothing with bounded extrapolation for remote networked vehicles.
 */
export class SnapshotInterpolator {
  private readonly buffers = new Map<string, RemoteSnapshot[]>();
  private readonly qA = new pc.Quat();
  private readonly qB = new pc.Quat();
  private readonly qOut = new pc.Quat();
  private readonly eulerOut = new pc.Vec3();
  private bufferDelayMs: number = NETWORK_CONSTANTS.INTERPOLATION_BUFFER_MS; // 100ms initial

  setBufferDelayMs(delayMs: number): void {
    this.bufferDelayMs = Math.max(60, Math.min(240, delayMs));
  }

  getBufferDelayMs(): number {
    return this.bufferDelayMs;
  }

  push(entityId: string, snapshot: RemoteSnapshot): void {
    let list = this.buffers.get(entityId);
    if (!list) {
      list = [];
      this.buffers.set(entityId, list);
    }

    const last = list[list.length - 1];
    if (last && snapshot.timeMs <= last.timeMs) {
      // Ignore duplicate or out-of-order snapshot timestamps
      return;
    }

    list.push(snapshot);
    if (list.length > MAX_BUFFER_LEN) {
      list.shift();
    }
  }

  remove(entityId: string): void {
    this.buffers.delete(entityId);
  }

  clear(): void {
    this.buffers.clear();
  }

  /**
   * Samples smoothed remote transform at `renderTimeMs - bufferDelayMs`.
   * Mutates `out` in-place to minimize garbage collection.
   */
  sample(
    entityId: string,
    renderTimeMs: number,
    out: InterpolatedTransform
  ): boolean {
    const list = this.buffers.get(entityId);
    if (!list || list.length === 0) {
      return false;
    }

    const targetTime = renderTimeMs - this.bufferDelayMs;
    const first = list[0];
    const last = list[list.length - 1];
    if (!first || !last) return false;

    if (list.length === 1 || targetTime <= first.timeMs) {
      this.copySnapshot(first, out);
      return true;
    }

    // Bounded extrapolation past newest snapshot if packets arrive late
    if (targetTime >= last.timeMs) {
      const extrapMs = Math.min(MAX_EXTRAPOLATION_MS, targetTime - last.timeMs);
      const extrapSec = extrapMs / 1000;
      out.x = last.x + last.vx * extrapSec;
      out.y = last.y + last.vy * extrapSec;
      out.z = last.z + last.vz * extrapSec;
      out.yaw = last.yaw;
      out.visualRearYawDeg = last.visualRearYawDeg;
      out.visualBodyRollDeg = last.visualBodyRollDeg;
      out.visualBodyPitchDeg = last.visualBodyPitchDeg;
      out.visualWheelSteerDeg = last.visualWheelSteerDeg;
      out.wheelSpinRad = last.wheelSpinRad;
      return true;
    }

    // Find bracketing snapshots [a, b]
    let a = first;
    let b = last;
    for (let i = 0; i < list.length - 1; i++) {
      const s0 = list[i];
      const s1 = list[i + 1];
      if (!s0 || !s1) continue;
      if (targetTime >= s0.timeMs && targetTime <= s1.timeMs) {
        a = s0;
        b = s1;
        break;
      }
    }

    const spanMs = Math.max(1, b.timeMs - a.timeMs);
    const t = (targetTime - a.timeMs) / spanMs;
    const dtSec = spanMs / 1000;

    // Cubic Hermite basis for smooth velocity-preserving motion
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    out.x = h00 * a.x + h10 * (a.vx * dtSec) + h01 * b.x + h11 * (b.vx * dtSec);
    out.y = a.y + (b.y - a.y) * t;
    out.z = h00 * a.z + h10 * (a.vz * dtSec) + h01 * b.z + h11 * (b.vz * dtSec);

    // Quaternion SLERP for yaw rotation (eliminates ±π discontinuity)
    this.qA.setFromEulerAngles(0, a.yaw * RAD_TO_DEG, 0);
    this.qB.setFromEulerAngles(0, b.yaw * RAD_TO_DEG, 0);
    this.qOut.slerp(this.qA, this.qB, t);
    this.qOut.getEulerAngles(this.eulerOut);
    out.yaw = this.eulerOut.y * DEG_TO_RAD;

    out.visualRearYawDeg = a.visualRearYawDeg + (b.visualRearYawDeg - a.visualRearYawDeg) * t;
    out.visualBodyRollDeg = a.visualBodyRollDeg + (b.visualBodyRollDeg - a.visualBodyRollDeg) * t;
    out.visualBodyPitchDeg = a.visualBodyPitchDeg + (b.visualBodyPitchDeg - a.visualBodyPitchDeg) * t;
    out.visualWheelSteerDeg = a.visualWheelSteerDeg + (b.visualWheelSteerDeg - a.visualWheelSteerDeg) * t;
    out.wheelSpinRad = a.wheelSpinRad + (b.wheelSpinRad - a.wheelSpinRad) * t;
    return true;
  }

  private copySnapshot(s: RemoteSnapshot, out: InterpolatedTransform): void {
    out.x = s.x;
    out.y = s.y;
    out.z = s.z;
    out.yaw = s.yaw;
    out.visualRearYawDeg = s.visualRearYawDeg;
    out.visualBodyRollDeg = s.visualBodyRollDeg;
    out.visualBodyPitchDeg = s.visualBodyPitchDeg;
    out.visualWheelSteerDeg = s.visualWheelSteerDeg;
    out.wheelSpinRad = s.wheelSpinRad;
  }
}
