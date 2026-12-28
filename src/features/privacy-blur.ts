import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { COPYABLE_TEXT, SELECTOR_ATTRIBUTES, SELECTOR_REGISTRY } from "../compatibility/selectors";
import type { Settings } from "../settings/schema";
import { BlurReveal, MARKER, OUTERMOST_TARGET } from "./blur-reveal";
import type { FeatureModule } from "./types";

const TARGETS = [
  ["blurMessages", SELECTOR_REGISTRY.messages],
  ["blurPreviews", SELECTOR_REGISTRY.previews],
  ["blurNames", SELECTOR_REGISTRY.names],
  ["blurAvatars", SELECTOR_REGISTRY.avatars],
  ["blurMedia", SELECTOR_REGISTRY.media],
] as const;
const STRENGTH = "--secchats-blur-strength";

type OriginalTarget = { marker: string | null; addedTabStop: boolean };

function restore(element: Element, name: string, value: string | null) {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

function restoreTabStop(element: Element, original: OriginalTarget) {
  if (!original.addedTabStop) return;
  if (element.getAttribute("tabindex") === "0") element.removeAttribute("tabindex");
  original.addedTabStop = false;
}

export class PrivacyBlurFeature implements FeatureModule {
  readonly id = "privacy-blur";
  private app: Element | null = null;
  private selector = "";
  private observer?: MutationObserver;
  private restoreRoot?: () => void;
  private readonly targets = new Map<Element, OriginalTarget>();
  private readonly reveal = new BlurReveal(this.targets);
  readonly conceal = this.reveal.conceal;

  enabled({ privacy }: Settings): boolean {
    return privacy.enabled && TARGETS.some(([key]) => privacy[key]);
  }

  start(settings: Settings, context: ContentScriptContext): void {
    const root = document.documentElement;
    const enabled = root.getAttribute("data-secchats-enabled");
    const mode = root.getAttribute("data-secchats-reveal");
    const strength = root.style.getPropertyValue(STRENGTH);
    const priority = root.style.getPropertyPriority(STRENGTH);
    this.restoreRoot = () => {
      restore(root, "data-secchats-enabled", enabled);
      restore(root, "data-secchats-reveal", mode);
      root.style.setProperty(STRENGTH, strength, priority);
    };
    root.dataset.secchatsEnabled = "true";
    this.update(settings);
    this.observer = new MutationObserver((records) => {
      if (!context.isInvalid) this.refresh(records);
    });
    this.attachApp(document.querySelector(SELECTOR_REGISTRY.app));
  }

  update({ privacy }: Settings): void {
    const root = document.documentElement;
    root.dataset.secchatsReveal = privacy.revealMode;
    root.style.setProperty(STRENGTH, privacy.blurStrength + "px");
    const wasInteractive = this.reveal.interactive;
    this.reveal.update(privacy);

    const selector = TARGETS.filter(([key]) => privacy[key])
      .map(([, value]) => value)
      .join(",");
    if (selector === this.selector && wasInteractive === this.reveal.interactive) return;
    this.conceal();
    this.selector = selector;
    if (this.app) this.scan(this.app);
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.reveal.stop();
    this.detachApp();
    this.restoreRoot?.();
    this.restoreRoot = undefined;
  }

  private detachApp() {
    this.conceal();
    for (const element of this.targets.keys()) this.untag(element);
    this.app = null;
  }

  private attachApp(app: Element | null) {
    const observer = this.observer;
    if (!observer) return;
    observer.disconnect();
    this.detachApp();
    this.app = app;
    if (!this.app) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributeFilter: ["id"],
      });
      return;
    }

    observer.observe(this.app, {
      childList: true,
      subtree: true,
      attributeFilter: [...SELECTOR_ATTRIBUTES, MARKER],
    });
    // A wrapper, not just #app itself, may be replaced during navigation.
    for (let parent = this.app.parentElement; parent; parent = parent.parentElement) {
      observer.observe(parent, { childList: true });
    }
    this.scan(this.app);
  }

  private refresh(records: MutationRecord[]) {
    if (!this.app?.isConnected || !this.app.matches(SELECTOR_REGISTRY.app)) {
      const app = document.querySelector(SELECTOR_REGISTRY.app);
      if (app !== this.app) this.attachApp(app);
      return;
    }

    const changed = new Set<Element>();
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof Element) {
        const target = record.target;
        // Repair page rewrites without rescanning a subtree on every reveal or conceal.
        if (record.attributeName === MARKER) {
          this.reveal.restoreMarker(target);
          continue;
        }
        // Ignore unrelated class churn. Gaining or losing a blur wrapper changes nested tab stops.
        if (
          record.attributeName !== "class" ||
          this.targets.has(target) !== target.matches(this.selector)
        ) {
          changed.add(target);
        }
      }
      // Detached subtrees can still report removals before this batch is delivered.
      if (record.target.isConnected && !this.app.contains(record.target)) continue;
      // A plain-text leaf may become a wrapper (or vice versa) without changing class.
      if (
        record.type === "childList" &&
        record.target instanceof Element &&
        record.target.matches(COPYABLE_TEXT)
      )
        changed.add(record.target);
      for (const node of record.removedNodes) {
        this.reveal.concealWithin(node);
        if (node instanceof Element) changed.add(node);
      }
      for (const node of record.addedNodes) {
        if (node instanceof Element) changed.add(node);
      }
    }
    for (const element of changed) {
      let parent = changed.size > 1 ? element.parentElement : null;
      while (parent && !changed.has(parent)) parent = parent.parentElement;
      if (!parent) this.scan(element);
    }
  }

  private scan(root: Element) {
    this.sync(root);
    const selector = this.app?.contains(root)
      ? this.selector + ",[" + MARKER + "]"
      : "[" + MARKER + "]";
    for (const element of root.querySelectorAll(selector)) this.sync(element);
  }

  private sync(element: Element) {
    if (!this.app?.contains(element) || !element.matches(this.selector)) {
      this.untag(element);
      return;
    }

    let original = this.targets.get(element);
    if (!original) {
      original = { marker: element.getAttribute(MARKER), addedTabStop: false };
      this.targets.set(element, original);
      element.setAttribute(MARKER, "blur");
    }
    // Only add focus to otherwise inaccessible targets, never replace a site's tabindex.
    const focusable =
      this.reveal.interactive &&
      element.matches(OUTERMOST_TARGET) &&
      !element.closest('a[href],button,input,select,textarea,[contenteditable="true"]');
    if (focusable && !element.hasAttribute("tabindex")) {
      element.setAttribute("tabindex", "0");
      original.addedTabStop = true;
    } else if (!focusable) {
      restoreTabStop(element, original);
    }
  }

  private untag(element: Element) {
    const original = this.targets.get(element);
    if (!original) return;
    this.reveal.concealWithin(element);
    restoreTabStop(element, original);
    restore(element, MARKER, original.marker);
    this.targets.delete(element);
  }
}
