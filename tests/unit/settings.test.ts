import { describe, expect, it } from "vitest";
import {
  createSettingsBackup,
  DEFAULT_SETTINGS,
  migrateStoredSettings,
  mergeSettings,
  parseSettingsBackup,
  parseSettings,
  SettingsValidationError,
} from "../../src/settings/schema";
import { DEFAULT_THEME } from "../../src/settings/theme";

const legacySettings = {
  schemaVersion: 1,
  appearance: { mode: "dark" },
  privacy: {
    enabled: true,
    blurMessages: false,
    blurPreviews: true,
    blurNames: true,
    blurAvatars: true,
    blurMedia: false,
    blurStrength: 14,
    revealMode: "click",
  },
};

const v2 = {
  schemaVersion: 2,
  appearance: { mode: "light" },
  privacy: {
    ...legacySettings.privacy,
    revealMode: "timed",
    revealSeconds: 8,
    idleEnabled: true,
    idleMinutes: 7,
  },
};

describe("settings schema", () => {
  it("accepts the defaults as a complete versioned settings record", () => {
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it("migrates the original flat settings shape to schema version 4", () => {
    expect(
      migrateStoredSettings({
        appearanceMode: "dark",
        enabled: true,
        blurMessages: false,
        blurIntensity: 14,
      }),
    ).toEqual({
      schemaVersion: 4,
      theme: DEFAULT_THEME,
      appearance: { mode: "dark" },
      privacy: {
        enabled: true,
        blurMessages: false,
        blurPreviews: true,
        blurNames: false,
        blurAvatars: false,
        blurMedia: false,
        blurStrength: 14,
        revealMode: "hover",
        revealSeconds: 5,
        idleMinutes: 5,
        idleEnabled: false,
        headerButton: false,
      },
    });
  });

  it("preserves v1 preferences from local storage and backups without enabling timers", () => {
    const legacyBackup = { format: "chatshade-settings", version: 1, settings: legacySettings };
    const expected = {
      ...legacySettings,
      schemaVersion: 4,
      theme: DEFAULT_THEME,
      privacy: { ...DEFAULT_SETTINGS.privacy, ...legacySettings.privacy },
    };
    expect(migrateStoredSettings(legacySettings)).toEqual(expected);
    expect(parseSettingsBackup(legacyBackup)).toEqual(expected);
    expect(() => parseSettings(legacySettings)).toThrow("INVALID_SETTINGS");
    expect(() => parseSettingsBackup({ ...legacyBackup, version: 2 })).toThrow("INVALID_SETTINGS");
    expect(() => parseSettingsBackup({ ...legacyBackup, settings: expected })).toThrow(
      "INVALID_SETTINGS",
    );
  });

  it("keeps v2 timers intact without enabling a theme, in storage and backups", () => {
    const current = {
      ...v2,
      schemaVersion: 4,
      theme: DEFAULT_THEME,
      privacy: { ...v2.privacy, headerButton: false },
    };
    expect(migrateStoredSettings(v2)).toEqual(current);
    expect(parseSettingsBackup({ format: "chatshade-settings", version: 2, settings: v2 })).toEqual(
      current,
    );
    for (const old of [legacySettings, v2]) {
      expect(() => migrateStoredSettings({ ...old, theme: DEFAULT_THEME })).toThrow(
        "INVALID_SETTINGS",
      );
    }
    expect(() => parseSettings({ ...current, theme: undefined })).toThrow("INVALID_SETTINGS");
    expect(() => parseSettings({ ...current, theme: { ...DEFAULT_THEME, css: "*{}" } })).toThrow(
      SettingsValidationError,
    );
  });

  it("preserves v3 themes and timers but never opts legacy profiles into a header button", () => {
    const v3 = {
      ...v2,
      schemaVersion: 3,
      theme: { ...DEFAULT_THEME, enabled: true, amoled: true },
    };
    const expected = { ...v3, schemaVersion: 4, privacy: { ...v3.privacy, headerButton: false } };
    expect(migrateStoredSettings(v3)).toEqual(expected);
    for (const format of ["chatshade-settings", "secchats-settings"]) {
      expect(parseSettingsBackup({ format, version: 3, settings: v3 })).toEqual(expected);
    }
    for (const old of [legacySettings, v2, v3]) {
      expect(() =>
        migrateStoredSettings({ ...old, privacy: { ...old.privacy, headerButton: true } }),
      ).toThrow("INVALID_SETTINGS");
    }
  });

  it("rejects malformed legacy records rather than filling in missing or unexpected fields", () => {
    for (const privacy of [{ revealMode: "timed" }, { idleEnabled: true }, { revealSeconds: 4 }]) {
      expect(() => migrateStoredSettings(privacy)).toThrow("INVALID_SETTINGS");
      expect(() =>
        migrateStoredSettings({
          ...legacySettings,
          privacy: { ...legacySettings.privacy, ...privacy },
        }),
      ).toThrow("INVALID_SETTINGS");
    }
    expect(() => migrateStoredSettings({ ...legacySettings, privacy: {} })).toThrow(
      "INVALID_SETTINGS",
    );
  });

  it("round-trips theme and timer choices and rejects out-of-bounds, missing or coerced values", () => {
    const settings = parseSettings(DEFAULT_SETTINGS);
    settings.privacy.revealMode = "timed";
    settings.privacy.idleEnabled = true;
    settings.privacy.headerButton = true;
    settings.privacy.revealSeconds = 1;
    settings.privacy.idleMinutes = 60;
    settings.theme.amoled = true;
    settings.theme.enabled = true;
    settings.theme.accent = "#00ff00";
    const backup = createSettingsBackup(settings);
    expect(backup.version).toBe(4);
    expect(parseSettingsBackup(backup)).toEqual(settings);
    for (const key of ["idleMinutes", "revealSeconds"]) {
      for (const value of [undefined, null, false, "10", 0, 61, 1.5, Number.NaN]) {
        expect(() =>
          parseSettings({ ...settings, privacy: { ...settings.privacy, [key]: value } }),
        ).toThrow("INVALID_SETTINGS");
      }
    }
    expect(() =>
      parseSettings({ ...settings, privacy: { ...settings.privacy, idleEnabled: 1 } }),
    ).toThrow("INVALID_SETTINGS");
    for (const headerButton of [undefined, "true", 1, null]) {
      expect(() =>
        parseSettings({ ...settings, privacy: { ...settings.privacy, headerButton } }),
      ).toThrow("INVALID_SETTINGS");
    }
  });

  it("rejects unknown keys, invalid ranges, and unsupported schema versions", () => {
    expect(() => parseSettings({ ...DEFAULT_SETTINGS, injected: true })).toThrow(
      SettingsValidationError,
    );
    expect(() =>
      parseSettings({
        ...DEFAULT_SETTINGS,
        privacy: { ...DEFAULT_SETTINGS.privacy, blurStrength: 100 },
      }),
    ).toThrow(SettingsValidationError);
    expect(() => migrateStoredSettings({ schemaVersion: 99 })).toThrow(
      "UNSUPPORTED_SETTINGS_VERSION",
    );
  });

  it("exports SECCHATS settings and validates backup envelopes", () => {
    const backup = createSettingsBackup(DEFAULT_SETTINGS);
    expect(backup.format).toBe("secchats-settings");
    expect(parseSettingsBackup(JSON.parse(JSON.stringify(backup)))).toEqual(DEFAULT_SETTINGS);
    const old = { ...backup, format: "chatshade-settings" };
    expect(createSettingsBackup(parseSettingsBackup(old))).toEqual(backup);
    for (const envelope of [backup, old]) {
      expect(() => parseSettingsBackup({ ...envelope, history: ["message"] })).toThrow(
        SettingsValidationError,
      );
      expect(() =>
        parseSettingsBackup({ ...envelope, settings: { ...backup.settings, css: "*" } }),
      ).toThrow(SettingsValidationError);
    }
    for (const format of [
      "secchats-theme",
      "chatshade-theme",
      "Chatshade-settings",
      ["secchats-settings"],
    ]) {
      expect(() => parseSettingsBackup({ ...backup, format })).toThrow(SettingsValidationError);
    }
  });

  it("rejects coerced enums and ambiguous legacy data", () => {
    for (const input of [
      { ...DEFAULT_SETTINGS, appearance: { mode: ["dark"] } },
      { ...DEFAULT_SETTINGS, privacy: { ...DEFAULT_SETTINGS.privacy, revealMode: ["hover"] } },
      { ...DEFAULT_SETTINGS, privacy: { ...DEFAULT_SETTINGS.privacy, blurStrength: 2.5 } },
      { appearanceMode: "unknown" },
      { privacyEnabled: null },
      { enabled: true, privacyEnabled: false },
      { somethingElse: true },
      JSON.parse('{"__proto__":{"enabled":true}}'),
      {},
    ]) {
      expect(() => migrateStoredSettings(input)).toThrow("INVALID_SETTINGS");
    }
  });

  it("merges individual edits without undoing other pages' changes", () => {
    const current = parseSettings(DEFAULT_SETTINGS);
    current.appearance.mode = "dark";
    current.privacy.blurStrength = 12;
    current.privacy.headerButton = true;
    current.theme.font = "mono";
    const next = parseSettings(DEFAULT_SETTINGS);
    next.privacy.enabled = true;
    next.theme.bubbles = "round";
    expect(mergeSettings(current, next, DEFAULT_SETTINGS)).toEqual({
      ...current,
      privacy: { ...current.privacy, enabled: true },
      theme: { ...current.theme, bubbles: "round" },
    });
  });
});
