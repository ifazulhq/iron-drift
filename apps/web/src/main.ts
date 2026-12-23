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

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element in index.html");
  }

  const speedEl = document.getElementById("hud-speed");
  const speedMsEl = document.getElementById("hud-speed-ms");
  const scoreEl = document.getElementById("hud-score");
  const timerEl = document.getElementById("hud-timer");
  const teamScoreEl = document.getElementById("hud-team-score");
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

  const lobbyOverlay = document.getElementById("lobby-overlay");
  const lobbyTitle = document.getElementById("lobby-title");
  const lobbySubtitle = document.getElementById("lobby-subtitle");
  const lobbyPlayers = document.getElementById("lobby-players");
  const btnQueueFfa = document.getElementById("btn-queue-ffa");
  const btnQueueTdm = document.getElementById("btn-queue-tdm");
  const btnCreatePrivate = document.getElementById("btn-create-private");
  const inputRoomCode = document.getElementById("input-room-code") as HTMLInputElement | null;
  const btnJoinCode = document.getElementById("btn-join-code");
  const btnReady = document.getElementById("btn-ready");
  const btnHostStart = document.getElementById("btn-host-start");
  const countdownBanner = document.getElementById("countdown-banner");
  const resultsOverlay = document.getElementById("results-overlay");
  const resultsWinner = document.getElementById("results-winner");
  const resultsTable = document.getElementById("results-table");
  const btnRematch = document.getElementById("btn-rematch");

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
    if (timerEl) {
      timerEl.classList.toggle("overtime", t.phase === "OVERTIME");
      timerEl.textContent =
        t.phase === "ACTIVE"
          ? formatClock(t.matchTimeRemaining)
          : t.phase === "OVERTIME"
            ? `OT ${formatClock(t.matchTimeRemaining)} · NO RESPAWN`
            : t.phase === "COUNTDOWN"
              ? `START ${Math.ceil(t.matchTimeRemaining)}`
              : t.phase;
    }

    if (teamScoreEl) {
      teamScoreEl.classList.toggle("hidden", t.mode !== "tdm");
      teamScoreEl.textContent = `ALPHA ${t.teamAlphaScore} : ${t.teamBravoScore} BRAVO`;
    }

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

    // Lobby overlay shown only during WAITING when connected (or showing server offline state)
    const showLobby = t.phase === "WAITING" && t.connectionStatus === "CONNECTED";
    if (lobbyOverlay) lobbyOverlay.classList.toggle("hidden", !showLobby);
    if (showLobby) {
      if (lobbyTitle) {
        lobbyTitle.textContent = t.isPrivate
          ? `PRIVATE ROOM · ${t.roomCode}`
          : "MATCHMAKING LOBBY";
      }
      if (lobbySubtitle) {
        lobbySubtitle.textContent = `${t.mode === "tdm" ? "3V3 TEAM DEATHMATCH" : "FREE FOR ALL"} · ${t.playerCount}/${t.maxPlayers} PLAYERS`;
      }
      if (btnQueueFfa) btnQueueFfa.classList.toggle("active", t.mode === "ffa" && !t.isPrivate);
      if (btnQueueTdm) btnQueueTdm.classList.toggle("active", t.mode === "tdm" && !t.isPrivate);
      if (btnReady) btnReady.textContent = t.isReady ? "UNREADY" : "READY";
      if (btnHostStart) btnHostStart.classList.toggle("hidden", !t.isHost);
      if (lobbyPlayers) {
        lobbyPlayers.innerHTML = t.scoreboard
          .map((p) => {
            const teamBadge =
              p.team === "alpha" || p.team === "bravo"
                ? `<span class="team-tag ${p.team}">${p.team.toUpperCase()}</span>`
                : "";
            return `<div class="lobby-row${p.ready ? " ready" : ""}"><span>${teamBadge}${p.displayName}${p.isLocal ? " (YOU)" : ""}</span><span>${p.ready ? "READY" : "WAITING"}</span></div>`;
          })
          .join("");
      }
    }

    // Countdown banner
    if (countdownBanner) {
      const showCd = t.phase === "COUNTDOWN";
      countdownBanner.classList.toggle("hidden", !showCd);
      if (showCd) countdownBanner.textContent = String(Math.max(1, Math.ceil(t.matchTimeRemaining)));
    }

    // Results overlay
    const showResults = t.phase === "RESULTS";
    if (resultsOverlay) resultsOverlay.classList.toggle("hidden", !showResults);
    if (showResults && t.results) {
      if (resultsWinner) {
        const ot = t.results.endedInOvertime ? " · OVERTIME" : "";
        resultsWinner.textContent = `WINNER: ${t.results.winnerName}${ot}`;
      }
      if (resultsTable) {
        resultsTable.innerHTML = t.results.standings
          .map((s, idx) => {
            const teamBadge =
              s.team === "alpha" || s.team === "bravo"
                ? `<span class="team-tag ${s.team}">${s.team.toUpperCase()}</span>`
                : "";
            return `<div class="result-row"><span>#${idx + 1} ${teamBadge}${s.displayName}</span><span>${s.score} pts · ${s.kills}/${s.deaths}/${s.assists} · ${s.damageDealt} dmg</span></div>`;
          })
          .join("");
      }
    }

    // Max 3 visible kill feed items (4s TTL managed by pruneKillFeed)
    if (killFeedEl) {
      killFeedEl.innerHTML = t.killFeed
        .map((k) => {
          const assist = k.assistNames.length > 0 ? `<span class="assist-note">+${k.assistNames.join(", ")}</span>` : "";
          return `<div class="kill-feed-item">${k.killerName ?? "ARENA"} → ${k.victimName}${assist}</div>`;
        })
        .join("");
    }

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
        statusBadgeEl.textContent = t.phase === "OVERTIME" ? "ELIMINATED" : "RESPAWNING";
        statusBadgeEl.className = "badge active";
      } else if (t.slowed) {
        statusBadgeEl.textContent = "EMP SLOW";
        statusBadgeEl.className = "badge active";
      } else if (t.invulnerable) {
        statusBadgeEl.textContent = "INVULN";
        statusBadgeEl.className = "badge boost active";
      } else {
        statusBadgeEl.textContent = t.phase;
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
        ? `Room ${t.roomId}${t.isPrivate ? ` (${t.roomCode})` : ""} · 30Hz/20Hz`
        : t.statusDetail ?? "Waiting for Colyseus server (port 2567)";
    }
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteBtn) muteBtn.textContent = t.muted ? "SFX OFF" : "SFX ON";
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
    if (lobbyOverlay) lobbyOverlay.classList.add("hidden");
    if (countdownBanner) countdownBanner.classList.add("hidden");
    if (resultsOverlay) resultsOverlay.classList.add("hidden");
    if (teamScoreEl) teamScoreEl.classList.add("hidden");
    if (timerEl) {
      timerEl.classList.remove("overtime");
      timerEl.textContent = "SOLO";
    }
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
      killFeedEl.innerHTML = t.killFeedText
        ? `<div class="kill-feed-item">${t.killFeedText}</div>`
        : "";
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
      mpScene = new MultiplayerArenaScene(canvas, renderMultiplayerHud, "ffa");
    } else {
      if (modeBtn) modeBtn.textContent = "JOIN LIVE ARENA";
      soloScene = new FoundryCombatScene(canvas, renderSoloHud);
    }
  };

  startMode("multiplayer");

  modeBtn?.addEventListener("click", () => {
    startMode(mode === "multiplayer" ? "solo" : "multiplayer");
  });
  reconnectBtn?.addEventListener("click", () => mpScene?.reconnect());
  btnQueueFfa?.addEventListener("click", () => mpScene?.joinQueue("ffa", false));
  btnQueueTdm?.addEventListener("click", () => mpScene?.joinQueue("tdm", false));
  btnCreatePrivate?.addEventListener("click", () => mpScene?.joinQueue("ffa", true));
  btnJoinCode?.addEventListener("click", () => {
    const code = inputRoomCode?.value.trim().toUpperCase() ?? "";
    if (code.length >= 4) mpScene?.joinQueue("ffa", true, code);
  });
  btnReady?.addEventListener("click", () => mpScene?.toggleReady());
  btnHostStart?.addEventListener("click", () => mpScene?.startMatchAsHost());
  btnRematch?.addEventListener("click", () => mpScene?.requestRematch());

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
