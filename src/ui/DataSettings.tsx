import { exportFile } from "./backups";
import { RestoreButton, SectionHeading } from "./components";
import type { SettingsState } from "./useSettings";

export function DataSettings({ state }: { state: SettingsState }) {
  const { settings, saving, reset, importFile } = state;
  if (!settings) return null;
  return (
    <>
      <SectionHeading
        title="Settings and data"
        description="Backups include your preferences and wallpaper, not your chats, notes, replies or reminders."
      />
      <section className="panel">
        <div className="action-row">
          <div>
            <h3>Export settings</h3>
            <p>Download your preferences as a JSON file.</p>
          </div>
          <button
            className="button"
            disabled={saving}
            onClick={() => exportFile(state, "settings")}
          >
            Export
          </button>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="settings-import">
            Import settings
          </label>
          <span id="import-hint" className="field-description">
            Choose a SECCHATS JSON file up to 144 KiB. It will replace your current settings.
          </span>
          <input
            id="settings-import"
            type="file"
            aria-describedby="import-hint"
            accept=".json,application/json"
            disabled={saving}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) importFile(file);
            }}
          />
        </div>
        <div className="action-row">
          <div>
            <h3>Restore defaults</h3>
            <p>Turn off blur and idle protection and reset your preferences.</p>
          </div>
          <RestoreButton disabled={saving} reset={reset} />
        </div>
      </section>
    </>
  );
}
