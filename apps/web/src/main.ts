import "./styles.css";
import {
  GAME_IDENTITY,
  NETWORK_CONSTANTS,
  VEHICLE_IDS,
  getVehicleConfig,
  type ServerHealthResponse
} from "@iron-drift/shared";
import { createFoundationEngine } from "./engine/bootstrap";

const SERVER_HTTP_URL =
  import.meta.env.VITE_SERVER_HTTP_URL ??
  `http://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;

function renderMetaRow(label: string, value: string, tone?: "ok" | "warn"): string {
  const cls = tone ? `value ${tone}` : "value";
  return `<span>${label}</span><span class="${cls}">${value}</span>`;
}

async function checkServerHealth(): Promise<ServerHealthResponse | null> {
  try {
    const response = await fetch(`${SERVER_HTTP_URL}/health`, {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as ServerHealthResponse;
  } catch {
    return null;
  }
}

function updateOverlay(
  metaEl: HTMLElement | null,
  rendererType: string,
  health: ServerHealthResponse | null
): void {
  if (!metaEl) {
    return;
  }

  const vehicles = VEHICLE_IDS.map((id) => getVehicleConfig(id).displayName).join(" / ");
  const serverLabel = health ? `ONLINE (${health.simulationHz}Hz)` : "OFFLINE";
  const serverTone = health ? "ok" : "warn";

  metaEl.innerHTML = [
    renderMetaRow("PHASE", "0 — FOUNDATION"),
    renderMetaRow("VERSION", GAME_IDENTITY.VERSION),
    renderMetaRow("RENDERER", rendererType, "ok"),
    renderMetaRow("SHARED VEHICLES", vehicles, "ok"),
    renderMetaRow("SERVER", serverLabel, serverTone)
  ].join("");
}

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element in index.html");
  }

  const metaEl = document.getElementById("runtime-meta");
  const engine = createFoundationEngine(canvas);

  updateOverlay(metaEl, engine.rendererType, null);

  void checkServerHealth().then((health) => {
    updateOverlay(metaEl, engine.rendererType, health);
  });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      engine.destroy();
    });
  }
}

bootstrap();
