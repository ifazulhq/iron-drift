import { PHYSICS_CONSTANTS } from "../constants/index.js";
import type { VehicleDefinition } from "../vehicles/index.js";
import type {
  SimulationScratch,
  VehicleInput,
  VehicleSimState
} from "./types.js";

const MIN_DRIFT_SPEED = 8;
const MAX_DT = 0.05; // Clamp runaway frames to 20 Hz minimum step stability

function approach(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}

function expSmooth(current: number, target: number, rate: number, dt: number): number {
  const alpha = 1 - Math.exp(-rate * dt);
  return current + (target - current) * alpha;
}

export function createVehicleState(
  id: string,
  config: VehicleDefinition,
  x = 0,
  y = 0,
  z = 0,
  yaw = 0
): VehicleSimState {
  return {
    id,
    vehicleId: config.id,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    yawRate: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speed: 0,
    boost: 50,
    isDrifting: false,
    isBoosting: false,
    driftDirection: 0,
    visualRearYawDeg: 0,
    visualBodyRollDeg: 0,
    visualBodyPitchDeg: 0,
    visualWheelSteerDeg: 0,
    wheelSpinRad: 0,
    suspensionOffset: 0,
    hp: config.maxHp,
    maxHp: config.maxHp,
    lastCollisionTime: -100
  };
}

export function resetVehicleState(
  state: VehicleSimState,
  config: VehicleDefinition,
  x = 0,
  y = 0,
  z = 0,
  yaw = 0
): void {
  state.vehicleId = config.id;
  state.x = x;
  state.y = y;
  state.z = z;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.yaw = yaw;
  state.yawRate = 0;
  state.forwardSpeed = 0;
  state.lateralSpeed = 0;
  state.speed = 0;
  state.boost = 50;
  state.isDrifting = false;
  state.isBoosting = false;
  state.driftDirection = 0;
  state.visualRearYawDeg = 0;
  state.visualBodyRollDeg = 0;
  state.visualBodyPitchDeg = 0;
  state.visualWheelSteerDeg = 0;
  state.wheelSpinRad = 0;
  state.suspensionOffset = 0;
  state.hp = config.maxHp;
  state.maxHp = config.maxHp;
  state.lastCollisionTime = -100;
}

/**
 * Computes unit forward & right vectors in PlayCanvas Y-up coordinates
 * where yaw = 0 faces -Z and positive yaw rotates counter-clockwise (+Y).
 */
export function updateBasisVectors(yaw: number, out: SimulationScratch): void {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  out.forwardX = -sinY;
  out.forwardZ = -cosY;
  out.rightX = cosY;
  out.rightZ = -sinY;
}

/**
 * Deterministic fixed-timestep vehicle simulation covering:
 *  - 1.4 Acceleration, braking, reverse, speed limits, rolling drag
 *  - 1.5 Speed-sensitive steering & yaw smoothing
 *  - 1.6 Arcade grip (forward / lateral velocity decomposition & friction)
 *  - 1.7 Drift (reduced lateral friction, 1.35x yaw, rear visual yaw, boost regen > 15 m/s)
 *  - 1.8 Boost (consumption 35/s, 1.8x accel, raised boost speed cap)
 *
 * Performs zero heap allocations per call.
 */
export interface VehicleEnvModifiers {
  readonly gripMultiplier?: number;
  readonly speedMultiplier?: number;
  readonly boostRegenBonus?: number;
  readonly boostRegenMultiplier?: number;
}

export function stepVehicleSimulation(
  state: VehicleSimState,
  input: VehicleInput,
  config: VehicleDefinition,
  rawDt: number,
  scratch: SimulationScratch,
  env?: VehicleEnvModifiers
): void {
  const dt = rawDt > MAX_DT ? MAX_DT : rawDt < 0 ? 0 : rawDt;
  if (dt === 0) return;

  const h = config.handling;
  const gripMult = env?.gripMultiplier ?? 1.0;
  const speedMult = env?.speedMultiplier ?? 1.0;
  const boostBonus = env?.boostRegenBonus ?? 0;
  const boostMult = env?.boostRegenMultiplier ?? 1.0;

  // --- Decompose velocity into local vehicle frame ---
  updateBasisVectors(state.yaw, scratch);
  const currentForward = state.vx * scratch.forwardX + state.vz * scratch.forwardZ;
  const currentLateral = state.vx * scratch.rightX + state.vz * scratch.rightZ;
  const currentSpeed = Math.hypot(state.vx, state.vz);

  // --- 1.8 Boost state & resource management ---
  const wantsBoost = input.boost && state.boost > 0.01 && input.brake <= 0.1;
  if (wantsBoost) {
    state.isBoosting = true;
    state.boost = Math.max(0, state.boost - PHYSICS_CONSTANTS.BOOST_CONSUMPTION_PER_SEC * dt);
  } else {
    state.isBoosting = false;
  }

  // --- 1.7 Drift activation ---
  const canDrift = input.drift && currentForward > MIN_DRIFT_SPEED && Math.abs(input.steer) > 0.05;
  const sustainingDrift =
    input.drift && state.isDrifting && currentForward > MIN_DRIFT_SPEED * 0.75;

  if (canDrift) {
    state.isDrifting = true;
    state.driftDirection = input.steer > 0 ? 1 : -1;
  } else if (sustainingDrift) {
    state.isDrifting = true;
    if (Math.abs(input.steer) > 0.2) {
      state.driftDirection = input.steer > 0 ? 1 : -1;
    }
  } else {
    state.isDrifting = false;
    state.driftDirection = 0;
  }

  // Drift boost generation ONLY above 15 m/s per specification
  if (state.isDrifting && currentSpeed > PHYSICS_CONSTANTS.DRIFT_BOOST_MIN_SPEED) {
    state.boost = Math.min(
      PHYSICS_CONSTANTS.BOOST_MAX,
      state.boost + PHYSICS_CONSTANTS.DRIFT_BOOST_GEN_PER_SEC * boostMult * dt
    );
  }

  // Optional environmental boost modifier (boost_surge / emp_blackout)
  if (boostBonus !== 0) {
    state.boost = Math.max(0, Math.min(PHYSICS_CONSTANTS.BOOST_MAX, state.boost + boostBonus * dt));
  }

  // --- 1.4 Longitudinal acceleration, braking, reverse ---
  const maxForwardSpeed = (state.isBoosting ? config.boostSpeed : config.topSpeed) * speedMult;
  const accelMultiplier = state.isBoosting ? PHYSICS_CONSTANTS.BOOST_ACCEL_MULTIPLIER : 1.0;

  // Mild arcade taper near top speed so acceleration feels snappy off the line
  const speedRatio = Math.min(1, Math.max(0, currentForward / maxForwardSpeed));
  const curveFactor = 1.0 - 0.32 * speedRatio * speedRatio;

  scratch.newForward = currentForward;

  if (input.throttle > 0 && input.brake <= 0.1) {
    if (currentForward < -0.5) {
      // Braking from reverse before accelerating forward
      scratch.newForward = approach(currentForward, 0, h.brakeDeceleration * dt);
    } else {
      const effectiveAccel = h.acceleration * accelMultiplier * curveFactor * input.throttle;
      scratch.accel = effectiveAccel;
      scratch.newForward = Math.min(maxForwardSpeed, currentForward + effectiveAccel * dt);
    }
  } else if (input.brake > 0) {
    if (currentForward > 0.5) {
      scratch.accel = -h.brakeDeceleration * input.brake;
      scratch.newForward = approach(currentForward, 0, h.brakeDeceleration * input.brake * dt);
    } else {
      scratch.accel = -h.reverseAcceleration * input.brake;
      scratch.newForward = Math.max(
        -h.maxReverseSpeed,
        currentForward - h.reverseAcceleration * input.brake * dt
      );
    }
  } else if (state.isBoosting) {
    // Holding boost alone still surges forward up to boost speed
    const effectiveAccel = h.acceleration * accelMultiplier * 0.85 * curveFactor;
    scratch.accel = effectiveAccel;
    scratch.newForward = Math.min(maxForwardSpeed, currentForward + effectiveAccel * dt);
  } else {
    scratch.accel = 0;
    scratch.newForward = currentForward * Math.exp(-h.coastDrag * dt * 0.35);
    if (Math.abs(scratch.newForward) < 0.05) {
      scratch.newForward = 0;
    }
  }

  // Softly bleed excess speed above cap when boost ends instead of hard-clamping
  if (!state.isBoosting && scratch.newForward > config.topSpeed) {
    scratch.newForward = approach(scratch.newForward, config.topSpeed, 14 * dt);
  }

  // --- 1.5 Speed-sensitive steering & yaw ---
  const absSpeed = Math.abs(currentForward);
  let speedSteerFactor = 0;
  if (absSpeed > h.minSteerSpeed) {
    const t = Math.min(1, (absSpeed - h.minSteerSpeed) / (h.fullSteerSpeed - h.minSteerSpeed));
    speedSteerFactor = 0.25 + 0.75 * t;
  }

  // Invert steering direction when reversing so controls feel natural
  const reverseSign = currentForward < -0.5 ? -1 : 1;
  const driftYawMult = state.isDrifting ? PHYSICS_CONSTANTS.DRIFT_YAW_MULTIPLIER : 1.0;

  scratch.targetYawRate = input.steer * config.turnRate * speedSteerFactor * driftYawMult * reverseSign;
  state.yawRate = expSmooth(state.yawRate, scratch.targetYawRate, h.steerResponse, dt);
  state.yaw += state.yawRate * dt;

  // Keep yaw bounded in [-PI, PI] for numerical stability
  if (state.yaw > Math.PI) state.yaw -= Math.PI * 2;
  else if (state.yaw < -Math.PI) state.yaw += Math.PI * 2;

  // --- 1.6 Arcade grip & lateral friction ---
  const lateralFriction =
    (state.isDrifting
      ? PHYSICS_CONSTANTS.DRIFT_LATERAL_FRICTION
      : PHYSICS_CONSTANTS.LATERAL_FRICTION) * gripMult;

  scratch.newLateral = currentLateral * Math.exp(-lateralFriction * dt);

  // Subtle lateral kick when initiating/holding a drift slide
  if (state.isDrifting && Math.abs(input.steer) > 0.05) {
    scratch.newLateral += -state.driftDirection * Math.min(8, absSpeed * 0.25) * dt * 2.2;
  }

  if (Math.abs(scratch.newLateral) < 0.01) {
    scratch.newLateral = 0;
  }

  // Recombine velocity along updated heading
  updateBasisVectors(state.yaw, scratch);
  state.vx = scratch.forwardX * scratch.newForward + scratch.rightX * scratch.newLateral;
  state.vz = scratch.forwardZ * scratch.newForward + scratch.rightZ * scratch.newLateral;

  // Integrate position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Update readouts
  state.forwardSpeed = scratch.newForward;
  state.lateralSpeed = scratch.newLateral;
  state.speed = Math.hypot(state.vx, state.vz);

  // --- 1.11 Visual feedback state (smoothed, shared for deterministic previews) ---
  scratch.targetRearYaw = state.isDrifting
    ? state.driftDirection * PHYSICS_CONSTANTS.DRIFT_VISUAL_REAR_YAW_DEG
    : 0;
  state.visualRearYawDeg = expSmooth(state.visualRearYawDeg, scratch.targetRearYaw, 8.5, dt);

  scratch.targetRoll = Math.max(-7, Math.min(7, -state.yawRate * 2.6 * (0.35 + speedRatio * 0.65)));
  state.visualBodyRollDeg = expSmooth(state.visualBodyRollDeg, scratch.targetRoll, 10, dt);

  scratch.targetPitch = state.isBoosting
    ? -3.4
    : Math.max(-3.0, Math.min(4.0, -scratch.accel * 0.09));
  state.visualBodyPitchDeg = expSmooth(state.visualBodyPitchDeg, scratch.targetPitch, 9, dt);

  scratch.targetSteerDeg = input.steer * 28;
  state.visualWheelSteerDeg = expSmooth(state.visualWheelSteerDeg, scratch.targetSteerDeg, 14, dt);

  // Wheel rotation radians based on forward distance / wheel circumference
  state.wheelSpinRad += (state.forwardSpeed / config.dimensions.wheelRadius) * dt;
  if (state.wheelSpinRad > Math.PI * 200 || state.wheelSpinRad < -Math.PI * 200) {
    state.wheelSpinRad = state.wheelSpinRad % (Math.PI * 2);
  }

  // Subtle suspension harmonic wobble proportional to speed
  const speedNorm = Math.min(1, state.speed / config.topSpeed);
  state.suspensionOffset =
    Math.sin(state.wheelSpinRad * 0.45) * 0.014 * speedNorm +
    (state.isBoosting ? 0.015 : 0);
}
