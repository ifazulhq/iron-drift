import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  type ExplosionEvent,
  type MineState,
  type PickupState,
  type ProjectileState
} from "@iron-drift/shared";

interface ActiveExplosion {
  entity: pc.Entity;
  material: pc.StandardMaterial;
  age: number;
  duration: number;
  maxScale: number;
  active: boolean;
}

function makeGlowMat(colorHex: string, emissiveHex: string, intensity: number): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(colorHex);
  mat.emissive = new pc.Color().fromString(emissiveHex);
  mat.emissiveIntensity = intensity;
  mat.metalness = 0.2;
  mat.gloss = 0.6;
  mat.useMetalness = true;
  mat.update();
  return mat;
}

/**
 * Zero-allocation runtime object pool for combat projectiles, mines,
 * pickup holographic icons, and expanding explosion/EMP shockwave spheres.
 */
export class CombatVfxPool {
  private readonly bolts: pc.Entity[] = [];
  private readonly rockets: pc.Entity[] = [];
  private readonly mines: pc.Entity[] = [];
  private readonly pickupIcons: pc.Entity[] = [];
  private readonly explosions: ActiveExplosion[] = [];
  private readonly sharedMaterials: pc.StandardMaterial[] = [];

  private readonly boltMat: pc.StandardMaterial;
  private readonly rocketMat: pc.StandardMaterial;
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
    this.boltMat = makeGlowMat("#FFF0C2", "#FFAE34", 3.2);
    this.rocketMat = makeGlowMat("#E87532", "#FF661A", 2.8);
    this.mineArmedMat = makeGlowMat("#E44949", "#FF1E1E", 3.0);
    this.mineIdleMat = makeGlowMat("#555C62", "#E87532", 0.6);

    this.pickupMatRocket = makeGlowMat("#E87532", "#E87532", 2.0);
    this.pickupMatMine = makeGlowMat("#E44949", "#E44949", 2.0);
    this.pickupMatEmp = makeGlowMat(COLOR_PALETTE.secondary, COLOR_PALETTE.secondary, 2.2);
    this.pickupMatRepair = makeGlowMat(COLOR_PALETTE.success, COLOR_PALETTE.success, 2.2);
    this.pickupMatTesla = makeGlowMat("#8B5CF6", "#A78BFA", 2.8);
    this.pickupMatAegis = makeGlowMat("#69D2E7", "#39B9D8", 2.6);
    this.pickupMatOrbital = makeGlowMat("#F4B942", "#FFD15C", 3.0);
    this.pickupMatGravity = makeGlowMat("#C93BFF", "#9333EA", 2.8);

    this.sharedMaterials.push(
      this.boltMat,
      this.rocketMat,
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

    // Preallocate autocannon tracer bolts (48)
    for (let i = 0; i < 48; i++) {
      const e = new pc.Entity(`vfx-bolt-${i}`);
      e.addComponent("render", { type: "box", material: this.boltMat });
      e.setLocalScale(0.14, 0.14, 1.35);
      e.enabled = false;
      app.root.addChild(e);
      this.bolts.push(e);
    }

    // Preallocate homing rockets (12)
    for (let i = 0; i < 12; i++) {
      const e = new pc.Entity(`vfx-rocket-${i}`);
      e.addComponent("render", { type: "capsule", material: this.rocketMat });
      e.setLocalScale(0.32, 0.95, 0.32);
      e.enabled = false;
      app.root.addChild(e);
      this.rockets.push(e);
    }

    // Preallocate proximity mines (16)
    for (let i = 0; i < 16; i++) {
      const e = new pc.Entity(`vfx-mine-${i}`);
      e.addComponent("render", { type: "cylinder", material: this.mineIdleMat });
      e.setLocalScale(1.15, 0.35, 1.15);
      e.enabled = false;
      app.root.addChild(e);
      this.mines.push(e);
    }

    // Preallocate pickup holographic floating icons (8)
    for (let i = 0; i < 8; i++) {
      const e = new pc.Entity(`vfx-pickup-${i}`);
      e.addComponent("render", { type: "box", material: this.pickupMatRocket });
      e.setLocalScale(1.0, 1.0, 1.0);
      app.root.addChild(e);
      this.pickupIcons.push(e);
    }

    // Preallocate explosion/EMP shockwave spheres (18)
    for (let i = 0; i < 18; i++) {
      const mat = new pc.StandardMaterial();
      mat.diffuse = new pc.Color(1, 0.45, 0.1);
      mat.emissive = new pc.Color(1, 0.45, 0.1);
      mat.emissiveIntensity = 3.0;
      mat.opacity = 0.78;
      mat.blendType = pc.BLEND_NORMAL;
      mat.depthWrite = false;
      mat.update();

      const e = new pc.Entity(`vfx-explosion-${i}`);
      e.addComponent("render", { type: "sphere", material: mat });
      e.enabled = false;
      app.root.addChild(e);

      this.explosions.push({
        entity: e,
        material: mat,
        age: 0,
        duration: 0.45,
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
      slot.duration = evt.kind === "vehicle_wreck" ? 0.65 : evt.kind === "emp" ? 0.5 : 0.4;
      slot.maxScale = evt.radius * (evt.kind === "emp" ? 2.0 : 1.75);
      slot.entity.setPosition(evt.x, evt.y, evt.z);
      slot.entity.setLocalScale(0.5, 0.5, 0.5);
      slot.entity.enabled = true;

      if (evt.kind === "emp" || evt.kind === "tesla_arc") {
        slot.material.diffuse.set(0.22, 0.73, 0.95);
        slot.material.emissive.set(0.45, 0.52, 1.0);
      } else if (evt.kind === "gravity_pulse") {
        slot.material.diffuse.set(0.79, 0.23, 1.0);
        slot.material.emissive.set(0.68, 0.16, 0.95);
      } else if (evt.kind === "orbital_strike") {
        slot.material.diffuse.set(1.0, 0.82, 0.24);
        slot.material.emissive.set(1.0, 0.72, 0.12);
      } else if (evt.kind === "vehicle_wreck") {
        slot.material.diffuse.set(1.0, 0.25, 0.08);
        slot.material.emissive.set(1.0, 0.35, 0.05);
      } else {
        slot.material.diffuse.set(1.0, 0.52, 0.14);
        slot.material.emissive.set(1.0, 0.42, 0.08);
      }
      slot.material.opacity = 0.82;
      slot.material.update();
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

    // Reset bolts & rockets visibility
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
        e.setEulerAngles(0, yawDeg, 0);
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

    // Mines
    let mineIdx = 0;
    const blink = Math.sin(this.animTime * 16) > 0;
    for (let i = 0; i < mines.length && mineIdx < this.mines.length; i++) {
      const m = mines[i];
      if (!m || !m.active) continue;
      const e = this.mines[mineIdx++];
      if (!e || !e.render) continue;
      e.setPosition(m.x, m.y, m.z);
      e.render.material = m.armed && blink ? this.mineArmedMat : this.mineIdleMat;
      e.enabled = true;
    }
    for (let i = mineIdx; i < this.mines.length; i++) {
      const e = this.mines[i];
      if (e) e.enabled = false;
    }

    // Pickup floating icons
    for (let i = 0; i < this.pickupIcons.length; i++) {
      const e = this.pickupIcons[i];
      const p = pickups[i];
      if (!e || !e.render || !p) continue;
      e.enabled = p.available;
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
      e.setPosition(p.x, p.y + 1.25 + Math.sin(this.animTime * 3.4 + i) * 0.25, p.z);
      e.setEulerAngles(25, (this.animTime * 75 + i * 45) % 360, 25);
    }

    // Expanding explosions & shockwaves
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.entity.enabled = false;
        continue;
      }
      const t = slot.age / slot.duration;
      const scale = 0.6 + slot.maxScale * (1 - Math.pow(1 - t, 3));
      slot.entity.setLocalScale(scale, scale * 0.65, scale);
      slot.material.opacity = Math.max(0, 0.8 * (1 - t));
      slot.material.update();
    }
  }

  destroy(): void {
    for (const e of this.bolts) e.destroy();
    for (const e of this.rockets) e.destroy();
    for (const e of this.mines) e.destroy();
    for (const e of this.pickupIcons) e.destroy();
    for (const slot of this.explosions) {
      slot.entity.destroy();
      slot.material.destroy();
    }
    for (const m of this.sharedMaterials) m.destroy();
  }
}
