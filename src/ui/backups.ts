import { download } from "./download";
import { createSettingsBackup, parseSettingsBackup } from "../settings/schema";
import { createThemeBackup, parseThemeBackup } from "../settings/theme";
import type { ChatTheme } from "../settings/theme";
import type { SettingsState } from "./useSettings";
import { normalizeWallpaper } from "./wallpaper";

export function exportFile(state: SettingsState, kind: "theme" | "settings") {
  const { settings, setError, setNotice } = state;
  if (!settings) return;
  setError("");
  setNotice("");
  try {
    const data =
      kind === "theme" ? createThemeBackup(settings.theme) : createSettingsBackup(settings);
    download("secchats-" + kind + ".json", JSON.stringify(data, null, 2), "application/json");
    setNotice("Download requested.");
  } catch {
    setError("Could not download the backup. Check your browser’s download permissions.");
  }
}

async function readJson(file: File): Promise<unknown> {
  if (file.size > 144 * 1024) throw new Error("BACKUP_TOO_LARGE");
  if (!file.name.toLowerCase().endsWith(".json") || (file.type && file.type !== "application/json"))
    throw new Error("NOT_JSON");
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("INVALID_SETTINGS");
  }
}

async function normalizeTheme(theme: ChatTheme) {
  if (theme.wallpaper) theme.wallpaper = await normalizeWallpaper(theme.wallpaper);
  return theme;
}

export async function readTheme(file: File) {
  return normalizeTheme(parseThemeBackup(await readJson(file)));
}

export async function readSettings(file: File) {
  const settings = parseSettingsBackup(await readJson(file));
  settings.theme = await normalizeTheme(settings.theme);
  return settings;
}
