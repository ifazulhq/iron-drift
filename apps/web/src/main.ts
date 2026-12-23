import "./styles.css";
import type { VehicleId } from "@iron-drift/shared";
import {
  MultiplayerArenaScene,
  type MultiplayerTelemetry
} from "./scenes/MultiplayerArenaScene";
import {
  FoundryCombatScene,
  type CombatTelemetry
} from "./scenes/FoundryCombatScene";

type Mode = "multiplayer" | "solo";

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element in index.html");
  }

  const speedEl = document.getElementById("hud-speed");
  const speedMsEl = document.getElementById("hud-speed-ms");
  const scoreEl = document.getElementById("hud-score");
  const netEl = document.getElementById("hud-net");
  const boostBarEl = document.getElementById("hud-boost-bar");
  const boostValEl = document.getElementById("hud-boost-val");
  const hpBarEl = document.getElementById("hud-hp-bar");
  const hpValEl = document.getElementById("hud-hp-val");
  const vehicleMetaEl = document.getElementById("hud-vehicle-meta");
  const specialEl = document.getElementById("hud-special");
  const abilityEl = document.getElementById("hud-ability");
  const statusBadgeEl = document.getElementById("badge-status");
  const elevEl = document.getElementById("badge-elev");
  const badgeDriftEl = document.getElementById("badge-drift");
  const badgeBoostEl = document.getElementById("badge-boost");
  const impactEl = document.getElementById("hud-impact");
  const boostPadEl = document.getElementById("hud-boost-pad");
  const hazardEl = document.getElementById("hud-hazard");
  const killFeedEl = document.getElementById("hud-killfeed");
  const furnaceEl = document.getElementById("hud-furnace");
  const targetsEl = document.getElementById("hud-targets");
  const arenaMetaEl = document.getElementById("hud-arena-meta");
  const vignetteEl = document.getElementById("damage-vignette");
  const hitMarkerEl = document.getElementById("hit-marker");
  const fpsEl = document.getElementById("hud-fps");
  const modeBtn = document.getElementById("btn-mode");
  const muteBtn = document.getElementById("btn-mute");
  const reconnectBtn = document.getElementById("btn-reconnect");
  const classButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-vehicle]"));

  let mode: Mode = "multiplayer";
  let mpScene: MultiplayerArenaScene | null = null;
  let soloScene: FoundryCombatScene | null = null;

  const updateFurnace = (phase: string, countdown: number): void => {
    if (!furnaceEl) return;
    furnaceEl.classList.toggle("warning", phase === "WARNING");
    furnaceEl.classList.toggle("active", phase === "ACTIVE");
    const sec = Math.ceil(Math.max(0, countdown));
    furnaceEl.textContent =
      phase === "ACTIVE"
        ? `FURNACE ACTIVE · ${sec}s`
        : phase === "WARNING"
          ? `FURNACE WARNING · ${sec}s`
          : `FURNACE IDLE · ${sec}s`;
  };

  const renderMultiplayerHud = (t: MultiplayerTelemetry): void => {
    if (scoreEl) scoreEl.textContent = `SCORE ${t.score} · K ${t.kills} / D ${t.deaths} / A ${t.assists}`;
    if (netEl) {
      netEl.classList.toggle("ok", t.connectionStatus === "CONNECTED");
      netEl.classList.toggle("err", t.connectionStatus === "ERROR" || t.connectionStatus === "DISCONNECTED");
      netEl.textContent =
        t.connectionStatus === "CONNECTED"
          ? `LIVE ${t.playerCount}/${t.maxPlayers} · ${t.pingMs}ms`
          : t.connectionStatus === "ERROR"
            ? "SERVER OFFLINE"
            : t.connectionStatus;
    }
    if (reconnectBtn) reconnectBtn.style.display = t.connectionStatus === "CONNECTED" ? "none" : "inline-block";

    if (speedEl) speedEl.textContent = String(t.speedKmh);
    if (speedMsEl) speedMsEl.textContent = `${t.speedMs.toFixed(1)} m/s`;
    if (elevEl) elevEl.textContent = `Y ${t.elevationM.toFixed(1)}m`;
    if (boostBarEl) boostBarEl.style.width = `${Math.max(0, Math.min(100, t.boost))}%`;
    if (boostValEl) boostValEl.textContent = String(Math.round(t.boost));
    const hpPct = t.maxHp > 0 ? (t.hp / t.maxHp) * 100 : 0;
    if (hpBarEl) hpBarEl.style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
    if (hpValEl) hpValEl.textContent = String(Math.round(t.hp));
    if (vehicleMetaEl) vehicleMetaEl.textContent = `${t.displayName} · ${t.vehicleId.toUpperCase()}`;
    if (badgeDriftEl) badgeDriftEl.classList.toggle("active", t.isDrifting);
    if (badgeBoostEl) badgeBoostEl.classList.toggle("active", t.isBoosting);
    if (statusBadgeEl) {
      if (!t.alive) {
        statusBadgeEl.textContent = "WRECKED";
        statusBadgeEl.className = "badge active";
      } else if (t.slowed) {
        statusBadgeEl.textContent = "EMP SLOW";
        statusBadgeEl.className = "badge active";
      } else if (t.invulnerable) {
        statusBadgeEl.textContent = "INVULN";
        statusBadgeEl.className = "badge boost active";
      } else {
        statusBadgeEl.textContent = "ONLINE";
        statusBadgeEl.className = "badge";
      }
    }
    if (specialEl) {
      specialEl.textContent = `RMB/E · ${t.specialWeaponName}`;
      specialEl.classList.toggle("empty", !t.hasSpecialWeapon);
    }
    if (abilityEl) {
      const cd = Math.ceil(t.abilityCooldown);
      abilityEl.textContent = cd > 0 ? `Q · ${t.abilityName} (${cd}s)` : `Q · ${t.abilityName}`;
      abilityEl.classList.toggle("cooldown", cd > 0);
    }
    if (targetsEl) {
      targetsEl.innerHTML = t.scoreboard
        .map(
          (p) =>
            `<div class="target-row${p.connected ? "" : " dead"}"><span>${p.isLocal ? "► " : ""}${p.displayName}</span><span>${p.score} pts (${p.kills}/${p.deaths})</span></div>`
        )
        .join("");
    }
    if (arenaMetaEl) {
      arenaMetaEl.textContent = t.roomId
        ? `Room ${t.roomId} · 30Hz sim / 20Hz sync`
        : t.statusDetail ?? "Waiting for Colyseus server (port 2567)";
    }
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteBtn) muteBtn.textContent = t.muted ? "SFX OFF" : "SFX ON";
    if (killFeedEl) {
      killFeedEl.textContent = t.killFeedText ?? "";
      killFeedEl.classList.toggle("visible", Boolean(t.killFeedText));
    }
    if (impactEl) impactEl.classList.remove("visible");
    if (boostPadEl) boostPadEl.classList.remove("visible");
    if (hazardEl) hazardEl.classList.remove("visible");
    if (vignetteEl) vignetteEl.classList.toggle("visible", t.damageFlash);
    if (hitMarkerEl) hitMarkerEl.classList.toggle("visible", t.hitMarkerFlash);
    updateFurnace(t.furnacePhase, t.furnaceCountdown);

    for (const btn of classButtons) {
      btn.classList.toggle("active", btn.dataset.vehicle === t.vehicleId);
    }
  };

  const renderSoloHud = (t: CombatTelemetry): void => {
    if (scoreEl) scoreEl.textContent = `SOLO · SCORE ${t.score} · KILLS ${t.kills}`;
    if (netEl) {
      netEl.className = "net-pill";
      netEl.textContent = "LOCAL PRACTICE";
    }
    if (reconnectBtn) reconnectBtn.style.display = "none";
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
    if (specialEl) {
      specialEl.textContent = `RMB/E · ${t.specialWeaponName}`;
      specialEl.classList.toggle("empty", !t.specialWeapon);
    }
    if (abilityEl) {
      const cd = Math.ceil(t.abilityCooldown);
      abilityEl.textContent = cd > 0 ? `Q · ${t.abilityName} (${cd}s)` : `Q · ${t.abilityName}`;
      abilityEl.classList.toggle("cooldown", cd > 0);
    }
    if (targetsEl) {
      targetsEl.innerHTML = t.targets
        .map(
          (tg) =>
            `<div class="target-row${tg.alive ? "" : " dead"}"><span>${tg.label}</span><span>${tg.alive ? `${Math.round(tg.hp)}/${tg.maxHp}` : "KO"}</span></div>`
        )
        .join("");
    }
    if (arenaMetaEl) {
      const s = t.arenaStats;
      arenaMetaEl.textContent = `Entities: ${s.entityCount} · Materials: ${s.materialCount}`;
    }
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteBtn) muteBtn.textContent = t.muted ? "SFX OFF" : "SFX ON";
    if (killFeedEl) {
      killFeedEl.textContent = t.killFeedText ?? "";
      killFeedEl.classList.toggle("visible", Boolean(t.killFeedText));
    }
    if (impactEl) {
      impactEl.textContent = `IMPACT ${t.lastImpactSpeed.toFixed(1)} m/s`;
      impactEl.classList.toggle("visible", t.impactFlash);
    }
    if (boostPadEl) boostPadEl.classList.toggle("visible", t.boostPadFlash);
    if (hazardEl) hazardEl.classList.toggle("visible", t.inFurnaceHazard);
    if (vignetteEl) vignetteEl.classList.toggle("visible", t.damageFlash);
    if (hitMarkerEl) hitMarkerEl.classList.toggle("visible", t.hitMarkerFlash);
    updateFurnace(t.furnacePhase, t.furnaceCountdown);
    for (const btn of classButtons) {
      btn.classList.toggle("active", btn.dataset.vehicle === t.vehicleId);
    }
  };

  const startMode = (nextMode: Mode): void => {
    mpScene?.destroy();
    mpScene = null;
    soloScene?.destroy();
    soloScene = null;
    mode = nextMode;

    if (mode === "multiplayer") {
      if (modeBtn) modeBtn.textContent = "SOLO PRACTICE";
      mpScene = new MultiplayerArenaScene(canvas, renderMultiplayerHud);
    } else {
      if (modeBtn) modeBtn.textContent = "JOIN LIVE ARENA";
      soloScene = new FoundryCombatScene(canvas, renderSoloHud);
    }
  };

  startMode("multiplayer");

  modeBtn?.addEventListener("click", () => {
    startMode(mode === "multiplayer" ? "solo" : "multiplayer");
  });

  reconnectBtn?.addEventListener("click", () => {
    mpScene?.reconnect();
  });

  for (const btn of classButtons) {
    btn.addEventListener("click", () => {
      const id = btn.dataset.vehicle as VehicleId | undefined;
      if (!id) return;
      if (mpScene) mpScene.selectVehicle(id);
      else if (soloScene) soloScene.selectVehicle(id);
    });
  }

  muteBtn?.addEventListener("click", () => {
    const muted = mpScene ? mpScene.toggleMute() : soloScene ? soloScene.toggleMute() : false;
    if (muteBtn) muteBtn.textContent = muted ? "SFX OFF" : "SFX ON";
  });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      mpScene?.destroy();
      soloScene?.destroy();
    });
  }
}

bootstrap();
