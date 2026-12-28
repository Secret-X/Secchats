import { describe, expect, it } from "vitest";
import {
  createThemeBackup,
  DEFAULT_THEME,
  MAX_WALLPAPER_BASE64_LENGTH,
  parseTheme,
  parseThemeBackup,
} from "../../src/settings/theme";

const prefix = "data:image/webp;base64,";
const image = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";

describe("chat theme schema", () => {
  it("defaults to native styling and round-trips a theme without privacy settings", () => {
    expect(DEFAULT_THEME).toEqual({
      enabled: false,
      amoled: false,
      accent: null,
      font: "native",
      fontSize: null,
      compact: false,
      hideChannels: false,
      hideCommunities: false,
      scrollbar: "native",
      bubbles: "native",
      wallpaper: null,
    });
    const theme = parseTheme({
      ...DEFAULT_THEME,
      enabled: true,
      amoled: true,
      font: "rounded",
      fontSize: 24,
      accent: "#A1b2c3",
      compact: true,
      bubbles: "soft",
      hideChannels: true,
      hideCommunities: true,
      scrollbar: "thin",
      wallpaper: prefix + image,
    });
    const backup = createThemeBackup(theme);
    expect(backup).toEqual({ format: "secchats-theme", version: 1, theme });
    expect(parseThemeBackup(JSON.parse(JSON.stringify(backup)))).toEqual(theme);
    const old = { ...backup, format: "chatshade-theme" };
    expect(createThemeBackup(parseThemeBackup(old))).toEqual(backup);
    expect(parseTheme({ ...theme, fontSize: 12 }).fontSize).toBe(12);
  });

  it("rejects mismatched envelopes and unexpected fields", () => {
    const backup = createThemeBackup(DEFAULT_THEME);
    for (const value of [
      null,
      {},
      [],
      { ...backup, version: 2 },
      { ...backup, format: "secchats-settings" },
      { ...backup, format: "chatshade-settings" },
      { ...backup, format: "chatshade-theme", version: 2 },
      { ...backup, format: "chatshade-theme", privacy: {} },
      { ...backup, format: "chatshade-theme", theme: { ...DEFAULT_THEME, css: "body{}" } },
      { ...backup, format: ["secchats-theme"] },
      { ...backup, privacy: {} },
      { ...backup, theme: { enabled: true } },
      { ...backup, theme: { ...DEFAULT_THEME, css: "body{}" } },
      { ...backup, theme: { ...DEFAULT_THEME, ...JSON.parse('{"__proto__":{}}') } },
    ])
      expect(() => parseThemeBackup(value)).toThrow("INVALID_SETTINGS");
  });

  it("accepts only exact scalar types, bounded sizes and allowlisted choices", () => {
    for (const patch of [
      { enabled: 1 },
      { amoled: "false" },
      { compact: null },
      { hideChannels: [] },
      { hideCommunities: 0 },
      { font: ["system"] },
      { font: "url(https://example.org)" },
      { bubbles: "pill" },
      { scrollbar: "none" },
      { fontSize: 11 },
      { fontSize: 25 },
      { fontSize: 12.5 },
      { fontSize: "16" },
      { fontSize: NaN },
      { accent: "#fff" },
      { accent: "#00000000" },
      { accent: "red" },
      { accent: "#abc123;display:none" },
    ])
      expect(() => parseTheme({ ...DEFAULT_THEME, ...patch })).toThrow("INVALID_SETTINGS");
  });

  it("rejects URLs, disguised documents, invalid base64 and oversized wallpaper data", () => {
    for (const wallpaper of [
      "https://example.org/photo.webp",
      "data:image/svg+xml;base64," + image,
      prefix,
      prefix + btoa("<script>alert(1)</script>"),
      prefix + image.slice(1),
      prefix + image + "AB==",
      prefix + image + "!AAA",
      prefix + image + "===A",
      prefix + image + "A".repeat(MAX_WALLPAPER_BASE64_LENGTH),
    ])
      expect(() => parseTheme({ ...DEFAULT_THEME, wallpaper })).toThrow("INVALID_SETTINGS");
  });
});
