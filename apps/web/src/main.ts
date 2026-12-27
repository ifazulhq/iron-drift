import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./styles.css";
import {
  estimateMatchXpPreview,
  type ArenaId,
  type GameMode,
  type VehicleId
} from "@iron-drift/shared";
import { GarageScene } from "./scenes/GarageScene";
import {
  MultiplayerArenaScene,
  type MultiplayerTelemetry
} from "./scenes/MultiplayerArenaScene";
import {
  FoundryCombatScene,
  type CombatTelemetry
} from "./scenes/FoundryCombatScene";
import { SettingsService } from "./services/SettingsService";
import { LoadoutService } from "./services/LoadoutService";
import { AuthService } from "./services/AuthService";
import { SocialService } from "./services/SocialService";
import { SettingsModal } from "./ui/SettingsModal";
import { MainMenu } from "./ui/MainMenu";
import { TouchControls } from "./controls/TouchControls";

type AppScreen = "menu" | "multiplayer" | "solo";

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  } catch {
    // denied by browser policy
  }
}

function registerServiceWorker(): void {
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    window.addEventListener("load", () => {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    });
  }
}

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element in index.html");
  }

  const hudOverlay = document.getElementById("ui-overlay");
  const reticleEl = document.getElementById("reticle");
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
  const homeBtn = document.getElementById("btn-home");
  const modeBtn = document.getElementById("btn-mode");
  const muteBtn = document.getElementById("btn-mute");
  const settingsBtn = document.getElementById("btn-settings");
  const fullscreenBtn = document.getElementById("btn-fullscreen");
  const pauseBtn = document.getElementById("btn-pause");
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
  const resultsPodium = document.getElementById("results-podium");
  const resultsTable = document.getElementById("results-table");
  const resultsXp = document.getElementById("results-xp");
  const btnResultsMenu = document.getElementById("btn-results-menu");
  const btnRematch = document.getElementById("btn-rematch");

  const pauseOverlay = document.getElementById("pause-overlay");
  const btnPauseResume = document.getElementById("btn-pause-resume");
  const btnPauseSettings = document.getElementById("btn-pause-settings");
  const btnPauseFullscreen = document.getElementById("btn-pause-fullscreen");
  const btnPauseMode = document.getElementById("btn-pause-mode");
  const btnPauseMenu = document.getElementById("btn-pause-menu");

  const classButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-vehicle]"));

  const settingsService = new SettingsService();
  const loadoutService = new LoadoutService();
  const authService = new AuthService();
  const socialService = new SocialService();

  let screen: AppScreen = "menu";
  let garageScene: GarageScene | null = null;
  let mpScene: MultiplayerArenaScene | null = null;
  let soloScene: FoundryCombatScene | null = null;

  const setPaused = (open: boolean): void => {
    pauseOverlay?.classList.toggle("hidden", !open);
  };

  const settingsModal = new SettingsModal(document.body, settingsService, () => undefined);

  const touchControls = new TouchControls(document.body, settingsService.settings, {
    onDriveInput: (input) => {
      mpScene?.setExternalDriveInput(input);
      soloScene?.setExternalDriveInput(input);
    },
    onPrimaryFireChange: (firing) => {
      mpScene?.setExternalPrimaryFiring(firing);
      soloScene?.setExternalPrimaryFiring(firing);
    },
    onFireSpecial: () => {
      mpScene?.triggerSpecial();
      soloScene?.triggerPlayerSpecial();
    },
    onUseAbility: () => {
      mpScene?.triggerAbility();
      soloScene?.triggerPlayerAbility();
    }
  });

  const refreshSocialPanel = async (): Promise<void> => {
    const [friends, party, rooms, replays] = await Promise.all([
      socialService.fetchFriends(),
      socialService.fetchMyParty(),
      socialService.fetchActiveRooms(),
      socialService.fetchReplays()
    ]);
    mainMenu.updateSocialState(friends, party, rooms, replays);
  };

  const mainMenu = new MainMenu(document.body, loadoutService.loadout, settingsService, {
    onLaunchMatch: (opts) => {
      switchScreen(
        "multiplayer",
        opts.mode,
        opts.isPrivate,
        opts.roomCode,
        opts.isRanked,
        false,
        "",
        opts.arenaId ?? "foundry_pit"
      );
    },
    onLaunchSpectate: (roomId, mode) => {
      switchScreen("multiplayer", mode, false, "", false, true, roomId);
    },
    onLaunchSolo: (arenaId) => {
      switchScreen("solo", "ffa", false, "", false, false, "", arenaId ?? "foundry_pit");
    },
    onUpdateLoadout: (patch) => {
      loadoutService.update(patch);
    },
    onSelectGarageCamera: (preset) => {
      garageScene?.setCameraPreset(preset);
    },
    onToggleExhaustPreview: (active) => {
      garageScene?.setExhaustPreview(active);
    },
    onCloseSettings: () => settingsModal.hide(),
    onSaveDisplayName: async (name) => {
      const res = await authService.updateDisplayName(name);
      if (res.ok && res.profile) mainMenu.updateProfile(res.profile);
      return { ok: res.ok, error: res.error };
    },
    onLoadLeaderboard: async (scope, page) => {
      const data = await socialService.fetchLeaderboard(scope, page);
      mainMenu.updateLeaderboard(data);
    },
    onRefreshSocial: refreshSocialPanel,
    onSendFriendRequest: async (target) => {
      const res = await socialService.sendFriendRequest(target);
      if (res.ok) await refreshSocialPanel();
      return res;
    },
    onRespondFriendRequest: async (friendshipId, action) => {
      const res = await socialService.respondFriendRequest(friendshipId, action);
      if (res.ok) await refreshSocialPanel();
      return res;
    },
    onRemoveFriend: async (playerId) => {
      await socialService.removeFriend(playerId);
      await refreshSocialPanel();
    },
    onCreateParty: async () => {
      const res = await socialService.createParty();
      if (res.ok) await refreshSocialPanel();
      return { ok: res.ok, error: res.error };
    },
    onJoinParty: async (code) => {
      const res = await socialService.joinParty(code);
      if (res.ok) await refreshSocialPanel();
      return { ok: res.ok, error: res.error };
    },
    onLeaveParty: async () => {
      await socialService.leaveParty();
      await refreshSocialPanel();
    },
    onLoadReplayDetail: async (matchUuid) => {
      const detail = await socialService.fetchReplayDetail(matchUuid);
      mainMenu.updateActiveReplay(detail);
    }
  });

  const unsubscribeSettings = settingsService.subscribe((s) => {
    if (screen !== "menu") touchControls.applySettings(s);
    garageScene?.applySettings(s);
    mpScene?.applySettings(s);
    soloScene?.applySettings(s);
  });

  const unsubscribeLoadout = loadoutService.subscribe((loadout) => {
    garageScene?.applyLoadout(loadout);
    mainMenu.updateLoadout(loadout);
  });

  void authService.ensureGuestSession().then(async (profile) => {
    mainMenu.updateProfile(profile);
    if (profile.persistent) {
      mainMenu.updateProgression(await authService.fetchProgression());
    }
  });

  const togglePauseMenu = (): void => {
    if (settingsModal.isOpen) {
      settingsModal.hide();
      return;
    }
    const isHidden = pauseOverlay?.classList.contains("hidden") ?? true;
    setPaused(isHidden);
  };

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
      teamScoreEl.classList.toggle("hidden", t.mode !== "tdm" && t.mode !== "core_control");
      teamScoreEl.textContent =
        t.mode === "core_control"
          ? `CORE · ALPHA ${t.teamAlphaScore} : ${t.teamBravoScore} BRAVO / 300`
          : `ALPHA ${t.teamAlphaScore} : ${t.teamBravoScore} BRAVO`;
    }
    if (netEl) {
      netEl.classList.toggle("ok", t.connectionStatus === "CONNECTED");
      netEl.classList.toggle("err", t.connectionStatus === "ERROR" || t.connectionStatus === "DISCONNECTED");
      const modeTag = t.isSpectator
        ? `SPECTATING ${t.spectateTargetName || "ARENA"} (TAB/←/→)`
        : t.isRanked
          ? `RANKED ${t.playerCount}/${t.maxPlayers}`
          : `LIVE ${t.playerCount}/${t.maxPlayers}`;
      netEl.textContent =
        t.connectionStatus === "CONNECTED"
          ? `${modeTag} · ${t.pingMs}ms`
          : t.connectionStatus === "ERROR"
            ? "SERVER OFFLINE"
            : t.connectionStatus;
    }
    if (reconnectBtn) reconnectBtn.style.display = t.connectionStatus === "CONNECTED" ? "none" : "inline-block";

    const showLobby = !t.isSpectator && t.phase === "WAITING" && t.connectionStatus === "CONNECTED";
    if (lobbyOverlay) lobbyOverlay.classList.toggle("hidden", !showLobby);
    if (showLobby) {
      if (lobbyTitle) {
        lobbyTitle.textContent = t.isPrivate ? `PRIVATE ROOM · ${t.roomCode}` : "MATCHMAKING LOBBY";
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

    if (countdownBanner) {
      const showCd = t.phase === "COUNTDOWN";
      countdownBanner.classList.toggle("hidden", !showCd);
      if (showCd) countdownBanner.textContent = String(Math.max(1, Math.ceil(t.matchTimeRemaining)));
    }

    const showResults = t.phase === "RESULTS";
    if (resultsOverlay) resultsOverlay.classList.toggle("hidden", !showResults);
    if (showResults && t.results) {
      if (resultsWinner) {
        const ot = t.results.endedInOvertime ? " · OVERTIME" : "";
        resultsWinner.textContent = `WINNER: ${t.results.winnerName}${ot}`;
      }
      if (resultsPodium) {
        const order = [1, 0, 2]; // 2nd | 1st (tallest) | 3rd
        resultsPodium.innerHTML = order
          .map((idx) => {
            const s = t.results?.standings[idx];
            if (!s) return `<div class="podium-slot"></div>`;
            return `<div class="podium-slot rank-${idx + 1}"><div class="podium-rank">#${idx + 1}</div><div class="podium-name">${s.displayName}</div><div class="podium-score">${s.score} pts</div></div>`;
          })
          .join("");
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
      if (resultsXp) {
        const won =
          t.mode === "tdm"
            ? t.results.winnerTeam !== "none"
            : t.results.winnerName === t.displayName;
        const xp = estimateMatchXpPreview(t.kills, t.assists, won);
        resultsXp.textContent = `XP EARNED: +${xp.total} XP (Match ${xp.base} · Kills ${xp.kills} · Assists ${xp.assists}${xp.victory ? ` · Win ${xp.victory}` : ""})`;
      }
    }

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
    if (hpBarEl) {
      hpBarEl.style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
      hpBarEl.classList.toggle("warn", hpPct <= 60 && hpPct > 30);
      hpBarEl.classList.toggle("crit", hpPct <= 30);
    }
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
      const eventSuffix = t.dynamicEventActive ? ` · EVENT: ${t.dynamicEventLabel}` : "";
      arenaMetaEl.textContent = t.roomId
        ? `Room ${t.roomId}${t.isPrivate ? ` (${t.roomCode})` : ""} · 30Hz/20Hz${eventSuffix}`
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
    if (hpBarEl) {
      hpBarEl.style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
      hpBarEl.classList.toggle("warn", hpPct <= 60 && hpPct > 30);
      hpBarEl.classList.toggle("crit", hpPct <= 30);
    }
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

  const switchScreen = (
    next: AppScreen,
    mode: GameMode = "ffa",
    isPrivate = false,
    roomCode = "",
    isRanked = false,
    isSpectator = false,
    spectateRoomId = "",
    arenaId: ArenaId = "foundry_pit"
  ): void => {
    garageScene?.destroy();
    garageScene = null;
    mpScene?.destroy();
    mpScene = null;
    soloScene?.destroy();
    soloScene = null;
    screen = next;
    setPaused(false);

    const inMenu = screen === "menu";
    mainMenu.setVisible(inMenu);
    hudOverlay?.classList.toggle("hidden", inMenu);
    reticleEl?.classList.toggle("hidden", inMenu);
    if (inMenu) {
      touchControls.applySettings({ ...settingsService.settings, touchControlsMode: "off" });
      garageScene = new GarageScene(canvas, loadoutService.loadout);
      garageScene.applySettings(settingsService.settings);
      // Refresh career stats & progression whenever returning to menu
      void authService.ensureGuestSession().then(async (profile) => {
        mainMenu.updateProfile(profile);
        if (profile.persistent) {
          mainMenu.updateProgression(await authService.fetchProgression());
        }
      });
      return;
    }

    touchControls.applySettings(settingsService.settings);
    const profile = authService.currentProfile;
    const loadout = loadoutService.loadout;

    if (screen === "multiplayer") {
      if (modeBtn) modeBtn.textContent = "SOLO PRACTICE";
      mpScene = new MultiplayerArenaScene(
        canvas,
        renderMultiplayerHud,
        mode,
        loadout.vehicleId,
        togglePauseMenu,
        profile?.displayName,
        profile?.id,
        loadout,
        isPrivate,
        roomCode,
        isRanked,
        isSpectator,
        spectateRoomId,
        arenaId
      );
      mpScene.applySettings(settingsService.settings);
    } else {
      if (modeBtn) modeBtn.textContent = "JOIN LIVE ARENA";
      soloScene = new FoundryCombatScene(canvas, renderSoloHud, arenaId);
      soloScene.selectVehicle(loadout.vehicleId);
      soloScene.applySettings(settingsService.settings);
    }
  };

  switchScreen("menu");
  registerServiceWorker();

  homeBtn?.addEventListener("click", () => switchScreen("menu"));
  modeBtn?.addEventListener("click", () => {
    switchScreen(screen === "multiplayer" ? "solo" : "multiplayer");
  });
  settingsBtn?.addEventListener("click", () => {
    setPaused(false);
    settingsModal.show();
  });
  fullscreenBtn?.addEventListener("click", () => void toggleFullscreen());
  pauseBtn?.addEventListener("click", togglePauseMenu);
  btnPauseResume?.addEventListener("click", () => setPaused(false));
  btnPauseSettings?.addEventListener("click", () => {
    setPaused(false);
    settingsModal.show();
  });
  btnPauseFullscreen?.addEventListener("click", () => void toggleFullscreen());
  btnPauseMode?.addEventListener("click", () => {
    switchScreen(screen === "multiplayer" ? "solo" : "multiplayer");
  });
  btnPauseMenu?.addEventListener("click", () => switchScreen("menu"));
  btnResultsMenu?.addEventListener("click", () => switchScreen("menu"));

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
      loadoutService.update({ vehicleId: id });
      if (mpScene) mpScene.selectVehicle(id);
      else if (soloScene) soloScene.selectVehicle(id);
    });
  }

  muteBtn?.addEventListener("click", () => {
    settingsService.update({ muted: !settingsService.settings.muted });
  });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      unsubscribeSettings();
      unsubscribeLoadout();
      mainMenu.destroy();
      settingsModal.destroy();
      touchControls.destroy();
      garageScene?.destroy();
      mpScene?.destroy();
      soloScene?.destroy();
    });
  }
}

bootstrap();
