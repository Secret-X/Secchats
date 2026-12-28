import { useEffect, useState } from "react";
import { downloadViewer, insertReply, rotateImage } from "../messaging/client";
import type { ContentCapabilities } from "../messaging/protocol";
import { listReplies } from "./library-store";
import type { LibraryEntry } from "./library-store";

const downloadLabels = {
  "status-photo": "Download status photo",
  "status-video": "Download status video",
  "profile-photo": "Download profile photo",
};

export function PopupTools({ capabilities }: { capabilities: ContentCapabilities }) {
  const [replies, setReplies] = useState<LibraryEntry[]>([]);
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reply = replies.find((item) => item.id === id);
  useEffect(() => {
    if (capabilities.download) return;
    void listReplies().then(setReplies, () => setError("Couldn’t load quick replies."));
  }, [capabilities.download]);

  const offer = capabilities.download;
  async function saveMedia() {
    if (!offer) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await downloadViewer(offer.token);
      if (result.kind !== "ready") throw new Error("UNAVAILABLE");
      setNotice("Download requested. Check your browser’s downloads.");
    } catch {
      setError(
        "Can’t save this item. Reopen it and try again. Streamed or restricted media may not be available.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function apply(action: "insert" | "rotate") {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const status =
        action === "rotate" ? await rotateImage() : reply && (await insertReply(reply.text));
      if (status?.kind !== "ready" || status.capabilities.curtain !== "off")
        throw new Error("UNAVAILABLE");
      if (action === "insert") setId("");
      setNotice(
        action === "insert" ? "Draft inserted. Review it before sending." : "Image rotated.",
      );
    } catch {
      setError(
        action === "insert"
          ? "Couldn’t confirm insertion. Check your draft and focus the message box."
          : "Open one image in the viewer and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="popup-tools">
      {offer && (
        <button className="button" disabled={busy} onClick={() => void saveMedia()}>
          {busy ? "Preparing file…" : downloadLabels[offer.kind]}
        </button>
      )}
      {!offer && replies.length > 0 && (
        <>
          <div className="reply-picker">
            <select
              id="quick-reply"
              aria-label="Quick reply"
              value={id}
              disabled={busy}
              onChange={(event) => {
                setId(event.currentTarget.value);
                setNotice("");
                setError("");
              }}
            >
              <option value="">Quick reply…</option>
              {replies.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <button
              className="button"
              disabled={busy || !reply || !capabilities.canInsert}
              onClick={() => void apply("insert")}
            >
              Insert draft
            </button>
          </div>
          {!capabilities.canInsert && <p>Focus the message box, then reopen SECCHATS.</p>}
        </>
      )}
      {!offer && capabilities.canRotate && (
        <button
          id="rotate-image"
          className="button"
          disabled={busy}
          onClick={() => void apply("rotate")}
        >
          Rotate image
        </button>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
