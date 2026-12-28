import { exportFile } from "./backups";
import type { SettingsState } from "./useSettings";

const presets = [
  { name: "Forest", accent: "#166348", amoled: false, font: "system", bubbles: "soft" },
  { name: "Midnight", accent: "#233668", amoled: true, font: "native", bubbles: "round" },
  { name: "Clay", accent: "#943e29", amoled: false, font: "serif", bubbles: "square" },
] as const;

export function Presets({ state }: { state: SettingsState }) {
  const theme = state.settings?.theme;
  return (
    <div className="button-row presets" role="group" aria-label="Chat theme presets">
      <span>Presets</span>
      {presets.map(({ name, ...tokens }) => (
        <button
          className="button"
          key={name}
          aria-pressed={
            !!theme?.enabled &&
            theme.amoled === tokens.amoled &&
            theme.accent === tokens.accent &&
            theme.font === tokens.font &&
            theme.bubbles === tokens.bubbles
          }
          disabled={state.replacing}
          onClick={() => state.updateTheme({ ...tokens, enabled: true })}
        >
          <span aria-hidden="true" style={{ background: tokens.accent }} />
          {name}
        </button>
      ))}
    </div>
  );
}

export function ThemeFiles({ state }: { state: SettingsState }) {
  return (
    <section className="panel">
      <div className="field">
        <label className="field-label" htmlFor="wallpaper-file">
          Chat wallpaper
        </label>
        <span className="field-description" id="wallpaper-hint">
          PNG, JPEG or WebP up to 5 MiB. Choose a non-private image: WhatsApp Web can see it when
          applied, and both exports include it.
        </span>
        <input
          type="file"
          id="wallpaper-file"
          accept="image/png,image/jpeg,image/webp"
          aria-describedby="wallpaper-hint"
          disabled={state.saving}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) state.importFile(file, "wallpaper");
          }}
        />
        {state.settings?.theme.wallpaper && (
          <button
            className="text-action"
            disabled={state.saving}
            onClick={() => state.updateTheme({ wallpaper: null })}
          >
            Remove wallpaper
          </button>
        )}
      </div>
      <div className="field">
        <label className="field-label" htmlFor="theme-import">
          Import theme
        </label>
        <span className="field-description" id="theme-hint">
          A SECCHATS theme JSON file (up to 144 KiB) replaces only your chat theme, including its
          wallpaper.
        </span>
        <input
          type="file"
          id="theme-import"
          accept=".json,application/json"
          disabled={state.saving}
          aria-describedby="theme-hint"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) state.importFile(file, "theme");
          }}
        />
        <button
          className="button"
          disabled={state.saving}
          onClick={() => exportFile(state, "theme")}
        >
          Export theme
        </button>
      </div>
    </section>
  );
}
