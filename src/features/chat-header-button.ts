import { CHAT_SELECTORS, SELECTOR_REGISTRY } from "../compatibility/selectors";
import type { Settings } from "../settings/schema";
import type { FeatureModule } from "./types";

const MARKER = "data-secchats-hide";

export class ChatHeaderButton implements FeatureModule {
  readonly id = "chat-header-button";
  private button?: HTMLButtonElement;
  private listeners?: AbortController;
  private readonly observer = new MutationObserver(() => this.update());

  constructor(private readonly hide: () => void) {}

  enabled({ privacy }: Settings) {
    return privacy.headerButton;
  }

  start() {
    const button = document.createElement("button");
    button.type = "button";
    button.title = "Hide chats";
    button.setAttribute("aria-label", button.title);
    button.setAttribute(MARKER, "");

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS(icon.namespaceURI, "path");
    path.setAttribute(
      "d",
      "M3 3l18 18M9 5.5Q16 3 22 12q-1 2-3 4M6 7Q3 9 2 12q6 10 15 6M10 10a3 3 0 0 0 4 4",
    );
    icon.append(path);
    button.append(icon);

    this.listeners = new AbortController();
    const { signal } = this.listeners;
    // The surrounding header may open contact details on press.
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      button.addEventListener(type, (event) => event.stopPropagation(), { signal });
    }
    for (const type of ["keydown", "keyup"] as const) {
      button.addEventListener(
        type,
        (event) => {
          if (event.key === "Enter" || event.key === " ") event.stopPropagation();
        },
        { signal },
      );
    }
    button.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        if (event.isTrusted) this.hide();
      },
      { signal },
    );
    this.button = button;
    this.update();
  }

  update() {
    if (!this.button) return;
    this.observer.disconnect();
    const chat = document.querySelector(CHAT_SELECTORS.chat);
    const header = chat?.querySelector(CHAT_SELECTORS.header);
    // A cloned header keeps the markup but not the listeners, even if it is no longer supported.
    for (const clone of header?.querySelectorAll(`:scope > button[${MARKER}]`) ?? []) {
      if (clone !== this.button) clone.remove();
    }
    if (!header || header.closest(CHAT_SELECTORS.interactive)) this.button.remove();
    else if (this.button.parentElement !== header) header.append(this.button);

    // Once a chat exists, watch only its direct header and the path back to the root.
    const root =
      header ?? chat ?? document.querySelector(SELECTOR_REGISTRY.app) ?? document.documentElement;
    for (let node: Element | null = root; node; node = node.parentElement) {
      this.observer.observe(node, {
        childList: true,
        subtree: !chat && node === root,
        attributeFilter: chat ? ["id", "role", "contenteditable", "href"] : ["id"],
      });
    }
  }

  stop() {
    this.observer.disconnect();
    this.listeners?.abort();
    this.listeners = undefined;
    this.button?.remove();
    this.button = undefined;
  }
}
