import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./styles.css";
import {
  estimateMatchXpPreview,
  getArenaConfig,
  type ArenaId,
  type ChatScope,
  type GameMode,
  type NetChatMessage,
  type VehicleId
} from "@iron-drift/shared";
import { MenuMusic } from "./audio/MenuMusic";
import { CombatAudio } from "./audio/CombatAudio";
import { GarageScene } from "./scenes/GarageScene";
import {
  MultiplayerArenaScene,
  type MultiplayerTelemetry
} from "./scenes/MultiplayerArenaScene";
import { checkServerHealth, lookupRoomByCode } from "./network/NetworkClient";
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
import { LaunchTransition, getFinishBannerSpec } from "./ui/LaunchTransition";
import { BootSplash } from "./ui/BootSplash";
import { MinimapRenderer } from "./ui/MinimapRenderer";
import { TouchControls } from "./controls/TouchControls";

type AppScreen = "menu" | "multiplayer" | "solo" | "vs_ai";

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
  const furnaceTextEl = document.getElementById("hud-furnace-text");
  const arenaNameEl = document.getElementById("hud-arena-name");
  const speedSegs = Array.from(document.querySelectorAll<HTMLElement>("#hud-speed-segs i"));
  const targetsEl = document.getElementById("hud-targets");
  const arenaMetaEl = document.getElementById("hud-arena-meta");
  const vignetteEl = document.getElementById("damage-vignette");
  const hitMarkerEl = document.getElementById("hit-marker");
  const fpsEl = document.getElementById("hud-fps");
  const homeBtn = document.getElementById("btn-home");
  const modeBtn = document.getElementById("btn-mode");
  const muteBtn = document.getElementById("btn-mute");
  const muteLabelEl = document.getElementById("btn-mute-label");
  const settingsBtn = document.getElementById("btn-settings");
  const fullscreenBtn = document.getElementById("btn-fullscreen");
  const pauseBtn = document.getElementById("btn-pause");
  const reconnectBtn = document.getElementById("btn-reconnect");
  const webglLostOverlay = document.getElementById("webgl-lost-overlay");
  const webglReloadBtn = document.getElementById("btn-webgl-reload");
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    webglLostOverlay?.classList.remove("hidden");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    webglLostOverlay?.classList.add("hidden");
  });
  webglReloadBtn?.addEventListener("click", () => window.location.reload());
  const minimapCanvas = document.getElementById("hud-minimap") as HTMLCanvasElement | null;
  const minimap = minimapCanvas ? new MinimapRenderer(minimapCanvas) : null;
  const spectatorBarEl = document.getElementById("spectator-bar");
  const spectatorTargetLabelEl = document.getElementById("spectator-target-label");
  const btnSpecPrev = document.getElementById("btn-spec-prev");
  const btnSpecNext = document.getElementById("btn-spec-next");

  const lobbyOverlay = document.getElementById("lobby-overlay");
  const lobbyTitle = document.getElementById("lobby-title");
  const lobbySubtitle = document.getElementById("lobby-subtitle");
  const lobbyShareRow = document.getElementById("lobby-share-row");
  const lobbyCodeVal = document.getElementById("lobby-code-val");
  const btnCopyCode = document.getElementById("btn-copy-code");
  const btnCopyInvite = document.getElementById("btn-copy-invite");
  const lobbyPlayers = document.getElementById("lobby-players");
  const btnQueueFfa = document.getElementById("btn-queue-ffa");
  const btnQueueTdm = document.getElementById("btn-queue-tdm");
  const btnCreatePrivate = document.getElementById("btn-create-private");
  const inputRoomCode = document.getElementById("input-room-code") as HTMLInputElement | null;
  const btnJoinCode = document.getElementById("btn-join-code");
  const btnReady = document.getElementById("btn-ready");
  const btnHostStart = document.getElementById("btn-host-start");
  const countdownBanner = document.getElementById("countdown-banner");
  const matchChatEl = document.getElementById("match-chat");
  const chatLogEl = document.getElementById("chat-log");
  const chatToggleBtn = document.getElementById("btn-chat-toggle");
  const chatFormEl = document.getElementById("chat-form") as HTMLFormElement | null;
  const chatScopeBtn = document.getElementById("btn-chat-scope");
  const chatInputEl = document.getElementById("chat-input") as HTMLInputElement | null;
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
  const menuMusic = new MenuMusic({
    enabled: settingsService.settings.menuMusicEnabled,
    volume: settingsService.settings.masterVolume * settingsService.settings.musicVolume,
    muted: settingsService.settings.muted
  });
  const uiStingerAudio = new CombatAudio();
  uiStingerAudio.setMuted(settingsService.settings.muted);
  uiStingerAudio.setVolume(settingsService.settings.masterVolume * settingsService.settings.sfxVolume);

  let screen: AppScreen = "menu";
  let garageScene: GarageScene | null = null;
  let mpScene: MultiplayerArenaScene | null = null;
  let soloScene: FoundryCombatScene | null = null;
  let currentRoomCode = "";
  let copyTimer: number | null = null;
  let chatOpen = false;
  let chatScope: ChatScope = "all";
  let chatIdleTimer: number | null = null;
  let chatEntries: NetChatMessage[] = [];
  let activeMpMode: GameMode = "ffa";

  const wakeChat = (): void => {
    matchChatEl?.classList.remove("is-idle");
    if (chatIdleTimer !== null) window.clearTimeout(chatIdleTimer);
    if (!chatOpen) {
      chatIdleTimer = window.setTimeout(() => {
        chatIdleTimer = null;
        if (!chatOpen) matchChatEl?.classList.add("is-idle");
      }, 6000);
    }
  };

  const renderChatEntries = (): void => {
    if (!chatLogEl) return;
    chatLogEl.innerHTML = "";
    if (settingsService.settings.muteMatchChat) return;
    for (const m of chatEntries) {
      const row = document.createElement("div");
      row.className = `chat-msg${m.scope === "team" ? " is-team" : ""}${m.isSpectator ? " is-spec" : ""}`;
      const tag = document.createElement("span");
      tag.className = `chat-sender${m.team === "alpha" ? " alpha" : m.team === "bravo" ? " bravo" : ""}`;
      const prefix = m.scope === "team" ? "[TEAM] " : m.isSpectator ? "[SPEC] " : "";
      tag.textContent = `${prefix}${m.senderName}: `;
      const body = document.createElement("span");
      body.className = "chat-text";
      body.textContent = m.text;
      row.appendChild(tag);
      row.appendChild(body);
      chatLogEl.appendChild(row);
    }
    chatLogEl.scrollTop = chatLogEl.scrollHeight;
  };

  const setChatOpen = (open: boolean): void => {
    if (screen !== "multiplayer" || !mpScene) open = false;
    chatOpen = open;
    chatFormEl?.classList.toggle("hidden", !open);
    chatToggleBtn?.classList.toggle("hidden", open);
    const teamAllowed = activeMpMode === "tdm" || activeMpMode === "core_control";
    if (!teamAllowed) chatScope = "all";
    if (chatScopeBtn) {
      chatScopeBtn.classList.toggle("hidden", !teamAllowed);
      chatScopeBtn.textContent = chatScope.toUpperCase();
      chatScopeBtn.classList.toggle("team-active", chatScope === "team");
    }
    mpScene?.setTextInputLocked(open);
    if (open) {
      wakeChat();
      window.setTimeout(() => chatInputEl?.focus(), 0);
    } else {
      chatInputEl?.blur();
      wakeChat();
    }
  };

  const appendChatMessage = (msg: NetChatMessage): void => {
    chatEntries.push(msg);
    if (chatEntries.length > 25) chatEntries.shift();
    renderChatEntries();
    if (!settingsService.settings.muteMatchChat) wakeChat();
  };

  chatToggleBtn?.addEventListener("click", () => setChatOpen(true));
  chatScopeBtn?.addEventListener("click", () => {
    chatScope = chatScope === "all" ? "team" : "all";
    chatScopeBtn.textContent = chatScope.toUpperCase();
    chatScopeBtn.classList.toggle("team-active", chatScope === "team");
    chatInputEl?.focus();
  });
  chatFormEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = chatInputEl?.value.trim() ?? "";
    if (val && mpScene) {
      mpScene.sendChat(val, chatScope);
    }
    if (chatInputEl) chatInputEl.value = "";
    setChatOpen(false);
  });
  window.addEventListener("keydown", (e) => {
    if (screen !== "multiplayer" || !mpScene) return;
    if (chatOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setChatOpen(false);
      }
      return;
    }
    const target = e.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      settingsModal.isOpen ||
      !(pauseOverlay?.classList.contains("hidden") ?? true)
    ) {
      return;
    }
    if (e.code === "KeyT" || e.key === "Enter") {
      e.preventDefault();
      setChatOpen(true);
    }
  });

  const flashCopied = (btn: HTMLElement | null, label: string, restore: string): void => {
    if (!btn) return;
    btn.textContent = label;
    if (copyTimer !== null) window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyTimer = null;
      btn.textContent = restore;
    }, 1500);
  };

  const copyText = async (value: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  };

  const setPaused = (open: boolean): void => {
    pauseOverlay?.classList.toggle("hidden", !open);
  };

  const settingsModal = new SettingsModal(document.body, settingsService, () => undefined);
  const launchTransition = new LaunchTransition(document.body);
  let bootSplash: BootSplash | null = null;
  let bootCompleted = false;
  const inviteCodeEarly = new URLSearchParams(window.location.search).get("join")?.trim().toUpperCase() ?? "";
  const isDirectInvite = inviteCodeEarly.length >= 4 && inviteCodeEarly.length <= 8;
  launchTransition.setAudioCueHandler((cue) => {
    if (cue === "countdown_tick") uiStingerAudio.playCountdownTick(false);
    else if (cue === "countdown_final") uiStingerAudio.playCountdownTick(true);
    else if (cue === "go") uiStingerAudio.playGoSting();
    else if (cue === "victory") uiStingerAudio.playVictoryFanfare();
    else if (cue === "gameover") uiStingerAudio.playGameOverSting();
  });
  let lastMpPhase = "";
  let lastMpDigit = -1;
  let resultsSequenceState: "idle" | "playing" | "done" = "idle";

  const triggerFinishBannerIfNeeded = (
    results: NonNullable<MultiplayerTelemetry["results"]>,
    localSessionId: string | null,
    localDisplayName: string,
    context: "vs_ai" | "multiplayer"
  ): void => {
    if (resultsSequenceState !== "idle") return;
    resultsSequenceState = "playing";

    let idx = -1;
    if (localSessionId) {
      idx = results.standings.findIndex((s) => s.sessionId === localSessionId);
    }
    if (idx < 0) {
      idx = results.standings.findIndex((s) => s.displayName === localDisplayName);
    }
    const placement = idx >= 0 ? idx + 1 : results.standings.length + 1;
    const localStanding = idx >= 0 ? results.standings[idx] : undefined;
    const teamOutcome: "won" | "lost" | null =
      (results.mode === "tdm" || results.mode === "core_control") &&
      results.winnerTeam !== "none" &&
      localStanding &&
      localStanding.team !== "none"
        ? localStanding.team === results.winnerTeam
          ? "won"
          : "lost"
        : null;

    const spec = getFinishBannerSpec(placement, context, teamOutcome);
    launchTransition.playFinishSequence(spec, () => {
      resultsSequenceState = "done";
      resultsOverlay?.classList.remove("hidden");
    });
  };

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

  const tryLaunchOnline = async (opts: {
    mode: GameMode;
    arenaId?: ArenaId;
    isPrivate?: boolean;
    isRanked?: boolean;
    roomCode?: string;
    offlineAi?: boolean;
    targetPlayers?: number;
  }): Promise<void> => {
    const chosenArena: ArenaId = opts.arenaId ?? "foundry_pit";
    if (opts.offlineAi) {
      switchScreen("vs_ai", opts.mode, false, "", false, false, "", chosenArena);
      return;
    }

    const healthy = await checkServerHealth(1600);
    if (!healthy) {
      mainMenu.showOfflineFallback({
        mode: opts.mode,
        arenaId: chosenArena,
        isRanked: opts.isRanked,
        isPrivate: opts.isPrivate,
        roomCode: opts.roomCode,
        message: "MULTIPLAYER SERVER OFFLINE"
      });
      return;
    }

    if (opts.roomCode && opts.roomCode.trim().length >= 4) {
      const code = opts.roomCode.trim().toUpperCase();
      const lookup = await lookupRoomByCode(code);
      if (!lookup.ok) {
        mainMenu.showOfflineFallback({
          mode: opts.mode,
          arenaId: chosenArena,
          isPrivate: true,
          roomCode: code,
          message: lookup.error.toUpperCase()
        });
        return;
      }
      if (lookup.room.locked || lookup.room.playerCount >= lookup.room.maxPlayers) {
        mainMenu.showOfflineFallback({
          mode: lookup.room.mode,
          arenaId: lookup.room.arenaId,
          isPrivate: lookup.room.isPrivate,
          message: `ROOM ${code} IS FULL`
        });
        return;
      }
      switchScreen(
        "multiplayer",
        lookup.room.mode,
        lookup.room.isPrivate,
        code,
        lookup.room.isRanked,
        false,
        "",
        lookup.room.arenaId
      );
      return;
    }

    switchScreen(
      "multiplayer",
      opts.mode,
      opts.isPrivate,
      "",
      opts.isRanked,
      false,
      "",
      chosenArena,
      opts.targetPlayers ?? 6
    );
  };

  const mainMenu = new MainMenu(document.body, loadoutService.loadout, settingsService, {
    onLaunchMatch: (opts) => {
      void tryLaunchOnline(opts);
    },
    onCheckServerStatus: () => checkServerHealth(1400),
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
    onSignInGoogle: async (credential) => {
      const res = await authService.signInWithGoogle(credential);
      if (res.ok && res.profile) {
        mainMenu.updateProfile(res.profile);
        mainMenu.updateProgression(await authService.fetchProgression());
        await refreshSocialPanel();
      }
      return { ok: res.ok, error: res.error };
    },
    onLogout: async () => {
      await authService.logout();
      const guest = await authService.ensureGuestSession();
      mainMenu.updateProfile(guest);
      mainMenu.updateProgression(null);
      await refreshSocialPanel();
    },
    onSearchPlayers: (q) => socialService.searchPlayers(q),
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
    menuMusic.updateSettings({
      enabled: s.menuMusicEnabled,
      volume: s.masterVolume * s.musicVolume,
      muted: s.muted
    });
    uiStingerAudio.setMuted(s.muted);
    uiStingerAudio.setVolume(s.masterVolume * s.sfxVolume);
    garageScene?.applySettings(s);
    mpScene?.applySettings(s);
    soloScene?.applySettings(s);
    renderChatEntries();
  });

  const unsubscribeLoadout = loadoutService.subscribe((loadout) => {
    garageScene?.applyLoadout(loadout);
    soloScene?.applyLoadout(loadout);
    mpScene?.applyLoadout(loadout);
    mainMenu.updateLoadout(loadout);
  });

  void authService.fetchMetaGoogleEnabled().then((enabled) => {
    mainMenu.setGoogleAuthAvailable(enabled);
  });

  void authService.ensureGuestSession().then(async (profile) => {
    mainMenu.updateProfile(profile);
    if (profile.persistent) {
      mainMenu.updateProgression(await authService.fetchProgression());
      void refreshSocialPanel();
    }
  });

  // Active 25s presence heartbeat + instant offline beacon on tab close
  const presenceTimer = window.setInterval(() => {
    const activity =
      screen === "multiplayer" ? "in_match" : "menu";
    void authService.sendPresenceHeartbeat(activity);
  }, 25_000);
  const onPageHide = (): void => authService.sendOfflineBeacon();
  window.addEventListener("pagehide", onPageHide);

  const togglePauseMenu = (): void => {
    if (settingsModal.isOpen) {
      settingsModal.hide();
      return;
    }
    const isHidden = pauseOverlay?.classList.contains("hidden") ?? true;
    setPaused(isHidden);
  };

  const updateSpeedSegments = (speedKmh: number): void => {
    const ratio = Math.max(0, Math.min(1, speedKmh / 180));
    const lit = Math.round(ratio * speedSegs.length);
    for (let i = 0; i < speedSegs.length; i++) {
      const seg = speedSegs[i];
      if (!seg) continue;
      seg.classList.toggle("on", i < lit);
      seg.classList.toggle("mid", i < lit && i >= 5 && i < 9);
      seg.classList.toggle("red", i < lit && i >= 9);
    }
  };

  const applyArenaHudTheme = (arenaId: ArenaId): void => {
    hudOverlay?.setAttribute("data-arena", arenaId);
    if (arenaNameEl) arenaNameEl.textContent = getArenaConfig(arenaId).name;
  };

  const updateFurnace = (arenaId: ArenaId, phase: string, countdown: number): void => {
    if (!furnaceEl) return;
    furnaceEl.classList.toggle("warning", phase === "WARNING");
    furnaceEl.classList.toggle("active", phase === "ACTIVE");
    const sec = Math.ceil(Math.max(0, countdown));
    const hazard = getArenaConfig(arenaId).hazardName;
    const text =
      phase === "ACTIVE"
        ? `${hazard} ACTIVE · ${sec}s`
        : phase === "WARNING"
          ? `${hazard} WARN · ${sec}s`
          : `${hazard} · ${sec}s`;
    if (furnaceTextEl) furnaceTextEl.textContent = text;
    else furnaceEl.textContent = text;
  };

  const renderMultiplayerHud = (t: MultiplayerTelemetry): void => {
    activeMpMode = t.mode;
    applyArenaHudTheme(t.arenaId);
    if (scoreEl) scoreEl.textContent = `SCORE ${t.score} · K ${t.kills} / D ${t.deaths} / A ${t.assists}`;
    if (timerEl) {
      timerEl.classList.toggle("overtime", t.phase === "OVERTIME");
      const text =
        t.phase === "ACTIVE"
          ? formatClock(t.matchTimeRemaining)
          : t.phase === "OVERTIME"
            ? `OT ${formatClock(t.matchTimeRemaining)} · NO RESPAWN`
            : t.phase === "COUNTDOWN"
              ? `START ${Math.ceil(t.matchTimeRemaining)}`
              : t.phase;
      timerEl.innerHTML = `<span>${text}</span>`;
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
    if (spectatorBarEl) spectatorBarEl.classList.toggle("hidden", !t.isSpectator);
    if (spectatorTargetLabelEl && t.isSpectator) {
      spectatorTargetLabelEl.textContent = `SPECTATING · ${t.spectateTargetName || "ARENA"}`;
    }
    minimap?.render(t.minimap);

    const showLobby = !t.isSpectator && t.phase === "WAITING" && t.connectionStatus === "CONNECTED";
    if (lobbyOverlay) lobbyOverlay.classList.toggle("hidden", !showLobby);
    currentRoomCode = t.isPrivate && t.roomCode ? t.roomCode : "";
    mainMenu.setActiveRoomCode(currentRoomCode);
    if (showLobby) {
      if (lobbyTitle) {
        lobbyTitle.textContent = t.isPrivate ? `PRIVATE ROOM · ${t.roomCode}` : "MATCHMAKING LOBBY";
      }
      if (lobbySubtitle) {
        const modeLabel = t.mode.toUpperCase().replace(/_/g, " ");
        const goalCount = t.isPrivate ? t.targetPlayers : t.maxPlayers;
        lobbySubtitle.textContent = `${modeLabel} · ${getArenaConfig(t.arenaId).name} · ${t.playerCount}/${goalCount} (${t.targetPlayers}P AUTO-START)`;
      }
      if (lobbyShareRow) {
        lobbyShareRow.classList.toggle("hidden", !currentRoomCode);
      }
      if (lobbyCodeVal && currentRoomCode) {
        lobbyCodeVal.textContent = currentRoomCode;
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

    if (!t.isSpectator) {
      if (t.phase === "COUNTDOWN") {
        const digit = Math.max(1, Math.ceil(t.matchTimeRemaining));
        if (digit > 3) {
          if (countdownBanner) {
            countdownBanner.textContent = `GAME STARTS IN ${digit}s`;
            countdownBanner.classList.remove("hidden");
          }
          lastMpDigit = -1;
        } else {
          countdownBanner?.classList.add("hidden");
          if (digit !== lastMpDigit) {
            lastMpDigit = digit;
            launchTransition.triggerServerCountdownDigit(digit);
          }
        }
      } else if (t.phase === "ACTIVE" && lastMpPhase !== "ACTIVE" && lastMpPhase !== "") {
        countdownBanner?.classList.add("hidden");
        launchTransition.triggerServerBegin();
        lastMpDigit = -1;
      } else {
        countdownBanner?.classList.add("hidden");
        if (t.phase === "WAITING") lastMpDigit = -1;
      }
      lastMpPhase = t.phase;
    } else {
      countdownBanner?.classList.add("hidden");
    }

    const inResults = t.phase === "RESULTS" && t.results !== null;
    if (!inResults) {
      resultsSequenceState = "idle";
    } else if (t.isSpectator) {
      resultsSequenceState = "done";
    } else if (t.results) {
      triggerFinishBannerIfNeeded(t.results, t.localSessionId, t.displayName, "multiplayer");
    }
    const showResults = inResults && resultsSequenceState === "done";
    if (resultsOverlay) resultsOverlay.classList.toggle("hidden", !showResults);
    if (inResults && t.results) {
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
            const isLocal = t.localSessionId
              ? s.sessionId === t.localSessionId
              : s.displayName === t.displayName;
            const teamBadge =
              s.team === "alpha" || s.team === "bravo"
                ? `<span class="team-tag ${s.team}">${s.team.toUpperCase()}</span>`
                : "";
            return `<div class="result-row${isLocal ? " local-row" : ""}"><span>#${idx + 1} ${teamBadge}${s.displayName}${isLocal ? " (YOU)" : ""}</span><span>${s.score} pts · ${s.kills}/${s.deaths}/${s.assists} · ${s.damageDealt} dmg</span></div>`;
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
    updateSpeedSegments(t.speedKmh);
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
    if (vehicleMetaEl) {
      vehicleMetaEl.innerHTML = `<strong>${t.vehicleId.toUpperCase()}</strong> <span class="rig-slash">//</span> ${t.displayName.toUpperCase()}`;
    }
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
      specialEl.innerHTML = `<span>RMB/E · ${t.specialWeaponName}</span>`;
      specialEl.classList.toggle("empty", !t.hasSpecialWeapon);
    }
    if (abilityEl) {
      const cd = Math.ceil(t.abilityCooldown);
      abilityEl.innerHTML = `<span>${cd > 0 ? `Q · ${t.abilityName} (${cd}s)` : `Q · ${t.abilityName}`}</span>`;
      abilityEl.classList.toggle("cooldown", cd > 0);
    }
    if (targetsEl) {
      const topScore = Math.max(100, ...t.scoreboard.map((p) => p.score));
      targetsEl.innerHTML = t.scoreboard
        .map((p) => {
          const pct = Math.max(6, Math.min(100, (p.score / topScore) * 100));
          const teamClass = p.team === "alpha" ? " alpha" : p.team === "bravo" ? " bravo" : "";
          return `<div class="target-row${p.connected ? "" : " dead"}${p.isLocal ? " local" : ""}"><div class="target-row-head"><span>${p.isLocal ? "▸ " : ""}${p.displayName}</span><span>${p.score} pts (${p.kills}/${p.deaths})</span></div><div class="target-mini-track"><div class="target-mini-fill${teamClass}" style="width:${pct}%"></div></div></div>`;
        })
        .join("");
    }
    if (arenaMetaEl) {
      const eventSuffix = t.dynamicEventActive ? ` · EVENT: ${t.dynamicEventLabel}` : "";
      arenaMetaEl.textContent = t.roomId
        ? `Room ${t.roomId}${t.isPrivate ? ` (${t.roomCode})` : ""} · 30Hz/20Hz${eventSuffix}`
        : t.statusDetail ?? "Waiting for Colyseus server (port 2567)";
    }
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteLabelEl) muteLabelEl.textContent = t.muted ? "SFX OFF" : "SFX ON";
    if (muteBtn) muteBtn.classList.toggle("muted-state", t.muted);
    if (impactEl) impactEl.classList.remove("visible");
    if (boostPadEl) boostPadEl.classList.remove("visible");
    if (hazardEl) hazardEl.classList.remove("visible");
    if (vignetteEl) vignetteEl.classList.toggle("visible", t.damageFlash);
    if (hitMarkerEl) hitMarkerEl.classList.toggle("visible", t.hitMarkerFlash);
    updateFurnace(t.arenaId, t.furnacePhase, t.furnaceCountdown);

    for (const btn of classButtons) {
      btn.classList.toggle("active", btn.dataset.vehicle === t.vehicleId);
    }
  };

  const renderSoloHud = (t: CombatTelemetry): void => {
    applyArenaHudTheme(t.arenaId);
    if (lobbyOverlay) lobbyOverlay.classList.add("hidden");
    if (countdownBanner) countdownBanner.classList.add("hidden");
    const inResults = t.isVsAi && t.phase === "RESULTS" && t.results !== null;
    if (!inResults) {
      resultsSequenceState = "idle";
    } else if (t.results) {
      triggerFinishBannerIfNeeded(t.results, "player", t.displayName, "vs_ai");
    }
    const showResults = inResults && resultsSequenceState === "done";
    if (resultsOverlay) resultsOverlay.classList.toggle("hidden", !showResults);
    if (inResults && t.results) {
      if (resultsWinner) {
        const ot = t.results.endedInOvertime ? " · OVERTIME" : "";
        resultsWinner.textContent = `WINNER: ${t.results.winnerName}${ot} (OFFLINE VS AI)`;
      }
      if (resultsPodium) {
        const order = [1, 0, 2];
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
            const isLocal = s.sessionId === "player";
            const teamBadge =
              s.team === "alpha" || s.team === "bravo"
                ? `<span class="team-tag ${s.team}">${s.team.toUpperCase()}</span>`
                : "";
            return `<div class="result-row${isLocal ? " local-row" : ""}"><span>#${idx + 1} ${teamBadge}${s.displayName}${isLocal ? " (YOU)" : ""}</span><span>${s.score} pts · ${s.kills}/${s.deaths}/${s.assists} · ${s.damageDealt} dmg</span></div>`;
          })
          .join("");
      }
      if (resultsXp) {
        resultsXp.textContent = `OFFLINE VS AI MATCH COMPLETE · Play ONLINE MULTIPLAYER to earn persistent Ranked MMR & XP.`;
      }
    }
    if (teamScoreEl) {
      const showTeam = t.isVsAi && (t.mode === "tdm" || t.mode === "core_control");
      teamScoreEl.classList.toggle("hidden", !showTeam);
      if (showTeam) {
        teamScoreEl.textContent =
          t.mode === "core_control"
            ? `CORE · ALPHA ${t.teamAlphaScore} : ${t.teamBravoScore} BRAVO / 300`
            : `ALPHA ${t.teamAlphaScore} : ${t.teamBravoScore} BRAVO`;
      }
    }
    if (timerEl) {
      timerEl.classList.toggle("overtime", t.phase === "OVERTIME");
      timerEl.innerHTML = t.isVsAi
        ? `<span>${t.phase === "OVERTIME" ? `OT ${formatClock(t.matchTimeRemaining)} · NO RESPAWN` : t.phase === "RESULTS" ? "RESULTS" : formatClock(t.matchTimeRemaining)}</span>`
        : `<span>SOLO</span>`;
    }
    if (scoreEl) {
      scoreEl.textContent = t.isVsAi
        ? `${t.mode.toUpperCase().replace(/_/g, " ")} · SCORE ${t.score} · K ${t.kills} / D ${t.deaths} / A ${t.assists}`
        : `SOLO · SCORE ${t.score} · KILLS ${t.kills}`;
    }
    if (netEl) {
      netEl.className = "net-pill solo";
      netEl.textContent = t.isVsAi ? "OFFLINE VS AI · 6 CARS" : "LOCAL PRACTICE";
    }
    if (reconnectBtn) reconnectBtn.style.display = "none";
    if (speedEl) speedEl.textContent = String(t.speedKmh);
    if (speedMsEl) speedMsEl.textContent = `${t.speedMs.toFixed(1)} m/s`;
    updateSpeedSegments(t.speedKmh);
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
    if (vehicleMetaEl) {
      vehicleMetaEl.innerHTML = `<strong>${t.displayName}</strong> <span class="rig-slash">//</span> ${t.role.toUpperCase()}`;
    }
    if (badgeDriftEl) badgeDriftEl.classList.toggle("active", t.isDrifting);
    if (badgeBoostEl) badgeBoostEl.classList.toggle("active", t.isBoosting);
    if (specialEl) {
      specialEl.innerHTML = `<span>RMB/E · ${t.specialWeaponName}</span>`;
      specialEl.classList.toggle("empty", !t.specialWeapon);
    }
    if (abilityEl) {
      const cd = Math.ceil(t.abilityCooldown);
      abilityEl.innerHTML = `<span>${cd > 0 ? `Q · ${t.abilityName} (${cd}s)` : `Q · ${t.abilityName}`}</span>`;
      abilityEl.classList.toggle("cooldown", cd > 0);
    }
    if (targetsEl) {
      if (t.isVsAi) {
        const sorted = [...t.targets].sort((a, b) => b.score - a.score || b.kills - a.kills);
        const topScore = Math.max(100, ...sorted.map((p) => p.score));
        targetsEl.innerHTML = sorted
          .map((tg) => {
            const pct = Math.max(6, Math.min(100, (tg.score / topScore) * 100));
            const teamClass = tg.team === "alpha" ? " alpha" : tg.team === "bravo" ? " bravo" : "";
            return `<div class="target-row${tg.alive ? "" : " dead"}${tg.isLocal ? " local" : ""}"><div class="target-row-head"><span>${tg.isLocal ? "▸ " : ""}${tg.label}</span><span>${tg.score} pts (${tg.kills}/${tg.deaths})</span></div><div class="target-mini-track"><div class="target-mini-fill${teamClass}" style="width:${pct}%"></div></div></div>`;
          })
          .join("");
      } else {
        targetsEl.innerHTML = t.targets
          .map((tg) => {
            const pct = tg.maxHp > 0 && tg.alive ? Math.max(0, Math.min(100, (tg.hp / tg.maxHp) * 100)) : 0;
            const hpState = pct <= 30 ? " crit" : pct <= 60 ? " warn" : "";
            return `<div class="target-row${tg.alive ? "" : " dead"}"><div class="target-row-head"><span>${tg.label}</span><span>${tg.alive ? `${Math.round(tg.hp)}/${tg.maxHp}` : "KO"}</span></div><div class="target-mini-track"><div class="target-mini-fill hp${hpState}" style="width:${pct}%"></div></div></div>`;
          })
          .join("");
      }
    }
    if (arenaMetaEl) {
      const s = t.arenaStats;
      arenaMetaEl.textContent = `${getArenaConfig(t.arenaId).name} · Entities: ${s.entityCount} · Materials: ${s.materialCount}`;
    }
    if (fpsEl) fpsEl.textContent = `${t.fps} FPS · ${t.rendererType}`;
    if (muteLabelEl) muteLabelEl.textContent = t.muted ? "SFX OFF" : "SFX ON";
    if (muteBtn) muteBtn.classList.toggle("muted-state", t.muted);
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
    if (hazardEl) {
      hazardEl.textContent = `${getArenaConfig(t.arenaId).hazardName} -${getArenaConfig(t.arenaId).hazardDps} DPS`;
      hazardEl.classList.toggle("visible", t.inFurnaceHazard);
    }
    if (vignetteEl) vignetteEl.classList.toggle("visible", t.damageFlash);
    if (hitMarkerEl) hitMarkerEl.classList.toggle("visible", t.hitMarkerFlash);
    updateFurnace(t.arenaId, t.furnacePhase, t.furnaceCountdown);
    spectatorBarEl?.classList.add("hidden");
    minimap?.render(t.minimap);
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
    arenaId: ArenaId = "foundry_pit",
    targetPlayers = 6
  ): void => {
    const mountTarget = (): void => {
      garageScene?.destroy();
      garageScene = null;
      mpScene?.destroy();
      mpScene = null;
      soloScene?.destroy();
      soloScene = null;
      screen = next;
      lastMpPhase = "";
      lastMpDigit = -1;
      resultsSequenceState = "idle";
      chatEntries = [];
      setChatOpen(false);
      renderChatEntries();
      setPaused(false);

      const inMenu = screen === "menu";
      mainMenu.setVisible(inMenu);
      hudOverlay?.classList.toggle("hidden", inMenu);
      reticleEl?.classList.toggle("hidden", inMenu);
      matchChatEl?.classList.toggle("hidden", screen !== "multiplayer");
      menuMusic.setSceneInMenu(inMenu);
      if (inMenu) {
        touchControls.applySettings({ ...settingsService.settings, touchControlsMode: "off" });
        const progressCb = bootSplash
          ? (p: { percent: number; stage: string; done: boolean }) => bootSplash?.setProgress(p.percent, p.stage, p.done)
          : undefined;
        garageScene = new GarageScene(canvas, loadoutService.loadout, progressCb);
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
        if (modeBtn) modeBtn.innerHTML = `<span>SOLO PRACTICE</span>`;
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
          arenaId,
          targetPlayers,
          appendChatMessage
        );
        mpScene.applySettings(settingsService.settings);
      } else {
        if (modeBtn) modeBtn.innerHTML = `<span>MAIN MENU</span>`;
        soloScene = new FoundryCombatScene(canvas, renderSoloHud, arenaId, {
          mode,
          isVsAi: screen === "vs_ai",
          displayName: profile?.displayName ?? "YOU",
          onTogglePause: togglePauseMenu
        });
        soloScene.selectVehicle(loadout.vehicleId);
        soloScene.applyLoadout(loadout);
        soloScene.applySettings(settingsService.settings);
      }
    };

    if (next === "menu") {
      launchTransition.cancel();
      mountTarget();
      return;
    }

    // Play realistic corrugated garage shutter + fiery sparks + 3D countdown/BEGIN!
    // Solo Practice & VS AI run full 3→2→1→BEGIN; Multiplayer syncs digits to server clock.
    launchTransition.playLaunchSequence(mountTarget, {
      includeCountdown: next === "solo" || next === "vs_ai"
    });
  };

  const mainMenuEl = document.getElementById("main-menu");
  if (!isDirectInvite) {
    mainMenuEl?.classList.add("is-boot-hidden");
    bootSplash = new BootSplash(document.body, {
      reducedMode: settingsService.settings.graphicsPreset === "low",
      onEnter: () => {
        const useShutter = bootSplash?.shouldUseShutterReveal ?? false;
        bootCompleted = true;
        bootSplash = null;
        if (useShutter) {
          uiStingerAudio.playIgnitionRev();
          menuMusic.setSceneInMenu(true);
          garageScene?.playIgnitionReveal();
          launchTransition.playShutterLiftOnly();
          window.setTimeout(() => {
            mainMenuEl?.classList.remove("is-boot-hidden");
            mainMenuEl?.classList.add("is-boot-entering");
            window.setTimeout(() => mainMenuEl?.classList.remove("is-boot-entering"), 650);
          }, 360);
        } else {
          mainMenuEl?.classList.remove("is-boot-hidden");
          mainMenuEl?.classList.add("is-boot-entering");
          window.setTimeout(() => mainMenuEl?.classList.remove("is-boot-entering"), 650);
        }
      }
    });
  } else {
    bootCompleted = true;
  }

  switchScreen("menu");
  registerServiceWorker();

  // Auto-join private room invite links (`/?join=CODE`)
  if (isDirectInvite) {
    window.history.replaceState({}, document.title, window.location.pathname);
    void tryLaunchOnline({ mode: "ffa", isPrivate: true, roomCode: inviteCodeEarly });
  }
  void bootCompleted;

  homeBtn?.addEventListener("click", () => switchScreen("menu"));
  modeBtn?.addEventListener("click", () => {
    if (screen === "multiplayer") {
      switchScreen("vs_ai", "ffa");
    } else {
      switchScreen("menu");
    }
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
  btnSpecPrev?.addEventListener("click", () => mpScene?.cycleSpectateTarget(-1));
  btnSpecNext?.addEventListener("click", () => mpScene?.cycleSpectateTarget(1));
  btnQueueFfa?.addEventListener("click", () => mpScene?.joinQueue("ffa", false));
  btnQueueTdm?.addEventListener("click", () => mpScene?.joinQueue("tdm", false));
  btnCreatePrivate?.addEventListener("click", () => mpScene?.joinQueue("ffa", true));
  btnJoinCode?.addEventListener("click", () => {
    const code = inputRoomCode?.value.trim().toUpperCase() ?? "";
    if (code.length >= 4) {
      void tryLaunchOnline({ mode: "ffa", isPrivate: true, roomCode: code });
    }
  });
  btnCopyCode?.addEventListener("click", () => {
    if (!currentRoomCode) return;
    void copyText(currentRoomCode).then((ok) => {
      if (ok) flashCopied(btnCopyCode, "COPIED!", "COPY CODE");
    });
  });
  btnCopyInvite?.addEventListener("click", () => {
    if (!currentRoomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(currentRoomCode)}`;
    void copyText(url).then((ok) => {
      if (ok) flashCopied(btnCopyInvite, "LINK COPIED!", "COPY INVITE LINK");
    });
  });
  btnReady?.addEventListener("click", () => mpScene?.toggleReady());
  btnHostStart?.addEventListener("click", () => mpScene?.startMatchAsHost());
  btnRematch?.addEventListener("click", () => {
    resultsSequenceState = "idle";
    launchTransition.cancel();
    if (mpScene) mpScene.requestRematch();
    else if (soloScene) soloScene.requestRematch();
  });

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
      window.clearInterval(presenceTimer);
      window.removeEventListener("pagehide", onPageHide);
      unsubscribeSettings();
      unsubscribeLoadout();
      menuMusic.destroy();
      uiStingerAudio.destroy();
      bootSplash?.destroy();
      launchTransition.destroy();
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
