import "./styles.css";
import type { VehicleId } from "@iron-drift/shared";
import { FoundryArenaScene, type ArenaTelemetry } from "./scenes/FoundryArenaScene";

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element in index.html");
  }

  const speedEl = document.getElementById("hud-speed");
  const speedMsEl = document.getElementById("hud-speed-ms");
  const boostBarEl = document.getElementById("hud-boost-bar");
  const boostValEl = document.getElementById("hud-boost-val");
  const hpBarEl = document.getElementById("hud-hp-bar");
  const hpValEl = document.getElementById("hud-hp-val");
  const vehicleMetaEl = document.getElementById("hud-vehicle-meta");
  const elevEl = document.getElementById("badge-elev");
  const badgeDriftEl = document.getElementById("badge-drift");
  const badgeBoostEl = document.getElementById("badge-boost");
  const impactEl = document.getElementById("hud-impact");
  const boostPadEl = document.getElementById("hud-boost-pad");
  const hazardEl = document.getElementById("hud-hazard");
  const furnaceEl = document.getElementById("hud-furnace");
  const arenaMetaEl = document.getElementById("hud-arena-meta");
  const fpsEl = document.getElementById("hud-fps");
  const muteBtn = document.getElementById("btn-mute");
  const resetBtn = document.getElementById("btn-reset");
  const furnaceBtn = document.getElementById("btn-furnace");
  const classButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-vehicle]"));

  const updateHud = (t: ArenaTelemetry): void => {
    if (speedEl) speedEl.textContent = String(t.speedKmh);
    if (speedMsEl) speedMsEl.textContent = `${t.speedMs.toFixed(1)} m/s`;
    if (elevEl) elevEl.textContent = `Y ${t.elevationM.toFixed(1)}m`;
    if (boostBarEl) boostBarEl.style.width = `${Math.max(0, Math.min(100, t.boost))}%`;
    if (boostValEl) boostValEl.textContent = String(Math.round(t.boost));

    const hpPct = t.maxHp > 0 ? (t.hp / t.maxHp) * 100 : 0;
    if (hpBarEl) hpBarEl.style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
    if (hpValEl) hpValEl.textContent = String(Math.round(t.hp));

    if (vehicleMetaEl) vehicleMetaEl.textContent = `${t.displayName} · ${t.role}`;
    if (badgeDriftEl) badgeDriftEl.classList.toggle("active", t.isDrifting);
    if (badgeBoostEl) badgeBoostEl.classList.toggle("active", t.isBoosting);
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteBtn) muteBtn.textContent = t.muted ? "SFX OFF" : "SFX ON";

    if (furnaceEl) {
      furnaceEl.classList.toggle("warning", t.furnacePhase === "WARNING");
      furnaceEl.classList.toggle("active", t.furnacePhase === "ACTIVE");
      const sec = Math.ceil(t.furnaceCountdown);
      furnaceEl.textContent =
        t.furnacePhase === "ACTIVE"
          ? `FURNACE ACTIVE · ${sec}s`
          : t.furnacePhase === "WARNING"
            ? `FURNACE WARNING · ${sec}s`
            : `FURNACE IDLE · ${sec}s`;
    }

    if (arenaMetaEl) {
      const s = t.arenaStats;
      arenaMetaEl.textContent = `Entities: ${s.entityCount} · Materials: ${s.materialCount} · Obstacles: ${s.staticObstacles} · Spawns: ${s.spawnPoints} · Pickups: ${s.pickupLocations}`;
    }

    if (impactEl) {
      if (t.impactFlash) {
        impactEl.textContent = `IMPACT ${t.lastImpactSpeed.toFixed(1)} m/s`;
        impactEl.classList.add("visible");
      } else {
        impactEl.classList.remove("visible");
      }
    }

    if (boostPadEl) boostPadEl.classList.toggle("visible", t.boostPadFlash);
    if (hazardEl) hazardEl.classList.toggle("visible", t.inFurnaceHazard);

    for (const btn of classButtons) {
      btn.classList.toggle("active", btn.dataset.vehicle === t.vehicleId);
    }
  };

  const scene = new FoundryArenaScene(canvas, updateHud);

  for (const btn of classButtons) {
    btn.addEventListener("click", () => {
      const id = btn.dataset.vehicle as VehicleId | undefined;
      if (id) scene.selectVehicle(id);
    });
  }

  furnaceBtn?.addEventListener("click", () => {
    scene.triggerFurnaceWarning();
  });

  muteBtn?.addEventListener("click", () => {
    const muted = scene.toggleMute();
    if (muteBtn) muteBtn.textContent = muted ? "SFX OFF" : "SFX ON";
  });

  resetBtn?.addEventListener("click", () => {
    scene.resetScene();
  });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      scene.destroy();
    });
  }
}

bootstrap();
