import { COLOR_PALETTE } from "@iron-drift/shared";

export const UI_THEME = {
  colors: COLOR_PALETTE,
  typography: {
    displayFont: "'Barlow Condensed', 'Oswald', 'Arial Narrow', sans-serif",
    bodyFont: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
    monoFont: "'JetBrains Mono', 'Consolas', monospace"
  }
} as const;
