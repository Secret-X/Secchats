export interface ChatTheme {
  enabled: boolean;
  amoled: boolean;
  accent: string | null;
  font: "native" | "system" | "serif" | "mono" | "rounded";
  fontSize: number | null;
  bubbles: "native" | "square" | "soft" | "round";
  compact: boolean;
  hideChannels: boolean;
  hideCommunities: boolean;
  scrollbar: "native" | "accent" | "thin";
  wallpaper: string | null;
}

export const DEFAULT_THEME: ChatTheme = {
  enabled: false,
  amoled: false,
  accent: null,
  font: "native",
  fontSize: null,
  bubbles: "native",
  compact: false,
  hideChannels: false,
  hideCommunities: false,
  scrollbar: "native",
  wallpaper: null,
};

export const MAX_WALLPAPER_BASE64_LENGTH = 131_072;
const WEBP_PREFIX = "data:image/webp;base64,";

function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function validWallpaper(value: unknown) {
  if (typeof value !== "string" || !value.startsWith(WEBP_PREFIX)) return false;
  const data = value.slice(WEBP_PREFIX.length);
  if (
    data.length < 24 ||
    data.length > MAX_WALLPAPER_BASE64_LENGTH ||
    data.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
  )
    return false;

  // Import decodes and re-encodes the image. Check container and padding here without
  // decoding a whole wallpaper on every settings edit.
  const header = atob(data.slice(0, 16));
  const tail = data.slice(-4);
  return header.startsWith("RIFF") && header.endsWith("WEBP") && btoa(atob(tail)) === tail;
}

export function isChatTheme(value: unknown): value is ChatTheme {
  return (
    hasExactKeys(value, Object.keys(DEFAULT_THEME)) &&
    typeof value.enabled === "boolean" &&
    typeof value.amoled === "boolean" &&
    typeof value.compact === "boolean" &&
    typeof value.hideChannels === "boolean" &&
    typeof value.hideCommunities === "boolean" &&
    (value.accent === null ||
      (typeof value.accent === "string" && /^#[0-9a-f]{6}$/i.test(value.accent))) &&
    typeof value.font === "string" &&
    ["native", "system", "serif", "mono", "rounded"].includes(value.font) &&
    (value.fontSize === null ||
      (typeof value.fontSize === "number" &&
        Number.isInteger(value.fontSize) &&
        value.fontSize >= 12 &&
        value.fontSize <= 24)) &&
    typeof value.bubbles === "string" &&
    ["native", "square", "soft", "round"].includes(value.bubbles) &&
    typeof value.scrollbar === "string" &&
    ["native", "accent", "thin"].includes(value.scrollbar) &&
    (value.wallpaper === null || validWallpaper(value.wallpaper))
  );
}

export function parseTheme(value: unknown): ChatTheme {
  if (!isChatTheme(value)) throw new Error("INVALID_SETTINGS");
  return { ...value };
}

const THEME_BACKUP_FORMAT = "secchats-theme";

export function createThemeBackup(theme: ChatTheme) {
  return { format: THEME_BACKUP_FORMAT, version: 1, theme: parseTheme(theme) } as const;
}

export function parseThemeBackup(value: unknown): ChatTheme {
  if (
    !hasExactKeys(value, ["format", "version", "theme"]) ||
    (value.format !== THEME_BACKUP_FORMAT && value.format !== "chatshade-theme") ||
    value.version !== 1
  ) {
    throw new Error("INVALID_SETTINGS");
  }
  return parseTheme(value.theme);
}
