import {
  ABILITY_CONFIGS,
  ARENA_CONFIGS,
  ARENA_IDS,
  BODY_KIT_OPTIONS,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  LIMITED_TIME_EVENTS,
  MODE_RULESETS,
  PAINT_OPTIONS,
  PLAYER_TITLES,
  UNDERGLOW_OPTIONS,
  VEHICLE_IDS,
  WHEEL_OPTIONS,
  getVehicleConfig,
  sampleReplayPoses,
  type ArenaId,
  type CosmeticOption,
  type GameMode,
  type LeaderboardScope,
  type VehicleLoadout
} from "@iron-drift/shared";
import type { PlayerProfile, ProgressionData } from "../services/AuthService";
import type {
  ActiveRoomDto,
  FriendsDataDto,
  LeaderboardDataDto,
  PartyDataDto,
  ReplayDetailDto,
  ReplaySummaryDto
} from "../services/SocialService";

export type MenuTab =
  | "home"
  | "play"
  | "garage"
  | "loadout"
  | "career"
  | "leaderboard"
  | "social";

export type GarageViewPreset = "hero" | "front" | "side" | "rear" | "interior" | "top";

export interface MainMenuCallbacks {
  onLaunchMatch: (opts: {
    mode: GameMode;
    arenaId?: ArenaId;
    isPrivate?: boolean;
    isRanked?: boolean;
    roomCode?: string;
  }) => void;
  onLaunchSpectate: (roomId: string, mode: GameMode) => void;
  onLaunchSolo: (arenaId?: ArenaId) => void;
  onUpdateLoadout: (patch: Partial<VehicleLoadout>) => void;
  onSelectGarageCamera?: (preset: GarageViewPreset) => void;
  onToggleExhaustPreview: (active: boolean) => void;
  onOpenSettings: () => void;
  onSaveDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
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
  private replayTimeSec = 0;
  private socialFeedback = "";
  private selectedArena: ArenaId = "foundry_pit";
  private exhaustPreview = false;
  private nameFeedback = "";

  constructor(
    container: HTMLElement,
    initialLoadout: VehicleLoadout,
    private readonly callbacks: MainMenuCallbacks
  ) {
    this.loadout = { ...initialLoadout };

    this.root = document.createElement("div");
    this.root.className = "main-menu-shell";
    this.root.id = "main-menu";

    const nav = document.createElement("header");
    nav.className = "menu-topnav";
    nav.innerHTML = `
      <div class="menu-brand">
        <span class="menu-brand-mark">IRON DRIFT</span>
      </div>
      <nav class="menu-nav-tabs" aria-label="Main navigation">
        <button type="button" data-tab="home" class="active">HOME</button>
        <button type="button" data-tab="play">PLAY</button>
        <button type="button" data-tab="garage">GARAGE</button>
        <button type="button" data-tab="loadout">LOADOUT</button>
        <button type="button" data-tab="career">CAREER</button>
        <button type="button" data-tab="leaderboard">LEADERBOARD</button>
        <button type="button" data-tab="social">SOCIAL</button>
        <button type="button" id="menu-btn-settings">SETTINGS</button>
      </nav>
      <div class="menu-profile-badge" id="menu-profile-badge">GUEST</div>
    `;
    this.root.appendChild(nav);

    this.bodyEl = document.createElement("main");
    this.bodyEl.className = "menu-body";
    this.root.appendChild(this.bodyEl);

    container.appendChild(this.root);

    this.profileBadge = nav.querySelector("#menu-profile-badge") as HTMLDivElement;
    this.navButtons.push(...Array.from(nav.querySelectorAll<HTMLButtonElement>("[data-tab]")));

    for (const btn of this.navButtons) {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab as MenuTab | undefined;
        if (tab) this.setTab(tab);
      });
    }

    nav.querySelector("#menu-btn-settings")?.addEventListener("click", () => {
      this.callbacks.onOpenSettings();
    });

    this.render();
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle("hidden", !visible);
  }

  setTab(tab: MenuTab): void {
    this.activeTab = tab;
    for (const btn of this.navButtons) {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    }
    this.nameFeedback = "";
    this.socialFeedback = "";
    this.render();
    if (tab === "leaderboard") {
      void this.callbacks.onLoadLeaderboard(this.leaderboardScope, this.leaderboardPage);
    } else if (tab === "social") {
      void this.callbacks.onRefreshSocial();
    }
  }

  updateLoadout(loadout: VehicleLoadout): void {
    this.loadout = { ...loadout };
    if (this.activeTab === "garage" || this.activeTab === "loadout" || this.activeTab === "home") {
      this.render();
    }
  }

  updateProfile(profile: PlayerProfile | null): void {
    this.profile = profile;
    if (profile) {
      const tag = profile.persistent ? `LVL ${profile.accountLevel}` : "OFFLINE";
      this.profileBadge.textContent = `${profile.displayName} · ${tag}`;
    } else {
      this.profileBadge.textContent = "GUEST";
    }
    if (this.activeTab === "career") {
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

  private render(): void {
    const cfg = getVehicleConfig(this.loadout.vehicleId);
    const ability = ABILITY_CONFIGS[cfg.signatureAbility];

    if (this.activeTab === "home") {
      this.bodyEl.innerHTML = `
        <section class="menu-hero">
          <div class="hero-kicker">THE FOUNDRY PIT · SEASON 0</div>
          <h1 class="hero-title">IRON DRIFT</h1>
          <p class="hero-tagline">SURVIVE. DESTROY. DOMINATE.</p>
          <div class="hero-active-rig">ACTIVE CHASSIS: <strong>${cfg.displayName}</strong> · ${cfg.role.toUpperCase()}</div>
          <div class="hero-actions">
            <button type="button" id="hero-play" class="primary-btn hero-btn">PLAY NOW</button>
            <button type="button" id="hero-garage" class="secondary-btn hero-btn">GARAGE</button>
            <button type="button" id="hero-solo" class="hero-btn">SOLO PRACTICE</button>
          </div>
          <div class="hero-hint">Drag to orbit camera · Scroll to zoom</div>
        </section>
      `;
      this.bodyEl.querySelector("#hero-play")?.addEventListener("click", () => this.setTab("play"));
      this.bodyEl.querySelector("#hero-garage")?.addEventListener("click", () => this.setTab("garage"));
      this.bodyEl.querySelector("#hero-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo(this.selectedArena));
      return;
    }

    if (this.activeTab === "play") {
      const lte = LIMITED_TIME_EVENTS[0];
      this.bodyEl.innerHTML = `
        <section class="menu-panel menu-panel-wide">
          <div class="panel-title">DEPLOY TO ARENA</div>
          <div class="panel-sub">REAL-TIME 6-PLAYER MULTIPLAYER · 4 ARENAS · 5 MODES</div>
          ${lte ? `<div class="lte-banner"><div class="lte-row"><div><strong>EVENT: ${lte.name}</strong><div>${lte.tagline} · ${lte.xpMultiplier}× XP</div></div><button type="button" id="play-lte-btn" class="secondary-btn mini-btn">PLAY EVENT</button></div></div>` : ""}
          <div class="panel-label" style="margin-top:10px">ARENA MAP</div>
          <div class="class-cards" style="grid-template-columns:repeat(4,1fr);margin-top:4px">
            ${ARENA_IDS.map((id) => {
              const a = ARENA_CONFIGS[id];
              return `<button type="button" class="class-card${id === this.selectedArena ? " active" : ""}" data-select-arena="${id}"><strong>${a.name}</strong><span>${a.hazardName}</span></button>`;
            }).join("")}
          </div>
          <div class="mode-grid">
            <button type="button" class="mode-card ranked" id="play-ranked">
              <div class="mode-name">RANKED FFA</div>
              <div class="mode-desc">Competitive Elo/MMR · Iron to Apex tiers · Min 2 players · Season 0</div>
            </button>
            <button type="button" class="mode-card" id="play-ffa">
              <div class="mode-name">${MODE_RULESETS.ffa.displayName}</div>
              <div class="mode-desc">${MODE_RULESETS.ffa.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-tdm">
              <div class="mode-name">${MODE_RULESETS.tdm.displayName}</div>
              <div class="mode-desc">${MODE_RULESETS.tdm.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-core">
              <div class="mode-name">${MODE_RULESETS.core_control.displayName}</div>
              <div class="mode-desc">${MODE_RULESETS.core_control.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-lcs">
              <div class="mode-name">${MODE_RULESETS.last_car_standing.displayName}</div>
              <div class="mode-desc">${MODE_RULESETS.last_car_standing.description}</div>
            </button>
            <button type="button" class="mode-card" id="play-chaos">
              <div class="mode-name">${MODE_RULESETS.chaos_rush.displayName}</div>
              <div class="mode-desc">${MODE_RULESETS.chaos_rush.description}</div>
            </button>
            <button type="button" class="mode-card solo" id="play-solo">
              <div class="mode-name">SOLO PRACTICE</div>
              <div class="mode-desc">Offline Foundry Pit · Test driving, drift, weapons &amp; furnace</div>
            </button>
          </div>
          <div class="private-box">
            <div class="panel-label">PRIVATE MATCH</div>
            <div class="private-row">
              <button type="button" id="play-create-private" class="secondary-btn">CREATE ROOM</button>
              <input type="text" id="menu-join-code" maxlength="6" placeholder="ROOM CODE" />
              <button type="button" id="play-join-code" class="primary-btn">JOIN</button>
            </div>
          </div>
        </section>
      `;
      for (const b of this.bodyEl.querySelectorAll<HTMLButtonElement>("[data-select-arena]")) {
        b.addEventListener("click", () => {
          const aid = b.dataset.selectArena as ArenaId | undefined;
          if (aid) {
            this.selectedArena = aid;
            this.render();
          }
        });
      }
      this.bodyEl.querySelector("#play-lte-btn")?.addEventListener("click", () => {
        if (lte) {
          this.callbacks.onLaunchMatch({ mode: lte.mode, arenaId: lte.arenaId });
        }
      });
      this.bodyEl.querySelector("#play-ranked")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa", arenaId: this.selectedArena, isRanked: true }));
      this.bodyEl.querySelector("#play-ffa")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa", arenaId: this.selectedArena }));
      this.bodyEl.querySelector("#play-tdm")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "tdm", arenaId: this.selectedArena }));
      this.bodyEl.querySelector("#play-core")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "core_control", arenaId: this.selectedArena }));
      this.bodyEl.querySelector("#play-lcs")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "last_car_standing", arenaId: this.selectedArena }));
      this.bodyEl.querySelector("#play-chaos")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "chaos_rush", arenaId: this.selectedArena }));
      this.bodyEl.querySelector("#play-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo(this.selectedArena));
      this.bodyEl.querySelector("#play-create-private")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa", arenaId: this.selectedArena, isPrivate: true }));
      this.bodyEl.querySelector("#play-join-code")?.addEventListener("click", () => {
        const input = this.bodyEl.querySelector("#menu-join-code") as HTMLInputElement | null;
        const code = input?.value.trim().toUpperCase() ?? "";
        if (code.length >= 4) {
          this.callbacks.onLaunchMatch({ mode: "ffa", arenaId: this.selectedArena, isPrivate: true, roomCode: code });
        }
      });
      return;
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

      this.bodyEl.innerHTML = `
        <section class="menu-panel">
          <div class="panel-title">CAREER PROFILE</div>
          <div class="panel-sub">${p?.persistent ? "PERSISTENT GUEST ACCOUNT" : "EPHEMERAL LOCAL SESSION"}</div>
          <div class="name-edit-row">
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

    const friendsHtml =
      friends && friends.friends.length > 0
        ? friends.friends
            .map(
              (f) => `
                <div class="result-row">
                  <span><span class="presence-dot ${f.presence.online ? "online" : ""}"></span>${f.displayName} <small>(${f.presence.activity.toUpperCase()})</small></span>
                  <button type="button" data-remove-friend="${f.playerId}" class="mini-btn">REMOVE</button>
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
          <div class="panel-label">FRIENDS &amp; INVITES</div>
          <div class="private-row">
            <input type="text" id="friend-add-input" maxlength="24" placeholder="PLAYER NAME OR ID" />
            <button type="button" id="friend-add-btn" class="primary-btn">ADD</button>
          </div>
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
    this.bodyEl.querySelector("#friend-add-btn")?.addEventListener("click", () => {
      const target = (this.bodyEl.querySelector("#friend-add-input") as HTMLInputElement | null)?.value ?? "";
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
    this.root.remove();
  }
}
