import { AccountPrivacy } from "./AccountPrivacy";
import "./styles/privacy-guide.css";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { RevealMode } from "../settings/schema";
import { BlurControls } from "./BlurControls";
import type { PrivacyProps } from "./BlurControls";
import { RangeField, SectionHeading, Toggle } from "./components";
import { SampleChat } from "./SampleChat";

function PanicShortcut() {
  const [shortcut, setShortcut] = useState<string>();
  useEffect(() => {
    async function readShortcut() {
      try {
        const commands = await browser.commands.getAll();
        setShortcut(commands.find((command) => command.name === "panic-curtain")?.shortcut ?? "");
      } catch {
        setShortcut(undefined);
      }
    }
    void readShortcut();
    window.addEventListener("focus", readShortcut);
    return () => window.removeEventListener("focus", readShortcut);
  }, []);

  return (
    <div className="field">
      <div className="shortcut-heading">
        <h3>Panic curtain</h3>
        {shortcut && <kbd>{shortcut}</kbd>}
      </div>
      <p className="field-description">
        Choose <strong>Hide chats now</strong> in the popup{shortcut ? " or use the shortcut" : ""}{" "}
        to cover this tab, even with blur off. Anyone can show the chats again or reload the tab.
      </p>
      {shortcut === "" && (
        <p className="field-description">
          No shortcut assigned. You can set one in your browser’s extension shortcuts.
        </p>
      )}
    </div>
  );
}

function BlurBehavior({ privacy, updatePrivacy, replacing }: PrivacyProps) {
  return (
    <section className="panel blur-behavior">
      <h3>Blur behavior</h3>
      <RangeField
        id="blur-strength"
        label="Blur strength"
        min={2}
        max={20}
        unit="px"
        value={privacy.blurStrength}
        disabled={replacing}
        onChange={(blurStrength) => updatePrivacy({ blurStrength })}
      />
      <label className="field" htmlFor="reveal-mode">
        <span className="field-label">Reveal</span>
        <select
          id="reveal-mode"
          value={privacy.revealMode}
          disabled={replacing}
          onChange={(event) =>
            updatePrivacy({ revealMode: event.currentTarget.value as RevealMode })
          }
        >
          <option value="hover">On hover or focus</option>
          <option value="click">On click or keyboard activation</option>
          <option value="timed">Timed reveal</option>
          <option value="always">Keep blurred</option>
        </select>
      </label>
      {privacy.revealMode === "timed" && (
        <RangeField
          id="reveal-seconds"
          label="Reveal duration"
          description="Click, tap or press Enter or Space to reveal one item. Press Escape to hide it sooner."
          min={1}
          max={60}
          unit="s"
          value={privacy.revealSeconds}
          disabled={replacing}
          onChange={(revealSeconds) => updatePrivacy({ revealSeconds })}
        />
      )}
    </section>
  );
}

function CurtainControls({ privacy, updatePrivacy, replacing }: PrivacyProps) {
  return (
    <section className="panel curtain-controls">
      <div>
        <Toggle
          id="idle-enabled"
          label="Idle protection"
          description="Cover inactive WhatsApp tabs. Time in the background counts."
          checked={privacy.idleEnabled}
          disabled={replacing}
          onChange={(idleEnabled) => updatePrivacy({ idleEnabled })}
        />
        {privacy.idleEnabled && (
          <RangeField
            id="idle-minutes"
            label="Hide chats after"
            min={1}
            max={60}
            unit="min"
            value={privacy.idleMinutes}
            disabled={replacing}
            onChange={(idleMinutes) => updatePrivacy({ idleMinutes })}
          />
        )}
        <Toggle
          id="header-button"
          label="Chat header shortcut"
          description="Add a “Hide chats” button to the open chat."
          checked={privacy.headerButton}
          disabled={replacing}
          onChange={(headerButton) => updatePrivacy({ headerButton })}
        />
      </div>
      <PanicShortcut />
    </section>
  );
}

export function Privacy(props: PrivacyProps) {
  return (
    <>
      <SectionHeading
        title="Visual privacy"
        description="Blur doesn’t change your read receipts or online status."
      />
      <div className="privacy-layout privacy-layout--full">
        <BlurControls {...props} />
        <div className="preview-column">
          <SampleChat privacy={props.privacy} />
          <BlurBehavior {...props} />
        </div>
      </div>
      <CurtainControls {...props} />
      <AccountPrivacy />
    </>
  );
}
