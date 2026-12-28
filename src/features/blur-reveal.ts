import { SELECTOR_REGISTRY } from "../compatibility/selectors";
import type { Settings } from "../settings/schema";

export const MARKER = "data-secchats-target";
export const OUTERMOST_TARGET = `[${MARKER}]:not([${MARKER}] *)`;

// Click and timed modes reveal at most one target. Hover is handled entirely by CSS.
export class BlurReveal {
  private active: Element | null = null;
  private delayMs = 0;
  private timer?: number;
  private listeners?: AbortController;
  private readonly observer = new MutationObserver(() => this.conceal());

  constructor(private readonly targets: ReadonlyMap<Element, { addedTabStop: boolean }>) {}

  get interactive() {
    return this.listeners !== undefined;
  }

  restoreMarker(target: Element) {
    if (!this.targets.has(target)) return;
    const value = target.getAttribute(MARKER);
    if (target === this.active) {
      if (value !== "revealed") this.conceal();
    } else if (value !== "blur") target.setAttribute(MARKER, "blur");
  }

  update({ revealMode, revealSeconds }: Settings["privacy"]) {
    if (revealMode !== "click" && revealMode !== "timed") {
      this.stop();
      return;
    }
    const delay = revealMode === "timed" ? revealSeconds * 1000 : 0;
    if (delay !== this.delayMs) this.conceal();
    this.delayMs = delay;
    if (this.listeners) return;

    this.listeners = new AbortController();
    const { signal } = this.listeners;
    const options = { capture: true, signal };
    document.addEventListener("click", this.reveal, options);
    document.addEventListener("keydown", this.onKeyDown, options);
    document.addEventListener("pointerout", this.onLeave, options);
    document.addEventListener("focusout", this.onLeave, options);
    document.addEventListener("visibilitychange", this.conceal, options);
    window.addEventListener("blur", this.conceal, { signal });
    window.addEventListener("pagehide", this.conceal, options);
    window.navigation?.addEventListener("navigate", this.conceal, options);
  }

  stop() {
    this.conceal();
    this.listeners?.abort();
    this.listeners = undefined;
    this.delayMs = 0;
  }

  concealWithin(node: Node) {
    if (this.active && node.contains(this.active)) this.conceal();
  }

  readonly conceal = () => {
    if (!this.active) return;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.observer.disconnect();
    this.active.setAttribute(MARKER, "blur");
    this.active = null;
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return this.conceal();
    if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Enter" || event.key === " ") this.reveal(event);
  };

  private readonly onLeave = (event: FocusEvent | PointerEvent) => {
    if (this.delayMs && event.type === "pointerout") return;
    if (!(event.target instanceof Node) || !this.active?.contains(event.target)) return;
    if (event.relatedTarget instanceof Node && this.active.contains(event.relatedTarget)) return;
    this.conceal();
  };

  private readonly reveal = (event: MouseEvent | KeyboardEvent) => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    this.conceal();
    const target = event.target.closest(OUTERMOST_TARGET);
    if (!target) return;
    const original = this.targets.get(target);
    if (!original) return;
    if (event instanceof KeyboardEvent && original.addedTabStop && event.target === target) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.active = target;
    target.setAttribute(MARKER, "revealed");
    if (this.delayMs) this.timer = window.setTimeout(this.conceal, this.delayMs);

    // Virtualized rows can change identity without leaving the DOM.
    this.observer.observe(target, {
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: ["src", "srcset", "poster", "title", "data-id", "data-testid"],
    });
    for (
      let parent = target.parentElement;
      parent && !parent.matches(SELECTOR_REGISTRY.app);
      parent = parent.parentElement
    ) {
      this.observer.observe(parent, { attributeFilter: ["data-id", "data-testid"] });
    }
  };
}
