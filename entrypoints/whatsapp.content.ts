import { browser } from "wxt/browser";
import "../src/features/chat-theme.css";
import "../src/features/privacy.css";
import { canExportChat, collectChatText } from "../src/features/chat-export";
import { ChatHeaderButton } from "../src/features/chat-header-button";
import { DeletedText } from "../src/features/deleted-text";
import { ViewerDownload } from "../src/features/viewer-download";
import { ChatTools } from "../src/features/chat-tools";
import { ChatThemeFeature } from "../src/features/chat-theme";
import { detectCapabilities } from "../src/compatibility/selectors";
import { PrivacyBlurFeature } from "../src/features/privacy-blur";
import { PrivacyCurtain } from "../src/features/privacy-curtain";
import { FeatureRegistry } from "../src/features/registry";
import type { ContentCapabilities, ExtensionData, ExtensionReply } from "../src/messaging/protocol";
import { parseExtensionRequest } from "../src/messaging/protocol";
import { getSettings } from "../src/messaging/client";
import { migrateStoredSettings, SETTINGS_STORAGE_KEY } from "../src/settings/schema";

export default defineContentScript({
  matches: ["https://web.whatsapp.com/*"],
  runAt: "document_idle",
  noScriptStartedPostMessage: true,

  main(context) {
    let settingsReady = false;
    let revision = 0;
    const blur = new PrivacyBlurFeature();
    const curtain = new PrivacyCurtain(blur.conceal);
    const headerButton = new ChatHeaderButton(() => curtain.show("panic"));
    const theme = new ChatThemeFeature();
    const tools = new ChatTools();
    const deleted = new DeletedText();
    const viewer = new ViewerDownload();
    const registry = new FeatureRegistry([blur, curtain, headerButton, theme], context);

    const storageListener = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
      if (areaName !== "local" || !(SETTINGS_STORAGE_KEY in changes)) return;
      revision++;
      try {
        registry.reconcile(migrateStoredSettings(changes[SETTINGS_STORAGE_KEY]?.newValue));
        settingsReady = true;
      } catch {
        // Never remove an existing blur on an unreadable settings update.
        deleted.stop();
        viewer.stop();
        settingsReady = false;
      }
    };
    browser.storage.onChanged.addListener(storageListener);

    const messageListener = (
      message: unknown,
      sender: { id?: string; url?: string; tab?: unknown },
      sendResponse: (reply: ExtensionReply) => void,
    ) => {
      const request = parseExtensionRequest(message);
      if (
        (request?.type !== "content.get-status" &&
          request?.type !== "content.show-curtain" &&
          request?.type !== "content.export" &&
          request?.type !== "content.deleted" &&
          request?.type !== "content.download" &&
          request?.type !== "content.insert" &&
          request?.type !== "content.rotate") ||
        sender.id !== browser.runtime.id ||
        sender.tab ||
        (sender.url !== undefined && !sender.url.startsWith(browser.runtime.getURL("/")))
      )
        return;

      const { requestId } = request;
      const respond = (data: ExtensionData | null) => {
        if (data) sendResponse({ protocolVersion: 1, requestId, ok: true, data });
        else sendResponse({ protocolVersion: 1, requestId, ok: false, error: "TOOL_UNAVAILABLE" });
      };
      if (request.type === "content.show-curtain") curtain.show("panic");
      const available = () =>
        !context.isInvalid && settingsReady && !document.hidden && curtain.state === "off";
      const status = (): ContentCapabilities => {
        const ready = available();
        return {
          canExport: ready && canExportChat(),
          canInsert: ready && tools.canInsert,
          canRotate: ready && tools.canRotate,
          download: ready ? viewer.probe() : null,
          antiDelete: ready ? deleted.probe() : null,
          ...detectCapabilities(document),
          settingsReady,
          privacyFeature: registry.state(blur.id),
          themeFeature: registry.state(theme.id),
          idleFeature: curtain.idleFailed ? "error" : registry.state(curtain.id),
          curtain: curtain.state,
        };
      };

      switch (request.type) {
        case "content.get-status":
        case "content.show-curtain":
          return respond(status());
        case "content.download":
          if (!available()) return respond(null);
          void viewer.save(request.token).then(
            (started) => respond(started && available() ? status() : null),
            () => respond(null),
          );
          return true;
        case "content.deleted": {
          if (!available() || deleted.probe()?.token !== request.token) return respond(null);
          if (request.action === "stop") deleted.stop();
          else if (request.action === "start" ? !deleted.start() : !deleted.active)
            return respond(null);
          const messages = request.action === "read" ? deleted.read() : [];
          return respond({ kind: "deleted-text", active: deleted.active, messages });
        }
        case "content.export":
          return respond(
            available() ? { kind: "chat-snapshot", messages: collectChatText() } : null,
          );
        case "content.insert":
          return respond(available() && tools.insertReply(request.text) ? status() : null);
        case "content.rotate":
          return respond(available() && tools.rotate() ? status() : null);
      }
    };
    browser.runtime.onMessage.addListener(messageListener);

    async function loadSettings() {
      const requestRevision = ++revision;
      try {
        const settings = await getSettings();
        if (context.isInvalid || requestRevision !== revision) return;
        registry.reconcile(settings);
        settingsReady = true;
      } catch {
        if (requestRevision === revision) {
          settingsReady = false;
          deleted.stop();
          viewer.stop();
        }
      }
    }

    void loadSettings();
    context.addEventListener(document, "visibilitychange", () => {
      if (document.hidden) viewer.stop();
    });
    context.addEventListener(window, "pageshow", (event) => {
      if (event.persisted) void loadSettings();
    });
    context.onInvalidated(() => {
      registry.stopAll();
      tools.stop();
      deleted.stop();
      viewer.stop();
      curtain.dismiss();
      browser.storage.onChanged.removeListener(storageListener);
      browser.runtime.onMessage.removeListener(messageListener);
    });
  },
});
