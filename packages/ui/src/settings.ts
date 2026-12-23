export type GraphicsPreset = "low" | "medium" | "high";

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
  muted: boolean;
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
  muted: false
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
    src.graphicsPreset === "low" || src.graphicsPreset === "medium" || src.graphicsPreset === "high"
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
    muted: Boolean(src.muted)
  };
}

export function graphicsPresetPixelRatio(preset: GraphicsPreset, devicePixelRatio = 1): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (preset === "low") return Math.min(1.0, dpr);
  if (preset === "medium") return Math.min(1.5, dpr);
  return Math.min(2.0, dpr);
}
