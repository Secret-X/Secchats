import { isChatSnapshot, isDeletedTextResult } from "../messaging/export-data";
import type { ChatSnapshot, DeletedTextResult } from "../messaging/export-data";
import { reconcileReminders } from "./reminder-alarms";
import { browser } from "wxt/browser";
import type {
  ActivePageStatus,
  DeletedAction,
  ExtensionData,
  ExtensionErrorCode,
  ExtensionReply,
} from "../messaging/protocol";
import {
  createRequestId,
  isContentCapabilities,
  parseExtensionRequest,
  parseReply,
} from "../messaging/protocol";
import type { Settings } from "../settings/schema";
import {
  CURRENT_SETTINGS_VERSION,
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsValidationError,
  migrateStoredSettings,
  mergeSettings,
} from "../settings/schema";

type MessageSender = {
  id?: string;
  url?: string;
  frameId?: number;
  tab?: { id?: number };
};

type ActiveTab = { id?: number; url?: string; active?: boolean };

let settingsOperations = Promise.resolve();

function serializeSettingsOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = settingsOperations.then(operation);
  settingsOperations = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function success(requestId: string, data: ExtensionData): ExtensionReply {
  return { protocolVersion: 1, requestId, ok: true, data };
}

function failure(requestId: string, error: ExtensionErrorCode): ExtensionReply {
  return { protocolVersion: 1, requestId, ok: false, error };
}

function isExtensionPage(sender: MessageSender): boolean {
  const page = sender.url?.split(/[?#]/, 1)[0];
  return (
    sender.id === browser.runtime.id &&
    (page === browser.runtime.getURL("/options.html") ||
      page === browser.runtime.getURL("/popup.html"))
  );
}

function isWhatsAppContentScript(sender: MessageSender): boolean {
  return (
    sender.id === browser.runtime.id &&
    typeof sender.tab?.id === "number" &&
    sender.frameId === 0 &&
    isWhatsAppUrl(sender.url)
  );
}

function isWhatsAppUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === "https://web.whatsapp.com";
  } catch {
    return false;
  }
}

async function writeSettings(settings: Settings): Promise<Settings> {
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
  return settings;
}

async function readSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
  const raw = stored[SETTINGS_STORAGE_KEY];
  const settings = migrateStoredSettings(raw);
  if (
    typeof raw === "object" &&
    raw &&
    "schemaVersion" in raw &&
    raw.schemaVersion === CURRENT_SETTINGS_VERSION
  ) {
    return settings;
  }
  return writeSettings(settings);
}

async function sendToActivePage(
  request:
    | { type: "content.get-status" | "content.show-curtain" | "content.rotate" | "content.export" }
    | { type: "content.deleted"; action: DeletedAction; token: string }
    | { type: "content.download"; token: string }
    | { type: "content.insert"; text: string },
  requestId: string,
  commandTab?: ActiveTab,
): Promise<ActivePageStatus | ChatSnapshot | DeletedTextResult> {
  try {
    const tab = commandTab ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0];
    if (tab?.id === undefined || tab.id < 0 || tab.active === false || !isWhatsAppUrl(tab.url)) {
      return { kind: "not-whatsapp" };
    }

    const response = await browser.tabs.sendMessage(
      tab.id,
      {
        protocolVersion: 1,
        requestId,
        ...request,
      },
      { frameId: 0 },
    );
    const reply = parseReply(response, requestId);
    if (request.type === "content.deleted") {
      return reply?.ok &&
        isDeletedTextResult(reply.data) &&
        reply.data.active === (request.action !== "stop") &&
        (request.action === "read" || !reply.data.messages.length)
        ? reply.data
        : { kind: "content-unavailable" };
    }
    if (request.type === "content.export") {
      return reply?.ok && isChatSnapshot(reply.data) ? reply.data : { kind: "content-unavailable" };
    }
    if (
      !reply?.ok ||
      !isContentCapabilities(reply.data) ||
      (request.type === "content.show-curtain" && reply.data.curtain === "off")
    ) {
      return { kind: "content-unavailable" };
    }
    const phase = reply.data.app && reply.data.chatList ? "ready" : "loading";
    return { kind: "ready", phase, capabilities: reply.data };
  } catch {
    return { kind: "content-unavailable" };
  }
}

async function handleRequest(raw: unknown, sender: MessageSender): Promise<ExtensionReply> {
  const request = parseExtensionRequest(raw);
  if (!request) return failure("", "INVALID_MESSAGE");

  const fromUi = isExtensionPage(sender);
  const fromContent = isWhatsAppContentScript(sender);
  if (!fromUi && !(fromContent && request.type === "settings.get")) {
    return failure(request.requestId, "NOT_AUTHORIZED");
  }

  try {
    switch (request.type) {
      case "reminders.sync":
        if (sender.url?.split(/[?#]/, 1)[0] !== browser.runtime.getURL("/options.html"))
          return failure(request.requestId, "NOT_AUTHORIZED");
        await reconcileReminders();
        return success(request.requestId, { kind: "reminders-synced" });
      case "settings.get":
        return success(request.requestId, await serializeSettingsOperation(readSettings));
      case "settings.save":
        return success(
          request.requestId,
          await serializeSettingsOperation(async () => {
            const current = await readSettings();
            return writeSettings(mergeSettings(current, request.settings, request.previous));
          }),
        );
      case "settings.import":
        return success(
          request.requestId,
          await serializeSettingsOperation(() => writeSettings(request.backup.settings)),
        );
      case "settings.reset":
        return success(
          request.requestId,
          await serializeSettingsOperation(() => writeSettings(DEFAULT_SETTINGS)),
        );
      case "status.active-page":
      case "curtain.show": {
        const type =
          request.type === "curtain.show" ? "content.show-curtain" : "content.get-status";
        return success(request.requestId, await sendToActivePage({ type }, request.requestId));
      }
      case "tools.deleted":
      case "tools.download":
      case "tools.export":
      case "tools.rotate":
      case "tools.insert": {
        if (sender.url?.split(/[?#]/, 1)[0] !== browser.runtime.getURL("/popup.html"))
          return failure(request.requestId, "NOT_AUTHORIZED");
        if (request.type === "tools.deleted")
          return success(
            request.requestId,
            await sendToActivePage(
              { type: "content.deleted", action: request.action, token: request.token },
              request.requestId,
            ),
          );
        if (request.type === "tools.download")
          return success(
            request.requestId,
            await sendToActivePage(
              { type: "content.download", token: request.token },
              request.requestId,
            ),
          );
        if (request.type === "tools.export")
          return success(
            request.requestId,
            await sendToActivePage({ type: "content.export" }, request.requestId),
          );
        const action =
          request.type === "tools.insert"
            ? { type: "content.insert" as const, text: request.text }
            : { type: "content.rotate" as const };
        return success(request.requestId, await sendToActivePage(action, request.requestId));
      }
      case "content.deleted":
      case "content.download":
      case "content.export":
      case "content.rotate":
      case "content.insert":
      case "content.get-status":
      case "content.show-curtain":
        return failure(request.requestId, "NOT_AUTHORIZED");
    }
  } catch (error) {
    const code = error instanceof SettingsValidationError ? error.code : "STORAGE_UNAVAILABLE";
    // Only fixed error codes can reach the console. No exception, sender, URL or payload.
    console.warn("[SECCHATS]", code);
    return failure(request.requestId, code);
  }
}

export function registerMessageRouter(): () => void {
  const listener = (
    message: unknown,
    sender: MessageSender,
    respond: (reply: ExtensionReply) => void,
  ) => {
    void handleRequest(message, sender).then(respond);
    return true;
  };
  const onCommand = (command: string, tab?: ActiveTab) => {
    if (command === "panic-curtain" || command === "rotate-image") {
      const type = command === "panic-curtain" ? "content.show-curtain" : "content.rotate";
      void sendToActivePage({ type }, createRequestId(), tab);
    } else if (command === "open-tools") {
      void browser.tabs
        .create({ url: browser.runtime.getURL("/options.html") + "#tools" })
        .catch(() => console.warn("[SECCHATS] TOOLS_UNAVAILABLE"));
    }
  };
  browser.runtime.onMessage.addListener(listener);
  browser.commands.onCommand.addListener(onCommand);
  return () => {
    browser.runtime.onMessage.removeListener(listener);
    browser.commands.onCommand.removeListener(onCommand);
  };
}
