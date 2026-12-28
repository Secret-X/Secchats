import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { syncReminders } from "../messaging/client";
import type { Reminder } from "../reminders/store";
import {
  listReminders,
  saveReminder,
  deleteReminder,
  REMINDER_CHANNEL,
  REMINDER_LIMIT,
} from "../reminders/store";

function localTime(epoch: number) {
  const date = new Date(epoch);
  return new Date(epoch - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const empty = { label: "", time: "", draft: "" };

export function Reminders() {
  const [items, setItems] = useState<Reminder[]>();
  const [editing, setEditing] = useState<Reminder>();
  const [form, setForm] = useState(empty);
  const [removing, setRemoving] = useState<Reminder>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const label = useRef<HTMLInputElement>(null);
  const busy = pending || !items;
  const now = Date.now();
  const editingForm = !!editing || !!(form.label || form.time || form.draft);

  useEffect(() => {
    let mounted = true;
    const channel = new BroadcastChannel(REMINDER_CHANNEL);
    const reload = () =>
      void listReminders().then(
        (rows) => {
          if (mounted) setItems(rows);
        },
        () => {
          if (mounted) setError("Couldn’t read reminders. Reload to try again.");
        },
      );
    channel.onmessage = reload;
    window.addEventListener("focus", reload);
    reload();
    void syncReminders().catch(() => {
      if (mounted) setError("Couldn’t refresh the toolbar count. Reopen Tools to try again.");
    });
    return () => {
      mounted = false;
      channel.close();
      window.removeEventListener("focus", reload);
    };
  }, []);

  function edit(item?: Reminder) {
    setEditing(item);
    setForm(item ? { label: item.label, time: localTime(item.dueAt), draft: item.draft } : empty);
    setError("");
    setNotice("");
    label.current?.focus();
  }

  async function change(operation: () => Promise<void>, message: string, reset = false) {
    if (busy) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await operation();
      if (reset) {
        setForm(empty);
        setEditing(undefined);
      }
      setNotice(message);
      try {
        await syncReminders();
      } catch {
        setError(
          "Change saved, but the browser couldn’t update the alarm. Reopen Tools and check the schedule.",
        );
      }
      setItems(await listReminders());
    } catch (reason) {
      const code = reason instanceof Error && reason.message;
      setError(
        code === "STALE_REMINDER"
          ? "Another tab changed this reminder. Review the latest version before editing."
          : code === "FULL"
            ? "Remove a reminder before adding another."
            : code === "INVALID_REMINDER"
              ? "Use plain text and a valid date."
              : "Couldn’t access reminders. Check local storage and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dueAt = new Date(form.time).getTime();
    if (!Number.isFinite(dueAt) || dueAt <= Date.now() || localTime(dueAt) !== form.time) {
      setError("Choose a valid future time in your local time zone.");
      setNotice("");
      return;
    }
    const item = {
      id: editing?.id ?? crypto.randomUUID(),
      label: form.label.trim(),
      draft: form.draft.trim(),
      dueAt,
      paused: editing?.paused ?? false,
    };
    void change(
      () => saveReminder(item, editing),
      item.paused ? "Changes saved. Reminder still paused." : "Reminder saved.",
      true,
    );
  }

  return (
    <section className="panel library reminders" aria-labelledby="reminders-heading">
      <h3 id="reminders-heading">Reminders</h3>
      <p className="field-description">
        Pin SECCHATS to see the number of due reminders. The count may update late after sleep. Open
        a draft here to review or copy it. SECCHATS never sends it.
      </p>
      <form onSubmit={save}>
        <div className="reminder-inputs">
          <label>
            Reminder label
            <input
              ref={label}
              id="reminder-label"
              required
              maxLength={60}
              disabled={busy}
              autoComplete="off"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.currentTarget.value })}
            />
          </label>
          <label>
            Due time (local)
            <input
              id="reminder-time"
              type="datetime-local"
              required
              disabled={busy}
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.currentTarget.value })}
            />
          </label>
        </div>
        <label>
          Draft (optional)
          <textarea
            id="reminder-draft"
            rows={2}
            maxLength={1000}
            disabled={busy}
            value={form.draft}
            onChange={(e) => setForm({ ...form, draft: e.currentTarget.value })}
          />
        </label>
        <div className="button-row">
          <button
            className="button button--primary"
            type="submit"
            disabled={busy || !form.label.trim() || !form.time}
          >
            Save reminder
          </button>
          {editingForm && (
            <button className="button" type="button" disabled={busy} onClick={() => edit()}>
              Cancel
            </button>
          )}
          {items && (
            <span className="field-description">
              {items.length} of {REMINDER_LIMIT} saved
            </span>
          )}
        </div>
      </form>
      <p role="status" className="field-description">
        {pending ? "Saving…" : notice}
      </p>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {!!items?.length && (
        <ul>
          {items.map((item) => {
            const due = !item.paused && item.dueAt <= now;
            return (
              <li key={item.id}>
                <strong dir="auto">{item.label}</strong>
                <span className={due ? "due" : undefined}>
                  {item.paused ? "Paused" : due ? "Due" : "Scheduled"} ·{" "}
                  <time dateTime={new Date(item.dueAt).toISOString()}>
                    {new Date(item.dueAt).toLocaleString()}
                  </time>
                </span>
                {item.draft && (
                  <details>
                    <summary>View draft</summary>
                    <p dir="auto">{item.draft}</p>
                  </details>
                )}
                <div className="button-row">
                  <button
                    className="button"
                    disabled={busy || editingForm}
                    onClick={() => edit(item)}
                  >
                    Edit
                  </button>
                  {!due && (
                    <button
                      className="button"
                      disabled={busy || !!editing}
                      onClick={() =>
                        void change(
                          () => saveReminder({ ...item, paused: !item.paused }, item),
                          item.paused ? "Reminder resumed." : "Reminder paused.",
                        )
                      }
                    >
                      {item.paused ? "Resume" : "Pause"}
                    </button>
                  )}
                  <button
                    className="button button--danger"
                    disabled={busy || !!editing}
                    onClick={() => {
                      setRemoving(item);
                      dialog.current?.showModal();
                    }}
                  >
                    {due ? "Mark done" : "Delete reminder"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <dialog ref={dialog} aria-labelledby="delete-reminder-heading">
        <h2 id="delete-reminder-heading">Delete reminder?</h2>
        <p>This permanently removes “{removing?.label}” and its saved draft.</p>
        <form method="dialog" className="button-row">
          <button className="button">Cancel</button>
          <button
            type="button"
            className="button button--danger"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              if (removing) void change(() => deleteReminder(removing), "Reminder deleted.");
              setRemoving(undefined);
            }}
          >
            Delete
          </button>
        </form>
      </dialog>
    </section>
  );
}
