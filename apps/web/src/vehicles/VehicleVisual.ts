import * as pc from "playcanvas";
import {
  getAssetById
} from "@iron-drift/assets";
import type { GraphicsPreset } from "@iron-drift/ui";
import { getGraphicsPresetConfig } from "@iron-drift/ui";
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
import type { AssetLoader } from "../assets/AssetLoader";
import { attachWorldPbrShader } from "../rendering/WorldPbrShaders";
import { makeSoftBeamConeTexture } from "../rendering/VolumetricAtmosphere";
import {
  attachFresnelRimShader,
  getSpecialtyShaderConfig
} from "../rendering/SpecialtyShaders";

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Exact millimeter-verified front headlight lens coordinates in chassis-local space
 * (GLB +Z forward rotated 180° around Y into IRON DRIFT -Z forward, Titan scaled ×0.84).
 * Extracted directly from `Lamp_Glass` / `Lens` / `Reflector` vertex positions in each GLB.
 */
export interface HeadlightMount {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly lensW: number;
  readonly lensH: number;
  readonly beamRange: number;
}

export const VEHICLE_HEADLIGHT_MOUNTS: Readonly<Record<VehicleDefinition["id"], HeadlightMount>> = {
  viper: { x: 0.68, y: 0.6, z: -1.82, lensW: 0.24, lensH: 0.13, beamRange: 34 },
  phantom: { x: 0.68, y: 0.6, z: -1.82, lensW: 0.24, lensH: 0.13, beamRange: 34 },
  bruiser: { x: 0.62, y: 0.59, z: -2.38, lensW: 0.26, lensH: 0.16, beamRange: 36 },
  raptor: { x: 0.66, y: 0.66, z: -1.9, lensW: 0.24, lensH: 0.14, beamRange: 34 },
  havoc: { x: 0.64, y: 0.89, z: -2.13, lensW: 0.28, lensH: 0.18, beamRange: 38 },
  warden: { x: 0.76, y: 0.86, z: -2.3, lensW: 0.28, lensH: 0.15, beamRange: 38 },
  titan: { x: 0.82, y: 0.62, z: -1.92, lensW: 0.34, lensH: 0.19, beamRange: 42 }
};

export function getVehicleHeadlightMount(vehicleId: VehicleDefinition["id"]): HeadlightMount {
  return VEHICLE_HEADLIGHT_MOUNTS[vehicleId];
}

function makeHeadlightFlareTexture(device: pc.GraphicsDevice): pc.Texture {
  const can = document.createElement("canvas");
  can.width = 128;
  can.height = 128;
  const ctx = can.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Crisp hot xenon core + soft horizontal anamorphic lens streak
    const core = ctx.createRadialGradient(64, 64, 2, 64, 64, 52);
    core.addColorStop(0.0, "rgba(255,255,255,1)");
    core.addColorStop(0.28, "rgba(255,244,218,0.92)");
    core.addColorStop(0.62, "rgba(255,214,150,0.34)");
    core.addColorStop(1.0, "rgba(255,200,120,0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, 128, 128);

    const streak = ctx.createLinearGradient(0, 64, 128, 64);
    streak.addColorStop(0.0, "rgba(255,240,210,0)");
    streak.addColorStop(0.5, "rgba(255,252,240,0.75)");
    streak.addColorStop(1.0, "rgba(255,240,210,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(0, 58, 128, 12);
  }
  const tex = new pc.Texture(device, { width: 128, height: 128, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

function makeDamageSmokeTexture(device: pc.GraphicsDevice, isFire: boolean): pc.Texture {
  const can = document.createElement("canvas");
  can.width = 96;
  can.height = 96;
  const ctx = can.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 44);
    if (isFire) {
      g.addColorStop(0.0, "rgba(255,250,200,1)");
      g.addColorStop(0.32, "rgba(255,142,24,0.88)");
      g.addColorStop(0.68, "rgba(205,40,8,0.42)");
      g.addColorStop(1.0, "rgba(0,0,0,0)");
    } else {
      g.addColorStop(0.0, "rgba(62,60,58,0.78)");
      g.addColorStop(0.45, "rgba(38,38,40,0.48)");
      g.addColorStop(1.0, "rgba(0,0,0,0)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
  }
  const tex = new pc.Texture(device, { width: 96, height: 96, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Pure helper computing feathered ground contact-shadow decal scale from
 * real vehicle dimensions (safe for unit tests without a WebGL context).
 */
export function computeContactShadowScale(dim: {
  readonly width: number;
  readonly length: number;
}): { scaleX: number; scaleZ: number } {
  return {
    scaleX: dim.width * 1.38,
    scaleZ: dim.length * 1.28
  };
}

function makeContactShadowTexture(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 256);
    ctx.save();
    ctx.translate(64, 128);
    ctx.scale(1.0, 2.0);
    // Soft multi-stop feathered radial darkening (no hard edge or grey halo)
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 58);
    grad.addColorStop(0.0, "rgba(0,0,0,0.88)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.68)");
    grad.addColorStop(0.75, "rgba(0,0,0,0.28)");
    grad.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new pc.Texture(device, {
    width: 128,
    height: 256,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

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

interface GlbWheelRig {
  steerPivot: pc.Entity;
  spinPivot: pc.Entity;
  isFront: boolean;
}

/**
 * PlayCanvas vehicle visual hierarchy strictly separated from simulation state.
 * Loads approved GLB vehicle models via AssetLoader when present in ASSET_MANIFEST
 * (e.g., Bruiser CC-BY-4.0 pilot), keeping procedural meshes strictly as immediate
 * loading stand-ins and for classes whose GLBs are still pending acquisition.
 */
export class VehicleVisual {
  readonly root: pc.Entity;
  readonly chassisPivot: pc.Entity;
  readonly attachmentNodes: Record<string, pc.Entity> = {};

  private readonly proceduralGroup: pc.Entity;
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

  private readonly glbWheels: GlbWheelRig[] = [];
  private glbSteeringWheel: pc.Entity | null = null;
  private readonly glbSteeringBaseRot = new pc.Quat();
  private readonly tempSteerQuat = new pc.Quat();
  private readonly tempFinalQuat = new pc.Quat();
  private readonly glbPaintMats: pc.StandardMaterial[] = [];
  private readonly glbAccentMats: pc.StandardMaterial[] = [];
  private readonly glbBrakeMats: pc.StandardMaterial[] = [];
  private readonly glbHeadlightMats: pc.StandardMaterial[] = [];
  private readonly glbRimMats: pc.StandardMaterial[] = [];
  private readonly glbClonedMats: pc.StandardMaterial[] = [];
  private readonly graphicsDevice: pc.GraphicsDevice;
  private readonly worldPbrSetters: Array<(enabled: boolean) => void> = [];
  private worldPbrEnabled = true;
  private readonly fresnelRimSetters: Array<(enabled: boolean) => void> = [];
  private fresnelRimEnabled = true;
  private fresnelColor: readonly [number, number, number] = [1.0, 0.68, 0.36];
  private fresnelIntensity = 0.82;
  private bloomEmissiveEnabled = true;
  private readonly exhaustLightEntity: pc.Entity;
  private readonly headlightMatRef: pc.StandardMaterial;
  private readonly headlightConesGroup: pc.Entity;
  private readonly headlightSpotLights: pc.LightComponent[] = [];
  private readonly headlightFlareTex: pc.Texture;
  private readonly beamConeTex: pc.Texture;
  private readonly contactShadowEntity: pc.Entity;
  private readonly contactShadowTex: pc.Texture;
  private latestLoadout: VehicleLoadout | null = null;
  private clearCoatEnabled = true;
  private destroyed = false;
  readonly ready: Promise<void>;

  private boostFlamePulse = 0;

  // Live damage presentation (hood steam/smoke, engine fire, hit jolt) & super-attack power-up aura
  private readonly damageSmokeTex: pc.Texture;
  private readonly damageFireTex: pc.Texture;
  private readonly damageSmokeMat: pc.StandardMaterial;
  private readonly damageFireMat: pc.StandardMaterial;
  private readonly damageSmokePuffs: Array<{ entity: pc.Entity; phase: number; ox: number; oz: number }> = [];
  private readonly damageFlameEntity: pc.Entity;
  private readonly damageFireLight: pc.LightComponent;
  private readonly powerRingMesh: pc.Mesh;
  private readonly powerRingEntity: pc.Entity;
  private readonly powerPulseRingEntity: pc.Entity;
  private readonly powerRingMat: pc.StandardMaterial;
  private readonly powerPulseMat: pc.StandardMaterial;
  private readonly powerLight: pc.LightComponent;
  private powerAuraTimer = 0;
  private powerAuraDuration = 1.65;
  private activePowerColor: string | null = null;
  private hitJoltIntensity = 0;
  private hitJoltPhase = 0;
  private hitFlashTimer = 0;
  private dmgAnimTime = 0;

  constructor(
    app: pc.Application,
    name: string,
    readonly config: VehicleDefinition,
    isDummy = false,
    assetLoader?: AssetLoader
  ) {
    const dim = config.dimensions;
    this.graphicsDevice = app.graphicsDevice;
    this.root = new pc.Entity(name);
    this.chassisPivot = new pc.Entity(`${name}-chassis-pivot`);

    // LEVEL 4 — Soft grounded contact shadow glued to road surface beneath chassis
    this.contactShadowTex = makeContactShadowTexture(this.graphicsDevice);
    const contactMat = new pc.StandardMaterial();
    contactMat.diffuse = new pc.Color(0, 0, 0);
    contactMat.opacityMap = this.contactShadowTex;
    contactMat.opacityMapChannel = "a";
    contactMat.opacity = 0.72;
    contactMat.blendType = pc.BLEND_NORMAL;
    contactMat.depthWrite = false;
    contactMat.metalness = 0;
    contactMat.gloss = 0;
    contactMat.useMetalness = true;
    contactMat.useLighting = false;
    contactMat.useFog = true;
    contactMat.update();
    this.materials.push(contactMat);

    const csScale = computeContactShadowScale(dim);
    this.contactShadowEntity = new pc.Entity(`${name}-contact-shadow`);
    this.contactShadowEntity.addComponent("render", {
      type: "plane",
      material: contactMat,
      castShadows: false,
      receiveShadows: false
    });
    this.contactShadowEntity.setLocalPosition(0, 0.032, 0);
    this.contactShadowEntity.setLocalScale(csScale.scaleX, 1, csScale.scaleZ);
    this.root.addChild(this.contactShadowEntity);
    this.root.addChild(this.chassisPivot);
    this.proceduralGroup = new pc.Entity(`${name}-procedural-placeholder`);
    this.chassisPivot.addChild(this.proceduralGroup);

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
    const flameMat = makePbrMaterial("#39B9D8", 0.0, 0.9, "#FF9A3C", 3.4);
    flameMat.blendType = pc.BLEND_ADDITIVEALPHA;
    flameMat.depthWrite = false;
    flameMat.update();

    this.bodyMat = bodyMat;
    this.wheelRimMat = metalMat;
    this.accentMat = accentMat;
    this.trimMat = darkTrimMat;
    this.flameMat = flameMat;
    this.brakeLightMat = brakeMat;
    this.headlightMatRef = headlightMat;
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

    // Headlights & brake lights (procedural placeholder)
    const frontZ = -dim.length * 0.5 + 0.02;
    const rearZ = dim.length * 0.5 - 0.02;
    const lightX = dim.width * 0.34;
    const lightY = dim.groundClearance + dim.height * 0.34;

    addPart(this.proceduralGroup, "headlight-l", "box", headlightMat, -lightX, lightY, frontZ, 0.36, 0.12, 0.08);
    addPart(this.proceduralGroup, "headlight-r", "box", headlightMat, lightX, lightY, frontZ, 0.36, 0.12, 0.08);
    addPart(this.proceduralGroup, "brakelight-l", "box", brakeMat, -lightX, lightY + 0.05, rearZ, 0.42, 0.12, 0.08);
    addPart(this.proceduralGroup, "brakelight-r", "box", brakeMat, lightX, lightY + 0.05, rearZ, 0.42, 0.12, 0.08);

    // Exact GLB-measured headlight beam cones, HDR xenon flares & real shadow-casting spot lights
    const hl = getVehicleHeadlightMount(config.id);
    this.beamConeTex = makeSoftBeamConeTexture(this.graphicsDevice);
    this.headlightFlareTex = makeHeadlightFlareTexture(this.graphicsDevice);

    const beamMat = new pc.StandardMaterial();
    beamMat.diffuse = new pc.Color(0, 0, 0);
    beamMat.emissive = new pc.Color(1.0, 0.94, 0.8);
    beamMat.emissiveMap = this.beamConeTex;
    beamMat.emissiveIntensity = 0.36;
    beamMat.opacityMap = this.beamConeTex;
    beamMat.opacityMapChannel = "a";
    beamMat.opacity = 0.11;
    beamMat.blendType = pc.BLEND_ADDITIVEALPHA;
    beamMat.depthWrite = false;
    beamMat.cull = pc.CULLFACE_NONE;
    beamMat.useLighting = false;
    beamMat.update();

    const flareMat = new pc.StandardMaterial();
    flareMat.diffuse = new pc.Color(0, 0, 0);
    flareMat.emissive = new pc.Color(1.0, 0.95, 0.84);
    flareMat.emissiveMap = this.headlightFlareTex;
    flareMat.emissiveIntensity = 7.2;
    flareMat.opacityMap = this.headlightFlareTex;
    flareMat.opacityMapChannel = "a";
    flareMat.opacity = 0.92;
    flareMat.blendType = pc.BLEND_ADDITIVEALPHA;
    flareMat.depthWrite = false;
    flareMat.cull = pc.CULLFACE_BACK;
    flareMat.useLighting = false;
    flareMat.update();
    this.materials.push(beamMat, flareMat);

    this.headlightConesGroup = new pc.Entity(`${name}-headlight-beams`);
    this.headlightConesGroup.enabled = false;
    this.chassisPivot.addChild(this.headlightConesGroup);

    const beamLen = 10.8;
    const beamTiltDeg = 81; // Apex at exact lens, widening forward (-Z) and pitched down onto road
    const tiltRad = (beamTiltDeg * Math.PI) / 180;
    const apexCos = Math.cos(tiltRad);
    const apexSin = Math.sin(tiltRad);

    for (const side of [-1, 1]) {
      const lx = side * hl.x;
      // Glowing xenon lens flare disc sitting flush 2cm ahead of real headlight glass (only visible from front!)
      const flare = new pc.Entity(`${name}-hl-flare-${side > 0 ? "r" : "l"}`);
      flare.addComponent("render", {
        type: "plane",
        material: flareMat,
        castShadows: false,
        receiveShadows: false
      });
      flare.setLocalPosition(lx, hl.y, hl.z - 0.03);
      flare.setLocalEulerAngles(-90, 0, 0); // Plane +Y normal faces strictly forward (-Z)
      flare.setLocalScale(hl.lensW * 2.1, 1, hl.lensH * 2.1);
      this.headlightConesGroup.addChild(flare);

      // Soft volumetric beam cone pinned strictly at the exact lens apex
      const cone = new pc.Entity(`${name}-beam-${side > 0 ? "r" : "l"}`);
      cone.addComponent("render", {
        type: "cone",
        material: beamMat,
        castShadows: false,
        receiveShadows: false
      });
      cone.setLocalPosition(
        lx,
        hl.y - beamLen * 0.5 * apexCos,
        hl.z - beamLen * 0.5 * apexSin
      );
      cone.setLocalEulerAngles(beamTiltDeg, 0, 0);
      cone.setLocalScale(2.35, beamLen, 1.15);
      this.headlightConesGroup.addChild(cone);

      // Real PlayCanvas spot light illuminating walls/props brightly and throwing dynamic back-side shadows
      if (!isDummy) {
        const spotEnt = new pc.Entity(`${name}-hl-spot-${side > 0 ? "r" : "l"}`);
        spotEnt.addComponent("light", {
          type: "spot",
          color: new pc.Color(1.0, 0.93, 0.78),
          intensity: side === -1 ? 26.0 : 18.0,
          range: Math.max(42, hl.beamRange + 8),
          innerConeAngle: 20,
          outerConeAngle: 42,
          falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
          castShadows: side === -1,
          shadowResolution: 1024,
          shadowBias: 0.008,
          normalOffsetBias: 0.025,
          shadowType: pc.SHADOW_PCF3_32F
        });
        spotEnt.setLocalPosition(lx, hl.y, hl.z - 0.04);
        spotEnt.setLocalEulerAngles(83, side * 2.0, 0); // local -Y sweeps forward (-Z) and 7° down across floor + props + walls
        this.headlightConesGroup.addChild(spotEnt);
        if (spotEnt.light) this.headlightSpotLights.push(spotEnt.light);
      }
    }

    // Shadowless single central spot highlight for bots / opponents so every car illuminates road ahead
    if (isDummy) {
      const botSpot = new pc.Entity(`${name}-hl-spot-bot`);
      botSpot.addComponent("light", {
        type: "spot",
        color: new pc.Color(1.0, 0.93, 0.8),
        intensity: 6.2,
        range: Math.min(26, hl.beamRange * 0.72),
        innerConeAngle: 18,
        outerConeAngle: 40,
        falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
        castShadows: false
      });
      botSpot.setLocalPosition(0, hl.y, hl.z - 0.04);
      botSpot.setLocalEulerAngles(78, 0, 0);
      this.headlightConesGroup.addChild(botSpot);
      if (botSpot.light) this.headlightSpotLights.push(botSpot.light);
    }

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

    // LEVEL 6 — Real dynamic rear exhaust boost light painting asphalt & bumper behind car
    this.exhaustLightEntity = new pc.Entity(`${name}-exhaust-light`);
    this.exhaustLightEntity.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.52, 0.16),
      intensity: 3.8,
      range: 8.5,
      castShadows: false
    });
    this.exhaustLightEntity.setLocalPosition(0, 0.52, (exL.z + exR.z) * 0.5 + 1.05);
    this.exhaustLightEntity.enabled = false;
    this.chassisPivot.addChild(this.exhaustLightEntity);

    // Realistic hull damage smoke/fire over the engine bay (scales automatically with hp/maxHp)
    this.damageSmokeTex = makeDamageSmokeTexture(this.graphicsDevice, false);
    this.damageFireTex = makeDamageSmokeTexture(this.graphicsDevice, true);

    this.damageSmokeMat = new pc.StandardMaterial();
    this.damageSmokeMat.diffuse = new pc.Color(0.28, 0.27, 0.26);
    this.damageSmokeMat.opacityMap = this.damageSmokeTex;
    this.damageSmokeMat.opacityMapChannel = "a";
    this.damageSmokeMat.opacity = 0.65;
    this.damageSmokeMat.blendType = pc.BLEND_NORMAL;
    this.damageSmokeMat.depthWrite = false;
    this.damageSmokeMat.cull = pc.CULLFACE_NONE;
    this.damageSmokeMat.update();

    this.damageFireMat = new pc.StandardMaterial();
    this.damageFireMat.diffuse = new pc.Color(0, 0, 0);
    this.damageFireMat.emissive = new pc.Color(1.0, 0.52, 0.12);
    this.damageFireMat.emissiveMap = this.damageFireTex;
    this.damageFireMat.emissiveIntensity = 5.4;
    this.damageFireMat.opacityMap = this.damageFireTex;
    this.damageFireMat.opacityMapChannel = "a";
    this.damageFireMat.opacity = 0.9;
    this.damageFireMat.blendType = pc.BLEND_ADDITIVEALPHA;
    this.damageFireMat.depthWrite = false;
    this.damageFireMat.cull = pc.CULLFACE_NONE;
    this.damageFireMat.update();
    this.materials.push(this.damageSmokeMat, this.damageFireMat);

    const hoodZ = -dim.length * 0.28;
    const hoodY = dim.height * 0.64;
    for (let i = 0; i < 4; i++) {
      const puff = new pc.Entity(`${name}-dmg-smoke-${i}`);
      puff.addComponent("render", {
        type: "sphere",
        material: this.damageSmokeMat,
        castShadows: false,
        receiveShadows: false
      });
      puff.enabled = false;
      this.chassisPivot.addChild(puff);
      this.damageSmokePuffs.push({
        entity: puff,
        phase: i * 0.25,
        ox: (i % 2 === 0 ? -1 : 1) * 0.22,
        oz: hoodZ + (i - 1.5) * 0.12
      });
    }

    this.damageFlameEntity = new pc.Entity(`${name}-dmg-flame`);
    this.damageFlameEntity.addComponent("render", {
      type: "cone",
      material: this.damageFireMat,
      castShadows: false,
      receiveShadows: false
    });
    this.damageFlameEntity.setLocalPosition(0, hoodY + 0.24, hoodZ);
    this.damageFlameEntity.setLocalScale(0.68, 0.92, 0.68);
    this.damageFlameEntity.enabled = false;
    this.chassisPivot.addChild(this.damageFlameEntity);

    const dmgLightEnt = new pc.Entity(`${name}-dmg-fire-light`);
    dmgLightEnt.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.42, 0.1),
      intensity: 0,
      range: 9.0,
      castShadows: false
    });
    dmgLightEnt.setLocalPosition(0, hoodY + 0.5, hoodZ - 0.15);
    dmgLightEnt.enabled = false;
    this.chassisPivot.addChild(dmgLightEnt);
    this.damageFireLight = dmgLightEnt.light!;

    // Super-attack power-up aura (glowing ring + rising surge shimmer + under-chassis light flash)
    this.powerRingMesh = pc.createTorus(this.graphicsDevice, {
      ringRadius: 1.0,
      tubeRadius: 0.042,
      segments: 40,
      sides: 8
    });
    this.powerRingMat = makePbrMaterial("#FF9F1C", 0.0, 0.9, "#FF9F1C", 3.6);
    this.powerRingMat.opacity = 0.0;
    this.powerRingMat.blendType = pc.BLEND_ADDITIVEALPHA;
    this.powerRingMat.depthWrite = false;
    this.powerRingMat.update();

    this.powerPulseMat = makePbrMaterial("#FF9F1C", 0.0, 0.9, "#FF9F1C", 5.8);
    this.powerPulseMat.opacity = 0.0;
    this.powerPulseMat.blendType = pc.BLEND_ADDITIVEALPHA;
    this.powerPulseMat.depthWrite = false;
    this.powerPulseMat.update();
    this.materials.push(this.powerRingMat, this.powerPulseMat);

    this.powerRingEntity = new pc.Entity(`${name}-power-ring`);
    this.powerRingEntity.addComponent("render", {
      meshInstances: [new pc.MeshInstance(this.powerRingMesh, this.powerRingMat)],
      castShadows: false,
      receiveShadows: false
    });
    this.powerRingEntity.setLocalPosition(0, 0.18, 0);
    this.powerRingEntity.setLocalScale(dim.width * 0.85, 0.65, dim.length * 0.62);
    this.powerRingEntity.enabled = false;
    this.root.addChild(this.powerRingEntity);

    this.powerPulseRingEntity = new pc.Entity(`${name}-power-pulse`);
    this.powerPulseRingEntity.addComponent("render", {
      meshInstances: [new pc.MeshInstance(this.powerRingMesh, this.powerPulseMat)],
      castShadows: false,
      receiveShadows: false
    });
    this.powerPulseRingEntity.setLocalPosition(0, 0.18, 0);
    this.powerPulseRingEntity.enabled = false;
    this.root.addChild(this.powerPulseRingEntity);

    const pLightEnt = new pc.Entity(`${name}-power-light`);
    pLightEnt.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.62, 0.18),
      intensity: 0,
      range: 13.0,
      castShadows: false
    });
    pLightEnt.setLocalPosition(0, 0.72, 0);
    pLightEnt.enabled = false;
    this.root.addChild(pLightEnt);
    this.powerLight = pLightEnt.light!;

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

    // Load approved GLB model asynchronously if registered in ASSET_MANIFEST
    const manifestEntry = getAssetById(`vehicle-${config.id}-glb`);
    if (assetLoader && manifestEntry && manifestEntry.approvalStatus === "approved") {
      this.ready = this.attachGlbModel(assetLoader, manifestEntry.id, isDummy);
    } else {
      this.ready = Promise.resolve();
    }
  }

  private async attachGlbModel(
    loader: AssetLoader,
    assetId: string,
    isDummy: boolean
  ): Promise<void> {
    try {
      await loader.loadFromManifest(assetId);
      if (this.destroyed) return;

      const model = loader.instantiateGlb(assetId, `${this.root.name}-glb`);
      if (!model) return;

      // GLB faces +Z forward; rotate 180 deg around Y to match IRON DRIFT -Z forward
      model.setLocalEulerAngles(0, 180, 0);
      model.setLocalPosition(0, 0, 0);
      // Scale oversized semi-tractor slightly so Titan fits garage & arena clearance cleanly
      const modelScale = this.config.id === "titan" ? 0.84 : 1.0;
      if (modelScale !== 1.0) {
        model.setLocalScale(modelScale, modelScale, modelScale);
      }
      this.chassisPivot.addChild(model);

      // Disable procedural box hull & wheels once real GLB is attached
      this.proceduralGroup.enabled = false;
      for (const w of this.wheels) {
        w.pivot.enabled = false;
      }

      // Clone customizable materials so multiple vehicles stay independent, enable shadows & clearcoat
      const clonedMap = new Map<pc.StandardMaterial, pc.StandardMaterial>();
      const renders = model.findComponents("render") as pc.RenderComponent[];
      for (const renderComp of renders) {
        renderComp.castShadows = true;
        renderComp.receiveShadows = true;
        for (const mi of renderComp.meshInstances) {
          const orig = mi.material;
          if (!(orig instanceof pc.StandardMaterial)) continue;

          const name = orig.name ?? "";
          // Skip shadow casting on interior, transparent glass, lamp lenses, and tiny sub-parts
          // so the exterior hull & wheels keep crisp silhouettes at much lower shadow-pass cost.
          const skipShadowCast =
            /^(Glass|Frit|Lens|Lamp_|Reflector_|Mirror$|Plate|Bolt|Cap|Disc|Pad|Caliper|Spring|Damper|Carpet|Headliner|Seat|Screens|Screen_|Speaker|Belt|Pedal|Skin_|Wiper|Seal|Gap)/i.test(
              name
            );
          mi.castShadow = !skipShadowCast;
          if (/^(Glass|Lamp_Glass|Lens)/i.test(name)) {
            mi.receiveShadow = false;
          }

          const isAccentPaint = name === "Paint_Race_Blue";
          const isPaint =
            !isAccentPaint && name.startsWith("Paint_") && name !== "Paint_Black";
          const isBrake =
            name === "Lens_Red" || name === "Lamp_RedDark" || name === "Lamp_Red";
          const isHeadlight =
            name === "Lamp_Glass" ||
            name === "Reflector_Chrome" ||
            name === "Reflector" ||
            name === "Lamp_Chrome" ||
            name === "Lens";
          const isRim =
            name === "Alloy_Dark" ||
            name === "Alloy_Black" ||
            name === "Alloy_Gun" ||
            name === "Alloy" ||
            name === "Rim";
          const isTire =
            name === "Tyre" ||
            name === "Rubber" ||
            name === "Sidewall" ||
            name.startsWith("Tread_");

          if (!isPaint && !isAccentPaint && !isBrake && !isHeadlight && !isRim && !isTire) {
            continue;
          }

          let cloned = clonedMap.get(orig);
          if (!cloned) {
            cloned = orig.clone();
            clonedMap.set(orig, cloned);
            this.glbClonedMats.push(cloned);

            if (isPaint) {
              cloned.clearCoat = this.clearCoatEnabled ? 1.0 : 0.0;
              cloned.clearCoatGloss = 0.92;
              cloned.metalness = Math.max(cloned.metalness, 0.55);
              cloned.gloss = Math.max(cloned.gloss, 0.65);
              if (isDummy) {
                cloned.diffuse.fromString("#3A3E42");
              }
              this.worldPbrSetters.push(
                attachWorldPbrShader(
                  this.graphicsDevice,
                  cloned,
                  { kind: "vehiclePaint" },
                  this.worldPbrEnabled
                )
              );
              this.fresnelRimSetters.push(
                attachFresnelRimShader(
                  this.graphicsDevice,
                  cloned,
                  this.fresnelColor,
                  this.fresnelIntensity,
                  3.8,
                  this.fresnelRimEnabled
                )
              );
              cloned.update();
              this.glbPaintMats.push(cloned);
            } else if (isTire) {
              // Strictly dielectric matte rubber (no glossy plastic tire sheen)
              cloned.metalness = 0.0;
              cloned.gloss = Math.min(cloned.gloss, 0.22);
              cloned.clearCoat = 0.0;
              cloned.update();
            } else if (isAccentPaint) {
              cloned.clearCoat = this.clearCoatEnabled ? 1.0 : 0.0;
              cloned.clearCoatGloss = 0.92;
              cloned.update();
              this.glbAccentMats.push(cloned);
            } else if (isBrake) {
              cloned.emissive.set(1.0, 0.08, 0.05);
              cloned.emissiveIntensity = this.bloomEmissiveEnabled ? 1.9 : 0.45;
              cloned.update();
              this.glbBrakeMats.push(cloned);
            } else if (isHeadlight) {
              cloned.emissive.set(1.0, 0.92, 0.76);
              cloned.emissiveIntensity = this.bloomEmissiveEnabled ? 6.8 : 1.15;
              cloned.update();
              this.glbHeadlightMats.push(cloned);
            } else if (isRim) {
              this.glbRimMats.push(cloned);
            }
          }
          mi.material = cloned;
        }
      }

      // Wrap wheel nodes in steerPivot -> spinPivot preserving exact mesh rotations.
      // Supports both passenger cars (Wheel_FL/FR/RL/RR) and heavy truck (Wheel_1/2_Left/Right).
      const wheelDefs: ReadonlyArray<{ names: readonly string[]; isFront: boolean }> = [
        { names: ["Wheel_FL", "Wheel_1_Left"], isFront: true },
        { names: ["Wheel_FR", "Wheel_1_Right"], isFront: true },
        { names: ["Wheel_RL", "Wheel_2_Left"], isFront: false },
        { names: ["Wheel_RR", "Wheel_2_Right"], isFront: false }
      ];

      for (const wd of wheelDefs) {
        let node: pc.Entity | null = null;
        for (const candidate of wd.names) {
          node = model.findByName(candidate) as pc.Entity | null;
          if (node) break;
        }
        if (!node || !node.parent) continue;
        const parent = node.parent;
        const localPos = node.getLocalPosition().clone();
        const localRot = node.getLocalRotation().clone();

        const steerPivot = new pc.Entity(`${node.name}-steer-pivot`);
        steerPivot.setLocalPosition(localPos);
        parent.addChild(steerPivot);

        const spinPivot = new pc.Entity(`${node.name}-spin-pivot`);
        steerPivot.addChild(spinPivot);

        node.reparent(spinPivot);
        node.setLocalPosition(0, 0, 0);
        node.setLocalRotation(localRot);

        this.glbWheels.push({ steerPivot, spinPivot, isFront: wd.isFront });
      }

      const steerWheel = model.findByName("Steering_Wheel") as pc.Entity | null;
      if (steerWheel) {
        this.glbSteeringWheel = steerWheel;
        this.glbSteeringBaseRot.copy(steerWheel.getLocalRotation());
      }

      if (this.latestLoadout) {
        this.applyLoadout(this.latestLoadout);
      }
    } catch (err) {
      console.warn(
        `[VehicleVisual] Falling back to placeholder mesh for "${this.config.id}":`,
        err
      );
    }
  }

  setGraphicsPreset(preset: GraphicsPreset): void {
    const cfg = getGraphicsPresetConfig(preset);
    this.clearCoatEnabled = cfg.useClearCoat;
    for (const mat of this.glbPaintMats) {
      mat.clearCoat = cfg.useClearCoat ? 1.0 : 0.0;
      mat.update();
    }
    for (const mat of this.glbAccentMats) {
      mat.clearCoat = cfg.useClearCoat ? 1.0 : 0.0;
      mat.update();
    }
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
    addPart(this.proceduralGroup, "hull-main", "box", bodyMat, 0, baseY, 0, dim.width, 0.48, dim.length * 0.96);
    addPart(this.proceduralGroup, "nose-splitter", "box", trimMat, 0, dim.groundClearance + 0.06, -dim.length * 0.47, dim.width * 0.96, 0.14, 0.55);
    addPart(this.proceduralGroup, "hood-stripe", "box", accentMat, 0, baseY + 0.26, -0.75, 0.42, 0.04, 2.2);
    // Low canopy
    addPart(this.proceduralGroup, "cockpit", "box", glassMat, 0, baseY + 0.36, 0.2, dim.width * 0.68, 0.38, 1.9, -4, 0, 0);
    // Side intake blades
    addPart(this.proceduralGroup, "skirt-l", "box", accentMat, -dim.width * 0.51, baseY - 0.12, 0.05, 0.08, 0.16, 2.6);
    addPart(this.proceduralGroup, "skirt-r", "box", accentMat, dim.width * 0.51, baseY - 0.12, 0.05, 0.08, 0.16, 2.6);
    // Twin-pylon rear wing
    addPart(this.proceduralGroup, "wing-pylon-l", "box", metalMat, -0.68, baseY + 0.42, dim.length * 0.4, 0.09, 0.48, 0.32);
    addPart(this.proceduralGroup, "wing-pylon-r", "box", metalMat, 0.68, baseY + 0.42, dim.length * 0.4, 0.09, 0.48, 0.32);
    addPart(this.proceduralGroup, "wing-blade", "box", accentMat, 0, baseY + 0.68, dim.length * 0.42, dim.width * 1.02, 0.08, 0.46, 10, 0, 0);
    // Twin rear exhausts
    addPart(this.proceduralGroup, "ex-l", "cylinder", metalMat, -0.42, 0.42, dim.length * 0.49, 0.24, 0.32, 0.24, 90, 0, 0);
    addPart(this.proceduralGroup, "ex-r", "cylinder", metalMat, 0.42, 0.42, dim.length * 0.49, 0.24, 0.32, 0.24, 90, 0, 0);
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
    addPart(this.proceduralGroup, "hull-main", "box", bodyMat, 0, baseY, 0, dim.width, 0.62, dim.length * 0.96);
    // Armored front ram bumper
    addPart(this.proceduralGroup, "front-bumper", "box", metalMat, 0, baseY - 0.14, -dim.length * 0.49, dim.width * 1.04, 0.34, 0.38);
    // Exposed chrome supercharger blower on hood
    addPart(this.proceduralGroup, "blower-base", "box", trimMat, 0, baseY + 0.38, -1.1, 0.68, 0.26, 0.95);
    addPart(this.proceduralGroup, "blower-scoop", "box", metalMat, 0, baseY + 0.56, -1.18, 0.58, 0.22, 0.58);
    // Combat hood stripes
    addPart(this.proceduralGroup, "stripe-l", "box", accentMat, -0.56, baseY + 0.32, 0, 0.18, 0.04, dim.length * 0.94);
    addPart(this.proceduralGroup, "stripe-r", "box", accentMat, 0.56, baseY + 0.32, 0, 0.18, 0.04, dim.length * 0.94);
    // Fastback armored cabin
    addPart(this.proceduralGroup, "cabin", "box", bodyMat, 0, baseY + 0.5, 0.35, dim.width * 0.76, 0.48, 1.95);
    addPart(this.proceduralGroup, "windshield", "box", glassMat, 0, baseY + 0.52, -0.62, dim.width * 0.7, 0.34, 0.12, -24, 0, 0);
    // Rear louvers & lip spoiler
    addPart(this.proceduralGroup, "spoiler", "box", accentMat, 0, baseY + 0.46, dim.length * 0.44, dim.width * 0.98, 0.16, 0.36, 18, 0, 0);
    // Heavy rear exhaust pipes
    addPart(this.proceduralGroup, "ex-l", "cylinder", metalMat, -0.58, 0.46, dim.length * 0.49, 0.28, 0.38, 0.28, 90, 0, 0);
    addPart(this.proceduralGroup, "ex-r", "cylinder", metalMat, 0.58, 0.46, dim.length * 0.49, 0.28, 0.38, 0.28, 90, 0, 0);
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
    addPart(this.proceduralGroup, "hull-main", "box", bodyMat, 0, baseY + 0.08, 0.1, dim.width, 0.88, dim.length * 0.92);
    // Heavy angled bulldozer ram plow
    addPart(this.proceduralGroup, "ram-plow", "box", metalMat, 0, baseY - 0.18, -dim.length * 0.48, dim.width * 1.12, 0.62, 0.55, 18, 0, 0);
    addPart(this.proceduralGroup, "ram-edge", "box", accentMat, 0, baseY - 0.42, -dim.length * 0.54, dim.width * 1.14, 0.16, 0.18);
    // Reinforced side armor skirts
    addPart(this.proceduralGroup, "armor-l", "box", trimMat, -dim.width * 0.52, baseY - 0.08, 0.0, 0.18, 0.56, dim.length * 0.78);
    addPart(this.proceduralGroup, "armor-r", "box", trimMat, dim.width * 0.52, baseY - 0.08, 0.0, 0.18, 0.56, dim.length * 0.78);
    addPart(this.proceduralGroup, "hazard-l", "box", accentMat, -dim.width * 0.56, baseY + 0.12, -0.4, 0.08, 0.18, 1.4);
    addPart(this.proceduralGroup, "hazard-r", "box", accentMat, dim.width * 0.56, baseY + 0.12, -0.4, 0.08, 0.18, 1.4);
    // Armored turret cab & narrow visor
    addPart(this.proceduralGroup, "cab", "box", bodyMat, 0, baseY + 0.78, -0.1, dim.width * 0.76, 0.56, 2.25);
    addPart(this.proceduralGroup, "visor", "box", glassMat, 0, baseY + 0.8, -1.24, dim.width * 0.62, 0.22, 0.1);
    // Dual vertical industrial exhaust stacks
    addPart(this.proceduralGroup, "stack-l", "cylinder", metalMat, -0.78, baseY + 0.92, 1.75, 0.28, 1.15, 0.28);
    addPart(this.proceduralGroup, "stack-r", "cylinder", metalMat, 0.78, baseY + 0.92, 1.75, 0.28, 1.15, 0.28);
    addPart(this.proceduralGroup, "roof-beacon", "box", accentMat, 0, baseY + 1.1, 0.0, 0.72, 0.12, 0.34);
  }

  /**
   * Applies purely visual cosmetic customizations live without touching stats.
   */
  applyLoadout(loadout: VehicleLoadout): void {
    this.latestLoadout = { ...loadout };

    const paintHex = findCosmeticHex(PAINT_OPTIONS, loadout.paint, this.config.chassisHex);
    this.bodyMat.diffuse.fromString(paintHex);
    this.bodyMat.update();

    for (const mat of this.glbPaintMats) {
      mat.diffuse.fromString(paintHex);
      mat.clearCoat = this.clearCoatEnabled ? 1.0 : 0.0;
      mat.update();
    }

    const wheelHex = findCosmeticHex(WHEEL_OPTIONS, loadout.wheels, "#767E87");
    this.wheelRimMat.diffuse.fromString(wheelHex);
    this.wheelRimMat.update();

    for (const mat of this.glbRimMats) {
      mat.diffuse.fromString(wheelHex);
      mat.update();
    }

    const decalHex = findCosmeticHex(DECAL_OPTIONS, loadout.decal, this.config.accentHex);
    this.accentMat.diffuse.fromString(decalHex);
    this.accentMat.emissive.fromString(decalHex);
    this.accentMat.emissiveIntensity = loadout.decal === "minimal" ? 0.04 : 0.55;
    this.accentMat.update();

    for (const mat of this.glbAccentMats) {
      mat.diffuse.fromString(decalHex);
      mat.clearCoat = this.clearCoatEnabled ? 1.0 : 0.0;
      mat.update();
    }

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
  setWorldPbrEnabled(enabled: boolean): void {
    this.worldPbrEnabled = enabled;
    for (const setter of this.worldPbrSetters) setter(enabled);
  }

  setWorldBaseY(baseY: number): void {
    for (const mat of this.glbPaintMats) {
      mat.setParameter("uVehicleBaseY", baseY);
    }
  }

  setContactShadowEnabled(enabled: boolean): void {
    this.contactShadowEntity.enabled = enabled;
  }

  setEmissiveBloomEnabled(enabled: boolean): void {
    this.bloomEmissiveEnabled = enabled;
    const headVal = enabled ? 6.8 : 1.15;
    this.headlightMatRef.emissiveIntensity = enabled ? 6.2 : 2.0;
    this.headlightMatRef.update();
    for (const m of this.glbHeadlightMats) {
      m.emissiveIntensity = headVal;
      m.update();
    }
    this.flameMat.emissiveIntensity = enabled ? 10.5 : 3.4;
    this.flameMat.update();
  }

  setVolumetricBeamsEnabled(enabled: boolean): void {
    this.headlightConesGroup.enabled = enabled;
  }

  setFresnelRimEnabled(enabled: boolean, kind?: Parameters<typeof getSpecialtyShaderConfig>[0]): void {
    this.fresnelRimEnabled = enabled;
    if (kind) {
      const cfg = getSpecialtyShaderConfig(kind);
      this.fresnelColor = cfg.rimColorRgb;
      this.fresnelIntensity = cfg.rimIntensity;
      for (const m of this.glbPaintMats) {
        m.setParameter(
          "uFresnelRimColor",
          new Float32Array([cfg.rimColorRgb[0], cfg.rimColorRgb[1], cfg.rimColorRgb[2]])
        );
      }
    }
    for (const setter of this.fresnelRimSetters) setter(enabled);
  }

  /** Trigger a vivid rising energy aura & light burst whenever this vehicle claims a super attack. */
  triggerPowerUpAura(accentHex: string, durationSec = 1.65): void {
    this.powerAuraDuration = durationSec;
    this.powerAuraTimer = durationSec;
    const col = new pc.Color().fromString(accentHex);
    this.powerRingMat.emissive.copy(col);
    this.powerRingMat.diffuse.copy(col);
    this.powerPulseMat.emissive.copy(col);
    this.powerPulseMat.diffuse.copy(col);
    this.powerLight.color.copy(col);
    this.powerLight.enabled = true;
    this.powerRingEntity.enabled = true;
    this.powerPulseRingEntity.enabled = true;
  }

  /** Maintain a sleek subtle glowing armed aura ring while carrying a super-attack pickup. */
  setActivePowerColor(accentHex: string | null): void {
    if (this.activePowerColor === accentHex) return;
    this.activePowerColor = accentHex;
    if (accentHex && this.powerAuraTimer <= 0) {
      const col = new pc.Color().fromString(accentHex);
      this.powerRingMat.emissive.copy(col);
      this.powerRingMat.diffuse.copy(col);
      this.powerLight.color.copy(col);
    }
  }

  /** Physical chassis recoil/jolt + hot damage spark flash when struck by a rocket, mine, EMP or ram. */
  triggerHitJolt(intensity = 0.85): void {
    this.hitJoltIntensity = Math.min(1.6, Math.max(this.hitJoltIntensity, intensity));
    this.hitFlashTimer = Math.max(this.hitFlashTimer, 0.14);
  }

  sync(state: VehicleSimState, isBraking: boolean, dt: number): void {
    this.dmgAnimTime += dt;
    this.root.setPosition(state.x, state.y, state.z);
    this.root.setEulerAngles(0, state.yaw * RAD_TO_DEG, 0);
    for (let i = 0; i < this.glbPaintMats.length; i++) {
      this.glbPaintMats[i]?.setParameter("uVehicleBaseY", state.y);
    }

    // Add realistic physical damage jolt on top of suspension pitch/roll
    let joltPitch = 0;
    let joltRoll = 0;
    if (this.hitJoltIntensity > 0.01) {
      this.hitJoltPhase += dt * 52;
      joltPitch = Math.sin(this.hitJoltPhase * 1.4) * this.hitJoltIntensity * 5.2;
      joltRoll = Math.cos(this.hitJoltPhase * 1.9) * this.hitJoltIntensity * 6.5;
      this.hitJoltIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.hitJoltIntensity = 0;
    }

    // Apply suspension bounce, drift rear visual yaw, roll, pitch & impact jolt to chassis only
    this.chassisPivot.setLocalPosition(0, state.suspensionOffset, 0);
    this.chassisPivot.setLocalEulerAngles(
      state.visualBodyPitchDeg + joltPitch,
      state.visualRearYawDeg,
      state.visualBodyRollDeg + joltRoll
    );

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.powerLight.color.set(1.0, 0.62, 0.22);
      this.powerLight.intensity = 5.5 * (this.hitFlashTimer / 0.14);
      this.powerLight.enabled = true;
    }

    // Progressive realistic hood damage smoke & engine fire driven directly by hull ratio
    const maxHp = Math.max(1, this.config.maxHp);
    const hpRatio = Math.max(0, Math.min(1, state.hp / maxHp));
    const smoking = hpRatio < 0.72 && state.hp > 0;
    const burning = hpRatio < 0.42 && state.hp > 0;
    const hoodZ = -this.config.dimensions.length * 0.28;
    const hoodY = this.config.dimensions.height * 0.62;

    for (let i = 0; i < this.damageSmokePuffs.length; i++) {
      const p = this.damageSmokePuffs[i]!;
      p.entity.enabled = smoking;
      if (!smoking) continue;
      p.phase = (p.phase + dt * (burning ? 1.55 : 0.95)) % 1;
      const trailZ = p.oz + p.phase * Math.min(2.4, state.speed * 0.08 + 0.35);
      const liftY = hoodY + 0.12 + p.phase * (burning ? 1.85 : 1.15);
      const swayX = p.ox + Math.sin(this.dmgAnimTime * 4.2 + i) * p.phase * 0.32;
      p.entity.setLocalPosition(swayX, liftY, trailZ);
      const sc = (burning ? 0.42 : 0.26) + p.phase * (burning ? 1.08 : 0.72);
      p.entity.setLocalScale(sc, sc * 0.85, sc);
    }
    if (smoking) {
      this.damageSmokeMat.diffuse.set(burning ? 0.14 : 0.42, burning ? 0.12 : 0.42, burning ? 0.12 : 0.44);
      this.damageSmokeMat.opacity = burning ? 0.68 : 0.36;
      this.damageSmokeMat.update();
    }

    if (burning) {
      const flk = 0.82 + Math.sin(this.dmgAnimTime * 34) * 0.22;
      this.damageFlameEntity.enabled = true;
      this.damageFlameEntity.setLocalPosition(0, hoodY + 0.22, hoodZ);
      this.damageFlameEntity.setLocalScale(0.62 * flk, 0.88 * flk, 0.62 * flk);
      this.damageFireLight.enabled = true;
      this.damageFireLight.intensity = 4.2 * flk;
    } else {
      this.damageFlameEntity.enabled = false;
      this.damageFireLight.enabled = false;
    }

    // Super-attack power-up surge aura + steady armed rim shimmer
    const dim = this.config.dimensions;
    if (this.powerAuraTimer > 0) {
      this.powerAuraTimer = Math.max(0, this.powerAuraTimer - dt);
      const p = 1 - this.powerAuraTimer / Math.max(0.01, this.powerAuraDuration);
      const easeOut = 1 - Math.pow(1 - p, 3);
      const ringScaleX = dim.width * (0.78 + easeOut * 0.72);
      const ringScaleZ = dim.length * (0.58 + easeOut * 0.56);

      this.powerRingEntity.enabled = true;
      this.powerRingEntity.setLocalPosition(0, 0.18 + Math.sin(p * Math.PI) * 0.25, 0);
      this.powerRingEntity.setLocalScale(ringScaleX, 0.75, ringScaleZ);
      this.powerRingMat.opacity = Math.max(0.18, 0.96 * (1 - p));
      this.powerRingMat.emissiveIntensity = 4.5 + (1 - p) * 4.5;
      this.powerRingMat.update();

      // Secondary energy collar sweeping smoothly upward over the body from tires to roof!
      this.powerPulseRingEntity.enabled = true;
      this.powerPulseRingEntity.setLocalPosition(0, 0.18 + easeOut * (dim.height + 0.85), 0);
      this.powerPulseRingEntity.setLocalScale(
        dim.width * (0.72 + (1 - p) * 0.22),
        0.55,
        dim.length * (0.56 + (1 - p) * 0.14)
      );
      this.powerPulseMat.opacity = Math.max(0, 0.95 * (1 - p * 1.15));
      this.powerPulseMat.update();

      if (this.hitFlashTimer <= 0) {
        this.powerLight.enabled = true;
        this.powerLight.intensity = 7.8 * Math.pow(1 - p, 1.6);
      }
    } else if (this.activePowerColor) {
      // Subtle crisp "super weapon armed" glow halo orbiting beneath the chassis
      const pulse = 0.26 + Math.sin(this.dmgAnimTime * 5.2) * 0.1;
      this.powerRingEntity.enabled = true;
      this.powerRingEntity.setLocalPosition(0, 0.14, 0);
      this.powerRingEntity.setLocalScale(dim.width * 0.8, 0.5, dim.length * 0.6);
      this.powerRingMat.opacity = pulse;
      this.powerRingMat.emissiveIntensity = 3.2;
      this.powerRingMat.update();
      this.powerPulseRingEntity.enabled = false;
      if (this.hitFlashTimer <= 0) {
        this.powerLight.enabled = true;
        this.powerLight.intensity = 1.6 + Math.sin(this.dmgAnimTime * 5.2) * 0.5;
      }
    } else {
      this.powerRingEntity.enabled = false;
      this.powerPulseRingEntity.enabled = false;
      if (this.hitFlashTimer <= 0) {
        this.powerLight.enabled = false;
      }
    }

    const spinDeg = -state.wheelSpinRad * RAD_TO_DEG;
    for (let i = 0; i < this.wheels.length; i++) {
      const wheel = this.wheels[i];
      if (!wheel) continue;
      if (wheel.isFront) {
        wheel.pivot.setLocalEulerAngles(0, state.visualWheelSteerDeg, 0);
      }
      wheel.roller.setLocalEulerAngles(spinDeg, 0, 0);
    }

    // Drive real GLB wheel pivots & interior steering wheel when loaded
    const glbSpinDeg = state.wheelSpinRad * RAD_TO_DEG;
    for (let i = 0; i < this.glbWheels.length; i++) {
      const gw = this.glbWheels[i];
      if (!gw) continue;
      if (gw.isFront) {
        gw.steerPivot.setLocalEulerAngles(0, state.visualWheelSteerDeg, 0);
      }
      gw.spinPivot.setLocalEulerAngles(glbSpinDeg, 0, 0);
    }
    if (this.glbSteeringWheel) {
      this.tempSteerQuat.setFromEulerAngles(0, 0, state.visualWheelSteerDeg * 2.4);
      this.tempFinalQuat.mul2(this.glbSteeringBaseRot, this.tempSteerQuat);
      this.glbSteeringWheel.setLocalRotation(this.tempFinalQuat);
    }

    // Brake light intensity feedback (both placeholder and GLB lenses)
    const brakeIntensity = this.bloomEmissiveEnabled
      ? isBraking
        ? 6.4
        : 1.9
      : isBraking
        ? 2.6
        : 0.45;
    this.brakeLightMat.emissiveIntensity = brakeIntensity;
    for (const mat of this.glbBrakeMats) {
      mat.emissiveIntensity = brakeIntensity;
    }

    // Boost exhaust flames + dynamic ground light behind tailpipes
    if (state.isBoosting) {
      this.boostFlamePulse += dt * 42;
      const flicker = 0.85 + Math.sin(this.boostFlamePulse) * 0.25;
      this.flameLeft.enabled = true;
      this.flameRight.enabled = true;
      this.flameLeft.setLocalScale(0.24, 1.25 * flicker, 0.24);
      this.flameRight.setLocalScale(0.24, 1.25 * flicker, 0.24);
      this.exhaustLightEntity.enabled = this.bloomEmissiveEnabled;
      if (this.exhaustLightEntity.light) {
        this.exhaustLightEntity.light.intensity = 4.2 * flicker;
      }
    } else {
      this.flameLeft.enabled = false;
      this.flameRight.enabled = false;
      this.exhaustLightEntity.enabled = false;
    }
  }

  destroy(): void {
    this.destroyed = true;
    for (const mat of this.materials) {
      mat.destroy();
    }
    for (const mat of this.glbClonedMats) {
      mat.destroy();
    }
    this.contactShadowTex.destroy();
    this.beamConeTex.destroy();
    this.headlightFlareTex.destroy();
    this.damageSmokeTex.destroy();
    this.damageFireTex.destroy();
    this.powerRingMesh.destroy();
    this.root.destroy();
  }
}
