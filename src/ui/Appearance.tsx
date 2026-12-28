import { DEFAULT_SETTINGS } from "../settings/schema";
import type { ChatTheme } from "../settings/theme";
import { DEFAULT_THEME } from "../settings/theme";
import { ModePicker, RangeField, SectionHeading, Toggle } from "./components";
import { Presets, ThemeFiles } from "./ThemeFiles";
import { SampleChat } from "./SampleChat";
import type { SettingsState } from "./useSettings";
import "./styles/appearance.css";

export type ThemeControls = Pick<SettingsState, "updateTheme" | "replacing"> & { theme: ChatTheme };

function ThemeSelect<T extends string>({
  id,
  label,
  value,
  disabled,
  choices,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  disabled: boolean;
  choices: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value as T)}
      >
        {(Object.keys(choices) as T[]).map((key) => (
          <option key={key} value={key}>
            {choices[key]}
          </option>
        ))}
      </select>
    </label>
  );
}

function ChatLayout({ theme, updateTheme, replacing }: ThemeControls) {
  return (
    <section className="panel">
      <ThemeSelect
        id="theme-bubbles"
        label="Message corners"
        value={theme.bubbles}
        disabled={replacing}
        choices={{ native: "WhatsApp default", square: "Square", soft: "Soft", round: "Round" }}
        onChange={(bubbles) => updateTheme({ bubbles })}
      />
      <ThemeSelect
        id="theme-scrollbar"
        label="Chat scrollbar"
        value={theme.scrollbar}
        disabled={replacing}
        choices={{ native: "WhatsApp default", accent: "Accent color", thin: "Thin" }}
        onChange={(scrollbar) => updateTheme({ scrollbar })}
      />
      <Toggle
        id="theme-compact"
        label="Compact chat list"
        checked={theme.compact}
        disabled={replacing}
        onChange={(compact) => updateTheme({ compact })}
      />
      <Toggle
        id="theme-hide-channels"
        label="Hide Channels in navigation"
        checked={theme.hideChannels}
        disabled={replacing}
        onChange={(hideChannels) => updateTheme({ hideChannels })}
      />
      <Toggle
        id="theme-hide-communities"
        label="Hide Communities in navigation"
        checked={theme.hideCommunities}
        disabled={replacing}
        onChange={(hideCommunities) => updateTheme({ hideCommunities })}
      />
    </section>
  );
}

function ChatColors({ theme, updateTheme, replacing }: ThemeControls) {
  return (
    <section className="panel">
      <Toggle
        id="theme-enabled"
        label="Use chat theme"
        description="Apply these choices to WhatsApp Web."
        checked={theme.enabled}
        disabled={replacing}
        onChange={(enabled) => updateTheme({ enabled })}
      />
      <Toggle
        id="theme-amoled"
        label="AMOLED black"
        description="Use black backgrounds and light text."
        checked={theme.amoled}
        disabled={replacing}
        onChange={(amoled) => updateTheme({ amoled })}
      />
      <div className="action-row">
        <label className="field-label" htmlFor="theme-accent">
          Accent color
        </label>
        <div className="button-row">
          {theme.accent && (
            <button
              className="text-action"
              disabled={replacing}
              onClick={() => updateTheme({ accent: null })}
            >
              Use default
            </button>
          )}
          <input
            id="theme-accent"
            type="color"
            disabled={replacing}
            value={theme.accent ?? "#008069"}
            onChange={(event) => updateTheme({ accent: event.currentTarget.value })}
          />
        </div>
      </div>
    </section>
  );
}

function ChatText({ theme, updateTheme, replacing }: ThemeControls) {
  return (
    <section className="panel">
      <ThemeSelect
        id="theme-font"
        label="Chat font"
        value={theme.font}
        disabled={replacing}
        choices={{
          native: "WhatsApp default",
          system: "System",
          rounded: "Rounded",
          serif: "Serif",
          mono: "Monospace",
        }}
        onChange={(font) => updateTheme({ font })}
      />
      <RangeField
        id="theme-font-size"
        label="Message size"
        min={12}
        max={24}
        unit="px"
        value={theme.fontSize ?? 16}
        disabled={replacing}
        native={theme.fontSize === null}
        onChange={(fontSize) => updateTheme({ fontSize })}
      />
      {theme.fontSize !== null && (
        <button
          className="text-action"
          disabled={replacing}
          onClick={() => updateTheme({ fontSize: null })}
        >
          Use WhatsApp size
        </button>
      )}
    </section>
  );
}

export function Appearance({ state }: { state: SettingsState }) {
  const { settings, replacing, updateTheme, setAppearance } = state;
  if (!settings) return null;
  const { theme } = settings;
  const controls = { theme, updateTheme, replacing };
  return (
    <>
      <SectionHeading
        title="Appearance"
        description="Choose how SECCHATS looks, then customize WhatsApp Web separately."
      />
      <ModePicker value={settings.appearance.mode} disabled={replacing} onChange={setAppearance} />
      <div className="action-row theme-heading">
        <h3>WhatsApp Web</h3>
        <button
          className="button"
          disabled={state.saving}
          onClick={() => updateTheme(DEFAULT_THEME)}
        >
          Reset chat theme
        </button>
      </div>
      <Presets state={state} />
      <div className="privacy-layout">
        <div className="theme-stack">
          <ChatColors {...controls} />
          <ChatText {...controls} />
          <ThemeFiles state={state} />
        </div>
        <div className="theme-stack">
          <SampleChat privacy={DEFAULT_SETTINGS.privacy} theme={theme} />
          <ChatLayout {...controls} />
        </div>
      </div>
    </>
  );
}
