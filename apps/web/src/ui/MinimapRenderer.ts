import { FOUNDRY_PIT_LAYOUT, getArenaConfig, type ArenaId, type FurnacePhase } from "@iron-drift/shared";

export interface MinimapVehicleDot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly team: string;
  readonly isLocal: boolean;
  readonly alive: boolean;
  readonly hidden?: boolean;
}

export interface MinimapPickupDot {
  readonly x: number;
  readonly z: number;
  readonly available: boolean;
}

export interface MinimapSnapshot {
  readonly arenaId: ArenaId;
  readonly furnacePhase: FurnacePhase;
  readonly vehicles: readonly MinimapVehicleDot[];
  readonly pickups: readonly MinimapPickupDot[];
}

const APOTHEM = FOUNDRY_PIT_LAYOUT.apothem;
const VERTEX_R = FOUNDRY_PIT_LAYOUT.vertexRadius;
const OCT_SIDES = 8;

/**
 * Pure Canvas 2D octagonal radar renderer displaying:
 *  - Octagonal perimeter wall & central elevated platform
 *  - 4 L-shaped bunker pillars
 *  - Central hazard ring (IDLE/WARNING/ACTIVE themed to active biome)
 *  - Available supply pickups
 *  - Allies (cyan), enemies (crimson), and directional local vehicle arrow
 */
export class MinimapRenderer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly size: number;
  private readonly half: number;
  private readonly scale: number;
  private pulsePhase = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
    this.size = Math.min(canvas.width, canvas.height) || 136;
    this.half = this.size * 0.5;
    // Leave small border margin outside apothem
    this.scale = (this.half - 10) / (APOTHEM + 2);
  }

  private toX(worldX: number): number {
    return this.half + worldX * this.scale;
  }

  private toY(worldZ: number): number {
    return this.half + worldZ * this.scale;
  }

  render(snap: MinimapSnapshot): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.pulsePhase += 0.14;
    const palette = getArenaConfig(snap.arenaId).palette;

    ctx.clearRect(0, 0, this.size, this.size);

    // Subtle dark backing octagon
    ctx.beginPath();
    for (let i = 0; i < OCT_SIDES; i++) {
      const ang = (Math.PI / 8) + (i * Math.PI) / 4;
      const px = this.toX(Math.cos(ang) * VERTEX_R);
      const py = this.toY(Math.sin(ang) * VERTEX_R);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(6, 9, 14, 0.84)";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.stroke();

    // Central raised deck square
    const ph = FOUNDRY_PIT_LAYOUT.platformHalfSize * this.scale;
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fillRect(this.half - ph, this.half - ph, ph * 2, ph * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(this.half - ph, this.half - ph, ph * 2, ph * 2);

    // Central hazard ring
    const hr = FOUNDRY_PIT_LAYOUT.furnaceRadius * this.scale;
    const pulse = 0.55 + 0.45 * Math.sin(this.pulsePhase * (snap.furnacePhase === "WARNING" ? 2.4 : 1.2));
    ctx.beginPath();
    ctx.arc(this.half, this.half, hr, 0, Math.PI * 2);
    if (snap.furnacePhase === "ACTIVE") {
      ctx.fillStyle = `${palette.hazardHex}88`;
      ctx.strokeStyle = palette.hazardHex;
      ctx.lineWidth = 1.8;
      ctx.fill();
      ctx.stroke();
    } else if (snap.furnacePhase === "WARNING") {
      ctx.fillStyle = `rgba(255, 165, 32, ${(0.22 + 0.25 * pulse).toFixed(2)})`;
      ctx.strokeStyle = "#ffaa1d";
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(255, 120, 48, 0.38)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4 L-shaped bunkers
    ctx.fillStyle = "rgba(180, 192, 210, 0.34)";
    for (let i = 0; i < FOUNDRY_PIT_LAYOUT.bunkerObstacles.length; i++) {
      const b = FOUNDRY_PIT_LAYOUT.bunkerObstacles[i];
      if (!b) continue;
      const bw = (b.maxX - b.minX) * this.scale;
      const bd = (b.maxZ - b.minZ) * this.scale;
      ctx.fillRect(this.toX(b.minX), this.toY(b.minZ), bw, bd);
    }

    // Available supply pickups (small amber/cyan diamonds)
    for (let i = 0; i < snap.pickups.length; i++) {
      const p = snap.pickups[i];
      if (!p || !p.available) continue;
      const px = this.toX(p.x);
      const py = this.toY(p.z);
      ctx.fillStyle = "#ffcf54";
      ctx.beginPath();
      ctx.moveTo(px, py - 2.6);
      ctx.lineTo(px + 2.6, py);
      ctx.lineTo(px, py + 2.6);
      ctx.lineTo(px - 2.6, py);
      ctx.closePath();
      ctx.fill();
    }

    // Remote vehicles
    let localDot: MinimapVehicleDot | null = null;
    for (let i = 0; i < snap.vehicles.length; i++) {
      const v = snap.vehicles[i];
      if (!v || !v.alive || v.hidden) continue;
      if (v.isLocal) {
        localDot = v;
        continue;
      }
      const vx = this.toX(v.x);
      const vy = this.toY(v.z);
      ctx.fillStyle =
        v.team === "alpha"
          ? "#38d9f5"
          : v.team === "bravo"
            ? "#ff5268"
            : "#ff334b";
      ctx.beginPath();
      ctx.arc(vx, vy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Local directional arrow drawn last on top
    if (localDot) {
      const lx = this.toX(localDot.x);
      const ly = this.toY(localDot.z);
      const fwdX = -Math.sin(localDot.yaw);
      const fwdY = -Math.cos(localDot.yaw);
      const rightX = -fwdY;
      const rightY = fwdX;

      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#e6192e";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lx + fwdX * 6.5, ly + fwdY * 6.5);
      ctx.lineTo(lx - fwdX * 4 + rightX * 4.2, ly - fwdY * 4 + rightY * 4.2);
      ctx.lineTo(lx - fwdX * 1.6, ly - fwdY * 1.6);
      ctx.lineTo(lx - fwdX * 4 - rightX * 4.2, ly - fwdY * 4 - rightY * 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Subtle North indicator
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.font = "700 8px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", this.half, 9);
  }
}
