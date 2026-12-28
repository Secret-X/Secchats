import { readTheme, readSettings } from "./backups";
import { normalizeWallpaper } from "./wallpaper";
import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { getSettings, importSettings, resetSettings, saveSettings } from "../messaging/client";
import type { Settings } from "../settings/schema";
import { migrateStoredSettings, SETTINGS_STORAGE_KEY } from "../settings/schema";

function errorText(error: unknown, fallback: string): string {
  switch (error instanceof Error && error.message) {
    case "WALLPAPER_TOO_LARGE":
      return "Image too large. Use up to 5 MiB, 24 megapixels and 8,192 pixels per side.";
    case "INVALID_WALLPAPER":
      return "Choose a valid PNG, JPEG or WebP image.";
    case "NOT_JSON":
      return "Choose a SECCHATS backup in JSON format.";
    case "BACKUP_TOO_LARGE":
      return "This file is too large. Choose a backup up to 144 KiB.";
    case "INVALID_SETTINGS":
      return "These settings are invalid. Check that you chose the right SECCHATS backup.";
    case "UNSUPPORTED_SETTINGS_VERSION":
      return "This version of SECCHATS cannot read those settings. Check for an extension update.";
    case "STORAGE_UNAVAILABLE":
      return "Browser storage is unavailable. Check your browser settings and try again.";
    default:
      return fallback;
  }
}

export type SettingsState = ReturnType<typeof useSettings>;

export function useSettings() {
  // Undefined while loading; null means the stored preferences need recovery.
  const [stored, setStored] = useState<Settings | null>();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const revision = useRef(0);
  const lastWrite = useRef(0);

  useEffect(() => {
    const initial = revision.current;
    function failed(reason: unknown) {
      setStored(null);
      setNotice("");
      setError(errorText(reason, "Could not load settings. Retry before restoring defaults."));
    }
    function changed(changes: Record<string, { newValue?: unknown }>, area: string) {
      if (area !== "local" || !(SETTINGS_STORAGE_KEY in changes)) return;
      revision.current++;
      try {
        setStored(migrateStoredSettings(changes[SETTINGS_STORAGE_KEY].newValue));
        setError("");
      } catch (reason) {
        failed(reason);
      }
    }
    browser.storage.onChanged.addListener(changed);
    void getSettings().then(
      (settings) => {
        if (revision.current === initial) setStored(settings);
      },
      (reason) => {
        if (revision.current === initial) failed(reason);
      },
    );
    return () => {
      revision.current++;
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);

  async function write(operation: () => Promise<Settings>, success = "Saved on this device.") {
    const id = ++lastWrite.current;
    const before = revision.current;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const saved = await operation();
      if (id !== lastWrite.current) return;
      // An intervening storage notification may already contain another tab's newer edit.
      if (revision.current === before) setStored(saved);
      setNotice(success);
    } catch (reason) {
      if (id === lastWrite.current) {
        setError(errorText(reason, "Could not save settings. Try again."));
      }
    } finally {
      if (id === lastWrite.current) {
        setSaving(false);
        setDraft(null);
      }
    }
  }

  const settings = draft ?? stored;

  function commit(next: Settings) {
    if (!settings) return;
    // Keep the slider and keyboard controls responsive while the worker saves each change.
    setDraft(next);
    void write(() => saveSettings(next, settings));
  }

  function importFile(file: File, kind: "settings" | "theme" | "wallpaper" = "settings") {
    if (!settings || saving) return;
    void write(
      async () => {
        if (kind === "settings") return importSettings(await readSettings(file));
        const theme =
          kind === "theme"
            ? await readTheme(file)
            : { ...settings.theme, wallpaper: await normalizeWallpaper(file) };
        return saveSettings({ ...settings, theme }, settings);
      },
      kind === "settings"
        ? "Settings imported."
        : kind === "theme"
          ? "Theme imported."
          : "Wallpaper saved.",
    );
  }

  return {
    settings,
    saving,
    error,
    notice,
    setError,
    setNotice,
    replacing: saving && draft === null,
    updatePrivacy(patch: Partial<Settings["privacy"]>) {
      if (settings) commit({ ...settings, privacy: { ...settings.privacy, ...patch } });
    },
    updateTheme(patch: Partial<Settings["theme"]>) {
      if (settings) commit({ ...settings, theme: { ...settings.theme, ...patch } });
    },
    setAppearance(mode: Settings["appearance"]["mode"]) {
      if (settings) commit({ ...settings, appearance: { mode } });
    },
    importFile,
    reset: () => void write(resetSettings),
  };
}
