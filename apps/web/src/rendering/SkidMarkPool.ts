import * as pc from "playcanvas";

/**
 * Fixed-size ring buffer pool for ground skid mark quads spawned
 * beneath rear tires while drifting or hard braking. Zero runtime allocation.
 */
export class SkidMarkPool {
  private readonly pool: pc.Entity[] = [];
  private readonly material: pc.StandardMaterial;
  private cursor = 0;
  private spawnAccum = 0;

  constructor(app: pc.Application, capacity = 160) {
    this.material = new pc.StandardMaterial();
    this.material.diffuse = new pc.Color(0.05, 0.05, 0.06);
    this.material.metalness = 0.0;
    this.material.gloss = 0.1;
    this.material.useMetalness = true;
    this.material.opacity = 0.62;
    this.material.blendType = pc.BLEND_NORMAL;
    this.material.depthWrite = false;
    this.material.update();

    for (let i = 0; i < capacity; i++) {
      const entity = new pc.Entity(`skid-${i}`);
      entity.addComponent("render", {
        type: "plane",
        material: this.material
      });
      entity.enabled = false;
      app.root.addChild(entity);
      this.pool.push(entity);
    }
  }

  emitPair(
    x: number,
    z: number,
    yawRad: number,
    trackWidth: number,
    rearOffsetZ: number,
    wheelWidth: number,
    dt: number,
    groundY = 0
  ): void {
    this.spawnAccum += dt;
    if (this.spawnAccum < 0.032) {
      return;
    }
    this.spawnAccum = 0;

    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;
    const yawDeg = (yawRad * 180) / Math.PI;
    const halfTrack = trackWidth * 0.5;

    // Rear center position
    const rearX = x - fwdX * rearOffsetZ;
    const rearZ = z - fwdZ * rearOffsetZ;

    this.placeOne(rearX - rightX * halfTrack, groundY + 0.03, rearZ - rightZ * halfTrack, yawDeg, wheelWidth);
    this.placeOne(rearX + rightX * halfTrack, groundY + 0.03, rearZ + rightZ * halfTrack, yawDeg, wheelWidth);
  }

  private placeOne(x: number, y: number, z: number, yawDeg: number, width: number): void {
    const entity = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    if (!entity) return;

    entity.setPosition(x, y, z);
    entity.setEulerAngles(0, yawDeg, 0);
    entity.setLocalScale(width * 0.9, 1, 0.85);
    entity.enabled = true;
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      const entity = this.pool[i];
      if (entity) entity.enabled = false;
    }
    this.cursor = 0;
  }

  destroy(): void {
    for (const entity of this.pool) {
      entity.destroy();
    }
    this.material.destroy();
  }
}
