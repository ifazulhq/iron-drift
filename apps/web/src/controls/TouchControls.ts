import { computeJoystickAxes, type ControlSettings } from "@iron-drift/ui";
import type { VehicleInput } from "@iron-drift/shared";

export interface TouchControlCallbacks {
  onDriveInput: (input: Partial<VehicleInput> | null) => void;
  onPrimaryFireChange: (firing: boolean) => void;
  onFireSpecial: () => void;
  onUseAbility: () => void;
}

const JOYSTICK_RADIUS_PX = 58;

/**
 * First-class mobile landscape touch control overlay:
 *  - Strict Touch.identifier tracking per control so steering, firing, drifting,
 *    boosting, and special weapons all work simultaneously without cancellation.
 *  - Floating joystick spawns wherever the driving thumb lands.
 *  - Supports left-handed mirroring, auto-accelerate, button scaling, and opacity.
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joyZone: HTMLDivElement;
  private readonly joyBase: HTMLDivElement;
  private readonly joyKnob: HTMLDivElement;
  private readonly buttonsWrap: HTMLDivElement;

  private readonly callbacks: TouchControlCallbacks;
  private settings: ControlSettings;

  private joystickTouchId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;

  private readonly fireTouches = new Set<number>();
  private readonly boostTouches = new Set<number>();
  private readonly driftTouches = new Set<number>();

  private currentThrottle = 0;
  private currentBrake = 0;
  private currentSteer = 0;
  private enabled = false;

  constructor(
    container: HTMLElement,
    initialSettings: ControlSettings,
    callbacks: TouchControlCallbacks
  ) {
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.root = document.createElement("div");
    this.root.className = "touch-controls";
    this.root.setAttribute("aria-label", "Mobile touch controls");

    this.joyZone = document.createElement("div");
    this.joyZone.className = "touch-joy-zone";

    this.joyBase = document.createElement("div");
    this.joyBase.className = "touch-joy-base hidden";

    this.joyKnob = document.createElement("div");
    this.joyKnob.className = "touch-joy-knob";
    this.joyBase.appendChild(this.joyKnob);
    this.joyZone.appendChild(this.joyBase);

    this.buttonsWrap = document.createElement("div");
    this.buttonsWrap.className = "touch-buttons";

    const btnFire = this.makeHoldButton(
      `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg><span>FIRE</span>`,
      "touch-btn fire",
      this.fireTouches,
      () => {
        this.callbacks.onPrimaryFireChange(this.fireTouches.size > 0);
      }
    );
    const btnSpecial = this.makeTapButton(
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 20 14 10"/><path d="m14 4 6 6-4 4-6-6z"/></svg><span>SPEC</span>`,
      "touch-btn special",
      () => {
        this.callbacks.onFireSpecial();
      }
    );
    const btnAbility = this.makeTapButton(
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>ABIL</span>`,
      "touch-btn ability",
      () => {
        this.callbacks.onUseAbility();
      }
    );
    const btnBoost = this.makeHoldButton(
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2c2 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3-1-3 0-6 1-8z"/></svg><span>BST</span>`,
      "touch-btn boost",
      this.boostTouches,
      () => {
        this.emitDriveState();
      }
    );
    const btnDrift = this.makeHoldButton(
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 17c2-6 8-6 10-12"/><path d="M11 19c2-6 6-6 8-12"/></svg><span>DRFT</span>`,
      "touch-btn drift",
      this.driftTouches,
      () => {
        this.emitDriveState();
      }
    );

    this.buttonsWrap.append(btnAbility, btnSpecial, btnDrift, btnBoost, btnFire);
    this.root.append(this.joyZone, this.buttonsWrap);
    container.appendChild(this.root);

    this.bindJoystickListeners();
    this.applySettings(initialSettings);
  }

  private makeHoldButton(
    html: string,
    className: string,
    tracker: Set<number>,
    onChange: () => void
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.innerHTML = html;

    const add = (e: TouchEvent): void => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches.item(i);
        if (t) tracker.add(t.identifier);
      }
      btn.classList.add("pressed");
      onChange();
    };
    const remove = (e: TouchEvent): void => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches.item(i);
        if (t) tracker.delete(t.identifier);
      }
      if (tracker.size === 0) btn.classList.remove("pressed");
      onChange();
    };

    btn.addEventListener("touchstart", add, { passive: false });
    btn.addEventListener("touchend", remove, { passive: false });
    btn.addEventListener("touchcancel", remove, { passive: false });
    return btn;
  }

  private makeTapButton(
    html: string,
    className: string,
    onTap: () => void
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.innerHTML = html;

    btn.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        btn.classList.add("pressed");
        onTap();
      },
      { passive: false }
    );
    const release = (e: TouchEvent): void => {
      e.preventDefault();
      btn.classList.remove("pressed");
    };
    btn.addEventListener("touchend", release, { passive: false });
    btn.addEventListener("touchcancel", release, { passive: false });
    return btn;
  }

  private bindJoystickListeners(): void {
    this.joyZone.addEventListener(
      "touchstart",
      (e) => {
        if (this.joystickTouchId !== null) return;
        const t = e.changedTouches.item(0);
        if (!t) return;
        e.preventDefault();
        this.joystickTouchId = t.identifier;
        this.joystickOriginX = t.clientX;
        this.joystickOriginY = t.clientY;

        const rect = this.joyZone.getBoundingClientRect();
        this.joyBase.style.left = `${t.clientX - rect.left}px`;
        this.joyBase.style.top = `${t.clientY - rect.top}px`;
        this.joyKnob.style.transform = "translate(-50%, -50%)";
        this.joyBase.classList.remove("hidden");
        this.emitDriveState();
      },
      { passive: false }
    );

    this.joyZone.addEventListener(
      "touchmove",
      (e) => {
        if (this.joystickTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches.item(i);
          if (!t || t.identifier !== this.joystickTouchId) continue;
          e.preventDefault();
          const dx = t.clientX - this.joystickOriginX;
          const dy = t.clientY - this.joystickOriginY;
          const axes = computeJoystickAxes(
            dx,
            dy,
            JOYSTICK_RADIUS_PX,
            this.settings.controlSensitivity,
            this.settings.autoAccelerate
          );
          this.currentThrottle = axes.throttle;
          this.currentBrake = axes.brake;
          this.currentSteer = axes.steer;
          this.joyKnob.style.transform = `translate(calc(-50% + ${axes.clampedDx}px), calc(-50% + ${axes.clampedDy}px))`;
          this.emitDriveState();
          break;
        }
      },
      { passive: false }
    );

    const endTouch = (e: TouchEvent): void => {
      if (this.joystickTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches.item(i);
        if (!t || t.identifier !== this.joystickTouchId) continue;
        e.preventDefault();
        this.joystickTouchId = null;
        this.currentThrottle = this.settings.autoAccelerate ? 1 : 0;
        this.currentBrake = 0;
        this.currentSteer = 0;
        this.joyBase.classList.add("hidden");
        this.emitDriveState();
        break;
      }
    };

    this.joyZone.addEventListener("touchend", endTouch, { passive: false });
    this.joyZone.addEventListener("touchcancel", endTouch, { passive: false });
  }

  private emitDriveState(): void {
    if (!this.enabled) {
      this.callbacks.onDriveInput(null);
      return;
    }

    const active =
      this.joystickTouchId !== null ||
      this.boostTouches.size > 0 ||
      this.driftTouches.size > 0 ||
      this.settings.autoAccelerate;

    if (!active) {
      this.callbacks.onDriveInput(null);
      return;
    }

    this.callbacks.onDriveInput({
      throttle:
        this.joystickTouchId !== null
          ? this.currentThrottle
          : this.settings.autoAccelerate
            ? 1
            : 0,
      brake: this.joystickTouchId !== null ? this.currentBrake : 0,
      steer: this.joystickTouchId !== null ? this.currentSteer : 0,
      boost: this.boostTouches.size > 0,
      drift: this.driftTouches.size > 0
    });
  }

  applySettings(settings: ControlSettings): void {
    this.settings = settings;
    const isTouchDevice =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    this.enabled =
      settings.touchControlsMode === "on" ||
      (settings.touchControlsMode === "auto" && isTouchDevice);

    this.root.classList.toggle("hidden", !this.enabled);
    this.root.classList.toggle("left-handed", settings.leftHanded);
    this.emitDriveState();
  }

  destroy(): void {
    this.callbacks.onDriveInput(null);
    this.callbacks.onPrimaryFireChange(false);
    this.root.remove();
  }
}
