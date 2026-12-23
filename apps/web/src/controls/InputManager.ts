import {
  createEmptyInput,
  sanitizeVehicleInput,
  type VehicleInput
} from "@iron-drift/shared";

export interface InputActionCallbacks {
  onSelectVehicle?: (index: number) => void;
  onReset?: () => void;
  onToggleMute?: () => void;
}

/**
 * Device-independent input abstraction combining keyboard, optional gamepad,
 * and external touch/virtual input injection (prepared for Phase 6 mobile HUD).
 */
export class InputManager {
  private readonly pressedKeys = new Set<string>();
  private readonly outputInput: VehicleInput = createEmptyInput();
  private readonly rawInput: VehicleInput = createEmptyInput();
  private readonly injectedInput: VehicleInput = createEmptyInput();
  private hasInjectedInput = false;
  private readonly callbacks: InputActionCallbacks;

  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private readonly onKeyUp: (event: KeyboardEvent) => void;
  private readonly onBlur: () => void;

  constructor(callbacks: InputActionCallbacks = {}) {
    this.callbacks = callbacks;

    this.onKeyDown = (event: KeyboardEvent) => {
      const code = event.code;
      if (
        code === "Space" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight"
      ) {
        event.preventDefault();
      }

      if (!event.repeat) {
        if (code === "Digit1") this.callbacks.onSelectVehicle?.(0);
        else if (code === "Digit2") this.callbacks.onSelectVehicle?.(1);
        else if (code === "Digit3") this.callbacks.onSelectVehicle?.(2);
        else if (code === "KeyR") this.callbacks.onReset?.();
        else if (code === "KeyM") this.callbacks.onToggleMute?.();
      }

      this.pressedKeys.add(code);
    };

    this.onKeyUp = (event: KeyboardEvent) => {
      this.pressedKeys.delete(event.code);
    };

    this.onBlur = () => {
      this.pressedKeys.clear();
      this.hasInjectedInput = false;
    };

    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  /**
   * Allows mobile touch controls or automated harnesses to feed normalized input
   * through the exact same VehicleInput contract.
   */
  setExternalInput(input: Partial<VehicleInput> | null): void {
    if (!input) {
      this.hasInjectedInput = false;
      return;
    }
    this.hasInjectedInput = true;
    sanitizeVehicleInput(input, this.injectedInput);
  }

  /**
   * Samples the current combined vehicle input into a preallocated object.
   */
  sample(): VehicleInput {
    const raw = this.rawInput;
    raw.throttle = 0;
    raw.brake = 0;
    raw.steer = 0;
    raw.drift = false;
    raw.boost = false;

    if (this.pressedKeys.has("KeyW") || this.pressedKeys.has("ArrowUp")) {
      raw.throttle = 1;
    }
    if (this.pressedKeys.has("KeyS") || this.pressedKeys.has("ArrowDown")) {
      raw.brake = 1;
    }

    const left = this.pressedKeys.has("KeyA") || this.pressedKeys.has("ArrowLeft");
    const right = this.pressedKeys.has("KeyD") || this.pressedKeys.has("ArrowRight");
    if (left && !right) raw.steer = 1;
    else if (right && !left) raw.steer = -1;

    raw.drift = this.pressedKeys.has("Space");
    raw.boost = this.pressedKeys.has("ShiftLeft") || this.pressedKeys.has("ShiftRight");

    // Optional standard gamepad polling (first connected pad)
    this.mergeGamepad(raw);

    if (this.hasInjectedInput) {
      if (this.injectedInput.throttle > raw.throttle) raw.throttle = this.injectedInput.throttle;
      if (this.injectedInput.brake > raw.brake) raw.brake = this.injectedInput.brake;
      if (Math.abs(this.injectedInput.steer) > Math.abs(raw.steer)) {
        raw.steer = this.injectedInput.steer;
      }
      raw.drift = raw.drift || this.injectedInput.drift;
      raw.boost = raw.boost || this.injectedInput.boost;
    }

    return sanitizeVehicleInput(raw, this.outputInput);
  }

  private mergeGamepad(target: VehicleInput): void {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return;
    }
    const pads = navigator.getGamepads();
    const pad = pads[0];
    if (!pad || !pad.connected) {
      return;
    }

    const rt = pad.buttons[7]?.value ?? 0;
    const lt = pad.buttons[6]?.value ?? 0;
    if (rt > target.throttle) target.throttle = rt;
    if (lt > target.brake) target.brake = lt;

    const rawAxisX = pad.axes[0] ?? 0;
    const deadzone = 0.14;
    if (Math.abs(rawAxisX) > deadzone) {
      const sign = rawAxisX > 0 ? 1 : -1;
      const normalized = (Math.abs(rawAxisX) - deadzone) / (1 - deadzone);
      // Left stick negative X is left (+1 yaw steer), positive X is right (-1)
      const steerValue = -sign * normalized;
      if (Math.abs(steerValue) > Math.abs(target.steer)) {
        target.steer = steerValue;
      }
    }

    if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed) target.drift = true;
    if (pad.buttons[1]?.pressed || pad.buttons[5]?.pressed) target.boost = true;
  }

  destroy(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.pressedKeys.clear();
  }
}
