import type { FeatureModule } from "./types";
import type { Settings } from "../settings/schema";
import type { ContentScriptContext } from "wxt/utils/content-script-context";

export type FeatureState = "off" | "active" | "error";

export class FeatureRegistry {
  private readonly running = new Set<string>();
  private readonly states = new Map<string, FeatureState>();

  constructor(
    private readonly modules: readonly FeatureModule[],
    private readonly context: ContentScriptContext,
  ) {
    for (const feature of modules) this.states.set(feature.id, "off");
  }

  reconcile(settings: Settings): void {
    for (const feature of this.modules) {
      if (
        this.state(feature.id) === "error" &&
        this.running.has(feature.id) &&
        !this.stop(feature)
      ) {
        continue;
      }
      const active = this.running.has(feature.id);
      let enabled: boolean;

      try {
        enabled = feature.enabled(settings);
      } catch {
        if (active) this.stop(feature);
        this.states.set(feature.id, "error");
        continue;
      }

      if (!enabled) {
        const stopped = !active || this.stop(feature);
        this.states.set(feature.id, stopped ? "off" : "error");
        continue;
      }

      try {
        if (active) feature.update(settings);
        else {
          feature.start(settings, this.context);
          this.running.add(feature.id);
        }
        this.states.set(feature.id, "active");
      } catch {
        this.stop(feature);
        this.states.set(feature.id, "error");
      }
    }
  }

  state(id: string): FeatureState {
    return this.states.get(id) ?? "off";
  }

  stopAll(): void {
    for (const feature of this.modules) {
      const stopped = !this.running.has(feature.id) || this.stop(feature);
      this.states.set(feature.id, stopped ? "off" : "error");
    }
  }

  private stop(feature: FeatureModule): boolean {
    try {
      feature.stop();
      this.running.delete(feature.id);
      return true;
    } catch {
      // Keep failed cleanup pending rather than reporting the feature as off.
      this.running.add(feature.id);
      return false;
    }
  }
}
