import {
  DEFAULT_LOADOUT,
  sanitizeLoadout,
  type VehicleLoadout
} from "@iron-drift/shared";

const STORAGE_KEY = "iron_drift_loadout_v1";

/**
 * Persists selected launch vehicle and purely visual cosmetic customizations.
 * Vehicle selection & cosmetics persist locally across reloads.
 */
export class LoadoutService {
  private current: VehicleLoadout;
  private readonly listeners = new Set<(loadout: VehicleLoadout) => void>();

  constructor() {
    this.current = this.load();
  }

  get loadout(): VehicleLoadout {
    return this.current;
  }

  subscribe(listener: (loadout: VehicleLoadout) => void): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => {
      this.listeners.delete(listener);
    };
  }

  update(patch: Partial<VehicleLoadout>): VehicleLoadout {
    this.current = sanitizeLoadout({ ...this.current, ...patch });
    this.save(this.current);
    for (const fn of this.listeners) fn(this.current);
    return this.current;
  }

  reset(): VehicleLoadout {
    this.current = { ...DEFAULT_LOADOUT };
    this.save(this.current);
    for (const fn of this.listeners) fn(this.current);
    return this.current;
  }

  private load(): VehicleLoadout {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_LOADOUT };
      return sanitizeLoadout(JSON.parse(raw) as Partial<VehicleLoadout>);
    } catch {
      return { ...DEFAULT_LOADOUT };
    }
  }

  private save(loadout: VehicleLoadout): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loadout));
    } catch {
      // ignore restricted storage
    }
  }
}
