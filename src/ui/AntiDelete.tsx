import { useEffect, useRef, useState } from "react";
import { deletedText } from "../messaging/client";
import { MAX_DELETED_LENGTH, MAX_DELETED_ROWS } from "../messaging/export-data";
import type { DeletedAction } from "../messaging/protocol";
import "./styles/export.css";

export function AntiDelete({
  initiallyActive,
  token,
}: {
  initiallyActive: boolean;
  token: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(initiallyActive);
  const [texts, setTexts] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const hide = () => dialog.current?.close();
    window.addEventListener("blur", hide);
    return () => window.removeEventListener("blur", hide);
  }, []);

  async function run(action: DeletedAction) {
    setBusy(true);
    setError("");
    setCopied(false);
    setTexts(undefined);
    try {
      const result = await deletedText(action, token);
      setActive(result.active);
      if (action === "read" && dialog.current?.open) setTexts(result.messages);
      if (!result.active) dialog.current?.close();
    } catch {
      setError(
        "Can’t confirm this chat. Reopen SECCHATS to check, or reload WhatsApp Web to clear this tab.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!texts?.length) return;
    try {
      await navigator.clipboard.writeText(texts.join("\n\n"));
      setCopied(true);
    } catch {
      setError("Clipboard unavailable. Select the messages to copy them manually.");
    }
  }

  return (
    <>
      <button className="button" disabled={busy} onClick={() => dialog.current?.showModal()}>
        {active ? "Anti-delete on" : "Anti-delete"}
      </button>
      <dialog
        className="chat-export"
        ref={dialog}
        aria-labelledby="anti-title"
        onClose={() => {
          setTexts(undefined);
          setCopied(false);
          setError("");
        }}
      >
        <div className="export-heading">
          <h2 id="anti-title">Anti-delete</h2>
          <button className="export-cancel" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {active ? (
          <>
            <p role="status">
              On for this chat. Switching chats or reloading clears the saved text.
            </p>
            <button className="button" disabled={busy} onClick={() => void run("read")}>
              View deleted text
            </button>
            {texts &&
              (texts.length ? (
                <>
                  <ol>
                    {texts.map((text, i) => (
                      <li dir="auto" key={i}>
                        {text}
                      </li>
                    ))}
                  </ol>
                  <button className="button" onClick={() => void copy()}>
                    Copy text
                  </button>
                  {copied && <p role="status">Copied to your device clipboard.</p>}
                </>
              ) : (
                <p role="status">No matching deletions observed.</p>
              ))}
            <button
              className="button button--danger"
              disabled={busy}
              onClick={() => void run("stop")}
            >
              Stop and clear
            </button>
          </>
        ) : (
          <>
            <p>
              Keep up to {MAX_DELETED_ROWS} visible incoming texts in this tab’s memory, up to{" "}
              {MAX_DELETED_LENGTH.toLocaleString()} characters each. Only messages seen before a
              detected deletion can be shown.
            </p>
            <p>
              Skips blurred text, media and recognized disappearing messages. Switching chats or
              reloading clears the text.
            </p>
            <button
              className="button button--primary"
              disabled={busy}
              onClick={() => void run("start")}
            >
              Start for this chat
            </button>
          </>
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  );
}
