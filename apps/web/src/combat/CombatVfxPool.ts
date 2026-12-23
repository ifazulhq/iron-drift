import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  type ExplosionEvent,
  type MineState,
  type PickupState,
  type ProjectileState
} from "@iron-drift/shared";

interface ActiveExplosion {
  group: pc.Entity;
  core: pc.Entity;
  ring: pc.Entity;
  smoke: pc.Entity;
  coreMat: pc.StandardMaterial;
  ringMat: pc.StandardMaterial;
  smokeMat: pc.StandardMaterial;
  age: number;
  duration: number;
  maxScale: number;
  active: boolean;
}

function makeGlowMat(
  colorHex: string,
  emissiveHex: string,
  intensity: number,
  additive = false
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(colorHex);
  mat.emissive = new pc.Color().fromString(emissiveHex);
  mat.emissiveIntensity = intensity;
  mat.metalness = 0.15;
  mat.gloss = 0.72;
  mat.useMetalness = true;
  if (additive) {
    mat.blendType = pc.BLEND_ADDITIVEALPHA;
    mat.depthWrite = false;
  }
  mat.update();
  return mat;
}

function makeRadialSoftTex(
  device: pc.GraphicsDevice,
  innerRgba: string,
  midRgba: string
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.38, midRgba);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new pc.Texture(device, {
    width: 128,
    height: 128,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Zero-allocation runtime object pool for combat projectiles, mines,
 * pickup holographic icons + halo rings, and layered explosions
 * (additive fireball core + expanding flat shockwave torus ring + soft smoke plume).
 */
export class CombatVfxPool {
  private readonly bolts: pc.Entity[] = [];
  private readonly rockets: pc.Entity[] = [];
  private readonly mines: pc.Entity[] = [];
  private readonly mineHalos: pc.Entity[] = [];
  private readonly pickupIcons: pc.Entity[] = [];
  private readonly pickupHalos: pc.Entity[] = [];
  private readonly explosions: ActiveExplosion[] = [];
  private readonly sharedMaterials: pc.StandardMaterial[] = [];
  private readonly ownedMeshes: pc.Mesh[] = [];
  private readonly ownedTextures: pc.Texture[] = [];

  private readonly boltMat: pc.StandardMaterial;
  private readonly rocketBodyMat: pc.StandardMaterial;
  private readonly rocketFlameMat: pc.StandardMaterial;
  private readonly mineArmedMat: pc.StandardMaterial;
  private readonly mineIdleMat: pc.StandardMaterial;
  private readonly pickupMatRocket: pc.StandardMaterial;
  private readonly pickupMatMine: pc.StandardMaterial;
  private readonly pickupMatEmp: pc.StandardMaterial;
  private readonly pickupMatRepair: pc.StandardMaterial;
  private readonly pickupMatTesla: pc.StandardMaterial;
  private readonly pickupMatAegis: pc.StandardMaterial;
  private readonly pickupMatOrbital: pc.StandardMaterial;
  private readonly pickupMatGravity: pc.StandardMaterial;

  private animTime = 0;

  constructor(app: pc.Application) {
    const dev = app.graphicsDevice;

    const fireTex = makeRadialSoftTex(dev, "rgba(255,245,200,0.95)", "rgba(255,115,28,0.52)");
    const smokeTex = makeRadialSoftTex(dev, "rgba(85,88,92,0.62)", "rgba(42,44,48,0.28)");
    this.ownedTextures.push(fireTex, smokeTex);

    this.boltMat = makeGlowMat("#FFF6D6", "#FFB43B", 4.2, true);
    this.rocketBodyMat = makeGlowMat("#40464E", "#E87532", 0.55);
    this.rocketFlameMat = makeGlowMat("#FFE6B3", "#FF7B1A", 3.6, true);
    this.mineArmedMat = makeGlowMat("#E44949", "#FF2424", 3.2);
    this.mineIdleMat = makeGlowMat("#4D545C", "#E87532", 0.7);

    this.pickupMatRocket = makeGlowMat("#E87532", "#E87532", 2.1);
    this.pickupMatMine = makeGlowMat("#E44949", "#E44949", 2.1);
    this.pickupMatEmp = makeGlowMat(COLOR_PALETTE.secondary, COLOR_PALETTE.secondary, 2.3);
    this.pickupMatRepair = makeGlowMat(COLOR_PALETTE.success, COLOR_PALETTE.success, 2.3);
    this.pickupMatTesla = makeGlowMat("#8B5CF6", "#A78BFA", 2.8);
    this.pickupMatAegis = makeGlowMat("#69D2E7", "#39B9D8", 2.6);
    this.pickupMatOrbital = makeGlowMat("#F4B942", "#FFD15C", 3.0);
    this.pickupMatGravity = makeGlowMat("#C93BFF", "#9333EA", 2.8);

    this.sharedMaterials.push(
      this.boltMat,
      this.rocketBodyMat,
      this.rocketFlameMat,
      this.mineArmedMat,
      this.mineIdleMat,
      this.pickupMatRocket,
      this.pickupMatMine,
      this.pickupMatEmp,
      this.pickupMatRepair,
      this.pickupMatTesla,
      this.pickupMatAegis,
      this.pickupMatOrbital,
      this.pickupMatGravity
    );

    // Exact ring meshes (zero uniform-scale torus bloat)
    const shockwaveMesh = pc.createTorus(dev, { ringRadius: 1.0, tubeRadius: 0.09, segments: 40, sides: 10 });
    const pickupHaloMesh = pc.createTorus(dev, { ringRadius: 0.92, tubeRadius: 0.045, segments: 28, sides: 8 });
    const mineHaloMesh = pc.createTorus(dev, { ringRadius: 0.72, tubeRadius: 0.035, segments: 24, sides: 8 });
    this.ownedMeshes.push(shockwaveMesh, pickupHaloMesh, mineHaloMesh);

    // Preallocate sleek additive autocannon tracer bolts (48)
    for (let i = 0; i < 48; i++) {
      const e = new pc.Entity(`vfx-bolt-${i}`);
      e.addComponent("render", { type: "capsule", material: this.boltMat, castShadows: false, receiveShadows: false });
      e.setLocalScale(0.11, 0.11, 1.85);
      e.enabled = false;
      app.root.addChild(e);
      this.bolts.push(e);
    }

    // Preallocate homing rockets with glowing thruster tail (12)
    for (let i = 0; i < 12; i++) {
      const group = new pc.Entity(`vfx-rocket-${i}`);
      const body = new pc.Entity(`vfx-rocket-body-${i}`);
      body.addComponent("render", { type: "capsule", material: this.rocketBodyMat, castShadows: true });
      body.setLocalScale(0.28, 1.05, 0.28);
      group.addChild(body);

      const flame = new pc.Entity(`vfx-rocket-flame-${i}`);
      flame.addComponent("render", { type: "cone", material: this.rocketFlameMat, castShadows: false });
      flame.setLocalPosition(0, -0.78, 0);
      flame.setLocalEulerAngles(180, 0, 0);
      flame.setLocalScale(0.28, 0.9, 0.28);
      group.addChild(flame);

      group.enabled = false;
      app.root.addChild(group);
      this.rockets.push(group);
    }

    // Preallocate proximity mines with pulsing arming halo ring (16)
    for (let i = 0; i < 16; i++) {
      const group = new pc.Entity(`vfx-mine-${i}`);
      const disc = new pc.Entity(`vfx-mine-disc-${i}`);
      disc.addComponent("render", { type: "cylinder", material: this.mineIdleMat, castShadows: true });
      disc.setLocalScale(1.12, 0.28, 1.12);
      group.addChild(disc);

      const halo = new pc.Entity(`vfx-mine-halo-${i}`);
      halo.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mineHaloMesh, this.mineIdleMat)],
        castShadows: false,
        receiveShadows: false
      });
      halo.setLocalPosition(0, 0.08, 0);
      group.addChild(halo);

      group.enabled = false;
      app.root.addChild(group);
      this.mines.push(group);
      this.mineHalos.push(halo);
    }

    // Preallocate pickup holographic floating icons + sleek orbit halos (8)
    for (let i = 0; i < 8; i++) {
      const icon = new pc.Entity(`vfx-pickup-${i}`);
      icon.addComponent("render", { type: "box", material: this.pickupMatRocket, castShadows: false });
      icon.setLocalScale(0.82, 0.82, 0.82);
      app.root.addChild(icon);
      this.pickupIcons.push(icon);

      const halo = new pc.Entity(`vfx-pickup-halo-${i}`);
      halo.addComponent("render", {
        meshInstances: [new pc.MeshInstance(pickupHaloMesh, this.pickupMatRocket)],
        castShadows: false,
        receiveShadows: false
      });
      app.root.addChild(halo);
      this.pickupHalos.push(halo);
    }

    // Preallocate layered explosions (additive fireball + expanding shockwave ring + soft smoke) (18)
    for (let i = 0; i < 18; i++) {
      const group = new pc.Entity(`vfx-exp-group-${i}`);
      group.enabled = false;

      const coreMat = new pc.StandardMaterial();
      coreMat.diffuse = new pc.Color(1, 0.52, 0.14);
      coreMat.emissive = new pc.Color(1, 0.45, 0.1);
      coreMat.emissiveMap = fireTex;
      coreMat.emissiveIntensity = 3.2;
      coreMat.opacityMap = fireTex;
      coreMat.opacityMapChannel = "a";
      coreMat.blendType = pc.BLEND_ADDITIVEALPHA;
      coreMat.depthWrite = false;
      coreMat.update();

      const ringMat = new pc.StandardMaterial();
      ringMat.diffuse = new pc.Color(1, 0.65, 0.25);
      ringMat.emissive = new pc.Color(1, 0.5, 0.12);
      ringMat.emissiveIntensity = 3.0;
      ringMat.opacity = 0.85;
      ringMat.blendType = pc.BLEND_ADDITIVEALPHA;
      ringMat.depthWrite = false;
      ringMat.update();

      const smokeMat = new pc.StandardMaterial();
      smokeMat.diffuse = new pc.Color(0.28, 0.28, 0.3);
      smokeMat.opacityMap = smokeTex;
      smokeMat.opacityMapChannel = "a";
      smokeMat.opacity = 0.55;
      smokeMat.blendType = pc.BLEND_NORMAL;
      smokeMat.depthWrite = false;
      smokeMat.cull = pc.CULLFACE_NONE;
      smokeMat.update();

      const core = new pc.Entity(`vfx-exp-core-${i}`);
      core.addComponent("render", { type: "sphere", material: coreMat, castShadows: false, receiveShadows: false });
      group.addChild(core);

      const ring = new pc.Entity(`vfx-exp-ring-${i}`);
      ring.addComponent("render", {
        meshInstances: [new pc.MeshInstance(shockwaveMesh, ringMat)],
        castShadows: false,
        receiveShadows: false
      });
      ring.setLocalPosition(0, -0.35, 0);
      group.addChild(ring);

      const smoke = new pc.Entity(`vfx-exp-smoke-${i}`);
      smoke.addComponent("render", { type: "sphere", material: smokeMat, castShadows: false, receiveShadows: false });
      group.addChild(smoke);

      app.root.addChild(group);
      this.explosions.push({
        group,
        core,
        ring,
        smoke,
        coreMat,
        ringMat,
        smokeMat,
        age: 0,
        duration: 0.5,
        maxScale: 6,
        active: false
      });
    }
  }

  spawnExplosion(evt: ExplosionEvent): void {
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || slot.active) continue;

      slot.active = true;
      slot.age = 0;
      slot.duration = evt.kind === "vehicle_wreck" ? 0.85 : evt.kind === "emp" ? 0.58 : 0.48;
      slot.maxScale = evt.radius * (evt.kind === "emp" ? 1.9 : 1.55);
      slot.group.setPosition(evt.x, evt.y, evt.z);
      slot.group.enabled = true;

      let r = 1.0;
      let g = 0.48;
      let b = 0.1;
      if (evt.kind === "emp" || evt.kind === "tesla_arc") {
        r = 0.25; g = 0.72; b = 1.0;
      } else if (evt.kind === "gravity_pulse") {
        r = 0.78; g = 0.22; b = 1.0;
      } else if (evt.kind === "orbital_strike") {
        r = 1.0; g = 0.84; b = 0.24;
      } else if (evt.kind === "vehicle_wreck") {
        r = 1.0; g = 0.3; b = 0.06;
      }

      slot.coreMat.diffuse.set(r, g, b);
      slot.coreMat.emissive.set(r, g, b);
      slot.coreMat.opacity = 0.95;
      slot.coreMat.update();

      slot.ringMat.diffuse.set(r, g, b);
      slot.ringMat.emissive.set(r, g, b);
      slot.ringMat.opacity = 0.88;
      slot.ringMat.update();

      slot.smokeMat.opacity = evt.kind === "emp" ? 0.0 : 0.58;
      slot.smokeMat.update();
      return;
    }
  }

  sync(
    projectiles: readonly ProjectileState[],
    mines: readonly MineState[],
    pickups: readonly PickupState[],
    dt: number
  ): void {
    this.animTime += dt;

    let boltIdx = 0;
    let rocketIdx = 0;
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p || !p.active) continue;

      const yawDeg = (Math.atan2(p.vx, p.vz) * 180) / Math.PI;
      if (p.kind === "autocannon" && boltIdx < this.bolts.length) {
        const e = this.bolts[boltIdx++];
        if (!e) continue;
        e.setPosition(p.x, p.y, p.z);
        e.setEulerAngles(90, yawDeg, 0);
        e.enabled = true;
      } else if (p.kind === "homing_rocket" && rocketIdx < this.rockets.length) {
        const e = this.rockets[rocketIdx++];
        if (!e) continue;
        e.setPosition(p.x, p.y, p.z);
        e.setEulerAngles(90, yawDeg, 0);
        e.enabled = true;
      }
    }
    for (let i = boltIdx; i < this.bolts.length; i++) {
      const e = this.bolts[i];
      if (e) e.enabled = false;
    }
    for (let i = rocketIdx; i < this.rockets.length; i++) {
      const e = this.rockets[i];
      if (e) e.enabled = false;
    }

    let mineIdx = 0;
    const blink = Math.sin(this.animTime * 16) > 0;
    const minePulse = 0.85 + Math.sin(this.animTime * 10) * 0.25;
    for (let i = 0; i < mines.length && mineIdx < this.mines.length; i++) {
      const m = mines[i];
      if (!m || !m.active) continue;
      const e = this.mines[mineIdx];
      const halo = this.mineHalos[mineIdx];
      mineIdx++;
      if (!e || !halo) continue;
      e.setPosition(m.x, m.y, m.z);
      e.enabled = true;
      const disc = e.children[0] as pc.Entity | undefined;
      const targetMat = m.armed && blink ? this.mineArmedMat : this.mineIdleMat;
      if (disc?.render) disc.render.material = targetMat;
      if (halo.render?.meshInstances[0]) {
        halo.render.meshInstances[0].material = targetMat;
      }
      halo.setLocalScale(m.armed ? minePulse * 1.15 : 0.85, 1, m.armed ? minePulse * 1.15 : 0.85);
    }
    for (let i = mineIdx; i < this.mines.length; i++) {
      const e = this.mines[i];
      if (e) e.enabled = false;
    }

    for (let i = 0; i < this.pickupIcons.length; i++) {
      const e = this.pickupIcons[i];
      const halo = this.pickupHalos[i];
      const p = pickups[i];
      if (!e || !e.render || !halo || !p) continue;
      e.enabled = p.available;
      halo.enabled = p.available;
      if (!p.available) continue;

      const mat =
        p.weaponId === "homing_rocket"
          ? this.pickupMatRocket
          : p.weaponId === "proximity_mine"
            ? this.pickupMatMine
            : p.weaponId === "emp"
              ? this.pickupMatEmp
              : p.weaponId === "tesla_arc"
                ? this.pickupMatTesla
                : p.weaponId === "aegis_shield"
                  ? this.pickupMatAegis
                  : p.weaponId === "orbital_strike"
                    ? this.pickupMatOrbital
                    : p.weaponId === "gravity_pulse"
                      ? this.pickupMatGravity
                      : this.pickupMatRepair;
      e.render.material = mat;
      if (halo.render?.meshInstances[0]) {
        halo.render.meshInstances[0].material = mat;
      }
      const py = p.y + 1.28 + Math.sin(this.animTime * 3.4 + i) * 0.24;
      e.setPosition(p.x, py, p.z);
      e.setEulerAngles(28, (this.animTime * 80 + i * 45) % 360, 28);
      halo.setPosition(p.x, py, p.z);
      halo.setEulerAngles(Math.sin(this.animTime * 2 + i) * 24, (-this.animTime * 60) % 360, 18);
    }

    // Layered explosions: bright shrinking fireball + wide flat shockwave + rising smoke
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.group.enabled = false;
        continue;
      }
      const t = slot.age / slot.duration;
      const easeOut = 1 - Math.pow(1 - t, 3);

      const coreScale = 0.5 + slot.maxScale * 0.95 * easeOut;
      slot.core.setLocalScale(coreScale, coreScale * 0.78, coreScale);
      slot.coreMat.opacity = Math.max(0, 1.0 - t * 1.35);
      slot.coreMat.update();

      const ringScale = 0.4 + slot.maxScale * 1.5 * easeOut;
      slot.ring.setLocalScale(ringScale, 0.55, ringScale);
      slot.ringMat.opacity = Math.max(0, 0.9 * (1 - t));
      slot.ringMat.update();

      const smokeScale = 0.8 + slot.maxScale * 1.15 * easeOut;
      slot.smoke.setLocalPosition(0, t * 2.2, 0);
      slot.smoke.setLocalScale(smokeScale, smokeScale * 0.72, smokeScale);
      slot.smokeMat.opacity = Math.max(0, 0.55 * (1 - t * 1.1));
      slot.smokeMat.update();
    }
  }

  destroy(): void {
    for (const e of this.bolts) e.destroy();
    for (const e of this.rockets) e.destroy();
    for (const e of this.mines) e.destroy();
    for (const e of this.pickupIcons) e.destroy();
    for (const e of this.pickupHalos) e.destroy();
    for (const slot of this.explosions) {
      slot.group.destroy();
      slot.coreMat.destroy();
      slot.ringMat.destroy();
      slot.smokeMat.destroy();
    }
    for (const m of this.sharedMaterials) m.destroy();
    for (const mesh of this.ownedMeshes) mesh.destroy();
    for (const tex of this.ownedTextures) tex.destroy();
  }
}
