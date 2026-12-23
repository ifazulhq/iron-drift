import * as pc from "playcanvas";

function makeSkidTreadTexture(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Two feathered rubber tread bands with subtle longitudinal grooves
    const drawBand = (cx: number, width: number): void => {
      const grad = ctx.createLinearGradient(cx - width, 0, cx + width, 0);
      grad.addColorStop(0, "rgba(12,12,14,0)");
      grad.addColorStop(0.2, "rgba(12,12,14,0.68)");
      grad.addColorStop(0.5, "rgba(8,8,10,0.82)");
      grad.addColorStop(0.8, "rgba(12,12,14,0.68)");
      grad.addColorStop(1, "rgba(12,12,14,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(cx - width, 0, width * 2, 128);
    };
    drawBand(36, 26);
    drawBand(92, 26);
    // Soft lengthwise edge fade so sequential quads blend smoothly
    ctx.globalCompositeOperation = "destination-in";
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0, "rgba(255,255,255,0.2)");
    vGrad.addColorStop(0.18, "rgba(255,255,255,1)");
    vGrad.addColorStop(0.82, "rgba(255,255,255,1)");
    vGrad.addColorStop(1, "rgba(255,255,255,0.2)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Fixed-size ring buffer pool for ground skid mark decals spawned
 * beneath rear tires while drifting or hard braking. Zero runtime allocation.
 */
export class SkidMarkPool {
  private readonly pool: pc.Entity[] = [];
  private readonly material: pc.StandardMaterial;
  private readonly texture: pc.Texture;
  private cursor = 0;
  private spawnAccum = 0;

  constructor(app: pc.Application, capacity = 160) {
    this.texture = makeSkidTreadTexture(app.graphicsDevice);

    this.material = new pc.StandardMaterial();
    this.material.diffuse = new pc.Color(0.06, 0.06, 0.07);
    this.material.opacityMap = this.texture;
    this.material.opacityMapChannel = "a";
    this.material.metalness = 0.0;
    this.material.gloss = 0.14;
    this.material.useMetalness = true;
    this.material.opacity = 0.78;
    this.material.blendType = pc.BLEND_NORMAL;
    this.material.depthWrite = false;
    this.material.update();

    for (let i = 0; i < capacity; i++) {
      const entity = new pc.Entity(`skid-${i}`);
      entity.addComponent("render", {
        type: "plane",
        material: this.material,
        castShadows: false,
        receiveShadows: true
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
    if (this.spawnAccum < 0.028) {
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

    this.placeOne(rearX - rightX * halfTrack, groundY + 0.028, rearZ - rightZ * halfTrack, yawDeg, wheelWidth);
    this.placeOne(rearX + rightX * halfTrack, groundY + 0.028, rearZ + rightZ * halfTrack, yawDeg, wheelWidth);
  }

  private placeOne(x: number, y: number, z: number, yawDeg: number, width: number): void {
    const entity = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    if (!entity) return;

    entity.setPosition(x, y, z);
    entity.setEulerAngles(0, yawDeg, 0);
    entity.setLocalScale(width * 1.15, 1, 1.18);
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
    this.texture.destroy();
  }
}
