import type { ControlSettings, GraphicsPreset, TouchControlsMode } from "@iron-drift/ui";
import type { SettingsService } from "../services/SettingsService";

/**
 * Shared settings form markup so both the in-game modal and the main-menu
 * SETTINGS tab render from a single source of truth.
 */
export function buildSettingsGridHtml(prefix: string): string {
  return `
    <div class="settings-grid">
      <label class="setting-row">
        <span>STEERING SENSITIVITY</span>
        <input type="range" id="${prefix}-sens" min="0.5" max="1.8" step="0.05" />
        <span class="setting-val" id="${prefix}-val-sens">1.00</span>
      </label>
      <label class="setting-row">
        <span>TOUCH BUTTON SIZE</span>
        <input type="range" id="${prefix}-scale" min="0.75" max="1.35" step="0.05" />
        <span class="setting-val" id="${prefix}-val-scale">100%</span>
      </label>
      <label class="setting-row">
        <span>TOUCH OPACITY</span>
        <input type="range" id="${prefix}-opacity" min="0.35" max="1.0" step="0.05" />
        <span class="setting-val" id="${prefix}-val-opacity">78%</span>
      </label>
      <label class="setting-row">
        <span>MASTER VOLUME</span>
        <input type="range" id="${prefix}-vol" min="0" max="1" step="0.05" />
        <span class="setting-val" id="${prefix}-val-vol">70%</span>
      </label>
      <label class="setting-row">
        <span>MUSIC VOLUME</span>
        <input type="range" id="${prefix}-music-vol" min="0" max="1" step="0.05" />
        <span class="setting-val" id="${prefix}-val-music-vol">70%</span>
      </label>
      <label class="setting-row">
        <span>SFX VOLUME</span>
        <input type="range" id="${prefix}-sfx-vol" min="0" max="1" step="0.05" />
        <span class="setting-val" id="${prefix}-val-sfx-vol">85%</span>
      </label>
      <label class="setting-row toggle">
        <span>LEFT-HANDED LAYOUT</span>
        <input type="checkbox" id="${prefix}-left" />
      </label>
      <label class="setting-row toggle">
        <span>AUTO-ACCELERATE (MOBILE)</span>
        <input type="checkbox" id="${prefix}-auto" />
      </label>
      <label class="setting-row toggle">
        <span>MUTE AUDIO</span>
        <input type="checkbox" id="${prefix}-mute" />
      </label>
      <label class="setting-row toggle">
        <span>MENU ROCK MUSIC</span>
        <input type="checkbox" id="${prefix}-music" />
      </label>
      <label class="setting-row toggle">
        <span>SHOW PLAYER NAMES</span>
        <input type="checkbox" id="${prefix}-names" />
      </label>
      <label class="setting-row toggle">
        <span>MUTE MATCH CHAT</span>
        <input type="checkbox" id="${prefix}-mutechat" />
      </label>
      <label class="setting-row select">
        <span>TOUCH CONTROLS</span>
        <select id="${prefix}-touch">
          <option value="auto">AUTO</option>
          <option value="on">ALWAYS ON</option>
          <option value="off">OFF</option>
        </select>
      </label>
      <label class="setting-row select">
        <span>GRAPHICS PRESET</span>
        <select id="${prefix}-gfx">
          <option value="low">LOW (FAST)</option>
          <option value="medium">MEDIUM</option>
          <option value="high">HIGH</option>
          <option value="ultra">ULTRA (DESKTOP)</option>
        </select>
      </label>
    </div>
  `;
}

/**
 * Bind a rendered settings grid to SettingsService and return an unsubscribe callback.
 */
export function bindSettingsGrid(
  root: HTMLElement,
  service: SettingsService,
  prefix: string
): () => void {
  const sensInput = root.querySelector(`#${prefix}-sens`) as HTMLInputElement;
  const scaleInput = root.querySelector(`#${prefix}-scale`) as HTMLInputElement;
  const opacityInput = root.querySelector(`#${prefix}-opacity`) as HTMLInputElement;
  const volInput = root.querySelector(`#${prefix}-vol`) as HTMLInputElement;
  const musicVolInput = root.querySelector(`#${prefix}-music-vol`) as HTMLInputElement;
  const sfxVolInput = root.querySelector(`#${prefix}-sfx-vol`) as HTMLInputElement;
  const leftHandedInput = root.querySelector(`#${prefix}-left`) as HTMLInputElement;
  const autoAccelInput = root.querySelector(`#${prefix}-auto`) as HTMLInputElement;
  const muteInput = root.querySelector(`#${prefix}-mute`) as HTMLInputElement;
  const musicInput = root.querySelector(`#${prefix}-music`) as HTMLInputElement;
  const namesInput = root.querySelector(`#${prefix}-names`) as HTMLInputElement;
  const muteChatInput = root.querySelector(`#${prefix}-mutechat`) as HTMLInputElement;
  const touchSelect = root.querySelector(`#${prefix}-touch`) as HTMLSelectElement;
  const graphicsSelect = root.querySelector(`#${prefix}-gfx`) as HTMLSelectElement;

  const sensVal = root.querySelector(`#${prefix}-val-sens`) as HTMLSpanElement;
  const scaleVal = root.querySelector(`#${prefix}-val-scale`) as HTMLSpanElement;
  const opacityVal = root.querySelector(`#${prefix}-val-opacity`) as HTMLSpanElement;
  const volVal = root.querySelector(`#${prefix}-val-vol`) as HTMLSpanElement;
  const musicVolVal = root.querySelector(`#${prefix}-val-music-vol`) as HTMLSpanElement;
  const sfxVolVal = root.querySelector(`#${prefix}-val-sfx-vol`) as HTMLSpanElement;

  sensInput.addEventListener("input", () => {
    service.update({ controlSensitivity: Number.parseFloat(sensInput.value) });
  });
  scaleInput.addEventListener("input", () => {
    service.update({ buttonScale: Number.parseFloat(scaleInput.value) });
  });
  opacityInput.addEventListener("input", () => {
    service.update({ buttonOpacity: Number.parseFloat(opacityInput.value) });
  });
  volInput.addEventListener("input", () => {
    service.update({ masterVolume: Number.parseFloat(volInput.value) });
  });
  musicVolInput.addEventListener("input", () => {
    service.update({ musicVolume: Number.parseFloat(musicVolInput.value) });
  });
  sfxVolInput.addEventListener("input", () => {
    service.update({ sfxVolume: Number.parseFloat(sfxVolInput.value) });
  });
  leftHandedInput.addEventListener("change", () => {
    service.update({ leftHanded: leftHandedInput.checked });
  });
  autoAccelInput.addEventListener("change", () => {
    service.update({ autoAccelerate: autoAccelInput.checked });
  });
  muteInput.addEventListener("change", () => {
    service.update({ muted: muteInput.checked });
  });
  musicInput.addEventListener("change", () => {
    service.update({ menuMusicEnabled: musicInput.checked });
  });
  namesInput.addEventListener("change", () => {
    service.update({ showPlayerNames: namesInput.checked });
  });
  muteChatInput.addEventListener("change", () => {
    service.update({ muteMatchChat: muteChatInput.checked });
  });
  touchSelect.addEventListener("change", () => {
    service.update({ touchControlsMode: touchSelect.value as TouchControlsMode });
  });
  graphicsSelect.addEventListener("change", () => {
    service.update({ graphicsPreset: graphicsSelect.value as GraphicsPreset });
  });

  const sync = (s: ControlSettings): void => {
    sensInput.value = String(s.controlSensitivity);
    scaleInput.value = String(s.buttonScale);
    opacityInput.value = String(s.buttonOpacity);
    volInput.value = String(s.masterVolume);
    musicVolInput.value = String(s.musicVolume);
    sfxVolInput.value = String(s.sfxVolume);
    leftHandedInput.checked = s.leftHanded;
    autoAccelInput.checked = s.autoAccelerate;
    muteInput.checked = s.muted;
    musicInput.checked = s.menuMusicEnabled;
    namesInput.checked = s.showPlayerNames;
    muteChatInput.checked = s.muteMatchChat;
    touchSelect.value = s.touchControlsMode;
    graphicsSelect.value = s.graphicsPreset;

    sensVal.textContent = s.controlSensitivity.toFixed(2);
    scaleVal.textContent = `${Math.round(s.buttonScale * 100)}%`;
    opacityVal.textContent = `${Math.round(s.buttonOpacity * 100)}%`;
    volVal.textContent = `${Math.round(s.masterVolume * 100)}%`;
    musicVolVal.textContent = `${Math.round(s.musicVolume * 100)}%`;
    sfxVolVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
  };

  return service.subscribe(sync);
}

/**
 * Responsive Settings & Pause modal overlay with live slider/toggle bindings.
 */
export class SettingsModal {
  private readonly root: HTMLDivElement;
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
        ${buildSettingsGridHtml("set")}
        <div class="lobby-actions">
          <button type="button" id="btn-settings-reset">DEFAULTS</button>
          <button type="button" id="btn-settings-close" class="primary-btn">DONE</button>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.unsubscribe = bindSettingsGrid(this.root, this.service, "set");

    this.root.querySelector("#btn-settings-reset")?.addEventListener("click", () => {
      this.service.reset();
    });
    this.root.querySelector("#btn-settings-close")?.addEventListener("click", () => {
      this.hide();
      this.onClose();
    });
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
