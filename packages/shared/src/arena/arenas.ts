import type { ArenaId } from "../types/index.js";

export interface ArenaPalette {
  readonly skyHex: string;
  readonly floorHex: string;
  readonly wallHex: string;
  readonly accentHex: string;
  readonly hazardHex: string;
}

export interface ArenaDefinition {
  readonly id: ArenaId;
  readonly name: string;
  readonly tagline: string;
  readonly isLaunch: boolean;
  readonly sizeMeters: number;
  readonly baseGripMultiplier: number;
  readonly hazardName: string;
  readonly hazardCycleSec: number;
  readonly hazardActiveSec: number;
  readonly hazardDps: number;
  readonly palette: ArenaPalette;
}

export const ARENA_CONFIGS: Readonly<Record<ArenaId, ArenaDefinition>> = {
  foundry_pit: {
    id: "foundry_pit",
    name: "THE FOUNDRY PIT",
    tagline: "Molten steel furnace & concrete bunkers",
    isLaunch: true,
    sizeMeters: 140,
    baseGripMultiplier: 1.0,
    hazardName: "FURNACE SURGE",
    hazardCycleSec: 45,
    hazardActiveSec: 10,
    hazardDps: 30,
    palette: {
      skyHex: "#101214",
      floorHex: "#2A2E33",
      wallHex: "#1B2024",
      accentHex: "#E87532",
      hazardHex: "#FF5A1F"
    }
  },
  neon_district: {
    id: "neon_district",
    name: "NEON DISTRICT",
    tagline: "Rain-slick megablock with active EMP grid",
    isLaunch: false,
    sizeMeters: 140,
    baseGripMultiplier: 0.92,
    hazardName: "GRID OVERLOAD",
    hazardCycleSec: 38,
    hazardActiveSec: 8,
    hazardDps: 24,
    palette: {
      skyHex: "#0B0D16",
      floorHex: "#1E2230",
      wallHex: "#141824",
      accentHex: "#39B9D8",
      hazardHex: "#C93BFF"
    }
  },
  dust_devil: {
    id: "dust_devil",
    name: "DUST DEVIL",
    tagline: "Scorched canyon quarry with sandstorm gusts",
    isLaunch: false,
    sizeMeters: 140,
    baseGripMultiplier: 0.86,
    hazardName: "SANDSTORM VORTEX",
    hazardCycleSec: 42,
    hazardActiveSec: 11,
    hazardDps: 20,
    palette: {
      skyHex: "#2B1E14",
      floorHex: "#6D4F36",
      wallHex: "#443124",
      accentHex: "#F4B942",
      hazardHex: "#E87532"
    }
  },
  frostbite: {
    id: "frostbite",
    name: "FROSTBITE",
    tagline: "Glacial depot with low-traction cryo zones",
    isLaunch: false,
    sizeMeters: 140,
    baseGripMultiplier: 0.78,
    hazardName: "CRYO WHITEOUT",
    hazardCycleSec: 40,
    hazardActiveSec: 9,
    hazardDps: 26,
    palette: {
      skyHex: "#0F1D26",
      floorHex: "#5D7A8C",
      wallHex: "#243540",
      accentHex: "#7CE0FF",
      hazardHex: "#39B9D8"
    }
  }
} as const;

export const ARENA_IDS: readonly ArenaId[] = [
  "foundry_pit",
  "neon_district",
  "dust_devil",
  "frostbite"
];

export function getArenaConfig(id: ArenaId): ArenaDefinition {
  return ARENA_CONFIGS[id];
}

export function validateArenaId(raw: unknown): ArenaId {
  if (
    raw === "foundry_pit" ||
    raw === "neon_district" ||
    raw === "dust_devil" ||
    raw === "frostbite"
  ) {
    return raw;
  }
  return "foundry_pit";
}
