/**
 * Real-progress boot & loading telemetry screen for IRON DRIFT.
 *
 * Driven strictly by real `GarageScene` asset callbacks (WebGL 2 -> workshop PBR maps ->
 * studio HDRI envAtlas -> active hero vehicle GLB), never a fake timer.
 *
 * - First visit per tab (`sessionStorage`): morphs into an `ENTER GARAGE` button at 100%
 *   so a single click/keypress unlocks Web Audio (`MenuMusic` + V8 ignition rev) while
 *   lifting the corrugated steel shutter with fiery sparks into the 3D camera sweep.
 * - Repeat visits, `prefers-reduced-motion`, or `low` graphics preset: auto-exits smoothly
 *   so reloads stay snappy.
 */

const BOOT_SESSION_KEY = "iron_drift_boot_seen";

const BOOT_TIPS: readonly string[] = [
  "DRIFT ABOVE 15 M/S TO RECHARGE BOOST FASTER",
  "PRESS [Q] FOR YOUR CHASSIS SIGNATURE ABILITY",
  "SEARCH FRIENDS BY USERNAME OR ID-XXXXXX IN SOCIAL",
  "NO SERVER? PLAY FULL 6-CAR MATCHES IN OFFLINE VS AI",
  "4 ARENAS · 7 CHASSIS · 5 MODES · 100% SKILL-BASED COMBAT",
  "USE [1–7] INSIDE ANY ARENA TO SWAP YOUR CHASSIS",
  "HOLD [SPACE] INTO CORNERS, THEN [SHIFT] TO BLAST OUT"
];

export interface BootSplashOptions {
  readonly reducedMode?: boolean;
  readonly onEnter: () => void;
}

export class BootSplash {
  private readonly root: HTMLDivElement;
  private readonly stageEl: HTMLElement;
  private readonly pctEl: HTMLElement;
  private readonly barFillEl: HTMLDivElement;
  private readonly progressWrapEl: HTMLDivElement;
  private readonly enterBtn: HTMLButtonElement;
  private readonly enterHintEl: HTMLElement;
  private readonly tipEl: HTMLElement;
  private readonly sparkCanvas: HTMLCanvasElement;
  private readonly sparkCtx: CanvasRenderingContext2D | null;
  private readonly onEnter: () => void;
  private readonly reducedMode: boolean;

  private isRepeatVisit = false;
  private isReady = false;
  private isDismissed = false;
  private tipIndex = 0;
  private tipTimer: number | null = null;
  private fallbackTimer: number | null = null;
  private rafId: number | null = null;
  private lastRafMs = 0;
  private viewW = 1280;
  private viewH = 720;
  private readonly embers: Array<{ x: number; y: number; vx: number; vy: number; r: number; a: number }> = [];
  private readonly keyHandler: (e: KeyboardEvent) => void;
  private readonly resizeHandler: () => void;

  constructor(container: HTMLElement, options: BootSplashOptions) {
    this.onEnter = options.onEnter;
    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.reducedMode = Boolean(options.reducedMode) || prefersReduced;

    try {
      this.isRepeatVisit = sessionStorage.getItem(BOOT_SESSION_KEY) === "1";
    } catch {
      this.isRepeatVisit = false;
    }

    this.root = document.createElement("div");
    this.root.className = "boot-splash";
    this.root.id = "boot-splash";
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Loading IRON DRIFT");

    this.root.innerHTML = `
      <canvas class="boot-embers" id="boot-embers" aria-hidden="true"></canvas>
      <div class="boot-vignette" aria-hidden="true"></div>
      <div class="boot-speedlines" aria-hidden="true"></div>

      <div class="boot-center">
        <div class="boot-emblem-row">
          <svg class="boot-monogram" viewBox="0 0 48 32" fill="none" aria-hidden="true">
            <polygon points="8,4 16,4 9,28 1,28" fill="#F7F9FC"/>
            <path d="M20 4h14c7 0 10.5 4.8 8.6 12-1.8 7.2-7.8 12-14.8 12H13.8L20 4zm5.2 6.2-2.9 11.6h5.5c3.5 0 6.2-2.1 7.1-5.8.9-3.7-.7-5.8-4.2-5.8h-5.5z" fill="#FF1F38"/>
          </svg>
        </div>

        <div class="boot-wordmark">
          <span class="boot-word-iron">IRON</span>
          <span class="boot-word-drift">DRIFT</span>
        </div>

        <div class="boot-tagline">
          <span class="boot-line"></span>
          <span>SURVIVE. DESTROY. DOMINATE.</span>
          <span class="boot-line"></span>
        </div>

        <div class="boot-progress-wrap" id="boot-progress-wrap">
          <div class="boot-telemetry-row">
            <span class="boot-stage" id="boot-stage">INITIALIZING WEBGL 2</span>
            <span class="boot-pct" id="boot-pct">8%</span>
          </div>
          <div class="boot-bar-track">
            <div class="boot-bar-fill" id="boot-bar-fill" style="width:8%"></div>
          </div>
        </div>

        <div class="boot-enter-wrap">
          <button type="button" class="boot-enter-btn hidden" id="btn-boot-enter">
            <span>▶ ENTER GARAGE</span>
          </button>
          <div class="boot-enter-hint hidden" id="boot-enter-hint">PRESS ANY KEY OR CLICK TO IGNITE</div>
        </div>
      </div>

      <div class="boot-footer">
        <span class="boot-tip-tag">TIP //</span>
        <span class="boot-tip" id="boot-tip">${BOOT_TIPS[0]}</span>
      </div>
    `;

    container.appendChild(this.root);

    this.stageEl = this.root.querySelector("#boot-stage") as HTMLElement;
    this.pctEl = this.root.querySelector("#boot-pct") as HTMLElement;
    this.barFillEl = this.root.querySelector("#boot-bar-fill") as HTMLDivElement;
    this.progressWrapEl = this.root.querySelector("#boot-progress-wrap") as HTMLDivElement;
    this.enterBtn = this.root.querySelector("#btn-boot-enter") as HTMLButtonElement;
    this.enterHintEl = this.root.querySelector("#boot-enter-hint") as HTMLElement;
    this.tipEl = this.root.querySelector("#boot-tip") as HTMLElement;
    this.sparkCanvas = this.root.querySelector("#boot-embers") as HTMLCanvasElement;
    this.sparkCtx = this.sparkCanvas.getContext("2d", { alpha: true });

    this.enterBtn.addEventListener("click", () => this.triggerEnter());
    this.root.addEventListener("click", (e) => {
      if (this.isReady && e.target !== this.enterBtn) {
        this.triggerEnter();
      }
    });

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.isReady || this.isDismissed) return;
      if (e.key === "Escape" || e.key === "Enter" || e.key === " " || e.key.length === 1) {
        e.preventDefault();
        this.triggerEnter();
      }
    };
    window.addEventListener("keydown", this.keyHandler);

    this.resizeHandler = () => this.resizeCanvas();
    window.addEventListener("resize", this.resizeHandler, { passive: true });
    this.resizeCanvas();

    if (!this.reducedMode) {
      this.seedEmbers();
      this.startEmbers();
    }

    this.tipTimer = window.setInterval(() => {
      this.tipIndex = (this.tipIndex + 1) % BOOT_TIPS.length;
      this.tipEl.classList.add("is-swapping");
      window.setTimeout(() => {
        if (this.isDismissed) return;
        this.tipEl.textContent = BOOT_TIPS[this.tipIndex] ?? "";
        this.tipEl.classList.remove("is-swapping");
      }, 180);
    }, 3100);

    // Safety ceiling: never trap a user on the boot splash if an external texture stalls
    this.fallbackTimer = window.setTimeout(() => {
      if (!this.isReady && !this.isDismissed) {
        this.setProgress(100, "SYSTEMS ONLINE", true);
      }
    }, 10_000);
  }

  private resizeCanvas(): void {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.sparkCanvas.width = Math.max(1, Math.floor(this.viewW * dpr));
    this.sparkCanvas.height = Math.max(1, Math.floor(this.viewH * dpr));
    this.sparkCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedEmbers(): void {
    this.embers.length = 0;
    for (let i = 0; i < 42; i++) {
      this.embers.push({
        x: Math.random() * this.viewW,
        y: Math.random() * this.viewH,
        vx: -14 + Math.random() * 28,
        vy: -(24 + Math.random() * 58),
        r: 1 + Math.random() * 2.2,
        a: 0.25 + Math.random() * 0.65
      });
    }
  }

  private startEmbers(): void {
    this.lastRafMs = performance.now();
    const step = (now: number): void => {
      if (this.isDismissed) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastRafMs) / 1000));
      this.lastRafMs = now;
      const ctx = this.sparkCtx;
      if (ctx) {
        ctx.clearRect(0, 0, this.viewW, this.viewH);
        ctx.globalCompositeOperation = "lighter";
        for (const e of this.embers) {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.y < -12) {
            e.y = this.viewH + 10;
            e.x = Math.random() * this.viewW;
          }
          if (e.x < -12) e.x = this.viewW + 10;
          if (e.x > this.viewW + 12) e.x = -10;
          ctx.fillStyle = `rgba(255, 118, 42, ${(e.a * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      }
      this.rafId = window.requestAnimationFrame(step);
    };
    this.rafId = window.requestAnimationFrame(step);
  }

  setProgress(percent: number, stage: string, done: boolean): void {
    if (this.isDismissed) return;
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    this.stageEl.textContent = stage;
    this.pctEl.textContent = `${clamped}%`;
    this.barFillEl.style.width = `${clamped}%`;

    if (done && !this.isReady) {
      this.isReady = true;
      if (this.fallbackTimer !== null) {
        window.clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      this.root.classList.add("is-ready");

      if (this.isRepeatVisit || this.reducedMode) {
        // Snappy auto-enter for repeat reloads within the same tab or reduced-motion users
        window.setTimeout(() => this.triggerEnter(true), 220);
      } else {
        this.progressWrapEl.classList.add("is-complete");
        this.enterBtn.classList.remove("hidden");
        this.enterHintEl.classList.remove("hidden");
      }
    }
  }

  private triggerEnter(quickFade = false): void {
    if (this.isDismissed) return;
    this.isDismissed = true;
    try {
      sessionStorage.setItem(BOOT_SESSION_KEY, "1");
    } catch {
      // ignore restricted storage
    }

    if (this.tipTimer !== null) {
      window.clearInterval(this.tipTimer);
      this.tipTimer = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("resize", this.resizeHandler);

    if (quickFade) {
      this.root.classList.add("is-fading-out");
      this.onEnter();
      window.setTimeout(() => this.destroy(), 440);
      return;
    }

    // Immediate hide so the corrugated shutter lift + sparks take over seamlessly on frame 1!
    this.onEnter();
    this.root.classList.add("is-dismissed-fast");
    window.setTimeout(() => this.destroy(), 180);
  }

  get shouldUseShutterReveal(): boolean {
    return !this.isRepeatVisit && !this.reducedMode;
  }

  destroy(): void {
    this.isDismissed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.tipTimer !== null) {
      window.clearInterval(this.tipTimer);
      this.tipTimer = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("resize", this.resizeHandler);
    this.root.remove();
  }
}
