import * as pc from "playcanvas";
import {
  PHYSICS_CONSTANTS,
  type ArenaBounds,
  type ObstacleBox,
  type VehicleDefinition,
  type VehicleSimState
} from "@iron-drift/shared";

/**
 * Third-person spring-arm chase camera with dynamic boost FOV (60° -> 72°),
 * obstacle/wall pullback avoidance, speed lag, and decaying impact shake.
 * Uses preallocated vectors to avoid GC pressure.
 */
export class ChaseCamera {
  readonly entity: pc.Entity;
  private readonly cameraComp: pc.CameraComponent;

  private readonly currentPos = new pc.Vec3(0, 5, 11);
  private readonly desiredPos = new pc.Vec3();
  private readonly currentLook = new pc.Vec3(0, 1.2, 0);
  private readonly desiredLook = new pc.Vec3();
  private readonly shakeOffset = new pc.Vec3();
  private readonly forward = new pc.Vec3();
  private readonly right = new pc.Vec3();

  private currentFov: number = PHYSICS_CONSTANTS.BASE_FOV_DEG;
  private shakeIntensity = 0;
  private shakePhase = 0;
  private rumblePhase = 0;
  private fovShockPunch = 0;
  private rollShakeDeg = 0;
  private zKickOffset = 0;
  private speedFeelEnabled = true;
  private initialized = false;

  constructor(app: pc.Application, clearColorHex: string) {
    this.entity = new pc.Entity("chase-camera");
    this.entity.addComponent("camera", {
      clearColor: new pc.Color().fromString(clearColorHex),
      fov: PHYSICS_CONSTANTS.BASE_FOV_DEG,
      nearClip: 0.2,
      farClip: 420
    });
    const comp = this.entity.camera;
    if (!comp) {
      throw new Error("Failed to attach PlayCanvas camera component");
    }
    this.cameraComp = comp;
    app.root.addChild(this.entity);
  }

  addShake(intensity: number): void {
    this.shakeIntensity = Math.min(2.15, this.shakeIntensity + intensity);
  }

  /** Heavy blast concussion vibration with Z kickback, subtle camera roll tilt & FOV shock punch. */
  addConcussion(intensity: number, fovPunchDeg = 0, zKick = 0.25): void {
    this.shakeIntensity = Math.min(2.2, this.shakeIntensity + intensity);
    this.fovShockPunch = Math.min(8.5, Math.max(this.fovShockPunch, fovPunchDeg));
    this.zKickOffset = Math.min(1.1, Math.max(this.zKickOffset, zKick));
    this.rollShakeDeg = Math.min(3.2, Math.max(this.rollShakeDeg, intensity * 1.45));
  }

  setSpeedFeelEnabled(enabled: boolean): void {
    this.speedFeelEnabled = enabled;
  }

  snapTo(state: VehicleSimState, config: VehicleDefinition): void {
    this.initialized = false;
    this.update(state, config, 1 / 60, [], { halfWidth: 200, halfDepth: 200 });
  }

  update(
    state: VehicleSimState,
    config: VehicleDefinition,
    dt: number,
    obstacles: readonly ObstacleBox[],
    bounds: ArenaBounds
  ): void {
    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    this.forward.set(-sinY, 0, -cosY);
    this.right.set(cosY, 0, -sinY);

    // Slightly wider pullback for heavier vehicles
    const classScale =
      config.id === "titan" ? 1.22 : config.id === "bruiser" ? 1.08 : 1.0;
    const speedRatio = Math.min(1, state.speed / config.boostSpeed);

    const followDist = (8.6 + speedRatio * 1.45 + (state.isBoosting ? 0.8 : 0)) * classScale;
    const followHeight = (3.45 + speedRatio * 0.25) * classScale;

    // Slight lateral drift swing so player sees inside the slide
    const driftLead = state.visualRearYawDeg * 0.045;

    this.desiredLook.set(
      state.x + this.forward.x * (3.2 + speedRatio * 1.8) + this.right.x * driftLead,
      state.y + config.attachments.cameraAnchor.y,
      state.z + this.forward.z * (3.2 + speedRatio * 1.8) + this.right.z * driftLead
    );

    this.desiredPos.set(
      state.x - this.forward.x * followDist + this.right.x * driftLead * 0.5,
      state.y + followHeight,
      state.z - this.forward.z * followDist + this.right.z * driftLead * 0.5
    );

    // Wall & obstacle collision avoidance along arm from vehicle anchor to desired camera position
    this.applyCollisionAvoidance(state, config, obstacles, bounds);

    if (!this.initialized) {
      this.currentPos.copy(this.desiredPos);
      this.currentLook.copy(this.desiredLook);
      this.initialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-8.5 * dt);
      const lookAlpha = 1 - Math.exp(-13.0 * dt);
      this.currentPos.lerp(this.currentPos, this.desiredPos, posAlpha);
      this.currentLook.lerp(this.currentLook, this.desiredLook, lookAlpha);
    }

    // Dynamic FOV: 60° base -> 72° while boosting + blast shockwave FOV kick
    const targetFov =
      (state.isBoosting
        ? PHYSICS_CONSTANTS.BOOST_FOV_DEG
        : PHYSICS_CONSTANTS.BASE_FOV_DEG + speedRatio * 4.5) + this.fovShockPunch;
    const fovAlpha = 1 - Math.exp(-8.0 * dt);
    this.currentFov += (targetFov - this.currentFov) * fovAlpha;
    this.cameraComp.fov = this.currentFov;
    this.fovShockPunch *= Math.exp(-6.2 * dt);

    // Decaying multi-frequency impact shake + high-speed chassis rumble + roll & Z kickback
    let rx = 0;
    let ry = 0;
    if (this.speedFeelEnabled && speedRatio > 0.65) {
      this.rumblePhase += dt * 56;
      const rAmp = ((speedRatio - 0.65) / 0.35) * (state.isBoosting ? 0.068 : 0.03);
      rx = Math.sin(this.rumblePhase * 1.3) * rAmp;
      ry = Math.cos(this.rumblePhase * 1.9) * rAmp * 0.7;
    }

    let rollAngle = 0;
    if (this.shakeIntensity > 0.005) {
      this.shakePhase += dt * 64;
      // Blend heavy bass shock thump with high-frequency chassis vibration
      const bassX = Math.sin(this.shakePhase * 0.55) * 0.28;
      const bassY = Math.cos(this.shakePhase * 0.72) * 0.24;
      const vibX = Math.sin(this.shakePhase * 1.95) * 0.18;
      const vibY = Math.cos(this.shakePhase * 2.45) * 0.14;
      const sx = (bassX + vibX) * this.shakeIntensity;
      const sy = (bassY + vibY) * this.shakeIntensity;
      this.shakeOffset.set(
        sx + rx - this.forward.x * this.zKickOffset,
        sy + ry,
        -this.forward.z * this.zKickOffset
      );
      rollAngle = Math.sin(this.shakePhase * 1.15) * this.rollShakeDeg;
      this.shakeIntensity *= Math.exp(-5.4 * dt);
      this.rollShakeDeg *= Math.exp(-6.0 * dt);
      this.zKickOffset *= Math.exp(-9.5 * dt);
    } else {
      this.shakeIntensity = 0;
      this.rollShakeDeg = 0;
      this.zKickOffset = 0;
      this.shakeOffset.set(rx, ry, 0);
    }

    this.entity.setPosition(
      this.currentPos.x + this.shakeOffset.x,
      Math.max(0.8, this.currentPos.y + this.shakeOffset.y),
      this.currentPos.z + this.shakeOffset.z
    );
    this.entity.lookAt(this.currentLook);
    if (Math.abs(rollAngle) > 0.02) {
      this.entity.rotateLocal(0, 0, rollAngle);
    }
  }

  private applyCollisionAvoidance(
    state: VehicleSimState,
    config: VehicleDefinition,
    obstacles: readonly ObstacleBox[],
    bounds: ArenaBounds
  ): void {
    const margin = 1.2;
    const maxX = bounds.halfWidth - margin;
    const maxZ = bounds.halfDepth - margin;
    const anchorX = state.x;
    const anchorZ = state.z;
    const dirX = this.desiredPos.x - anchorX;
    const dirZ = this.desiredPos.z - anchorZ;

    let minT = 1.0;

    // Arena wall pullback
    if (dirX > 1e-4 && this.desiredPos.x > maxX) {
      minT = Math.min(minT, (maxX - anchorX) / dirX);
    } else if (dirX < -1e-4 && this.desiredPos.x < -maxX) {
      minT = Math.min(minT, (-maxX - anchorX) / dirX);
    }
    if (dirZ > 1e-4 && this.desiredPos.z > maxZ) {
      minT = Math.min(minT, (maxZ - anchorZ) / dirZ);
    } else if (dirZ < -1e-4 && this.desiredPos.z < -maxZ) {
      minT = Math.min(minT, (-maxZ - anchorZ) / dirZ);
    }

    // Ray-slab intersection against static obstacles (XZ plane)
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (!obs || obs.maxY < 1.2) continue;

      const t = this.intersectSegmentAABB(
        anchorX,
        anchorZ,
        dirX,
        dirZ,
        obs.minX - 0.65,
        obs.maxX + 0.65,
        obs.minZ - 0.65,
        obs.maxZ + 0.65
      );
      if (t !== null && t < minT) {
        minT = Math.max(0.28, t - 0.04);
      }
    }

    if (minT < 1.0) {
      this.desiredPos.x = anchorX + dirX * minT;
      this.desiredPos.z = anchorZ + dirZ * minT;
      // Lift slightly when pulled close so vehicle remains readable
      this.desiredPos.y += (1 - minT) * (config.dimensions.height * 0.9);
    }
  }

  private intersectSegmentAABB(
    ox: number,
    oz: number,
    dx: number,
    dz: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): number | null {
    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) return null;
    } else {
      let tx1 = (minX - ox) / dx;
      let tx2 = (maxX - ox) / dx;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
      }
      tMin = Math.max(tMin, tx1);
      tMax = Math.min(tMax, tx2);
      if (tMin > tMax) return null;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) return null;
    } else {
      let tz1 = (minZ - oz) / dz;
      let tz2 = (maxZ - oz) / dz;
      if (tz1 > tz2) {
        const tmp = tz1;
        tz1 = tz2;
        tz2 = tmp;
      }
      tMin = Math.max(tMin, tz1);
      tMax = Math.min(tMax, tz2);
      if (tMin > tMax) return null;
    }

    return tMin;
  }

  destroy(): void {
    this.entity.destroy();
  }
}
