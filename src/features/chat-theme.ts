import type { Settings } from "../settings/schema";
import { accentInk, BUBBLE_RADII, THEME_FONTS } from "./theme-colors";
import type { FeatureModule } from "./types";

const MARKER = "data-secchats-theme";

export class ChatThemeFeature implements FeatureModule {
  readonly id = "chat-theme";
  private previousMarker: string | null = null;
  private wallpaper: string | null = null;
  private readonly originals = new Map<string, { value: string; priority: string }>();

  enabled({ theme }: Settings) {
    return theme.enabled;
  }

  start(settings: Settings) {
    this.previousMarker = document.documentElement.getAttribute(MARKER);
    this.update(settings);
  }

  update({ theme }: Settings) {
    const root = document.documentElement;
    const tokens = [];
    if (theme.amoled) tokens.push("amoled");
    if (theme.accent) tokens.push("accent");
    if (theme.font !== "native") tokens.push("font");
    if (theme.fontSize !== null) tokens.push("size");
    if (theme.bubbles !== "native") tokens.push("bubbles");
    if (theme.compact) tokens.push("compact");
    if (theme.hideChannels) tokens.push("hide-channels");
    if (theme.hideCommunities) tokens.push("hide-communities");
    if (theme.scrollbar !== "native") tokens.push("scrollbar-" + theme.scrollbar);

    this.setToken("--secchats-accent", theme.accent);
    this.setToken("--secchats-on-accent", theme.accent && accentInk(theme.accent));
    this.setToken("--secchats-font", theme.font === "native" ? null : THEME_FONTS[theme.font]);
    this.setToken("--secchats-size", theme.fontSize === null ? null : theme.fontSize + "px");

    this.setToken("--secchats-radius", BUBBLE_RADII[theme.bubbles] || null);
    const thumb = theme.accent ?? "#19764a";
    this.setToken(
      "--secchats-scrollbar",
      theme.scrollbar === "accent" ? thumb + " " + accentInk(thumb) : null,
    );

    if (theme.wallpaper) tokens.push("wallpaper");
    // Only schema-validated WebP data URLs reach here. Avoid reserializing on slider edits.
    if (this.wallpaper !== theme.wallpaper) {
      this.setToken("--secchats-wallpaper", theme.wallpaper && 'url("' + theme.wallpaper + '")');
      this.wallpaper = theme.wallpaper;
    }

    const marker = tokens.join(" ");
    if (root.getAttribute(MARKER) !== marker) root.setAttribute(MARKER, marker);
  }

  stop() {
    const root = document.documentElement;
    if (this.previousMarker === null) root.removeAttribute(MARKER);
    else root.setAttribute(MARKER, this.previousMarker);
    for (const name of this.originals.keys()) this.setToken(name, null);
    this.wallpaper = null;
  }

  // Restore only properties we changed, including their original !important flags.
  private setToken(name: string, value: string | null) {
    const style = document.documentElement.style;
    const original = this.originals.get(name);
    if (value === null) {
      if (original) {
        style.setProperty(name, original.value, original.priority);
        this.originals.delete(name);
      }
      return;
    }
    const current = style.getPropertyValue(name);
    if (!original)
      this.originals.set(name, { value: current, priority: style.getPropertyPriority(name) });
    if (current !== value) style.setProperty(name, value);
  }
}
