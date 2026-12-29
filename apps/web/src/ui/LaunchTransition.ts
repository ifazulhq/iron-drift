/**
 * GPU-composited cinematic launch transition for Solo Practice & Multiplayer starts:
 *  1. Heavy corrugated steel roll-up garage shutter closes seamlessly to hide 3D arena load.
 *  2. Shutter lifts smoothly via translate3d while a zero-allocation additive 2D canvas
 *     emits real fiery ballistic grinding sparks along the side tracks & bottom seal.
 *  3. True perspective-layered 3D floating countdown (3 → 2 → 1) and top-dropping BEGIN
 *     rendered in the exact IRON DRIFT display font (Barlow Condensed ExtraBold Italic).
 *
 * Strictly animates `transform` and `opacity` only (zero filter:blur / layout thrash)
 * so transitions remain silky smooth at 60/120 FPS.
 */

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  width: number;
  heat: number; // 0..1 (1 = white-hot core, 0 = deep ember)
}

const MAX_SPARKS = 150;
const EXTRUSION_DEPTH = 10;

export type FinishTheme = "gold" | "silver" | "bronze" | "crimson";

export interface FinishBannerSpec {
  readonly headline: string;
  readonly subline: string;
  readonly badge: string;
  readonly theme: FinishTheme;
  readonly durationMs: number;
  readonly celebratory: boolean;
}

export const MATCH_FINISH_HOLD_MS = 6500;

/**
 * Pure resolver mapping a player's exact match placement into the 3D floating
 * match-finish banner specification (used identically for VS AI & Multiplayer).
 */
export function getFinishBannerSpec(
  placement: number,
  context: "vs_ai" | "multiplayer",
  teamOutcome: "won" | "lost" | null = null
): FinishBannerSpec {
  const rank = Math.max(1, Math.floor(placement || 4));
  const modeLabel = context === "vs_ai" ? "VS AI" : "MULTIPLAYER";
  const teamSuffix =
    teamOutcome === "won"
      ? " · TEAM VICTORY"
      : teamOutcome === "lost"
        ? " · TEAM DEFEAT"
        : "";

  if (rank === 1) {
    return {
      headline: "CONGRATULATIONS",
      subline: "YOU ARE THE CHAMPION",
      badge: `#1 PLACE · ${modeLabel}${teamSuffix}`,
      theme: "gold",
      durationMs: MATCH_FINISH_HOLD_MS,
      celebratory: true
    };
  }
  if (rank === 2) {
    return {
      headline: "CONGRATULATIONS",
      subline: "FOR THE 2ND POSITION",
      badge: `#2 PLACE · ${modeLabel}${teamSuffix}`,
      theme: "silver",
      durationMs: MATCH_FINISH_HOLD_MS,
      celebratory: true
    };
  }
  if (rank === 3) {
    return {
      headline: "CONGRATULATIONS",
      subline: "FOR THE 3RD POSITION",
      badge: `#3 PLACE · ${modeLabel}${teamSuffix}`,
      theme: "bronze",
      durationMs: MATCH_FINISH_HOLD_MS,
      celebratory: true
    };
  }
  return {
    headline: "GAME OVER",
    subline: "BETTER LUCK NEXT TIME",
    badge: `#${rank} PLACE · ${modeLabel}${teamSuffix}`,
    theme: "crimson",
    durationMs: MATCH_FINISH_HOLD_MS,
    celebratory: false
  };
}

/** Generate a photorealistic corrugated steel roll-up shutter slat texture once. */
function makeShutterDoorDataUrl(): string {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Base dark galvanized gunmetal steel
  ctx.fillStyle = "#1c2026";
  ctx.fillRect(0, 0, w, h);

  // Deep horizontal corrugated roll-up slats with specular ridge & recessed seam shadow
  const slatH = 32;
  for (let y = 0; y < h; y += slatH) {
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0.0, "#0b0d11"); // deep groove shadow
    grad.addColorStop(0.14, "#3b424c"); // sharp upper highlight lip
    grad.addColorStop(0.32, "#292e36"); // upper rib bevel
    grad.addColorStop(0.62, "#1e2329"); // brushed slat belly
    grad.addColorStop(0.86, "#14171c"); // lower roll curve
    grad.addColorStop(1.0, "#090a0d"); // interlocking seam
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, w, slatH);

    // Subtle crisp metallic highlight streak on curved slat ridge
    ctx.fillStyle = "rgba(210, 224, 240, 0.12)";
    ctx.fillRect(0, y + 4, w, 2);

    // Recessed slat joint hairline
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, y + slatH - 2, w, 2);
  }

  // Subtle horizontal brushed-steel micro scratches
  for (let i = 0; i < 240; i++) {
    const sy = ((i * 37) % h);
    const sx = ((i * 97) % w);
    const sw = 18 + ((i * 23) % 72);
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.032)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(sx, sy, sw, 1);
  }

  // Vertical steel stiffening straps & rivet heads
  const strapXs = [44, w - 58];
  for (const sx of strapXs) {
    const sGrad = ctx.createLinearGradient(sx, 0, sx + 14, 0);
    sGrad.addColorStop(0, "rgba(0,0,0,0.45)");
    sGrad.addColorStop(0.5, "rgba(255,255,255,0.08)");
    sGrad.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = sGrad;
    ctx.fillRect(sx, 0, 14, h);

    for (let ry = 16; ry < h; ry += slatH) {
      ctx.fillStyle = "rgba(180,192,208,0.48)";
      ctx.beginPath();
      ctx.arc(sx + 7, ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.beginPath();
      ctx.arc(sx + 7.8, ry + 1.1, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft weathered oil grime & warm rust blooms
  for (let i = 0; i < 18; i++) {
    const rx = ((i * 83 + 29) % w);
    const ry = ((i * 67 + 19) % h);
    const rad = 28 + (i % 4) * 18;
    const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    if (i % 2 === 0) {
      g.addColorStop(0, "rgba(110, 52, 26, 0.12)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      g.addColorStop(0, "rgba(8, 10, 14, 0.2)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  return canvas.toDataURL("image/png");
}

function getThemeExtrusionRgb(theme: FinishTheme, shadeT: number): [number, number, number] {
  if (theme === "gold") {
    return [
      Math.round(186 - shadeT * 110),
      Math.round(118 - shadeT * 82),
      Math.round(18 - shadeT * 14)
    ];
  }
  if (theme === "silver") {
    return [
      Math.round(138 - shadeT * 92),
      Math.round(152 - shadeT * 96),
      Math.round(172 - shadeT * 102)
    ];
  }
  if (theme === "bronze") {
    return [
      Math.round(168 - shadeT * 104),
      Math.round(86 - shadeT * 58),
      Math.round(36 - shadeT * 26)
    ];
  }
  return [
    Math.round(168 - shadeT * 118),
    Math.round(14 - shadeT * 11),
    Math.round(28 - shadeT * 22)
  ];
}

function buildExtruded3dMarkup(text: string, theme: FinishTheme = "crimson"): string {
  const layers: string[] = [];
  for (let d = EXTRUSION_DEPTH; d >= 1; d--) {
    const shadeT = d / EXTRUSION_DEPTH;
    const [r, g, b] = getThemeExtrusionRgb(theme, shadeT);
    layers.push(
      `<span class="lt-3d-slice" style="transform:translate3d(0,${(d * 0.45).toFixed(2)}px,${(-d * 4.5).toFixed(1)}px);color:rgb(${r},${g},${b})">${text}</span>`
    );
  }
  layers.push(`<span class="lt-3d-front theme-${theme}">${text}</span>`);
  return layers.join("");
}

export class LaunchTransition {
  private readonly root: HTMLDivElement;
  private readonly shutterEl: HTMLDivElement;
  private readonly sparkCanvas: HTMLCanvasElement;
  private readonly sparkCtx: CanvasRenderingContext2D | null;
  private readonly stageEl: HTMLDivElement;
  private readonly flashEl: HTMLDivElement;
  private readonly finishScrimEl: HTMLDivElement;
  private readonly pool: SparkParticle[] = [];

  private timers: number[] = [];
  private rafId: number | null = null;
  private lastRafTime = 0;
  private sparkEmitActive = false;
  private shutterStartMs = 0;
  private shutterDurationMs = 900;
  private viewW = 1280;
  private viewH = 720;
  private readonly resizeHandler: () => void;
  private readonly reducedMotion: boolean;
  private runId = 0;
  private audioCueHandler:
    | ((cue: "countdown_tick" | "countdown_final" | "go" | "victory" | "gameover") => void)
    | null = null;

  setAudioCueHandler(
    handler:
      | ((cue: "countdown_tick" | "countdown_final" | "go" | "victory" | "gameover") => void)
      | null
  ): void {
    this.audioCueHandler = handler;
  }

  constructor(container: HTMLElement) {
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    this.root = document.createElement("div");
    this.root.className = "launch-transition hidden";
    this.root.id = "launch-transition";
    this.root.setAttribute("aria-hidden", "true");

    const doorUrl = makeShutterDoorDataUrl();

    this.root.innerHTML = `
      <div class="lt-shutter" id="lt-shutter" style="--shutter-tex:url('${doorUrl}')">
        <div class="lt-rail lt-rail-l"></div>
        <div class="lt-rail lt-rail-r"></div>
        <div class="lt-shutter-stencil">
          <span class="lt-stencil-iron">IRON</span>
          <span class="lt-stencil-drift">DRIFT</span>
        </div>
        <div class="lt-shutter-bottom-bar">
          <span class="lt-shutter-seal"></span>
          <span class="lt-shutter-heat"></span>
        </div>
      </div>
      <div class="lt-finish-scrim" id="lt-finish-scrim"></div>
      <canvas class="lt-spark-canvas" id="lt-spark-canvas"></canvas>
      <div class="lt-impact-flash" id="lt-impact-flash"></div>
      <div class="lt-3d-stage" id="lt-3d-stage"></div>
    `;
    container.appendChild(this.root);

    this.shutterEl = this.root.querySelector("#lt-shutter") as HTMLDivElement;
    this.sparkCanvas = this.root.querySelector("#lt-spark-canvas") as HTMLCanvasElement;
    this.sparkCtx = this.sparkCanvas.getContext("2d", { alpha: true });
    this.stageEl = this.root.querySelector("#lt-3d-stage") as HTMLDivElement;
    this.flashEl = this.root.querySelector("#lt-impact-flash") as HTMLDivElement;
    this.finishScrimEl = this.root.querySelector("#lt-finish-scrim") as HTMLDivElement;

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.4,
        width: 2,
        heat: 1
      });
    }

    this.resizeHandler = () => this.resizeCanvas();
    window.addEventListener("resize", this.resizeHandler, { passive: true });
    this.resizeCanvas();
  }

  private resizeCanvas(): void {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.sparkCanvas.width = Math.max(1, Math.floor(this.viewW * dpr));
    this.sparkCanvas.height = Math.max(1, Math.floor(this.viewH * dpr));
    if (this.sparkCtx) {
      this.sparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private clearTimers(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  private later(ms: number, fn: () => void): void {
    const myRun = this.runId;
    const id = window.setTimeout(() => {
      if (this.runId !== myRun) return;
      fn();
    }, ms);
    this.timers.push(id);
  }

  private spawnSpark(x: number, y: number, vx: number, vy: number, maxLife: number, width: number): void {
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.pool[i];
      if (!p || p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = 0;
      p.maxLife = maxLife;
      p.width = width;
      p.heat = 0.78 + Math.random() * 0.22;
      return;
    }
  }

  private spawnBurst(cx: number, cy: number, count: number, speedScale = 1): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (180 + Math.random() * 440) * speedScale;
      this.spawnSpark(
        cx + (Math.random() - 0.5) * 40,
        cy + (Math.random() - 0.5) * 20,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 90,
        0.28 + Math.random() * 0.36,
        1.4 + Math.random() * 2.2
      );
    }
    this.ensureSparkLoop();
  }

  private ensureSparkLoop(): void {
    if (this.rafId !== null) return;
    this.lastRafTime = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastRafTime) / 1000));
      this.lastRafTime = now;
      this.stepSparks(now, dt);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stepSparks(now: number, dt: number): void {
    const ctx = this.sparkCtx;
    if (!ctx) {
      this.rafId = null;
      return;
    }

    // Track exact shutter bottom lip height using same easing curve as CSS transition.
    if (this.sparkEmitActive && !this.reducedMotion) {
      const elapsed = now - this.shutterStartMs;
      const t = Math.max(0, Math.min(1, elapsed / this.shutterDurationMs));
      // Smooth weighty cubic ease-out matching `.lt-shutter.is-opening`
      const eased = 1 - Math.pow(1 - t, 3.0);
      const lipY = this.viewH * (1 - eased);

      if (t < 0.96) {
        // Side steel guide tracks grind intense golden-orange sparks inward & downward
        const railOffset = Math.min(34, this.viewW * 0.03);
        for (let s = 0; s < 3; s++) {
          this.spawnSpark(
            railOffset + Math.random() * 14,
            lipY + (Math.random() - 0.5) * 18,
            110 + Math.random() * 340,
            -40 + Math.random() * 310,
            0.22 + Math.random() * 0.34,
            1.4 + Math.random() * 2.2
          );
          this.spawnSpark(
            this.viewW - railOffset - Math.random() * 14,
            lipY + (Math.random() - 0.5) * 18,
            -(110 + Math.random() * 340),
            -40 + Math.random() * 310,
            0.22 + Math.random() * 0.34,
            1.4 + Math.random() * 2.2
          );
        }
        // Bottom rubber/steel weather-seal edge showers bright hot embers across the bay
        if (Math.random() < 0.85) {
          const sx = railOffset + Math.random() * (this.viewW - railOffset * 2);
          this.spawnSpark(
            sx,
            lipY + (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 260,
            40 + Math.random() * 220,
            0.28 + Math.random() * 0.42,
            1.2 + Math.random() * 2.0
          );
        }
      } else {
        this.sparkEmitActive = false;
      }
    }

    ctx.clearRect(0, 0, this.viewW, this.viewH);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    let alive = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.pool[i];
      if (!p || !p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      alive++;

      const prevX = p.x;
      const prevY = p.y;
      p.vy += 860 * dt; // realistic spark gravity
      p.vx *= 1 - 0.45 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Crisp bounce off bottom arena floor edge
      if (p.y > this.viewH - 4 && p.vy > 0) {
        p.y = this.viewH - 4;
        p.vy = -p.vy * 0.36;
        p.vx *= 0.78;
      }

      const k = 1 - p.life / p.maxLife;
      const tailX = prevX - p.vx * 0.022;
      const tailY = prevY - p.vy * 0.022;

      // Outer fiery orange-red glow streak
      ctx.strokeStyle = `rgba(255, ${Math.round(92 + k * 110)}, ${Math.round(20 + k * 35)}, ${(k * 0.92).toFixed(3)})`;
      ctx.lineWidth = p.width * (0.9 + k * 0.9);
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      // White-hot inner core
      if (k > 0.25) {
        ctx.strokeStyle = `rgba(255, 248, 220, ${(k * 0.95).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, p.width * 0.46);
        ctx.beginPath();
        ctx.moveTo(prevX - p.vx * 0.008, prevY - p.vy * 0.008);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = "source-over";

    if (this.sparkEmitActive || alive > 0) {
      this.rafId = window.requestAnimationFrame((nextNow) => {
        const nextDt = Math.min(0.05, Math.max(0.001, (nextNow - this.lastRafTime) / 1000));
        this.lastRafTime = nextNow;
        this.stepSparks(nextNow, nextDt);
      });
    } else {
      this.rafId = null;
    }
  }

  private show3dText(text: string, variant: "digit" | "begin"): void {
    const el = document.createElement("div");
    el.className = `lt-3d-word ${variant === "begin" ? "is-begin" : "is-digit"}`;
    el.innerHTML = buildExtruded3dMarkup(text);
    this.stageEl.innerHTML = "";
    this.stageEl.appendChild(el);

    // Subtle fiery radial impact pulse behind each floating word
    this.flashEl.classList.remove("pulse");
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add("pulse");

    this.spawnBurst(this.viewW * 0.5, this.viewH * 0.5, variant === "begin" ? 28 : 16, variant === "begin" ? 1.15 : 0.8);
  }

  /**
   * Full cinematic shutter close -> mount arena behind door -> shutter opens with fiery sparks ->
   * optional 3D floating 3 → 2 → 1 → BEGIN reveal.
   */
  playLaunchSequence(onCovered: () => void, options: { includeCountdown: boolean }): void {
    this.cancel();
    this.resizeCanvas();
    this.runId++;

    const closeMs = this.reducedMotion ? 80 : 250;
    const settleMs = this.reducedMotion ? 60 : 210;
    this.shutterDurationMs = this.reducedMotion ? 160 : 940;

    this.root.classList.remove("hidden", "is-pass-through");
    this.shutterEl.classList.remove("hidden", "is-closed", "is-opening");
    this.stageEl.innerHTML = "";

    // Step 1: Close heavy shutter smoothly to hide scene mounting & shader compilation
    void this.shutterEl.offsetWidth;
    this.shutterEl.classList.add("is-closed");

    // Step 2: Mount the heavy 3D arena while completely covered behind the steel door
    this.later(closeMs, () => {
      onCovered();

      // Step 3: Wait brief settle frame so PlayCanvas renders first frame behind shutter
      this.later(settleMs, () => {
        this.shutterStartMs = performance.now();
        this.sparkEmitActive = !this.reducedMotion;
        this.ensureSparkLoop();
        this.shutterEl.classList.add("is-opening");

        if (!options.includeCountdown) {
          this.later(this.shutterDurationMs + 80, () => {
            this.shutterEl.classList.add("hidden");
            this.root.classList.add("is-pass-through");
            this.later(420, () => this.finishIfIdle());
          });
          return;
        }

        // Step 4: Launch floating 3D 3 → 2 → 1 → BEGIN right as shutter clears viewport
        const cdStart = this.reducedMotion ? 120 : Math.round(this.shutterDurationMs * 0.72);
        const digitStep = this.reducedMotion ? 320 : 680;
        const beginHold = this.reducedMotion ? 420 : 940;

        this.later(this.shutterDurationMs + 40, () => {
          this.shutterEl.classList.add("hidden");
        });

        this.later(cdStart, () => {
          this.show3dText("3", "digit");
          this.audioCueHandler?.("countdown_tick");
        });
        this.later(cdStart + digitStep, () => {
          this.show3dText("2", "digit");
          this.audioCueHandler?.("countdown_tick");
        });
        this.later(cdStart + digitStep * 2, () => {
          this.show3dText("1", "digit");
          this.audioCueHandler?.("countdown_final");
        });
        this.later(cdStart + digitStep * 3, () => {
          this.show3dText("BEGIN", "begin");
          this.audioCueHandler?.("go");
          // Hand input control right back as BEGIN surges into the screen
          this.root.classList.add("is-pass-through");
        });
        this.later(cdStart + digitStep * 3 + beginHold, () => {
          this.stageEl.innerHTML = "";
          this.finishIfIdle();
        });
      });
    });
  }

  /** Trigger a floating 3D countdown digit synced directly to authoritative server COUNTDOWN. */
  triggerServerCountdownDigit(digit: number): void {
    this.root.classList.remove("hidden");
    this.root.classList.add("is-pass-through");
    this.shutterEl.classList.add("hidden");
    const clamped = Math.max(1, digit);
    this.show3dText(String(clamped), "digit");
    this.audioCueHandler?.(clamped === 1 ? "countdown_final" : "countdown_tick");
  }

  /** Trigger the top-dropping 3D BEGIN text synced directly to authoritative server ACTIVE start. */
  triggerServerBegin(): void {
    this.runId++;
    this.root.classList.remove("hidden");
    this.root.classList.add("is-pass-through");
    this.shutterEl.classList.add("hidden");
    this.show3dText("BEGIN", "begin");
    this.audioCueHandler?.("go");
    const hold = this.reducedMotion ? 420 : 960;
    this.later(hold, () => {
      this.stageEl.innerHTML = "";
      this.finishIfIdle();
    });
  }

  /**
   * Lifts the corrugated steel garage shutter with fiery sparks from an already-covered
   * state (used seamlessly by the BootSplash ENTER GARAGE reveal).
   */
  playShutterLiftOnly(onOpened?: () => void): void {
    this.cancel();
    this.resizeCanvas();
    this.runId++;
    this.shutterDurationMs = this.reducedMotion ? 160 : 980;

    this.root.classList.remove("hidden");
    this.root.classList.add("is-pass-through");
    this.shutterEl.classList.remove("hidden", "is-opening");
    this.shutterEl.classList.add("is-closed");
    this.stageEl.innerHTML = "";

    // Force layout once so opening transition fires cleanly from fully closed bottom seal
    void this.shutterEl.offsetWidth;
    this.shutterStartMs = performance.now();
    this.sparkEmitActive = !this.reducedMotion;
    this.ensureSparkLoop();
    this.shutterEl.classList.add("is-opening");

    this.later(this.shutterDurationMs + 80, () => {
      this.shutterEl.classList.add("hidden");
      onOpened?.();
      this.later(420, () => this.finishIfIdle());
    });
  }

  /**
   * Plays the full-screen 3D floating match-finish banner in the exact same
   * extruded `Barlow Condensed` ExtraBold Italic format as 3 → 2 → 1 → BEGIN,
   * holding for 6.5s before calling `onComplete()` to reveal the leaderboard.
   */
  playFinishSequence(spec: FinishBannerSpec, onComplete: () => void): void {
    this.cancel();
    this.resizeCanvas();
    this.runId++;

    const durationMs = this.reducedMotion ? 2200 : spec.durationMs;
    this.audioCueHandler?.(spec.celebratory ? "victory" : "gameover");
    this.root.classList.remove("hidden", "is-pass-through");
    this.shutterEl.classList.add("hidden");
    this.finishScrimEl.classList.add("visible");

    const wrap = document.createElement("div");
    wrap.className = `lt-3d-finish theme-${spec.theme}`;
    wrap.style.setProperty("--finish-duration", `${durationMs}ms`);
    wrap.innerHTML = `
      <div class="lt-finish-badge">${spec.badge}</div>
      <div class="lt-3d-word lt-finish-headline">${buildExtruded3dMarkup(spec.headline, spec.theme)}</div>
      <div class="lt-3d-word lt-finish-subline">${buildExtruded3dMarkup(spec.subline, spec.theme)}</div>
    `;
    this.stageEl.innerHTML = "";
    this.stageEl.appendChild(wrap);

    this.flashEl.classList.remove("pulse", "theme-gold", "theme-silver", "theme-bronze", "theme-crimson");
    this.flashEl.classList.add(`theme-${spec.theme}`);
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add("pulse");

    // Initial spark burst + celebratory volley waves for podium finishers (#1, #2, #3)
    const cx = this.viewW * 0.5;
    const cy = this.viewH * 0.5;
    this.spawnBurst(cx, cy, spec.celebratory ? 38 : 18, spec.celebratory ? 1.25 : 0.8);
    if (spec.celebratory && !this.reducedMotion) {
      this.later(950, () => this.spawnBurst(this.viewW * 0.25, this.viewH * 0.34, 24, 1.05));
      this.later(1700, () => this.spawnBurst(this.viewW * 0.75, this.viewH * 0.32, 24, 1.05));
      this.later(2800, () => this.spawnBurst(cx, this.viewH * 0.28, 30, 1.15));
      this.later(4100, () => this.spawnBurst(this.viewW * 0.32, this.viewH * 0.42, 22, 1.0));
      this.later(4950, () => this.spawnBurst(this.viewW * 0.68, this.viewH * 0.4, 22, 1.0));
    }

    this.later(durationMs, () => {
      this.stageEl.innerHTML = "";
      this.finishScrimEl.classList.remove("visible");
      this.finishIfIdle();
      onComplete();
    });
  }

  private finishIfIdle(): void {
    if (this.stageEl.childElementCount === 0 && !this.sparkEmitActive && this.rafId === null) {
      this.root.classList.add("hidden");
      this.root.classList.remove("is-pass-through");
    } else if (this.stageEl.childElementCount === 0) {
      this.later(250, () => this.finishIfIdle());
    }
  }

  cancel(): void {
    this.runId++;
    this.clearTimers();
    this.sparkEmitActive = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const p of this.pool) p.active = false;
    if (this.sparkCtx) {
      this.sparkCtx.clearRect(0, 0, this.viewW, this.viewH);
    }
    this.stageEl.innerHTML = "";
    this.finishScrimEl.classList.remove("visible");
    this.flashEl.classList.remove("pulse", "theme-gold", "theme-silver", "theme-bronze", "theme-crimson");
    this.shutterEl.classList.remove("is-closed", "is-opening", "hidden");
    this.root.classList.add("hidden");
    this.root.classList.remove("is-pass-through");
  }

  destroy(): void {
    this.cancel();
    window.removeEventListener("resize", this.resizeHandler);
    this.root.remove();
  }
}
