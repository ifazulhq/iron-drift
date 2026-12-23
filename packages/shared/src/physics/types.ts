import type { VehicleId } from "../types/index.js";

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface AttachmentPoints {
  readonly muzzleLeft: Vec3Like;
  readonly muzzleRight: Vec3Like;
  readonly rocketHardpoint: Vec3Like;
  readonly exhaustLeft: Vec3Like;
  readonly exhaustRight: Vec3Like;
  readonly mineDrop: Vec3Like;
  readonly cameraAnchor: Vec3Like;
}

export interface VehicleDimensions {
  readonly width: number;
  readonly height: number;
  readonly length: number;
  readonly wheelRadius: number;
  readonly wheelWidth: number;
  readonly wheelbase: number;
  readonly trackWidth: number;
  readonly groundClearance: number;
  readonly collisionRadius: number;
}

export interface VehicleHandlingParams {
  readonly mass: number;
  readonly acceleration: number;
  readonly brakeDeceleration: number;
  readonly reverseAcceleration: number;
  readonly maxReverseSpeed: number;
  readonly coastDrag: number;
  readonly steerResponse: number;
  readonly minSteerSpeed: number;
  readonly fullSteerSpeed: number;
}

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1 (also triggers reverse when stopped)
  steer: number; // -1 (right) .. +1 (left) around +Y yaw
  drift: boolean;
  boost: boolean;
}

export interface VehicleSimState {
  id: string;
  vehicleId: VehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number; // radians, 0 faces -Z; positive turns left (CCW around +Y)
  yawRate: number; // rad/s
  forwardSpeed: number; // signed m/s along forward vector
  lateralSpeed: number; // signed m/s along right vector
  speed: number; // magnitude m/s in XZ plane
  boost: number; // 0..100
  isDrifting: boolean;
  isBoosting: boolean;
  driftDirection: number; // -1, 0, +1
  visualRearYawDeg: number; // smoothed -20..+20 degrees
  visualBodyRollDeg: number; // smoothed lateral roll
  visualBodyPitchDeg: number; // smoothed accel/brake pitch
  visualWheelSteerDeg: number; // smoothed front wheel steer angle
  wheelSpinRad: number; // cumulative wheel rotation
  suspensionOffset: number; // vertical bounce offset
  hp: number;
  maxHp: number;
  lastCollisionTime: number;
}

export interface ObstacleBox {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface ArenaBounds {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

export interface CollisionEvent {
  readonly kind: "obstacle" | "vehicle" | "boundary";
  readonly entityA: string;
  readonly entityB: string;
  readonly normalX: number;
  readonly normalZ: number;
  readonly contactX: number;
  readonly contactZ: number;
  readonly closingSpeed: number;
  readonly timestamp: number;
}

export interface SimulationScratch {
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  accel: number;
  newForward: number;
  newLateral: number;
  targetYawRate: number;
  targetRearYaw: number;
  targetRoll: number;
  targetPitch: number;
  targetSteerDeg: number;
}

export function createSimulationScratch(): SimulationScratch {
  return {
    forwardX: 0,
    forwardZ: -1,
    rightX: 1,
    rightZ: 0,
    accel: 0,
    newForward: 0,
    newLateral: 0,
    targetYawRate: 0,
    targetRearYaw: 0,
    targetRoll: 0,
    targetPitch: 0,
    targetSteerDeg: 0
  };
}
