import { MapSchema, Schema, type } from "@colyseus/schema";
import { GAME_IDENTITY, MATCH_CONSTANTS } from "@iron-drift/shared";

export class PlayerSchema extends Schema {
  @type("string") sessionId: string = "";
  @type("string") displayName: string = "";
  @type("string") vehicleId: string = "bruiser";
  @type("string") loadoutJson: string = "";
  @type("string") team: string = "none";

  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") z: number = 0;
  @type("number") vx: number = 0;
  @type("number") vy: number = 0;
  @type("number") vz: number = 0;
  @type("number") yaw: number = 0;
  @type("number") yawRate: number = 0;
  @type("number") speed: number = 0;

  @type("number") boost: number = 50;
  @type("number") hp: number = 140;
  @type("number") maxHp: number = 140;
  @type("boolean") alive: boolean = true;
  @type("boolean") isDrifting: boolean = false;
  @type("boolean") isBoosting: boolean = false;

  @type("number") visualRearYawDeg: number = 0;
  @type("number") visualBodyRollDeg: number = 0;
  @type("number") visualBodyPitchDeg: number = 0;
  @type("number") visualWheelSteerDeg: number = 0;
  @type("number") wheelSpinRad: number = 0;

  @type("string") specialWeapon: string = "";
  @type("number") abilityCooldown: number = 0;
  @type("boolean") abilityActive: boolean = false;
  @type("boolean") slowed: boolean = false;
  @type("boolean") invulnerable: boolean = false;

  @type("number") score: number = 0;
  @type("number") kills: number = 0;
  @type("number") deaths: number = 0;
  @type("number") assists: number = 0;
  @type("number") damageDealt: number = 0;
  @type("boolean") ready: boolean = false;

  @type("number") lastAckSeq: number = 0;
  @type("boolean") connected: boolean = true;
}

export class ProjectileSchema extends Schema {
  @type("string") id: string = "";
  @type("string") kind: string = "autocannon";
  @type("string") ownerId: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") z: number = 0;
  @type("number") vx: number = 0;
  @type("number") vy: number = 0;
  @type("number") vz: number = 0;
}

export class MineSchema extends Schema {
  @type("string") id: string = "";
  @type("string") ownerId: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") z: number = 0;
  @type("boolean") armed: boolean = false;
}

export class PickupSchema extends Schema {
  @type("string") id: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") z: number = 0;
  @type("string") slotType: string = "weapon";
  @type("string") weaponId: string = "homing_rocket";
  @type("boolean") available: boolean = true;
}

export class ArenaState extends Schema {
  @type("string") phase: string = "WAITING";
  @type("string") mode: string = "ffa";
  @type("boolean") isPrivate: boolean = false;
  @type("boolean") isRanked: boolean = false;
  @type("number") spectatorCount: number = 0;
  @type("string") roomCode: string = "";
  @type("string") hostId: string = "";
  @type("string") arena: string = GAME_IDENTITY.ARENA_NAME;
  @type("string") arenaId: string = "foundry_pit";
  @type("string") dynamicEventType: string = "none";
  @type("string") dynamicEventLabel: string = "STABLE";
  @type("number") dynamicElapsedSec: number = 0;
  @type("number") maxPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS;
  @type("number") targetPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS;
  @type("number") matchTimeRemaining: number = 0;
  @type("number") teamAlphaScore: number = 0;
  @type("number") teamBravoScore: number = 0;
  @type("string") winnerId: string = "";
  @type("string") winnerName: string = "";
  @type("string") winnerTeam: string = "none";
  @type("number") tick: number = 0;
  @type("number") serverTimeMs: number = 0;
  @type("string") furnacePhase: string = "IDLE";
  @type("number") furnaceCountdown: number = 35;

  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: ProjectileSchema }) projectiles = new MapSchema<ProjectileSchema>();
  @type({ map: MineSchema }) mines = new MapSchema<MineSchema>();
  @type({ map: PickupSchema }) pickups = new MapSchema<PickupSchema>();
}
