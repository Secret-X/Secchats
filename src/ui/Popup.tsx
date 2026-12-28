import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { ActivePageStatus } from "../messaging/protocol";
import { getActivePageStatus, showCurtain } from "../messaging/client";
import { AntiDelete } from "./AntiDelete";
import { App } from "./App";
import { BlurControls, blurTargets } from "./BlurControls";
import { ChatExport } from "./ChatExport";
import { PopupTools } from "./PopupTools";
import { useSettings } from "./useSettings";

function pageStatusText(status: ActivePageStatus | null): string {
  if (!status) return "Checking the active tab…";
  if (status.kind === "not-whatsapp") return "Open WhatsApp Web to use chat tools.";
  if (status.kind === "content-unavailable")
    return "SECCHATS couldn’t check this tab. Reload WhatsApp Web and reopen the popup.";
  if (!status.capabilities.settingsReady)
    return "SECCHATS couldn’t load your settings in this tab. Reload WhatsApp Web.";
  if (status.capabilities.idleFeature === "error")
    return "Idle protection couldn’t start in this tab. Reload WhatsApp Web.";
  if (status.capabilities.privacyFeature === "error")
    return "Privacy blur couldn’t start in this tab. Reload WhatsApp Web.";
  if (status.capabilities.themeFeature === "error")
    return "The chat theme couldn’t start. Reload WhatsApp Web.";
  if (status.phase === "loading")
    return "Chat list not detected. Check again after WhatsApp Web loads.";
  const missing = blurTargets.filter(({ capability }) => !status.capabilities[capability]);
  if (!missing.length) return "";
  if (missing.length === blurTargets.length)
    return "No supported items detected. Open a chat and check again.";
  return (
    "Not detected in this tab: " + missing.map(({ label }) => label.toLowerCase()).join(", ") + "."
  );
}

export function Popup() {
  const state = useSettings();
  const { settings, setError } = state;
  const [pageStatus, setPageStatus] = useState<ActivePageStatus | null>(null);
  const [panicState, setPanicState] = useState<"idle" | "pending" | "failed">("idle");
  const capabilities = pageStatus?.kind === "ready" ? pageStatus.capabilities : null;
  const covered = capabilities && capabilities.curtain !== "off";
  const statusText = pageStatusText(pageStatus);
  const canHide = capabilities && !covered;
  const chatActions =
    capabilities?.app && capabilities.settingsReady && !covered && !capabilities.download;

  useEffect(() => {
    let mounted = true;
    void getActivePageStatus()
      .then((status) => {
        if (mounted) setPageStatus(status);
      })
      .catch(() => {
        if (mounted) setPageStatus({ kind: "content-unavailable" });
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function hideChats() {
    setPanicState("pending");
    try {
      const status = await showCurtain();
      setPageStatus(status);
      const hidden = status.kind === "ready" && status.capabilities.curtain !== "off";
      setPanicState(hidden ? "idle" : "failed");
    } catch {
      setPanicState("failed");
    }
  }

  async function openOptions() {
    try {
      await browser.runtime.openOptionsPage();
    } catch {
      setError("Open SECCHATS settings from your browser’s extension details page.");
    }
  }

  return (
    <App state={state}>
      {canHide && (
        <button
          className="button button--primary"
          disabled={panicState === "pending"}
          onClick={hideChats}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-2.7 3.4M6.5 6.5C3.6 8.3 2 12 2 12s4 7 10 7c2 0 3.9-.8 5.5-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          </svg>
          {panicState === "pending" ? "Hiding chats…" : "Hide chats now"}
        </button>
      )}
      {covered && (
        <p className="status-text" role="status">
          Chats are hidden. Select <strong>Show chats</strong> in the WhatsApp Web tab to resume.
        </p>
      )}
      {panicState === "failed" && (
        <p className="notice" role="alert">
          Couldn’t confirm the curtain. Check the WhatsApp Web tab before leaving it unattended.
        </p>
      )}
      {settings && (
        <BlurControls
          compact
          privacy={settings.privacy}
          replacing={state.replacing}
          updatePrivacy={state.updatePrivacy}
        />
      )}
      {capabilities && !covered && <PopupTools capabilities={capabilities} />}
      {!covered && panicState !== "failed" && statusText && (
        <p className="status-text" role="status">
          {statusText}
        </p>
      )}
      <div className="popup-actions">
        {chatActions && capabilities.antiDelete && (
          <AntiDelete
            initiallyActive={capabilities.antiDelete.active}
            token={capabilities.antiDelete.token}
          />
        )}
        {chatActions && capabilities.canExport && <ChatExport />}
        <button
          aria-label="Open full settings"
          className={canHide ? "button" : "button button--primary"}
          onClick={openOptions}
        >
          Settings
        </button>
      </div>
    </App>
  );
}
