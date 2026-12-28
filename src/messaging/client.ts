import { isChatSnapshot, isDeletedTextResult } from "./export-data";
import { browser } from "wxt/browser";
import type { DeletedAction, ActivePageStatus, ExtensionRequest, ExtensionData } from "./protocol";
import { createRequestId, isActivePageStatus, parseReply } from "./protocol";
import type { Settings } from "../settings/schema";
import { createSettingsBackup } from "../settings/schema";

async function send(request: ExtensionRequest): Promise<ExtensionData> {
  const reply = parseReply(await browser.runtime.sendMessage(request), request.requestId);
  if (!reply) throw new Error("INVALID_MESSAGE");
  if (!reply.ok) throw new Error(reply.error);
  return reply.data;
}

function envelope() {
  return { protocolVersion: 1 as const, requestId: createRequestId() };
}

async function requestSettings(request: ExtensionRequest): Promise<Settings> {
  const data = await send(request);
  if (!("schemaVersion" in data)) throw new Error("INVALID_SETTINGS");
  return data;
}

export function getSettings() {
  return requestSettings({ ...envelope(), type: "settings.get" });
}

export function saveSettings(settings: Settings, previous: Settings) {
  return requestSettings({ ...envelope(), type: "settings.save", settings, previous });
}

export function importSettings(settings: Settings) {
  return requestSettings({
    ...envelope(),
    type: "settings.import",
    backup: createSettingsBackup(settings),
  });
}

export function resetSettings() {
  return requestSettings({ ...envelope(), type: "settings.reset" });
}

async function requestActivePage(
  action:
    | { type: "status.active-page" | "curtain.show" | "tools.rotate" }
    | { type: "tools.download"; token: string }
    | { type: "tools.insert"; text: string },
): Promise<ActivePageStatus> {
  const data = await send({ ...envelope(), ...action });
  if (!isActivePageStatus(data)) throw new Error("INVALID_MESSAGE");
  return data;
}

export function getActivePageStatus() {
  return requestActivePage({ type: "status.active-page" });
}

export function showCurtain() {
  return requestActivePage({ type: "curtain.show" });
}

export async function syncReminders() {
  const reply = await send({ ...envelope(), type: "reminders.sync" });
  if (!("kind" in reply) || reply.kind !== "reminders-synced") throw new Error("INVALID_MESSAGE");
}

export async function previewChat() {
  const data = await send({ ...envelope(), type: "tools.export" });
  if (!isChatSnapshot(data)) throw new Error("TOOL_UNAVAILABLE");
  return data.messages;
}

export async function deletedText(action: DeletedAction, token: string) {
  const data = await send({ ...envelope(), type: "tools.deleted", action, token });
  if (!isDeletedTextResult(data)) throw new Error("TOOL_UNAVAILABLE");
  return data;
}

export function downloadViewer(token: string) {
  return requestActivePage({ type: "tools.download", token });
}

export function rotateImage() {
  return requestActivePage({ type: "tools.rotate" });
}

export function insertReply(text: string) {
  return requestActivePage({ type: "tools.insert", text });
}
