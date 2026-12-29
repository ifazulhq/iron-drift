import {
  ABILITY_CONFIGS,
  ARENA_CONFIGS,
  ARENA_CONSTANTS,
  ARENA_IDS,
  BODY_KIT_OPTIONS,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  LIMITED_TIME_EVENTS,
  MATCH_CONSTANTS,
  MODE_RULESETS,
  PAINT_OPTIONS,
  PHYSICS_CONSTANTS,
  PLAYER_TITLES,
  UNDERGLOW_OPTIONS,
  VEHICLE_IDS,
  WEAPON_CONFIGS,
  WHEEL_OPTIONS,
  getVehicleConfig,
  sampleReplayPoses,
  type ArenaId,
  type CosmeticOption,
  type GameMode,
  type LeaderboardScope,
  type VehicleLoadout,
  type WeaponId
} from "@iron-drift/shared";
import type { PlayerProfile, ProgressionData } from "../services/AuthService";
import type { SettingsService } from "../services/SettingsService";
import type {
  ActiveRoomDto,
  FriendsDataDto,
  LeaderboardDataDto,
  PartyDataDto,
  PlayerSearchResultDto,
  ReplayDetailDto,
  ReplaySummaryDto
} from "../services/SocialService";
import { bindSettingsGrid, buildSettingsGridHtml } from "./SettingsModal";
import { renderGoogleSignInButton } from "../auth/googleGsi";

export type MenuTab =
  | "home"
  | "play"
  | "garage"
  | "loadout"
  | "career"
  | "leaderboard"
  | "social"
  | "howto"
  | "settings";

export type GarageViewPreset = "hero" | "front" | "side" | "rear" | "interior" | "top";

export interface LaunchMatchOptions {
  mode: GameMode;
  arenaId?: ArenaId;
  isPrivate?: boolean;
  isRanked?: boolean;
  roomCode?: string;
  offlineAi?: boolean;
  targetPlayers?: number;
}

export interface MainMenuCallbacks {
  onLaunchMatch: (opts: LaunchMatchOptions) => void;
  onLaunchSpectate: (roomId: string, mode: GameMode) => void;
  onLaunchSolo: (arenaId?: ArenaId) => void;
  onCheckServerStatus?: () => Promise<boolean>;
  onUpdateLoadout: (patch: Partial<VehicleLoadout>) => void;
  onSelectGarageCamera?: (preset: GarageViewPreset) => void;
  onToggleExhaustPreview: (active: boolean) => void;
  onCloseSettings?: () => void;
  onSaveDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onSignInGoogle?: (credential: string) => Promise<{ ok: boolean; error?: string }>;
  onLogout?: () => Promise<void>;
  onSearchPlayers?: (query: string) => Promise<PlayerSearchResultDto[]>;
  onLoadLeaderboard: (scope: LeaderboardScope, page: number) => Promise<void>;
  onRefreshSocial: () => Promise<void>;
  onSendFriendRequest: (target: string) => Promise<{ ok: boolean; error?: string }>;
  onRespondFriendRequest: (friendshipId: string, action: "accept" | "decline") => Promise<{ ok: boolean; error?: string }>;
  onRemoveFriend: (playerId: string) => Promise<void>;
  onCreateParty: () => Promise<{ ok: boolean; error?: string }>;
  onJoinParty: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onLeaveParty: () => Promise<void>;
  onLoadReplayDetail: (matchUuid: string) => Promise<void>;
}

function renderSwatches<T extends string>(
  category: keyof Omit<VehicleLoadout, "vehicleId">,
  options: readonly CosmeticOption<T>[],
  selected: T
): string {
  return options
    .map(
      (opt) =>
        `<button type="button" class="swatch-btn${opt.id === selected ? " active" : ""}" data-cosmetic="${category}" data-value="${opt.id}" title="${opt.name}"><span class="swatch-dot" style="background:${opt.hex}"></span><span>${opt.name}</span></button>`
    )
    .join("");
}

function statBar(label: string, value: number, max: number, unit: string): string {
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  return `
    <div class="stat-bar-row">
      <span class="stat-label">${label}</span>
      <div class="stat-track"><div class="stat-fill" style="width:${pct}%"></div></div>
      <span class="stat-num">${value}${unit}</span>
    </div>`;
}

/**
 * Full cinematic main menu navigation shell rendered over the live 3D GarageScene.
 * Supports Home, Play, Garage, Loadout, Career, Leaderboard, Social, and Settings.
 */
export class MainMenu {
  private readonly root: HTMLDivElement;
  private readonly bodyEl: HTMLElement;
  private readonly navButtons: HTMLButtonElement[] = [];
  private readonly profileBadge: HTMLDivElement;
  private readonly musicBtn: HTMLButtonElement;
  private readonly unsubscribeMusicBtn: () => void;
  private readonly playPopupEl: HTMLDivElement;
  private readonly escHandler: (e: KeyboardEvent) => void;
  private playPopupCloseTimer: number | null = null;

  private activeTab: MenuTab = "home";
  private loadout: VehicleLoadout;
  private profile: PlayerProfile | null = null;
  private progression: ProgressionData | null = null;
  private leaderboard: LeaderboardDataDto | null = null;
  private leaderboardScope: LeaderboardScope = "season";
  private leaderboardPage = 1;
  private friendsData: FriendsDataDto | null = null;
  private partyData: PartyDataDto | null = null;
  private activeRooms: ActiveRoomDto[] = [];
  private replaysList: ReplaySummaryDto[] = [];
  private activeReplay: ReplayDetailDto | null = null;
  private searchResults: PlayerSearchResultDto[] = [];
  private searchQuery = "";
  private replayTimeSec = 0;
  private socialFeedback = "";
  private activeRoomCode = "";
  private authFeedback = "";
  private googleAuthReady = false;
  private socialPollTimer: number | null = null;
  private callsignModalEl: HTMLDivElement | null = null;
  private selectedArena: ArenaId = "foundry_pit";
  private playModeScope: "ai" | "online" = "ai";
  private privateMatchMode: GameMode = "ffa";
  private privateTargetPlayers = 6;
  private serverOnline: boolean | null = null;
  private offlineFallbackNotice: { mode: GameMode; arenaId: ArenaId; isRanked?: boolean; isPrivate?: boolean; roomCode?: string; message: string } | null = null;
  private exhaustPreview = false;
  private nameFeedback = "";
  private unsubscribeMenuSettings: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    initialLoadout: VehicleLoadout,
    private readonly settingsService: SettingsService,
    private readonly callbacks: MainMenuCallbacks
  ) {
    this.loadout = { ...initialLoadout };

    this.root = document.createElement("div");
    this.root.className = "main-menu-shell";
    this.root.id = "main-menu";

    const nav = document.createElement("header");
    nav.className = "menu-topnav";
    nav.innerHTML = `
      <div class="menu-brand" aria-label="IRON DRIFT">
        <svg class="menu-brand-emblem" viewBox="0 0 48 32" fill="none" aria-hidden="true">
          <polygon points="8,4 16,4 9,28 1,28" fill="#F7F9FC"/>
          <path d="M20 4h14c7 0 10.5 4.8 8.6 12-1.8 7.2-7.8 12-14.8 12H13.8L20 4zm5.2 6.2-2.9 11.6h5.5c3.5 0 6.2-2.1 7.1-5.8.9-3.7-.7-5.8-4.2-5.8h-5.5z" fill="#FF1F38"/>
        </svg>
        <span class="menu-brand-stack">
          <span class="brand-iron">IRON</span>
          <span class="brand-drift">DRIFT</span>
        </span>
      </div>
      <nav class="menu-nav-tabs" aria-label="Main navigation">
        <button type="button" data-tab="home" class="active"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3l9-8z"/></svg><span>HOME</span></button>
        <button type="button" data-tab="loadout"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12,3 22,8.5 12,14 2,8.5"/><polyline points="2,13 12,18.5 22,13"/><polyline points="2,17.5 12,23 22,17.5"/></svg><span>LOADOUT</span></button>
        <button type="button" data-tab="leaderboard"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="12" width="4" height="9"/><rect x="10" y="5" width="4" height="16"/><rect x="17" y="9" width="4" height="12"/></svg><span>LEADERBOARD</span></button>
        <button type="button" data-tab="social"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M17.5 14a5 5 0 0 1 4.5 5"/></svg><span>SOCIAL</span><span class="nav-online-badge hidden" id="nav-social-online">0</span></button>
        <button type="button" data-tab="howto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 1.8"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/></svg><span>HOW TO PLAY</span></button>
        <button type="button" data-tab="settings" id="menu-btn-settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2 2-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21h-3v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1-2-2 .1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3v-3h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1 2-2 .1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3h3v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1 2 2-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21v3h-.2a1.6 1.6 0 0 0-1.4 2z"/></svg><span>SETTINGS</span></button>
      </nav>
      <button type="button" class="menu-music-btn" id="menu-btn-music" aria-pressed="true" title="Toggle Main Menu Rock Music">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18V5l12-2v13"/>
          <circle cx="6" cy="18" r="3"/>
          <circle cx="18" cy="16" r="3"/>
        </svg>
        <span id="menu-music-label">MUSIC ON</span>
      </button>
      <div class="menu-profile-badge" id="menu-profile-badge" role="button" tabindex="0" aria-label="Open Career Profile" title="Open Career &amp; Account">
        <div class="profile-badge-sheen" aria-hidden="true"></div>
        <div class="profile-hex-wrap">
          <div class="profile-hex-ring" aria-hidden="true"></div>
          <div class="profile-avatar" id="menu-profile-avatar" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="28" height="28" fill="none">
              <path d="M9 28c0-5 4-8 9-8s9 3 9 8" fill="#181c26" stroke="#ff243b" stroke-width="1.6"/>
              <path d="M11 16c0-4.4 3.1-7.5 7-7.5s7 3.1 7 7.5v3.5c0 2.8-2.6 4.5-7 4.5s-7-1.7-7-4.5V16z" fill="#e6ecf5" stroke="#181c26" stroke-width="1.4"/>
              <path d="M12.2 15.6c2.2-.8 9.4-.8 11.6 0l-.6 3.1c-2.2.7-8.2.7-10.4 0l-.6-3.1z" fill="#e6192e"/>
              <path d="M13.6 16.4c1.6-.4 4.2-.4 5.8 0" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.85"/>
            </svg>
          </div>
          <span class="profile-lvl-pip" id="menu-profile-lvl">1</span>
        </div>
        <div class="profile-text">
          <span class="profile-name" id="menu-profile-name">GUEST</span>
          <span class="profile-status" id="menu-profile-status"><span class="profile-dot"></span><span class="profile-tag">OFFLINE</span></span>
        </div>
        <span class="profile-chevron" aria-hidden="true">
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4,2 8,6 4,10"/></svg>
        </span>
      </div>
      <div class="topnav-slashes" aria-hidden="true"><i></i><i></i><i></i></div>
    `;
    this.root.appendChild(nav);

    const cornerStripes = document.createElement("div");
    cornerStripes.className = "hero-corner-stripes";
    cornerStripes.setAttribute("aria-hidden", "true");
    cornerStripes.innerHTML = `<span class="stripe-red-thin"></span><span class="stripe-dark"></span><span class="stripe-red-main"></span>`;
    this.root.appendChild(cornerStripes);

    this.bodyEl = document.createElement("main");
    this.bodyEl.className = "menu-body";
    this.root.appendChild(this.bodyEl);

    // Floating hovering Play / Deploy modal popup overlay (independent of topbar tabs)
    this.playPopupEl = document.createElement("div");
    this.playPopupEl.className = "play-popup-backdrop hidden";
    this.playPopupEl.id = "play-popup-overlay";
    this.playPopupEl.setAttribute("role", "dialog");
    this.playPopupEl.setAttribute("aria-modal", "true");
    this.playPopupEl.setAttribute("aria-label", "Deploy to Arena");
    this.playPopupEl.addEventListener("click", (e) => {
      if (e.target === this.playPopupEl) {
        this.closePlayPopup(false);
      }
    });
    this.root.appendChild(this.playPopupEl);

    this.escHandler = (e: KeyboardEvent): void => {
      if (e.key !== "Escape" || this.root.classList.contains("hidden")) return;
      if (!this.playPopupEl.classList.contains("hidden")) {
        e.stopPropagation();
        this.closePlayPopup(false);
      } else if (this.activeTab !== "home") {
        e.stopPropagation();
        this.setTab("home");
      }
    };
    window.addEventListener("keydown", this.escHandler);

    container.appendChild(this.root);

    this.profileBadge = nav.querySelector("#menu-profile-badge") as HTMLDivElement;
    this.profileBadge.addEventListener("click", () => {
      this.setTab(this.activeTab === "career" ? "home" : "career");
    });
    this.profileBadge.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.setTab(this.activeTab === "career" ? "home" : "career");
      }
    });
    this.musicBtn = nav.querySelector("#menu-btn-music") as HTMLButtonElement;
    const musicLabel = this.musicBtn.querySelector("#menu-music-label") as HTMLSpanElement;
    this.musicBtn.addEventListener("click", () => {
      this.settingsService.update({ menuMusicEnabled: !this.settingsService.settings.menuMusicEnabled });
    });
    this.unsubscribeMusicBtn = this.settingsService.subscribe((s) => {
      const active = s.menuMusicEnabled && !s.muted;
      this.musicBtn.classList.toggle("active", active);
      this.musicBtn.setAttribute("aria-pressed", String(s.menuMusicEnabled));
      musicLabel.textContent = s.muted ? "MUTED" : s.menuMusicEnabled ? "ROCK ON" : "MUSIC OFF";
    });
    this.navButtons.push(...Array.from(nav.querySelectorAll<HTMLButtonElement>("[data-tab]")));

    for (const btn of this.navButtons) {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab as MenuTab | undefined;
        if (tab) this.setTab(tab);
      });
    }

    this.render();
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle("hidden", !visible);
    if (!visible) {
      this.closePlayPopup(true);
    }
  }

  private openPlayPopup(): void {
    if (this.playPopupCloseTimer !== null) {
      window.clearTimeout(this.playPopupCloseTimer);
      this.playPopupCloseTimer = null;
    }
    this.callbacks.onCloseSettings?.();
    this.offlineFallbackNotice = null;
    this.renderPlayPopupContent();
    this.playPopupEl.classList.remove("hidden", "is-closing");
    // Reset & restart CSS entrance keyframes smoothly every time the popup opens.
    this.playPopupEl.classList.remove("is-open");
    void this.playPopupEl.offsetWidth;
    this.root.classList.add("play-popup-active");
    window.requestAnimationFrame(() => {
      this.playPopupEl.classList.add("is-open");
    });
    if (this.callbacks.onCheckServerStatus) {
      void this.callbacks.onCheckServerStatus().then((online) => {
        this.serverOnline = online;
        this.updateServerStatusIndicators();
      });
    }
  }

  private closePlayPopup(immediate = false): void {
    if (this.playPopupEl.classList.contains("hidden")) return;
    if (this.playPopupCloseTimer !== null) {
      window.clearTimeout(this.playPopupCloseTimer);
      this.playPopupCloseTimer = null;
    }
    this.root.classList.remove("play-popup-active");
    if (immediate) {
      this.playPopupEl.classList.remove("is-open", "is-closing");
      this.playPopupEl.classList.add("hidden");
      return;
    }
    this.playPopupEl.classList.remove("is-open");
    this.playPopupEl.classList.add("is-closing");
    this.playPopupCloseTimer = window.setTimeout(() => {
      this.playPopupCloseTimer = null;
      this.playPopupEl.classList.remove("is-closing");
      this.playPopupEl.classList.add("hidden");
    }, 280);
  }

  /**
   * Surfaces an inline server-offline fallback banner inside the Deploy popup
   * (e.g. when a player tries an online mode or invite link while port 2567 is down).
   */
  showOfflineFallback(notice: {
    mode: GameMode;
    arenaId: ArenaId;
    isRanked?: boolean;
    isPrivate?: boolean;
    roomCode?: string;
    message: string;
  }): void {
    this.serverOnline = false;
    this.selectedArena = notice.arenaId;
    this.offlineFallbackNotice = notice;
    this.playModeScope = "online";
    if (this.playPopupEl.classList.contains("hidden")) {
      this.callbacks.onCloseSettings?.();
      this.renderPlayPopupContent();
      this.playPopupEl.classList.remove("hidden", "is-closing");
      this.playPopupEl.classList.add("is-open");
      this.root.classList.add("play-popup-active");
    } else {
      this.renderPlayPopupContent();
    }
  }

  private updateServerStatusIndicators(): void {
    const badge = this.playPopupEl.querySelector("#deploy-server-status");
    if (!badge) return;
    if (this.serverOnline === true) {
      badge.className = "deploy-server-pill online";
      badge.innerHTML = `<span class="profile-dot"></span>SERVER ONLINE`;
    } else if (this.serverOnline === false) {
      badge.className = "deploy-server-pill offline";
      badge.innerHTML = `<span class="profile-dot"></span>SERVER OFFLINE`;
    } else {
      badge.className = "deploy-server-pill checking";
      badge.innerHTML = `<span class="profile-dot"></span>CHECKING...`;
    }
  }

  private renderPlayPopupContent(): void {
    const lte = LIMITED_TIME_EVENTS[0];
    const isAi = this.playModeScope === "ai";
    const statusCls =
      this.serverOnline === true ? "online" : this.serverOnline === false ? "offline" : "checking";
    const statusTxt =
      this.serverOnline === true ? "SERVER ONLINE" : this.serverOnline === false ? "SERVER OFFLINE" : "CHECKING...";
    const fb = this.offlineFallbackNotice;
    const fbHtml = fb
      ? `
        <div class="offline-fallback-banner popup-stagger" style="--stagger:0">
          <div>
            <strong>${fb.message}</strong>
            <span>Start the local server with <code>corepack pnpm dev</code> or deploy instantly offline against 5 AI drivers.</span>
          </div>
          <div class="inline-actions">
            <button type="button" id="fallback-retry" class="secondary-btn mini-btn">RETRY SERVER</button>
            <button type="button" id="fallback-play-ai" class="primary-btn mini-btn">PLAY VS AI OFFLINE</button>
          </div>
        </div>`
      : "";

    this.playPopupEl.innerHTML = `
      <div class="play-popup-card">
        <div class="play-popup-sheen" aria-hidden="true"></div>
        <div class="play-popup-header">
          <div>
            <div class="panel-title">DEPLOY TO ARENA</div>
            <div class="panel-sub">FULL 6-CAR COMBAT · 4 ARENAS · 5 MODES · VS AI OR ONLINE</div>
          </div>
          <div class="play-header-right">
            <span class="deploy-server-pill ${statusCls}" id="deploy-server-status"><span class="profile-dot"></span>${statusTxt}</span>
            <button type="button" id="play-popup-close" class="play-popup-close" aria-label="Close Deploy Popup" title="Close (Esc)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        </div>
        ${fbHtml}
        <div class="play-scope-toggle popup-stagger" style="--stagger:0" role="tablist" aria-label="Match type">
          <button type="button" class="scope-btn${isAi ? " active ai" : ""}" id="scope-ai">
            <strong>VS AI (OFFLINE)</strong>
            <span>INSTANT 6-CAR BATTLE · NO SERVER NEEDED</span>
          </button>
          <button type="button" class="scope-btn${!isAi ? " active online" : ""}" id="scope-online">
            <strong>ONLINE MULTIPLAYER</strong>
            <span>REAL PLAYERS · RANKED · PRIVATE CODES</span>
          </button>
        </div>
        ${lte ? `<div class="lte-banner popup-stagger" style="--stagger:0"><div class="lte-row"><div><strong>EVENT: ${lte.name}</strong><div>${lte.tagline} · ${lte.xpMultiplier}× XP · <span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div></div><button type="button" id="play-lte-btn" class="secondary-btn mini-btn">PLAY EVENT</button></div></div>` : ""}
        <div class="play-popup-section popup-stagger" style="--stagger:1">
          <div class="panel-label">SELECT ARENA MAP</div>
          <div class="play-arena-grid">
            ${ARENA_IDS.map((id) => {
              const a = ARENA_CONFIGS[id];
              return `<button type="button" class="play-arena-card${id === this.selectedArena ? " active" : ""}" data-select-arena="${id}"><strong>${a.name}</strong><span>${a.hazardName}</span></button>`;
            }).join("")}
          </div>
        </div>
        <div class="play-popup-section popup-stagger" style="--stagger:2">
          <div class="panel-label">GAME MODE (${isAi ? "YOU + 5 AI BOTS" : "UP TO 6 REAL PLAYERS"})</div>
          <div class="play-mode-grid">
            <button type="button" class="mode-card ranked" id="play-ranked">
              <div class="mode-name-row"><span class="mode-name">RANKED FFA</span><span class="mode-badge online">ONLINE ONLY</span></div>
              <div class="mode-desc">Competitive Elo/MMR · Iron to Apex tiers · Min 2 players · Season 0</div>
            </button>
            <button type="button" class="mode-card" id="play-ffa">
              <div class="mode-name-row"><span class="mode-name">${MODE_RULESETS.ffa.displayName}</span><span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div>
              <div class="mode-desc">${MODE_RULESETS.ffa.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-tdm">
              <div class="mode-name-row"><span class="mode-name">${MODE_RULESETS.tdm.displayName}</span><span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div>
              <div class="mode-desc">${MODE_RULESETS.tdm.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-core">
              <div class="mode-name-row"><span class="mode-name">${MODE_RULESETS.core_control.displayName}</span><span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div>
              <div class="mode-desc">${MODE_RULESETS.core_control.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-lcs">
              <div class="mode-name-row"><span class="mode-name">${MODE_RULESETS.last_car_standing.displayName}</span><span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div>
              <div class="mode-desc">${MODE_RULESETS.last_car_standing.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-chaos">
              <div class="mode-name-row"><span class="mode-name">${MODE_RULESETS.chaos_rush.displayName}</span><span class="mode-badge ${isAi ? "ai" : "online"}">${isAi ? "OFFLINE AI" : "ONLINE"}</span></div>
              <div class="mode-desc">${MODE_RULESETS.chaos_rush.description}</div>
            </button>
            <button type="button" class="mode-card solo play-mode-wide" id="play-solo">
              <div class="mode-name-row"><span class="mode-name">SOLO PRACTICE SANDBOX</span><span class="mode-badge ai">OFFLINE</span></div>
              <div class="mode-desc">Free-roam arena range · 2 stationary test rigs · Press F to trigger central hazard</div>
            </button>
          </div>
        </div>
        <div class="private-box popup-stagger" style="--stagger:3">
          <div class="panel-label">PRIVATE MATCH <span class="mode-badge online" style="margin-left:6px">ONLINE</span></div>
          <div class="private-row">
            <select id="private-mode-select" class="private-mode-select" aria-label="Private room mode">
              <option value="ffa"${this.privateMatchMode === "ffa" ? " selected" : ""}>FREE FOR ALL</option>
              <option value="tdm"${this.privateMatchMode === "tdm" ? " selected" : ""}>3V3 TDM</option>
              <option value="core_control"${this.privateMatchMode === "core_control" ? " selected" : ""}>CORE CONTROL</option>
              <option value="last_car_standing"${this.privateMatchMode === "last_car_standing" ? " selected" : ""}>LAST CAR STANDING</option>
              <option value="chaos_rush"${this.privateMatchMode === "chaos_rush" ? " selected" : ""}>CHAOS RUSH</option>
            </select>
            <select id="private-target-select" class="private-target-select" aria-label="Auto-start player count" title="Auto-start 10s countdown when lobby reaches this count">
              ${[2, 3, 4, 5, 6]
                .map(
                  (n) =>
                    `<option value="${n}"${this.privateTargetPlayers === n ? " selected" : ""}>START AT ${n}P</option>`
                )
                .join("")}
            </select>
            <button type="button" id="play-create-private" class="secondary-btn">CREATE ROOM</button>
            <input type="text" id="menu-join-code" maxlength="8" placeholder="ROOM CODE" />
            <button type="button" id="play-join-code" class="primary-btn">JOIN</button>
          </div>
        </div>
      </div>
    `;

    this.playPopupEl.querySelector("#play-popup-close")?.addEventListener("click", () => {
      this.closePlayPopup(false);
    });
    this.playPopupEl.querySelector("#scope-ai")?.addEventListener("click", () => {
      this.playModeScope = "ai";
      this.offlineFallbackNotice = null;
      this.renderPlayPopupContent();
    });
    this.playPopupEl.querySelector("#scope-online")?.addEventListener("click", () => {
      this.playModeScope = "online";
      this.renderPlayPopupContent();
      if (this.callbacks.onCheckServerStatus) {
        void this.callbacks.onCheckServerStatus().then((online) => {
          this.serverOnline = online;
          this.updateServerStatusIndicators();
        });
      }
    });
    this.playPopupEl.querySelector("#fallback-retry")?.addEventListener("click", () => {
      if (!fb || !this.callbacks.onCheckServerStatus) return;
      this.serverOnline = null;
      this.updateServerStatusIndicators();
      void this.callbacks.onCheckServerStatus().then((online) => {
        this.serverOnline = online;
        if (online) {
          this.offlineFallbackNotice = null;
          this.closePlayPopup(true);
          this.callbacks.onLaunchMatch({
            mode: fb.mode,
            arenaId: fb.arenaId,
            isRanked: fb.isRanked,
            isPrivate: fb.isPrivate,
            roomCode: fb.roomCode,
            offlineAi: false
          });
        } else {
          this.updateServerStatusIndicators();
        }
      });
    });
    this.playPopupEl.querySelector("#fallback-play-ai")?.addEventListener("click", () => {
      if (!fb) return;
      this.offlineFallbackNotice = null;
      this.closePlayPopup(true);
      this.callbacks.onLaunchMatch({
        mode: fb.mode,
        arenaId: fb.arenaId,
        offlineAi: true
      });
    });

    const modeSelect = this.playPopupEl.querySelector("#private-mode-select") as HTMLSelectElement | null;
    modeSelect?.addEventListener("change", () => {
      this.privateMatchMode = modeSelect.value as GameMode;
    });
    const targetSelect = this.playPopupEl.querySelector("#private-target-select") as HTMLSelectElement | null;
    targetSelect?.addEventListener("change", () => {
      const n = Number.parseInt(targetSelect.value, 10);
      if (Number.isInteger(n) && n >= 2 && n <= 6) this.privateTargetPlayers = n;
    });

    const arenaBtns = Array.from(
      this.playPopupEl.querySelectorAll<HTMLButtonElement>("[data-select-arena]")
    );
    for (const b of arenaBtns) {
      b.addEventListener("click", () => {
        const aid = b.dataset.selectArena as ArenaId | undefined;
        if (!aid) return;
        this.selectedArena = aid;
        for (const other of arenaBtns) {
          other.classList.toggle("active", other.dataset.selectArena === aid);
        }
      });
    }
    this.playPopupEl.querySelector("#play-lte-btn")?.addEventListener("click", () => {
      if (lte) {
        this.closePlayPopup(true);
        this.callbacks.onLaunchMatch({
          mode: lte.mode,
          arenaId: lte.arenaId,
          offlineAi: this.playModeScope === "ai"
        });
      }
    });
    const launch = (opts: LaunchMatchOptions): void => {
      this.offlineFallbackNotice = null;
      this.closePlayPopup(true);
      this.callbacks.onLaunchMatch(opts);
    };
    const aiFlag = this.playModeScope === "ai";
    this.playPopupEl.querySelector("#play-ranked")?.addEventListener("click", () => launch({ mode: "ffa", arenaId: this.selectedArena, isRanked: true, offlineAi: false }));
    this.playPopupEl.querySelector("#play-ffa")?.addEventListener("click", () => launch({ mode: "ffa", arenaId: this.selectedArena, offlineAi: aiFlag }));
    this.playPopupEl.querySelector("#play-tdm")?.addEventListener("click", () => launch({ mode: "tdm", arenaId: this.selectedArena, offlineAi: aiFlag }));
    this.playPopupEl.querySelector("#play-core")?.addEventListener("click", () => launch({ mode: "core_control", arenaId: this.selectedArena, offlineAi: aiFlag }));
    this.playPopupEl.querySelector("#play-lcs")?.addEventListener("click", () => launch({ mode: "last_car_standing", arenaId: this.selectedArena, offlineAi: aiFlag }));
    this.playPopupEl.querySelector("#play-chaos")?.addEventListener("click", () => launch({ mode: "chaos_rush", arenaId: this.selectedArena, offlineAi: aiFlag }));
    this.playPopupEl.querySelector("#play-solo")?.addEventListener("click", () => {
      this.closePlayPopup(true);
      this.callbacks.onLaunchSolo(this.selectedArena);
    });
    this.playPopupEl.querySelector("#play-create-private")?.addEventListener("click", () => launch({ mode: this.privateMatchMode, arenaId: this.selectedArena, isPrivate: true, offlineAi: false, targetPlayers: this.privateTargetPlayers }));
    this.playPopupEl.querySelector("#play-join-code")?.addEventListener("click", () => {
      const input = this.playPopupEl.querySelector("#menu-join-code") as HTMLInputElement | null;
      const code = input?.value.trim().toUpperCase() ?? "";
      if (code.length >= 4) {
        launch({ mode: this.privateMatchMode, arenaId: this.selectedArena, isPrivate: true, roomCode: code, offlineAi: false });
      }
    });
  }

  setTab(tab: MenuTab): void {
    // Play opens as an animated hovering popup over the current view rather than a topbar tab.
    if (tab === "play") {
      this.openPlayPopup();
      return;
    }
    this.closePlayPopup(true);
    // Always dismiss any external settings modal so only one view is visible at a time.
    this.callbacks.onCloseSettings?.();
    this.activeTab = tab;
    for (const btn of this.navButtons) {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    }
    this.profileBadge.classList.toggle("is-active", tab === "career");
    this.nameFeedback = "";
    this.socialFeedback = "";
    this.authFeedback = "";
    this.syncSocialPolling();
    this.render();
    if (tab === "leaderboard") {
      void this.callbacks.onLoadLeaderboard(this.leaderboardScope, this.leaderboardPage);
    } else if (tab === "social") {
      void this.callbacks.onRefreshSocial();
    }
  }

  private syncSocialPolling(): void {
    if (this.socialPollTimer !== null) {
      window.clearInterval(this.socialPollTimer);
      this.socialPollTimer = null;
    }
    if (this.activeTab === "social") {
      this.socialPollTimer = window.setInterval(() => {
        if (!this.root.classList.contains("hidden") && this.activeTab === "social") {
          void this.callbacks.onRefreshSocial();
        }
      }, 10_000);
    }
  }

  setGoogleAuthAvailable(enabled: boolean): void {
    this.googleAuthReady = enabled;
    if (this.activeTab === "career") {
      this.render();
    }
  }

  private openCallsignSetupModal(): void {
    if (!this.profile?.needsUsernameSetup) {
      this.callsignModalEl?.remove();
      this.callsignModalEl = null;
      return;
    }
    if (this.callsignModalEl) return;
    const modal = document.createElement("div");
    modal.className = "phase-overlay";
    modal.id = "callsign-modal";
    modal.innerHTML = `
      <div class="phase-card pause-card" role="dialog" aria-modal="true" aria-label="Choose your username">
        <div class="panel-title">CHOOSE YOUR CALLSIGN</div>
        <div class="panel-sub">PLAYER ID: <strong>${this.profile.publicPlayerId ?? this.profile.id}</strong></div>
        <p class="howto-note" style="margin:8px 0 12px">Pick a unique username (2–20 chars). Friends can search you by either your username or Player ID.</p>
        <div class="name-edit-row">
          <input type="text" id="callsign-input" maxlength="20" value="${this.profile.displayName}" placeholder="YOUR USERNAME" />
          <button type="button" id="callsign-save" class="primary-btn">SAVE</button>
        </div>
        <div class="feedback-note" id="callsign-feedback"></div>
      </div>
    `;
    this.root.appendChild(modal);
    this.callsignModalEl = modal;

    const feedbackEl = modal.querySelector("#callsign-feedback") as HTMLDivElement | null;
    modal.querySelector("#callsign-save")?.addEventListener("click", () => {
      const val = (modal.querySelector("#callsign-input") as HTMLInputElement | null)?.value ?? "";
      void this.callbacks.onSaveDisplayName(val).then((res) => {
        if (res.ok) {
          modal.remove();
          this.callsignModalEl = null;
        } else if (feedbackEl) {
          feedbackEl.textContent = res.error ?? "Unable to save username.";
        }
      });
    });
  }

  updateLoadout(loadout: VehicleLoadout): void {
    this.loadout = { ...loadout };
    if (this.activeTab === "garage" || this.activeTab === "loadout" || this.activeTab === "home") {
      this.render();
    }
  }

  updateProfile(profile: PlayerProfile | null): void {
    this.profile = profile;
    const nameEl = this.profileBadge.querySelector("#menu-profile-name");
    const statusEl = this.profileBadge.querySelector("#menu-profile-status");
    const avatarEl = this.profileBadge.querySelector("#menu-profile-avatar");
    const lvlEl = this.profileBadge.querySelector("#menu-profile-lvl");
    const defaultHelmetSvg = `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M9 28c0-5 4-8 9-8s9 3 9 8" fill="#181c26" stroke="#ff243b" stroke-width="1.6"/><path d="M11 16c0-4.4 3.1-7.5 7-7.5s7 3.1 7 7.5v3.5c0 2.8-2.6 4.5-7 4.5s-7-1.7-7-4.5V16z" fill="#e6ecf5" stroke="#181c26" stroke-width="1.4"/><path d="M12.2 15.6c2.2-.8 9.4-.8 11.6 0l-.6 3.1c-2.2.7-8.2.7-10.4 0l-.6-3.1z" fill="#e6192e"/><path d="M13.6 16.4c1.6-.4 4.2-.4 5.8 0" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.85"/></svg>`;
    if (profile) {
      if (nameEl) nameEl.textContent = profile.displayName;
      if (lvlEl) lvlEl.textContent = String(profile.accountLevel);
      if (avatarEl) {
        if (profile.avatarUrl && profile.avatarUrl.startsWith("https://")) {
          avatarEl.innerHTML = "";
          const img = document.createElement("img");
          img.src = profile.avatarUrl;
          img.alt = "";
          img.referrerPolicy = "no-referrer";
          img.className = "profile-avatar-img";
          avatarEl.appendChild(img);
        } else {
          avatarEl.innerHTML = defaultHelmetSvg;
        }
      }
      this.profileBadge.classList.toggle("is-google", profile.persistent && !profile.isGuest);
      this.profileBadge.classList.toggle("is-online", profile.persistent);
      this.profileBadge.title = profile.publicPlayerId
        ? `${profile.displayName} · ${profile.publicPlayerId} (Open Career)`
        : `${profile.displayName} (Open Career)`;
      if (statusEl) {
        statusEl.classList.toggle("online", profile.persistent);
        const tag = !profile.persistent ? "OFFLINE" : profile.isGuest ? "GUEST" : "GOOGLE";
        const idBit = profile.persistent && profile.publicPlayerId ? ` <span class="profile-id-chip">${profile.publicPlayerId}</span>` : "";
        statusEl.innerHTML = `<span class="profile-dot"></span><span class="profile-tag">${tag}</span>${idBit}`;
      }
      if (profile.needsUsernameSetup) {
        this.openCallsignSetupModal();
      }
    } else {
      this.profileBadge.classList.remove("is-google", "is-online");
      if (nameEl) nameEl.textContent = "GUEST";
      if (lvlEl) lvlEl.textContent = "1";
      if (avatarEl) avatarEl.innerHTML = defaultHelmetSvg;
      if (statusEl) {
        statusEl.classList.remove("online");
        statusEl.innerHTML = `<span class="profile-dot"></span><span class="profile-tag">OFFLINE</span>`;
      }
    }
    if (this.activeTab === "career" || this.activeTab === "social") {
      this.render();
    }
  }

  updateProgression(progression: ProgressionData | null): void {
    this.progression = progression;
    if (this.activeTab === "career") {
      this.render();
    }
  }

  updateLeaderboard(data: LeaderboardDataDto | null): void {
    this.leaderboard = data;
    if (this.activeTab === "leaderboard") {
      this.render();
    }
  }

  updateSocialState(
    friends: FriendsDataDto | null,
    party: PartyDataDto | null,
    rooms: ActiveRoomDto[],
    replays: ReplaySummaryDto[] = []
  ): void {
    this.friendsData = friends;
    this.partyData = party;
    this.activeRooms = rooms;
    this.replaysList = replays;
    const onlineCount = friends ? friends.friends.filter((f) => f.presence.online).length : 0;
    const onlineBadge = this.root.querySelector("#nav-social-online");
    if (onlineBadge) {
      onlineBadge.textContent = String(onlineCount);
      onlineBadge.classList.toggle("hidden", onlineCount <= 0);
    }
    if (this.activeTab === "social") {
      this.render();
    }
  }

  updateActiveReplay(detail: ReplayDetailDto | null): void {
    this.activeReplay = detail;
    this.replayTimeSec = 0;
    if (this.activeTab === "social") {
      this.render();
    }
  }

  setActiveRoomCode(code: string): void {
    this.activeRoomCode = code.trim().toUpperCase();
    if (this.activeTab === "social") {
      this.render();
    }
  }

  private drawReplayCanvas(canvas: HTMLCanvasElement, detail: ReplayDetailDto, timeSec: number): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#0c0e11";
    ctx.fillRect(0, 0, w, h);

    // Arena octagon outline
    ctx.strokeStyle = "rgba(232,117,50,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // Map [-70, 70] -> canvas
    const toX = (x: number) => w / 2 + (x / 72) * (w / 2 - 18);
    const toY = (z: number) => h / 2 + (z / 72) * (h / 2 - 18);

    const poses = sampleReplayPoses(detail.replay, timeSec);
    for (const p of poses) {
      const px = toX(p.x);
      const py = toY(p.z);
      ctx.fillStyle = p.alive ? "#39B9D8" : "#E44949";
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private attachPanelCloseButton(): void {
    const panel = this.bodyEl.querySelector<HTMLElement>(".menu-panel");
    if (!panel || panel.querySelector(".menu-panel-close")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "play-popup-close menu-panel-close";
    btn.setAttribute("aria-label", "Close panel");
    btn.title = "Close (Esc)";
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
    btn.addEventListener("click", () => this.setTab("home"));
    panel.prepend(btn);
  }

  private render(): void {
    this.renderPanelBody();
    this.attachPanelCloseButton();
  }

  private renderPanelBody(): void {
    // Clean up any active settings subscription before replacing body markup.
    this.unsubscribeMenuSettings?.();
    this.unsubscribeMenuSettings = null;

    const cfg = getVehicleConfig(this.loadout.vehicleId);
    const ability = ABILITY_CONFIGS[cfg.signatureAbility];

    if (this.activeTab === "settings") {
      this.bodyEl.innerHTML = `
        <section class="menu-panel settings-menu-panel" role="region" aria-label="Settings">
          <div class="panel-title">SETTINGS</div>
          <div class="panel-sub">CONTROLS · DISPLAY · AUDIO</div>
          ${buildSettingsGridHtml("menu-set")}
          <div class="lobby-actions">
            <button type="button" id="menu-settings-reset">DEFAULTS</button>
            <button type="button" id="menu-settings-close" class="primary-btn">DONE</button>
          </div>
        </section>
      `;
      this.unsubscribeMenuSettings = bindSettingsGrid(this.bodyEl, this.settingsService, "menu-set");
      this.bodyEl.querySelector("#menu-settings-reset")?.addEventListener("click", () => {
        this.settingsService.reset();
      });
      this.bodyEl.querySelector("#menu-settings-close")?.addEventListener("click", () => {
        this.setTab("home");
      });
      return;
    }

    if (this.activeTab === "home") {
      this.bodyEl.innerHTML = `
        <section class="menu-hero">
          <div class="hero-kicker"><span>THE FOUNDRY PIT</span><span class="kicker-slash">//</span><span>SEASON 0</span></div>
          <h1 class="hero-title" aria-label="IRON DRIFT">
            <span class="hero-word-iron">IRON</span>
            <span class="hero-word-drift">DRIFT</span>
          </h1>
          <p class="hero-tagline">SURVIVE. DESTROY. DOMINATE.</p>
          <div class="hero-active-rig"><span>ACTIVE CHASSIS:</span> <strong>${cfg.displayName}</strong> <span class="rig-slash">//</span> <span>${cfg.role.toUpperCase()}</span></div>
          <div class="hero-actions">
            <button type="button" id="hero-play" class="primary-btn hero-btn">
              <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>
              <span>PLAY NOW</span>
            </button>
            <button type="button" id="hero-garage" class="secondary-btn hero-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M9.5 17h5"/></svg>
              <span>GARAGE</span>
            </button>
            <button type="button" id="hero-solo" class="hero-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
              <span>SOLO PRACTICE</span>
            </button>
          </div>
          <div class="hero-hint">Drag to orbit camera · Scroll to zoom</div>
        </section>
      `;
      this.bodyEl.querySelector("#hero-play")?.addEventListener("click", () => this.openPlayPopup());
      this.bodyEl.querySelector("#hero-garage")?.addEventListener("click", () => this.setTab("garage"));
      this.bodyEl.querySelector("#hero-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo(this.selectedArena));
      return;
    }

    if (this.activeTab === "howto") {
      const weaponKeys = Object.keys(WEAPON_CONFIGS) as WeaponId[];
      const modeKeys = ["ffa", "tdm", "core_control", "last_car_standing", "chaos_rush"] as const;
      this.bodyEl.innerHTML = `
        <section class="menu-panel howto-panel">
          <div class="panel-title">HOW TO PLAY — COMPLETE GUIDE</div>
          <div class="panel-sub">EVERYTHING A NEW DRIVER NEEDS TO KNOW · SURVIVE. DESTROY. DOMINATE.</div>

          <div class="howto-grid">
            <div class="howto-card howto-wide">
              <div class="panel-label">1. QUICK START — VS AI (OFFLINE) VS ONLINE MULTIPLAYER</div>
              <p class="howto-text"><strong>IRON DRIFT</strong> is a high-speed 3D vehicular combat game across <strong>4 arenas</strong>, <strong>5 game modes</strong>, and <strong>7 vehicles</strong>. Click <strong>PLAY NOW</strong> on the Home screen to open the <strong>DEPLOY TO ARENA</strong> popup:</p>
              <ul class="howto-list" style="margin-top:6px">
                <li><strong>VS AI (OFFLINE) — Default, Works Anytime:</strong> Battle <strong>5 smart AI drivers</strong> in a full 6-car match across <em>Free For All</em>, <em>3v3 Team Deathmatch</em>, <em>Core Control</em>, <em>Last Car Standing</em>, <em>Chaos Rush</em>, and <em>Events</em> — <strong>no server required!</strong> AI drivers drift, boost, dodge walls/bunkers/furnace, grab pickups, shoot autocannons, fire rockets/mines/EMP, and trigger signature abilities.</li>
                <li><strong>ONLINE MULTIPLAYER:</strong> Switch the toggle at the top of the Deploy popup to <strong>ONLINE MULTIPLAYER</strong> for real-player matches, <strong>Ranked FFA</strong> (Elo/MMR — always online), and <strong>Private Rooms</strong>. A live badge shows <strong>SERVER ONLINE</strong> / <strong>SERVER OFFLINE</strong>.</li>
                <li><strong>Server Offline Protection:</strong> If you click an online mode while the multiplayer server is offline, the game never drops you onto a frozen car — instead an inline notice appears with <strong>PLAY VS AI OFFLINE</strong> (launches that exact mode &amp; map instantly against AI) or <strong>RETRY SERVER</strong>.</li>
                <li><strong>Solo Practice Sandbox:</strong> Free-roam arena firing range with 2 stationary test rigs, instant weapon testing, and <kbd>F</kbd> to trigger the central hazard immediately.</li>
                <li><strong>Launch Sequence:</strong> Every match starts with a rolling corrugated garage shutter emitting grinding sparks, followed by a floating 3D <strong>3 → 2 → 1 → BEGIN</strong> countdown.</li>
              </ul>
            </div>

            <div class="howto-card howto-wide">
              <div class="panel-label">2. PRIVATE ROOMS, ROOM CODES &amp; INVITE LINKS (PLAY WITH FRIENDS)</div>
              <ul class="howto-list">
                <li><strong>Host a Private Match:</strong> Open <strong>PLAY NOW</strong>, pick your <strong>Arena Map</strong>, pick your <strong>Mode</strong> in the <em>Private Match</em> dropdown (FFA, 3v3 TDM, Core Control, Last Car Standing, or Chaos Rush), and click <strong>CREATE ROOM</strong>.</li>
                <li><strong>Share Code or One-Click Link:</strong> Inside the waiting lobby you will see your 6-character <strong>Room Code</strong> (example: <code>IRON42</code>) plus <strong>COPY CODE</strong> and <strong>COPY INVITE LINK</strong> (<code>?join=CODE</code>).</li>
                <li><strong>Join From Any Map or Mode:</strong> Friends can either paste the code into <strong>ROOM CODE → JOIN</strong> or open the invite link directly in their browser — the server resolves the exact room automatically so everyone lands in the <strong>same arena &amp; mode</strong> (never an empty duplicate room!).</li>
                <li><strong>Start &amp; Hosting Note:</strong> Players click <strong>READY</strong> (auto-starts when all connected players are ready) or the host clicks <strong>START MATCH</strong>. When running locally, start both web and server with <code>corepack pnpm dev</code> (port <code>5173</code> + port <code>2567</code>). To invite friends over the open internet, deploy <code>apps/server</code> (via <code>Dockerfile.server</code>) and point <code>VITE_SERVER_WS_URL</code> / <code>VITE_SERVER_HTTP_URL</code> to it.</li>
              </ul>
            </div>

            <div class="howto-card">
              <div class="panel-label">3. CONTROLS — DESKTOP</div>
              <div class="howto-kv">
                <span><kbd>W</kbd>/<kbd>A</kbd>/<kbd>S</kbd>/<kbd>D</kbd></span><span>Accelerate / Steer / Brake &amp; Reverse</span>
                <span><kbd>SPACE</kbd></span><span>Drift (sharper turn + builds Boost)</span>
                <span><kbd>SHIFT</kbd></span><span>Boost (max speed + FOV surge)</span>
                <span><kbd>LMB</kbd> or <kbd>J</kbd></span><span>Fire Primary Autocannon (infinite ammo)</span>
                <span><kbd>RMB</kbd> or <kbd>E</kbd></span><span>Use Equipped Special Pickup Weapon</span>
                <span><kbd>Q</kbd></span><span>Activate Vehicle Signature Ability</span>
                <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd></span><span>Quick-swap Viper / Bruiser / Titan</span>
                <span><kbd>F</kbd></span><span>Trigger Furnace Hazard immediately (Solo Practice)</span>
                <span><kbd>M</kbd> / <kbd>ESC</kbd></span><span>Mute Audio / Pause Menu (Close Popups)</span>
                <span><kbd>TAB</kbd> / <kbd>←</kbd><kbd>→</kbd></span><span>Cycle target (Spectator Mode)</span>
              </div>
            </div>

            <div class="howto-card">
              <div class="panel-label">4. CONTROLS — MOBILE, AUDIO &amp; DRIVING</div>
              <ul class="howto-list">
                <li><strong>Mobile / Tablet (Landscape):</strong> Left half = <strong>floating thumb joystick</strong>; right half = multi-touch <strong>FIRE</strong>, <strong>SPEC</strong>, <strong>ABIL</strong>, <strong>BST</strong>, and <strong>DRFT</strong> buttons. Configure <em>Auto-Accelerate</em>, <em>Left-Handed Mirror</em>, sensitivity &amp; size in <strong>SETTINGS</strong>.</li>
                <li><strong>Menu Rock Music:</strong> Toggle the original looping hard-rock soundtrack with <strong>ROCK ON / MUSIC OFF</strong> in the top bar — it pauses automatically inside arenas and resumes in the menu.</li>
                <li><strong>Drift &amp; Boost:</strong> Hold <kbd>SPACE</kbd> above <strong>${PHYSICS_CONSTANTS.DRIFT_BOOST_MIN_SPEED} m/s</strong> to build <strong>+${PHYSICS_CONSTANTS.DRIFT_BOOST_GEN_PER_SEC} boost/sec</strong>. Hold <kbd>SHIFT</kbd> for <strong>${PHYSICS_CONSTANTS.BOOST_ACCEL_MULTIPLIER}×</strong> acceleration. East &amp; West glowing cyan pads grant <strong>+32 boost</strong> and a speed surge.</li>
                <li><strong>Ramming &amp; Solid Obstacles:</strong> Closing speed above <strong>${PHYSICS_CONSTANTS.RAM_MIN_CLOSING_SPEED} m/s</strong> deals bumper damage: <code>(speed - 10) × 1.8 × Ram Multiplier</code>. Walls, bunkers, ramp guardrails, Jersey barriers, oil drums, beacon posts, floodlights &amp; boulders all collide solidly.</li>
              </ul>
            </div>

            <div class="howto-card howto-wide">
              <div class="panel-label">5. ALL 7 VEHICLES &amp; SIGNATURE ABILITIES [<kbd>Q</kbd>]</div>
              <div class="howto-table-wrap">
                <table class="howto-table">
                  <thead>
                    <tr><th>Vehicle</th><th>Role</th><th>HP</th><th>Top / Boost</th><th>Ram</th><th>Ability [Q]</th></tr>
                  </thead>
                  <tbody>
                    ${VEHICLE_IDS.map((id) => {
                      const v = getVehicleConfig(id);
                      const ab = ABILITY_CONFIGS[v.signatureAbility];
                      return `<tr><td><strong>${v.displayName}</strong></td><td>${v.role}</td><td>${v.maxHp}</td><td>${v.topSpeed} / ${v.boostSpeed} m/s</td><td>${v.ramMultiplier}×</td><td>${ab.displayName} (${ab.cooldownSec}s cd)</td></tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="howto-card howto-wide">
              <div class="panel-label">6. WEAPONS &amp; ARENA PICKUPS (12s RESPAWN)</div>
              <div class="howto-table-wrap">
                <table class="howto-table">
                  <thead>
                    <tr><th>Weapon</th><th>Slot</th><th>Key Stats / Effect</th></tr>
                  </thead>
                  <tbody>
                    ${weaponKeys.map((wk) => {
                      const w = WEAPON_CONFIGS[wk];
                      const slot = wk === "autocannon" ? "Primary [LMB/J]" : "Pickup [RMB/E]";
                      const details: string[] = [];
                      if (w.damage > 0) details.push(`${w.damage} dmg`);
                      if (w.healAmount) details.push(`+${w.healAmount} HP + clears debuffs`);
                      if (w.splashRadius) details.push(`${w.splashRadius}m splash`);
                      if (w.radius) details.push(`${w.radius}m radius`);
                      if (w.slowFraction) details.push(`${Math.round(w.slowFraction * 100)}% slow`);
                      if (w.armTimeSec) details.push(`${w.armTimeSec}s arming`);
                      details.push(`${w.cooldownSec}s cd`);
                      return `<tr><td><strong>${w.displayName}</strong></td><td>${slot}</td><td>${details.join(" · ")}</td></tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>
              <p class="howto-note">Carry <strong>one special weapon</strong> at a time — grabbing a new pad replaces your slot and wraps your chassis in a color-matched <strong>power-up aura</strong>. Rockets &amp; landmines trigger multi-layer blasts, persistent scorch craters, concussion vibration, shrapnel, and progressive hood smoke (&lt;72% HP) / engine fire (&lt;42% HP). Pads respawn every <strong>${ARENA_CONSTANTS.PICKUP_RESPAWN_SECONDS}s</strong> (<strong>6s</strong> in Chaos Rush).</p>
            </div>

            <div class="howto-card howto-wide">
              <div class="panel-label">7. ALL 4 ARENAS &amp; CENTRAL HAZARDS</div>
              <div class="howto-arena-grid">
                ${ARENA_IDS.map((aid) => {
                  const a = ARENA_CONFIGS[aid];
                  return `<div class="howto-subcard"><strong>${a.name}</strong><div class="howto-note">${a.tagline}</div><div class="howto-note">Hazard: <strong>${a.hazardName}</strong> · ${a.hazardDps} DPS (${a.hazardActiveSec}s active / ${a.hazardCycleSec}s cycle) · Grip: ${Math.round(a.baseGripMultiplier * 100)}%</div></div>`;
                }).join("")}
              </div>
              <p class="howto-note">All arenas share <strong>4 access ramps</strong> up to the central elevated deck — watch for the flashing <strong>4-second warning</strong> and pulsing top-center pill before the hazard erupts!</p>
            </div>

            <div class="howto-card">
              <div class="panel-label">8. GAME MODES, OVERTIME &amp; RANKED</div>
              <ul class="howto-list">
                ${modeKeys.map((mk) => {
                  const m = MODE_RULESETS[mk];
                  return `<li><strong>${m.displayName}:</strong> ${m.description}</li>`;
                }).join("")}
                <li><strong>Overtime:</strong> Tied matches enter a <strong>${MATCH_CONSTANTS.OVERTIME_DURATION_SECONDS}s sudden-death Overtime</strong> — <strong>NO respawns</strong>!</li>
                <li><strong>Respawn:</strong> Normal deaths respawn after <strong>${MATCH_CONSTANTS.RESPAWN_DELAY_SECONDS}s</strong> with <strong>${MATCH_CONSTANTS.SPAWN_INVULNERABILITY_SECONDS}s</strong> spawn shield.</li>
                <li><strong>Ranked FFA:</strong> Server-authoritative Elo/MMR climbing from <em>Iron</em> to <em>Apex</em>.</li>
              </ul>
            </div>

            <div class="howto-card">
              <div class="panel-label">9. GARAGE, PROGRESSION, SOCIAL &amp; SETTINGS</div>
              <ul class="howto-list">
                <li><strong>Google Sign-In &amp; Player ID:</strong> Click your <strong>driver badge in the top-right corner</strong> to link Google, pick a unique username, keep your XP/stats/friends, and copy your <code>ID-XXXXXX</code> tag (or play instantly as a Guest).</li>
                <li><strong>Live Friends &amp; Chat:</strong> Search friends by username or <code>ID-XXXXXX</code> in <strong>SOCIAL</strong> (live online status refreshes automatically). Press <kbd>T</kbd>/<kbd>Enter</kbd> in multiplayer matches for live <strong>ALL/TEAM</strong> chat (driving keys lock while typing!).</li>
                <li><strong>Wait-in-Arena Lobby &amp; Overhead Names:</strong> Private rooms support <strong>START AT 2P..6P</strong> auto-start inside the live arena: <strong>GAME STARTS IN 10..4s → 3D 3 → 2 → 1 → BEGIN</strong>, with opponent usernames &amp; mini HP bars floating over cars (hidden while Phantom cloak is active).</li>
                <li><strong>Graphics Presets &amp; Cosmetics:</strong> Switch <strong>Low / Medium / High / Ultra</strong>, <strong>Show Player Names</strong>, and <strong>Mute Match Chat</strong> in <strong>SETTINGS</strong>. All Garage cosmetics remain 100% fair and visual-only.</li>
              </ul>
            </div>
          </div>

          <div class="garage-footer" style="margin-top:14px">
            <button type="button" id="howto-garage" class="secondary-btn">OPEN GARAGE</button>
            <button type="button" id="howto-solo" class="hero-btn">SOLO PRACTICE</button>
            <button type="button" id="howto-play" class="primary-btn">DEPLOY TO MATCH</button>
          </div>
        </section>
      `;
      this.bodyEl.querySelector("#howto-garage")?.addEventListener("click", () => this.setTab("garage"));
      this.bodyEl.querySelector("#howto-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo(this.selectedArena));
      this.bodyEl.querySelector("#howto-play")?.addEventListener("click", () => this.setTab("play"));
      return;
    }

    if (this.activeTab === "play") {
      this.activeTab = "home";
    }

    if (this.activeTab === "garage") {
      this.bodyEl.innerHTML = `
        <section class="menu-panel garage-panel">
          <div class="panel-title">GARAGE</div>
          <div class="panel-sub">${cfg.displayName} · ${cfg.role.toUpperCase()}</div>
          <div class="class-cards">
            ${VEHICLE_IDS.map((id) => {
              const v = getVehicleConfig(id);
              return `<button type="button" class="class-card${id === cfg.id ? " active" : ""}" data-select-class="${id}"><strong>${v.displayName}</strong><span>${v.maxHp} HP</span></button>`;
            }).join("")}
          </div>
          <div class="stats-box">
            ${statBar("HULL HP", cfg.maxHp, 200, "")}
            ${statBar("TOP SPEED", cfg.topSpeed, 40, " m/s")}
            ${statBar("BOOST", cfg.boostSpeed, 52, " m/s")}
            ${statBar("TURN RATE", cfg.turnRate, 3.2, " rad/s")}
            ${statBar("RAM MULT", cfg.ramMultiplier, 1.8, "x")}
          </div>
          <div class="cosmetic-group"><div class="panel-label">PAINT</div><div class="swatch-grid">${renderSwatches("paint", PAINT_OPTIONS, this.loadout.paint)}</div></div>
          <div class="cosmetic-group"><div class="panel-label">WHEELS</div><div class="swatch-grid">${renderSwatches("wheels", WHEEL_OPTIONS, this.loadout.wheels)}</div></div>
          <div class="cosmetic-group"><div class="panel-label">DECALS</div><div class="swatch-grid">${renderSwatches("decal", DECAL_OPTIONS, this.loadout.decal)}</div></div>
          <div class="cosmetic-group"><div class="panel-label">BODY KIT</div><div class="swatch-grid">${renderSwatches("bodyKit", BODY_KIT_OPTIONS, this.loadout.bodyKit)}</div></div>
          <div class="cosmetic-group"><div class="panel-label">UNDERGLOW</div><div class="swatch-grid">${renderSwatches("underglow", UNDERGLOW_OPTIONS, this.loadout.underglow)}</div></div>
          <div class="cosmetic-group"><div class="panel-label">EXHAUST</div><div class="swatch-grid">${renderSwatches("exhaust", EXHAUST_OPTIONS, this.loadout.exhaust)}</div></div>
          <div class="cosmetic-group">
            <div class="panel-label">CAMERA VIEW</div>
            <div class="cam-preset-row">
              <button type="button" class="mini-btn" data-cam-preset="hero">3/4</button>
              <button type="button" class="mini-btn" data-cam-preset="front">FRONT</button>
              <button type="button" class="mini-btn" data-cam-preset="side">SIDE</button>
              <button type="button" class="mini-btn" data-cam-preset="rear">REAR</button>
              <button type="button" class="mini-btn" data-cam-preset="interior">CABIN</button>
              <button type="button" class="mini-btn" data-cam-preset="top">TOP</button>
            </div>
          </div>
          <div class="garage-footer">
            <button type="button" id="btn-exhaust-preview" class="${this.exhaustPreview ? "active" : ""}">${this.exhaustPreview ? "STOP FLAME PREVIEW" : "PREVIEW EXHAUST"}</button>
            <button type="button" id="garage-deploy" class="primary-btn">DEPLOY</button>
          </div>
          <div class="empty-note" style="margin-top:8px;font-size:10px;opacity:0.75">Vehicle base models: vinish.dev (CC BY 4.0) &middot; PBR &amp; IBL: Poly Haven (CC0)</div>
        </section>
      `;

      for (const b of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-cam-preset]")) {
        b.addEventListener("click", () => {
          const p = b.dataset.camPreset as GarageViewPreset | undefined;
          if (p) this.callbacks.onSelectGarageCamera?.(p);
        });
      }

      for (const b of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-select-class]")) {
        b.addEventListener("click", () => {
          const id = b.dataset.selectClass as VehicleLoadout["vehicleId"] | undefined;
          if (id) this.callbacks.onUpdateLoadout({ vehicleId: id });
        });
      }
      for (const b of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-cosmetic]")) {
        b.addEventListener("click", () => {
          const key = b.dataset.cosmetic as keyof Omit<VehicleLoadout, "vehicleId"> | undefined;
          const val = b.dataset.value;
          if (key && val) {
            this.callbacks.onUpdateLoadout({ [key]: val } as Partial<VehicleLoadout>);
          }
        });
      }
      this.bodyEl.querySelector("#btn-exhaust-preview")?.addEventListener("click", () => {
        this.exhaustPreview = !this.exhaustPreview;
        this.callbacks.onToggleExhaustPreview(this.exhaustPreview);
        this.render();
      });
      this.bodyEl.querySelector("#garage-deploy")?.addEventListener("click", () => this.setTab("play"));
      return;
    }

    if (this.activeTab === "loadout") {
      this.bodyEl.innerHTML = `
        <section class="menu-panel">
          <div class="panel-title">LOADOUT</div>
          <div class="panel-sub">${cfg.displayName} · COSMETICS PROVIDE ZERO COMPETITIVE ADVANTAGE</div>
          <div class="loadout-card">
            <div class="panel-label">SIGNATURE ABILITY [Q]</div>
            <div class="loadout-name">${ability.displayName}</div>
            <div class="loadout-meta">Cooldown: ${ability.cooldownSec}s · Duration: ${ability.durationSec}s</div>
          </div>
          <div class="loadout-card">
            <div class="panel-label">PRIMARY WEAPON [LMB / J]</div>
            <div class="loadout-name">AUTOCANNON</div>
            <div class="loadout-meta">Infinite ammo · 5 rounds/sec · 6 damage/hit</div>
          </div>
          <div class="loadout-card">
            <div class="panel-label">ARENA PICKUP POOL [RMB / E]</div>
            <div class="loadout-meta">Homing Rocket (45 dmg) · Proximity Mine (55 dmg) · EMP (20 dmg + 40% slow) · Nano-Repair (+50 HP)</div>
          </div>
          <div class="loadout-card">
            <div class="panel-label">EQUIPPED COSMETICS</div>
            <div class="loadout-meta">Paint: ${this.loadout.paint} · Wheels: ${this.loadout.wheels} · Decal: ${this.loadout.decal} · Kit: ${this.loadout.bodyKit} · Glow: ${this.loadout.underglow} · Exhaust: ${this.loadout.exhaust}</div>
          </div>
          <div class="garage-footer">
            <button type="button" id="loadout-edit" class="secondary-btn">CUSTOMIZE</button>
            <button type="button" id="loadout-play" class="primary-btn">PLAY</button>
          </div>
        </section>
      `;
      this.bodyEl.querySelector("#loadout-edit")?.addEventListener("click", () => this.setTab("garage"));
      this.bodyEl.querySelector("#loadout-play")?.addEventListener("click", () => this.setTab("play"));
      return;
    }

    if (this.activeTab === "career") {
      const p = this.profile;
      const st = p?.stats;
      const prog = this.progression;
      const matchesHtml =
        p && p.recentMatches.length > 0
          ? p.recentMatches
              .map(
                (m) =>
                  `<div class="result-row"><span>${m.mode.toUpperCase()} · #${m.placement} (${m.won ? "WIN" : "LOSS"})</span><span>${m.score} pts · ${m.kills}/${m.deaths}/${m.assists}</span></div>`
              )
              .join("")
          : `<div class="empty-note">${p?.persistent ? "No completed matches recorded yet. Play a match to populate history." : "Database offline — connect PostgreSQL &amp; server to persist career stats."}</div>`;

      const progHtml = prog
        ? `
          <div class="loadout-card">
            <div class="panel-label">ACCOUNT LEVEL ${prog.accountLevel.level} (${prog.accountLevel.xpIntoLevel}/${prog.accountLevel.xpForNextLevel} XP)</div>
            <div class="stat-track"><div class="stat-fill" style="width:${prog.accountLevel.progressPct}%"></div></div>
          </div>
          <div class="panel-label" style="margin-top:10px">VEHICLE MASTERY</div>
          <div class="stats-box">
            ${prog.mastery
              .map((m) =>
                statBar(
                  `${m.displayName} LVL ${m.progress.level}`,
                  m.progress.xpIntoLevel,
                  m.progress.xpForNextLevel,
                  " XP"
                )
              )
              .join("")}
          </div>
          <div class="panel-label" style="margin-top:10px">${prog.season.name}</div>
          <div class="results-table">
            ${prog.season.challenges
              .map(
                (c) =>
                  `<div class="result-row"><span>${c.completed ? "✓ " : ""}${c.title}</span><span>${c.progress}/${c.target} (+${c.xpReward} XP)</span></div>`
              )
              .join("")}
          </div>
          <div class="panel-label" style="margin-top:10px">EXCLUSIVE TITLES</div>
          <div class="results-table">
            ${PLAYER_TITLES.map(
              (t) => `<div class="result-row"><span>${t.label}</span><span>${t.requirement}</span></div>`
            ).join("")}
          </div>
          <div class="panel-label" style="margin-top:10px">ACHIEVEMENTS (${prog.achievements.filter((a) => a.unlocked).length}/${prog.achievements.length}) · INVENTORY: ${prog.ownedCosmetics.length}</div>
          <div class="results-table">
            ${prog.achievements
              .map(
                (a) =>
                  `<div class="result-row${a.unlocked ? " ready" : ""}"><span>${a.unlocked ? "★ " : ""}${a.title}</span><span>${a.progress}/${a.target} (+${a.xpReward} XP)</span></div>`
              )
              .join("")}
          </div>
        `
        : "";

      const displayPlayerId = p?.publicPlayerId ?? (p?.id ? p.id : "OFFLINE");
      const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? "";
      this.bodyEl.innerHTML = `
        <section class="menu-panel career-panel" role="region" aria-label="Career Profile">
          <div class="panel-title">CAREER PROFILE</div>
          <div class="panel-sub">${p?.persistent ? (p.isGuest ? "PERSISTENT GUEST ACCOUNT" : "VERIFIED GOOGLE ACCOUNT") : "EPHEMERAL LOCAL SESSION"}</div>
          <div class="loadout-card auth-card">
            <div class="auth-card-row">
              <div>
                <div class="panel-label">PLAYER ID</div>
                <strong class="player-id-text">${displayPlayerId}</strong>
              </div>
              <button type="button" id="career-copy-id" class="secondary-btn mini-btn"${p?.persistent ? "" : " disabled"}>COPY ID</button>
            </div>
            ${
              p && !p.isGuest
                ? `<div class="auth-card-row" style="margin-top:10px"><span class="google-linked-pill">GOOGLE LINKED</span><button type="button" id="career-logout" class="mini-btn google-signout-btn">SIGN OUT</button></div>`
                : `<div class="google-auth-frame" style="margin-top:10px">
                     <div class="google-auth-kicker"><span>//</span> SAVE XP, RANK &amp; FRIENDS</div>
                     <div id="google-signin-mount" class="google-signin-mount"></div>
                   </div>${
                    !this.googleAuthReady || !googleClientId
                      ? `<div class="empty-note" style="margin-top:6px">Add <code>GOOGLE_CLIENT_ID</code> &amp; <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env</code> (see <code>.env.example</code>) to activate Google Sign-In.</div>`
                      : ""
                  }`
            }
            ${this.authFeedback ? `<div class="feedback-note">${this.authFeedback}</div>` : ""}
          </div>
          <div class="name-edit-row" style="margin-top:10px">
            <input type="text" id="career-name-input" maxlength="20" value="${p?.displayName ?? "GUEST"}" aria-label="Display name" />
            <button type="button" id="career-save-name" class="primary-btn">SAVE</button>
          </div>
          ${this.nameFeedback ? `<div class="feedback-note">${this.nameFeedback}</div>` : ""}
          <div class="career-stats-grid">
            <div class="kpi"><strong>${st?.totalMatches ?? 0}</strong><span>MATCHES</span></div>
            <div class="kpi"><strong>${st?.wins ?? 0}</strong><span>WINS</span></div>
            <div class="kpi"><strong>${st?.winRate ?? 0}%</strong><span>WIN RATE</span></div>
            <div class="kpi"><strong>${st?.kills ?? 0}</strong><span>KILLS</span></div>
            <div class="kpi"><strong>${st?.deaths ?? 0}</strong><span>DEATHS</span></div>
            <div class="kpi"><strong>${st?.assists ?? 0}</strong><span>ASSISTS</span></div>
          </div>
          ${progHtml}
          <div class="panel-label" style="margin-top:14px">RECENT MATCHES</div>
          <div class="results-table">${matchesHtml}</div>
        </section>
      `;

      const gMount = this.bodyEl.querySelector("#google-signin-mount") as HTMLElement | null;
      if (gMount && this.googleAuthReady && googleClientId && this.callbacks.onSignInGoogle) {
        void renderGoogleSignInButton(gMount, googleClientId, (cred) => {
          void this.callbacks.onSignInGoogle?.(cred).then((res) => {
            this.authFeedback = res.ok ? "Signed in with Google!" : res.error ?? "Google sign-in failed.";
            this.render();
          });
        });
      }
      this.bodyEl.querySelector("#career-copy-id")?.addEventListener("click", () => {
        if (p?.persistent) {
          void navigator.clipboard?.writeText(displayPlayerId).then(() => {
            this.authFeedback = `Copied ${displayPlayerId}`;
            this.render();
          });
        }
      });
      this.bodyEl.querySelector("#career-logout")?.addEventListener("click", () => {
        void this.callbacks.onLogout?.();
      });

      this.bodyEl.querySelector("#career-save-name")?.addEventListener("click", () => {
        const input = this.bodyEl.querySelector("#career-name-input") as HTMLInputElement | null;
        const val = input?.value ?? "";
        void this.callbacks.onSaveDisplayName(val).then((res) => {
          this.nameFeedback = res.ok ? "Display name saved." : res.error ?? "Unable to save.";
          this.render();
        });
      });
      return;
    }

    if (this.activeTab === "leaderboard") {
      const lb = this.leaderboard;
      const rowsHtml =
        lb && lb.entries.length > 0
          ? lb.entries
              .map(
                (e) => `
                  <div class="result-row lb-row">
                    <span><strong>#${e.rank}</strong> <span class="rank-pill tier-${e.rankInfo.tier.toLowerCase()}">${e.rankInfo.label}</span> ${e.displayName}</span>
                    <span><strong>${e.rating}</strong> MMR · ${e.wins}W / ${e.matches}M</span>
                  </div>`
              )
              .join("")
          : `<div class="empty-note">${lb ? "No ranked matches completed yet. Play Ranked FFA to claim the #1 spot." : "Leaderboard unavailable — ensure PostgreSQL &amp; server are running."}</div>`;

      this.bodyEl.innerHTML = `
        <section class="menu-panel menu-panel-wide">
          <div class="panel-title">LEADERBOARD</div>
          <div class="panel-sub">${lb?.seasonName ?? "SEASONAL &amp; GLOBAL RANKINGS"}</div>
          <div class="lb-toolbar">
            <div class="lb-tabs">
              <button type="button" id="lb-scope-season" class="${this.leaderboardScope === "season" ? "active" : ""}">SEASON 0</button>
              <button type="button" id="lb-scope-global" class="${this.leaderboardScope === "global" ? "active" : ""}">GLOBAL</button>
            </div>
            <button type="button" id="lb-refresh">REFRESH</button>
          </div>
          <div class="results-table">${rowsHtml}</div>
          <div class="lb-pager">
            <button type="button" id="lb-prev"${(lb?.page ?? 1) <= 1 ? " disabled" : ""}>PREV</button>
            <span>PAGE ${lb?.page ?? 1} / ${lb?.totalPages ?? 1} (${lb?.totalCount ?? 0} PLAYERS)</span>
            <button type="button" id="lb-next"${!lb || lb.page >= lb.totalPages ? " disabled" : ""}>NEXT</button>
          </div>
        </section>
      `;

      this.bodyEl.querySelector("#lb-scope-season")?.addEventListener("click", () => {
        this.leaderboardScope = "season";
        this.leaderboardPage = 1;
        void this.callbacks.onLoadLeaderboard("season", 1);
      });
      this.bodyEl.querySelector("#lb-scope-global")?.addEventListener("click", () => {
        this.leaderboardScope = "global";
        this.leaderboardPage = 1;
        void this.callbacks.onLoadLeaderboard("global", 1);
      });
      this.bodyEl.querySelector("#lb-refresh")?.addEventListener("click", () => {
        void this.callbacks.onLoadLeaderboard(this.leaderboardScope, this.leaderboardPage);
      });
      this.bodyEl.querySelector("#lb-prev")?.addEventListener("click", () => {
        if (this.leaderboardPage > 1) {
          this.leaderboardPage--;
          void this.callbacks.onLoadLeaderboard(this.leaderboardScope, this.leaderboardPage);
        }
      });
      this.bodyEl.querySelector("#lb-next")?.addEventListener("click", () => {
        if (lb && this.leaderboardPage < lb.totalPages) {
          this.leaderboardPage++;
          void this.callbacks.onLoadLeaderboard(this.leaderboardScope, this.leaderboardPage);
        }
      });
      return;
    }

    // Social: Party, Friends, Private Rooms & Live Match Spectator Browser
    const party = this.partyData;
    const friends = this.friendsData;

    const partyHtml = party
      ? `
        <div class="loadout-card">
          <div class="panel-label">SQUAD CODE: <strong style="color:var(--id-primary)">${party.code}</strong> (${party.members.length}/${party.maxSize})</div>
          <div class="results-table">
            ${party.members
              .map(
                (m) =>
                  `<div class="result-row"><span>${m.isHost ? "★ " : ""}${m.displayName} (LVL ${m.accountLevel})</span><span class="presence-tag ${m.presence.online ? "online" : ""}">${m.presence.activity.toUpperCase()}</span></div>`
              )
              .join("")}
          </div>
          <div class="private-row" style="margin-top:8px">
            <button type="button" id="party-deploy" class="primary-btn">DEPLOY PRIVATE</button>
            <button type="button" id="party-leave">LEAVE</button>
          </div>
        </div>
      `
      : `
        <div class="private-row">
          <button type="button" id="party-create" class="secondary-btn">CREATE PARTY</button>
          <input type="text" id="party-join-code" maxlength="6" placeholder="PARTY CODE" />
          <button type="button" id="party-join" class="primary-btn">JOIN</button>
        </div>
      `;

    const incomingHtml =
      friends && friends.incoming.length > 0
        ? `
          <div class="panel-label" style="margin-top:10px">INCOMING REQUESTS</div>
          <div class="results-table">
            ${friends.incoming
              .map(
                (r) => `
                  <div class="result-row">
                    <span>${r.displayName}</span>
                    <span class="inline-actions">
                      <button type="button" data-accept-friend="${r.friendshipId}" class="primary-btn mini-btn">ACCEPT</button>
                      <button type="button" data-decline-friend="${r.friendshipId}" class="mini-btn">DENY</button>
                    </span>
                  </div>`
              )
              .join("")}
          </div>`
        : "";

    const inviteCode = this.activeRoomCode || party?.code || "";
    const friendsHtml =
      friends && friends.friends.length > 0
        ? friends.friends
            .map(
              (f) => `
                <div class="result-row">
                  <span><span class="presence-dot ${f.presence.online ? "online" : ""}"></span>${f.displayName} <small>(${f.presence.activity.toUpperCase()})</small></span>
                  <span class="inline-actions">
                    ${
                      f.presence.online && inviteCode
                        ? `<button type="button" data-invite-friend="${inviteCode}" data-invite-name="${f.displayName.replace(/"/g, "&quot;")}" class="secondary-btn mini-btn">INVITE</button>`
                        : ""
                    }
                    <button type="button" data-remove-friend="${f.playerId}" class="mini-btn">REMOVE</button>
                  </span>
                </div>`
            )
            .join("")
        : `<div class="empty-note">${this.profile?.persistent ? "No friends added yet. Search by exact display name." : "Connect PostgreSQL &amp; server to persist friends."}</div>`;

    const roomsHtml =
      this.activeRooms.length > 0
        ? this.activeRooms
            .map(
              (r) => `
                <div class="result-row">
                  <span>${r.isRanked ? "RANKED " : ""}${r.mode.toUpperCase()} · ${r.phase} (${r.playerCount}/${r.maxPlayers})</span>
                  <button type="button" data-spectate-room="${r.roomId}" data-spectate-mode="${r.mode}" class="secondary-btn mini-btn"${r.spectatorCount >= 4 || r.locked ? " disabled" : ""}>${r.locked ? "FULL" : "SPECTATE"}</button>
                </div>`
            )
            .join("")
        : `<div class="empty-note">No live public matches active right now. Start one from PLAY.</div>`;

    this.bodyEl.innerHTML = `
      <section class="menu-panel menu-panel-wide">
        <div class="panel-title">SOCIAL &amp; COMPETITIVE</div>
        <div class="panel-sub">PARTIES (MAX 3) · FRIENDS · LIVE SPECTATOR BROWSER</div>
        ${this.socialFeedback ? `<div class="feedback-note">${this.socialFeedback}</div>` : ""}

        <div class="private-box">
          <div class="panel-label">PARTY SQUAD</div>
          ${partyHtml}
        </div>

        <div class="private-box">
          <div class="auth-card-row" style="margin-bottom:8px">
            <div class="panel-label" style="margin:0">FRIENDS &amp; INVITES · LIVE STATUS</div>
            ${
              this.profile?.persistent
                ? `<button type="button" id="social-copy-my-id" class="mini-btn">MY ID: ${this.profile.publicPlayerId ?? this.profile.id.slice(0, 10)}</button>`
                : ""
            }
          </div>
          <div class="private-row">
            <input type="text" id="friend-add-input" maxlength="24" value="${this.searchQuery.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}" placeholder="USERNAME OR ID-XXXXXX" />
            <button type="button" id="friend-search-btn" class="secondary-btn">SEARCH</button>
            <button type="button" id="friend-add-btn" class="primary-btn">ADD</button>
          </div>
          ${
            this.searchResults.length > 0
              ? `<div class="results-table" style="margin-top:6px">${this.searchResults
                  .map(
                    (sr) => `
                      <div class="result-row">
                        <span><span class="presence-dot ${sr.presence.online ? "online" : ""}"></span>${sr.displayName} <small>(${sr.publicPlayerId ?? "ID"}) · LVL ${sr.accountLevel}</small></span>
                        <button type="button" data-quick-add="${sr.publicPlayerId ?? sr.playerId}" class="primary-btn mini-btn">ADD</button>
                      </div>`
                  )
                  .join("")}</div>`
              : ""
          }
          ${incomingHtml}
          <div class="results-table" style="margin-top:8px">${friendsHtml}</div>
        </div>

        <div class="private-box">
          <div class="lb-toolbar">
            <div class="panel-label" style="margin:0">LIVE MATCHES (SPECTATE)</div>
            <button type="button" id="rooms-refresh" class="mini-btn">REFRESH</button>
          </div>
          <div class="results-table" style="margin-top:6px">${roomsHtml}</div>
        </div>

        <div class="private-box">
          <div class="panel-label">QUICK PRIVATE ROOM</div>
          <div class="private-row">
            <button type="button" id="social-create" class="secondary-btn">CREATE ROOM</button>
            <input type="text" id="social-join-code" maxlength="6" placeholder="CODE" />
            <button type="button" id="social-join" class="primary-btn">JOIN</button>
          </div>
        </div>

        <div class="private-box">
          <div class="panel-label">RECENT REPLAYS &amp; HIGHLIGHTS (${this.replaysList.length})</div>
          <div class="results-table">
            ${
              this.replaysList.length > 0
                ? this.replaysList
                    .map(
                      (rp) => `
                        <div class="result-row">
                          <span>${rp.mode.toUpperCase()} · ${rp.arenaId.toUpperCase()} (${Math.round(rp.durationSec)}s · ${rp.eventCount} events)</span>
                          <button type="button" data-load-replay="${rp.matchUuid}" class="secondary-btn mini-btn">VIEW</button>
                        </div>`
                    )
                    .join("")
                : `<div class="empty-note">Complete a multiplayer match to record a replay with highlight clips.</div>`
            }
          </div>
          ${
            this.activeReplay
              ? `
                <canvas id="replay-canvas" class="replay-canvas" width="520" height="180"></canvas>
                <input id="replay-scrubber" class="replay-scrubber" type="range" min="0" max="${Math.max(1, Math.round(this.activeReplay.replay.durationSec * 10))}" value="${Math.round(this.replayTimeSec * 10)}" />
                <div class="empty-note">Scrubbing ${this.replayTimeSec.toFixed(1)}s / ${this.activeReplay.replay.durationSec.toFixed(1)}s · Highlights: ${this.activeReplay.highlights.length}</div>
                <div class="inline-actions" style="margin-top:6px;flex-wrap:wrap">
                  ${this.activeReplay.highlights
                    .map(
                      (h) =>
                        `<button type="button" data-jump-sec="${h.startSec}" class="mini-btn">★ ${h.title} (${h.startSec.toFixed(1)}s)</button>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
      </section>
    `;

    const replayCanvas = this.bodyEl.querySelector("#replay-canvas") as HTMLCanvasElement | null;
    if (replayCanvas && this.activeReplay) {
      this.drawReplayCanvas(replayCanvas, this.activeReplay, this.replayTimeSec);
    }
    const scrubber = this.bodyEl.querySelector("#replay-scrubber") as HTMLInputElement | null;
    if (scrubber && this.activeReplay) {
      scrubber.addEventListener("input", () => {
        this.replayTimeSec = Number(scrubber.value) / 10;
        if (replayCanvas && this.activeReplay) {
          this.drawReplayCanvas(replayCanvas, this.activeReplay, this.replayTimeSec);
        }
      });
    }
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-load-replay]")) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.loadReplay;
        if (id) void this.callbacks.onLoadReplayDetail(id);
      });
    }
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-jump-sec]")) {
      btn.addEventListener("click", () => {
        const sec = Number(btn.dataset.jumpSec);
        if (Number.isFinite(sec) && this.activeReplay) {
          this.replayTimeSec = sec;
          this.render();
        }
      });
    }

    this.bodyEl.querySelector("#party-create")?.addEventListener("click", () => {
      void this.callbacks.onCreateParty().then((res) => {
        this.socialFeedback = res.ok ? "Party created." : res.error ?? "Unable to create party.";
        this.render();
      });
    });
    this.bodyEl.querySelector("#party-join")?.addEventListener("click", () => {
      const code = (this.bodyEl.querySelector("#party-join-code") as HTMLInputElement | null)?.value ?? "";
      void this.callbacks.onJoinParty(code).then((res) => {
        this.socialFeedback = res.ok ? "Joined party." : res.error ?? "Unable to join party.";
        this.render();
      });
    });
    this.bodyEl.querySelector("#party-leave")?.addEventListener("click", () => {
      void this.callbacks.onLeaveParty();
    });
    this.bodyEl.querySelector("#party-deploy")?.addEventListener("click", () => {
      if (party) {
        this.callbacks.onLaunchMatch({ mode: "tdm", isPrivate: true, roomCode: party.code });
      }
    });
    this.bodyEl.querySelector("#social-copy-my-id")?.addEventListener("click", () => {
      const idText = this.profile?.publicPlayerId ?? this.profile?.id ?? "";
      if (idText) {
        void navigator.clipboard?.writeText(idText).then(() => {
          this.socialFeedback = `Copied Player ID: ${idText}`;
          this.render();
        });
      }
    });
    this.bodyEl.querySelector("#friend-search-btn")?.addEventListener("click", () => {
      const target = (this.bodyEl.querySelector("#friend-add-input") as HTMLInputElement | null)?.value ?? "";
      this.searchQuery = target;
      if (!this.callbacks.onSearchPlayers) return;
      void this.callbacks.onSearchPlayers(target).then((res) => {
        this.searchResults = res;
        this.socialFeedback = res.length > 0 ? `Found ${res.length} player(s).` : "No matching players found.";
        this.render();
      });
    });
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-quick-add]")) {
      btn.addEventListener("click", () => {
        const target = btn.dataset.quickAdd;
        if (!target) return;
        void this.callbacks.onSendFriendRequest(target).then((res) => {
          this.socialFeedback = res.ok ? "Friend request sent!" : res.error ?? "Unable to add friend.";
          this.render();
        });
      });
    }
    this.bodyEl.querySelector("#friend-add-btn")?.addEventListener("click", () => {
      const target = (this.bodyEl.querySelector("#friend-add-input") as HTMLInputElement | null)?.value ?? "";
      this.searchQuery = target;
      void this.callbacks.onSendFriendRequest(target).then((res) => {
        this.socialFeedback = res.ok ? "Friend request sent." : res.error ?? "Unable to add friend.";
        this.render();
      });
    });
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-accept-friend]")) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.acceptFriend;
        if (id) void this.callbacks.onRespondFriendRequest(id, "accept");
      });
    }
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-decline-friend]")) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.declineFriend;
        if (id) void this.callbacks.onRespondFriendRequest(id, "decline");
      });
    }
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-invite-friend]")) {
      btn.addEventListener("click", () => {
        const code = btn.dataset.inviteFriend;
        const name = btn.dataset.inviteName ?? "friend";
        if (!code) return;
        const link = `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}`;
        void navigator.clipboard?.writeText(link).then(() => {
          this.socialFeedback = `Invite link (${code}) copied for ${name}!`;
          this.render();
        });
      });
    }
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-remove-friend]")) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.removeFriend;
        if (id) void this.callbacks.onRemoveFriend(id);
      });
    }
    this.bodyEl.querySelector("#rooms-refresh")?.addEventListener("click", () => {
      void this.callbacks.onRefreshSocial();
    });
    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-spectate-room]")) {
      btn.addEventListener("click", () => {
        const roomId = btn.dataset.spectateRoom;
        const mode: GameMode = btn.dataset.spectateMode === "tdm" ? "tdm" : "ffa";
        if (roomId) this.callbacks.onLaunchSpectate(roomId, mode);
      });
    }
    this.bodyEl.querySelector("#social-create")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa", isPrivate: true }));
    this.bodyEl.querySelector("#social-join")?.addEventListener("click", () => {
      const input = this.bodyEl.querySelector("#social-join-code") as HTMLInputElement | null;
      const code = input?.value.trim().toUpperCase() ?? "";
      if (code.length >= 4) {
        this.callbacks.onLaunchMatch({ mode: "ffa", isPrivate: true, roomCode: code });
      }
    });
  }

  destroy(): void {
    window.removeEventListener("keydown", this.escHandler);
    if (this.socialPollTimer !== null) {
      window.clearInterval(this.socialPollTimer);
      this.socialPollTimer = null;
    }
    if (this.playPopupCloseTimer !== null) {
      window.clearTimeout(this.playPopupCloseTimer);
      this.playPopupCloseTimer = null;
    }
    this.callsignModalEl?.remove();
    this.unsubscribeMusicBtn();
    this.unsubscribeMenuSettings?.();
    this.unsubscribeMenuSettings = null;
    this.root.remove();
  }
}
