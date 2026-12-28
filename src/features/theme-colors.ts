import type { ChatTheme } from "../settings/theme";

export const BUBBLE_RADII: Record<ChatTheme["bubbles"], string> = {
  native: "",
  square: "2px",
  soft: "10px",
  round: "18px",
};

export const THEME_FONTS: Record<ChatTheme["font"], string> = {
  native: "inherit",
  system: "system-ui, sans-serif",
  serif: "Georgia, serif",
  mono: "ui-monospace, monospace",
  rounded: 'ui-rounded, "Arial Rounded MT Bold", sans-serif',
};

// WCAG 2.2 relative luminance, for colors already validated as #RRGGBB.
export function accentInk(hex: string): "#000000" | "#ffffff" {
  function linear(offset: number) {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }
  const luminance = 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
  const blackContrast = (luminance + 0.05) / 0.05;
  const whiteContrast = 1.05 / (luminance + 0.05);
  return blackContrast >= whiteContrast ? "#000000" : "#ffffff";
}
