import * as pc from "playcanvas";

export interface DynamicLightRequest {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly intensity: number;
  readonly range: number;
  /** Optional priority bias (e.g. explosions > rockets > supply drops). */
  readonly priority?: number;
}

/**
 * Pure selection + distance-fade helper (safe to unit-test in Node without WebGL).
 * Picks at most `maxLights` nearest/highest-priority emitters and smoothly fades
 * outer emitters to zero so nothing ever pops as the camera drives around.
 */
export function selectNearestLights(
  requests: readonly DynamicLightRequest[],
  camX: number,
  camY: number,
  camZ: number,
  maxLights: number,
  fadeStartDist = 48,
  fadeEndDist = 86
): Array<DynamicLightRequest & { fadedIntensity: number }> {
  if (maxLights <= 0 || requests.length === 0) return [];
  const scored: Array<{ req: DynamicLightRequest; dist: number; score: number }> = [];

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    if (!req || req.intensity <= 0.01) continue;
    const dist = Math.hypot(req.x - camX, req.y - camY, req.z - camZ);
    if (dist >= fadeEndDist) continue;
    const score = (req.priority ?? 0) * 18 - dist;
    scored.push({ req, dist, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const out: Array<DynamicLightRequest & { fadedIntensity: number }> = [];
  const limit = Math.min(maxLights, scored.length);
  const fadeSpan = Math.max(1, fadeEndDist - fadeStartDist);

  for (let i = 0; i < limit; i++) {
    const item = scored[i]!;
    const fade =
      item.dist <= fadeStartDist
        ? 1.0
        : Math.max(0, 1 - (item.dist - fadeStartDist) / fadeSpan);
    out.push({
      ...item.req,
      fadedIntensity: item.req.intensity * fade * fade
    });
  }
  return out;
}

/**
 * LEVEL 6 — Zero-allocation pool of nearest real-time omni point lights.
 * Dynamically assigns up to `maxLights` (default 12) smooth distance-faded
 * lights to nearby explosions, rocket plumes, glowing drops, and beacons so
 * HDR emitters genuinely paint surrounding walls, bunkers, and wet asphalt.
 */
export class ProximityLightPool {
  private readonly entities: pc.Entity[] = [];
  private readonly lights: pc.LightComponent[] = [];
  private readonly maxLights: number;
  private enabled = true;

  constructor(_app: pc.Application, parent: pc.Entity, maxLights = 12) {
    this.maxLights = maxLights;
    for (let i = 0; i < maxLights; i++) {
      const e = new pc.Entity(`prox-light-${i}`);
      e.addComponent("light", {
        type: "point",
        color: new pc.Color(1, 1, 1),
        intensity: 0,
        range: 12,
        castShadows: false
      });
      e.enabled = false;
      parent.addChild(e);
      this.entities.push(e);
      this.lights.push(e.light!);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (let i = 0; i < this.entities.length; i++) {
        this.entities[i]!.enabled = false;
      }
    }
  }

  sync(requests: readonly DynamicLightRequest[], cameraPos: pc.Vec3): void {
    if (!this.enabled) return;
    const chosen = selectNearestLights(
      requests,
      cameraPos.x,
      cameraPos.y,
      cameraPos.z,
      this.maxLights
    );

    for (let i = 0; i < this.entities.length; i++) {
      const ent = this.entities[i]!;
      const light = this.lights[i]!;
      const item = chosen[i];
      if (!item || item.fadedIntensity <= 0.02) {
        ent.enabled = false;
        continue;
      }
      ent.enabled = true;
      ent.setPosition(item.x, item.y, item.z);
      light.color.set(item.r, item.g, item.b);
      light.intensity = item.fadedIntensity;
      light.range = item.range;
    }
  }

  destroy(): void {
    for (const e of this.entities) e.destroy();
    this.entities.length = 0;
    this.lights.length = 0;
  }
}
