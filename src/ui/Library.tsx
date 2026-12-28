import { browser } from "wxt/browser";
import { useEffect, useRef, useState } from "react";
import { Reminders } from "./Reminders";
import { SectionHeading } from "./components";
import { entries, LABEL_LIMIT, TEXT_LIMIT, ITEM_LIMIT } from "./library-store";
import type { LibraryChange, LibraryEntry, LibraryKind } from "./library-store";
import "./styles/library.css";

const empty = { id: "", label: "", text: "" };

function failure(error: unknown) {
  switch (error instanceof Error && error.message) {
    case "DUPLICATE_REPLY":
      return "Choose a different reply name.";
    case "STALE_LIST":
      return "This list changed in another tab. Copy your edits, then reload before saving.";
    case "INVALID_ENTRY":
      return "Enter a label and plain text without special control characters.";
    case "FULL":
      return "This list is full. Delete an item before adding another.";
    default:
      return "Couldn’t access local storage. Check your browser settings and try again.";
  }
}

function Collection({ kind }: { kind: LibraryKind }) {
  const reply = kind === "reply";
  const title = reply ? "Quick replies" : "Local notes";
  const noun = reply ? "Reply" : "Note";
  const [items, setItems] = useState<LibraryEntry[]>();
  const [draft, setDraft] = useState(empty);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState<LibraryEntry | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void entries(kind).then(setItems, (reason) => setError(failure(reason)));
  }, [kind]);

  const busy = pending || !items;
  const editing = Boolean(draft.id || draft.label || draft.text);
  function edit(entry: LibraryEntry) {
    setDraft(entry);
    setError("");
    setNotice("");
    input.current?.focus();
  }

  async function change(action: LibraryChange) {
    if (!items || pending) return;
    setPending(true);
    setNotice("");
    setError("");
    try {
      setItems(await entries(kind, { previous: items, change: action }));
      setDraft(empty);
      setNotice(
        action.type === "clear"
          ? title + " cleared."
          : noun + (action.type === "save" ? " saved." : " deleted."),
      );
    } catch (reason) {
      setError(failure(reason));
    } finally {
      setPending(false);
    }
  }

  function confirmRemoval(entry: LibraryEntry | null) {
    setRemoving(entry);
    dialog.current?.showModal();
  }

  return (
    <section className="panel library" aria-labelledby={kind + "-heading"}>
      <h3 id={kind + "-heading"}>{title}</h3>
      <p className="field-description">
        {reply
          ? "Focus the WhatsApp message box, then insert a draft from the popup. Only you can send it."
          : "Enter your own chat label. SECCHATS doesn’t read names from WhatsApp."}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void change({
            type: "save",
            entry: { ...draft, id: draft.id || crypto.randomUUID(), label: draft.label.trim() },
          });
        }}
      >
        <label htmlFor={kind + "-label"}>{reply ? "Reply name" : "Chat label"}</label>
        <input
          id={kind + "-label"}
          ref={input}
          type="text"
          required
          autoComplete="off"
          maxLength={LABEL_LIMIT}
          disabled={busy}
          value={draft.label}
          onChange={(event) => setDraft({ ...draft, label: event.currentTarget.value })}
        />
        <label htmlFor={kind + "-text"}>{noun} text</label>
        <textarea
          id={kind + "-text"}
          rows={4}
          maxLength={TEXT_LIMIT[kind]}
          required
          disabled={busy}
          value={draft.text}
          onChange={(event) => setDraft({ ...draft, text: event.currentTarget.value })}
        />
        <div className="button-row">
          <button
            className="button button--primary"
            type="submit"
            disabled={busy || !draft.label.trim() || !draft.text.trim()}
          >
            Save {kind}
          </button>
          {editing && (
            <button className="button" type="button" disabled={busy} onClick={() => edit(empty)}>
              Cancel
            </button>
          )}
        </div>
      </form>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <p role="status" className="field-description">
        {!items && !error ? "Loading…" : pending ? "Saving…" : notice}
      </p>
      {items && items.length > 0 && (
        <>
          <div className="library-meta">
            <span>
              {items.length} of {ITEM_LIMIT} saved
            </span>
            <button
              className="button button--danger"
              disabled={busy || editing}
              onClick={() => confirmRemoval(null)}
            >
              Clear {reply ? "replies" : "notes"}
            </button>
          </div>
          <ul>
            {items.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.label}</strong>
                <p dir="auto">{entry.text}</p>
                <div className="button-row">
                  <button className="button" disabled={busy || editing} onClick={() => edit(entry)}>
                    Edit
                  </button>
                  <button
                    className="button button--danger"
                    disabled={busy || editing}
                    onClick={() => confirmRemoval(entry)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <dialog ref={dialog} aria-labelledby={kind + "-confirm"} aria-describedby={kind + "-warning"}>
        <h2 id={kind + "-confirm"}>
          {removing
            ? "Delete this " + kind + "?"
            : "Clear all " + (reply ? "quick replies?" : "local notes?")}
        </h2>
        <p id={kind + "-warning"}>
          {removing
            ? removing.label + " will be deleted."
            : "This removes every saved " + kind + " from this profile."}{" "}
          This can’t be undone.
        </p>
        <form method="dialog" className="button-row">
          <button className="button">Cancel</button>
          <button
            className="button button--danger"
            type="button"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              void change(removing ? { type: "delete", id: removing.id } : { type: "clear" });
            }}
          >
            {removing ? "Delete" : "Clear all"}
          </button>
        </form>
      </dialog>
    </section>
  );
}

function ToolShortcuts() {
  const [keys, setKeys] = useState<Record<string, string>>({});
  useEffect(() => {
    void browser.commands.getAll().then(
      (commands) => {
        setKeys(
          Object.fromEntries(
            commands.map((command) => [command.name, command.shortcut || "Unassigned"]),
          ),
        );
      },
      () => setKeys({}),
    );
  }, []);
  if (!keys["open-tools"] || !keys["rotate-image"]) return null;
  return (
    <div className="button-row field-description">
      <span>
        Open tools <kbd>{keys["open-tools"]}</kbd>
      </span>
      <span>
        Rotate viewer image <kbd>{keys["rotate-image"]}</kbd>
      </span>
    </div>
  );
}

export function Library() {
  return (
    <>
      <SectionHeading
        title="Tools"
        description="Reminders, notes and replies stay in this browser profile. They’re unencrypted and excluded from backups."
      />
      <ToolShortcuts />
      <Reminders />
      <div className="privacy-layout">
        <Collection kind="reply" />
        <Collection kind="note" />
      </div>
    </>
  );
}
