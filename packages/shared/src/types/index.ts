export type VehicleId =
  | "viper"
  | "bruiser"
  | "titan"
  | "raptor"
  | "phantom"
  | "havoc"
  | "warden";

export type ArenaId =
  | "foundry_pit"
  | "neon_district"
  | "dust_devil"
  | "frostbite";

export type GameMode =
  | "ffa"
  | "tdm"
  | "core_control"
  | "last_car_standing"
  | "chaos_rush";

export type TeamId = "none" | "alpha" | "bravo";

export type MatchPhase =
  | "WAITING"
  | "COUNTDOWN"
  | "ACTIVE"
  | "OVERTIME"
  | "RESULTS"
  | "DISPOSED";

export type SignatureAbilityId =
  | "phase_dash"
  | "shock_ram"
  | "fortress_mode"
  | "overdrive_surge"
  | "cloak_shift"
  | "artillery_slam"
  | "aegis_bulwark";

export type WeaponId =
  | "autocannon"
  | "homing_rocket"
  | "proximity_mine"
  | "emp"
  | "nano_repair"
  | "tesla_arc"
  | "aegis_shield"
  | "orbital_strike"
  | "gravity_pulse";

export interface VehicleBaseStats {
  readonly id: VehicleId;
  readonly displayName: string;
  readonly role: string;
  readonly maxHp: number;
  readonly topSpeed: number;
  readonly boostSpeed: number;
  readonly turnRate: number;
  readonly ramMultiplier: number;
  readonly signatureAbility: SignatureAbilityId;
}

export interface ServerHealthResponse {
  readonly status: "ok";
  readonly service: string;
  readonly version: string;
  readonly uptimeSeconds: number;
  readonly timestamp: string;
  readonly simulationHz: number;
  readonly stateSyncHz: number;
}
