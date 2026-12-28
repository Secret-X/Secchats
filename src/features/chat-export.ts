import { EXPORT_SELECTORS as selectors } from "../compatibility/selectors";
import { activeModals, rendered } from "./chat-tools";
import type { ChatText } from "../messaging/export-data";
import { MAX_MESSAGES, MAX_TEXT_LENGTH, MAX_TOTAL_LENGTH } from "../messaging/export-data";

// Walk only visible, marked text. Reading the row's innerText would include quoted replies,
// timestamps and controls. Never read link destinations, alt text or sender metadata.
export function messageText(bubble: Element, maxLength = MAX_TEXT_LENGTH): string {
  const marked = bubble.querySelectorAll(selectors.text);
  const bodies = marked.length ? marked : bubble.querySelectorAll(selectors.fallback);
  const selector = marked.length ? selectors.text : selectors.fallback;
  let text = "";
  for (const body of bodies) {
    if (
      body.parentElement?.closest(selector) ||
      body.closest(selectors.excluded) ||
      !rendered(body)
    )
      continue;

    const walker = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (!(node instanceof HTMLElement) || node.matches(selectors.excluded) || !rendered(node))
          return NodeFilter.FILTER_REJECT;
        return node instanceof HTMLBRElement ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });

    if (text) text += "\n";
    let previousBlock: Element | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const block = node.parentElement?.closest("div, p, li, pre") ?? body;
      if (previousBlock && block !== previousBlock && !text.endsWith("\n")) text += "\n";
      previousBlock = block;
      text += node.nodeValue ?? "\n";
      if (text.length > maxLength) return "";
    }
  }
  return text.trim();
}

// The popup checks structure only. Read message bodies only after Preview export.
function exportScope() {
  if (document.hidden || activeModals().length) return null;
  const chats = document.querySelectorAll(selectors.chat);
  const chat = chats[0];
  if (!chat || chats.length !== 1 || !rendered(chat) || chat.closest(selectors.excluded))
    return null;
  const lists = chat.querySelectorAll(selectors.list);
  if (lists.length > 1) return null;
  const list = lists[0] ?? chat;
  return rendered(list) && !list.closest(selectors.excluded) ? list : null;
}

export function canExportChat(): boolean {
  return !!exportScope()?.querySelector(selectors.bubble);
}

export function collectChatText(): ChatText[] {
  const scope = exportScope();
  if (!scope) return [];
  const bubbles = scope.querySelectorAll(selectors.bubble);
  const records: ChatText[] = [];
  let length = 0;

  // Take the newest eligible rows first; never cut a message in the middle.
  for (let i = bubbles.length - 1; i >= 0 && records.length < MAX_MESSAGES; i--) {
    const bubble = bubbles[i]!;
    if (
      bubble.parentElement?.closest(selectors.bubble) ||
      bubble.closest(selectors.excluded) ||
      bubble.closest(selectors.protected) ||
      bubble.querySelector(selectors.protected) ||
      !rendered(bubble)
    )
      continue;
    const text = messageText(bubble);
    if (!text) continue;
    if (length + text.length > MAX_TOTAL_LENGTH) break;
    length += text.length;
    const direction = bubble.matches(selectors.incoming)
      ? "incoming"
      : bubble.matches(selectors.outgoing)
        ? "outgoing"
        : "unknown";
    const dated = bubble.querySelector(selectors.datedContainer);
    const timestamp =
      bubble.getAttribute("data-timestamp") ??
      (dated && !dated.closest(selectors.excluded) && rendered(dated)
        ? dated.getAttribute("data-timestamp")
        : null);
    const record: ChatText = { direction, text };
    if (timestamp && /^[1-9]\d{9}$/.test(timestamp)) record.timestamp = Number(timestamp);
    records.push(record);
  }
  return records.reverse();
}
