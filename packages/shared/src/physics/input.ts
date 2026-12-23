import type { VehicleInput } from "./types.js";

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampSteer(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= -1) return -1;
  if (value >= 1) return 1;
  return value;
}

export function createEmptyInput(): VehicleInput {
  return {
    throttle: 0,
    brake: 0,
    steer: 0,
    drift: false,
    boost: false
  };
}

/**
 * Sanitizes untrusted or device-sourced input into strict simulation bounds.
 * Mutates `out` in-place to avoid per-tick allocations.
 */
export function sanitizeVehicleInput(source: Partial<VehicleInput>, out: VehicleInput): VehicleInput {
  out.throttle = clamp01(source.throttle ?? 0);
  out.brake = clamp01(source.brake ?? 0);
  out.steer = clampSteer(source.steer ?? 0);
  out.drift = Boolean(source.drift);
  out.boost = Boolean(source.boost);
  return out;
}

export function copyVehicleInput(source: VehicleInput, out: VehicleInput): VehicleInput {
  out.throttle = source.throttle;
  out.brake = source.brake;
  out.steer = source.steer;
  out.drift = source.drift;
  out.boost = source.boost;
  return out;
}
