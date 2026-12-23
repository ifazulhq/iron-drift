import * as pc from "playcanvas";
import {
  BODY_KIT_OPTIONS,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  PAINT_OPTIONS,
  UNDERGLOW_OPTIONS,
  WHEEL_OPTIONS,
  findCosmeticHex,
  type VehicleDefinition,
  type VehicleLoadout,
  type VehicleSimState
} from "@iron-drift/shared";

const RAD_TO_DEG = 180 / Math.PI;

function makePbrMaterial(
  colorHex: string,
  metalness: number,
  gloss: number,
  emissiveHex?: string,
  emissiveIntensity = 0
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(colorHex);
  mat.metalness = metalness;
  mat.gloss = gloss;
  mat.useMetalness = true;
  if (emissiveHex) {
    mat.emissive = new pc.Color().fromString(emissiveHex);
    mat.emissiveIntensity = emissiveIntensity;
  }
  mat.update();
  return mat;
}

function addPart(
  parent: pc.Entity,
  name: string,
  type: "box" | "cylinder" | "cone" | "capsule",
  material: pc.StandardMaterial,
  px: number,
  py: number,
  pz: number,
  sx: number,
  sy: number,
  sz: number,
  rx = 0,
  ry = 0,
  rz = 0
): pc.Entity {
  const entity = new pc.Entity(name);
  entity.addComponent("render", { type, material });
  entity.setLocalPosition(px, py, pz);
  entity.setLocalScale(sx, sy, sz);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    entity.setLocalEulerAngles(rx, ry, rz);
  }
  parent.addChild(entity);
  return entity;
}

interface WheelRig {
  pivot: pc.Entity;
  roller: pc.Entity;
  isFront: boolean;
}

/**
 * Procedural realistic-industrial PlayCanvas vehicle visual hierarchy
 * strictly separated from simulation state. Exposes attachment point entities
 * ready for Phase 3 weapons and Phase 8 cosmetics.
 */
export class VehicleVisual {
  readonly root: pc.Entity;
  readonly chassisPivot: pc.Entity;
  readonly attachmentNodes: Record<string, pc.Entity> = {};

  private readonly wheels: WheelRig[] = [];
  private readonly flameLeft: pc.Entity;
  private readonly flameRight: pc.Entity;
  private readonly bodyMat: pc.StandardMaterial;
  private readonly wheelRimMat: pc.StandardMaterial;
  private readonly accentMat: pc.StandardMaterial;
  private readonly trimMat: pc.StandardMaterial;
  private readonly flameMat: pc.StandardMaterial;
  private readonly brakeLightMat: pc.StandardMaterial;
  private readonly underglowLight: pc.Entity;
  private readonly materials: pc.StandardMaterial[] = [];

  private boostFlamePulse = 0;

  constructor(
    app: pc.Application,
    name: string,
    readonly config: VehicleDefinition,
    isDummy = false
  ) {
    const dim = config.dimensions;
    this.root = new pc.Entity(name);
    this.chassisPivot = new pc.Entity(`${name}-chassis-pivot`);
    this.root.addChild(this.chassisPivot);

    const chassisHex = isDummy ? "#3A3E42" : config.chassisHex;
    const accentHex = isDummy ? "#8E949A" : config.accentHex;

    const bodyMat = makePbrMaterial(chassisHex, 0.72, 0.56);
    const darkTrimMat = makePbrMaterial("#15171A", 0.45, 0.32);
    const metalMat = makePbrMaterial("#666D75", 0.92, 0.72);
    const accentMat = makePbrMaterial(accentHex, 0.65, 0.62, accentHex, isDummy ? 0.1 : 0.45);
    const glassMat = makePbrMaterial("#0E1820", 0.9, 0.92);
    const headlightMat = makePbrMaterial("#FFF4DE", 0.1, 0.8, "#FFE9BF", 2.0);
    const brakeMat = makePbrMaterial("#8A1515", 0.2, 0.6, "#FF2626", 0.55);
    const tireMat = makePbrMaterial("#17191C", 0.08, 0.16);
    const flameMat = makePbrMaterial("#39B9D8", 0.0, 0.9, "#FF9A3C", 3.2);

    this.bodyMat = bodyMat;
    this.wheelRimMat = metalMat;
    this.accentMat = accentMat;
    this.trimMat = darkTrimMat;
    this.flameMat = flameMat;
    this.brakeLightMat = brakeMat;
    this.materials.push(
      bodyMat,
      darkTrimMat,
      metalMat,
      accentMat,
      glassMat,
      headlightMat,
      brakeMat,
      tireMat,
      flameMat
    );

    const baseHeight = dim.groundClearance + dim.height * 0.32;

    if (config.id === "viper") {
      this.buildViper(dim, baseHeight, bodyMat, darkTrimMat, metalMat, accentMat, glassMat);
    } else if (config.id === "bruiser") {
      this.buildBruiser(dim, baseHeight, bodyMat, darkTrimMat, metalMat, accentMat, glassMat);
    } else {
      this.buildTitan(dim, baseHeight, bodyMat, darkTrimMat, metalMat, accentMat, glassMat);
    }

    // Headlights & brake lights
    const frontZ = -dim.length * 0.5 + 0.02;
    const rearZ = dim.length * 0.5 - 0.02;
    const lightX = dim.width * 0.34;
    const lightY = dim.groundClearance + dim.height * 0.34;

    addPart(this.chassisPivot, "headlight-l", "box", headlightMat, -lightX, lightY, frontZ, 0.36, 0.12, 0.08);
    addPart(this.chassisPivot, "headlight-r", "box", headlightMat, lightX, lightY, frontZ, 0.36, 0.12, 0.08);
    addPart(this.chassisPivot, "brakelight-l", "box", brakeMat, -lightX, lightY + 0.05, rearZ, 0.42, 0.12, 0.08);
    addPart(this.chassisPivot, "brakelight-r", "box", brakeMat, lightX, lightY + 0.05, rearZ, 0.42, 0.12, 0.08);

    // Exhaust flames (hidden unless boosting)
    const exL = config.attachments.exhaustLeft;
    const exR = config.attachments.exhaustRight;
    this.flameLeft = addPart(
      this.chassisPivot,
      "flame-l",
      "cone",
      flameMat,
      exL.x,
      exL.y,
      exL.z + 0.65,
      0.24,
      1.3,
      0.24,
      90,
      0,
      0
    );
    this.flameRight = addPart(
      this.chassisPivot,
      "flame-r",
      "cone",
      flameMat,
      exR.x,
      exR.y,
      exR.z + 0.65,
      0.24,
      1.3,
      0.24,
      90,
      0,
      0
    );
    this.flameLeft.enabled = false;
    this.flameRight.enabled = false;

    // Subtle chassis underglow point light for player vehicle readability
    this.underglowLight = new pc.Entity(`${name}-underglow`);
    if (!isDummy) {
      this.underglowLight.addComponent("light", {
        type: "point",
        color: new pc.Color().fromString(accentHex),
        intensity: 1.6,
        range: 6.5,
        castShadows: false
      });
      this.underglowLight.setLocalPosition(0, 0.35, 0);
      this.chassisPivot.addChild(this.underglowLight);
    }

    // Build 4 articulated wheels
    const wheelPositions: ReadonlyArray<{ name: string; x: number; z: number; isFront: boolean }> = [
      { name: "wheel-fl", x: -dim.trackWidth * 0.5, z: -dim.wheelbase * 0.5, isFront: true },
      { name: "wheel-fr", x: dim.trackWidth * 0.5, z: -dim.wheelbase * 0.5, isFront: true },
      { name: "wheel-rl", x: -dim.trackWidth * 0.5, z: dim.wheelbase * 0.5, isFront: false },
      { name: "wheel-rr", x: dim.trackWidth * 0.5, z: dim.wheelbase * 0.5, isFront: false }
    ];

    for (const wp of wheelPositions) {
      const pivot = new pc.Entity(`${name}-${wp.name}-pivot`);
      pivot.setLocalPosition(wp.x, dim.wheelRadius, wp.z);
      this.root.addChild(pivot);

      const roller = new pc.Entity(`${name}-${wp.name}-roller`);
      pivot.addChild(roller);

      // Tire cylinder rotated to lie along X axle
      addPart(
        roller,
        `${wp.name}-tire`,
        "cylinder",
        tireMat,
        0,
        0,
        0,
        dim.wheelRadius * 2,
        dim.wheelWidth,
        dim.wheelRadius * 2,
        0,
        0,
        90
      );

      // Rim cap
      addPart(
        roller,
        `${wp.name}-rim`,
        "cylinder",
        metalMat,
        0,
        0,
        0,
        dim.wheelRadius * 1.18,
        dim.wheelWidth + 0.03,
        dim.wheelRadius * 1.18,
        0,
        0,
        90
      );

      // Rim spoke bar so wheel rotation reads clearly
      addPart(
        roller,
        `${wp.name}-spoke`,
        "box",
        accentMat,
        0,
        0,
        0,
        dim.wheelWidth + 0.05,
        dim.wheelRadius * 1.05,
        dim.wheelRadius * 0.2
      );

      this.wheels.push({ pivot, roller, isFront: wp.isFront });
    }

    // Named attachment point nodes for Phase 3 weapons & Phase 8 cosmetics
    const attachments = config.attachments;
    const attachEntries: Array<[string, { x: number; y: number; z: number }]> = [
      ["muzzleLeft", attachments.muzzleLeft],
      ["muzzleRight", attachments.muzzleRight],
      ["rocketHardpoint", attachments.rocketHardpoint],
      ["exhaustLeft", attachments.exhaustLeft],
      ["exhaustRight", attachments.exhaustRight],
      ["mineDrop", attachments.mineDrop],
      ["cameraAnchor", attachments.cameraAnchor]
    ];

    for (const [key, pos] of attachEntries) {
      const node = new pc.Entity(`${name}-attach-${key}`);
      node.setLocalPosition(pos.x, pos.y, pos.z);
      this.chassisPivot.addChild(node);
      this.attachmentNodes[key] = node;
    }

    app.root.addChild(this.root);
  }

  private buildViper(
    dim: VehicleDefinition["dimensions"],
    baseY: number,
    bodyMat: pc.StandardMaterial,
    trimMat: pc.StandardMaterial,
    metalMat: pc.StandardMaterial,
    accentMat: pc.StandardMaterial,
    glassMat: pc.StandardMaterial
  ): void {
    // Low sleek wedge body
    addPart(this.chassisPivot, "hull-main", "box", bodyMat, 0, baseY, 0, dim.width, 0.48, dim.length * 0.96);
    addPart(this.chassisPivot, "nose-splitter", "box", trimMat, 0, dim.groundClearance + 0.06, -dim.length * 0.47, dim.width * 0.96, 0.14, 0.55);
    addPart(this.chassisPivot, "hood-stripe", "box", accentMat, 0, baseY + 0.26, -0.75, 0.42, 0.04, 2.2);
    // Low canopy
    addPart(this.chassisPivot, "cockpit", "box", glassMat, 0, baseY + 0.36, 0.2, dim.width * 0.68, 0.38, 1.9, -4, 0, 0);
    // Side intake blades
    addPart(this.chassisPivot, "skirt-l", "box", accentMat, -dim.width * 0.51, baseY - 0.12, 0.05, 0.08, 0.16, 2.6);
    addPart(this.chassisPivot, "skirt-r", "box", accentMat, dim.width * 0.51, baseY - 0.12, 0.05, 0.08, 0.16, 2.6);
    // Twin-pylon rear wing
    addPart(this.chassisPivot, "wing-pylon-l", "box", metalMat, -0.68, baseY + 0.42, dim.length * 0.4, 0.09, 0.48, 0.32);
    addPart(this.chassisPivot, "wing-pylon-r", "box", metalMat, 0.68, baseY + 0.42, dim.length * 0.4, 0.09, 0.48, 0.32);
    addPart(this.chassisPivot, "wing-blade", "box", accentMat, 0, baseY + 0.68, dim.length * 0.42, dim.width * 1.02, 0.08, 0.46, 10, 0, 0);
    // Twin rear exhausts
    addPart(this.chassisPivot, "ex-l", "cylinder", metalMat, -0.42, 0.42, dim.length * 0.49, 0.24, 0.32, 0.24, 90, 0, 0);
    addPart(this.chassisPivot, "ex-r", "cylinder", metalMat, 0.42, 0.42, dim.length * 0.49, 0.24, 0.32, 0.24, 90, 0, 0);
  }

  private buildBruiser(
    dim: VehicleDefinition["dimensions"],
    baseY: number,
    bodyMat: pc.StandardMaterial,
    trimMat: pc.StandardMaterial,
    metalMat: pc.StandardMaterial,
    accentMat: pc.StandardMaterial,
    glassMat: pc.StandardMaterial
  ): void {
    // Muscular armored chassis
    addPart(this.chassisPivot, "hull-main", "box", bodyMat, 0, baseY, 0, dim.width, 0.62, dim.length * 0.96);
    // Armored front ram bumper
    addPart(this.chassisPivot, "front-bumper", "box", metalMat, 0, baseY - 0.14, -dim.length * 0.49, dim.width * 1.04, 0.34, 0.38);
    // Exposed chrome supercharger blower on hood
    addPart(this.chassisPivot, "blower-base", "box", trimMat, 0, baseY + 0.38, -1.1, 0.68, 0.26, 0.95);
    addPart(this.chassisPivot, "blower-scoop", "box", metalMat, 0, baseY + 0.56, -1.18, 0.58, 0.22, 0.58);
    // Combat hood stripes
    addPart(this.chassisPivot, "stripe-l", "box", accentMat, -0.56, baseY + 0.32, 0, 0.18, 0.04, dim.length * 0.94);
    addPart(this.chassisPivot, "stripe-r", "box", accentMat, 0.56, baseY + 0.32, 0, 0.18, 0.04, dim.length * 0.94);
    // Fastback armored cabin
    addPart(this.chassisPivot, "cabin", "box", bodyMat, 0, baseY + 0.5, 0.35, dim.width * 0.76, 0.48, 1.95);
    addPart(this.chassisPivot, "windshield", "box", glassMat, 0, baseY + 0.52, -0.62, dim.width * 0.7, 0.34, 0.12, -24, 0, 0);
    // Rear louvers & lip spoiler
    addPart(this.chassisPivot, "spoiler", "box", accentMat, 0, baseY + 0.46, dim.length * 0.44, dim.width * 0.98, 0.16, 0.36, 18, 0, 0);
    // Heavy rear exhaust pipes
    addPart(this.chassisPivot, "ex-l", "cylinder", metalMat, -0.58, 0.46, dim.length * 0.49, 0.28, 0.38, 0.28, 90, 0, 0);
    addPart(this.chassisPivot, "ex-r", "cylinder", metalMat, 0.58, 0.46, dim.length * 0.49, 0.28, 0.38, 0.28, 90, 0, 0);
  }

  private buildTitan(
    dim: VehicleDefinition["dimensions"],
    baseY: number,
    bodyMat: pc.StandardMaterial,
    trimMat: pc.StandardMaterial,
    metalMat: pc.StandardMaterial,
    accentMat: pc.StandardMaterial,
    glassMat: pc.StandardMaterial
  ): void {
    // Hulking armored hull
    addPart(this.chassisPivot, "hull-main", "box", bodyMat, 0, baseY + 0.08, 0.1, dim.width, 0.88, dim.length * 0.92);
    // Heavy angled bulldozer ram plow
    addPart(this.chassisPivot, "ram-plow", "box", metalMat, 0, baseY - 0.18, -dim.length * 0.48, dim.width * 1.12, 0.62, 0.55, 18, 0, 0);
    addPart(this.chassisPivot, "ram-edge", "box", accentMat, 0, baseY - 0.42, -dim.length * 0.54, dim.width * 1.14, 0.16, 0.18);
    // Reinforced side armor skirts
    addPart(this.chassisPivot, "armor-l", "box", trimMat, -dim.width * 0.52, baseY - 0.08, 0.0, 0.18, 0.56, dim.length * 0.78);
    addPart(this.chassisPivot, "armor-r", "box", trimMat, dim.width * 0.52, baseY - 0.08, 0.0, 0.18, 0.56, dim.length * 0.78);
    addPart(this.chassisPivot, "hazard-l", "box", accentMat, -dim.width * 0.56, baseY + 0.12, -0.4, 0.08, 0.18, 1.4);
    addPart(this.chassisPivot, "hazard-r", "box", accentMat, dim.width * 0.56, baseY + 0.12, -0.4, 0.08, 0.18, 1.4);
    // Armored turret cab & narrow visor
    addPart(this.chassisPivot, "cab", "box", bodyMat, 0, baseY + 0.78, -0.1, dim.width * 0.76, 0.56, 2.25);
    addPart(this.chassisPivot, "visor", "box", glassMat, 0, baseY + 0.8, -1.24, dim.width * 0.62, 0.22, 0.1);
    // Dual vertical industrial exhaust stacks
    addPart(this.chassisPivot, "stack-l", "cylinder", metalMat, -0.78, baseY + 0.92, 1.75, 0.28, 1.15, 0.28);
    addPart(this.chassisPivot, "stack-r", "cylinder", metalMat, 0.78, baseY + 0.92, 1.75, 0.28, 1.15, 0.28);
    addPart(this.chassisPivot, "roof-beacon", "box", accentMat, 0, baseY + 1.1, 0.0, 0.72, 0.12, 0.34);
  }

  /**
   * Applies purely visual cosmetic customizations live without touching stats.
   */
  applyLoadout(loadout: VehicleLoadout): void {
    const paintHex = findCosmeticHex(PAINT_OPTIONS, loadout.paint, this.config.chassisHex);
    this.bodyMat.diffuse.fromString(paintHex);
    this.bodyMat.update();

    const wheelHex = findCosmeticHex(WHEEL_OPTIONS, loadout.wheels, "#767E87");
    this.wheelRimMat.diffuse.fromString(wheelHex);
    this.wheelRimMat.update();

    const decalHex = findCosmeticHex(DECAL_OPTIONS, loadout.decal, this.config.accentHex);
    this.accentMat.diffuse.fromString(decalHex);
    this.accentMat.emissive.fromString(decalHex);
    this.accentMat.emissiveIntensity = loadout.decal === "minimal" ? 0.04 : 0.55;
    this.accentMat.update();

    const kitHex = findCosmeticHex(BODY_KIT_OPTIONS, loadout.bodyKit, "#15171A");
    this.trimMat.diffuse.fromString(kitHex);
    this.trimMat.update();

    const glowLight = this.underglowLight.light;
    if (glowLight) {
      if (loadout.underglow === "off") {
        glowLight.enabled = false;
      } else {
        glowLight.enabled = true;
        const glowHex =
          loadout.underglow === "default"
            ? this.config.accentHex
            : findCosmeticHex(UNDERGLOW_OPTIONS, loadout.underglow, this.config.accentHex);
        glowLight.color.fromString(glowHex);
      }
    }

    const exhaustHex = findCosmeticHex(EXHAUST_OPTIONS, loadout.exhaust, "#FF9A3C");
    this.flameMat.emissive.fromString(exhaustHex);
    this.flameMat.update();
  }

  setExhaustPreview(active: boolean): void {
    this.flameLeft.enabled = active;
    this.flameRight.enabled = active;
    if (active) {
      this.flameLeft.setLocalScale(0.24, 1.15, 0.24);
      this.flameRight.setLocalScale(0.24, 1.15, 0.24);
    }
  }

  /**
   * Synchronizes PlayCanvas transforms directly from simulation state.
   * Zero allocations.
   */
  sync(state: VehicleSimState, isBraking: boolean, dt: number): void {
    this.root.setPosition(state.x, state.y, state.z);
    this.root.setEulerAngles(0, state.yaw * RAD_TO_DEG, 0);

    // Apply suspension bounce, drift rear visual yaw, roll, and pitch to chassis only
    this.chassisPivot.setLocalPosition(0, state.suspensionOffset, 0);
    this.chassisPivot.setLocalEulerAngles(
      state.visualBodyPitchDeg,
      state.visualRearYawDeg,
      state.visualBodyRollDeg
    );

    const spinDeg = -state.wheelSpinRad * RAD_TO_DEG;
    for (let i = 0; i < this.wheels.length; i++) {
      const wheel = this.wheels[i];
      if (!wheel) continue;
      if (wheel.isFront) {
        wheel.pivot.setLocalEulerAngles(0, state.visualWheelSteerDeg, 0);
      }
      wheel.roller.setLocalEulerAngles(spinDeg, 0, 0);
    }

    // Brake light intensity feedback
    this.brakeLightMat.emissiveIntensity = isBraking ? 2.6 : 0.45;

    // Boost exhaust flames
    if (state.isBoosting) {
      this.boostFlamePulse += dt * 42;
      const flicker = 0.85 + Math.sin(this.boostFlamePulse) * 0.25;
      this.flameLeft.enabled = true;
      this.flameRight.enabled = true;
      this.flameLeft.setLocalScale(0.24, 1.25 * flicker, 0.24);
      this.flameRight.setLocalScale(0.24, 1.25 * flicker, 0.24);
    } else {
      this.flameLeft.enabled = false;
      this.flameRight.enabled = false;
    }
  }

  destroy(): void {
    for (const mat of this.materials) {
      mat.destroy();
    }
    this.root.destroy();
  }
}
