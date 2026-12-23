import {
  ABILITY_CONFIGS,
  BODY_KIT_OPTIONS,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  PAINT_OPTIONS,
  UNDERGLOW_OPTIONS,
  VEHICLE_IDS,
  WHEEL_OPTIONS,
  getVehicleConfig,
  type CosmeticOption,
  type GameMode,
  type VehicleLoadout
} from "@iron-drift/shared";
import type { PlayerProfile, ProgressionData } from "../services/AuthService";

export type MenuTab =
  | "home"
  | "play"
  | "garage"
  | "loadout"
  | "career"
  | "leaderboard"
  | "social";

export interface MainMenuCallbacks {
  onLaunchMatch: (opts: { mode: GameMode; isPrivate?: boolean; roomCode?: string }) => void;
  onLaunchSolo: () => void;
  onUpdateLoadout: (patch: Partial<VehicleLoadout>) => void;
  onToggleExhaustPreview: (active: boolean) => void;
  onOpenSettings: () => void;
  onSaveDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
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
    this.render();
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
      this.bodyEl.querySelector("#hero-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo());
      return;
    }

    if (this.activeTab === "play") {
      this.bodyEl.innerHTML = `
        <section class="menu-panel">
          <div class="panel-title">DEPLOY TO ARENA</div>
          <div class="panel-sub">REAL-TIME 6-PLAYER MULTIPLAYER · 30HZ SERVER AUTHORITY</div>
          <div class="mode-grid">
            <button type="button" class="mode-card" id="play-ffa">
              <div class="mode-name">FREE FOR ALL</div>
              <div class="mode-desc">6 players · 180s + 30s sudden-death OT · Highest score wins</div>
            </button>
            <button type="button" class="mode-card" id="play-tdm">
              <div class="mode-name">3V3 TEAM DEATHMATCH</div>
              <div class="mode-desc">Alpha vs Bravo · Balanced squads · No friendly fire</div>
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
      this.bodyEl.querySelector("#play-ffa")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa" }));
      this.bodyEl.querySelector("#play-tdm")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "tdm" }));
      this.bodyEl.querySelector("#play-solo")?.addEventListener("click", () => this.callbacks.onLaunchSolo());
      this.bodyEl.querySelector("#play-create-private")?.addEventListener("click", () => this.callbacks.onLaunchMatch({ mode: "ffa", isPrivate: true }));
      this.bodyEl.querySelector("#play-join-code")?.addEventListener("click", () => {
        const input = this.bodyEl.querySelector("#menu-join-code") as HTMLInputElement | null;
        const code = input?.value.trim().toUpperCase() ?? "";
        if (code.length >= 4) {
          this.callbacks.onLaunchMatch({ mode: "ffa", isPrivate: true, roomCode: code });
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
          <div class="garage-footer">
            <button type="button" id="btn-exhaust-preview" class="${this.exhaustPreview ? "active" : ""}">${this.exhaustPreview ? "STOP FLAME PREVIEW" : "PREVIEW EXHAUST"}</button>
            <button type="button" id="garage-deploy" class="primary-btn">DEPLOY</button>
          </div>
        </section>
      `;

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
      this.bodyEl.innerHTML = `
        <section class="menu-panel">
          <div class="panel-title">LEADERBOARD</div>
          <div class="panel-sub">SEASONAL &amp; GLOBAL RANKINGS</div>
          <div class="empty-note">Global ranked leaderboards unlock in Phase 10 (Social &amp; Competitive Multiplayer). No simulated rankings are displayed.</div>
        </section>
      `;
      return;
    }

    // Social
    this.bodyEl.innerHTML = `
      <section class="menu-panel">
        <div class="panel-title">SOCIAL &amp; SQUADS</div>
        <div class="panel-sub">PRIVATE MATCHES AVAILABLE NOW · FRIENDS &amp; PARTIES IN PHASE 10</div>
        <div class="private-box">
          <div class="panel-label">QUICK PRIVATE ROOM</div>
          <div class="private-row">
            <button type="button" id="social-create" class="secondary-btn">CREATE ROOM</button>
            <input type="text" id="social-join-code" maxlength="6" placeholder="CODE" />
            <button type="button" id="social-join" class="primary-btn">JOIN</button>
          </div>
        </div>
      </section>
    `;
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
