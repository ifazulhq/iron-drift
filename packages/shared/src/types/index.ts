export type VehicleId = "viper" | "bruiser" | "titan";

export type GameMode = "ffa" | "tdm";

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
  | "fortress_mode";

export type WeaponId =
  | "autocannon"
  | "homing_rocket"
  | "proximity_mine"
  | "emp"
  | "nano_repair";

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
