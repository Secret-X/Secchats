import { isReplyText } from "../messaging/protocol";

export interface Reminder {
  id: string;
  label: string;
  draft: string;
  dueAt: number;
  paused: boolean;
}

export const REMINDER_LIMIT = 100;
export const REMINDER_CHANNEL = "chatshade.reminders";
const fields = ["id", "label", "draft", "dueAt", "paused"] as const;
const storeName = "reminders";

function valid(value: unknown): value is Reminder {
  if (
    !value ||
    typeof value !== "object" ||
    Object.keys(value).length !== fields.length ||
    !fields.every((key) => Object.hasOwn(value, key))
  )
    return false;
  const item = value as Reminder;
  return (
    typeof item.id === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(item.id) &&
    typeof item.label === "string" &&
    item.label.length <= 60 &&
    !!item.label.trim() &&
    !/\p{Cc}/u.test(item.label) &&
    (item.draft === "" || isReplyText(item.draft)) &&
    Number.isSafeInteger(item.dueAt) &&
    item.dueAt > 0 &&
    item.dueAt <= 8_640_000_000_000_000 &&
    typeof item.paused === "boolean"
  );
}

export function notifyReminderChange() {
  // A missed refresh must not make a committed edit look like a failed save.
  try {
    const channel = new BroadcastChannel(REMINDER_CHANNEL);
    channel.postMessage("changed");
    channel.close();
  } catch {
    // Extension views also read the database when opened.
  }
}

// Only extension views and the worker open this database. Never put drafts in storage events.
function readRecords(edit?: (items: Reminder[], store: IDBObjectStore) => void) {
  return new Promise<Reminder[]>((resolve, reject) => {
    const unavailable = () => reject(new Error("STORAGE_UNAVAILABLE"));
    const open = indexedDB.open("chatshade.reminders", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName, { keyPath: "id" });
    open.onerror = unavailable;
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(storeName, edit ? "readwrite" : "readonly");
        const store = tx.objectStore(storeName);
        const read = store.getAll(undefined, REMINDER_LIMIT + 1);
        tx.onabort = unavailable;
        tx.oncomplete = () => resolve(read.result);
        read.onsuccess = () => {
          try {
            const items: unknown[] = read.result;
            if (items.length > REMINDER_LIMIT || !items.every(valid))
              throw new Error("INVALID_REMINDER");
            edit?.(items, store);
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      } catch {
        unavailable();
      } finally {
        db.close();
      }
    };
  });
}

export async function listReminders() {
  return (await readRecords()).sort((a, b) => a.dueAt - b.dueAt);
}

// Compare the original record within the write transaction, including pause and delete.
function checkPrevious(items: Reminder[], id: string, previous?: Reminder) {
  const current = items.find((item) => item.id === id);
  if (previous ? !current || fields.some((key) => current[key] !== previous[key]) : current)
    throw new Error("STALE_REMINDER");
}

export async function saveReminder(item: Reminder, previous?: Reminder): Promise<void> {
  if (!valid(item) || (previous !== undefined && (!valid(previous) || previous.id !== item.id)))
    throw new Error("INVALID_REMINDER");
  await readRecords((items, store) => {
    checkPrevious(items, item.id, previous);
    if (!previous && items.length >= REMINDER_LIMIT) throw new Error("FULL");
    store.put(item);
  });
  notifyReminderChange();
}

export async function deleteReminder(item: Reminder): Promise<void> {
  if (!valid(item)) throw new Error("INVALID_REMINDER");
  await readRecords((items, store) => {
    checkPrevious(items, item.id, item);
    store.delete(item.id);
  });
  notifyReminderChange();
}
