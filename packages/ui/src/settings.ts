export type GraphicsPreset = "low" | "medium" | "high" | "ultra";

export type ShadowFilterTier = "none" | "pcf1_16f" | "pcf3_32f" | "pcf5_32f";

export interface GraphicsPresetConfig {
  readonly id: GraphicsPreset;
  readonly label: string;
  readonly maxPixelRatio: number;
  readonly shadowsEnabled: boolean;
  readonly shadowResolution: number;
  readonly shadowDistance: number;
  readonly shadowType: ShadowFilterTier;
  readonly reflectionsEnabled: boolean;
  readonly useEnvAtlas: boolean;
  readonly useClearCoat: boolean;
  readonly bloomEnabled: boolean;
  readonly ssaoEnabled: boolean;
  readonly lodBias: number;
  readonly particleMultiplier: number;
  readonly maxSkidMarks: number;
}

export const GRAPHICS_PRESET_CONFIGS: Readonly<Record<GraphicsPreset, GraphicsPresetConfig>> = {
  low: {
    id: "low",
    label: "LOW (FAST)",
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowResolution: 512,
    shadowDistance: 0,
    shadowType: "none",
    reflectionsEnabled: false,
    useEnvAtlas: false,
    useClearCoat: false,
    bloomEnabled: false,
    ssaoEnabled: false,
    lodBias: 2.0,
    particleMultiplier: 0.4,
    maxSkidMarks: 60
  },
  medium: {
    id: "medium",
    label: "MEDIUM",
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    shadowResolution: 1024,
    shadowDistance: 40,
    shadowType: "pcf1_16f",
    reflectionsEnabled: true,
    useEnvAtlas: true,
    useClearCoat: false,
    bloomEnabled: false,
    ssaoEnabled: false,
    lodBias: 1.25,
    particleMultiplier: 0.75,
    maxSkidMarks: 120
  },
  high: {
    id: "high",
    label: "HIGH",
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowResolution: 2048,
    shadowDistance: 65,
    shadowType: "pcf3_32f",
    reflectionsEnabled: true,
    useEnvAtlas: true,
    useClearCoat: true,
    bloomEnabled: true,
    ssaoEnabled: false,
    lodBias: 1.0,
    particleMultiplier: 1.0,
    maxSkidMarks: 200
  },
  ultra: {
    id: "ultra",
    label: "ULTRA (DESKTOP)",
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowResolution: 4096,
    shadowDistance: 95,
    shadowType: "pcf5_32f",
    reflectionsEnabled: true,
    useEnvAtlas: true,
    useClearCoat: true,
    bloomEnabled: true,
    ssaoEnabled: true,
    lodBias: 0.75,
    particleMultiplier: 1.4,
    maxSkidMarks: 320
  }
} as const;

export const GRAPHICS_PRESET_IDS: readonly GraphicsPreset[] = [
  "low",
  "medium",
  "high",
  "ultra"
];

export type TouchControlsMode = "auto" | "on" | "off";

export interface ControlSettings {
  controlSensitivity: number; // 0.5 .. 1.8
  buttonScale: number; // 0.75 .. 1.35
  buttonOpacity: number; // 0.35 .. 1.0
  leftHanded: boolean;
  autoAccelerate: boolean;
  touchControlsMode: TouchControlsMode;
  graphicsPreset: GraphicsPreset;
  masterVolume: number; // 0.0 .. 1.0
  musicVolume: number; // 0.0 .. 1.0
  sfxVolume: number; // 0.0 .. 1.0
  muted: boolean;
  menuMusicEnabled: boolean;
  showPlayerNames: boolean;
  muteMatchChat: boolean;
}

export const DEFAULT_CONTROL_SETTINGS: Readonly<ControlSettings> = {
  controlSensitivity: 1.0,
  buttonScale: 1.0,
  buttonOpacity: 0.78,
  leftHanded: false,
  autoAccelerate: false,
  touchControlsMode: "auto",
  graphicsPreset: "high",
  masterVolume: 0.7,
  musicVolume: 0.7,
  sfxVolume: 0.85,
  muted: false,
  menuMusicEnabled: true,
  showPlayerNames: true,
  muteMatchChat: false
};

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function sanitizeControlSettings(raw: Partial<ControlSettings> | null | undefined): ControlSettings {
  const src = raw ?? {};
  const preset: GraphicsPreset =
    src.graphicsPreset === "low" ||
    src.graphicsPreset === "medium" ||
    src.graphicsPreset === "high" ||
    src.graphicsPreset === "ultra"
      ? src.graphicsPreset
      : DEFAULT_CONTROL_SETTINGS.graphicsPreset;

  const touchMode: TouchControlsMode =
    src.touchControlsMode === "auto" || src.touchControlsMode === "on" || src.touchControlsMode === "off"
      ? src.touchControlsMode
      : DEFAULT_CONTROL_SETTINGS.touchControlsMode;

  return {
    controlSensitivity: clampNumber(src.controlSensitivity ?? DEFAULT_CONTROL_SETTINGS.controlSensitivity, 0.5, 1.8, 1.0),
    buttonScale: clampNumber(src.buttonScale ?? DEFAULT_CONTROL_SETTINGS.buttonScale, 0.75, 1.35, 1.0),
    buttonOpacity: clampNumber(src.buttonOpacity ?? DEFAULT_CONTROL_SETTINGS.buttonOpacity, 0.35, 1.0, 0.78),
    leftHanded: Boolean(src.leftHanded),
    autoAccelerate: Boolean(src.autoAccelerate),
    touchControlsMode: touchMode,
    graphicsPreset: preset,
    masterVolume: clampNumber(src.masterVolume ?? DEFAULT_CONTROL_SETTINGS.masterVolume, 0.0, 1.0, 0.7),
    musicVolume: clampNumber(src.musicVolume ?? DEFAULT_CONTROL_SETTINGS.musicVolume, 0.0, 1.0, 0.7),
    sfxVolume: clampNumber(src.sfxVolume ?? DEFAULT_CONTROL_SETTINGS.sfxVolume, 0.0, 1.0, 0.85),
    muted: Boolean(src.muted),
    menuMusicEnabled:
      typeof src.menuMusicEnabled === "boolean"
        ? src.menuMusicEnabled
        : DEFAULT_CONTROL_SETTINGS.menuMusicEnabled,
    showPlayerNames:
      typeof src.showPlayerNames === "boolean"
        ? src.showPlayerNames
        : DEFAULT_CONTROL_SETTINGS.showPlayerNames,
    muteMatchChat: Boolean(src.muteMatchChat)
  };
}

export function getGraphicsPresetConfig(preset: GraphicsPreset): GraphicsPresetConfig {
  return GRAPHICS_PRESET_CONFIGS[preset];
}

export function graphicsPresetPixelRatio(preset: GraphicsPreset, devicePixelRatio = 1): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(GRAPHICS_PRESET_CONFIGS[preset].maxPixelRatio, dpr);
}

export interface DeviceCapabilityHints {
  readonly isTouchDevice: boolean;
  readonly hardwareConcurrency?: number;
  readonly deviceMemoryGb?: number;
  readonly rendererString?: string;
}

/**
 * Pure heuristic recommending a balanced starting quality preset for first-time visitors.
 * Users can always override this choice in Settings.
 */
export function recommendGraphicsPreset(hints: DeviceCapabilityHints): GraphicsPreset {
  const gpu = (hints.rendererString ?? "").toLowerCase();
  const isSoftwareGpu =
    gpu.includes("swiftshader") || gpu.includes("llvmpipe") || gpu.includes("software");
  if (isSoftwareGpu) return "low";

  const cores = hints.hardwareConcurrency ?? 4;
  const mem = hints.deviceMemoryGb ?? 4;

  if (hints.isTouchDevice) {
    if (cores >= 8 && mem >= 6) return "high";
    if (cores >= 4 && mem >= 3) return "medium";
    return "low";
  }

  if (cores >= 8 && mem >= 8 && (gpu.includes("rtx") || gpu.includes("radeon rx") || gpu.includes("apple m"))) {
    return "ultra";
  }
  if (cores >= 4 && mem >= 4) return "high";
  return "medium";
}
