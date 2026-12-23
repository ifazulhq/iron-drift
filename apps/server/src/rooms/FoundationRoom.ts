import { Room, type Client } from "@colyseus/core";
import { Schema, type } from "@colyseus/schema";
import { GAME_IDENTITY, MATCH_CONSTANTS } from "@iron-drift/shared";

export class FoundationRoomState extends Schema {
  @type("string") phase: string = "WAITING";
  @type("string") arena: string = GAME_IDENTITY.ARENA_NAME;
  @type("number") maxPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS;
}

/**
 * Phase 0 structural room placeholder to verify Colyseus 0.16 server wiring.
 * Authoritative combat rooms (FFA / TDM) will be implemented in Phase 4 & 5.
 */
export class FoundationRoom extends Room<FoundationRoomState> {
  override maxClients = MATCH_CONSTANTS.MAX_PLAYERS;

  override onCreate(): void {
    this.setState(new FoundationRoomState());
  }

  override onJoin(_client: Client): void {
    // Phase 0: connection smoke test only.
  }

  override onLeave(_client: Client): void {
    // Phase 0: cleanup handled by Colyseus.
  }
}
