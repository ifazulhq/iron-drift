import type { VehicleId } from "../types/index.js";
import { VEHICLE_IDS } from "../vehicles/index.js";

export type PaintId =
  | "gunmetal"
  | "ember"
  | "glacier"
  | "crimson"
  | "olive"
  | "pearl"
  | "neon_magenta"
  | "arctic_steel"
  | "dune_rust"
  | "plasma_core";

export type WheelId = "steel" | "forged_gold" | "carbon" | "ion_cyan";

export type DecalId = "standard" | "twin_stripe" | "hazard" | "minimal";

export type BodyKitId = "stock" | "aero" | "heavy";

export type UnderglowId = "default" | "ember" | "cyan" | "emerald" | "crimson" | "off";

export type ExhaustId = "plasma" | "ion" | "crimson" | "solar";

export interface CosmeticOption<T extends string> {
  readonly id: T;
  readonly name: string;
  readonly hex: string;
}

export const PAINT_OPTIONS: readonly CosmeticOption<PaintId>[] = [
  { id: "gunmetal", name: "Gunmetal Steel", hex: "#2A3036" },
  { id: "ember", name: "Foundry Ember", hex: "#B54D1C" },
  { id: "glacier", name: "Glacier Cyan", hex: "#1B6B82" },
  { id: "crimson", name: "Crimson Alloy", hex: "#8E2424" },
  { id: "olive", name: "Tactical Olive", hex: "#3D4A35" },
  { id: "pearl", name: "Matte Pearl", hex: "#B8BCC0" },
  { id: "neon_magenta", name: "Neon Magenta", hex: "#C93BFF" },
  { id: "arctic_steel", name: "Arctic Steel", hex: "#7CE0FF" },
  { id: "dune_rust", name: "Dune Rust", hex: "#B86A30" },
  { id: "plasma_core", name: "Plasma Core", hex: "#F4B942" }
];

export const WHEEL_OPTIONS: readonly CosmeticOption<WheelId>[] = [
  { id: "steel", name: "Brushed Steel", hex: "#767E87" },
  { id: "forged_gold", name: "Forged Brass", hex: "#C29B48" },
  { id: "carbon", name: "Stealth Carbon", hex: "#1E2125" },
  { id: "ion_cyan", name: "Ion Anodized", hex: "#39B9D8" }
];

export const DECAL_OPTIONS: readonly CosmeticOption<DecalId>[] = [
  { id: "standard", name: "Factory Spec", hex: "#E87532" },
  { id: "twin_stripe", name: "Twin Racing", hex: "#F2F2EF" },
  { id: "hazard", name: "Industrial Hazard", hex: "#E8A632" },
  { id: "minimal", name: "Clean Stealth", hex: "#24292E" }
];

export const BODY_KIT_OPTIONS: readonly CosmeticOption<BodyKitId>[] = [
  { id: "stock", name: "Factory Frame", hex: "#4D545C" },
  { id: "aero", name: "Street Aero", hex: "#39B9D8" },
  { id: "heavy", name: "Heavy Guard", hex: "#E87532" }
];

export const UNDERGLOW_OPTIONS: readonly CosmeticOption<UnderglowId>[] = [
  { id: "default", name: "Class Default", hex: "#E87532" },
  { id: "ember", name: "Ember Orange", hex: "#E87532" },
  { id: "cyan", name: "Electric Cyan", hex: "#39B9D8" },
  { id: "emerald", name: "Toxic Green", hex: "#53B77B" },
  { id: "crimson", name: "Redline", hex: "#E44949" },
  { id: "off", name: "Disabled", hex: "#101214" }
];

export const EXHAUST_OPTIONS: readonly CosmeticOption<ExhaustId>[] = [
  { id: "plasma", name: "Plasma Amber", hex: "#FF9A3C" },
  { id: "ion", name: "Ion Blue", hex: "#39B9D8" },
  { id: "crimson", name: "Crimson Core", hex: "#FF3B3B" },
  { id: "solar", name: "Solar Gold", hex: "#FFD15C" }
];

/**
 * Purely visual cosmetic loadout. Strictly separated from authoritative vehicle stats.
 */
export interface VehicleLoadout {
  vehicleId: VehicleId;
  paint: PaintId;
  wheels: WheelId;
  decal: DecalId;
  bodyKit: BodyKitId;
  underglow: UnderglowId;
  exhaust: ExhaustId;
}

export const DEFAULT_LOADOUT: Readonly<VehicleLoadout> = {
  vehicleId: "bruiser",
  paint: "gunmetal",
  wheels: "steel",
  decal: "standard",
  bodyKit: "stock",
  underglow: "default",
  exhaust: "plasma"
};

export function findCosmeticHex<T extends string>(
  list: readonly CosmeticOption<T>[],
  id: T,
  fallbackHex: string
): string {
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item && item.id === id) return item.hex;
  }
  return fallbackHex;
}

export function sanitizeLoadout(raw: Partial<VehicleLoadout> | null | undefined): VehicleLoadout {
  const s = raw ?? {};
  const validVehicle = (v: unknown): VehicleId =>
    typeof v === "string" && (VEHICLE_IDS as readonly string[]).includes(v)
      ? (v as VehicleId)
      : DEFAULT_LOADOUT.vehicleId;
  const pick = <T extends string>(list: readonly CosmeticOption<T>[], val: unknown, def: T): T =>
    list.some((o) => o.id === val) ? (val as T) : def;

  return {
    vehicleId: validVehicle(s.vehicleId),
    paint: pick(PAINT_OPTIONS, s.paint, DEFAULT_LOADOUT.paint),
    wheels: pick(WHEEL_OPTIONS, s.wheels, DEFAULT_LOADOUT.wheels),
    decal: pick(DECAL_OPTIONS, s.decal, DEFAULT_LOADOUT.decal),
    bodyKit: pick(BODY_KIT_OPTIONS, s.bodyKit, DEFAULT_LOADOUT.bodyKit),
    underglow: pick(UNDERGLOW_OPTIONS, s.underglow, DEFAULT_LOADOUT.underglow),
    exhaust: pick(EXHAUST_OPTIONS, s.exhaust, DEFAULT_LOADOUT.exhaust)
  };
}

/**
 * Pure XP preview formula matching Phase 9 server design (preview only in Phase 8).
 */
export function estimateMatchXpPreview(
  kills: number,
  assists: number,
  won: boolean
): { base: number; kills: number; assists: number; victory: number; total: number } {
  const base = 100;
  const killXp = Math.max(0, kills) * 40;
  const assistXp = Math.max(0, assists) * 20;
  const victory = won ? 120 : 0;
  return {
    base,
    kills: killXp,
    assists: assistXp,
    victory,
    total: base + killXp + assistXp + victory
  };
}
