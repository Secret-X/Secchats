export const MAX_DELETED_ROWS = 50;
export const MAX_DELETED_LENGTH = 2000;

export type DeletedTextResult = { kind: "deleted-text"; active: boolean; messages: string[] };

export function isDeletedTextResult(value: unknown): value is DeletedTextResult {
  return (
    !!value &&
    typeof value === "object" &&
    Object.keys(value).length === 3 &&
    "kind" in value &&
    value.kind === "deleted-text" &&
    "active" in value &&
    typeof value.active === "boolean" &&
    "messages" in value &&
    Array.isArray(value.messages) &&
    value.messages.length <= (value.active ? MAX_DELETED_ROWS : 0) &&
    value.messages.every(
      (text) =>
        typeof text === "string" && text.length <= MAX_DELETED_LENGTH && text.trim().length > 0,
    )
  );
}

export const MAX_MESSAGES = 200;
export const MAX_TEXT_LENGTH = 4000;
export const MAX_TOTAL_LENGTH = 100_000;

export interface ChatText {
  direction: "incoming" | "outgoing" | "unknown";
  text: string;
  timestamp?: number;
}

export type ChatSnapshot = { kind: "chat-snapshot"; messages: ChatText[] };

export function isChatSnapshot(value: unknown): value is ChatSnapshot {
  if (
    !value ||
    typeof value !== "object" ||
    Object.keys(value).length !== 2 ||
    !("kind" in value) ||
    value.kind !== "chat-snapshot" ||
    !("messages" in value) ||
    !Array.isArray(value.messages) ||
    value.messages.length > MAX_MESSAGES
  )
    return false;
  let total = 0;
  for (const row of value.messages) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      Object.keys(row).some(
        (key) => key !== "direction" && key !== "text" && key !== "timestamp",
      ) ||
      (row.direction !== "incoming" &&
        row.direction !== "outgoing" &&
        row.direction !== "unknown") ||
      typeof row.text !== "string" ||
      !row.text.trim() ||
      row.text.length > MAX_TEXT_LENGTH ||
      ("timestamp" in row &&
        (!Number.isInteger(row.timestamp) ||
          row.timestamp < 1_000_000_000 ||
          row.timestamp > 9_999_999_999))
    )
      return false;
    total += row.text.length;
    if (total > MAX_TOTAL_LENGTH) return false;
  }
  return true;
}
