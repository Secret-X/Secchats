import type { Settings } from "../settings/schema";
import type { FeatureModule } from "./types";

type Reason = "idle" | "panic";

// The registry controls idle monitoring only. Manual cover works even with all preferences off.
export class PrivacyCurtain implements FeatureModule {
  readonly id = "idle-protection";
  idleFailed = false;
  private listeners?: AbortController;
  private timer?: number;
  private delay = 0;
  private lastInput = 0;
  private cover?: { dialog: HTMLDialogElement; reason: Reason; observer: MutationObserver };

  constructor(private readonly conceal: () => void) {}

  get state() {
    const dialog = this.cover?.dialog;
    return this.cover && dialog?.isConnected && dialog.open && dialog.matches(":modal")
      ? this.cover.reason
      : "off";
  }

  enabled({ privacy }: Settings) {
    return privacy.idleEnabled;
  }

  start(settings: Settings) {
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel"]) {
      window.addEventListener(type, this.activity, { capture: true, passive: true, signal });
    }
    document.addEventListener("visibilitychange", this.check, { signal });
    window.addEventListener("pageshow", this.check, { signal });
    window.addEventListener("focus", this.check, { signal });
    this.lastInput = Date.now();
    this.update(settings);
  }

  update({ privacy }: Settings) {
    const delay = privacy.idleMinutes * 60_000;
    if (delay === this.delay) return;
    this.delay = delay;
    this.check();
  }

  stop() {
    this.listeners?.abort();
    this.listeners = undefined;
    window.clearTimeout(this.timer);
    this.delay = 0;
    this.idleFailed = false;
    if (this.cover?.reason === "idle") this.dismiss();
  }

  private readonly activity = (event: Event) => {
    if (!event.isTrusted || document.hidden || this.cover) return;
    const now = Date.now();
    // A suspended tab may receive input before its overdue timer runs.
    if (now < this.lastInput || now - this.lastInput >= this.delay) {
      this.show("idle");
      event.stopImmediatePropagation();
    } else this.lastInput = now;
  };

  private readonly check = () => {
    window.clearTimeout(this.timer);
    if (!this.listeners || this.cover) return;
    const remaining = this.delay - (Date.now() - this.lastInput);
    // A backward wall-clock change must not defer protection indefinitely.
    if (remaining <= 0 || remaining > this.delay) this.show("idle");
    else this.timer = window.setTimeout(this.check, remaining);
  };

  show(reason: Reason) {
    if (this.state !== "off" && this.cover) {
      // A repeated shortcut can only strengthen an idle cover, never reveal the tab.
      if (reason === "panic") this.cover.reason = "panic";
      return;
    }
    this.conceal();
    this.dismiss();
    const dialog = document.createElement("dialog");
    dialog.setAttribute("data-secchats-curtain", "");
    dialog.setAttribute("aria-labelledby", "secchats-curtain-title");
    dialog.setAttribute("aria-describedby", "secchats-curtain-hint");
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    dialog.addEventListener("keydown", (event) => event.stopPropagation());

    const title = document.createElement("h2");
    title.id = "secchats-curtain-title";
    title.textContent = "Chats hidden";
    // Don't focus the button: a stray Enter or Space must not dismiss a new curtain.
    title.tabIndex = -1;
    title.autofocus = true;
    const hint = document.createElement("p");
    hint.id = "secchats-curtain-hint";
    hint.textContent = "This tab is covered, not locked. Anyone can show the chats.";
    const resume = document.createElement("button");
    resume.type = "button";
    resume.textContent = "Show chats";
    resume.addEventListener("click", (event) => {
      if (event.isTrusted && this.cover?.dialog === dialog) this.dismiss();
    });
    dialog.append(title, hint, resume);
    document.documentElement.append(dialog);
    // A host can remove the dialog without closing it, or dispatch a spurious close event.
    const observer = new MutationObserver(() => {
      if (this.state === "off") this.dismiss();
    });
    observer.observe(document.documentElement, { childList: true });
    observer.observe(dialog, { attributeFilter: ["open"] });
    this.cover = { dialog, reason, observer };
    try {
      dialog.showModal();
      window.clearTimeout(this.timer);
      this.idleFailed = false;
    } catch {
      // An inactive document may reject showModal. Recheck on visibility/focus.
      observer.disconnect();
      this.cover = undefined;
      dialog.remove();
      if (reason === "idle") this.idleFailed = true;
    }
  }

  dismiss() {
    if (!this.cover) return;
    const { dialog, observer } = this.cover;
    observer.disconnect();
    dialog.close();
    dialog.remove();
    this.cover = undefined;
    this.lastInput = Date.now();
    this.check();
  }
}
