import { describe, expect, it } from "vitest";
import { parseExtensionRequest, parseReply } from "../../src/messaging/protocol";
import { DEFAULT_SETTINGS } from "../../src/settings/schema";

const requestId = "123e4567-e89b-12d3-a456-426614174000";

describe("extension message protocol", () => {
  it("accepts a valid settings read", () => {
    expect(parseExtensionRequest({ protocolVersion: 1, requestId, type: "settings.get" })).toEqual({
      protocolVersion: 1,
      requestId,
      type: "settings.get",
    });
  });

  it("rejects malformed requests and settings payloads", () => {
    expect(
      parseExtensionRequest({ protocolVersion: 2, requestId, type: "settings.get" }),
    ).toBeNull();
    expect(
      parseExtensionRequest({ protocolVersion: 1, requestId: "bad", type: "settings.get" }),
    ).toBeNull();
    expect(
      parseExtensionRequest({
        protocolVersion: 1,
        requestId,
        type: "settings.save",
        settings: { ...DEFAULT_SETTINGS, unknown: "value" },
      }),
    ).toBeNull();
  });

  it("rejects replies for another request and unknown errors", () => {
    expect(
      parseReply({ protocolVersion: 1, requestId, ok: false, error: "SECRET" }, requestId),
    ).toBeNull();
    expect(
      parseReply({ protocolVersion: 1, requestId: "different", ok: true, data: {} }, requestId),
    ).toBeNull();
  });

  it("requires exact request fields and validates both snapshots and backups", () => {
    const base = { protocolVersion: 1, requestId };
    const save = {
      ...base,
      type: "settings.save",
      settings: DEFAULT_SETTINGS,
      previous: DEFAULT_SETTINGS,
    };
    expect(parseExtensionRequest(save)).toEqual(save);
    expect(parseExtensionRequest({ ...save, previous: {} })).toBeNull();
    expect(
      parseExtensionRequest({
        ...base,
        type: "settings.import",
        backup: { settings: DEFAULT_SETTINGS },
      }),
    ).toBeNull();
    expect(parseExtensionRequest({ ...base, type: "settings.get", text: "private" })).toBeNull();
    expect(
      parseExtensionRequest({ ...base, type: "settings.get", requestId: "-".repeat(36) }),
    ).toBeNull();
  });

  it("accepts only show requests without caller-controlled tab or dismissal fields", () => {
    const base = { protocolVersion: 1, requestId };
    for (const type of ["curtain.show", "content.show-curtain"]) {
      expect(parseExtensionRequest({ ...base, type })).toEqual({ ...base, type });
      expect(parseExtensionRequest({ ...base, type, tabId: 2 })).toBeNull();
      expect(parseExtensionRequest({ ...base, type, dismiss: true })).toBeNull();
    }
    expect(parseExtensionRequest({ ...base, type: "curtain.dismiss" })).toBeNull();
  });

  it("bounds draft text and refuses caller-supplied destinations", () => {
    for (const type of ["tools.insert", "content.insert"]) {
      const base = { type, protocolVersion: 1, requestId };
      expect(parseExtensionRequest({ ...base, text: "One\nTwo" })).toMatchObject({
        text: "One\nTwo",
      });
      for (const text of ["", "   ", "x".repeat(1001), "a\u0000b", "a\u0081b", 42, ["hi"]]) {
        expect(parseExtensionRequest({ ...base, text })).toBeNull();
      }
      expect(parseExtensionRequest({ ...base, text: "hi", tabId: 1 })).toBeNull();
    }
  });

  it("limits download commands to opaque tokens and anti-delete to explicit operations", () => {
    const base = { protocolVersion: 1, requestId };
    for (const prefix of ["tools", "content"]) {
      const download = { ...base, type: prefix + ".download", token: requestId };
      expect(parseExtensionRequest(download)).toEqual(download);
      expect(
        parseExtensionRequest({ ...download, token: "blob:https://web.whatsapp.com/" + requestId }),
      ).toBeNull();
      expect(parseExtensionRequest({ ...download, url: "https://example.org/" })).toBeNull();
      const deleted = { ...base, type: prefix + ".deleted", action: "read", token: requestId };
      expect(parseExtensionRequest(deleted)).toEqual(deleted);
      for (const action of ["export", "all", true, ["read"]]) {
        expect(parseExtensionRequest({ ...deleted, action })).toBeNull();
      }
      expect(parseExtensionRequest({ ...deleted, token: "invalid" })).toBeNull();
      expect(parseExtensionRequest({ ...deleted, chatId: "other" })).toBeNull();
    }
    const data = { kind: "deleted-text", active: true, messages: ["a"] };
    const reply = { ...base, ok: true, data };
    expect(parseReply(reply, requestId)).toEqual(reply);
    for (const invalid of [
      { ...data, active: false },
      { ...data, id: "contact" },
      { ...data, messages: Array(51).fill("text") },
      { ...data, messages: ["x".repeat(2001)] },
      { ...data, messages: [{}] },
    ])
      expect(parseReply({ ...reply, data: invalid }, requestId)).toBeNull();
  });

  it("rejects unexpected data, invalid phases and non-scalar states in replies", () => {
    const capabilities = {
      app: true,
      chatList: true,
      messages: true,
      previews: true,
      names: true,
      avatars: true,
      media: true,
      settingsReady: true,
      canExport: false,
      canInsert: false,
      canRotate: false,
      download: null,
      antiDelete: null,
      privacyFeature: "active",
      idleFeature: "off",
      themeFeature: "off",
      curtain: "idle",
    };
    const reply = { protocolVersion: 1, requestId, ok: true, data: capabilities };
    expect(parseReply(reply, requestId)).toEqual(reply);
    for (const data of [
      {},
      {
        ...capabilities,
        download: { kind: "status-video", token: requestId, url: "https://example.com" },
      },
      { ...capabilities, download: { kind: "attachment", token: requestId } },
      { ...capabilities, antiDelete: "enabled" },
      { ...capabilities, phone: "private" },
      { ...capabilities, privacyFeature: ["off"] },
      { ...capabilities, idleFeature: "paused" },
      { ...capabilities, themeFeature: "unknown" },
      { ...capabilities, curtain: ["panic"] },
      { ...capabilities, curtain: "dismiss" },
      { kind: "ready", phase: "unknown", capabilities },
    ]) {
      expect(parseReply({ ...reply, data }, requestId)).toBeNull();
    }
  });
});
