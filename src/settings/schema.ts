import { DEFAULT_THEME, isChatTheme } from "./theme";
import type { ChatTheme } from "./theme";

// Keep the original storage key so existing profiles retain their preferences.
export const SETTINGS_STORAGE_KEY = "chatshade.settings";
export const SETTINGS_BACKUP_FORMAT = "secchats-settings";
export const CURRENT_SETTINGS_VERSION = 4;

export type AppearanceMode = "system" | "light" | "dark";
export type RevealMode = "hover" | "click" | "timed" | "always";

export interface Settings {
  schemaVersion: typeof CURRENT_SETTINGS_VERSION;
  appearance: { mode: AppearanceMode };
  theme: ChatTheme;
  privacy: {
    enabled: boolean;
    blurMessages: boolean;
    blurPreviews: boolean;
    blurNames: boolean;
    blurAvatars: boolean;
    blurMedia: boolean;
    blurStrength: number;
    revealMode: RevealMode;
    revealSeconds: number;
    idleEnabled: boolean;
    idleMinutes: number;
    headerButton: boolean;
  };
}

export interface SettingsBackup {
  format: typeof SETTINGS_BACKUP_FORMAT;
  version: typeof CURRENT_SETTINGS_VERSION;
  settings: Settings;
}

const V1_PRIVACY = {
  enabled: false,
  blurMessages: true,
  blurPreviews: true,
  blurNames: false,
  blurAvatars: false,
  blurMedia: false,
  blurStrength: 6,
  revealMode: "hover",
} as const;
const TIMER_DEFAULTS = { revealSeconds: 5, idleEnabled: false, idleMinutes: 5 };

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: CURRENT_SETTINGS_VERSION,
  appearance: { mode: "system" },
  theme: { ...DEFAULT_THEME },
  privacy: { ...V1_PRIVACY, ...TIMER_DEFAULTS, headerButton: false },
};

export class SettingsValidationError extends Error {
  constructor(readonly code: "INVALID_SETTINGS" | "UNSUPPORTED_SETTINGS_VERSION") {
    super(code);
    this.name = "SettingsValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function validDuration(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 60;
}

export function parseSettings(value: unknown): Settings {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["schemaVersion", "appearance", "privacy", "theme"])
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  if (
    value.schemaVersion !== CURRENT_SETTINGS_VERSION ||
    !isChatTheme(value.theme) ||
    !isRecord(value.appearance) ||
    !isRecord(value.privacy)
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  if (
    !hasOnlyKeys(value.appearance, ["mode"]) ||
    typeof value.appearance.mode !== "string" ||
    !["system", "light", "dark"].includes(value.appearance.mode)
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }

  const privacy = value.privacy;
  if (
    !hasOnlyKeys(privacy, Object.keys(DEFAULT_SETTINGS.privacy)) ||
    typeof privacy.enabled !== "boolean" ||
    typeof privacy.blurMessages !== "boolean" ||
    typeof privacy.blurPreviews !== "boolean" ||
    typeof privacy.blurNames !== "boolean" ||
    typeof privacy.blurAvatars !== "boolean" ||
    typeof privacy.blurMedia !== "boolean" ||
    typeof privacy.idleEnabled !== "boolean" ||
    typeof privacy.headerButton !== "boolean" ||
    !validDuration(privacy.idleMinutes) ||
    !validDuration(privacy.revealSeconds) ||
    typeof privacy.blurStrength !== "number" ||
    !Number.isInteger(privacy.blurStrength) ||
    privacy.blurStrength < 2 ||
    privacy.blurStrength > 20 ||
    typeof privacy.revealMode !== "string" ||
    !["hover", "click", "timed", "always"].includes(privacy.revealMode)
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }

  return {
    schemaVersion: CURRENT_SETTINGS_VERSION,
    appearance: { mode: value.appearance.mode as AppearanceMode },
    theme: { ...value.theme },
    privacy: {
      enabled: privacy.enabled,
      blurMessages: privacy.blurMessages,
      blurPreviews: privacy.blurPreviews,
      blurNames: privacy.blurNames,
      blurAvatars: privacy.blurAvatars,
      blurMedia: privacy.blurMedia,
      blurStrength: privacy.blurStrength,
      revealMode: privacy.revealMode as RevealMode,
      revealSeconds: privacy.revealSeconds,
      idleEnabled: privacy.idleEnabled,
      idleMinutes: privacy.idleMinutes,
      headerButton: privacy.headerButton,
    },
  };
}

function migrateV0(value: Record<string, unknown>): Settings {
  const {
    schemaVersion,
    appearanceMode = "system",
    privacyEnabled,
    blurIntensity,
    ...privacy
  } = value;
  if (
    (schemaVersion === undefined && !Object.keys(value).length) ||
    ("privacyEnabled" in value && "enabled" in privacy) ||
    ("blurIntensity" in value && "blurStrength" in privacy)
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  return migrateV1({
    schemaVersion: 1,
    appearance: { mode: appearanceMode },
    privacy: {
      ...V1_PRIVACY,
      ...privacy,
      ...("privacyEnabled" in value && { enabled: privacyEnabled }),
      ...("blurIntensity" in value && { blurStrength: blurIntensity }),
    },
  });
}

function migrateV1(value: Record<string, unknown>): Settings {
  // A legacy record cannot opt the user into new behavior or hide malformed timer fields.
  if (
    !isRecord(value.privacy) ||
    !hasOnlyKeys(value.privacy, Object.keys(V1_PRIVACY)) ||
    value.privacy.revealMode === "timed"
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  return migrateV2({
    ...value,
    schemaVersion: 2,
    privacy: { ...value.privacy, ...TIMER_DEFAULTS },
  });
}

function migrateV2(value: Record<string, unknown>): Settings {
  if ("theme" in value) throw new SettingsValidationError("INVALID_SETTINGS");
  return migrateV3({ ...value, schemaVersion: 3, theme: DEFAULT_THEME });
}

function migrateV3(value: Record<string, unknown>): Settings {
  if (!isRecord(value.privacy) || "headerButton" in value.privacy) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  return parseSettings({
    ...value,
    schemaVersion: CURRENT_SETTINGS_VERSION,
    privacy: { ...value.privacy, headerButton: false },
  });
}

// Apply only fields edited by this UI, preserving concurrent changes from other pages.
function mergeChanges<T extends object>(current: T, next: T, previous: T): T {
  const merged = { ...current };
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (next[key] !== previous[key]) merged[key] = next[key];
  }
  return merged;
}

export function mergeSettings(current: Settings, next: Settings, previous: Settings): Settings {
  return {
    schemaVersion: CURRENT_SETTINGS_VERSION,
    appearance: mergeChanges(current.appearance, next.appearance, previous.appearance),
    privacy: mergeChanges(current.privacy, next.privacy, previous.privacy),
    theme: mergeChanges(current.theme, next.theme, previous.theme),
  };
}

export function migrateStoredSettings(value: unknown): Settings {
  if (value === undefined) return DEFAULT_SETTINGS;
  if (!isRecord(value)) throw new SettingsValidationError("INVALID_SETTINGS");
  const version = value.schemaVersion;
  if (version === CURRENT_SETTINGS_VERSION) return parseSettings(value);
  if (version === 3) return migrateV3(value);
  if (version === 2) return migrateV2(value);
  if (version === 1) return migrateV1(value);
  if (version === undefined || version === 0) return migrateV0(value);
  throw new SettingsValidationError("UNSUPPORTED_SETTINGS_VERSION");
}

export function parseSettingsBackup(value: unknown): Settings {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["format", "version", "settings"]) ||
    (value.format !== SETTINGS_BACKUP_FORMAT && value.format !== "chatshade-settings") ||
    typeof value.version !== "number" ||
    ![1, 2, 3, CURRENT_SETTINGS_VERSION].includes(value.version) ||
    !isRecord(value.settings) ||
    value.settings.schemaVersion !== value.version
  ) {
    throw new SettingsValidationError("INVALID_SETTINGS");
  }
  return migrateStoredSettings(value.settings);
}

export function createSettingsBackup(settings: Settings): SettingsBackup {
  return {
    format: SETTINGS_BACKUP_FORMAT,
    version: CURRENT_SETTINGS_VERSION,
    settings: parseSettings(settings),
  };
}
