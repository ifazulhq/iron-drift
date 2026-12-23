import type { ControlSettings, GraphicsPreset, TouchControlsMode } from "@iron-drift/ui";
import type { SettingsService } from "../services/SettingsService";

/**
 * Responsive Settings & Pause modal overlay with live slider/toggle bindings.
 */
export class SettingsModal {
  private readonly root: HTMLDivElement;
  private readonly sensVal: HTMLSpanElement;
  private readonly scaleVal: HTMLSpanElement;
  private readonly opacityVal: HTMLSpanElement;
  private readonly volVal: HTMLSpanElement;

  private readonly sensInput: HTMLInputElement;
  private readonly scaleInput: HTMLInputElement;
  private readonly opacityInput: HTMLInputElement;
  private readonly volInput: HTMLInputElement;
  private readonly leftHandedInput: HTMLInputElement;
  private readonly autoAccelInput: HTMLInputElement;
  private readonly muteInput: HTMLInputElement;
  private readonly touchSelect: HTMLSelectElement;
  private readonly graphicsSelect: HTMLSelectElement;

  private readonly unsubscribe: () => void;

  constructor(
    container: HTMLElement,
    private readonly service: SettingsService,
    private readonly onClose: () => void
  ) {
    this.root = document.createElement("div");
    this.root.className = "phase-overlay hidden";
    this.root.id = "settings-modal";

    this.root.innerHTML = `
      <div class="phase-card settings-card" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="phase-title">SETTINGS</div>
        <div class="phase-subtitle">CONTROLS · DISPLAY · AUDIO</div>
        <div class="settings-grid">
          <label class="setting-row">
            <span>STEERING SENSITIVITY</span>
            <input type="range" id="set-sens" min="0.5" max="1.8" step="0.05" />
            <span class="setting-val" id="val-sens">1.00</span>
          </label>
          <label class="setting-row">
            <span>TOUCH BUTTON SIZE</span>
            <input type="range" id="set-scale" min="0.75" max="1.35" step="0.05" />
            <span class="setting-val" id="val-scale">100%</span>
          </label>
          <label class="setting-row">
            <span>TOUCH OPACITY</span>
            <input type="range" id="set-opacity" min="0.35" max="1.0" step="0.05" />
            <span class="setting-val" id="val-opacity">78%</span>
          </label>
          <label class="setting-row">
            <span>MASTER VOLUME</span>
            <input type="range" id="set-vol" min="0" max="1" step="0.05" />
            <span class="setting-val" id="val-vol">70%</span>
          </label>
          <label class="setting-row toggle">
            <span>LEFT-HANDED LAYOUT</span>
            <input type="checkbox" id="set-left" />
          </label>
          <label class="setting-row toggle">
            <span>AUTO-ACCELERATE (MOBILE)</span>
            <input type="checkbox" id="set-auto" />
          </label>
          <label class="setting-row toggle">
            <span>MUTE AUDIO</span>
            <input type="checkbox" id="set-mute" />
          </label>
          <label class="setting-row select">
            <span>TOUCH CONTROLS</span>
            <select id="set-touch">
              <option value="auto">AUTO</option>
              <option value="on">ALWAYS ON</option>
              <option value="off">OFF</option>
            </select>
          </label>
          <label class="setting-row select">
            <span>GRAPHICS PRESET</span>
            <select id="set-gfx">
              <option value="low">LOW (FAST)</option>
              <option value="medium">MEDIUM</option>
              <option value="high">HIGH</option>
              <option value="ultra">ULTRA (DESKTOP)</option>
            </select>
          </label>
        </div>
        <div class="lobby-actions">
          <button type="button" id="btn-settings-reset">DEFAULTS</button>
          <button type="button" id="btn-settings-close" class="primary-btn">DONE</button>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.sensInput = this.root.querySelector("#set-sens") as HTMLInputElement;
    this.scaleInput = this.root.querySelector("#set-scale") as HTMLInputElement;
    this.opacityInput = this.root.querySelector("#set-opacity") as HTMLInputElement;
    this.volInput = this.root.querySelector("#set-vol") as HTMLInputElement;
    this.leftHandedInput = this.root.querySelector("#set-left") as HTMLInputElement;
    this.autoAccelInput = this.root.querySelector("#set-auto") as HTMLInputElement;
    this.muteInput = this.root.querySelector("#set-mute") as HTMLInputElement;
    this.touchSelect = this.root.querySelector("#set-touch") as HTMLSelectElement;
    this.graphicsSelect = this.root.querySelector("#set-gfx") as HTMLSelectElement;

    this.sensVal = this.root.querySelector("#val-sens") as HTMLSpanElement;
    this.scaleVal = this.root.querySelector("#val-scale") as HTMLSpanElement;
    this.opacityVal = this.root.querySelector("#val-opacity") as HTMLSpanElement;
    this.volVal = this.root.querySelector("#val-vol") as HTMLSpanElement;

    this.sensInput.addEventListener("input", () => {
      this.service.update({ controlSensitivity: Number.parseFloat(this.sensInput.value) });
    });
    this.scaleInput.addEventListener("input", () => {
      this.service.update({ buttonScale: Number.parseFloat(this.scaleInput.value) });
    });
    this.opacityInput.addEventListener("input", () => {
      this.service.update({ buttonOpacity: Number.parseFloat(this.opacityInput.value) });
    });
    this.volInput.addEventListener("input", () => {
      this.service.update({ masterVolume: Number.parseFloat(this.volInput.value) });
    });
    this.leftHandedInput.addEventListener("change", () => {
      this.service.update({ leftHanded: this.leftHandedInput.checked });
    });
    this.autoAccelInput.addEventListener("change", () => {
      this.service.update({ autoAccelerate: this.autoAccelInput.checked });
    });
    this.muteInput.addEventListener("change", () => {
      this.service.update({ muted: this.muteInput.checked });
    });
    this.touchSelect.addEventListener("change", () => {
      this.service.update({ touchControlsMode: this.touchSelect.value as TouchControlsMode });
    });
    this.graphicsSelect.addEventListener("change", () => {
      this.service.update({ graphicsPreset: this.graphicsSelect.value as GraphicsPreset });
    });

    this.root.querySelector("#btn-settings-reset")?.addEventListener("click", () => {
      this.service.reset();
    });
    this.root.querySelector("#btn-settings-close")?.addEventListener("click", () => {
      this.hide();
      this.onClose();
    });

    this.unsubscribe = this.service.subscribe((s) => this.sync(s));
  }

  private sync(s: ControlSettings): void {
    this.sensInput.value = String(s.controlSensitivity);
    this.scaleInput.value = String(s.buttonScale);
    this.opacityInput.value = String(s.buttonOpacity);
    this.volInput.value = String(s.masterVolume);
    this.leftHandedInput.checked = s.leftHanded;
    this.autoAccelInput.checked = s.autoAccelerate;
    this.muteInput.checked = s.muted;
    this.touchSelect.value = s.touchControlsMode;
    this.graphicsSelect.value = s.graphicsPreset;

    this.sensVal.textContent = s.controlSensitivity.toFixed(2);
    this.scaleVal.textContent = `${Math.round(s.buttonScale * 100)}%`;
    this.opacityVal.textContent = `${Math.round(s.buttonOpacity * 100)}%`;
    this.volVal.textContent = `${Math.round(s.masterVolume * 100)}%`;
  }

  show(): void {
    this.root.classList.remove("hidden");
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  destroy(): void {
    this.unsubscribe();
    this.root.remove();
  }
}
