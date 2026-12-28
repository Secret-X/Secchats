import { expect, it } from "vitest";
import {
  isChatSnapshot,
  MAX_TEXT_LENGTH,
  MAX_MESSAGES,
  MAX_TOTAL_LENGTH,
} from "../../src/messaging/export-data";
import { parseExtensionRequest } from "../../src/messaging/protocol";

const row = { direction: "incoming", text: "Fixture", timestamp: 1_800_000_000 };
const snapshot = (...messages: unknown[]) => ({ kind: "chat-snapshot", messages });

it("allows only text, direction and optional epoch seconds in a bounded snapshot", () => {
  expect(isChatSnapshot(snapshot(row, { direction: "unknown", text: "<b>plain</b>" }))).toBe(true);
  for (const bad of [
    null,
    { ...row, text: " " },
    { ...row, timestamp: "yesterday" },
    { ...row, timestamp: 1.5 },
    { ...row, direction: "other" },
    { ...row, sender: "private" },
    { ...row, text: "x".repeat(MAX_TEXT_LENGTH + 1) },
  ]) {
    expect(isChatSnapshot(snapshot(bad))).toBe(false);
  }
  expect(isChatSnapshot(snapshot(...Array(MAX_MESSAGES + 1).fill(row)))).toBe(false);
  const long = { ...row, text: "x".repeat(MAX_TEXT_LENGTH) };
  expect(
    isChatSnapshot(snapshot(...Array(MAX_TOTAL_LENGTH / MAX_TEXT_LENGTH).fill(long), row)),
  ).toBe(false);
});

it("disallows caller supplied tab IDs, selectors and drafts for export or alarm sync", () => {
  for (const type of ["tools.export", "content.export", "reminders.sync"]) {
    const request = { protocolVersion: 1, type, requestId: crypto.randomUUID() };
    expect(parseExtensionRequest(request)).toEqual(request);
    for (const extra of [{ selector: "body" }, { tabId: 1 }, { draft: "private" }])
      expect(parseExtensionRequest({ ...request, ...extra })).toBeNull();
  }
});
