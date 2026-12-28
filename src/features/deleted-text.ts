import {
  DELETION_SELECTORS as selectors,
  EXPORT_SELECTORS as chat,
  TOOL_SELECTORS,
} from "../compatibility/selectors";
import { MAX_DELETED_LENGTH, MAX_DELETED_ROWS } from "../messaging/export-data";
import { messageText } from "./chat-export";
import { activeModals, rendered, visible } from "./chat-tools";

// Only trust WhatsApp-style row IDs that bind a message to one conversation.
function conversation() {
  const chats = document.querySelectorAll(chat.chat);
  if (chats.length !== 1) return null;
  const panel = chats[0]!;
  const lists = panel.querySelectorAll<HTMLElement>(chat.list);
  const list = lists[0];
  if (!list || lists.length !== 1) return null;

  const rows = new Map<string, HTMLElement>();
  let key: string | undefined;
  for (const row of list.querySelectorAll<HTMLElement>(selectors.row)) {
    if (row.parentElement?.closest(selectors.row) || row.closest(chat.excluded)) continue;
    const owner = row.closest(selectors.identity) ?? row.querySelector(selectors.container);
    if (!owner || !list.contains(owner)) continue;
    const id = owner.getAttribute("data-id");
    if (!id || id.length > 256) continue;
    const match =
      /^(true|false)_(\d+(?:-\d+)?@(?:c\.us|g\.us|lid|s\.whatsapp\.net))_[\w.:-]+(?:@[\w.]+)?$/.exec(
        id,
      );
    if (!match) continue;
    if (key && key !== match[2]) return null;
    key = match[2];
    if (match[1] !== "false" || !row.matches(chat.incoming) || row.matches(chat.outgoing)) continue;
    if (rows.has(id)) return null;
    rows.set(id, row);
  }
  return key && rows.size ? { panel, list, key, rows } : null;
}

function canRead() {
  return !document.hidden && !activeModals().length;
}

// A batch can touch the same row many times. List-level changes need a full pass.
function changedRows(changes: MutationRecord[]) {
  const rows = new Set<Element>();
  for (const { target } of changes) {
    const element = target instanceof Element ? target : target.parentElement;
    const row = element?.closest(selectors.row);
    if (!row) return;
    rows.add(row);
  }
  return rows;
}

export class DeletedText {
  // Tie a popup action to the displayed conversation without sending its ID to the worker.
  private readonly offers = new WeakMap<HTMLElement, { key: string; token: string }>();
  private session?: { panel: Element; list: HTMLElement; key: string };
  private readonly entries = new Map<string, { text: string; deleted: boolean }>();
  private readonly observer = new MutationObserver((changes) => this.refresh(changes));
  private readonly onVisibility = () => this.refresh();
  private frame?: number;
  private readonly onScroll = () => {
    if (this.frame !== undefined) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.refresh();
    });
  };

  get active() {
    return !!this.session;
  }

  probe() {
    if (!canRead()) return null;
    const scope = conversation();
    if (!scope || !visible(scope.list)) return null;
    const { list, key } = scope;
    const previous = this.offers.get(list);
    const token = previous?.key === key ? previous.token : crypto.randomUUID();
    this.offers.set(list, { key, token });
    return { active: this.active, token };
  }

  start() {
    if (this.active || !canRead()) return false;
    const scope = conversation();
    if (!scope || !visible(scope.list)) return false;
    const { panel, list, key } = scope;
    this.session = { panel, list, key };
    panel.addEventListener("scroll", this.onScroll, { capture: true, passive: true });
    this.observer.observe(list, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: [
        "data-id",
        "data-icon",
        "data-testid",
        "data-deleted",
        "data-secchats-target",
        "data-ephemeral",
        "data-disappearing",
        "data-view-once",
        "data-quoted-message",
        "class",
        "hidden",
        "aria-hidden",
      ],
    });
    for (let node = list.parentElement; node; node = node.parentElement) {
      this.observer.observe(node, { childList: true, attributeFilter: ["id"] });
    }
    window.addEventListener("pagehide", this.stop);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.capture(scope.rows);
    return true;
  }

  readonly stop = () => {
    this.observer.disconnect();
    this.session?.panel.removeEventListener("scroll", this.onScroll, true);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    window.removeEventListener("pagehide", this.stop);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.entries.clear();
    this.session = undefined;
  };

  read(): string[] {
    if (!this.session || !canRead() || !visible(this.session.list)) return [];
    this.refresh();
    return [...this.entries.values()].filter((item) => item.deleted).map((item) => item.text);
  }

  private refresh(changes?: MutationRecord[]) {
    if (!this.session) return;
    const scope = conversation();
    if (
      !scope ||
      scope.panel !== this.session.panel ||
      scope.list !== this.session.list ||
      scope.key !== this.session.key
    ) {
      this.offers.delete(this.session.list);
      this.stop();
      return;
    }
    if (!canRead() || !visible(scope.list)) return;

    this.capture(scope.rows, changes && changedRows(changes));
  }

  private capture(rows: Map<string, HTMLElement>, changed?: Set<Element>) {
    for (const [id, row] of rows) {
      if (changed && !changed.has(row)) continue;
      const prior = this.entries.get(id);
      const onScreen = visible(row);
      if (!prior && !onScreen) continue;
      if (row.closest(selectors.skip) || row.querySelector(selectors.skip)) {
        this.entries.delete(id);
        continue;
      }
      if (prior?.deleted || !onScreen) continue;
      // Disappearance, list recycling and literal "deleted" text are never evidence of revocation.
      const marker = row.matches(selectors.revoked) ? row : row.querySelector(selectors.revoked);
      if (marker) {
        if (
          prior &&
          !marker.closest(TOOL_SELECTORS.hidden) &&
          !marker.parentElement?.closest(chat.excluded) &&
          rendered(marker)
        )
          prior.deleted = true;
        continue;
      }
      if (
        row.closest(chat.protected) ||
        row.querySelector(chat.protected) ||
        !row.querySelector(chat.text)
      )
        continue;
      const text = messageText(row, MAX_DELETED_LENGTH);
      if (!text) {
        this.entries.delete(id);
        continue;
      }
      this.entries.set(id, { text, deleted: false });
      if (this.entries.size > MAX_DELETED_ROWS)
        this.entries.delete(this.entries.keys().next().value!);
    }
  }
}
