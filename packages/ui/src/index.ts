import { COLOR_PALETTE } from "@iron-drift/shared";

export const UI_THEME = {
  colors: COLOR_PALETTE,
  typography: {
    displayFont: "'Barlow Condensed', 'Oswald', 'Arial Narrow', sans-serif",
    bodyFont: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
    monoFont: "'JetBrains Mono', 'Consolas', monospace"
  },
  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "24px"
  },
  breakpoints: {
    mobileLandscapeHeight: 520,
    tabletWidth: 1024,
    compactWidth: 720
  }
} as const;

export * from "./settings.js";
export * from "./joystick.js";
