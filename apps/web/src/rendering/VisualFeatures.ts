/**
 * Central visual feature-flag system for IRON DRIFT's 11-step HDR pipeline (LEVEL 0..10).
 *
 * URL switches (parsed once at load):
 *  - `?on=`        -> all upgrades OFF (LEVEL 0 baseline matching commit c4d42ce)
 *  - `?on=1,2,3`   -> enable ONLY the specified feature IDs
 *  - `?level=N`    -> enable progressive stack 1..N (0..10)
 *  - (plain URL)   -> enable all implemented features (up to `MAX_IMPLEMENTED_VISUAL_LEVEL`)
 *
 * Live keyboard switches (leaves gameplay vehicle keys 1/2/3 untouched):
 *  - `Alt+0`..`Alt+9` -> jump live to LEVEL 0..9
 *  - `Alt+Shift+0`    -> jump live to LEVEL 10
 */

export const VISUAL_FEATURE_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type VisualFeatureId = (typeof VISUAL_FEATURE_IDS)[number];

export interface VisualFeatureMeta {
  readonly id: VisualFeatureId;
  readonly key: string;
  readonly label: string;
}

export const VISUAL_FEATURE_CATALOG: readonly VisualFeatureMeta[] = [
  { id: 1, key: "instancing", label: "GPU-Instanced Architecture" },
  { id: 2, key: "worldPbr", label: "World-Space PBR & Wear" },
  { id: 3, key: "heroLighting", label: "Biome Hero Lighting & Stable CSM" },
  { id: 4, key: "ao", label: "GTAO / SSAO & Contact Shadows" },
  { id: 5, key: "planarReflections", label: "Planar Wet/Oil/Ice Reflections" },
  { id: 6, key: "emissiveBloom", label: "HDR Emissive Lights & Bloom" },
  { id: 7, key: "volumetricLight", label: "Volumetric Fog & Light Cones" },
  { id: 8, key: "specialtyShaders", label: "SSS Banners, Caustics & Fresnel Rim" },
  { id: 9, key: "weatherSpeed", label: "Biome Weather, Spray & Speed Feel" },
  { id: 10, key: "colorGrading", label: "ACES2/AgX Grading & Lens Finish" }
] as const;

/**
 * Highest visual level currently implemented and verified in the codebase.
 * Plain URLs enable `1..MAX_IMPLEMENTED_VISUAL_LEVEL` so unfinished flags
 * never alter rendering before their step ships.
 */
export const MAX_IMPLEMENTED_VISUAL_LEVEL = 10;

export interface VisualFeatureState {
  /** Progressive level label (0..10, or null when using custom `?on=1,3` mask). */
  readonly level: number | null;
  /** Exact enabled feature IDs (`1..10`). */
  readonly enabled: ReadonlySet<VisualFeatureId>;
  /** Raw query source (`"plain" | "level" | "on" | "hotkey"`). */
  readonly source: "plain" | "level" | "on" | "hotkey";
}

function clampLevel(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(10, Math.floor(raw)));
}

export function createVisualFeatureStateForLevel(
  level: number,
  source: "plain" | "level" | "hotkey" = "level"
): VisualFeatureState {
  const clamped = clampLevel(level);
  const enabled = new Set<VisualFeatureId>();
  for (const id of VISUAL_FEATURE_IDS) {
    if (id <= clamped) enabled.add(id);
  }
  return { level: clamped, enabled, source };
}

/**
 * Pure parser for `window.location.search` (safe in Node unit tests).
 */
export function parseVisualFeaturesFromSearch(
  search: string,
  maxImplementedLevel: number = MAX_IMPLEMENTED_VISUAL_LEVEL
): VisualFeatureState {
  const normalized = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);

  if (params.has("on")) {
    const raw = (params.get("on") ?? "").trim();
    if (raw === "") {
      return { level: 0, enabled: new Set<VisualFeatureId>(), source: "on" };
    }
    const enabled = new Set<VisualFeatureId>();
    for (const token of raw.split(",")) {
      const n = Number.parseInt(token.trim(), 10);
      if (n >= 1 && n <= 10) {
        enabled.add(n as VisualFeatureId);
      }
    }
    return { level: null, enabled, source: "on" };
  }

  if (params.has("level")) {
    const parsed = Number.parseInt(params.get("level") ?? "0", 10);
    return createVisualFeatureStateForLevel(parsed, "level");
  }

  return createVisualFeatureStateForLevel(maxImplementedLevel, "plain");
}

export function isVisualFeatureEnabled(
  state: VisualFeatureState,
  id: VisualFeatureId
): boolean {
  return state.enabled.has(id);
}

export function formatVisualFeatureSummary(state: VisualFeatureState): string {
  if (state.enabled.size === 0) return "LEVEL 0 · BASELINE";
  if (state.level !== null) return `LEVEL ${state.level}`;
  const list = Array.from(state.enabled).sort((a, b) => a - b);
  return `CUSTOM [${list.join(",")}]`;
}

/**
 * Deterministic `mulberry32` seeded PRNG so every procedural placement,
 * stain, spark, and weather particle produces identical frames across captures.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic 32-bit FNV-1a string hash for per-arena / per-scene seeds.
 */
export function hashVisualSeed(label: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Reads active visual feature flags from the current browser URL (falls back to
 * `LEVEL 0..MAX_IMPLEMENTED_VISUAL_LEVEL` when running outside a browser).
 */
export function getInitialVisualFeatures(): VisualFeatureState {
  if (typeof window === "undefined") {
    return createVisualFeatureStateForLevel(MAX_IMPLEMENTED_VISUAL_LEVEL, "plain");
  }
  return parseVisualFeaturesFromSearch(window.location.search);
}

/**
 * Binds `Alt+0`..`Alt+9` (and `Alt+Shift+0` for `LEVEL 10`) to switch visual levels
 * live without interfering with gameplay keys `1`/`2`/`3` vehicle selection.
 * Returns an unsubscribe cleanup callback.
 */
export function bindVisualLevelHotkeys(
  onChange: (next: VisualFeatureState) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (event: KeyboardEvent): void => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (!event.code.startsWith("Digit")) return;
    const digit = Number.parseInt(event.code.slice(5), 10);
    if (!Number.isFinite(digit) || digit < 0 || digit > 9) return;
    const targetLevel = digit === 0 && event.shiftKey ? 10 : digit;
    event.preventDefault();
    onChange(createVisualFeatureStateForLevel(targetLevel, "hotkey"));
  };

  window.addEventListener("keydown", handler);
  return () => window.removeEventListener("keydown", handler);
}
