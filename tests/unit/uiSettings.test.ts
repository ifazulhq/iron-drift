import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONTROL_SETTINGS,
  GRAPHICS_PRESET_CONFIGS,
  GRAPHICS_PRESET_IDS,
  computeJoystickAxes,
  getGraphicsPresetConfig,
  graphicsPresetPixelRatio,
  recommendGraphicsPreset,
  sanitizeControlSettings
} from "../../packages/ui/src/index.js";

describe("Phase 6 — Desktop & Mobile UI Settings and Joystick Math", () => {
  it("sanitizes control settings safely within allowed bounds", () => {
    const clean = sanitizeControlSettings({
      controlSensitivity: 99,
      buttonScale: 0.1,
      buttonOpacity: Number.NaN,
      leftHanded: true,
      autoAccelerate: true,
      touchControlsMode: "on",
      graphicsPreset: "low",
      masterVolume: -2,
      muted: true,
      menuMusicEnabled: false
    });

    expect(clean.controlSensitivity).toBe(1.8);
    expect(clean.buttonScale).toBe(0.75);
    expect(clean.buttonOpacity).toBe(DEFAULT_CONTROL_SETTINGS.buttonOpacity);
    expect(clean.leftHanded).toBe(true);
    expect(clean.autoAccelerate).toBe(true);
    expect(clean.touchControlsMode).toBe("on");
    expect(clean.graphicsPreset).toBe("low");
    expect(clean.masterVolume).toBe(0);
    expect(clean.muted).toBe(true);
    expect(clean.menuMusicEnabled).toBe(false);
    expect(DEFAULT_CONTROL_SETTINGS.menuMusicEnabled).toBe(true);
    expect(sanitizeControlSettings({}).menuMusicEnabled).toBe(true);
  });

  it("caps pixel ratio correctly per graphics preset including ultra", () => {
    expect(graphicsPresetPixelRatio("low", 3)).toBe(1.0);
    expect(graphicsPresetPixelRatio("medium", 3)).toBe(1.5);
    expect(graphicsPresetPixelRatio("high", 3)).toBe(2.0);
    expect(graphicsPresetPixelRatio("ultra", 3)).toBe(2.0);
    expect(graphicsPresetPixelRatio("high", 1.25)).toBe(1.25);
  });

  it("defines progressive low/medium/high/ultra graphics preset configs", () => {
    expect(GRAPHICS_PRESET_IDS).toEqual(["low", "medium", "high", "ultra"]);
    expect(sanitizeControlSettings({ graphicsPreset: "ultra" }).graphicsPreset).toBe("ultra");

    const low = getGraphicsPresetConfig("low");
    const med = getGraphicsPresetConfig("medium");
    const high = getGraphicsPresetConfig("high");
    const ultra = getGraphicsPresetConfig("ultra");

    expect(low.shadowsEnabled).toBe(false);
    expect(med.shadowsEnabled).toBe(true);
    expect(high.shadowResolution).toBeGreaterThanOrEqual(med.shadowResolution);
    expect(ultra.shadowResolution).toBeGreaterThanOrEqual(high.shadowResolution);
    expect(ultra.maxSkidMarks).toBeGreaterThan(low.maxSkidMarks);
    expect(GRAPHICS_PRESET_CONFIGS.ultra.ssaoEnabled).toBe(true);
    expect(GRAPHICS_PRESET_CONFIGS.low.bloomEnabled).toBe(false);
  });

  it("recommends safe graphics presets based on device capability hints", () => {
    expect(recommendGraphicsPreset({ isTouchDevice: false, rendererString: "SwiftShader" })).toBe("low");
    expect(recommendGraphicsPreset({ isTouchDevice: true, hardwareConcurrency: 4, deviceMemoryGb: 4 })).toBe("medium");
    expect(
      recommendGraphicsPreset({
        isTouchDevice: false,
        hardwareConcurrency: 12,
        deviceMemoryGb: 16,
        rendererString: "NVIDIA GeForce RTX 4070"
      })
    ).toBe("ultra");
  });

  it("maps floating joystick vectors with deadzone, steering polarity, clamping, and auto-accel", () => {
    // Inside deadzone -> neutral
    const neutral = computeJoystickAxes(2, 2, 58, 1.0, false);
    expect(neutral.throttle).toBe(0);
    expect(neutral.brake).toBe(0);
    expect(neutral.steer).toBe(0);

    // Push straight up -> full throttle
    const up = computeJoystickAxes(0, -100, 58, 1.0, false);
    expect(up.throttle).toBeCloseTo(1, 6);
    expect(up.brake).toBe(0);
    expect(Math.hypot(up.clampedDx, up.clampedDy)).toBeCloseTo(58, 2);

    // Push left -> positive yaw steer (+1), push right -> negative yaw steer (-1)
    expect(computeJoystickAxes(-58, 0, 58, 1.0, false).steer).toBeCloseTo(1, 6);
    expect(computeJoystickAxes(58, 0, 58, 1.0, false).steer).toBeCloseTo(-1, 6);

    // Auto-accelerate active: neutral holds throttle=1; pulling down brakes and cancels throttle
    const autoIdle = computeJoystickAxes(0, 0, 58, 1.0, true);
    expect(autoIdle.throttle).toBe(1);
    const autoBrake = computeJoystickAxes(0, 58, 58, 1.0, true);
    expect(autoBrake.brake).toBeCloseTo(1, 6);
    expect(autoBrake.throttle).toBe(0);
  });
});
