import { describe, expect, it, vi } from "vitest";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { FeatureRegistry } from "../../src/features/registry";
import { DEFAULT_SETTINGS } from "../../src/settings/schema";

describe("feature registry lifecycle", () => {
  it("starts, updates, and stops only when the module setting changes", () => {
    const feature = {
      id: "privacy-blur",
      enabled: (settings: typeof DEFAULT_SETTINGS) => settings.privacy.enabled,
      start: vi.fn((_settings, _context) => undefined),
      update: vi.fn(),
      stop: vi.fn(),
    };
    const context = {} as ContentScriptContext;
    const registry = new FeatureRegistry([feature], context);

    registry.reconcile(DEFAULT_SETTINGS);
    expect(feature.start).not.toHaveBeenCalled();
    expect(registry.state("privacy-blur")).toBe("off");

    const enabled = {
      ...DEFAULT_SETTINGS,
      privacy: { ...DEFAULT_SETTINGS.privacy, enabled: true },
    };
    registry.reconcile(enabled);
    expect(feature.start).toHaveBeenCalledOnce();
    expect(registry.state("privacy-blur")).toBe("active");

    registry.reconcile(enabled);
    expect(feature.update).toHaveBeenCalledOnce();

    registry.reconcile(DEFAULT_SETTINGS);
    expect(feature.stop).toHaveBeenCalledOnce();
    expect(registry.state("privacy-blur")).toBe("off");
  });

  it("fails closed and reports an error if a module cannot start", () => {
    const feature = {
      id: "privacy-blur",
      enabled: () => true,
      start: vi.fn(() => {
        throw new Error("page content must not be logged");
      }),
      update: vi.fn(),
      stop: vi.fn(),
    };
    const registry = new FeatureRegistry([feature], {} as ContentScriptContext);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    registry.reconcile({
      ...DEFAULT_SETTINGS,
      privacy: { ...DEFAULT_SETTINGS.privacy, enabled: true },
    });

    expect(registry.state("privacy-blur")).toBe("error");
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("keeps failed cleanup pending and retries before a restart", () => {
    const feature = {
      id: "test",
      enabled: () => true,
      start: vi.fn(),
      update: vi.fn(),
      stop: vi.fn().mockImplementationOnce(() => {
        throw new Error("cleanup");
      }),
    };
    const registry = new FeatureRegistry([feature], {} as ContentScriptContext);
    registry.reconcile(DEFAULT_SETTINGS);
    registry.stopAll();
    expect(registry.state("test")).toBe("error");
    registry.reconcile(DEFAULT_SETTINGS);
    expect(feature.stop).toHaveBeenCalledTimes(2);
    expect(feature.start).toHaveBeenCalledTimes(2);
    expect(registry.state("test")).toBe("active");
  });
});
