import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { registerMessageRouter } from "../../src/background/message-router";
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from "../../src/settings/schema";
import type { ExtensionReply } from "../../src/messaging/protocol";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  onCommand: { addListener: vi.fn(), removeListener: vi.fn() },
  query: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock("wxt/browser", () => ({
  browser: {
    runtime: {
      id: "fixture",
      getURL: (path: string) => "chrome-extension://fixture" + path,
      onMessage: api,
    },
    storage: { local: api },
    commands: { onCommand: api.onCommand },
    tabs: { query: api.query, sendMessage: api.sendMessage },
  },
}));

const ui = { id: "fixture", url: "chrome-extension://fixture/options.html#settings" };
const content = { id: "fixture", tab: { id: 1 }, frameId: 0, url: "https://web.whatsapp.com/" };
let unregister: () => void;

beforeEach(() => {
  api.get.mockResolvedValue({ [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS });
  unregister = registerMessageRouter();
});
afterEach(() => unregister());

function send(sender: object, type: string, fields = {}) {
  const message = { type, requestId: crypto.randomUUID(), protocolVersion: 1, ...fields };
  return new Promise<ExtensionReply>((resolve) =>
    api.addListener.mock.calls[0]![0](message, sender, resolve),
  );
}

it("does not share export data with content scripts, options or off-host tabs", async () => {
  const popup = { ...ui, url: "chrome-extension://fixture/popup.html" };
  for (const [sender, type] of [
    [ui, "tools.export"],
    [content, "tools.export"],
    [popup, "content.export"],
    [content, "reminders.sync"],
    [popup, "reminders.sync"],
  ] as const) {
    expect(await send(sender, type)).toMatchObject({ ok: false, error: "NOT_AUTHORIZED" });
  }
  expect(api.query).not.toHaveBeenCalled();
  api.query.mockResolvedValueOnce([{ id: 42, url: "https://example.org/" }]);
  expect(await send(popup, "tools.export")).toMatchObject({
    ok: true,
    data: { kind: "not-whatsapp" },
  });
  expect(api.sendMessage).not.toHaveBeenCalled();
});

it("allows only the popup to read deleted text or request viewer downloads", async () => {
  const popup = { ...ui, url: "chrome-extension://fixture/popup.html" };
  const token = crypto.randomUUID();
  for (const [tool, fields] of [
    ["deleted", { action: "read", token }],
    ["download", { token: crypto.randomUUID() }],
  ] as const) {
    for (const sender of [ui, content]) {
      expect(await send(sender, "tools." + tool, fields)).toMatchObject({
        ok: false,
        error: "NOT_AUTHORIZED",
      });
    }
    expect(await send(popup, "content." + tool, fields)).toMatchObject({
      ok: false,
      error: "NOT_AUTHORIZED",
    });
  }
  expect(api.query).not.toHaveBeenCalled();
  api.query.mockResolvedValue([targetTab]);
  api.sendMessage.mockImplementation(async (_, request) => ({
    protocolVersion: 1,
    requestId: request.requestId,
    ok: true,
    data: { kind: "deleted-text", active: true, messages: ["confidential"] },
  }));
  for (const action of ["start", "stop"]) {
    expect(await send(popup, "tools.deleted", { action, token })).toMatchObject({
      data: { kind: "content-unavailable" },
    });
  }
  expect(await send(popup, "tools.deleted", { action: "read", token })).toMatchObject({
    data: { messages: ["confidential"] },
  });
});

it("only lets this extension's top-level WhatsApp script read, never write", async () => {
  expect(await send(content, "settings.get")).toMatchObject({ ok: true, data: DEFAULT_SETTINGS });
  for (const sender of [
    { ...content, id: "other" },
    { ...content, frameId: 1 },
    { ...content, url: "https://web.whatsapp.com.example.org/" },
    { ...ui, url: ui.url.replace("options", "unknown") },
  ]) {
    expect(await send(sender, "settings.get")).toMatchObject({
      ok: false,
      error: "NOT_AUTHORIZED",
    });
  }
  expect(await send(content, "settings.reset")).toMatchObject({
    ok: false,
    error: "NOT_AUTHORIZED",
  });
  expect(api.set).not.toHaveBeenCalled();
});

it("serializes competing updates against persisted state", async () => {
  let stored = { [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS };
  api.get.mockImplementation(async () => stored);
  api.set.mockImplementation(async (value) => {
    stored = value;
  });
  const dark = { ...DEFAULT_SETTINGS, appearance: { mode: "dark" } };
  const blur = { ...DEFAULT_SETTINGS, privacy: { ...DEFAULT_SETTINGS.privacy, enabled: true } };
  const changes = [dark, blur].map((settings) =>
    send(ui, "settings.save", { settings, previous: DEFAULT_SETTINGS }),
  );
  await Promise.all(changes);
  expect(stored[SETTINGS_STORAGE_KEY]).toEqual({ ...dark, privacy: blur.privacy });
});

it("contains storage failure details and continues processing requests", async () => {
  api.get.mockRejectedValueOnce(new Error("private data"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const reply = await send(ui, "settings.get");
  expect(reply).toMatchObject({ ok: false, error: "STORAGE_UNAVAILABLE" });
  expect(JSON.stringify(reply)).not.toContain("private data");
  expect(warn).toHaveBeenCalledExactlyOnceWith("[SECCHATS]", "STORAGE_UNAVAILABLE");
  expect(await send(ui, "settings.get")).toMatchObject({ ok: true });
});

const targetTab = { id: 7, active: true, url: "https://web.whatsapp.com/" };
const covered = {
  app: false,
  chatList: false,
  messages: false,
  previews: false,
  names: false,
  avatars: false,
  media: false,
  settingsReady: false,
  canExport: false,
  canInsert: false,
  canRotate: false,
  download: null,
  antiDelete: null,
  privacyFeature: "off",
  idleFeature: "off",
  themeFeature: "off",
  curtain: "panic",
};

it("only the popup can request insertion into the active WhatsApp frame", async () => {
  for (const sender of [ui, content]) {
    expect(await send(sender, "tools.insert", { text: "hello" })).toMatchObject({
      ok: false,
      error: "NOT_AUTHORIZED",
    });
  }
  expect(api.query).not.toHaveBeenCalled();
  const popup = { ...ui, url: "chrome-extension://fixture/popup.html" };
  api.query.mockResolvedValueOnce([{ ...targetTab, url: "https://example.org/" }]);
  await send(popup, "tools.insert", { text: "hello" });
  expect(api.sendMessage).not.toHaveBeenCalled();
  api.query.mockResolvedValueOnce([targetTab]);
  await send(popup, "tools.insert", { text: "hello" });
  expect(api.sendMessage).toHaveBeenCalledExactlyOnceWith(
    7,
    expect.objectContaining({ type: "content.insert", text: "hello" }),
    { frameId: 0 },
  );
});

it("routes panic directly to the active WhatsApp frame even before the app loads", async () => {
  api.query.mockResolvedValueOnce([targetTab]);
  api.sendMessage.mockImplementationOnce(async (_id, request) => ({
    protocolVersion: 1,
    requestId: request.requestId,
    ok: true,
    data: covered,
  }));
  const reply = await send(ui, "curtain.show");
  expect(reply).toMatchObject({
    ok: true,
    data: { kind: "ready", phase: "loading", capabilities: covered },
  });
  expect(api.query).toHaveBeenCalledExactlyOnceWith({ active: true, currentWindow: true });
  expect(api.sendMessage).toHaveBeenCalledExactlyOnceWith(
    7,
    {
      protocolVersion: 1,
      requestId: reply.requestId,
      type: "content.show-curtain",
    },
    { frameId: 0 },
  );
  expect(api.get).not.toHaveBeenCalled();
});

it("rejects untrusted or misrouted requests without contacting a tab", async () => {
  for (const [sender, type] of [
    [content, "curtain.show"],
    [{ ...ui, id: "other" }, "curtain.show"],
    [ui, "content.show-curtain"],
  ] as const) {
    expect(await send(sender, type)).toMatchObject({ ok: false, error: "NOT_AUTHORIZED" });
  }
  expect(api.query).not.toHaveBeenCalled();
  expect(api.sendMessage).not.toHaveBeenCalled();
});

it("does not report coverage when a tab cannot be reached or still reports the curtain off", async () => {
  api.query.mockResolvedValueOnce([targetTab]).mockResolvedValueOnce([targetTab]);
  api.sendMessage
    .mockRejectedValueOnce(new Error("disconnected"))
    .mockImplementationOnce(async (_id, request) => ({
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      data: { ...covered, curtain: "off" },
    }));
  for (let i = 0; i < 2; i++) {
    expect(await send(ui, "curtain.show")).toMatchObject({
      ok: true,
      data: { kind: "content-unavailable" },
    });
  }
});

it("uses the browser's command tab and never redirects an off-host shortcut to a different tab", () => {
  const onCommand = api.onCommand.addListener.mock.calls[0]![0];
  onCommand("other-command", targetTab);
  for (const url of [
    undefined,
    "https://web.whatsapp.com.example.org/",
    "blob:https://web.whatsapp.com/example",
    "http://web.whatsapp.com/",
  ]) {
    onCommand("panic-curtain", { ...targetTab, url });
  }
  onCommand("panic-curtain", { ...targetTab, active: false });
  expect(api.sendMessage).not.toHaveBeenCalled();
  onCommand("panic-curtain", targetTab);
  expect(api.query).not.toHaveBeenCalled();
  expect(api.sendMessage).toHaveBeenCalledExactlyOnceWith(
    7,
    expect.objectContaining({ type: "content.show-curtain" }),
    { frameId: 0 },
  );
});

it("falls back to the current active tab only when the command omits the tab", async () => {
  const onCommand = api.onCommand.addListener.mock.calls[0]![0];
  api.query.mockResolvedValueOnce([targetTab]);
  onCommand("panic-curtain");
  await vi.waitFor(() => expect(api.sendMessage).toHaveBeenCalledOnce());
  expect(api.query).toHaveBeenCalledExactlyOnceWith({ active: true, currentWindow: true });
});
