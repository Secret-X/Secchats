import type { Settings } from "../settings/schema";
import type { ContentScriptContext } from "wxt/utils/content-script-context";

export interface FeatureModule {
  id: string;
  enabled(settings: Settings): boolean;
  start(settings: Settings, context: ContentScriptContext): void;
  update(settings: Settings): void;
  stop(): void;
}
