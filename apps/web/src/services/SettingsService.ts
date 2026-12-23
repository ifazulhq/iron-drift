import {
  DEFAULT_CONTROL_SETTINGS,
  sanitizeControlSettings,
  type ControlSettings
} from "@iron-drift/ui";

const STORAGE_KEY = "iron_drift_settings_v1";

/**
 * Persists user control, HUD, graphics, and audio preferences in localStorage
 * and applies responsive CSS custom properties for touch overlays.
 */
export class SettingsService {
  private current: ControlSettings;
  private readonly listeners = new Set<(settings: ControlSettings) => void>();

  constructor() {
    this.current = this.load();
    this.applyCssVars(this.current);
  }

  get settings(): ControlSettings {
    return this.current;
  }

  subscribe(listener: (settings: ControlSettings) => void): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => {
      this.listeners.delete(listener);
    };
  }

  update(patch: Partial<ControlSettings>): ControlSettings {
    this.current = sanitizeControlSettings({ ...this.current, ...patch });
    this.save(this.current);
    this.applyCssVars(this.current);
    for (const listener of this.listeners) {
      listener(this.current);
    }
    return this.current;
  }

  reset(): ControlSettings {
    this.current = { ...DEFAULT_CONTROL_SETTINGS };
    this.save(this.current);
    this.applyCssVars(this.current);
    for (const listener of this.listeners) {
      listener(this.current);
    }
    return this.current;
  }

  private load(): ControlSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONTROL_SETTINGS };
      return sanitizeControlSettings(JSON.parse(raw) as Partial<ControlSettings>);
    } catch {
      return { ...DEFAULT_CONTROL_SETTINGS };
    }
  }

  private save(settings: ControlSettings): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota or privacy restrictions
    }
  }

  private applyCssVars(settings: ControlSettings): void {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty("--touch-scale", String(settings.buttonScale));
    root.style.setProperty("--touch-opacity", String(settings.buttonOpacity));
  }
}
