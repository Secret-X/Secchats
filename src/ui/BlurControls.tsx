import type { Settings } from "../settings/schema";
import type { SettingsState } from "./useSettings";
import { Toggle } from "./components";

export const blurTargets = [
  { key: "blurMessages", label: "Messages", hint: "Text in the open chat", capability: "messages" },
  {
    key: "blurPreviews",
    label: "Chat previews",
    hint: "The latest message in each chat row",
    capability: "previews",
  },
  {
    key: "blurNames",
    label: "Contact and group names",
    hint: "In the chat list and conversation header",
    capability: "names",
  },
  {
    key: "blurAvatars",
    label: "Profile pictures",
    hint: "Avatars in the chat list",
    capability: "avatars",
  },
  {
    key: "blurMedia",
    label: "Media",
    hint: "Images and videos in the open chat",
    capability: "media",
  },
] as const;

export type PrivacyProps = Pick<SettingsState, "updatePrivacy" | "replacing"> & {
  privacy: Settings["privacy"];
};

export function BlurControls({
  privacy,
  updatePrivacy,
  replacing,
  compact = false,
}: PrivacyProps & { compact?: boolean }) {
  const count = blurTargets.filter(({ key }) => privacy[key]).length;
  const summary = !privacy.enabled
    ? "Off. Turn on to blur your selection."
    : count
      ? count + " of " + blurTargets.length + " categories selected"
      : "Choose at least one category below.";

  return (
    <section className="panel blur-controls" aria-label="Blur categories">
      <Toggle
        id="privacy-enabled"
        label={compact ? "Privacy blur" : "Enable privacy blur"}
        description={summary}
        checked={privacy.enabled}
        disabled={replacing}
        onChange={(enabled) => updatePrivacy({ enabled })}
      />
      {blurTargets.map(({ key, label, hint }) => (
        <Toggle
          key={key}
          id={"privacy-" + key}
          label={label}
          description={compact ? undefined : hint}
          checked={privacy[key]}
          disabled={replacing}
          onChange={(checked) => updatePrivacy({ [key]: checked })}
        />
      ))}
    </section>
  );
}
