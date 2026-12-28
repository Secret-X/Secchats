import { useEffect, useRef, useState } from "react";
import { previewChat } from "../messaging/client";
import type { ChatText } from "../messaging/export-data";
import { MAX_MESSAGES, MAX_TEXT_LENGTH, MAX_TOTAL_LENGTH } from "../messaging/export-data";
import { download } from "./download";
import "./styles/export.css";

function localDay(seconds: number) {
  const date = new Date(seconds * 1000);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function ExportDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<ChatText[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [direction, setDirection] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const selected =
    rows?.filter((item) => {
      if (direction !== "all" && item.direction !== direction) return false;
      if (!from && !to) return true;
      if (!item.timestamp) return false;
      const day = localDay(item.timestamp);
      return (!from || day >= from) && (!to || day <= to);
    }) ?? [];

  async function preview() {
    setBusy(true);
    setError("");
    try {
      const messages = await previewChat();
      if (!messages.length)
        setError("No supported text found. Open a chat and close any overlays.");
      else setRows(messages);
    } catch {
      setError("Couldn’t read this tab. Reopen SECCHATS on the chat you want to export.");
    } finally {
      setBusy(false);
    }
  }

  function save(format: "txt" | "json") {
    if (!selected.length) return;
    try {
      if (format === "json") {
        download(
          "secchats-chat.json",
          JSON.stringify(
            { format: "secchats-chat", version: 1, scope: "rendered-text", messages: selected },
            null,
            2,
          ),
          "application/json",
        );
      } else {
        const lines = selected.map((item) => {
          const date = item.timestamp ? new Date(item.timestamp * 1000).toISOString() + " " : "";
          return "[" + date + item.direction + "] " + item.text;
        });
        download("secchats-chat.txt", lines.join("\n\n"), "text/plain");
      }
      ref.current?.close();
    } catch {
      setError("Couldn’t download this file. Check your browser’s download settings.");
    }
  }

  return (
    <dialog ref={ref} className="chat-export" aria-labelledby="export-title" onClose={close}>
      <div className="export-heading">
        <h2 id="export-title">Export chat text</h2>
        <button className="export-cancel" onClick={() => ref.current?.close()}>
          Cancel
        </button>
      </div>
      {!rows ? (
        <>
          <p>
            Preview reads up to {MAX_MESSAGES} recent text messages currently rendered in the open
            chat, including blurred text. It doesn’t load earlier history or attachments.
          </p>
          <p>
            Messages over {MAX_TEXT_LENGTH.toLocaleString()} characters are skipped. Total limit:{" "}
            {MAX_TOTAL_LENGTH.toLocaleString()} characters. Downloads are unencrypted.
          </p>
        </>
      ) : (
        <>
          <p>This snapshot includes rendered text only. Downloads are unblurred and unencrypted.</p>
          <label className="field">
            Messages
            <select
              id="export-direction"
              value={direction}
              onChange={(e) => setDirection(e.currentTarget.value)}
            >
              <option value="all">All directions</option>
              <option value="incoming">Incoming</option>
              <option value="outgoing">Outgoing</option>
            </select>
          </label>
          {rows.some((row) => row.timestamp) ? (
            <>
              <div className="export-dates">
                <label>
                  From
                  <input
                    id="export-from"
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.currentTarget.value)}
                  />
                </label>
                <label>
                  Through
                  <input
                    id="export-to"
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.currentTarget.value)}
                  />
                </label>
              </div>
              <p>Local dates include both days and exclude undated messages.</p>
            </>
          ) : (
            <p>No reliable dates found. Date filters are unavailable.</p>
          )}
          <p role="status">
            {from && to && from > to
              ? "End date must not precede start date."
              : selected.length + " of " + rows.length + " messages selected"}
          </p>
          {!!selected.length && (
            <details>
              <summary>Show unblurred preview</summary>
              <ol tabIndex={0} aria-label="Messages in this download">
                {selected.map((item, i) => (
                  <li key={i}>
                    <strong>{item.direction}</strong>
                    {item.timestamp && " · " + new Date(item.timestamp * 1000).toLocaleString()}
                    <br />
                    <span dir="auto">{item.text}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      <div className="button-row">
        {rows ? (
          <>
            <button className="button" disabled={!selected.length} onClick={() => save("txt")}>
              Download TXT
            </button>
            <button className="button" disabled={!selected.length} onClick={() => save("json")}>
              Download JSON
            </button>
          </>
        ) : (
          <button className="button button--primary" disabled={busy} onClick={preview}>
            Preview export
          </button>
        )}
      </div>
    </dialog>
  );
}

export function ChatExport() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-label="Export chat text" className="button" onClick={() => setOpen(true)}>
        Export chat
      </button>
      {open && <ExportDialog close={() => setOpen(false)} />}
    </>
  );
}
