import type { Settings } from "../settings/schema";
import { accentInk, BUBBLE_RADII, THEME_FONTS } from "../features/theme-colors";
import { blurTargets } from "./BlurControls";

export function SampleChat({
  privacy,
  theme,
}: {
  privacy: Settings["privacy"];
  theme?: Settings["theme"];
}) {
  const active = theme?.enabled ? theme : undefined;
  const accent = active?.accent;
  const hasBlur = privacy.enabled && blurTargets.some(({ key }) => privacy[key]);
  const blur = (selected: boolean) =>
    privacy.enabled && selected ? { filter: "blur(" + privacy.blurStrength + "px)" } : undefined;

  return (
    <figure className="sample" data-amoled={active?.amoled}>
      <figcaption>
        Sample chat{" "}
        <span>
          {theme
            ? active
              ? "Theme on"
              : "Theme off"
            : hasBlur
              ? privacy.blurStrength + " px"
              : "Blur off"}
        </span>
      </figcaption>
      <div
        className="sample-row"
        aria-hidden="true"
        style={{
          fontFamily: active && THEME_FONTS[active.font],
          paddingBlock: active?.compact ? 4 : undefined,
        }}
      >
        <span className="sample-avatar" style={blur(privacy.blurAvatars)}>
          WH
        </span>
        <div>
          <strong style={blur(privacy.blurNames)}>Weekend hikers</strong>
          <span style={blur(privacy.blurPreviews)}>See you at the trailhead!</span>
        </div>
        <span>8:42</span>
      </div>
      <div
        className="sample-chat"
        aria-hidden="true"
        style={{
          backgroundImage: active?.wallpaper ? 'url("' + active.wallpaper + '")' : undefined,
        }}
      >
        <div
          className="sample-bubble"
          style={{
            backgroundColor: accent ?? undefined,
            borderRadius: active && BUBBLE_RADII[active.bubbles],
            color: accent ? accentInk(accent) : undefined,
            fontFamily: active && THEME_FONTS[active.font],
            fontSize: active?.fontSize ?? undefined,
          }}
        >
          <svg viewBox="0 0 92 60" style={blur(privacy.blurMedia)}>
            <rect width="92" height="60" fill="#bcdad6" />
            <circle cx="67" cy="17" r="9" fill="#fff3bd" />
            <path d="M0 39 31 9l22 23 9-8 30 26v10H0Z" fill="#568780" />
            <path d="m19 21 12-12 11 12-8-4-4 5-4-4Z" fill="#f7faf2" />
            <path d="M0 34q37 21 92-7v33H0Z" fill="#315b51" />
            <path d="M0 48q40-10 92 5v7H0Z" fill="#82afa4" />
          </svg>
          <span style={blur(privacy.blurMessages)}>Found our route.</span>
        </div>
      </div>
    </figure>
  );
}
