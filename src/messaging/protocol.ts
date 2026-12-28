import { isChatSnapshot, isDeletedTextResult } from "./export-data";
import type { ChatSnapshot, DeletedTextResult } from "./export-data";
import type { Settings, SettingsBackup } from "../settings/schema";
import { parseSettings, parseSettingsBackup, createSettingsBackup } from "../settings/schema";
import type { FeatureState } from "../features/registry";

export type DeletedAction = "start" | "read" | "stop";
export type DownloadOffer = {
  kind: "status-photo" | "status-video" | "profile-photo";
  token: string;
};

export type ContentCapabilities = {
  antiDelete: { active: boolean; token: string } | null;
  download: DownloadOffer | null;
  app: boolean;
  chatList: boolean;
  messages: boolean;
  previews: boolean;
  names: boolean;
  avatars: boolean;
  media: boolean;
  settingsReady: boolean;
  canExport: boolean;
  canInsert: boolean;
  canRotate: boolean;
  privacyFeature: FeatureState;
  idleFeature: FeatureState;
  themeFeature: FeatureState;
  curtain: "off" | "panic" | "idle";
};

export type ActivePageStatus =
  | { kind: "not-whatsapp" }
  | { kind: "content-unavailable" }
  | { kind: "ready"; phase: "loading" | "ready"; capabilities: ContentCapabilities };

const ERROR_CODES = [
  "INVALID_MESSAGE",
  "NOT_AUTHORIZED",
  "INVALID_SETTINGS",
  "UNSUPPORTED_SETTINGS_VERSION",
  "STORAGE_UNAVAILABLE",
  "TOOL_UNAVAILABLE",
] as const;
export type ExtensionErrorCode = (typeof ERROR_CODES)[number];

type RequestBase = {
  protocolVersion: 1;
  requestId: string;
};

export type ExtensionRequest =
  | (RequestBase & { type: "reminders.sync" })
  | (RequestBase & {
      type: "tools.deleted" | "content.deleted";
      action: DeletedAction;
      token: string;
    })
  | (RequestBase & { type: "tools.download" | "content.download"; token: string })
  | (RequestBase & { type: "tools.export" | "content.export" })
  | (RequestBase & { type: "settings.get" })
  | (RequestBase & { type: "settings.save"; settings: Settings; previous: Settings })
  | (RequestBase & { type: "settings.import"; backup: SettingsBackup })
  | (RequestBase & { type: "settings.reset" })
  | (RequestBase & { type: "tools.insert" | "content.insert"; text: string })
  | (RequestBase & { type: "tools.rotate" | "content.rotate" })
  | (RequestBase & { type: "status.active-page" })
  | (RequestBase & { type: "curtain.show" })
  | (RequestBase & { type: "content.show-curtain" })
  | (RequestBase & { type: "content.get-status" });

export type ExtensionReply =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      data: ExtensionData;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      error: ExtensionErrorCode;
    };

export type ExtensionData =
  | { kind: "reminders-synced" }
  | ChatSnapshot
  | DeletedTextResult
  | Settings
  | ActivePageStatus
  | ContentCapabilities;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
  );
}

export function isReplyText(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000 || !value.trim()) return false;
  return !/\p{Cc}/u.test(value.replace(/[\t\n]/g, ""));
}

export function parseExtensionRequest(value: unknown): ExtensionRequest | null {
  if (
    !isRecord(value) ||
    value.protocolVersion !== 1 ||
    !validUuid(value.requestId) ||
    typeof value.type !== "string"
  ) {
    return null;
  }

  const count = Object.keys(value).length;
  try {
    switch (value.type) {
      case "tools.download":
      case "content.download":
        return count === 4 && validUuid(value.token) ? (value as ExtensionRequest) : null;
      case "tools.deleted":
      case "content.deleted":
        return count === 5 &&
          validUuid(value.token) &&
          (value.action === "start" || value.action === "read" || value.action === "stop")
          ? (value as ExtensionRequest)
          : null;
      case "tools.insert":
      case "content.insert":
        if (count !== 4 || !isReplyText(value.text)) return null;
        return {
          protocolVersion: 1,
          requestId: value.requestId,
          type: value.type,
          text: value.text,
        };
      case "reminders.sync":
      case "tools.export":
      case "content.export":
      case "tools.rotate":
      case "content.rotate":
      case "settings.get":
      case "settings.reset":
      case "status.active-page":
      case "curtain.show":
      case "content.show-curtain":
      case "content.get-status":
        return count === 3 ? (value as ExtensionRequest) : null;
      case "settings.save":
        if (count !== 5) return null;
        parseSettings(value.settings);
        parseSettings(value.previous);
        return value as ExtensionRequest;
      case "settings.import":
        if (count !== 4) return null;
        return {
          protocolVersion: 1,
          requestId: value.requestId,
          type: value.type,
          backup: createSettingsBackup(parseSettingsBackup(value.backup)),
        };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function createRequestId(): string {
  return crypto.randomUUID();
}

function isFeatureState(value: unknown): value is FeatureState {
  return value === "off" || value === "active" || value === "error";
}

export function isContentCapabilities(value: unknown): value is ContentCapabilities {
  if (!isRecord(value)) return false;
  const keys = [
    "app",
    "chatList",
    "messages",
    "previews",
    "names",
    "avatars",
    "media",
    "settingsReady",
    "canExport",
    "canInsert",
    "canRotate",
  ];
  return (
    Object.keys(value).length === keys.length + 6 &&
    (value.antiDelete === null ||
      (isRecord(value.antiDelete) &&
        Object.keys(value.antiDelete).length === 2 &&
        typeof value.antiDelete.active === "boolean" &&
        validUuid(value.antiDelete.token))) &&
    (value.download === null ||
      (isRecord(value.download) &&
        Object.keys(value.download).length === 2 &&
        validUuid(value.download.token) &&
        (value.download.kind === "status-photo" ||
          value.download.kind === "status-video" ||
          value.download.kind === "profile-photo"))) &&
    isFeatureState(value.privacyFeature) &&
    isFeatureState(value.idleFeature) &&
    isFeatureState(value.themeFeature) &&
    keys.every((key) => typeof value[key] === "boolean") &&
    (value.curtain === "off" || value.curtain === "panic" || value.curtain === "idle")
  );
}

export function isActivePageStatus(value: unknown): value is ActivePageStatus {
  if (!isRecord(value)) return false;
  if (value.kind === "not-whatsapp" || value.kind === "content-unavailable") {
    return Object.keys(value).length === 1;
  }
  return (
    value.kind === "ready" &&
    Object.keys(value).length === 3 &&
    (value.phase === "loading" || value.phase === "ready") &&
    isContentCapabilities(value.capabilities)
  );
}

export function parseReply(value: unknown, requestId: string): ExtensionReply | null {
  if (
    !isRecord(value) ||
    value.protocolVersion !== 1 ||
    Object.keys(value).length !== 4 ||
    !validUuid(requestId) ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  ) {
    return null;
  }
  if (value.ok) {
    const data = value.data;
    if (
      !(isRecord(data) && data.kind === "reminders-synced" && Object.keys(data).length === 1) &&
      !isChatSnapshot(data) &&
      !isDeletedTextResult(data) &&
      !isActivePageStatus(data) &&
      !isContentCapabilities(data) &&
      !settingsFromReply(data)
    )
      return null;
    return value as ExtensionReply;
  }

  return ERROR_CODES.some((code) => code === value.error) ? (value as ExtensionReply) : null;
}

function settingsFromReply(value: unknown): Settings | null {
  try {
    return parseSettings(value);
  } catch {
    return null;
  }
}
